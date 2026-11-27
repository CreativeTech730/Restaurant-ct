
const { sql, getPool } = require("../config/sqlServer");
const { convertQuantity } = require("../utils/recipeStock");

async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1)
        restaurant_id,
        branch_id,
        role
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY id ASC
    `);

  return result.recordset[0] || null;
}

const allowedRoles = ["owner", "admin", "manager"];

// GET RECIPES
exports.getRecipes = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found",
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
          ri.id,
          ri.menu_item_id,
          ri.inventory_item_id,
          ri.quantity_required,
          ri.unit,
          ri.notes,
          mi.item_name AS menu_item_name,
          ii.item_name AS ingredient_name,
          ii.unit AS inventory_unit
        FROM recipe_items ri
        INNER JOIN menu_items mi
          ON mi.id = ri.menu_item_id
          AND mi.restaurant_id = ri.restaurant_id
        INNER JOIN inventory_items ii
          ON ii.id = ri.inventory_item_id
          AND ii.restaurant_id = ri.restaurant_id
        WHERE ri.restaurant_id = @restaurantId
        ORDER BY mi.item_name, ii.item_name
      `);

    const recipes = new Map();

    for (const row of result.recordset) {
      const key = String(row.menu_item_id);

      if (!recipes.has(key)) {
        recipes.set(key, {
          menu_item_id: row.menu_item_id,
          menu_item_name: row.menu_item_name,
          ingredients: [],
        });
      }

      recipes.get(key).ingredients.push({
        id: row.id,
        inventory_item_id: row.inventory_item_id,
        ingredient_name: row.ingredient_name,
        quantity_required: row.quantity_required,
        unit: row.unit,
        inventory_unit: row.inventory_unit,
        notes: row.notes,
      });
    }

    return res.json({
      success: true,
      recipes: [...recipes.values()],
    });
  } catch (error) {
    console.error("Get recipes:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load recipes",
    });
  }
};

// SAVE RECIPE
exports.saveRecipe = async (req, res) => {
  let transaction;

  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found",
      });
    }

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "Permission denied",
      });
    }

    const menuItemId = Number(req.params.menuItemId);
    const ingredients = req.body.ingredients;

    if (
      !Number.isSafeInteger(menuItemId) ||
      menuItemId <= 0 ||
      !Array.isArray(ingredients) ||
      ingredients.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid recipe data",
      });
    }

    const pool = await getPool();

    const menuResult = await pool.request()
      .input("menuItemId", sql.BigInt, menuItemId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id
        FROM menu_items
        WHERE id = @menuItemId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!menuResult.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Menu item not found",
      });
    }

    const seen = new Set();
    const normalized = [];

    for (const ingredient of ingredients) {
      const inventoryItemId = Number(ingredient.inventory_item_id);
      const quantity = Number(ingredient.quantity_required);
      const unit = String(ingredient.unit || "").trim();

      if (
        !Number.isSafeInteger(inventoryItemId) ||
        inventoryItemId <= 0 ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !unit
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid ingredient information",
        });
      }

      if (seen.has(inventoryItemId)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate ingredient",
        });
      }

      seen.add(inventoryItemId);

      const itemResult = await pool.request()
        .input("inventoryItemId", sql.BigInt, inventoryItemId)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          SELECT TOP (1) id, unit
          FROM inventory_items
          WHERE id = @inventoryItemId
            AND restaurant_id = @restaurantId
            AND is_active = 1
        `);

      if (!itemResult.recordset.length) {
        return res.status(400).json({
          success: false,
          message: "Ingredient not found",
        });
      }

      try {
        convertQuantity(
          quantity,
          unit,
          itemResult.recordset[0].unit
        );
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }

      normalized.push({
        inventoryItemId,
        quantity,
        unit,
        notes: ingredient.notes
          ? String(ingredient.notes).slice(0, 500)
          : null,
      });
    }

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const deleteRequest = new sql.Request(transaction);

      await deleteRequest
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("menuItemId", sql.BigInt, menuItemId)
        .query(`
          DELETE FROM recipe_items
          WHERE restaurant_id = @restaurantId
            AND menu_item_id = @menuItemId
        `);

      for (const ingredient of normalized) {
        const insertRequest = new sql.Request(transaction);

        await insertRequest
          .input("restaurantId", sql.BigInt, membership.restaurant_id)
          .input("menuItemId", sql.BigInt, menuItemId)
          .input("inventoryItemId", sql.BigInt, ingredient.inventoryItemId)
          .input("quantity", sql.Decimal(18, 4), ingredient.quantity)
          .input("unit", sql.NVarChar(30), ingredient.unit)
          .input("notes", sql.NVarChar(500), ingredient.notes)
          .query(`
            INSERT INTO recipe_items (
              restaurant_id,
              menu_item_id,
              inventory_item_id,
              quantity_required,
              unit,
              notes
            )
            VALUES (
              @restaurantId,
              @menuItemId,
              @inventoryItemId,
              @quantity,
              @unit,
              @notes
            )
          `);
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    return res.json({
      success: true,
      message: "Recipe saved successfully",
    });
  } catch (error) {
    console.error("Save recipe:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save recipe",
    });
  }
};

// DELETE RECIPE
exports.deleteRecipe = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership || !allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "Permission denied",
      });
    }

    const menuItemId = Number(req.params.menuItemId);

    if (!Number.isSafeInteger(menuItemId) || menuItemId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid menu item",
      });
    }

    const pool = await getPool();

    await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("menuItemId", sql.BigInt, menuItemId)
      .query(`
        DELETE FROM recipe_items
        WHERE restaurant_id = @restaurantId
          AND menu_item_id = @menuItemId
      `);

    return res.json({
      success: true,
      message: "Recipe removed successfully",
    });
  } catch (error) {
    console.error("Delete recipe:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to remove recipe",
    });
  }
};


const db = require("../config/db");
const { convertQuantity } = require("../utils/recipeStock");

async function getMembership(userId) {
  const [rows] = await db.execute(
    `SELECT restaurant_id, branch_id, role
     FROM restaurant_memberships
     WHERE user_id = ?
       AND status = 'active'
     ORDER BY id ASC
     LIMIT 1`,
    [userId]
  );

  return rows[0] || null;
}

const allowedRoles = ["owner", "admin", "manager"];

exports.getRecipes = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found",
      });
    }

    const [rows] = await db.execute(
      `SELECT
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
       WHERE ri.restaurant_id = ?
       ORDER BY mi.item_name, ii.item_name`,
      [membership.restaurant_id]
    );

    const recipes = new Map();

    for (const row of rows) {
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

exports.saveRecipe = async (req, res) => {
  let connection;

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

    const [menuItems] = await db.execute(
      `SELECT id
       FROM menu_items
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1
       LIMIT 1`,
      [menuItemId, membership.restaurant_id]
    );

    if (!menuItems.length) {
      return res.status(404).json({
        success: false,
        message: "Menu item not found",
      });
    }

    const seen = new Set();
    const normalized = [];

    for (const ingredient of ingredients) {
      const inventoryItemId = Number(
        ingredient.inventory_item_id
      );

      const quantity = Number(
        ingredient.quantity_required
      );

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

      const [items] = await db.execute(
        `SELECT id, unit
         FROM inventory_items
         WHERE id = ?
           AND restaurant_id = ?
           AND is_active = 1
         LIMIT 1`,
        [inventoryItemId, membership.restaurant_id]
      );

      if (!items.length) {
        return res.status(400).json({
          success: false,
          message: "Ingredient not found",
        });
      }

      try {
        convertQuantity(quantity, unit, items[0].unit);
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

    connection = await db.getConnection();

    await connection.beginTransaction();

    await connection.execute(
      `DELETE FROM recipe_items
       WHERE restaurant_id = ?
         AND menu_item_id = ?`,
      [membership.restaurant_id, menuItemId]
    );

    for (const ingredient of normalized) {
      await connection.execute(
        `INSERT INTO recipe_items
         (
           restaurant_id,
           menu_item_id,
           inventory_item_id,
           quantity_required,
           unit,
           notes
         )
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          membership.restaurant_id,
          menuItemId,
          ingredient.inventoryItemId,
          ingredient.quantity,
          ingredient.unit,
          ingredient.notes,
        ]
      );
    }

    await connection.commit();

    return res.json({
      success: true,
      message: "Recipe saved successfully",
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Save recipe:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save recipe",
    });
  } finally {
    if (connection) connection.release();
  }
};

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

    await db.execute(
      `DELETE FROM recipe_items
       WHERE restaurant_id = ?
         AND menu_item_id = ?`,
      [membership.restaurant_id, menuItemId]
    );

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

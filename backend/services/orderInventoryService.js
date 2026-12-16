
const { sql } = require("../config/sqlServer");

// ==========================================
// RECIPE INVENTORY HELPERS
// ==========================================

const UNIT_CONVERSIONS = {
  g: { group: "weight", factor: 1 },
  gram: { group: "weight", factor: 1 },
  grams: { group: "weight", factor: 1 },
  kg: { group: "weight", factor: 1000 },

  ml: { group: "volume", factor: 1 },
  millilitre: { group: "volume", factor: 1 },
  milliliter: { group: "volume", factor: 1 },
  litre: { group: "volume", factor: 1000 },
  liter: { group: "volume", factor: 1000 },

  piece: { group: "count", factor: 1 },
  pieces: { group: "count", factor: 1 },
  pc: { group: "count", factor: 1 },
  pcs: { group: "count", factor: 1 },
};

function convertStockQuantity(quantity, fromUnit, toUnit) {
  const from = UNIT_CONVERSIONS[String(fromUnit).trim().toLowerCase()];
  const to = UNIT_CONVERSIONS[String(toUnit).trim().toLowerCase()];

  if (!from || !to || from.group !== to.group) {
    throw new Error(
      `Cannot convert recipe unit ${fromUnit} to inventory unit ${toUnit}.`
    );
  }

  return (Number(quantity) * from.factor) / to.factor;
}

async function deductRecipeStock(
  transaction,
  { restaurantId, branchId, orderId, userId, items }
) {
  const menuItemIds = items.map((item) => Number(item.menuItem.id));

  if (menuItemIds.length === 0) return [];

  const recipeRequest = new sql.Request(transaction);
  recipeRequest.input("restaurantId", sql.BigInt, restaurantId);

  const menuParameters = menuItemIds.map((id, index) => {
    const name = `menuItem${index}`;
    recipeRequest.input(name, sql.BigInt, id);
    return `@${name}`;
  });

  const recipeResult = await recipeRequest.query(`
    SELECT
      ri.menu_item_id,
      ri.inventory_item_id,
      ri.quantity_required,
      ri.unit AS recipe_unit,
      ii.item_name,
      ii.unit AS inventory_unit
    FROM recipe_items ri
    INNER JOIN inventory_items ii
      ON ii.id = ri.inventory_item_id
      AND ii.restaurant_id = ri.restaurant_id
      AND ii.is_active = 1
    WHERE ri.restaurant_id = @restaurantId
      AND ri.menu_item_id IN (${menuParameters.join(", ")})
    ORDER BY ri.inventory_item_id
  `);

  const recipes = recipeResult.recordset;

  if (recipes.length === 0) return [];

    // Prevent duplicate inventory deduction for the same order
  const duplicateCheck = await new sql.Request(transaction)
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId)
    .input("orderId", sql.BigInt, orderId)
    .query(`
      SELECT TOP 1 id
      FROM stock_transactions
      WHERE restaurant_id = @restaurantId
        AND branch_id = @branchId
        AND reference_id = @orderId
        AND reference_type = 'ORDER'
        AND transaction_type = 'USAGE'
    `);

  if (duplicateCheck.recordset.length > 0) {
    const error = new Error(
      `Inventory has already been deducted for order #${orderId}.`
    );

    error.statusCode = 409;
    throw error;
  }
  
  const orderQuantities = new Map();

  for (const item of items) {
    const id = Number(item.menuItem.id);

    orderQuantities.set(
      id,
      (orderQuantities.get(id) || 0) + Number(item.quantity)
    );
  }

  const requirements = new Map();

  for (const recipe of recipes) {
    const menuQuantity =
      orderQuantities.get(Number(recipe.menu_item_id)) || 0;

    const requiredQuantity = convertStockQuantity(
      Number(recipe.quantity_required) * menuQuantity,
      recipe.recipe_unit,
      recipe.inventory_unit
    );

    const inventoryId = Number(recipe.inventory_item_id);

    const existing = requirements.get(inventoryId) || {
      inventory_item_id: inventoryId,
      item_name: recipe.item_name,
      unit: recipe.inventory_unit,
      required_quantity: 0,
    };

    existing.required_quantity += requiredQuantity;
    requirements.set(inventoryId, existing);
  }

  const ingredientIds = [...requirements.keys()].sort((a, b) => a - b);

  const stockRequest = new sql.Request(transaction);

  stockRequest.input("restaurantId", sql.BigInt, restaurantId);
  stockRequest.input("branchId", sql.BigInt, branchId);

  const ingredientParameters = ingredientIds.map((id, index) => {
    const name = `ingredient${index}`;
    stockRequest.input(name, sql.BigInt, id);
    return `@${name}`;
  });

  const stockResult = await stockRequest.query(`
    SELECT
      bi.id,
      bi.inventory_item_id,
      bi.current_quantity,
      bi.average_cost,
      ii.item_name,
      ii.unit
    FROM branch_inventory bi WITH (UPDLOCK, ROWLOCK)
    INNER JOIN inventory_items ii
      ON ii.id = bi.inventory_item_id
      AND ii.restaurant_id = bi.restaurant_id
    WHERE bi.restaurant_id = @restaurantId
      AND bi.branch_id = @branchId
      AND bi.inventory_item_id IN (${ingredientParameters.join(", ")})
      AND bi.is_active = 1
    ORDER BY bi.inventory_item_id
  `);

  const stockMap = new Map(
    stockResult.recordset.map((row) => [
      Number(row.inventory_item_id),
      row,
    ])
  );

  const insufficient = [];

  for (const requirement of requirements.values()) {
    const stock = stockMap.get(requirement.inventory_item_id);

    if (!stock) {
      insufficient.push({
        ingredient: requirement.item_name,
        required: requirement.required_quantity,
        available: 0,
        unit: requirement.unit,
      });
      continue;
    }

    const available = Number(stock.current_quantity);

    if (available + 0.000001 < requirement.required_quantity) {
      insufficient.push({
        ingredient: requirement.item_name,
        required: Number(requirement.required_quantity.toFixed(3)),
        available,
        unit: requirement.unit,
      });
    }
  }

  if (insufficient.length > 0) {
    const error = new Error(
      "Insufficient inventory: " +
        insufficient
          .map(
            (item) =>
              `${item.ingredient} (Required: ${item.required} ${item.unit}, Available: ${item.available} ${item.unit})`
          )
          .join("; ")
    );

    error.statusCode = 409;
    error.inventoryDetails = insufficient;

    throw error;
  }

  const deductions = [];

  for (const requirement of requirements.values()) {
    const stock = stockMap.get(requirement.inventory_item_id);

    const before = Number(stock.current_quantity);
    const quantity = Number(requirement.required_quantity.toFixed(3));
    const after = Number((before - quantity).toFixed(3));

    await new sql.Request(transaction)
      .input("afterQuantity", sql.Decimal(18, 3), after)
      .input("stockId", sql.BigInt, stock.id)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        UPDATE branch_inventory
        SET current_quantity = @afterQuantity
        WHERE id = @stockId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
      `);

    await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .input("inventoryItemId", sql.BigInt, requirement.inventory_item_id)
      .input("quantity", sql.Decimal(18, 3), quantity)
      .input("beforeQuantity", sql.Decimal(18, 3), before)
      .input("afterQuantity", sql.Decimal(18, 3), after)
      .input("unitCost", sql.Decimal(18, 2), Number(stock.average_cost || 0))
      .input("orderId", sql.BigInt, orderId)
      .input(
        "notes",
        sql.NVarChar(500),
        `Recipe consumption for order #${orderId}`
      )
      .input("userId", sql.BigInt, userId)
      .query(`
        INSERT INTO stock_transactions (
          restaurant_id,
          branch_id,
          inventory_item_id,
          transaction_type,
          quantity,
          quantity_before,
          quantity_after,
          unit_cost,
          reference_type,
          reference_id,
          notes,
          created_by_user_id
        )
        VALUES (
          @restaurantId,
          @branchId,
          @inventoryItemId,
          'USAGE',
          @quantity,
          @beforeQuantity,
          @afterQuantity,
          @unitCost,
          'ORDER',
          @orderId,
          @notes,
          @userId
        )
      `);

    deductions.push({
      ingredient: requirement.item_name,
      quantity,
      unit: requirement.unit,
      remaining: after,
    });
  }

  return deductions;
}

module.exports = {
  deductRecipeStock,
};

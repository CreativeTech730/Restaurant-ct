
const UNIT_GROUPS = {
  g: { group: "weight", factor: 1 },
  gram: { group: "weight", factor: 1 },
  grams: { group: "weight", factor: 1 },
  kg: { group: "weight", factor: 1000 },
  kilogram: { group: "weight", factor: 1000 },

  ml: { group: "volume", factor: 1 },
  millilitre: { group: "volume", factor: 1 },
  milliliter: { group: "volume", factor: 1 },
  l: { group: "volume", factor: 1000 },
  litre: { group: "volume", factor: 1000 },
  liter: { group: "volume", factor: 1000 },

  piece: { group: "count", factor: 1 },
  pieces: { group: "count", factor: 1 },
  pc: { group: "count", factor: 1 },
  pcs: { group: "count", factor: 1 },
  each: { group: "count", factor: 1 },
};

function unitInfo(unit) {
  const key = String(unit || "").trim().toLowerCase();

  return UNIT_GROUPS[key] || {
    group: `custom:${key}`,
    factor: 1,
  };
}

function convertQuantity(quantity, fromUnit, toUnit) {
  const from = unitInfo(fromUnit);
  const to = unitInfo(toUnit);

  if (from.group !== to.group) {
    throw new Error(
      `Cannot convert ${fromUnit} to ${toUnit}`
    );
  }

  return Number(quantity) * from.factor / to.factor;
}

function roundQuantity(value) {
  return Math.round(
    (Number(value) + Number.EPSILON) * 1000
  ) / 1000;
}

async function getRequirements(
  connection,
  restaurantId,
  branchId,
  orderItems
) {
  const menuItemIds = [
    ...new Set(
      orderItems.map(item => Number(item.menu_item_id))
    ),
  ];

  if (!menuItemIds.length) return [];

  const placeholders = menuItemIds.map(() => "?").join(",");

  const [recipes] = await connection.execute(
    `SELECT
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
     WHERE ri.restaurant_id = ?
       AND ri.menu_item_id IN (${placeholders})
     ORDER BY ri.inventory_item_id`,
    [restaurantId, ...menuItemIds]
  );

  const itemQuantities = new Map();

  for (const item of orderItems) {
    const id = Number(item.menu_item_id);
    const quantity = Number(item.quantity);

    itemQuantities.set(
      id,
      (itemQuantities.get(id) || 0) + quantity
    );
  }

  const totals = new Map();

  for (const recipe of recipes) {
    const orderQuantity =
      itemQuantities.get(Number(recipe.menu_item_id)) || 0;

    const required = roundQuantity(
      convertQuantity(
        Number(recipe.quantity_required) * orderQuantity,
        recipe.recipe_unit,
        recipe.inventory_unit
      )
    );

    const id = Number(recipe.inventory_item_id);

    const current = totals.get(id) || {
      inventory_item_id: id,
      item_name: recipe.item_name,
      unit: recipe.inventory_unit,
      required_quantity: 0,
    };

    current.required_quantity = roundQuantity(
      current.required_quantity + required
    );

    totals.set(id, current);
  }

  return [...totals.values()].sort(
    (a, b) => a.inventory_item_id - b.inventory_item_id
  );
}

module.exports = {
  convertQuantity,
  roundQuantity,
  getRequirements,
};

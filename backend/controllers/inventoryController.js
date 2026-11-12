const db = require("../config/db");

// Get the user's active restaurant membership.
async function getMembership(userId) {
  const [rows] = await db.execute(
    `SELECT restaurant_id, branch_id, role
     FROM restaurant_memberships
     WHERE user_id = ?
       AND status = 'active'
     ORDER BY id ASC
     LIMIT 1`,
    [userId],
  );

  return rows[0] || null;
}

const adminRoles = ["owner", "admin", "manager"];

// ==========================================
// GET INVENTORY CATEGORIES
// GET /api/inventory/categories
// ==========================================

exports.getCategories = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const [categories] = await db.execute(
      `SELECT
          id,
          category_name,
          description,
          is_active,
          created_at,
          updated_at
       FROM inventory_categories
       WHERE restaurant_id = ?
       ORDER BY category_name ASC`,
      [membership.restaurant_id],
    );

    return res.json({
      success: true,
      count: categories.length,
      categories,
    });
  } catch (error) {
    console.error("Get inventory categories error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load inventory categories.",
    });
  }
};

// ==========================================
// CREATE INVENTORY CATEGORY
// POST /api/inventory/categories
// ==========================================

exports.createCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create categories.",
      });
    }

    const { category_name, description } = req.body;

    if (typeof category_name !== "string" || !category_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required.",
      });
    }

    const categoryName = category_name.trim();

    if (categoryName.length > 120) {
      return res.status(400).json({
        success: false,
        message: "Category name cannot exceed 120 characters.",
      });
    }

    const [existing] = await db.execute(
      `SELECT id
       FROM inventory_categories
       WHERE restaurant_id = ?
         AND category_name = ?
       LIMIT 1`,
      [membership.restaurant_id, categoryName],
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: "This inventory category already exists.",
      });
    }

    const [result] = await db.execute(
      `INSERT INTO inventory_categories
       (restaurant_id, category_name, description)
       VALUES (?, ?, ?)`,
      [membership.restaurant_id, categoryName, description?.trim() || null],
    );

    return res.status(201).json({
      success: true,
      message: "Inventory category created successfully.",
      category: {
        id: result.insertId,
        category_name: categoryName,
        description: description?.trim() || null,
      },
    });
  } catch (error) {
    console.error("Create inventory category error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "This category already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create inventory category.",
    });
  }
};

// ==========================================
// UPDATE INVENTORY CATEGORY
// PUT /api/inventory/categories/:id
// ==========================================

exports.updateCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update categories.",
      });
    }

    const categoryId = Number(req.params.id);
    const { category_name, description } = req.body;

    if (!Number.isSafeInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    if (typeof category_name !== "string" || !category_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required.",
      });
    }

    const categoryName = category_name.trim();

    if (categoryName.length > 120) {
      return res.status(400).json({
        success: false,
        message: "Category name cannot exceed 120 characters.",
      });
    }

    const [existing] = await db.execute(
      `SELECT id
       FROM inventory_categories
       WHERE id = ?
         AND restaurant_id = ?`,
      [categoryId, membership.restaurant_id],
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Inventory category not found.",
      });
    }

    const [duplicate] = await db.execute(
      `SELECT id
       FROM inventory_categories
       WHERE restaurant_id = ?
         AND category_name = ?
         AND id <> ?
       LIMIT 1`,
      [membership.restaurant_id, categoryName, categoryId],
    );

    if (duplicate.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Another category already uses this name.",
      });
    }

    await db.execute(
      `UPDATE inventory_categories
       SET category_name = ?,
           description = ?
       WHERE id = ?
         AND restaurant_id = ?`,
      [
        categoryName,
        description?.trim() || null,
        categoryId,
        membership.restaurant_id,
      ],
    );

    return res.json({
      success: true,
      message: "Inventory category updated successfully.",
    });
  } catch (error) {
    console.error("Update inventory category error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update inventory category.",
    });
  }
};

// ==========================================
// DEACTIVATE INVENTORY CATEGORY
// DELETE /api/inventory/categories/:id
// ==========================================

exports.deleteCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to deactivate categories.",
      });
    }

    const categoryId = Number(req.params.id);

    if (!Number.isSafeInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    const [result] = await db.execute(
      `UPDATE inventory_categories
       SET is_active = 0
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1`,
      [categoryId, membership.restaurant_id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Active inventory category not found.",
      });
    }

    return res.json({
      success: true,
      message: "Inventory category deactivated successfully.",
    });
  } catch (error) {
    console.error("Deactivate inventory category error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to deactivate inventory category.",
    });
  }
};

// ==========================================
// GET INVENTORY ITEMS
// GET /api/inventory/items
// ==========================================

exports.getItems = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const [items] = await db.execute(
      `SELECT
          i.id,
          i.category_id,
          c.category_name,
          i.item_name,
          i.item_code,
          i.description,
          i.unit,
          i.minimum_stock,
          i.purchase_price,
          i.is_active,
          i.created_at
       FROM inventory_items i
       LEFT JOIN inventory_categories c
          ON c.id = i.category_id
          AND c.restaurant_id = i.restaurant_id
       WHERE i.restaurant_id = ?
       ORDER BY i.item_name ASC`,
      [membership.restaurant_id],
    );

    return res.json({
      success: true,
      count: items.length,
      items,
    });
  } catch (error) {
    console.error("Get inventory items error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load inventory items.",
    });
  }
};

// ==========================================
// CREATE INVENTORY ITEM
// POST /api/inventory/items
// ==========================================

exports.createItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to add inventory items.",
      });
    }

    const {
      category_id,
      item_name,
      item_code,
      description,
      unit,
      minimum_stock,
      purchase_price,
    } = req.body;

    if (
      typeof item_name !== "string" ||
      !item_name.trim() ||
      item_name.trim().length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid item name is required (maximum 150 characters).",
      });
    }

    if (typeof unit !== "string" || !unit.trim() || unit.trim().length > 30) {
      return res.status(400).json({
        success: false,
        message: "A valid measurement unit is required.",
      });
    }

    const categoryId =
      category_id === undefined || category_id === null || category_id === ""
        ? null
        : Number(category_id);

    if (
      categoryId !== null &&
      (!Number.isSafeInteger(categoryId) || categoryId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    const minimumStock = Number(minimum_stock ?? 0);
    const purchasePrice = Number(purchase_price ?? 0);

    if (
      !Number.isFinite(minimumStock) ||
      minimumStock < 0 ||
      !Number.isFinite(purchasePrice) ||
      purchasePrice < 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Minimum stock and purchase price must be non-negative numbers.",
      });
    }

    if (
      item_code !== undefined &&
      item_code !== null &&
      (typeof item_code !== "string" || item_code.trim().length > 50)
    ) {
      return res.status(400).json({
        success: false,
        message: "Item code cannot exceed 50 characters.",
      });
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must be text.",
      });
    }

    // Verify that the category belongs to this restaurant.
    if (categoryId !== null) {
      const [categories] = await db.execute(
        `SELECT id
         FROM inventory_categories
         WHERE id = ?
           AND restaurant_id = ?
           AND is_active = 1`,
        [categoryId, membership.restaurant_id],
      );

      if (categories.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Selected inventory category was not found or is inactive.",
        });
      }
    }

    const normalizedCode = item_code?.trim() || null;

    // Check duplicate item code.
    if (normalizedCode) {
      const [existing] = await db.execute(
        `SELECT id
         FROM inventory_items
         WHERE restaurant_id = ?
           AND item_code = ?
         LIMIT 1`,
        [membership.restaurant_id, normalizedCode],
      );

      if (existing.length > 0) {
        return res.status(409).json({
          success: false,
          message: "This inventory item code already exists.",
        });
      }
    }

    const [result] = await db.execute(
      `INSERT INTO inventory_items (
          restaurant_id,
          category_id,
          item_name,
          item_code,
          description,
          unit,
          minimum_stock,
          purchase_price
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        membership.restaurant_id,
        categoryId,
        item_name.trim(),
        normalizedCode,
        description?.trim() || null,
        unit.trim(),
        minimumStock,
        purchasePrice,
      ],
    );

    return res.status(201).json({
      success: true,
      message: "Inventory item created successfully.",
      item: {
        id: result.insertId,
        item_name: item_name.trim(),
        item_code: normalizedCode,
        unit: unit.trim(),
        minimum_stock: minimumStock,
        purchase_price: purchasePrice,
      },
    });
  } catch (error) {
    console.error("Create inventory item error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "This inventory item code already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create inventory item.",
    });
  }
};

// ==========================================
// ADD STOCK TO A BRANCH

// ==========================================
// UPDATE INVENTORY ITEM
// PUT /api/inventory/items/:id
// ==========================================

exports.updateItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update inventory items.",
      });
    }

    const itemId = Number(req.params.id);

    if (!Number.isSafeInteger(itemId) || itemId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory item ID.",
      });
    }

    const {
      category_id,
      item_name,
      item_code,
      description,
      unit,
      minimum_stock,
      purchase_price,
    } = req.body;

    if (
      typeof item_name !== "string" ||
      !item_name.trim() ||
      item_name.trim().length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid item name is required.",
      });
    }

    if (
      typeof unit !== "string" ||
      !unit.trim() ||
      unit.trim().length > 30
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid measurement unit is required.",
      });
    }

    const categoryId =
      category_id === undefined || category_id === null || category_id === ""
        ? null
        : Number(category_id);

    if (
      categoryId !== null &&
      (!Number.isSafeInteger(categoryId) || categoryId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    const minimumStock = Number(minimum_stock ?? 0);
    const purchasePrice = Number(purchase_price ?? 0);

    if (
      !Number.isFinite(minimumStock) ||
      minimumStock < 0 ||
      !Number.isFinite(purchasePrice) ||
      purchasePrice < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Minimum stock and purchase price must be non-negative.",
      });
    }

    if (
      item_code !== undefined &&
      item_code !== null &&
      (typeof item_code !== "string" || item_code.trim().length > 50)
    ) {
      return res.status(400).json({
        success: false,
        message: "Item code cannot exceed 50 characters.",
      });
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must be text.",
      });
    }

    const [existingItem] = await db.execute(
      `SELECT id
       FROM inventory_items
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1`,
      [itemId, membership.restaurant_id],
    );

    if (existingItem.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Active inventory item not found.",
      });
    }

    if (categoryId !== null) {
      const [categories] = await db.execute(
        `SELECT id
         FROM inventory_categories
         WHERE id = ?
           AND restaurant_id = ?
           AND is_active = 1`,
        [categoryId, membership.restaurant_id],
      );

      if (categories.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Selected category was not found or is inactive.",
        });
      }
    }

    const normalizedCode = item_code?.trim() || null;

    if (normalizedCode) {
      const [duplicate] = await db.execute(
        `SELECT id
         FROM inventory_items
         WHERE restaurant_id = ?
           AND item_code = ?
           AND id <> ?
         LIMIT 1`,
        [membership.restaurant_id, normalizedCode, itemId],
      );

      if (duplicate.length > 0) {
        return res.status(409).json({
          success: false,
          message: "Another inventory item already uses this code.",
        });
      }
    }

    await db.execute(
      `UPDATE inventory_items
       SET category_id = ?,
           item_name = ?,
           item_code = ?,
           description = ?,
           unit = ?,
           minimum_stock = ?,
           purchase_price = ?
       WHERE id = ?
         AND restaurant_id = ?`,
      [
        categoryId,
        item_name.trim(),
        normalizedCode,
        description?.trim() || null,
        unit.trim(),
        minimumStock,
        purchasePrice,
        itemId,
        membership.restaurant_id,
      ],
    );

    return res.json({
      success: true,
      message: "Inventory item updated successfully.",
    });
  } catch (error) {
    console.error("Update inventory item error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update inventory item.",
    });
  }
};


// ==========================================
// DEACTIVATE INVENTORY ITEM
// DELETE /api/inventory/items/:id
// ==========================================

exports.deleteItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to deactivate inventory items.",
      });
    }

    const itemId = Number(req.params.id);

    if (!Number.isSafeInteger(itemId) || itemId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory item ID.",
      });
    }

    const [result] = await db.execute(
      `UPDATE inventory_items
       SET is_active = 0
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1`,
      [itemId, membership.restaurant_id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Active inventory item not found.",
      });
    }

    return res.json({
      success: true,
      message: "Inventory item deactivated successfully.",
    });
  } catch (error) {
    console.error("Deactivate inventory item error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to deactivate inventory item.",
    });
  }
};

// POST /api/inventory/stock
// ==========================================

exports.addStock = async (req, res) => {
  let connection;
  let transactionStarted = false;

  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to manage stock.",
      });
    }

    const {
      branch_id,
      inventory_item_id,
      transaction_type,
      quantity,
      unit_cost,
      notes,
    } = req.body;

    const branchId = Number(branch_id);
    const itemId = Number(inventory_item_id);
    const stockQuantity = Number(quantity);
    const unitCost = Number(unit_cost ?? 0);

    if (
      !Number.isSafeInteger(branchId) ||
      branchId <= 0 ||
      !Number.isSafeInteger(itemId) ||
      itemId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid branch and inventory item IDs are required.",
      });
    }

    if (
      !Number.isFinite(stockQuantity) ||
      stockQuantity <= 0 ||
      !Number.isFinite(unitCost) ||
      unitCost < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be positive and unit cost cannot be negative.",
      });
    }

    const stockTypes = [
      "PURCHASE",
      "RETURN",
      "ADJUSTMENT_IN",
      "ADJUSTMENT_OUT",
      "WASTAGE",
      "USAGE",
    ];

    if (!stockTypes.includes(transaction_type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid stock transaction type.",
      });
    }

    if (notes !== undefined && notes !== null && typeof notes !== "string") {
      return res.status(400).json({
        success: false,
        message: "Notes must be text.",
      });
    }

    connection = await db.getConnection();

    await connection.beginTransaction();
    transactionStarted = true;

    // Verify branch belongs to this restaurant.
    const [branches] = await connection.execute(
      `SELECT id
       FROM branches
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1
       LIMIT 1`,
      [branchId, membership.restaurant_id],
    );

    if (branches.length === 0) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Active branch not found.",
      });
    }

    // Restrict branch-specific memberships.
    if (
      membership.branch_id !== null &&
      membership.branch_id !== undefined &&
      Number(membership.branch_id) !== branchId
    ) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(403).json({
        success: false,
        message: "You cannot manage stock for this branch.",
      });
    }

    // Verify inventory item belongs to this restaurant.
    const [items] = await connection.execute(
      `SELECT id
       FROM inventory_items
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1
       LIMIT 1`,
      [itemId, membership.restaurant_id],
    );

    if (items.length === 0) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Inventory item not found.",
      });
    }

    // Create branch stock record if it does not exist.
    await connection.execute(
      `INSERT INTO branch_inventory (
          restaurant_id,
          branch_id,
          inventory_item_id
       )
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE id = id`,
      [membership.restaurant_id, branchId, itemId],
    );

    // Lock stock record to prevent concurrent updates.
    const [stockRows] = await connection.execute(
      `SELECT id, current_quantity, average_cost
       FROM branch_inventory
       WHERE restaurant_id = ?
         AND branch_id = ?
         AND inventory_item_id = ?
       FOR UPDATE`,
      [membership.restaurant_id, branchId, itemId],
    );

    const stock = stockRows[0];
    const before = Number(stock.current_quantity);

    const increasesStock = ["PURCHASE", "RETURN", "ADJUSTMENT_IN"].includes(
      transaction_type,
    );

    const after = increasesStock
      ? before + stockQuantity
      : before - stockQuantity;

    if (after < 0) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(400).json({
        success: false,
        message: `Insufficient stock. Available quantity: ${before}.`,
      });
    }

    // Calculate weighted average cost for purchases.
    let averageCost = Number(stock.average_cost);

    if (transaction_type === "PURCHASE") {
      averageCost =
        after > 0
          ? (before * averageCost + stockQuantity * unitCost) / after
          : unitCost;
    }

    await connection.execute(
      `UPDATE branch_inventory
       SET current_quantity = ?,
           average_cost = ?
       WHERE id = ?`,
      [after, averageCost, stock.id],
    );

    // Record stock movement history.
    const [result] = await connection.execute(
      `INSERT INTO stock_transactions (
          restaurant_id,
          branch_id,
          inventory_item_id,
          transaction_type,
          quantity,
          quantity_before,
          quantity_after,
          unit_cost,
          notes,
          created_by_user_id
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        membership.restaurant_id,
        branchId,
        itemId,
        transaction_type,
        stockQuantity,
        before,
        after,
        unitCost,
        notes?.trim() || null,
        req.user.userId,
      ],
    );

    await connection.commit();
    transactionStarted = false;

    return res.status(201).json({
      success: true,
      message: "Stock updated successfully.",
      transaction_id: result.insertId,
      stock: {
        branch_id: branchId,
        inventory_item_id: itemId,
        transaction_type,
        quantity_before: before,
        quantity_changed: stockQuantity,
        quantity_after: after,
        average_cost: Number(averageCost.toFixed(2)),
      },
    });
  } catch (error) {
    if (connection && transactionStarted) {
      await connection.rollback();
    }

    console.error("Add stock error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update branch stock.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// ==========================================
// GET BRANCH-WISE INVENTORY STOCK

// ==========================================
// UPDATE BRANCH STOCK
// PUT /api/inventory/stock/:id
// ==========================================

exports.updateBranchStock = async (req, res) => {
  let connection;
  let transactionStarted = false;

  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update stock.",
      });
    }

    const stockId = Number(req.params.id);
    const desiredQuantity = Number(req.body.current_quantity);
    const reorderLevel = Number(req.body.reorder_level);
    const maximumStock =
      req.body.maximum_stock === "" ||
      req.body.maximum_stock === null ||
      req.body.maximum_stock === undefined
        ? null
        : Number(req.body.maximum_stock);

    if (!Number.isSafeInteger(stockId) || stockId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid stock record ID.",
      });
    }

    if (
      !Number.isFinite(desiredQuantity) ||
      desiredQuantity < 0 ||
      !Number.isFinite(reorderLevel) ||
      reorderLevel < 0 ||
      (maximumStock !== null &&
        (!Number.isFinite(maximumStock) || maximumStock < reorderLevel))
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter valid stock, reorder and maximum quantities.",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [rows] = await connection.execute(
      `SELECT
          bi.id,
          bi.restaurant_id,
          bi.branch_id,
          bi.inventory_item_id,
          bi.current_quantity,
          bi.average_cost,
          bi.reorder_level,
          bi.maximum_stock
       FROM branch_inventory bi
       WHERE bi.id = ?
         AND bi.restaurant_id = ?
         AND bi.is_active = 1
       FOR UPDATE`,
      [stockId, membership.restaurant_id],
    );

    if (rows.length === 0) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Active branch stock record not found.",
      });
    }

    const stock = rows[0];

    if (
      membership.branch_id !== null &&
      membership.branch_id !== undefined &&
      Number(membership.branch_id) !== Number(stock.branch_id)
    ) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(403).json({
        success: false,
        message: "You cannot update stock for this branch.",
      });
    }

    const before = Number(stock.current_quantity);
    const difference = Number((desiredQuantity - before).toFixed(3));

    await connection.execute(
      `UPDATE branch_inventory
       SET current_quantity = ?,
           reorder_level = ?,
           maximum_stock = ?
       WHERE id = ?
         AND restaurant_id = ?`,
      [
        desiredQuantity,
        reorderLevel,
        maximumStock,
        stockId,
        membership.restaurant_id,
      ],
    );

    // Record quantity changes as adjustment transactions.
    if (difference !== 0) {
      const transactionType =
        difference > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT";

      const [result] = await connection.execute(
        `INSERT INTO stock_transactions (
            restaurant_id,
            branch_id,
            inventory_item_id,
            transaction_type,
            quantity,
            quantity_before,
            quantity_after,
            unit_cost,
            notes,
            created_by_user_id
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          membership.restaurant_id,
          stock.branch_id,
          stock.inventory_item_id,
          transactionType,
          Math.abs(difference),
          before,
          desiredQuantity,
          Number(stock.average_cost),
          "Stock quantity changed through stock edit.",
          req.user.userId,
        ],
      );

      await connection.commit();
      transactionStarted = false;

      return res.json({
        success: true,
        message: "Branch stock updated and adjustment recorded.",
        transaction_id: result.insertId,
        quantity_before: before,
        quantity_after: desiredQuantity,
      });
    }

    await connection.commit();
    transactionStarted = false;

    return res.json({
      success: true,
      message: "Stock settings updated successfully.",
      quantity_before: before,
      quantity_after: desiredQuantity,
    });
  } catch (error) {
    if (connection && transactionStarted) {
      await connection.rollback();
    }

    console.error("Update branch stock error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update branch stock.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};


// ==========================================
// DEACTIVATE BRANCH STOCK
// DELETE /api/inventory/stock/:id
// ==========================================

exports.deleteBranchStock = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete stock records.",
      });
    }

    const stockId = Number(req.params.id);

    if (!Number.isSafeInteger(stockId) || stockId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid stock record ID.",
      });
    }

    const [rows] = await db.execute(
      `SELECT id, branch_id
       FROM branch_inventory
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1`,
      [stockId, membership.restaurant_id],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Active branch stock record not found.",
      });
    }

    if (
      membership.branch_id !== null &&
      membership.branch_id !== undefined &&
      Number(membership.branch_id) !== Number(rows[0].branch_id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete stock for this branch.",
      });
    }

    await db.execute(
      `UPDATE branch_inventory
       SET is_active = 0
       WHERE id = ?
         AND restaurant_id = ?`,
      [stockId, membership.restaurant_id],
    );

    return res.json({
      success: true,
      message: "Branch stock record deactivated. Transaction history is preserved.",
    });
  } catch (error) {
    console.error("Delete branch stock error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to deactivate branch stock.",
    });
  }
};

// GET /api/inventory/stock?branchId=1
// ==========================================

exports.getStock = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const branchId = Number(req.query.branchId);

    if (!Number.isSafeInteger(branchId) || branchId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid branchId is required.",
      });
    }

    // Verify the branch belongs to this restaurant.
    const [branches] = await db.execute(
      `SELECT id, branch_name
       FROM branches
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1
       LIMIT 1`,
      [branchId, membership.restaurant_id],
    );

    if (branches.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Branch not found.",
      });
    }

    // Restrict branch-specific memberships.
    if (
      membership.branch_id !== null &&
      membership.branch_id !== undefined &&
      Number(membership.branch_id) !== branchId
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot access stock for this branch.",
      });
    }

    const [stock] = await db.execute(
      `SELECT
          bi.id AS branch_inventory_id,
          bi.branch_id,
          b.branch_name,
          i.id AS inventory_item_id,
          i.item_name,
          i.item_code,
          i.unit,
          ic.category_name,
          bi.current_quantity,
          bi.reorder_level,
          bi.maximum_stock,
          bi.average_cost,
          CASE
            WHEN bi.current_quantity <= bi.reorder_level
            THEN 1
            ELSE 0
          END AS is_low_stock
       FROM branch_inventory bi
       INNER JOIN branches b
         ON b.id = bi.branch_id
        AND b.restaurant_id = bi.restaurant_id
       INNER JOIN inventory_items i
         ON i.id = bi.inventory_item_id
        AND i.restaurant_id = bi.restaurant_id
       LEFT JOIN inventory_categories ic
         ON ic.id = i.category_id
        AND ic.restaurant_id = i.restaurant_id
       WHERE bi.restaurant_id = ?
         AND bi.branch_id = ?
         AND bi.is_active = 1
         AND i.is_active = 1
       ORDER BY i.item_name ASC`,
      [membership.restaurant_id, branchId],
    );

    const lowStockCount = stock.filter(
      (item) => Number(item.is_low_stock) === 1,
    ).length;

    return res.status(200).json({
      success: true,
      branch: branches[0],
      count: stock.length,
      low_stock_count: lowStockCount,
      stock,
    });
  } catch (error) {
    console.error("Get branch stock error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch branch stock.",
    });
  }
};


 // ==========================================
 // GET INVENTORY TRANSACTION HISTORY
 // GET /api/inventory/transactions?branchId=1
 // ==========================================

exports.getTransactions = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found."
      });
    }

    const branchId = Number(req.query.branchId);

    if (!Number.isSafeInteger(branchId) || branchId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid branchId is required."
      });
    }

    // Verify branch belongs to this restaurant.
    const [branches] = await db.execute(
      `SELECT id, branch_name
       FROM branches
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1
       LIMIT 1`,
      [branchId, membership.restaurant_id]
    );

    if (branches.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Branch not found."
      });
    }

    // Restrict branch-specific memberships.
    if (
      membership.branch_id !== null &&
      membership.branch_id !== undefined &&
      Number(membership.branch_id) !== branchId
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot view transactions for this branch."
      });
    }

    const [transactions] = await db.execute(
      `SELECT
          st.id,
          st.transaction_type,
          st.quantity,
          st.quantity_before,
          st.quantity_after,
          st.unit_cost,
          st.reference_type,
          st.reference_id,
          st.notes,
          st.created_at,
          i.item_name,
          i.item_code,
          i.unit,
          b.branch_name,
          u.name AS created_by_name
       FROM stock_transactions st
       INNER JOIN inventory_items i
         ON i.id = st.inventory_item_id
        AND i.restaurant_id = st.restaurant_id
       INNER JOIN branches b
         ON b.id = st.branch_id
        AND b.restaurant_id = st.restaurant_id
       LEFT JOIN users u
         ON u.id = st.created_by_user_id
       WHERE st.restaurant_id = ?
         AND st.branch_id = ?
       ORDER BY st.created_at DESC, st.id DESC`,
      [membership.restaurant_id, branchId]
    );

    return res.status(200).json({
      success: true,
      branch: branches[0],
      count: transactions.length,
      transactions
    });

  } catch (error) {
    console.error("Get inventory transactions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load inventory transaction history."
    });
  }
};

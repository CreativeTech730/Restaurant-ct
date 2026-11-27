
const { sql, getPool } = require("../config/sqlServer");

const adminRoles = ["owner", "admin", "manager"];

async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1) restaurant_id, branch_id, role
      FROM restaurant_memberships
      WHERE user_id = @userId AND status = 'active'
      ORDER BY id ASC
    `);

  return result.recordset[0] || null;
}

function validId(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function isAdmin(membership) {
  return membership && adminRoles.includes(membership.role);
}

function branchAllowed(membership, branchId) {
  return membership.branch_id == null ||
    Number(membership.branch_id) === Number(branchId);
}

function duplicateError(error) {
  return error.number === 2601 || error.number === 2627;
}

// ==========================================
// GET INVENTORY CATEGORIES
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

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT id, category_name, description, is_active,
               created_at, updated_at
        FROM inventory_categories
        WHERE restaurant_id = @restaurantId
        ORDER BY category_name ASC
      `);

    return res.json({
      success: true,
      count: result.recordset.length,
      categories: result.recordset,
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
// ==========================================

exports.createCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!isAdmin(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create categories.",
      });
    }

    const { category_name, description } = req.body;

    if (
      typeof category_name !== "string" ||
      !category_name.trim() ||
      category_name.trim().length > 120
    ) {
      return res.status(400).json({
        success: false,
        message: "Category name is required and cannot exceed 120 characters.",
      });
    }

    const categoryName = category_name.trim();
    const pool = await getPool();

    const existing = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("categoryName", sql.NVarChar(120), categoryName)
      .query(`
        SELECT TOP (1) id
        FROM inventory_categories
        WHERE restaurant_id = @restaurantId
          AND category_name = @categoryName
      `);

    if (existing.recordset.length) {
      return res.status(409).json({
        success: false,
        message: "This inventory category already exists.",
      });
    }

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("categoryName", sql.NVarChar(120), categoryName)
      .input(
        "description",
        sql.NVarChar(sql.MAX),
        description?.trim() || null
      )
      .query(`
        INSERT INTO inventory_categories
          (restaurant_id, category_name, description)
        OUTPUT INSERTED.id
        VALUES
          (@restaurantId, @categoryName, @description)
      `);

    return res.status(201).json({
      success: true,
      message: "Inventory category created successfully.",
      category: {
        id: result.recordset[0].id,
        category_name: categoryName,
        description: description?.trim() || null,
      },
    });
  } catch (error) {
    console.error("Create inventory category error:", error);

    if (duplicateError(error)) {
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
// ==========================================

exports.updateCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!isAdmin(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update categories.",
      });
    }

    const categoryId = Number(req.params.id);
    const { category_name, description } = req.body;

    if (!validId(categoryId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    if (
      typeof category_name !== "string" ||
      !category_name.trim() ||
      category_name.trim().length > 120
    ) {
      return res.status(400).json({
        success: false,
        message: "Category name is required.",
      });
    }

    const pool = await getPool();
    const categoryName = category_name.trim();

    const existing = await pool.request()
      .input("id", sql.BigInt, categoryId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id
        FROM inventory_categories
        WHERE id = @id AND restaurant_id = @restaurantId
      `);

    if (!existing.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Inventory category not found.",
      });
    }

    const duplicate = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("categoryName", sql.NVarChar(120), categoryName)
      .input("id", sql.BigInt, categoryId)
      .query(`
        SELECT TOP (1) id
        FROM inventory_categories
        WHERE restaurant_id = @restaurantId
          AND category_name = @categoryName
          AND id <> @id
      `);

    if (duplicate.recordset.length) {
      return res.status(409).json({
        success: false,
        message: "Another category already uses this name.",
      });
    }

    await pool.request()
      .input("id", sql.BigInt, categoryId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("categoryName", sql.NVarChar(120), categoryName)
      .input(
        "description",
        sql.NVarChar(sql.MAX),
        description?.trim() || null
      )
      .query(`
        UPDATE inventory_categories
        SET category_name = @categoryName,
            description = @description
        WHERE id = @id AND restaurant_id = @restaurantId
      `);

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
// ==========================================

exports.deleteCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!isAdmin(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to deactivate categories.",
      });
    }

    const categoryId = Number(req.params.id);

    if (!validId(categoryId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("id", sql.BigInt, categoryId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE inventory_categories
        SET is_active = 0
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!result.rowsAffected[0]) {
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

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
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
        WHERE i.restaurant_id = @restaurantId
        ORDER BY i.item_name ASC
      `);

    return res.json({
      success: true,
      count: result.recordset.length,
      items: result.recordset,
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
// ==========================================

exports.createItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!isAdmin(membership)) {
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

    if (
      typeof unit !== "string" ||
      !unit.trim() ||
      unit.trim().length > 30
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid measurement unit is required.",
      });
    }

    const categoryId =
      category_id == null || category_id === ""
        ? null
        : Number(category_id);

    const minimumStock = Number(minimum_stock ?? 0);
    const purchasePrice = Number(purchase_price ?? 0);

    if (
      (categoryId !== null && !validId(categoryId)) ||
      !Number.isFinite(minimumStock) ||
      minimumStock < 0 ||
      !Number.isFinite(purchasePrice) ||
      purchasePrice < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid category, minimum stock or purchase price.",
      });
    }

    if (
      item_code != null &&
      (typeof item_code !== "string" || item_code.trim().length > 50)
    ) {
      return res.status(400).json({
        success: false,
        message: "Item code cannot exceed 50 characters.",
      });
    }

    if (description != null && typeof description !== "string") {
      return res.status(400).json({
        success: false,
        message: "Description must be text.",
      });
    }

    const pool = await getPool();

    if (categoryId !== null) {
      const category = await pool.request()
        .input("categoryId", sql.BigInt, categoryId)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          SELECT TOP (1) id
          FROM inventory_categories
          WHERE id = @categoryId
            AND restaurant_id = @restaurantId
            AND is_active = 1
        `);

      if (!category.recordset.length) {
        return res.status(400).json({
          success: false,
          message: "Selected inventory category was not found or is inactive.",
        });
      }
    }

    const normalizedCode = item_code?.trim() || null;

    if (normalizedCode) {
      const duplicate = await pool.request()
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("itemCode", sql.NVarChar(50), normalizedCode)
        .query(`
          SELECT TOP (1) id
          FROM inventory_items
          WHERE restaurant_id = @restaurantId
            AND item_code = @itemCode
        `);

      if (duplicate.recordset.length) {
        return res.status(409).json({
          success: false,
          message: "This inventory item code already exists.",
        });
      }
    }

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("categoryId", sql.BigInt, categoryId)
      .input("itemName", sql.NVarChar(150), item_name.trim())
      .input("itemCode", sql.NVarChar(50), normalizedCode)
      .input("description", sql.NVarChar(sql.MAX), description?.trim() || null)
      .input("unit", sql.NVarChar(30), unit.trim())
      .input("minimumStock", sql.Decimal(18, 3), minimumStock)
      .input("purchasePrice", sql.Decimal(18, 2), purchasePrice)
      .query(`
        INSERT INTO inventory_items (
          restaurant_id, category_id, item_name, item_code,
          description, unit, minimum_stock, purchase_price
        )
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId, @categoryId, @itemName, @itemCode,
          @description, @unit, @minimumStock, @purchasePrice
        )
      `);

    return res.status(201).json({
      success: true,
      message: "Inventory item created successfully.",
      item: {
        id: result.recordset[0].id,
        item_name: item_name.trim(),
        item_code: normalizedCode,
        unit: unit.trim(),
        minimum_stock: minimumStock,
        purchase_price: purchasePrice,
      },
    });
  } catch (error) {
    console.error("Create inventory item error:", error);

    if (duplicateError(error)) {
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
// UPDATE INVENTORY ITEM
// ==========================================

exports.updateItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!isAdmin(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update inventory items.",
      });
    }

    const itemId = Number(req.params.id);

    if (!validId(itemId)) {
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
      item_name.trim().length > 150 ||
      typeof unit !== "string" ||
      !unit.trim() ||
      unit.trim().length > 30
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid item name and measurement unit are required.",
      });
    }

    const categoryId =
      category_id == null || category_id === ""
        ? null
        : Number(category_id);

    const minimumStock = Number(minimum_stock ?? 0);
    const purchasePrice = Number(purchase_price ?? 0);

    if (
      (categoryId !== null && !validId(categoryId)) ||
      !Number.isFinite(minimumStock) ||
      minimumStock < 0 ||
      !Number.isFinite(purchasePrice) ||
      purchasePrice < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid category, minimum stock or purchase price.",
      });
    }

    if (
      item_code != null &&
      (typeof item_code !== "string" || item_code.trim().length > 50)
    ) {
      return res.status(400).json({
        success: false,
        message: "Item code cannot exceed 50 characters.",
      });
    }

    if (description != null && typeof description !== "string") {
      return res.status(400).json({
        success: false,
        message: "Description must be text.",
      });
    }

    const pool = await getPool();

    const existing = await pool.request()
      .input("id", sql.BigInt, itemId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id
        FROM inventory_items
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!existing.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Active inventory item not found.",
      });
    }

    if (categoryId !== null) {
      const category = await pool.request()
        .input("categoryId", sql.BigInt, categoryId)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          SELECT TOP (1) id
          FROM inventory_categories
          WHERE id = @categoryId
            AND restaurant_id = @restaurantId
            AND is_active = 1
        `);

      if (!category.recordset.length) {
        return res.status(400).json({
          success: false,
          message: "Selected category was not found or is inactive.",
        });
      }
    }

    const normalizedCode = item_code?.trim() || null;

    if (normalizedCode) {
      const duplicate = await pool.request()
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("itemCode", sql.NVarChar(50), normalizedCode)
        .input("id", sql.BigInt, itemId)
        .query(`
          SELECT TOP (1) id
          FROM inventory_items
          WHERE restaurant_id = @restaurantId
            AND item_code = @itemCode
            AND id <> @id
        `);

      if (duplicate.recordset.length) {
        return res.status(409).json({
          success: false,
          message: "Another inventory item already uses this code.",
        });
      }
    }

    await pool.request()
      .input("id", sql.BigInt, itemId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("categoryId", sql.BigInt, categoryId)
      .input("itemName", sql.NVarChar(150), item_name.trim())
      .input("itemCode", sql.NVarChar(50), normalizedCode)
      .input("description", sql.NVarChar(sql.MAX), description?.trim() || null)
      .input("unit", sql.NVarChar(30), unit.trim())
      .input("minimumStock", sql.Decimal(18, 3), minimumStock)
      .input("purchasePrice", sql.Decimal(18, 2), purchasePrice)
      .query(`
        UPDATE inventory_items
        SET category_id = @categoryId,
            item_name = @itemName,
            item_code = @itemCode,
            description = @description,
            unit = @unit,
            minimum_stock = @minimumStock,
            purchase_price = @purchasePrice
        WHERE id = @id AND restaurant_id = @restaurantId
      `);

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
// ==========================================

exports.deleteItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!isAdmin(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to deactivate inventory items.",
      });
    }

    const itemId = Number(req.params.id);

    if (!validId(itemId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory item ID.",
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("id", sql.BigInt, itemId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE inventory_items
        SET is_active = 0
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!result.rowsAffected[0]) {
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

// ==========================================
// ADD STOCK TO A BRANCH
// ==========================================

exports.addStock = async (req, res) => {
  let transaction;

  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!isAdmin(membership)) {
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

    if (!validId(branchId) || !validId(itemId)) {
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
      "PURCHASE", "RETURN", "ADJUSTMENT_IN",
      "ADJUSTMENT_OUT", "WASTAGE", "USAGE",
    ];

    if (!stockTypes.includes(transaction_type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid stock transaction type.",
      });
    }

    if (notes != null && typeof notes !== "string") {
      return res.status(400).json({
        success: false,
        message: "Notes must be text.",
      });
    }

    if (!branchAllowed(membership, branchId)) {
      return res.status(403).json({
        success: false,
        message: "You cannot manage stock for this branch.",
      });
    }

    const pool = await getPool();
    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    const branchResult = await new sql.Request(transaction)
      .input("branchId", sql.BigInt, branchId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id
        FROM branches WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @branchId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!branchResult.recordset.length) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: "Active branch not found.",
      });
    }

    const itemResult = await new sql.Request(transaction)
      .input("itemId", sql.BigInt, itemId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id
        FROM inventory_items WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @itemId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!itemResult.recordset.length) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: "Inventory item not found.",
      });
    }

    await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branchId)
      .input("itemId", sql.BigInt, itemId)
      .query(`
        IF NOT EXISTS (
          SELECT 1
          FROM branch_inventory WITH (UPDLOCK, HOLDLOCK)
          WHERE restaurant_id = @restaurantId
            AND branch_id = @branchId
            AND inventory_item_id = @itemId
        )
        BEGIN
          INSERT INTO branch_inventory (
            restaurant_id, branch_id, inventory_item_id
          )
          VALUES (@restaurantId, @branchId, @itemId);
        END
      `);

    const stockResult = await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branchId)
      .input("itemId", sql.BigInt, itemId)
      .query(`
        SELECT TOP (1) id, current_quantity, average_cost
        FROM branch_inventory WITH (UPDLOCK, HOLDLOCK)
        WHERE restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND inventory_item_id = @itemId
      `);

    const stock = stockResult.recordset[0];
    const before = Number(stock.current_quantity || 0);
    const increasesStock = [
      "PURCHASE", "RETURN", "ADJUSTMENT_IN",
    ].includes(transaction_type);

    const after = increasesStock
      ? before + stockQuantity
      : before - stockQuantity;

    if (after < 0) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Insufficient stock. Available quantity: ${before}.`,
      });
    }

    let averageCost = Number(stock.average_cost || 0);

    if (transaction_type === "PURCHASE") {
      averageCost = after > 0
        ? (before * averageCost + stockQuantity * unitCost) / after
        : unitCost;
    }

    await new sql.Request(transaction)
      .input("id", sql.BigInt, stock.id)
      .input("quantity", sql.Decimal(18, 3), after)
      .input("averageCost", sql.Decimal(18, 2), averageCost)
      .query(`
        UPDATE branch_inventory
        SET current_quantity = @quantity,
            average_cost = @averageCost
        WHERE id = @id
      `);

    const insertResult = await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branchId)
      .input("itemId", sql.BigInt, itemId)
      .input("type", sql.NVarChar(30), transaction_type)
      .input("quantity", sql.Decimal(18, 3), stockQuantity)
      .input("before", sql.Decimal(18, 3), before)
      .input("after", sql.Decimal(18, 3), after)
      .input("unitCost", sql.Decimal(18, 2), unitCost)
      .input("notes", sql.NVarChar(sql.MAX), notes?.trim() || null)
      .input("userId", sql.BigInt, req.user.userId)
      .query(`
        INSERT INTO stock_transactions (
          restaurant_id, branch_id, inventory_item_id,
          transaction_type, quantity, quantity_before,
          quantity_after, unit_cost, notes, created_by_user_id
        )
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId, @branchId, @itemId,
          @type, @quantity, @before,
          @after, @unitCost, @notes, @userId
        )
      `);

    await transaction.commit();

    return res.status(201).json({
      success: true,
      message: "Stock updated successfully.",
      transaction_id: insertResult.recordset[0].id,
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
    if (transaction && transaction._aborted !== true) {
      try {
        await transaction.rollback();
      } catch (_) {}
    }

    console.error("Add stock error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update branch stock.",
    });
  }
};

// ==========================================
// UPDATE BRANCH STOCK
// ==========================================

exports.updateBranchStock = async (req, res) => {
  let transaction;

  try {
    const membership = await getMembership(req.user.userId);

    if (!isAdmin(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update stock.",
      });
    }

    const stockId = Number(req.params.id);
    const desiredQuantity = Number(req.body.current_quantity);
    const reorderLevel = Number(req.body.reorder_level);

    const maximumStock =
      req.body.maximum_stock == null || req.body.maximum_stock === ""
        ? null
        : Number(req.body.maximum_stock);

    if (!validId(stockId)) {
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

    const pool = await getPool();
    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    const result = await new sql.Request(transaction)
      .input("id", sql.BigInt, stockId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1)
          id, restaurant_id, branch_id, inventory_item_id,
          current_quantity, average_cost, reorder_level, maximum_stock
        FROM branch_inventory WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!result.recordset.length) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: "Active branch stock record not found.",
      });
    }

    const stock = result.recordset[0];

    if (!branchAllowed(membership, stock.branch_id)) {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        message: "You cannot update stock for this branch.",
      });
    }

    const before = Number(stock.current_quantity);
    const difference = Number((desiredQuantity - before).toFixed(3));

    await new sql.Request(transaction)
      .input("id", sql.BigInt, stockId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("quantity", sql.Decimal(18, 3), desiredQuantity)
      .input("reorderLevel", sql.Decimal(18, 3), reorderLevel)
      .input("maximumStock", sql.Decimal(18, 3), maximumStock)
      .query(`
        UPDATE branch_inventory
        SET current_quantity = @quantity,
            reorder_level = @reorderLevel,
            maximum_stock = @maximumStock
        WHERE id = @id AND restaurant_id = @restaurantId
      `);

    let transactionId = null;

    if (difference !== 0) {
      const type = difference > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT";

      const inserted = await new sql.Request(transaction)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("branchId", sql.BigInt, stock.branch_id)
        .input("itemId", sql.BigInt, stock.inventory_item_id)
        .input("type", sql.NVarChar(30), type)
        .input("quantity", sql.Decimal(18, 3), Math.abs(difference))
        .input("before", sql.Decimal(18, 3), before)
        .input("after", sql.Decimal(18, 3), desiredQuantity)
        .input("unitCost", sql.Decimal(18, 2), Number(stock.average_cost))
        .input("userId", sql.BigInt, req.user.userId)
        .query(`
          INSERT INTO stock_transactions (
            restaurant_id, branch_id, inventory_item_id,
            transaction_type, quantity, quantity_before,
            quantity_after, unit_cost, notes, created_by_user_id
          )
          OUTPUT INSERTED.id
          VALUES (
            @restaurantId, @branchId, @itemId,
            @type, @quantity, @before,
            @after, @unitCost,
            'Stock quantity changed through stock edit.',
            @userId
          )
        `);

      transactionId = inserted.recordset[0].id;
    }

    await transaction.commit();

    return res.json({
      success: true,
      message: difference !== 0
        ? "Branch stock updated and adjustment recorded."
        : "Stock settings updated successfully.",
      ...(transactionId ? { transaction_id: transactionId } : {}),
      quantity_before: before,
      quantity_after: desiredQuantity,
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (_) {}
    }

    console.error("Update branch stock error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update branch stock.",
    });
  }
};

// ==========================================
// DEACTIVATE BRANCH STOCK
// ==========================================

exports.deleteBranchStock = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!isAdmin(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete stock records.",
      });
    }

    const stockId = Number(req.params.id);

    if (!validId(stockId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid stock record ID.",
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("id", sql.BigInt, stockId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id, branch_id
        FROM branch_inventory
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!result.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Active branch stock record not found.",
      });
    }

    if (!branchAllowed(membership, result.recordset[0].branch_id)) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete stock for this branch.",
      });
    }

    await pool.request()
      .input("id", sql.BigInt, stockId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE branch_inventory
        SET is_active = 0
        WHERE id = @id AND restaurant_id = @restaurantId
      `);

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

// ==========================================
// GET BRANCH-WISE INVENTORY STOCK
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

    if (!validId(branchId)) {
      return res.status(400).json({
        success: false,
        message: "A valid branchId is required.",
      });
    }

    if (!branchAllowed(membership, branchId)) {
      return res.status(403).json({
        success: false,
        message: "You cannot access stock for this branch.",
      });
    }

    const pool = await getPool();

    const branchResult = await pool.request()
      .input("branchId", sql.BigInt, branchId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id, branch_name
        FROM branches
        WHERE id = @branchId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!branchResult.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Branch not found.",
      });
    }

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        SELECT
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
            WHEN bi.current_quantity <= bi.reorder_level THEN 1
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
        WHERE bi.restaurant_id = @restaurantId
          AND bi.branch_id = @branchId
          AND bi.is_active = 1
          AND i.is_active = 1
        ORDER BY i.item_name ASC
      `);

    const stock = result.recordset;
    const lowStockCount = stock.filter(
      (item) => Number(item.is_low_stock) === 1
    ).length;

    return res.status(200).json({
      success: true,
      branch: branchResult.recordset[0],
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
// ==========================================

exports.getTransactions = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const branchId = Number(req.query.branchId);

    if (!validId(branchId)) {
      return res.status(400).json({
        success: false,
        message: "A valid branchId is required.",
      });
    }

    if (!branchAllowed(membership, branchId)) {
      return res.status(403).json({
        success: false,
        message: "You cannot view transactions for this branch.",
      });
    }

    const pool = await getPool();

    const branchResult = await pool.request()
      .input("branchId", sql.BigInt, branchId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id, branch_name
        FROM branches
        WHERE id = @branchId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!branchResult.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Branch not found.",
      });
    }

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        SELECT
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
        WHERE st.restaurant_id = @restaurantId
          AND st.branch_id = @branchId
        ORDER BY st.created_at DESC, st.id DESC
      `);

    return res.status(200).json({
      success: true,
      branch: branchResult.recordset[0],
      count: result.recordset.length,
      transactions: result.recordset,
    });
  } catch (error) {
    console.error("Get inventory transactions error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load inventory transaction history.",
    });
  }
};

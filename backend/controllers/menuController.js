
const { sql, getPool } = require("../config/sqlServer");
const fs = require("fs");
const path = require("path");

// ==========================================
// MENU IMAGE HELPER
// ==========================================

function deleteMenuImage(imagePath) {
  if (!imagePath || !imagePath.startsWith("/uploads/menu-items/")) {
    return;
  }

  const filename = path.basename(imagePath);

  const filePath = path.join(
    __dirname,
    "..",
    "uploads",
    "menu-items",
    filename
  );

  fs.unlink(filePath, (error) => {
    if (error && error.code !== "ENOENT") {
      console.error("Menu image deletion error:", error);
    }
  });
}

// ==========================================
// COMMON HELPERS
// ==========================================

function isDuplicateError(error) {
  return (
    error.number === 2601 ||
    error.number === 2627 ||
    error.code === "EREQUEST" &&
      /duplicate key|unique constraint/i.test(error.message || "")
  );
}

function isForeignKeyError(error) {
  return (
    error.number === 547 ||
    error.code === "EREQUEST" &&
      /foreign key constraint/i.test(error.message || "")
  );
}

function toBoolean(value, defaultValue = true) {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }

  if (typeof value === "boolean") {
    return value;
  }

  return ["true", "1", "yes"].includes(
    String(value).toLowerCase()
  );
}

async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1)
        restaurant_id,
        role
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY id ASC
    `);

  return result.recordset[0] || null;
}

async function validateCategory(categoryId, restaurantId) {
  if (
    categoryId === null ||
    categoryId === undefined ||
    categoryId === ""
  ) {
    return true;
  }

  const pool = await getPool();

  const result = await pool.request()
    .input("categoryId", sql.BigInt, categoryId)
    .input("restaurantId", sql.BigInt, restaurantId)
    .query(`
      SELECT TOP (1) id
      FROM menu_categories
      WHERE id = @categoryId
        AND restaurant_id = @restaurantId
    `);

  return result.recordset.length > 0;
}

function normalizeFoodType(foodType, defaultValue = "VEG") {
  const normalized = (foodType || defaultValue)
    .trim()
    .toUpperCase();

  const validFoodTypes = ["VEG", "NON_VEG", "EGG"];

  if (!validFoodTypes.includes(normalized)) {
    return null;
  }

  return normalized;
}

// ==========================================
// CATEGORY APIs
// ==========================================

// GET /api/menu/categories
exports.getCategories = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found"
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
          id,
          category_name,
          description,
          display_order,
          is_active,
          created_at
        FROM menu_categories
        WHERE restaurant_id = @restaurantId
        ORDER BY display_order ASC, category_name ASC
      `);

    return res.json({
      success: true,
      categories: result.recordset
    });
  } catch (error) {
    console.error("Get categories error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch categories"
    });
  }
};

// POST /api/menu/categories
exports.createCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found"
      });
    }

    if (!["owner", "admin"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create categories"
      });
    }

    const {
      category_name,
      description,
      display_order
    } = req.body;

    if (!category_name || !category_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required"
      });
    }

    if (category_name.trim().length > 100) {
      return res.status(400).json({
        success: false,
        message: "Category name cannot exceed 100 characters"
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("categoryName", sql.NVarChar(100), category_name.trim())
      .input("description", sql.NVarChar(sql.MAX), description || null)
      .input(
        "displayOrder",
        sql.Int,
        Number.isInteger(Number(display_order))
          ? Number(display_order)
          : 0
      )
      .query(`
        INSERT INTO menu_categories (
          restaurant_id,
          category_name,
          description,
          display_order
        )
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId,
          @categoryName,
          @description,
          @displayOrder
        )
      `);

    return res.status(201).json({
      success: true,
      message: "Category created successfully",
      categoryId: result.recordset[0].id
    });
  } catch (error) {
    console.error("Create category error:", error);

    if (isDuplicateError(error)) {
      return res.status(409).json({
        success: false,
        message: "This category already exists"
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create category"
    });
  }
};

// PUT /api/menu/categories/:id
exports.updateCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found"
      });
    }

    if (!["owner", "admin"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update categories"
      });
    }

    const {
      category_name,
      description,
      display_order,
      is_active
    } = req.body;

    if (!category_name || !category_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required"
      });
    }

    if (category_name.trim().length > 100) {
      return res.status(400).json({
        success: false,
        message: "Category name cannot exceed 100 characters"
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("categoryName", sql.NVarChar(100), category_name.trim())
      .input("description", sql.NVarChar(sql.MAX), description || null)
      .input(
        "displayOrder",
        sql.Int,
        Number.isInteger(Number(display_order))
          ? Number(display_order)
          : 0
      )
      .input("isActive", sql.Bit, toBoolean(is_active))
      .input("categoryId", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE menu_categories
        SET
          category_name = @categoryName,
          description = @description,
          display_order = @displayOrder,
          is_active = @isActive
        WHERE id = @categoryId
          AND restaurant_id = @restaurantId
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        message: "Category not found"
      });
    }

    return res.json({
      success: true,
      message: "Category updated successfully"
    });
  } catch (error) {
    console.error("Update category error:", error);

    if (isDuplicateError(error)) {
      return res.status(409).json({
        success: false,
        message: "This category already exists"
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update category"
    });
  }
};

// DELETE /api/menu/categories/:id
exports.deleteCategory = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found"
      });
    }

    if (!["owner", "admin"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete categories"
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("categoryId", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        DELETE FROM menu_categories
        WHERE id = @categoryId
          AND restaurant_id = @restaurantId
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        message: "Category not found"
      });
    }

    return res.json({
      success: true,
      message: "Category deleted successfully"
    });
  } catch (error) {
    console.error("Delete category error:", error);

    if (isForeignKeyError(error)) {
      return res.status(409).json({
        success: false,
        message:
          "This category contains menu items. Move or remove those items before deleting it."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to delete category"
    });
  }
};

// ==========================================
// MENU ITEM APIs
// ==========================================

// GET /api/menu/items
exports.getMenuItems = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found"
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
          mi.id,
          mi.category_id,
          mc.category_name,
          mi.item_name,
          mi.item_code,
          mi.description,
          mi.image_path,
          mi.food_type,
          mi.price,
          mi.gst_rate,
          mi.preparation_time_minutes,
          mi.is_available,
          mi.is_active,
          mi.display_order
        FROM menu_items mi
        LEFT JOIN menu_categories mc
          ON mc.id = mi.category_id
          AND mc.restaurant_id = mi.restaurant_id
        WHERE mi.restaurant_id = @restaurantId
        ORDER BY mi.display_order ASC, mi.item_name ASC
      `);

    return res.json({
      success: true,
      items: result.recordset
    });
  } catch (error) {
    console.error("Get menu items error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch menu items"
    });
  }
};

// ==========================================
// CREATE MENU ITEM
// POST /api/menu/items
// ==========================================

exports.createMenuItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found"
      });
    }

    if (!["owner", "admin", "manager"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create menu items"
      });
    }

    const {
      category_id,
      item_name,
      item_code,
      description,
      food_type,
      price,
      gst_rate,
      preparation_time_minutes,
      display_order
    } = req.body;

    if (!item_name || !item_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Item name is required"
      });
    }

    if (item_name.trim().length > 150) {
      return res.status(400).json({
        success: false,
        message: "Item name cannot exceed 150 characters"
      });
    }

    const normalizedFoodType = normalizeFoodType(food_type);

    if (!normalizedFoodType) {
      return res.status(400).json({
        success: false,
        message: "Food type must be VEG, NON_VEG, or EGG"
      });
    }

    const itemPrice = Number(price);
    const gstRate = Number(gst_rate || 0);

    if (
      !Number.isFinite(itemPrice) ||
      itemPrice < 0 ||
      itemPrice > 9999999999.99
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid non-negative price in rupees"
      });
    }

    if (
      !Number.isFinite(gstRate) ||
      gstRate < 0 ||
      gstRate > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "GST rate must be between 0 and 100"
      });
    }

    if (
      category_id &&
      !(await validateCategory(category_id, membership.restaurant_id))
    ) {
      return res.status(400).json({
        success: false,
        message: "Selected category does not belong to your restaurant"
      });
    }

    const imagePath = req.file
      ? `/uploads/menu-items/${req.file.filename}`
      : null;

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("categoryId", sql.BigInt, category_id || null)
      .input("itemName", sql.NVarChar(150), item_name.trim())
      .input("itemCode", sql.NVarChar(100), item_code || null)
      .input("description", sql.NVarChar(sql.MAX), description || null)
      .input("imagePath", sql.NVarChar(500), imagePath)
      .input("foodType", sql.NVarChar(20), normalizedFoodType)
      .input("price", sql.Decimal(18, 2), itemPrice)
      .input("gstRate", sql.Decimal(5, 2), gstRate)
      .input(
        "preparationTime",
        sql.Int,
        preparation_time_minutes
          ? Number(preparation_time_minutes)
          : null
      )
      .input(
        "displayOrder",
        sql.Int,
        Number.isInteger(Number(display_order))
          ? Number(display_order)
          : 0
      )
      .query(`
        INSERT INTO menu_items (
          restaurant_id,
          category_id,
          item_name,
          item_code,
          description,
          image_path,
          food_type,
          price,
          gst_rate,
          preparation_time_minutes,
          display_order
        )
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId,
          @categoryId,
          @itemName,
          @itemCode,
          @description,
          @imagePath,
          @foodType,
          @price,
          @gstRate,
          @preparationTime,
          @displayOrder
        )
      `);

    return res.status(201).json({
      success: true,
      message: "Menu item created successfully",
      itemId: result.recordset[0].id
    });
  } catch (error) {
    console.error("Create menu item error:", error);

    if (isDuplicateError(error)) {
      return res.status(409).json({
        success: false,
        message: "This item code already exists"
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create menu item"
    });
  }
};

// ==========================================
// UPDATE MENU ITEM
// PUT /api/menu/items/:id
// ==========================================

exports.updateMenuItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found"
      });
    }

    if (!["owner", "admin", "manager"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update menu items"
      });
    }

    const {
      category_id,
      item_name,
      item_code,
      description,
      food_type,
      price,
      gst_rate,
      preparation_time_minutes,
      display_order,
      is_available,
      is_active,
      remove_image
    } = req.body;

    if (!item_name || !item_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Item name is required"
      });
    }

    if (item_name.trim().length > 150) {
      return res.status(400).json({
        success: false,
        message: "Item name cannot exceed 150 characters"
      });
    }

    const normalizedFoodType = normalizeFoodType(food_type, "");

    if (!normalizedFoodType) {
      return res.status(400).json({
        success: false,
        message: "Food type must be VEG, NON_VEG, or EGG"
      });
    }

    const itemPrice = Number(price);
    const gstRate = Number(gst_rate);

    if (
      !Number.isFinite(itemPrice) ||
      itemPrice < 0 ||
      itemPrice > 9999999999.99
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid non-negative price in rupees"
      });
    }

    if (
      !Number.isFinite(gstRate) ||
      gstRate < 0 ||
      gstRate > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "GST rate must be between 0 and 100"
      });
    }

    if (
      category_id &&
      !(await validateCategory(category_id, membership.restaurant_id))
    ) {
      return res.status(400).json({
        success: false,
        message: "Selected category does not belong to your restaurant"
      });
    }

    const pool = await getPool();

    // Get the current image and confirm item ownership.
    const existingResult = await pool.request()
      .input("itemId", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT image_path
        FROM menu_items
        WHERE id = @itemId
          AND restaurant_id = @restaurantId
      `);

    if (existingResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Menu item not found"
      });
    }

    const oldImagePath = existingResult.recordset[0].image_path;

    // Keep the old image unless a new one is uploaded or removal is requested.
    let imagePath = oldImagePath;

    if (req.file) {
      imagePath = `/uploads/menu-items/${req.file.filename}`;
    } else if (remove_image === "true" || remove_image === true) {
      imagePath = null;
    }

    const updateResult = await pool.request()
      .input("categoryId", sql.BigInt, category_id || null)
      .input("itemName", sql.NVarChar(150), item_name.trim())
      .input("itemCode", sql.NVarChar(100), item_code || null)
      .input("description", sql.NVarChar(sql.MAX), description || null)
      .input("imagePath", sql.NVarChar(500), imagePath)
      .input("foodType", sql.NVarChar(20), normalizedFoodType)
      .input("price", sql.Decimal(18, 2), itemPrice)
      .input("gstRate", sql.Decimal(5, 2), gstRate)
      .input(
        "preparationTime",
        sql.Int,
        preparation_time_minutes
          ? Number(preparation_time_minutes)
          : null
      )
      .input(
        "displayOrder",
        sql.Int,
        Number.isInteger(Number(display_order))
          ? Number(display_order)
          : 0
      )
      .input("isAvailable", sql.Bit, toBoolean(is_available))
      .input("isActive", sql.Bit, toBoolean(is_active))
      .input("itemId", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE menu_items
        SET
          category_id = @categoryId,
          item_name = @itemName,
          item_code = @itemCode,
          description = @description,
          image_path = @imagePath,
          food_type = @foodType,
          price = @price,
          gst_rate = @gstRate,
          preparation_time_minutes = @preparationTime,
          display_order = @displayOrder,
          is_available = @isAvailable,
          is_active = @isActive
        WHERE id = @itemId
          AND restaurant_id = @restaurantId
      `);

    if (updateResult.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        message: "Menu item not found"
      });
    }

    // Delete the old file only after the database update succeeds.
    if (oldImagePath && oldImagePath !== imagePath) {
      deleteMenuImage(oldImagePath);
    }

    return res.json({
      success: true,
      message: "Menu item updated successfully"
    });
  } catch (error) {
    console.error("Update menu item error:", error);

    if (isDuplicateError(error)) {
      return res.status(409).json({
        success: false,
        message: "This item code already exists"
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update menu item"
    });
  }
};

// ==========================================
// DELETE MENU ITEM
// DELETE /api/menu/items/:id
// ==========================================

exports.deleteMenuItem = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found"
      });
    }

    if (!["owner", "admin", "manager"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete menu items"
      });
    }

    const pool = await getPool();

    // Get the image before deleting the menu item.
    const existingResult = await pool.request()
      .input("itemId", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT image_path
        FROM menu_items
        WHERE id = @itemId
          AND restaurant_id = @restaurantId
      `);

    if (existingResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Menu item not found"
      });
    }

    const oldImagePath = existingResult.recordset[0].image_path;

    const deleteResult = await pool.request()
      .input("itemId", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        DELETE FROM menu_items
        WHERE id = @itemId
          AND restaurant_id = @restaurantId
      `);

    if (deleteResult.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        message: "Menu item not found"
      });
    }

    // Remove the image file after successful deletion.
    deleteMenuImage(oldImagePath);

    return res.json({
      success: true,
      message: "Menu item deleted successfully"
    });
  } catch (error) {
    console.error("Delete menu item error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete menu item"
    });
  }
};

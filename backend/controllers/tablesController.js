
const { sql, getPool } = require("../config/sqlServer");

// Get the logged-in user's active restaurant membership
async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool
    .request()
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

// Verify that the branch belongs to the user's restaurant
async function validateBranch(branchId, membership) {
  if (
    !branchId ||
    !Number.isSafeInteger(Number(branchId)) ||
    Number(branchId) <= 0
  ) {
    return false;
  }

  // Branch-specific members cannot access another branch
  if (
    membership.branch_id !== null &&
    membership.branch_id !== undefined &&
    Number(membership.branch_id) !== Number(branchId)
  ) {
    return false;
  }

  const pool = await getPool();

  const result = await pool
    .request()
    .input("branchId", sql.BigInt, Number(branchId))
    .input("restaurantId", sql.BigInt, membership.restaurant_id)
    .query(`
      SELECT TOP (1) id
      FROM branches
      WHERE id = @branchId
        AND restaurant_id = @restaurantId
        AND is_active = 1
    `);

  return result.recordset.length > 0;
}

const allowedRoles = ["owner", "admin", "manager"];

const allowedStatuses = [
  "AVAILABLE",
  "OCCUPIED",
  "RESERVED",
  "CLEANING",
];

// ==========================================
// GET /api/tables?branchId=1
// ==========================================

exports.getTables = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found",
      });
    }

    const { branchId } = req.query;

    if (!(await validateBranch(branchId, membership))) {
      return res.status(400).json({
        success: false,
        message: "Invalid branch selection",
      });
    }

    const pool = await getPool();

    const result = await pool
      .request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, Number(branchId))
      .query(`
        SELECT
          id,
          table_number,
          capacity,
          section_name,
          status,
          is_active,
          created_at
        FROM dining_tables
        WHERE restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND is_active = 1
        ORDER BY table_number ASC
      `);

    return res.json({
      success: true,
      tables: result.recordset,
    });
  } catch (error) {
    console.error("Get tables error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch tables",
    });
  }
};

// ==========================================
// POST /api/tables
// ==========================================

exports.createTable = async (req, res) => {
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
        message: "You do not have permission to add tables",
      });
    }

    const {
      branch_id,
      table_number,
      capacity,
      section_name,
    } = req.body;

    if (!(await validateBranch(branch_id, membership))) {
      return res.status(400).json({
        success: false,
        message: "Invalid branch selection",
      });
    }

    if (
      !table_number ||
      typeof table_number !== "string" ||
      !table_number.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Table number is required",
      });
    }

    if (table_number.trim().length > 30) {
      return res.status(400).json({
        success: false,
        message: "Table number cannot exceed 30 characters",
      });
    }

    const tableCapacity = Number(capacity ?? 4);

    if (
      !Number.isInteger(tableCapacity) ||
      tableCapacity < 1 ||
      tableCapacity > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Capacity must be between 1 and 100",
      });
    }

    if (
      section_name !== undefined &&
      section_name !== null &&
      (typeof section_name !== "string" || section_name.length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "Section name cannot exceed 100 characters",
      });
    }

    const pool = await getPool();

    const result = await pool
      .request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, Number(branch_id))
      .input("tableNumber", sql.NVarChar(30), table_number.trim())
      .input("capacity", sql.Int, tableCapacity)
      .input(
        "sectionName",
        sql.NVarChar(100),
        section_name?.trim() || null
      )
      .query(`
        INSERT INTO dining_tables (
          restaurant_id,
          branch_id,
          table_number,
          capacity,
          section_name
        )
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId,
          @branchId,
          @tableNumber,
          @capacity,
          @sectionName
        )
      `);

    return res.status(201).json({
      success: true,
      message: "Table created successfully",
      tableId: result.recordset[0].id,
    });
  } catch (error) {
    console.error("Create table error:", error);

    if (error.number === 2601 || error.number === 2627) {
      return res.status(409).json({
        success: false,
        message: "This table number already exists in this branch",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create table",
    });
  }
};

// ==========================================
// PUT /api/tables/:id
// ==========================================

exports.updateTable = async (req, res) => {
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
        message: "You do not have permission to update tables",
      });
    }

    const {
      branch_id,
      table_number,
      capacity,
      section_name,
    } = req.body;

    if (!(await validateBranch(branch_id, membership))) {
      return res.status(400).json({
        success: false,
        message: "Invalid branch selection",
      });
    }

    if (
      !table_number ||
      typeof table_number !== "string" ||
      !table_number.trim() ||
      table_number.trim().length > 30
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid table number",
      });
    }

    const tableCapacity = Number(capacity);

    if (
      !Number.isInteger(tableCapacity) ||
      tableCapacity < 1 ||
      tableCapacity > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Capacity must be between 1 and 100",
      });
    }

    if (
      section_name !== undefined &&
      section_name !== null &&
      (typeof section_name !== "string" || section_name.length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "Section name cannot exceed 100 characters",
      });
    }

    const tableId = Number(req.params.id);

    if (!Number.isSafeInteger(tableId) || tableId <= 0) {
      return res.status(404).json({
        success: false,
        message: "Table not found",
      });
    }

    const pool = await getPool();

    const result = await pool
      .request()
      .input("tableNumber", sql.NVarChar(30), table_number.trim())
      .input("capacity", sql.Int, tableCapacity)
      .input(
        "sectionName",
        sql.NVarChar(100),
        section_name?.trim() || null
      )
      .input("tableId", sql.BigInt, tableId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, Number(branch_id))
      .query(`
        UPDATE dining_tables
        SET table_number = @tableNumber,
            capacity = @capacity,
            section_name = @sectionName
        WHERE id = @tableId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND is_active = 1
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        message: "Table not found",
      });
    }

    return res.json({
      success: true,
      message: "Table updated successfully",
    });
  } catch (error) {
    console.error("Update table error:", error);

    if (error.number === 2601 || error.number === 2627) {
      return res.status(409).json({
        success: false,
        message: "This table number already exists in this branch",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update table",
    });
  }
};

// ==========================================
// PATCH /api/tables/:id/status
// ==========================================

exports.updateTableStatus = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Restaurant membership not found",
      });
    }

    const { branch_id, status } = req.body;

    if (!(await validateBranch(branch_id, membership))) {
      return res.status(400).json({
        success: false,
        message: "Invalid branch selection",
      });
    }

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid table status",
      });
    }

    const tableId = Number(req.params.id);

    if (!Number.isSafeInteger(tableId) || tableId <= 0) {
      return res.status(404).json({
        success: false,
        message: "Table not found",
      });
    }

    const pool = await getPool();

    const result = await pool
      .request()
      .input("status", sql.NVarChar(20), status)
      .input("tableId", sql.BigInt, tableId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, Number(branch_id))
      .query(`
        UPDATE dining_tables
        SET status = @status
        WHERE id = @tableId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND is_active = 1
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        message: "Table not found",
      });
    }

    return res.json({
      success: true,
      message: "Table status updated successfully",
    });
  } catch (error) {
    console.error("Update table status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update table status",
    });
  }
};

// ==========================================
// DELETE /api/tables/:id
// Soft delete: deactivate instead of removing
// ==========================================

exports.deleteTable = async (req, res) => {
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
        message: "You do not have permission to deactivate tables",
      });
    }

    const { branch_id } = req.body;

    if (!(await validateBranch(branch_id, membership))) {
      return res.status(400).json({
        success: false,
        message: "Invalid branch selection",
      });
    }

    const tableId = Number(req.params.id);

    if (!Number.isSafeInteger(tableId) || tableId <= 0) {
      return res.status(404).json({
        success: false,
        message: "Table not found",
      });
    }

    const pool = await getPool();

    const result = await pool
      .request()
      .input("tableId", sql.BigInt, tableId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, Number(branch_id))
      .query(`
        UPDATE dining_tables
        SET is_active = 0
        WHERE id = @tableId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND is_active = 1
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        message: "Table not found",
      });
    }

    return res.json({
      success: true,
      message: "Table deactivated successfully",
    });
  } catch (error) {
    console.error("Deactivate table error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to deactivate table",
    });
  }
};

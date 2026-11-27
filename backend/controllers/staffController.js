
const { sql, getPool } = require("../config/sqlServer");
const bcrypt = require("bcryptjs");

const managementRoles = ["owner", "admin", "manager"];
const staffRoles = ["manager", "cashier", "captain","kitchen", "staff"];

async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1) restaurant_id, branch_id, role
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY id ASC
    `);

  return result.recordset[0] || null;
}

function canManageRole(actorRole, targetRole) {
  if (!staffRoles.includes(targetRole)) return false;

  // Managers cannot create or assign other managers.
  if (actorRole === "manager" && targetRole === "manager") {
    return false;
  }

  return managementRoles.includes(actorRole);
}

async function validateBranch(restaurantId, branchId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("branchId", sql.BigInt, branchId)
    .input("restaurantId", sql.BigInt, restaurantId)
    .query(`
      SELECT TOP (1) id
      FROM branches
      WHERE id = @branchId
        AND restaurant_id = @restaurantId
        AND is_active = 1
    `);

  return result.recordset.length > 0;
}

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// GET /api/staff
exports.getStaff = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership || !managementRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view staff."
      });
    }

    const pool = await getPool();
    const request = pool.request();

    request.input("restaurantId", sql.BigInt, membership.restaurant_id);

    let query = `
      SELECT
        u.id AS user_id,
        u.name,
        u.email,
        u.phone,
        u.is_active AS user_is_active,
        rm.id AS membership_id,
        rm.role,
        rm.status,
        rm.branch_id,
        b.branch_name,
        rm.created_at
      FROM restaurant_memberships rm
      INNER JOIN users u ON u.id = rm.user_id
      LEFT JOIN branches b
        ON b.id = rm.branch_id
       AND b.restaurant_id = rm.restaurant_id
      WHERE rm.restaurant_id = @restaurantId
        AND rm.role <> 'owner'
    `;

    // Branch-level managers can only see their own branch.
    if (membership.role === "manager" && membership.branch_id) {
      request.input("branchId", sql.BigInt, membership.branch_id);
      query += " AND rm.branch_id = @branchId";
    }

    query += " ORDER BY u.name ASC";

    const result = await request.query(query);
    const staff = result.recordset;

    return res.json({
      success: true,
      count: staff.length,
      staff
    });
  } catch (error) {
    console.error("Get staff error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load staff."
    });
  }
};

// POST /api/staff
exports.createStaff = async (req, res) => {
  let transaction;

  try {
    const membership = await getMembership(req.user.userId);

    if (!membership || !managementRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to add staff."
      });
    }

    const {
      name,
      email,
      phone,
      password,
      role,
      branch_id
    } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: "Name is required and must not exceed 150 characters."
      });
    }

    if (
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address."
      });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters."
      });
    }

    if (
      phone !== undefined &&
      phone !== null &&
      (typeof phone !== "string" || phone.length > 30)
    ) {
      return res.status(400).json({
        success: false,
        message: "Phone must be text with a maximum of 30 characters."
      });
    }

    if (!canManageRole(membership.role, role)) {
      return res.status(403).json({
        success: false,
        message: "You cannot assign this staff role."
      });
    }

    const branchId = validId(branch_id);

    if (!branchId) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid branch."
      });
    }

    if (
      membership.role === "manager" &&
      membership.branch_id &&
      Number(membership.branch_id) !== branchId
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only add staff to your assigned branch."
      });
    }

    const branchExists = await validateBranch(
      membership.restaurant_id,
      branchId
    );

    if (!branchExists) {
      return res.status(400).json({
        success: false,
        message: "Selected branch does not belong to your restaurant or is inactive."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const pool = await getPool();

    const existingUsers = await pool.request()
      .input("email", sql.NVarChar(190), normalizedEmail)
      .query(`
        SELECT TOP (1) id
        FROM users
        WHERE email = @email
      `);

    if (existingUsers.recordset.length > 0) {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const userResult = await new sql.Request(transaction)
        .input("name", sql.NVarChar(150), name.trim())
        .input("email", sql.NVarChar(190), normalizedEmail)
        .input("phone", sql.NVarChar(30), phone?.trim() || null)
        .input("passwordHash", sql.NVarChar(255), passwordHash)
        .query(`
          INSERT INTO users (
            name,
            email,
            phone,
            password_hash
          )
          OUTPUT INSERTED.id
          VALUES (
            @name,
            @email,
            @phone,
            @passwordHash
          )
        `);

      const userId = userResult.recordset[0].id;

      await new sql.Request(transaction)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("userId", sql.BigInt, userId)
        .input("branchId", sql.BigInt, branchId)
        .input("role", sql.NVarChar(50), role)
        .query(`
          INSERT INTO restaurant_memberships (
            restaurant_id,
            user_id,
            branch_id,
            role,
            status
          )
          VALUES (
            @restaurantId,
            @userId,
            @branchId,
            @role,
            'active'
          )
        `);

      await transaction.commit();

      return res.status(201).json({
        success: true,
        message: "Staff member created successfully.",
        user_id: userId
      });
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  } catch (error) {
    console.error("Create staff error:", error);

    if ([2601, 2627].includes(error.number)) {
      return res.status(409).json({
        success: false,
        message: "This email or staff membership already exists."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create staff member."
    });
  }
};

// PUT /api/staff/:id
exports.updateStaff = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership || !managementRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update staff."
      });
    }

    const userId = validId(req.params.id);

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID."
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("userId", sql.BigInt, userId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1)
          rm.id AS membership_id,
          rm.user_id,
          rm.branch_id,
          rm.role,
          rm.status,
          u.name,
          u.phone
        FROM restaurant_memberships rm
        INNER JOIN users u ON u.id = rm.user_id
        WHERE rm.user_id = @userId
          AND rm.restaurant_id = @restaurantId
      `);

    if (!result.recordset.length || result.recordset[0].role === "owner") {
      return res.status(404).json({
        success: false,
        message: "Staff member not found."
      });
    }

    const existing = result.recordset[0];

    if (
      membership.role === "manager" &&
      membership.branch_id &&
      Number(existing.branch_id) !== Number(membership.branch_id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only update staff assigned to your branch."
      });
    }

    const name = req.body.name ?? existing.name;
    const phone = req.body.phone ?? existing.phone ?? "";
    const role = req.body.role ?? existing.role;
    const branchId = validId(req.body.branch_id ?? existing.branch_id);

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: "Name is required and must not exceed 150 characters."
      });
    }

    if (
      phone !== null &&
      phone !== undefined &&
      (typeof phone !== "string" || phone.length > 30)
    ) {
      return res.status(400).json({
        success: false,
        message: "Phone must not exceed 30 characters."
      });
    }

    if (!canManageRole(membership.role, role)) {
      return res.status(403).json({
        success: false,
        message: "You cannot assign this staff role."
      });
    }

    if (!branchId) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid branch."
      });
    }

    if (
      membership.role === "manager" &&
      membership.branch_id &&
      Number(membership.branch_id) !== branchId
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only assign staff to your own branch."
      });
    }

    const branchExists = await validateBranch(
      membership.restaurant_id,
      branchId
    );

    if (!branchExists) {
      return res.status(400).json({
        success: false,
        message: "Selected branch is invalid or inactive."
      });
    }

    // Update user and membership together.
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      await new sql.Request(transaction)
        .input("name", sql.NVarChar(150), name.trim())
        .input("phone", sql.NVarChar(30), phone?.trim() || null)
        .input("userId", sql.BigInt, userId)
        .query(`
          UPDATE users
          SET name = @name,
              phone = @phone
          WHERE id = @userId
        `);

      await new sql.Request(transaction)
        .input("role", sql.NVarChar(50), role)
        .input("branchId", sql.BigInt, branchId)
        .input("membershipId", sql.BigInt, existing.membership_id)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          UPDATE restaurant_memberships
          SET role = @role,
              branch_id = @branchId
          WHERE id = @membershipId
            AND restaurant_id = @restaurantId
        `);

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    return res.json({
      success: true,
      message: "Staff member updated successfully."
    });
  } catch (error) {
    console.error("Update staff error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update staff member."
    });
  }
};

// PATCH /api/staff/:id/status
exports.updateStaffStatus = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership || !managementRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to change staff status."
      });
    }

    const userId = validId(req.params.id);
    const { status } = req.body || {};

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID."
      });
    }

    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be active or suspended."
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("userId", sql.BigInt, userId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1)
          id,
          branch_id,
          role
        FROM restaurant_memberships
        WHERE user_id = @userId
          AND restaurant_id = @restaurantId
      `);

    if (!result.recordset.length || result.recordset[0].role === "owner") {
      return res.status(404).json({
        success: false,
        message: "Staff member not found."
      });
    }

    const existing = result.recordset[0];

    if (
      membership.role === "manager" &&
      membership.branch_id &&
      Number(existing.branch_id) !== Number(membership.branch_id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only change staff status in your branch."
      });
    }

    if (!canManageRole(membership.role, existing.role)) {
      return res.status(403).json({
        success: false,
        message: "You cannot change this staff member's status."
      });
    }

    await pool.request()
      .input("status", sql.NVarChar(50), status)
      .input("membershipId", sql.BigInt, existing.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE restaurant_memberships
        SET status = @status
        WHERE id = @membershipId
          AND restaurant_id = @restaurantId
      `);

    return res.json({
      success: true,
      message: `Staff member ${status === "active" ? "activated" : "suspended"} successfully.`
    });
  } catch (error) {
    console.error("Update staff status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update staff status."
    });
  }
};

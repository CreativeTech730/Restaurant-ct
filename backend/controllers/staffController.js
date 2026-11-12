
const db = require("../config/db");
const bcrypt = require("bcryptjs");

const managementRoles = ["owner", "admin", "manager"];
const staffRoles = ["manager", "cashier", "kitchen", "staff"];

async function getMembership(userId) {
  const [rows] = await db.execute(
    `SELECT restaurant_id, branch_id, role
     FROM restaurant_memberships
     WHERE user_id = ? AND status = 'active'
     ORDER BY id ASC
     LIMIT 1`,
    [userId]
  );

  return rows[0] || null;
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
  const [rows] = await db.execute(
    `SELECT id
     FROM branches
     WHERE id = ? AND restaurant_id = ? AND is_active = 1
     LIMIT 1`,
    [branchId, restaurantId]
  );

  return rows.length > 0;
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

    let sql = `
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
      WHERE rm.restaurant_id = ?
        AND rm.role <> 'owner'
    `;

    const params = [membership.restaurant_id];

    // Branch-level managers can only see their own branch.
    if (membership.role === "manager" && membership.branch_id) {
      sql += " AND rm.branch_id = ?";
      params.push(membership.branch_id);
    }

    sql += " ORDER BY u.name ASC";

    const [staff] = await db.execute(sql, params);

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
  let connection;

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

    const [existingUsers] = await db.execute(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [normalizedEmail]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [userResult] = await connection.execute(
      `INSERT INTO users (name, email, phone, password_hash)
       VALUES (?, ?, ?, ?)`,
      [
        name.trim(),
        normalizedEmail,
        phone?.trim() || null,
        passwordHash
      ]
    );

    const userId = userResult.insertId;

    await connection.execute(
      `INSERT INTO restaurant_memberships
       (restaurant_id, user_id, branch_id, role, status)
       VALUES (?, ?, ?, ?, 'active')`,
      [
        membership.restaurant_id,
        userId,
        branchId,
        role
      ]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: "Staff member created successfully.",
      user_id: userId
    });
  } catch (error) {
    if (connection) await connection.rollback();

    console.error("Create staff error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "This email or staff membership already exists."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create staff member."
    });
  } finally {
    if (connection) connection.release();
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

    const [rows] = await db.execute(
      `SELECT
         rm.id AS membership_id,
         rm.user_id,
         rm.branch_id,
         rm.role,
         rm.status,
         u.name,
         u.phone
       FROM restaurant_memberships rm
       INNER JOIN users u ON u.id = rm.user_id
       WHERE rm.user_id = ?
         AND rm.restaurant_id = ?
       LIMIT 1`,
      [userId, membership.restaurant_id]
    );

    if (!rows.length || rows[0].role === "owner") {
      return res.status(404).json({
        success: false,
        message: "Staff member not found."
      });
    }

    const existing = rows[0];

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

    await db.execute(
      `UPDATE users
       SET name = ?, phone = ?
       WHERE id = ?`,
      [name.trim(), phone?.trim() || null, userId]
    );

    await db.execute(
      `UPDATE restaurant_memberships
       SET role = ?, branch_id = ?
       WHERE id = ? AND restaurant_id = ?`,
      [
        role,
        branchId,
        existing.membership_id,
        membership.restaurant_id
      ]
    );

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

    const [rows] = await db.execute(
      `SELECT id, branch_id, role
       FROM restaurant_memberships
       WHERE user_id = ? AND restaurant_id = ?
       LIMIT 1`,
      [userId, membership.restaurant_id]
    );

    if (!rows.length || rows[0].role === "owner") {
      return res.status(404).json({
        success: false,
        message: "Staff member not found."
      });
    }

    if (
      membership.role === "manager" &&
      membership.branch_id &&
      Number(rows[0].branch_id) !== Number(membership.branch_id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only change staff status in your branch."
      });
    }

    if (!canManageRole(membership.role, rows[0].role)) {
      return res.status(403).json({
        success: false,
        message: "You cannot change this staff member's status."
      });
    }

    await db.execute(
      `UPDATE restaurant_memberships
       SET status = ?
       WHERE id = ? AND restaurant_id = ?`,
      [status, rows[0].id, membership.restaurant_id]
    );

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

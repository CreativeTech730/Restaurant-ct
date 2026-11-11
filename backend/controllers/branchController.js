
const pool = require("../config/db");

// Find the logged-in user's active restaurant membership.
async function getMembership(userId) {
  const [rows] = await pool.execute(
    `SELECT restaurant_id, role
     FROM restaurant_memberships
     WHERE user_id = ?
       AND status = 'active'
     ORDER BY restaurant_id ASC
     LIMIT 1`,
    [userId]
  );

  return rows[0] || null;
}

// GET: List all branches belonging to the restaurant.
exports.getBranches = async (req, res, next) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    const [branches] = await pool.execute(
      `SELECT *
       FROM branches
       WHERE restaurant_id = ?
       ORDER BY id DESC`,
      [membership.restaurant_id]
    );

    res.json({
      success: true,
      branches
    });
  } catch (error) {
    next(error);
  }
};

// POST: Create a new branch.
exports.createBranch = async (req, res, next) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    if (!["owner", "admin"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create branches."
      });
    }

    const {
      branch_code,
      branch_name,
      address,
      city,
      state,
      postal_code,
      phone
    } = req.body;

    if (
      !branch_code?.trim() ||
      !branch_name?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Branch code and branch name are required."
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO branches (
        restaurant_id,
        branch_code,
        branch_name,
        address,
        city,
        state,
        postal_code,
        phone
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        membership.restaurant_id,
        branch_code.trim(),
        branch_name.trim(),
        address || null,
        city || null,
        state || null,
        postal_code || null,
        phone || null
      ]
    );

    res.status(201).json({
      success: true,
      message: "Branch created successfully.",
      branchId: result.insertId
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "This branch code already exists in your restaurant."
      });
    }

    next(error);
  }
};

// PUT: Update an existing branch.
exports.updateBranch = async (req, res, next) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    if (!["owner", "admin"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update branches."
      });
    }

    const allowedFields = [
      "branch_code",
      "branch_name",
      "address",
      "city",
      "state",
      "postal_code",
      "phone"
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        updates[field] =
          typeof req.body[field] === "string"
            ? req.body[field].trim() || null
            : req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided."
      });
    }

    if (
      updates.branch_code !== undefined &&
      !updates.branch_code
    ) {
      return res.status(400).json({
        success: false,
        message: "Branch code is required."
      });
    }

    if (
      updates.branch_name !== undefined &&
      !updates.branch_name
    ) {
      return res.status(400).json({
        success: false,
        message: "Branch name is required."
      });
    }

    const fields = Object.keys(updates);

    const setClause = fields
      .map((field) => `\`${field}\` = ?`)
      .join(", ");

    const values = fields.map((field) => updates[field]);

    const [result] = await pool.execute(
      `UPDATE branches
       SET ${setClause}
       WHERE id = ?
         AND restaurant_id = ?`,
      [
        ...values,
        req.params.id,
        membership.restaurant_id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Branch not found or no changes were made."
      });
    }

    res.json({
      success: true,
      message: "Branch updated successfully."
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "This branch code already exists."
      });
    }

    next(error);
  }
};

// PATCH: Activate or deactivate a branch.
exports.updateBranchStatus = async (req, res, next) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    if (!["owner", "admin"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to change branch status."
      });
    }

    const { is_active } = req.body;

    if (![0, 1, true, false].includes(is_active)) {
      return res.status(400).json({
        success: false,
        message: "is_active must be true, false, 1 or 0."
      });
    }

    const [result] = await pool.execute(
      `UPDATE branches
       SET is_active = ?
       WHERE id = ?
         AND restaurant_id = ?`,
      [
        is_active ? 1 : 0,
        req.params.id,
        membership.restaurant_id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Branch not found."
      });
    }

    res.json({
      success: true,
      message: is_active
        ? "Branch activated successfully."
        : "Branch deactivated successfully."
    });
  } catch (error) {
    next(error);
  }
};

const pool = require("../config/db");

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

async function findBranch(branchId, restaurantId) {
  const [rows] = await pool.execute(
    `SELECT id
     FROM branches
     WHERE id = ? AND restaurant_id = ?
     LIMIT 1`,
    [branchId, restaurantId]
  );

  return rows[0] || null;
}

// GET /api/branch-settings/:branchId
exports.getBranchSettings = async (req, res, next) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    const branch = await findBranch(
      req.params.branchId,
      membership.restaurant_id
    );

    if (!branch) {
      return res.status(404).json({
        success: false,
        message: "Branch not found."
      });
    }

    const [rows] = await pool.execute(
      `SELECT
         invoice_prefix,
         receipt_footer,
         opening_time,
         closing_time,
         allow_negative_stock,
         is_online_order_enabled
       FROM branch_settings
       WHERE restaurant_id = ? AND branch_id = ?
       LIMIT 1`,
      [membership.restaurant_id, branch.id]
    );

    const settings = rows[0] || {
      invoice_prefix: "INV",
      receipt_footer: "",
      opening_time: null,
      closing_time: null,
      allow_negative_stock: 0,
      is_online_order_enabled: 1
    };

    return res.json({
      success: true,
      settings
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/branch-settings/:branchId
exports.updateBranchSettings = async (req, res, next) => {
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
        message: "You do not have permission to update branch settings."
      });
    }

    const branch = await findBranch(
      req.params.branchId,
      membership.restaurant_id
    );

    if (!branch) {
      return res.status(404).json({
        success: false,
        message: "Branch not found."
      });
    }

    const {
      invoice_prefix,
      receipt_footer,
      opening_time,
      closing_time,
      allow_negative_stock,
      is_online_order_enabled
    } = req.body;

    if (
      typeof invoice_prefix !== "string" ||
      !invoice_prefix.trim() ||
      invoice_prefix.trim().length > 20
    ) {
      return res.status(400).json({
        success: false,
        message: "Invoice prefix is required and must be at most 20 characters."
      });
    }

    if (
      receipt_footer !== undefined &&
      receipt_footer !== null &&
      typeof receipt_footer !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Receipt footer must be text."
      });
    }

    const validTime = (value) =>
      value === null ||
      value === "" ||
      (typeof value === "string" &&
        /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value));

    if (!validTime(opening_time) || !validTime(closing_time)) {
      return res.status(400).json({
        success: false,
        message: "Opening and closing times must be valid times."
      });
    }

    if (![0, 1, true, false].includes(allow_negative_stock)) {
      return res.status(400).json({
        success: false,
        message: "Invalid negative stock setting."
      });
    }

    if (![0, 1, true, false].includes(is_online_order_enabled)) {
      return res.status(400).json({
        success: false,
        message: "Invalid online order setting."
      });
    }

    await pool.execute(
      `INSERT INTO branch_settings (
        restaurant_id,
        branch_id,
        invoice_prefix,
        receipt_footer,
        opening_time,
        closing_time,
        allow_negative_stock,
        is_online_order_enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        invoice_prefix = VALUES(invoice_prefix),
        receipt_footer = VALUES(receipt_footer),
        opening_time = VALUES(opening_time),
        closing_time = VALUES(closing_time),
        allow_negative_stock = VALUES(allow_negative_stock),
        is_online_order_enabled = VALUES(is_online_order_enabled)`,
      [
        membership.restaurant_id,
        branch.id,
        invoice_prefix.trim(),
        receipt_footer || null,
        opening_time || null,
        closing_time || null,
        allow_negative_stock ? 1 : 0,
        is_online_order_enabled ? 1 : 0
      ]
    );

    return res.json({
      success: true,
      message: "Branch settings saved successfully."
    });
  } catch (error) {
    next(error);
  }
};
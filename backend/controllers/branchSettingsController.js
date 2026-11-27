
const { sql, getPool } = require("../config/sqlServer");

async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1) restaurant_id, role
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY restaurant_id ASC
    `);

  return result.recordset[0] || null;
}

async function findBranch(branchId, restaurantId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("branchId", sql.BigInt, branchId)
    .input("restaurantId", sql.BigInt, restaurantId)
    .query(`
      SELECT TOP (1) id
      FROM branches
      WHERE id = @branchId
        AND restaurant_id = @restaurantId
    `);

  return result.recordset[0] || null;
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

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branch.id)
      .query(`
        SELECT TOP (1)
          invoice_prefix,
          receipt_footer,
          opening_time,
          closing_time,
          allow_negative_stock,
          is_online_order_enabled
        FROM branch_settings
        WHERE restaurant_id = @restaurantId
          AND branch_id = @branchId
      `);

    const settings = result.recordset[0] || {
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

    const pool = await getPool();
    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
      const request = new sql.Request(transaction);

      request.input("restaurantId", sql.BigInt, membership.restaurant_id);
      request.input("branchId", sql.BigInt, branch.id);
      request.input("invoicePrefix", sql.NVarChar(20), invoice_prefix.trim());
      request.input("receiptFooter", sql.NVarChar(sql.MAX), receipt_footer || null);
      request.input("openingTime", sql.VarChar(8), opening_time || null);
      request.input("closingTime", sql.VarChar(8), closing_time || null);
      request.input("allowNegativeStock", sql.Bit, allow_negative_stock ? 1 : 0);
      request.input("onlineEnabled", sql.Bit, is_online_order_enabled ? 1 : 0);

      await request.query(`
        IF EXISTS (
          SELECT 1
          FROM branch_settings WITH (UPDLOCK, HOLDLOCK)
          WHERE restaurant_id = @restaurantId
            AND branch_id = @branchId
        )
        BEGIN
          UPDATE branch_settings
          SET
            invoice_prefix = @invoicePrefix,
            receipt_footer = @receiptFooter,
            opening_time = @openingTime,
            closing_time = @closingTime,
            allow_negative_stock = @allowNegativeStock,
            is_online_order_enabled = @onlineEnabled
          WHERE restaurant_id = @restaurantId
            AND branch_id = @branchId;
        END
        ELSE
        BEGIN
          INSERT INTO branch_settings (
            restaurant_id,
            branch_id,
            invoice_prefix,
            receipt_footer,
            opening_time,
            closing_time,
            allow_negative_stock,
            is_online_order_enabled
          )
          VALUES (
            @restaurantId,
            @branchId,
            @invoicePrefix,
            @receiptFooter,
            @openingTime,
            @closingTime,
            @allowNegativeStock,
            @onlineEnabled
          );
        END
      `);

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    return res.json({
      success: true,
      message: "Branch settings saved successfully."
    });
  } catch (error) {
    next(error);
  }
};

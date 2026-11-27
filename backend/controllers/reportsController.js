
const { sql, getPool } = require("../config/sqlServer");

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

const allowedRoles = ["owner", "admin", "manager"];

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// GET /api/reports/sales
exports.getSalesReport = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view reports.",
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const currentMonth = `${today.slice(0, 7)}-01`;

    const from = req.query.from || currentMonth;
    const to = req.query.to || today;
    const branchId = req.query.branchId;

    if (!validDate(from) || !validDate(to)) {
      return res.status(400).json({
        success: false,
        message: "Invalid date. Use YYYY-MM-DD.",
      });
    }

    if (from > to) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date.",
      });
    }

    const pool = await getPool();

    const conditions = [
      "o.restaurant_id = @restaurantId",
      "o.order_status = 'COMPLETED'",
      "o.completed_at >= @fromDate",
      "o.completed_at < DATEADD(DAY, 1, @toDate)",
    ];

    const reportRequest = () =>
      pool
        .request()
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("fromDate", sql.DateTime2, `${from}T00:00:00`)
        .input("toDate", sql.DateTime2, `${to}T00:00:00`);

    // A branch-bound user can only view their assigned branch.
    if (membership.branch_id !== null) {
      if (branchId && Number(branchId) !== Number(membership.branch_id)) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to this branch.",
        });
      }

      conditions.push("o.branch_id = @branchId");
    } else if (branchId) {
      const selectedBranch = Number(branchId);

      if (!Number.isSafeInteger(selectedBranch) || selectedBranch <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid branch.",
        });
      }

      const branchResult = await pool
        .request()
        .input("branchId", sql.BigInt, selectedBranch)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          SELECT TOP (1) id
          FROM branches
          WHERE id = @branchId
            AND restaurant_id = @restaurantId
            AND is_active = 1
        `);

      if (branchResult.recordset.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Branch not found.",
        });
      }

      conditions.push("o.branch_id = @branchId");
    }

    const whereClause = conditions.join(" AND ");

    // 1. Sales summary
    const summaryRequest = reportRequest();

    if (membership.branch_id !== null) {
      summaryRequest.input("branchId", sql.BigInt, membership.branch_id);
    } else if (branchId) {
      summaryRequest.input("branchId", sql.BigInt, Number(branchId));
    }

    const summaryResult = await summaryRequest.query(`
      SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(o.subtotal), 0) AS subtotal,
        COALESCE(SUM(o.discount_amount), 0) AS total_discount,
        COALESCE(SUM(o.tax_amount), 0) AS total_tax,
        COALESCE(SUM(o.grand_total), 0) AS total_sales,
        COALESCE(AVG(o.grand_total), 0) AS average_order_value
      FROM orders o
      WHERE ${whereClause}
    `);

    // 2. Daily sales trend
    const dailyRequest = reportRequest();

    if (membership.branch_id !== null) {
      dailyRequest.input("branchId", sql.BigInt, membership.branch_id);
    } else if (branchId) {
      dailyRequest.input("branchId", sql.BigInt, Number(branchId));
    }

    const dailyResult = await dailyRequest.query(`
      SELECT
        CAST(o.completed_at AS DATE) AS sales_date,
        COUNT(*) AS total_orders,
        COALESCE(SUM(o.grand_total), 0) AS total_sales
      FROM orders o
      WHERE ${whereClause}
      GROUP BY CAST(o.completed_at AS DATE)
      ORDER BY sales_date ASC
    `);

    // 3. Sales by order type
    const orderTypeRequest = reportRequest();

    if (membership.branch_id !== null) {
      orderTypeRequest.input("branchId", sql.BigInt, membership.branch_id);
    } else if (branchId) {
      orderTypeRequest.input("branchId", sql.BigInt, Number(branchId));
    }

    const orderTypeResult = await orderTypeRequest.query(`
      SELECT
        o.order_type,
        COUNT(*) AS total_orders,
        COALESCE(SUM(o.grand_total), 0) AS total_sales
      FROM orders o
      WHERE ${whereClause}
      GROUP BY o.order_type
      ORDER BY total_sales DESC
    `);

    // 4. Successful payment collections by payment method.
    // Payment date is filtered independently from order completion date.
    const paymentConditions = [
      "p.restaurant_id = @restaurantId",
      "p.payment_status = 'SUCCESS'",
      "p.paid_at >= @fromDate",
      "p.paid_at < DATEADD(DAY, 1, @toDate)",
    ];

    const paymentRequest = pool
      .request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("fromDate", sql.DateTime2, `${from}T00:00:00`)
      .input("toDate", sql.DateTime2, `${to}T00:00:00`);

    if (membership.branch_id !== null) {
      paymentConditions.push("p.branch_id = @branchId");
      paymentRequest.input("branchId", sql.BigInt, membership.branch_id);
    } else if (branchId) {
      paymentConditions.push("p.branch_id = @branchId");
      paymentRequest.input("branchId", sql.BigInt, Number(branchId));
    }

    const paymentResult = await paymentRequest.query(`
      SELECT
        p.payment_method,
        COUNT(*) AS payment_count,
        COALESCE(SUM(p.amount), 0) AS total_amount
      FROM order_payments p
      WHERE ${paymentConditions.join(" AND ")}
      GROUP BY p.payment_method
      ORDER BY total_amount DESC
    `);

    const summary = summaryResult.recordset[0];

    return res.status(200).json({
      success: true,
      message: "Sales report loaded successfully.",
      filters: {
        from,
        to,
        branchId: branchId || membership.branch_id || null,
      },
      summary,
      dailySales: dailyResult.recordset,
      orderTypes: orderTypeResult.recordset,
      paymentMethods: paymentResult.recordset,
    });
  } catch (error) {
    console.error("Sales report error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load sales report.",
    });
  }
};

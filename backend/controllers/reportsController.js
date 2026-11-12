
const db = require("../config/db");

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
        message: "Active restaurant membership not found."
      });
    }

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view reports."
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
        message: "Invalid date. Use YYYY-MM-DD."
      });
    }

    if (from > to) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date."
      });
    }

    const conditions = [
      "o.restaurant_id = ?",
      "o.order_status = 'COMPLETED'",
      "o.completed_at >= ?",
      "o.completed_at < DATE_ADD(?, INTERVAL 1 DAY)"
    ];

    const params = [
      membership.restaurant_id,
      `${from} 00:00:00`,
      to
    ];

    // A branch-bound user can only view their assigned branch.
    if (membership.branch_id !== null) {
      if (branchId && Number(branchId) !== Number(membership.branch_id)) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to this branch."
        });
      }

      conditions.push("o.branch_id = ?");
      params.push(membership.branch_id);
    } else if (branchId) {
      const selectedBranch = Number(branchId);

      if (!Number.isSafeInteger(selectedBranch) || selectedBranch <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid branch."
        });
      }

      const [branches] = await db.execute(
        `SELECT id
         FROM branches
         WHERE id = ?
           AND restaurant_id = ?
           AND is_active = 1
         LIMIT 1`,
        [selectedBranch, membership.restaurant_id]
      );

      if (branches.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Branch not found."
        });
      }

      conditions.push("o.branch_id = ?");
      params.push(selectedBranch);
    }

    const whereClause = conditions.join(" AND ");

    // 1. Sales summary
    const [summaryRows] = await db.execute(
      `SELECT
         COUNT(*) AS total_orders,
         COALESCE(SUM(o.subtotal), 0) AS subtotal,
         COALESCE(SUM(o.discount_amount), 0) AS total_discount,
         COALESCE(SUM(o.tax_amount), 0) AS total_tax,
         COALESCE(SUM(o.grand_total), 0) AS total_sales,
         COALESCE(AVG(o.grand_total), 0) AS average_order_value
       FROM orders o
       WHERE ${whereClause}`,
      params
    );

    // 2. Daily sales trend
    const [dailyRows] = await db.execute(
      `SELECT
         DATE(o.completed_at) AS sales_date,
         COUNT(*) AS total_orders,
         COALESCE(SUM(o.grand_total), 0) AS total_sales
       FROM orders o
       WHERE ${whereClause}
       GROUP BY DATE(o.completed_at)
       ORDER BY sales_date ASC`,
      params
    );

    // 3. Sales by order type
    const [orderTypeRows] = await db.execute(
      `SELECT
         o.order_type,
         COUNT(*) AS total_orders,
         COALESCE(SUM(o.grand_total), 0) AS total_sales
       FROM orders o
       WHERE ${whereClause}
       GROUP BY o.order_type
       ORDER BY total_sales DESC`,
      params
    );

    // 4. Successful payment collections by payment method.
    // Payment date is filtered independently from order completion date.
    const paymentConditions = [
      "p.restaurant_id = ?",
      "p.payment_status = 'SUCCESS'",
      "p.paid_at >= ?",
      "p.paid_at < DATE_ADD(?, INTERVAL 1 DAY)"
    ];

    const paymentParams = [
      membership.restaurant_id,
      `${from} 00:00:00`,
      to
    ];

    if (membership.branch_id !== null) {
      paymentConditions.push("p.branch_id = ?");
      paymentParams.push(membership.branch_id);
    } else if (branchId) {
      paymentConditions.push("p.branch_id = ?");
      paymentParams.push(Number(branchId));
    }

    const [paymentRows] = await db.execute(
      `SELECT
         p.payment_method,
         COUNT(*) AS payment_count,
         COALESCE(SUM(p.amount), 0) AS total_amount
       FROM order_payments p
       WHERE ${paymentConditions.join(" AND ")}
       GROUP BY p.payment_method
       ORDER BY total_amount DESC`,
      paymentParams
    );

    const summary = summaryRows[0];

    return res.status(200).json({
      success: true,
      message: "Sales report loaded successfully.",
      filters: {
        from,
        to,
        branchId: branchId || membership.branch_id || null
      },
      summary,
      dailySales: dailyRows,
      orderTypes: orderTypeRows,
      paymentMethods: paymentRows
    });
  } catch (error) {
    console.error("Sales report error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load sales report."
    });
  }
};

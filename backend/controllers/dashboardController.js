
const pool = require("../config/db");

// Validate YYYY-MM-DD and reject impossible dates
const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

// Generate every date between two dates, inclusive
const generateDateRange = (from, to) => {
  const dates = [];
  const current = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);

  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
};

exports.getOverview = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    // Get the user's active restaurant membership
    const [membershipRows] = await pool.execute(
      `SELECT
          r.id AS restaurant_id,
          r.display_name,
          r.legal_name,
          r.slug,
          r.currency_code AS currency,
          r.timezone,
          r.status AS restaurant_status,
          rm.role,
          b.id AS branch_id,
          b.branch_name
       FROM restaurant_memberships rm
       INNER JOIN restaurants r
         ON r.id = rm.restaurant_id
       LEFT JOIN branches b
         ON b.id = rm.branch_id
        AND b.restaurant_id = rm.restaurant_id
       WHERE rm.user_id = ?
         AND rm.status = 'active'
         AND r.status IN ('trial', 'active')
       ORDER BY r.id ASC
       LIMIT 1`,
      [userId]
    );

    if (membershipRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    const restaurant = membershipRows[0];
    const restaurantId = restaurant.restaurant_id;
    const branchId = restaurant.branch_id;

    // Branch-level membership is restricted to its assigned branch.
    // Restaurant-level membership can access all restaurant branches.
    const branchCondition = branchId
      ? " AND branch_id = ?"
      : "";

    const branchParams = branchId ? [branchId] : [];

    // Get current database date and Monday of the current week
    const [dateRows] = await pool.execute(
      `SELECT
          DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today,
          DATE_FORMAT(
            DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY),
            '%Y-%m-%d'
          ) AS weekStart`
    );

    const today = dateRows[0].today;
    const weekStart = dateRows[0].weekStart;

    // Sales graph date filters
    const requestedFrom = req.query.from;
    const requestedTo = req.query.to;

    const from = requestedFrom || weekStart;
    const to = requestedTo || today;

    if (!isValidDate(from) || !isValidDate(to)) {
      return res.status(400).json({
        success: false,
        message: "Invalid date. Use YYYY-MM-DD format."
      });
    }

    if (from > to) {
      return res.status(400).json({
        success: false,
        message: "The start date cannot be after the end date."
      });
    }

    const dateRange = generateDateRange(from, to);

    // Avoid accidentally requesting an extremely large graph range
    if (dateRange.length > 366) {
      return res.status(400).json({
        success: false,
        message: "Please select a date range of 366 days or less."
      });
    }

    // 1. Today's dashboard statistics
    const [statsRows] = await pool.execute(
      `SELECT
          COUNT(*) AS totalOrders,
          COALESCE(
            SUM(
              CASE
                WHEN order_status = 'COMPLETED'
                THEN grand_total
                ELSE 0
              END
            ),
            0
          ) AS todaySales,
          SUM(
            CASE
              WHEN order_status IN (
                'DRAFT',
                'PLACED',
                'PREPARING',
                'READY'
              )
              THEN 1
              ELSE 0
            END
          ) AS pendingOrders
       FROM orders
       WHERE restaurant_id = ?
         AND DATE(created_at) = CURDATE()
         ${branchCondition}`,
      [restaurantId, ...branchParams]
    );

    // 2. Total active customers
    const [customerRows] = await pool.execute(
      `SELECT COUNT(*) AS totalCustomers
       FROM customers
       WHERE restaurant_id = ?
         AND is_active = 1`,
      [restaurantId]
    );

    // 3. Today's order status breakdown
    const [orderStatusRows] = await pool.execute(
      `SELECT
          order_status AS status,
          COUNT(*) AS total
       FROM orders
       WHERE restaurant_id = ?
         AND DATE(created_at) = CURDATE()
         ${branchCondition}
       GROUP BY order_status
       ORDER BY total DESC`,
      [restaurantId, ...branchParams]
    );

    // 4. Sales for the selected date range
    const [dailySalesRows] = await pool.execute(
      `SELECT
          DATE_FORMAT(completed_at, '%Y-%m-%d') AS salesDate,
          COUNT(*) AS totalOrders,
          COALESCE(SUM(grand_total), 0) AS totalSales
       FROM orders
       WHERE restaurant_id = ?
         AND order_status = 'COMPLETED'
         AND completed_at >= ?
         AND completed_at < DATE_ADD(?, INTERVAL 1 DAY)
         ${branchCondition}
       GROUP BY DATE(completed_at)
       ORDER BY DATE(completed_at) ASC`,
      [restaurantId, from, to, ...branchParams]
    );

    // Create a lookup for the dates that have sales
    const salesLookup = new Map(
      dailySalesRows.map((row) => [
        row.salesDate,
        {
          totalOrders: Number(row.totalOrders || 0),
          totalSales: Number(row.totalSales || 0)
        }
      ])
    );

    // Include dates with zero sales
    const dailySales = dateRange.map((date) => {
      const sales = salesLookup.get(date);

      return {
        date,
        totalOrders: sales?.totalOrders || 0,
        totalSales: sales?.totalSales || 0
      };
    });

    // 5. Five most recent orders
    const recentBranchCondition = branchId
      ? " AND o.branch_id = ?"
      : "";

    const [recentOrdersRows] = await pool.execute(
      `SELECT
          o.id,
          o.order_number,
          o.customer_name,
          o.order_type,
          o.grand_total,
          o.order_status,
          o.created_at
       FROM orders o
       WHERE o.restaurant_id = ?
         ${recentBranchCondition}
       ORDER BY o.created_at DESC
       LIMIT 5`,
      [restaurantId, ...branchParams]
    );

    // 6. Five popular items this week
    const popularBranchCondition = branchId
      ? " AND oi.branch_id = ?"
      : "";

    const [popularItemsRows] = await pool.execute(
      `SELECT
          oi.item_name,
          SUM(oi.quantity) AS totalQuantity,
          SUM(oi.line_total) AS totalSales
       FROM order_items oi
       INNER JOIN orders o
         ON o.id = oi.order_id
        AND o.restaurant_id = oi.restaurant_id
        AND o.branch_id = oi.branch_id
       WHERE oi.restaurant_id = ?
         AND o.order_status = 'COMPLETED'
         AND o.completed_at >= ?
         AND o.completed_at < DATE_ADD(?, INTERVAL 1 DAY)
         ${popularBranchCondition}
       GROUP BY oi.item_name
       ORDER BY totalQuantity DESC
       LIMIT 5`,
      [restaurantId, weekStart, today, ...branchParams]
    );

    return res.status(200).json({
      success: true,
      message: "Dashboard overview loaded successfully.",

      restaurant: {
        id: restaurantId,
        name: restaurant.display_name || restaurant.legal_name,
        slug: restaurant.slug,
        currency: restaurant.currency,
        timezone: restaurant.timezone,
        status: restaurant.restaurant_status,
        role: restaurant.role,
        branchId,
        branchName: restaurant.branch_name
      },

      stats: {
        totalOrders: Number(statsRows[0].totalOrders || 0),
        todaySales: Number(statsRows[0].todaySales || 0),
        totalCustomers: Number(customerRows[0].totalCustomers || 0),
        pendingOrders: Number(statsRows[0].pendingOrders || 0)
      },

      orderStatus: orderStatusRows.map((row) => ({
        status: row.status,
        total: Number(row.total)
      })),

      salesRange: {
        from,
        to,
        totalDays: dateRange.length
      },

      dailySales,

      recentOrders: recentOrdersRows,

      popularItems: popularItemsRows.map((row) => ({
        itemName: row.item_name,
        totalQuantity: Number(row.totalQuantity || 0),
        totalSales: Number(row.totalSales || 0)
      }))
    });
  } catch (error) {
    console.error("Dashboard overview error:", error);
    next(error);
  }
};

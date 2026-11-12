
const pool = require("../config/db");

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

    // Restrict branch-based data when the user belongs to one branch.
    // Restaurant-level members can see all branches.
    const branchCondition = branchId
      ? " AND branch_id = ?"
      : "";

    const branchParams = branchId ? [branchId] : [];

    // 1. Dashboard statistics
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

    // 2. Total active customers in this restaurant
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

    // 4. Daily sales for the current week
    const [dailySalesRows] = await pool.execute(
      `SELECT
          DATE(completed_at) AS salesDate,
          COUNT(*) AS totalOrders,
          COALESCE(SUM(grand_total), 0) AS totalSales
       FROM orders
       WHERE restaurant_id = ?
         AND order_status = 'COMPLETED'
         AND completed_at >= DATE_SUB(
           CURDATE(),
           INTERVAL WEEKDAY(CURDATE()) DAY
         )
         AND completed_at < DATE_ADD(CURDATE(), INTERVAL 1 DAY)
         ${branchCondition}
       GROUP BY DATE(completed_at)
       ORDER BY salesDate ASC`,
      [restaurantId, ...branchParams]
    );

    // 5. Five most recent orders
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
         ${branchCondition.replaceAll("branch_id", "o.branch_id")}
       ORDER BY o.created_at DESC
       LIMIT 5`,
      [restaurantId, ...branchParams]
    );

    // 6. Five popular items this week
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
         AND o.completed_at >= DATE_SUB(
           CURDATE(),
           INTERVAL WEEKDAY(CURDATE()) DAY
         )
         AND o.completed_at < DATE_ADD(CURDATE(), INTERVAL 1 DAY)
         ${branchId ? "AND oi.branch_id = ?" : ""}
       GROUP BY oi.item_name
       ORDER BY totalQuantity DESC
       LIMIT 5`,
      [restaurantId, ...branchParams]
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

      dailySales: dailySalesRows.map((row) => ({
        date: row.salesDate,
        totalOrders: Number(row.totalOrders),
        totalSales: Number(row.totalSales)
      })),

      recentOrders: recentOrdersRows,

      popularItems: popularItemsRows.map((row) => ({
        itemName: row.item_name,
        totalQuantity: Number(row.totalQuantity),
        totalSales: Number(row.totalSales)
      }))
    });
  } catch (error) {
    console.error("Dashboard overview error:", error);
    next(error);
  }
};

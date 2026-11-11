
const pool = require("../config/db");

exports.getOverview = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [rows] = await pool.execute(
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

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    const restaurant = rows[0];

    return res.status(200).json({
      success: true,
      message: "Dashboard overview loaded successfully.",
      restaurant: {
        id: restaurant.restaurant_id,
        name:
          restaurant.display_name ||
          restaurant.legal_name,
        slug: restaurant.slug,
        currency: restaurant.currency,
        timezone: restaurant.timezone,
        status: restaurant.restaurant_status,
        role: restaurant.role,
        branchId: restaurant.branch_id,
        branchName: restaurant.branch_name
      },
      stats: {
        totalOrders: null,
        todaySales: null,
        totalCustomers: null,
        pendingOrders: null
      },
      statsMessage:
        "Sales and order statistics will be connected when those modules are developed."
    });
  } catch (error) {
    next(error);
  }
};

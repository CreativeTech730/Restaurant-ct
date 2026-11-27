
const { sql, getPool } = require("../config/sqlServer");

const financeAccess = async (req, res, next) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in to continue.",
      });
    }

    // Finance Dashboard sends the selected restaurant in this header.
    const rawRestaurantId =
      req.headers["x-restaurant-id"] ||
      req.params.restaurantId ||
      req.body?.restaurantId ||
      req.query?.restaurantId;

    const restaurantId = Number(rawRestaurantId);

    if (
      !rawRestaurantId ||
      !Number.isSafeInteger(restaurantId) ||
      restaurantId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid restaurant must be selected.",
      });
    }

    // Verify active restaurant membership and Finance permission.
    const pool = await getPool();

    const result = await pool
      .request()
      .input("userId", sql.BigInt, userId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .query(`
        SELECT TOP (1)
          rm.id,
          rm.restaurant_id,
          rm.branch_id,
          rm.role
        FROM restaurant_memberships rm
        INNER JOIN users u
          ON u.id = rm.user_id
        WHERE rm.user_id = @userId
          AND rm.restaurant_id = @restaurantId
          AND rm.status = 'active'
          AND u.is_active = 1
          AND rm.role IN ('owner', 'admin')
      `);

    const memberships = result.recordset;

    if (!memberships.length) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access Finance.",
      });
    }

    const membership = memberships[0];

    req.finance = {
      userId,
      restaurantId: Number(membership.restaurant_id),
      branchId: membership.branch_id,
      role: membership.role,
    };

    return next();
  } catch (error) {
    console.error("Finance access error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify Finance access.",
    });
  }
};

module.exports = financeAccess;

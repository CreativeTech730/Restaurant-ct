
const { sql, getPool } = require("../config/sqlServer");

// Get the current user's active restaurant
async function getActiveRestaurant(userId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1)
        restaurant_id
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY id ASC
    `);

  if (!result.recordset.length) {
    return null;
  }

  return result.recordset[0].restaurant_id;
}

// GET notifications
exports.getNotifications = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const restaurantId = await getActiveRestaurant(userId);

    if (!restaurantId) {
      return res.status(403).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    const pool = await getPool();

    const notificationsResult = await pool.request()
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("userId", sql.BigInt, userId)
      .query(`
        SELECT TOP (50)
          id,
          type,
          title,
          message,
          priority,
          related_entity_type,
          related_entity_id,
          is_read,
          read_at,
          created_at
        FROM notifications
        WHERE restaurant_id = @restaurantId
          AND (
            recipient_user_id IS NULL
            OR recipient_user_id = @userId
          )
        ORDER BY created_at DESC
      `);

    const countResult = await pool.request()
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("userId", sql.BigInt, userId)
      .query(`
        SELECT COUNT(*) AS unreadCount
        FROM notifications
        WHERE restaurant_id = @restaurantId
          AND (
            recipient_user_id IS NULL
            OR recipient_user_id = @userId
          )
          AND is_read = 0
      `);

    return res.json({
      success: true,
      notifications: notificationsResult.recordset,
      unreadCount: Number(countResult.recordset[0].unreadCount)
    });

  } catch (error) {
    next(error);
  }
};

// MARK ONE NOTIFICATION AS READ
exports.markAsRead = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const notificationId = req.params.id;

    const restaurantId = await getActiveRestaurant(userId);

    if (!restaurantId) {
      return res.status(403).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("notificationId", sql.BigInt, notificationId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("userId", sql.BigInt, userId)
      .query(`
        UPDATE notifications
        SET
          is_read = 1,
          read_at = SYSDATETIME()
        WHERE id = @notificationId
          AND restaurant_id = @restaurantId
          AND (
            recipient_user_id IS NULL
            OR recipient_user_id = @userId
          )
          AND is_read = 0
      `);

    return res.json({
      success: true,
      message: result.rowsAffected[0]
        ? "Notification marked as read."
        : "Notification was already read or not found."
    });

  } catch (error) {
    next(error);
  }
};

// MARK ALL NOTIFICATIONS AS READ
exports.markAllAsRead = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const restaurantId = await getActiveRestaurant(userId);

    if (!restaurantId) {
      return res.status(403).json({
        success: false,
        message: "No active restaurant membership found."
      });
    }

    const pool = await getPool();

    await pool.request()
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("userId", sql.BigInt, userId)
      .query(`
        UPDATE notifications
        SET
          is_read = 1,
          read_at = SYSDATETIME()
        WHERE restaurant_id = @restaurantId
          AND (
            recipient_user_id IS NULL
            OR recipient_user_id = @userId
          )
          AND is_read = 0
      `);

    return res.json({
      success: true,
      message: "All notifications marked as read."
    });

  } catch (error) {
    next(error);
  }
};

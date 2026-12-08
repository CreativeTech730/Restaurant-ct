
const { sql, getPool } = require("../config/sqlServer");

/**
 * Checks whether the authenticated membership has a permission.
 *
 * Priority:
 * 1. Owner always retains full access.
 * 2. Individual user_permissions override role_permissions.
 * 3. If neither grants access, deny by default.
 */
const authorizePermission = (permissionKey) => {
  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.userId) {
        return res.status(401).json({
          success: false,
          message: "Please log in to continue.",
        });
      }

      const { userId, membershipId, restaurantId } = req.user;

      if (!membershipId || !restaurantId) {
        return res.status(403).json({
          success: false,
          message: "An active restaurant membership is required.",
        });
      }

      if (!permissionKey || typeof permissionKey !== "string") {
        return res.status(500).json({
          success: false,
          message: "Invalid permission configuration.",
        });
      }

      const pool = await getPool();

      const result = await pool
        .request()
        .input("userId", sql.BigInt, userId)
        .input("membershipId", sql.BigInt, membershipId)
        .input("restaurantId", sql.BigInt, restaurantId)
        .input("permissionKey", sql.NVarChar(150), permissionKey)
        .query(`
          SELECT
            m.id AS membership_id,
            m.role,
            p.permission_key,
            up.is_allowed AS user_allowed,
            rp.is_allowed AS role_allowed
          FROM restaurant_memberships m
          INNER JOIN permissions p
            ON p.permission_key = @permissionKey
            AND p.is_active = 1
          LEFT JOIN user_permissions up
            ON up.membership_id = m.id
            AND up.permission_id = p.id
          LEFT JOIN role_permissions rp
            ON rp.restaurant_id = m.restaurant_id
            AND LOWER(rp.role) = LOWER(m.role)
            AND rp.permission_id = p.id
          WHERE
            m.id = @membershipId
            AND m.user_id = @userId
            AND m.restaurant_id = @restaurantId
            AND LOWER(m.status) = 'active';
        `);

      if (result.recordset.length === 0) {
        return res.status(403).json({
          success: false,
          message: "Your membership is inactive or this permission is unavailable.",
        });
      }

      const permission = result.recordset[0];

      const role = String(permission.role || "")
        .trim()
        .toLowerCase();

      // Owner must never lose access through role permission settings.
      if (role === "owner") {
        return next();
      }

      // An individual user's permission overrides the role permission.
      let isAllowed = false;

      if (permission.user_allowed !== null) {
        isAllowed = permission.user_allowed === true ||
          permission.user_allowed === 1;
      } else if (permission.role_allowed !== null) {
        isAllowed = permission.role_allowed === true ||
          permission.role_allowed === 1;
      }

      if (!isAllowed) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to perform this action.",
          requiredPermission: permissionKey,
        });
      }

      next();
    } catch (error) {
      console.error("Permission middleware error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to verify your permissions.",
      });
    }
  };
};

module.exports = authorizePermission;

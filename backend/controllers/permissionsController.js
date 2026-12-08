
const { sql, getPool } = require("../config/sqlServer");

const ALL_ROLES = [
  "owner",
  "admin",
  "manager",
  "cashier",
  "captain",
  "kitchen",
];

const EDITABLE_ROLES = {
  owner: ["admin", "manager", "cashier", "captain", "kitchen"],
  admin: ["manager", "cashier", "captain", "kitchen"],
  manager: ["cashier", "captain", "kitchen"],
};

const MANAGEMENT_ROLES = ["owner", "admin", "manager"];

// Verify the authenticated user's active membership from the database.
async function getActorMembership(req) {
  const { userId, membershipId, restaurantId } = req.user || {};

  if (!userId || !membershipId || !restaurantId) {
    return null;
  }

  const pool = await getPool();

  const result = await pool
    .request()
    .input("userId", sql.BigInt, userId)
    .input("membershipId", sql.BigInt, membershipId)
    .input("restaurantId", sql.BigInt, restaurantId)
    .query(`
      SELECT
        id,
        user_id,
        restaurant_id,
        role,
        branch_id
      FROM restaurant_memberships
      WHERE
        id = @membershipId
        AND user_id = @userId
        AND restaurant_id = @restaurantId
        AND LOWER(status) = 'active';
    `);

  return result.recordset[0] || null;
}

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

// GET /api/permissions
// Returns the active permission catalogue and role permission matrix.
exports.getPermissionsMatrix = async (req, res) => {
  try {
    const membership = await getActorMembership(req);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Your active restaurant membership could not be verified.",
      });
    }

    const actorRole = normalizeRole(membership.role);

    if (!MANAGEMENT_ROLES.includes(actorRole)) {
      return res.status(403).json({
        success: false,
        message: "You cannot access role permissions.",
      });
    }

    const pool = await getPool();

    const permissionsResult = await pool
      .request()
      .query(`
        SELECT
          id,
          permission_key,
          module,
          display_name,
          description
        FROM permissions
        WHERE is_active = 1
        ORDER BY module, id;
      `);

    const rolePermissionsResult = await pool
      .request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
          rp.role,
          p.permission_key,
          rp.is_allowed
        FROM role_permissions rp
        INNER JOIN permissions p
          ON p.id = rp.permission_id
        WHERE
          rp.restaurant_id = @restaurantId
          AND p.is_active = 1;
      `);

    const matrix = {};

    for (const role of ALL_ROLES) {
      matrix[role] = {};
    }

    for (const row of rolePermissionsResult.recordset) {
      const role = normalizeRole(row.role);

      if (!matrix[role]) {
        continue;
      }

      matrix[role][row.permission_key] =
        row.is_allowed === true || row.is_allowed === 1;
    }

    // Owner always retains all active permissions.
    for (const permission of permissionsResult.recordset) {
      matrix.owner[permission.permission_key] = true;
    }

    return res.status(200).json({
      success: true,
      roles: ALL_ROLES,
      editableRoles: EDITABLE_ROLES[actorRole] || [],
      permissions: permissionsResult.recordset,
      matrix,
    });
  } catch (error) {
    console.error("Get permissions matrix error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load role permissions.",
    });
  }
};

// PUT /api/permissions/role
// Saves permissions for one role in the current restaurant.
exports.updateRolePermissions = async (req, res) => {
  let transaction;

  try {
    const membership = await getActorMembership(req);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Your active restaurant membership could not be verified.",
      });
    }

    const actorRole = normalizeRole(membership.role);

    if (!MANAGEMENT_ROLES.includes(actorRole)) {
      return res.status(403).json({
        success: false,
        message: "You cannot manage role permissions.",
      });
    }

    const targetRole = normalizeRole(req.body.role);
    const permissions = req.body.permissions;

    // Owner permissions can never be edited.
    const editableRoles = EDITABLE_ROLES[actorRole] || [];

    if (!editableRoles.includes(targetRole)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to edit permissions for this role.",
      });
    }

    if (!Array.isArray(permissions) || permissions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid permissions array.",
      });
    }

    const seenKeys = new Set();

    for (const item of permissions) {
      if (
        !item ||
        typeof item.permissionKey !== "string" ||
        typeof item.isAllowed !== "boolean"
      ) {
        return res.status(400).json({
          success: false,
          message: "Each permission must contain permissionKey and boolean isAllowed.",
        });
      }

      if (seenKeys.has(item.permissionKey)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate permission keys are not allowed.",
        });
      }

      seenKeys.add(item.permissionKey);
    }

    const pool = await getPool();

    // Confirm that every submitted permission exists and is active.
    const catalogueResult = await pool
      .request()
      .query(`
        SELECT id, permission_key
        FROM permissions
        WHERE is_active = 1;
      `);

    const permissionIds = new Map(
      catalogueResult.recordset.map((item) => [
        item.permission_key,
        item.id,
      ])
    );

    for (const item of permissions) {
      if (!permissionIds.has(item.permissionKey)) {
        return res.status(400).json({
          success: false,
          message: `Unknown or inactive permission: ${item.permissionKey}`,
        });
      }
    }

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    for (const item of permissions) {
      const permissionId = permissionIds.get(item.permissionKey);

      // Update an existing role permission first.
      const updateResult = await new sql.Request(transaction)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("role", sql.NVarChar(50), targetRole)
        .input("permissionId", sql.BigInt, permissionId)
        .input("isAllowed", sql.Bit, item.isAllowed)
        .query(`
          UPDATE role_permissions
          SET is_allowed = @isAllowed
          WHERE
            restaurant_id = @restaurantId
            AND LOWER(role) = LOWER(@role)
            AND permission_id = @permissionId;
        `);

      // Insert if this role does not yet have a row for the permission.
      const affectedRows = updateResult.rowsAffected.reduce(
        (total, count) => total + count,
        0
      );

      if (affectedRows === 0) {
        await new sql.Request(transaction)
          .input("restaurantId", sql.BigInt, membership.restaurant_id)
          .input("role", sql.NVarChar(50), targetRole)
          .input("permissionId", sql.BigInt, permissionId)
          .input("isAllowed", sql.Bit, item.isAllowed)
          .query(`
            INSERT INTO role_permissions (
              restaurant_id,
              role,
              permission_id,
              is_allowed,
              created_at
            )
            SELECT
              @restaurantId,
              @role,
              @permissionId,
              @isAllowed,
              SYSDATETIME()
            WHERE NOT EXISTS (
              SELECT 1
              FROM role_permissions
              WHERE
                restaurant_id = @restaurantId
                AND LOWER(role) = LOWER(@role)
                AND permission_id = @permissionId
            );
          `);
      }
    }

    await transaction.commit();

    return res.status(200).json({
      success: true,
      message: `Permissions updated successfully for ${targetRole}.`,
      role: targetRole,
      updatedCount: permissions.length,
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error("Permission transaction rollback error:", rollbackError);
      }
    }

    console.error("Update role permissions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save role permissions.",
    });
  }
};

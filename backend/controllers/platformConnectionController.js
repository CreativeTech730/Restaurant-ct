
const { sql, getPool } = require("../config/sqlServer");

const ALLOWED_ROLES = ["owner", "admin", "manager"];
const ALLOWED_PLATFORMS = ["zomato", "swiggy"];

// ======================================================
// CHECK USER ROLE
// ======================================================

function hasPlatformPermission(req) {
  const role = String(req.user?.role || "").toLowerCase();
  return ALLOWED_ROLES.includes(role);
}

// ======================================================
// RESOLVE ACTIVE RESTAURANT AND BRANCH
// ======================================================

async function resolveRestaurantBranch(pool, req) {
  const restaurantId = req.user?.restaurantId;
  let branchId = req.user?.branchId;

  if (!restaurantId) {
    return { error: "Restaurant information is missing from login." };
  }

  // Owner without a selected branch can use the first active branch.
  if (!branchId) {
    if (String(req.user?.role).toLowerCase() !== "owner") {
      return { error: "Branch information is missing from login." };
    }

    const branchResult = await pool.request()
      .input("restaurantId", sql.BigInt, restaurantId)
      .query(`
        SELECT TOP 1 id
        FROM dbo.branches
        WHERE restaurant_id = @restaurantId
          AND is_active = 1
        ORDER BY id ASC
      `);

    if (!branchResult.recordset.length) {
      return { error: "No active branch found for this restaurant." };
    }

    branchId = branchResult.recordset[0].id;
  }

  // Verify branch belongs to the authenticated restaurant.
  const verifyBranch = await pool.request()
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId)
    .query(`
      SELECT id
      FROM dbo.branches
      WHERE id = @branchId
        AND restaurant_id = @restaurantId
        AND is_active = 1
    `);

  if (!verifyBranch.recordset.length) {
    return { error: "Invalid or inactive restaurant branch." };
  }

  return {
    restaurantId,
    branchId: verifyBranch.recordset[0].id
  };
}

// ======================================================
// VERIFY USER ACCESS TO BRANCH
// ======================================================

async function verifyBranchAccess(pool, req, restaurantId, branchId) {
  const result = await pool.request()
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId)
    .input("userId", sql.BigInt, req.user.userId)
    .query(`
      SELECT TOP 1 rm.id
      FROM dbo.restaurant_memberships rm
      INNER JOIN dbo.branches b
        ON b.id = @branchId
       AND b.restaurant_id = rm.restaurant_id
      WHERE rm.restaurant_id = @restaurantId
        AND rm.user_id = @userId
        AND rm.status = 'active'
        AND b.is_active = 1
        AND (
          rm.branch_id = @branchId
          OR (
            rm.branch_id IS NULL
            AND LOWER(rm.role) = 'owner'
          )
        )
    `);

  return result.recordset.length > 0;
}

// ======================================================
// COMMON AUTHORIZATION
// ======================================================

async function getAuthorizedBranch(req) {
  if (!hasPlatformPermission(req)) {
    return {
      status: 403,
      error: "You do not have permission to manage platform integrations."
    };
  }

  if (!req.user?.userId) {
    return {
      status: 401,
      error: "User information is missing from login."
    };
  }

  const pool = await getPool();

  const branchContext = await resolveRestaurantBranch(pool, req);

  if (branchContext.error) {
    return {
      status: 400,
      error: branchContext.error
    };
  }

  const { restaurantId, branchId } = branchContext;

  const hasAccess = await verifyBranchAccess(
    pool,
    req,
    restaurantId,
    branchId
  );

  if (!hasAccess) {
    return {
      status: 403,
      error: "You are not authorized for this restaurant branch."
    };
  }

  return {
    pool,
    restaurantId,
    branchId
  };
}

// ======================================================
// GET PLATFORM CONNECTIONS
// ======================================================

const getPlatformConnections = async (req, res) => {
  try {
    const access = await getAuthorizedBranch(req);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const { pool, restaurantId, branchId } = access;

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        SELECT
          id,
          restaurant_id,
          branch_id,
          platform,
          external_outlet_id,
          connection_status,
          last_sync_at,
          is_enabled,
          created_at,
          updated_at
        FROM dbo.platform_connections
        WHERE restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY created_at DESC
      `);

    return res.status(200).json({
      success: true,
      connections: result.recordset,
      branchId
    });

  } catch (error) {
    console.error("Get platform connections error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve platform connections."
    });
  }
};

// ======================================================
// CREATE OR UPDATE PLATFORM CONNECTION
// ======================================================

const savePlatformConnection = async (req, res) => {
  try {
    const access = await getAuthorizedBranch(req);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const { pool, restaurantId, branchId } = access;

    const normalizedPlatform = String(req.body?.platform || "")
      .trim()
      .toLowerCase();

    const externalOutletId = String(req.body?.externalOutletId || "").trim();

    if (!ALLOWED_PLATFORMS.includes(normalizedPlatform)) {
      return res.status(400).json({
        success: false,
        message: "Platform must be either zomato or swiggy."
      });
    }

    if (!externalOutletId || externalOutletId.length > 200) {
      return res.status(400).json({
        success: false,
        message: "A valid external outlet ID is required."
      });
    }

    const existing = await pool.request()
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .input("platform", sql.NVarChar, normalizedPlatform)
      .query(`
        SELECT TOP 1 id
        FROM dbo.platform_connections
        WHERE restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND platform = @platform
      `);

    let result;

    if (existing.recordset.length > 0) {
      result = await pool.request()
        .input("id", sql.BigInt, existing.recordset[0].id)
        .input("restaurantId", sql.BigInt, restaurantId)
        .input("branchId", sql.BigInt, branchId)
        .input("externalOutletId", sql.NVarChar, externalOutletId)
        .query(`
          UPDATE dbo.platform_connections
          SET external_outlet_id = @externalOutletId,
              connection_status = 'pending',
              is_enabled = 1,
              updated_at = SYSUTCDATETIME()
          WHERE id = @id
            AND restaurant_id = @restaurantId
            AND branch_id = @branchId;

          SELECT *
          FROM dbo.platform_connections
          WHERE id = @id
            AND restaurant_id = @restaurantId
            AND branch_id = @branchId;
        `);

    } else {
      result = await pool.request()
        .input("restaurantId", sql.BigInt, restaurantId)
        .input("branchId", sql.BigInt, branchId)
        .input("platform", sql.NVarChar, normalizedPlatform)
        .input("externalOutletId", sql.NVarChar, externalOutletId)
        .query(`
          INSERT INTO dbo.platform_connections (
            restaurant_id,
            branch_id,
            platform,
            external_outlet_id,
            connection_status,
            is_enabled,
            created_at,
            updated_at
          )
          OUTPUT INSERTED.*
          VALUES (
            @restaurantId,
            @branchId,
            @platform,
            @externalOutletId,
            'pending',
            1,
            SYSUTCDATETIME(),
            SYSUTCDATETIME()
          );
        `);
    }

    return res.status(200).json({
      success: true,
      message: "Platform connection record saved. API authorization is still pending.",
      connection: result.recordset[0]
    });

  } catch (error) {
    console.error("Save platform connection error:", error);

    if (error.number === 2601 || error.number === 2627) {
      return res.status(409).json({
        success: false,
        message: "A connection already exists for this platform and branch."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to save platform connection."
    });
  }
};

// ======================================================
// ENABLE OR DISABLE PLATFORM CONNECTION
// ======================================================

const updatePlatformConnectionStatus = async (req, res) => {
  try {
    const access = await getAuthorizedBranch(req);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const { pool, restaurantId, branchId } = access;

    const connectionId = String(req.params.id || "");
    const { isEnabled } = req.body || {};

    if (!/^[1-9]\d*$/.test(connectionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid platform connection ID."
      });
    }

    if (typeof isEnabled !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isEnabled must be true or false."
      });
    }

    const result = await pool.request()
      .input("id", sql.BigInt, connectionId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .input("isEnabled", sql.Bit, isEnabled)
      .query(`
        UPDATE dbo.platform_connections
        SET is_enabled = @isEnabled,
            updated_at = SYSUTCDATETIME()
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId;

        SELECT @@ROWCOUNT AS affectedRows;
      `);

    if (result.recordset[0].affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Platform connection not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: isEnabled
        ? "Platform connection enabled."
        : "Platform connection disabled."
    });

  } catch (error) {
    console.error("Update platform connection status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update platform connection."
    });
  }
};

// ======================================================
// EXPORTS
// ======================================================

module.exports = {
  getPlatformConnections,
  savePlatformConnection,
  updatePlatformConnectionStatus
};

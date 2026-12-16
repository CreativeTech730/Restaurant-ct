
const { sql, getPool } = require("../config/sqlServer");

const ALLOWED_ROLES = ["owner", "admin", "manager"];

// ======================================================
// CHECK PLATFORM PERMISSION
// ======================================================

function hasPlatformPermission(req) {
  const role = String(req.user?.role || "").toLowerCase();
  return ALLOWED_ROLES.includes(role);
}

// ======================================================
// VERIFY RESTAURANT AND BRANCH ACCESS
// ======================================================

async function getAuthorizedBranch(req, pool) {
  if (!hasPlatformPermission(req)) {
    return {
      status: 403,
      error: "You do not have permission to manage platform menu mappings."
    };
  }

  const restaurantId = req.user?.restaurantId;
  const userId = req.user?.userId;
  let branchId = req.user?.branchId;

  if (!restaurantId || !userId) {
    return {
      status: 400,
      error: "Restaurant or user information is missing from login."
    };
  }

  // Restaurant-wide owner can use the first active branch.
  if (!branchId) {
    if (String(req.user.role).toLowerCase() !== "owner") {
      return {
        status: 400,
        error: "Branch information is missing from login."
      };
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
      return {
        status: 400,
        error: "No active branch found for this restaurant."
      };
    }

    branchId = branchResult.recordset[0].id;
  }

  // Verify selected branch belongs to this restaurant.
  const branchResult = await pool.request()
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId)
    .query(`
      SELECT id
      FROM dbo.branches
      WHERE id = @branchId
        AND restaurant_id = @restaurantId
        AND is_active = 1
    `);

  if (!branchResult.recordset.length) {
    return {
      status: 400,
      error: "Invalid or inactive restaurant branch."
    };
  }

  // Verify active membership and branch access.
  const membershipResult = await pool.request()
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId)
    .input("userId", sql.BigInt, userId)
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

  if (!membershipResult.recordset.length) {
    return {
      status: 403,
      error: "You are not authorized for this restaurant branch."
    };
  }

  return {
    restaurantId,
    branchId: branchResult.recordset[0].id
  };
}

// ======================================================
// VALIDATE POSITIVE SQL ID
// ======================================================

function isValidId(value) {
  return (
    /^[1-9]\d*$/.test(String(value || "")) &&
    Number.isSafeInteger(Number(value))
  );
}

// ======================================================
// GET PLATFORM MENU MAPPINGS
// ======================================================

const getPlatformMenuMappings = async (req, res) => {
  try {
    const connectionId = req.query.connectionId;

    if (!isValidId(connectionId)) {
      return res.status(400).json({
        success: false,
        message: "A valid connection ID is required."
      });
    }

    const pool = await getPool();

    const access = await getAuthorizedBranch(req, pool);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const { restaurantId, branchId } = access;

    // Verify connection belongs to this restaurant and branch.
    const connectionResult = await pool.request()
      .input("connectionId", sql.BigInt, connectionId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        SELECT id, platform, branch_id
        FROM dbo.platform_connections
        WHERE id = @connectionId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
      `);

    if (!connectionResult.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Platform connection not found."
      });
    }

    const result = await pool.request()
      .input("connectionId", sql.BigInt, connectionId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .query(`
        SELECT
          pmm.id AS mapping_id,
          pmm.connection_id,
          pmm.external_item_id,
          pmm.menu_item_id,
          pmm.is_enabled,
          mi.item_name,
          mi.item_code,
          mi.price,
          mi.food_type,
          mi.is_available
        FROM dbo.platform_menu_mappings pmm
        INNER JOIN dbo.menu_items mi
          ON mi.id = pmm.menu_item_id
         AND mi.restaurant_id = pmm.restaurant_id
        WHERE pmm.connection_id = @connectionId
          AND pmm.restaurant_id = @restaurantId
        ORDER BY mi.item_name
      `);

    return res.status(200).json({
      success: true,
      platform: connectionResult.recordset[0].platform,
      mappings: result.recordset
    });

  } catch (error) {
    console.error("Get platform menu mappings error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch menu mappings."
    });
  }
};

// ======================================================
// CREATE OR UPDATE MENU MAPPING
// ======================================================

const savePlatformMenuMapping = async (req, res) => {
  try {
    const {
      connectionId,
      externalItemId,
      menuItemId
    } = req.body || {};

    if (
      !isValidId(connectionId) ||
      !isValidId(menuItemId) ||
      typeof externalItemId !== "string" ||
      !externalItemId.trim() ||
      externalItemId.trim().length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid connection ID, external item ID and menu item ID are required."
      });
    }

    const pool = await getPool();

    const access = await getAuthorizedBranch(req, pool);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const { restaurantId, branchId } = access;
    const externalId = externalItemId.trim();

    // Verify connection belongs to this restaurant and branch.
    const connectionResult = await pool.request()
      .input("connectionId", sql.BigInt, connectionId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        SELECT id
        FROM dbo.platform_connections
        WHERE id = @connectionId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
      `);

    if (!connectionResult.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Platform connection not found."
      });
    }

    // Menu items are restaurant-wide in the current schema.
    const menuResult = await pool.request()
      .input("menuItemId", sql.BigInt, menuItemId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .query(`
        SELECT id
        FROM dbo.menu_items
        WHERE id = @menuItemId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!menuResult.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Active menu item not found in this restaurant."
      });
    }

    // Find an existing external item mapping.
    const existingResult = await pool.request()
      .input("connectionId", sql.BigInt, connectionId)
      .input("externalItemId", sql.NVarChar(200), externalId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .query(`
        SELECT id
        FROM dbo.platform_menu_mappings
        WHERE connection_id = @connectionId
          AND external_item_id = @externalItemId
          AND restaurant_id = @restaurantId
      `);

    if (existingResult.recordset.length) {
      await pool.request()
        .input("id", sql.BigInt, existingResult.recordset[0].id)
        .input("restaurantId", sql.BigInt, restaurantId)
        .input("menuItemId", sql.BigInt, menuItemId)
        .query(`
          UPDATE dbo.platform_menu_mappings
          SET menu_item_id = @menuItemId,
              is_enabled = 1,
              updated_at = SYSUTCDATETIME()
          WHERE id = @id
            AND restaurant_id = @restaurantId
        `);

      return res.status(200).json({
        success: true,
        message: "Menu mapping updated successfully."
      });
    }

    // Create new mapping.
    await pool.request()
      .input("connectionId", sql.BigInt, connectionId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("externalItemId", sql.NVarChar(200), externalId)
      .input("menuItemId", sql.BigInt, menuItemId)
      .query(`
        INSERT INTO dbo.platform_menu_mappings (
          connection_id,
          restaurant_id,
          external_item_id,
          menu_item_id,
          is_enabled,
          created_at,
          updated_at
        )
        VALUES (
          @connectionId,
          @restaurantId,
          @externalItemId,
          @menuItemId,
          1,
          SYSUTCDATETIME(),
          SYSUTCDATETIME()
        )
      `);

    return res.status(201).json({
      success: true,
      message: "Menu mapping created successfully."
    });

  } catch (error) {
    console.error("Save platform menu mapping error:", error);

    if (error.number === 2601 || error.number === 2627) {
      return res.status(409).json({
        success: false,
        message: "This external item or internal menu item is already mapped for this platform connection."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to save menu mapping."
    });
  }
};

// ======================================================
// DELETE MENU MAPPING
// ======================================================

const deletePlatformMenuMapping = async (req, res) => {
  try {
    const mappingId = req.params.id;

    if (!isValidId(mappingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid mapping ID."
      });
    }

    const pool = await getPool();

    const access = await getAuthorizedBranch(req, pool);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const { restaurantId, branchId } = access;

    // Delete only mappings belonging to the authorized branch connection.
    const result = await pool.request()
      .input("mappingId", sql.BigInt, mappingId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        DELETE pmm
        FROM dbo.platform_menu_mappings pmm
        INNER JOIN dbo.platform_connections pc
          ON pc.id = pmm.connection_id
         AND pc.restaurant_id = pmm.restaurant_id
        WHERE pmm.id = @mappingId
          AND pmm.restaurant_id = @restaurantId
          AND pc.branch_id = @branchId;
      `);

    if (!result.rowsAffected[0]) {
      return res.status(404).json({
        success: false,
        message: "Menu mapping not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Menu mapping deleted successfully."
    });

  } catch (error) {
    console.error("Delete platform menu mapping error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete menu mapping."
    });
  }
};

// ======================================================
// EXPORTS
// ======================================================

module.exports = {
  getPlatformMenuMappings,
  savePlatformMenuMapping,
  deletePlatformMenuMapping
};

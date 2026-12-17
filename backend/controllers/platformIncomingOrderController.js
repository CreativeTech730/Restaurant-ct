const { sql, getPool } = require("../config/sqlServer");
const crypto = require("crypto");
const { deductRecipeStock } = require("../services/orderInventoryService");

const ALLOWED_ROLES = ["owner", "admin", "manager", "cashier"];
const ALLOWED_PLATFORMS = ["ZOMATO", "SWIGGY"];

// ------------------------------------------------------
// COMMON HELPERS
// ------------------------------------------------------

function isValidId(value) {
  return (
    /^[1-9]\d*$/.test(String(value || "")) &&
    Number.isSafeInteger(Number(value))
  );
}

function toPaise(value) {
  return Math.round(Number(value) * 100);
}

function fromPaise(value) {
  return Number((value / 100).toFixed(2));
}

function isValidMoney(value) {
  return (
    value !== undefined &&
    value !== null &&
    /^\d+(\.\d{1,2})?$/.test(String(value)) &&
    Number.isFinite(Number(value))
  );
}

function hasPlatformPermission(req) {
  const role = String(req.user?.role || "").toLowerCase();
  return ALLOWED_ROLES.includes(role);
}

// ------------------------------------------------------
// VERIFY RESTAURANT AND BRANCH ACCESS
// ------------------------------------------------------

async function getAuthorizedBranch(req, pool) {
  if (!hasPlatformPermission(req)) {
    return {
      status: 403,
      error: "You do not have permission to manage platform orders.",
    };
  }

  const restaurantId = req.user?.restaurantId;
  const userId = req.user?.userId;
  let branchId = req.user?.branchId;

  if (!restaurantId || !userId) {
    return {
      status: 400,
      error: "Restaurant or user information is missing from login.",
    };
  }

  if (!branchId) {
    if (String(req.user?.role).toLowerCase() !== "owner") {
      return {
        status: 400,
        error: "Branch information is missing from login.",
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
        error: "No active branch found.",
      };
    }

    branchId = branchResult.recordset[0].id;
  }

  const accessResult = await pool.request()
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId)
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP 1 b.id
      FROM dbo.branches b
      INNER JOIN dbo.restaurant_memberships rm
        ON rm.restaurant_id = b.restaurant_id
      WHERE b.id = @branchId
        AND b.restaurant_id = @restaurantId
        AND b.is_active = 1
        AND rm.user_id = @userId
        AND rm.status = 'active'
        AND (
          rm.branch_id = b.id
          OR (
            rm.branch_id IS NULL
            AND LOWER(rm.role) = 'owner'
          )
        )
    `);

  if (!accessResult.recordset.length) {
    return {
      status: 403,
      error: "You are not authorized for this restaurant branch.",
    };
  }

  return {
    restaurantId,
    branchId: accessResult.recordset[0].id,
  };
}

// ------------------------------------------------------
// VERIFY PLATFORM CONNECTION
// ------------------------------------------------------

async function getPlatformConnection(
  pool,
  restaurantId,
  branchId,
  platform
) {
  const result = await pool.request()
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId)
    .input("platform", sql.NVarChar(120), platform)
    .query(`
      SELECT
        id,
        platform,
        connection_status,
        is_enabled,
        external_outlet_id
      FROM dbo.platform_connections
      WHERE restaurant_id = @restaurantId
        AND branch_id = @branchId
        AND platform = @platform
    `);

  if (!result.recordset.length) {
    return {
      error: "Platform connection not found for this branch.",
    };
  }

  const connection = result.recordset[0];

  if (!connection.is_enabled) {
    return {
      error: "This platform connection is disabled.",
    };
  }

  return { connection };
}

// ------------------------------------------------------
// SIMULATE INCOMING PLATFORM ORDER
// ------------------------------------------------------

const simulateIncomingPlatformOrder = async (req, res) => {
  try {
    const pool = await getPool();

    const access = await getAuthorizedBranch(req, pool);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error,
      });
    }

    const {
      restaurantId,
      branchId,
    } = access;

    const {
      platform,
      externalOrderId,
      customerName,
      customerPhone,
      items,
      deliveryCharge = 0,
      discountAmount = 0,
      deliveryAddress,
      notes,
    } = req.body || {};

    // 1. Validate platform and external order ID.

    const normalizedPlatform = String(platform || "")
      .trim()
      .toUpperCase();

    if (!ALLOWED_PLATFORMS.includes(normalizedPlatform)) {
      return res.status(400).json({
        success: false,
        message: "Platform must be ZOMATO or SWIGGY.",
      });
    }

    const normalizedExternalOrderId = String(externalOrderId || "").trim();

    if (
      !normalizedExternalOrderId ||
      normalizedExternalOrderId.length > 400
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid external order ID is required.",
      });
    }

    if (
      customerName !== undefined &&
      customerName !== null &&
      String(customerName).length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Customer name is too long.",
      });
    }

    if (
      customerPhone !== undefined &&
      customerPhone !== null &&
      String(customerPhone).length > 30
    ) {
      return res.status(400).json({
        success: false,
        message: "Customer phone number is too long.",
      });
    }

    // 2. Validate order items.

    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Add between 1 and 100 order items.",
      });
    }

        // 2. Validate order items.

    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Add between 1 and 100 order items.",
      });
    }

    if (!isValidMoney(deliveryCharge) || !isValidMoney(discountAmount)) {
      return res.status(400).json({
        success: false,
        message: "Invalid delivery charge or discount amount.",
      });
    }

    if (Number(deliveryCharge) < 0 || Number(discountAmount) < 0) {
      return res.status(400).json({
        success: false,
        message: "Amounts cannot be negative.",
      });
    }

    const connectionResult = await getPlatformConnection(
      pool,
      restaurantId,
      branchId,
      normalizedPlatform
    );

    if (connectionResult.error) {
      return res.status(400).json({
        success: false,
        message: connectionResult.error,
      });
    }

    const connection = connectionResult.connection;

    // 3. Validate mapped menu items and calculate totals.

    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const calculatedItems = [];
      let subtotalPaise = 0;
      let taxPaise = 0;

      for (const item of items) {
        const externalItemId = String(item.externalItemId || "").trim();
        const quantity = Number(item.quantity);

        if (
          !externalItemId ||
          externalItemId.length > 200 ||
          !Number.isInteger(quantity) ||
          quantity <= 0 ||
          quantity > 1000
        ) {
          throw new Error("Invalid external item ID or quantity.");
        }

        const mappingResult = await transaction.request()
          .input("connectionId", sql.BigInt, connection.id)
          .input("externalItemId", sql.NVarChar(200), externalItemId)
          .input("restaurantId", sql.BigInt, restaurantId)
          .query(`
            SELECT
              pmm.menu_item_id,
              mi.item_name,
              mi.price,
              mi.gst_rate,
              mi.food_type
            FROM dbo.platform_menu_mappings pmm
            INNER JOIN dbo.menu_items mi
              ON mi.id = pmm.menu_item_id
             AND mi.restaurant_id = pmm.restaurant_id
            WHERE pmm.connection_id = @connectionId
              AND pmm.external_item_id = @externalItemId
              AND pmm.restaurant_id = @restaurantId
              AND pmm.is_enabled = 1
              AND mi.is_active = 1
              AND mi.is_available = 1
          `);

        if (!mappingResult.recordset.length) {
          throw new Error(
            `Menu item mapping not found or unavailable: ${externalItemId}`
          );
        }

        const menuItem = mappingResult.recordset[0];

        const unitPricePaise = toPaise(menuItem.price);
        const itemSubtotalPaise = unitPricePaise * quantity;
        const itemTaxPaise = Math.round(
          itemSubtotalPaise * Number(menuItem.gst_rate || 0) / 100
        );

        subtotalPaise += itemSubtotalPaise;
        taxPaise += itemTaxPaise;

        calculatedItems.push({
          externalItemId,
          menuItemId: menuItem.menu_item_id,
          itemName: menuItem.item_name,
          foodType: menuItem.food_type,
          quantity,
          unitPrice: Number(menuItem.price),
          gstRate: Number(menuItem.gst_rate || 0),
          subtotal: fromPaise(itemSubtotalPaise),
          taxAmount: fromPaise(itemTaxPaise),
          total: fromPaise(itemSubtotalPaise + itemTaxPaise),
        });
      }

      // 4. Calculate incoming order totals.
      // Delivery charge is stored for reference only.
      // It is not included in the internal POS order total.

      const discountPaise = toPaise(discountAmount);

      if (discountPaise > subtotalPaise) {
        throw new Error("Discount cannot exceed the item subtotal.");
      }

      const grandTotalPaise =
        subtotalPaise - discountPaise + taxPaise;

      const orderItemsJson = JSON.stringify(calculatedItems);

      const orderDetailsJson = JSON.stringify({
        deliveryAddress: deliveryAddress || null,
        notes: notes || null,
      });

      // 5. Insert incoming order as PENDING.

      const insertResult = await transaction.request()
        .input("connectionId", sql.BigInt, connection.id)
        .input("restaurantId", sql.BigInt, restaurantId)
        .input("branchId", sql.BigInt, branchId)
        .input("platform", sql.NVarChar(120), normalizedPlatform)
        .input("externalOrderId", sql.NVarChar(400), normalizedExternalOrderId)
        .input("customerName", sql.NVarChar(200), customerName || null)
        .input("customerPhone", sql.NVarChar(30), customerPhone || null)
        .input("orderItemsJson", sql.NVarChar(sql.MAX), orderItemsJson)
        .input("orderDetailsJson", sql.NVarChar(sql.MAX), orderDetailsJson)
        .input("subtotal", sql.Decimal(12, 2), fromPaise(subtotalPaise))
        .input("taxAmount", sql.Decimal(12, 2), fromPaise(taxPaise))
        .input("deliveryCharge", sql.Decimal(12, 2), Number(deliveryCharge))
        .input("discountAmount", sql.Decimal(12, 2), Number(discountAmount))
        .input("grandTotal", sql.Decimal(12, 2), fromPaise(grandTotalPaise))
        .query(`
          INSERT INTO dbo.platform_incoming_orders (
            connection_id,
            restaurant_id,
            branch_id,
            platform,
            external_order_id,
            customer_name,
            customer_phone,
            order_items_json,
            order_details_json,
            subtotal,
            tax_amount,
            delivery_charge,
            discount_amount,
            grand_total,
            acceptance_status,
            received_at,
            updated_at
          )
          OUTPUT INSERTED.*
          VALUES (
            @connectionId,
            @restaurantId,
            @branchId,
            @platform,
            @externalOrderId,
            @customerName,
            @customerPhone,
            @orderItemsJson,
            @orderDetailsJson,
            @subtotal,
            @taxAmount,
            @deliveryCharge,
            @discountAmount,
            @grandTotal,
            'PENDING',
            GETDATE(),
            GETDATE()
          )
        `);

      await transaction.commit();

      return res.status(201).json({
        success: true,
        message: "Simulated platform order received successfully.",
        data: insertResult.recordset[0],
      });
    } catch (error) {
      await transaction.rollback();

      if (error.number === 2627 || error.number === 2601) {
        return res.status(409).json({
          success: false,
          message: "This external platform order already exists.",
        });
      }

      throw error;
    }
  } catch (error) {
    console.error("Simulate incoming platform order error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to receive simulated platform order.",
    });
  }
};

// ------------------------------------------------------
// GET INCOMING PLATFORM ORDERS
// ------------------------------------------------------

const getIncomingPlatformOrders = async (req, res) => {
  try {
    const pool = await getPool();
    const access = await getAuthorizedBranch(req, pool);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error,
      });
    }

    const { restaurantId, branchId } = access;

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        SELECT
          id,
          connection_id,
          restaurant_id,
          branch_id,
          platform,
          external_order_id,
          customer_name,
          customer_phone,
          order_items_json,
          order_details_json,
          subtotal,
          tax_amount,
          delivery_charge,
          discount_amount,
          grand_total,
          acceptance_status,
          rejection_reason,
          internal_order_id,
          received_at,
          accepted_at,
          rejected_at,
          updated_at
        FROM dbo.platform_incoming_orders
        WHERE restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY received_at DESC, id DESC
      `);

    return res.json({
      success: true,
      data: result.recordset,
    });
  } catch (error) {
    console.error("Get incoming platform orders error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve incoming platform orders.",
    });
  }
};

// ------------------------------------------------------
// GET INCOMING PLATFORM ORDER BY ID
// ------------------------------------------------------

const getIncomingPlatformOrderById = async (req, res) => {
  try {
    const pool = await getPool();
    const access = await getAuthorizedBranch(req, pool);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error,
      });
    }

    const { restaurantId, branchId } = access;
    const incomingOrderId = req.params.id;

    if (!isValidId(incomingOrderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid incoming order ID.",
      });
    }

    const result = await pool.request()
      .input("id", sql.BigInt, incomingOrderId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        SELECT *
        FROM dbo.platform_incoming_orders
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
      `);

    if (!result.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Incoming platform order not found.",
      });
    }

    return res.json({
      success: true,
      data: result.recordset[0],
    });
  } catch (error) {
    console.error("Get incoming platform order error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve incoming platform order.",
    });
  }
};

// ------------------------------------------------------
// ACCEPT INCOMING PLATFORM ORDER
// ------------------------------------------------------

const acceptIncomingPlatformOrder = async (req, res) => {
  let transaction;
  let transactionStarted = false;

  try {
    const pool = await getPool();
    const access = await getAuthorizedBranch(req, pool);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error,
      });
    }

    const { restaurantId, branchId } = access;
    const userId = req.user.userId;
    const incomingOrderId = req.params.id;

    if (!isValidId(incomingOrderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid incoming order ID.",
      });
    }

    transaction = new sql.Transaction(pool);
    await transaction.begin();
    transactionStarted = true;

    // 1. Lock incoming order to prevent duplicate acceptance.

    const incomingResult = await transaction.request()
      .input("id", sql.BigInt, incomingOrderId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .query(`
        SELECT *
        FROM dbo.platform_incoming_orders WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
      `);

    if (!incomingResult.recordset.length) {
      await transaction.rollback();
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Incoming platform order not found.",
      });
    }

    const incomingOrder = incomingResult.recordset[0];

    if (incomingOrder.acceptance_status !== "PENDING") {
      await transaction.rollback();
      transactionStarted = false;

      return res.status(409).json({
        success: false,
        message: `Order is already ${incomingOrder.acceptance_status}.`,
      });
    }

    // 2. Read incoming item snapshots.

    let incomingItems;

    try {
      incomingItems = JSON.parse(incomingOrder.order_items_json);
    } catch {
      throw new Error("Invalid incoming order items data.");
    }

    if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
      throw new Error("Incoming order has no valid items.");
    }

    // 3. Revalidate current menu items and prepare inventory data.

    const calculatedItems = [];
    let subtotalPaise = 0;
    let taxPaise = 0;

    for (const item of incomingItems) {
      const menuItemResult = await transaction.request()
        .input("menuItemId", sql.BigInt, item.menuItemId)
        .input("restaurantId", sql.BigInt, restaurantId)
        .query(`
          SELECT
            id,
            item_name,
            food_type,
            price,
            gst_rate,
            is_active,
            is_available
          FROM dbo.menu_items
          WHERE id = @menuItemId
            AND restaurant_id = @restaurantId
        `);

      if (!menuItemResult.recordset.length) {
        throw new Error(`Menu item not found: ${item.itemName}`);
      }

      const menuItem = menuItemResult.recordset[0];

      if (!menuItem.is_active || !menuItem.is_available) {
        throw new Error(`Menu item is unavailable: ${menuItem.item_name}`);
      }

      const quantity = Number(item.quantity);

      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error(`Invalid quantity for ${menuItem.item_name}.`);
      }

      const unitPricePaise = toPaise(menuItem.price);
      const itemSubtotalPaise = unitPricePaise * quantity;
      const itemTaxPaise = Math.round(
        itemSubtotalPaise * Number(menuItem.gst_rate || 0) / 100
      );

      subtotalPaise += itemSubtotalPaise;
      taxPaise += itemTaxPaise;

      calculatedItems.push({
        menuItem,
        quantity,
        unitPrice: Number(menuItem.price),
        gstRate: Number(menuItem.gst_rate || 0),
        basePaise: itemSubtotalPaise,
        discountPaise: 0,
        taxablePaise: itemSubtotalPaise,
        taxPaise: itemTaxPaise,
        lineTotalPaise: itemSubtotalPaise + itemTaxPaise,
        itemNotes: null,
      });
    }

    // 4. Calculate internal POS total.
    // Delivery charge is intentionally excluded.

    const discountPaise = toPaise(incomingOrder.discount_amount || 0);

    if (discountPaise > subtotalPaise) {
      throw new Error("Incoming order discount exceeds item subtotal.");
    }

    const grandTotalPaise =
      subtotalPaise - discountPaise + taxPaise;

    // 5. Generate internal order number.

    const orderNumber = `PLT-${crypto.randomUUID()
      .replace(/-/g, "")
      .substring(0, 12)
      .toUpperCase()}`;

    const invoiceNumber = orderNumber;

    // 6. Insert into existing orders table.

    const orderResult = await transaction.request()
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .input("userId", sql.BigInt, userId)
      .input("orderNumber", sql.NVarChar(100), orderNumber)
      .input("invoiceNumber", sql.NVarChar(100), invoiceNumber)
      .input("platform", sql.NVarChar(120), incomingOrder.platform)
      .input("customerName", sql.NVarChar(200), incomingOrder.customer_name)
      .input("customerPhone", sql.NVarChar(30), incomingOrder.customer_phone)
      .input("subtotal", sql.Decimal(12, 2), fromPaise(subtotalPaise))
      .input("discount", sql.Decimal(12, 2), fromPaise(discountPaise))
      .input("tax", sql.Decimal(12, 2), fromPaise(taxPaise))
      .input("grandTotal", sql.Decimal(12, 2), fromPaise(grandTotalPaise))
      .query(`
        INSERT INTO dbo.orders (
          restaurant_id,
          branch_id,
          table_id,
          created_by_user_id,
          order_number,
          invoice_number,
          order_type,
          order_status,
          payment_status,
          customer_name,
          customer_phone,
          delivery_address,
          subtotal,
          discount,
          tax,
          rounding,
          grand_total,
          amount_paid,
          balance_due,
          notes,
          placed_at,
          order_source,
          created_at,
          updated_at
        )
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId,
          @branchId,
          NULL,
          @userId,
          @orderNumber,
          @invoiceNumber,
          'DELIVERY',
          'PLACED',
          'UNPAID',
          @customerName,
          @customerPhone,
          NULL,
          @subtotal,
          @discount,
          @tax,
          0,
          @grandTotal,
          0,
          @grandTotal,
          NULL,
          GETDATE(),
          @platform,
          GETDATE(),
          GETDATE()
        )
      `);

    const internalOrderId = orderResult.recordset[0].id;

    // 7. Deduct recipe inventory in the same transaction.

    await deductRecipeStock(transaction, {
      restaurantId,
      branchId,
      orderId: internalOrderId,
      userId,
      items: calculatedItems,
    });

    // 8. Insert order items.

    for (const item of calculatedItems) {
      await transaction.request()
        .input("orderId", sql.BigInt, internalOrderId)
        .input("menuItemId", sql.BigInt, item.menuItem.id)
        .input("itemName", sql.NVarChar(255), item.menuItem.item_name)
        .input("foodType", sql.NVarChar(50), item.menuItem.food_type)
        .input("quantity", sql.Decimal(12, 3), item.quantity)
        .input("unitPrice", sql.Decimal(12, 2), item.unitPrice)
        .input("gstRate", sql.Decimal(6, 2), item.gstRate)
        .input("discountAmount", sql.Decimal(12, 2), 0)
        .input("taxableAmount", sql.Decimal(12, 2), fromPaise(item.taxablePaise))
        .input("taxAmount", sql.Decimal(12, 2), fromPaise(item.taxPaise))
        .input("lineTotal", sql.Decimal(12, 2), fromPaise(item.lineTotalPaise))
        .query(`
          INSERT INTO dbo.order_items (
            order_id,
            menu_item_id,
            item_name,
            food_type,
            quantity,
            unit_price,
            gst_rate,
            discount_amount,
            taxable_amount,
            tax_amount,
            line_total
          )
          VALUES (
            @orderId,
            @menuItemId,
            @itemName,
            @foodType,
            @quantity,
            @unitPrice,
            @gstRate,
            @discountAmount,
            @taxableAmount,
            @taxAmount,
            @lineTotal
          )
        `);
    }

    // 9. Mark incoming order as ACCEPTED.

    await transaction.request()
      .input("id", sql.BigInt, incomingOrderId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .input("internalOrderId", sql.BigInt, internalOrderId)
      .query(`
        UPDATE dbo.platform_incoming_orders
        SET
          acceptance_status = 'ACCEPTED',
          internal_order_id = @internalOrderId,
          accepted_at = GETDATE(),
          updated_at = GETDATE()
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND acceptance_status = 'PENDING'
      `);

    await transaction.commit();
    transactionStarted = false;

    return res.json({
      success: true,
      message: "Platform order accepted and sent to Kitchen Display.",
      data: {
        incomingOrderId,
        internalOrderId,
        orderNumber,
        orderStatus: "PLACED",
        orderSource: incomingOrder.platform,
        grandTotal: fromPaise(grandTotalPaise),
      },
    });
  } catch (error) {
    if (transactionStarted && transaction) {
      await transaction.rollback();
    }

    console.error("Accept incoming platform order error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to accept incoming platform order.",
      inventoryDetails: error.inventoryDetails || undefined,
    });
  }
};

// ------------------------------------------------------
// REJECT INCOMING PLATFORM ORDER
// ------------------------------------------------------

const rejectIncomingPlatformOrder = async (req, res) => {
  try {
    const pool = await getPool();
    const access = await getAuthorizedBranch(req, pool);

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error,
      });
    }

    const { restaurantId, branchId } = access;
    const incomingOrderId = req.params.id;
    const reason = String(req.body?.reason || "").trim();

    if (!isValidId(incomingOrderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid incoming order ID.",
      });
    }

    if (!reason || reason.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Please provide a rejection reason (maximum 1000 characters).",
      });
    }

    const result = await pool.request()
      .input("id", sql.BigInt, incomingOrderId)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .input("reason", sql.NVarChar(1000), reason)
      .query(`
        UPDATE dbo.platform_incoming_orders
        SET
          acceptance_status = 'REJECTED',
          rejection_reason = @reason,
          rejected_at = GETDATE(),
          updated_at = GETDATE()
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND acceptance_status = 'PENDING';

        SELECT @@ROWCOUNT AS affectedRows;
      `);

    if (!result.recordset[0]?.affectedRows) {
      return res.status(409).json({
        success: false,
        message: "Order not found or it is no longer pending.",
      });
    }

    return res.json({
      success: true,
      message: "Incoming platform order rejected successfully.",
    });
  } catch (error) {
    console.error("Reject incoming platform order error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject incoming platform order.",
    });
  }
};

// ------------------------------------------------------
// EXPORT CONTROLLERS
// ------------------------------------------------------

module.exports = {
  simulateIncomingPlatformOrder,
  getIncomingPlatformOrders,
  getIncomingPlatformOrderById,
  acceptIncomingPlatformOrder,
  rejectIncomingPlatformOrder,
};
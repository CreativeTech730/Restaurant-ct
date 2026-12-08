const { sql, getPool } = require("../config/sqlServer");
const crypto = require("crypto");

// ==========================================
// RECIPE INVENTORY HELPERS
// ==========================================

const UNIT_CONVERSIONS = {
  g: { group: "weight", factor: 1 },
  gram: { group: "weight", factor: 1 },
  grams: { group: "weight", factor: 1 },
  kg: { group: "weight", factor: 1000 },

  ml: { group: "volume", factor: 1 },
  millilitre: { group: "volume", factor: 1 },
  milliliter: { group: "volume", factor: 1 },
  litre: { group: "volume", factor: 1000 },
  liter: { group: "volume", factor: 1000 },

  piece: { group: "count", factor: 1 },
  pieces: { group: "count", factor: 1 },
  pc: { group: "count", factor: 1 },
  pcs: { group: "count", factor: 1 },
};

function convertStockQuantity(quantity, fromUnit, toUnit) {
  const from = UNIT_CONVERSIONS[String(fromUnit).trim().toLowerCase()];
  const to = UNIT_CONVERSIONS[String(toUnit).trim().toLowerCase()];

  if (!from || !to || from.group !== to.group) {
    throw new Error(
      `Cannot convert recipe unit ${fromUnit} to inventory unit ${toUnit}.`,
    );
  }

  return (Number(quantity) * from.factor) / to.factor;
}

async function deductRecipeStock(
  transaction,
  { restaurantId, branchId, orderId, userId, items },
) {
  const menuItemIds = items.map((item) => Number(item.menuItem.id));

  if (menuItemIds.length === 0) {
    return [];
  }

  const recipeRequest = new sql.Request(transaction);

  recipeRequest.input("restaurantId", sql.BigInt, restaurantId);

  const menuParameters = menuItemIds.map((id, index) => {
    const name = `menuItem${index}`;
    recipeRequest.input(name, sql.BigInt, id);
    return `@${name}`;
  });

  const recipeResult = await recipeRequest.query(`
    SELECT
      ri.menu_item_id,
      ri.inventory_item_id,
      ri.quantity_required,
      ri.unit AS recipe_unit,
      ii.item_name,
      ii.unit AS inventory_unit
    FROM recipe_items ri
    INNER JOIN inventory_items ii
      ON ii.id = ri.inventory_item_id
      AND ii.restaurant_id = ri.restaurant_id
      AND ii.is_active = 1
    WHERE ri.restaurant_id = @restaurantId
      AND ri.menu_item_id IN (${menuParameters.join(", ")})
    ORDER BY ri.inventory_item_id
  `);

  const recipes = recipeResult.recordset;

  // Menu items without configured recipes are not stock-tracked.
  if (recipes.length === 0) {
    return [];
  }

  const orderQuantities = new Map();

  for (const item of items) {
    const id = Number(item.menuItem.id);

    orderQuantities.set(
      id,
      (orderQuantities.get(id) || 0) + Number(item.quantity),
    );
  }

  // Combine ingredient requirements across all ordered dishes.
  const requirements = new Map();

  for (const recipe of recipes) {
    const menuQuantity = orderQuantities.get(Number(recipe.menu_item_id)) || 0;

    const requiredQuantity = convertStockQuantity(
      Number(recipe.quantity_required) * menuQuantity,
      recipe.recipe_unit,
      recipe.inventory_unit,
    );

    const inventoryId = Number(recipe.inventory_item_id);

    const existing = requirements.get(inventoryId) || {
      inventory_item_id: inventoryId,
      item_name: recipe.item_name,
      unit: recipe.inventory_unit,
      required_quantity: 0,
    };

    existing.required_quantity += requiredQuantity;
    requirements.set(inventoryId, existing);
  }

  const ingredientIds = [...requirements.keys()].sort((a, b) => a - b);

  // Lock branch stock rows to prevent simultaneous overselling.
  const stockRequest = new sql.Request(transaction);

  stockRequest.input("restaurantId", sql.BigInt, restaurantId);
  stockRequest.input("branchId", sql.BigInt, branchId);

  const ingredientParameters = ingredientIds.map((id, index) => {
    const name = `ingredient${index}`;
    stockRequest.input(name, sql.BigInt, id);
    return `@${name}`;
  });

  const stockResult = await stockRequest.query(`
    SELECT
      bi.id,
      bi.inventory_item_id,
      bi.current_quantity,
      bi.average_cost,
      ii.item_name,
      ii.unit
    FROM branch_inventory bi WITH (UPDLOCK, ROWLOCK)
    INNER JOIN inventory_items ii
      ON ii.id = bi.inventory_item_id
      AND ii.restaurant_id = bi.restaurant_id
    WHERE bi.restaurant_id = @restaurantId
      AND bi.branch_id = @branchId
      AND bi.inventory_item_id IN (${ingredientParameters.join(", ")})
      AND bi.is_active = 1
    ORDER BY bi.inventory_item_id
  `);

  const stockMap = new Map(
    stockResult.recordset.map((row) => [Number(row.inventory_item_id), row]),
  );

  // Validate every ingredient before deducting anything.
  const insufficient = [];

  for (const requirement of requirements.values()) {
    const stock = stockMap.get(requirement.inventory_item_id);

    if (!stock) {
      insufficient.push({
        ingredient: requirement.item_name,
        required: requirement.required_quantity,
        available: 0,
        unit: requirement.unit,
      });

      continue;
    }

    const available = Number(stock.current_quantity);

    if (available + 0.000001 < requirement.required_quantity) {
      insufficient.push({
        ingredient: requirement.item_name,
        required: Number(requirement.required_quantity.toFixed(3)),
        available,
        unit: requirement.unit,
      });
    }
  }

  if (insufficient.length > 0) {
    const error = new Error(
      "Insufficient inventory: " +
        insufficient
          .map(
            (item) =>
              `${item.ingredient} (Required: ${item.required} ${item.unit}, Available: ${item.available} ${item.unit})`,
          )
          .join("; "),
    );

    error.statusCode = 409;
    error.inventoryDetails = insufficient;

    throw error;
  }

  // Deduct all ingredients and record their movements.
  const deductions = [];

  for (const requirement of requirements.values()) {
    const stock = stockMap.get(requirement.inventory_item_id);

    const before = Number(stock.current_quantity);
    const quantity = Number(requirement.required_quantity.toFixed(3));
    const after = Number((before - quantity).toFixed(3));

    await new sql.Request(transaction)
      .input("afterQuantity", sql.Decimal(18, 3), after)
      .input("stockId", sql.BigInt, stock.id)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId).query(`
        UPDATE branch_inventory
        SET current_quantity = @afterQuantity
        WHERE id = @stockId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
      `);

    await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, restaurantId)
      .input("branchId", sql.BigInt, branchId)
      .input("inventoryItemId", sql.BigInt, requirement.inventory_item_id)
      .input("quantity", sql.Decimal(18, 3), quantity)
      .input("beforeQuantity", sql.Decimal(18, 3), before)
      .input("afterQuantity", sql.Decimal(18, 3), after)
      .input("unitCost", sql.Decimal(18, 2), Number(stock.average_cost || 0))
      .input("orderId", sql.BigInt, orderId)
      .input(
        "notes",
        sql.NVarChar(500),
        `Recipe consumption for order #${orderId}`,
      )
      .input("userId", sql.BigInt, userId).query(`
        INSERT INTO stock_transactions (
          restaurant_id,
          branch_id,
          inventory_item_id,
          transaction_type,
          quantity,
          quantity_before,
          quantity_after,
          unit_cost,
          reference_type,
          reference_id,
          notes,
          created_by_user_id
        )
        VALUES (
          @restaurantId,
          @branchId,
          @inventoryItemId,
          'USAGE',
          @quantity,
          @beforeQuantity,
          @afterQuantity,
          @unitCost,
          'ORDER',
          @orderId,
          @notes,
          @userId
        )
      `);

    deductions.push({
      ingredient: requirement.item_name,
      quantity,
      unit: requirement.unit,
      remaining: after,
    });
  }

  return deductions;
}

// ==========================================
// COMMON HELPERS
// ==========================================

function toPaise(amount) {
  return Math.round(Number(amount) * 100);
}

function fromPaise(amount) {
  return (amount / 100).toFixed(2);
}

async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool.request().input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1)
        restaurant_id,
        branch_id,
        role
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY id ASC
    `);

  return result.recordset[0] || null;
}

// ==========================================
// GET POS MENU
// GET /api/pos/menu?branchId=1
// ==========================================

exports.getPosMenu = async (req, res) => {
  try {
    const userId = req.user.userId;
    const branchId = Number(req.query.branchId);

    if (!Number.isSafeInteger(branchId) || branchId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid branch.",
      });
    }

    const membership = await getMembership(userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const allowedRoles = ["owner", "admin", "manager", "cashier"];

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access POS.",
      });
    }

    if (
      membership.branch_id !== null &&
      Number(membership.branch_id) !== branchId
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this branch.",
      });
    }

    const pool = await getPool();

    const branchResult = await pool
      .request()
      .input("branchId", sql.BigInt, branchId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id).query(`
        SELECT TOP (1)
          id,
          branch_code,
          branch_name,
          city
        FROM branches
        WHERE id = @branchId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (branchResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Active branch not found in your restaurant.",
      });
    }

    const itemsResult = await pool
      .request()
      .input("branchId", sql.BigInt, branchId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id).query(`
        SELECT
          mi.id,
          mi.category_id,
          mc.category_name,
          mi.item_name,
          mi.item_code,
          mi.description,
          mi.image_path,
          mi.food_type,
          COALESCE(bmi.custom_price, mi.price) AS price,
          mi.gst_rate,
          mi.preparation_time_minutes,
          COALESCE(bmi.is_available, mi.is_available) AS is_available
        FROM menu_items mi
        LEFT JOIN menu_categories mc
          ON mc.id = mi.category_id
          AND mc.restaurant_id = mi.restaurant_id
        LEFT JOIN branch_menu_items bmi
          ON bmi.menu_item_id = mi.id
          AND bmi.branch_id = @branchId
          AND bmi.restaurant_id = mi.restaurant_id
        WHERE mi.restaurant_id = @restaurantId
          AND mi.is_active = 1
          AND COALESCE(bmi.is_available, mi.is_available) = 1
          AND (mc.id IS NULL OR mc.is_active = 1)
        ORDER BY
          mc.display_order ASC,
          mi.display_order ASC,
          mi.item_name ASC
      `);

    const categoriesResult = await pool
      .request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id).query(`
        SELECT
          id,
          category_name,
          description,
          display_order
        FROM menu_categories
        WHERE restaurant_id = @restaurantId
          AND is_active = 1
        ORDER BY display_order ASC, category_name ASC
      `);

    const upiResult = await pool
      .request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id).query(`
        SELECT TOP (1)
          upi_id,
          upi_payee_name,
          upi_enabled
        FROM restaurants
        WHERE id = @restaurantId
      `);

    return res.json({
      success: true,
      message: "POS menu loaded successfully.",
      branch: branchResult.recordset[0],
      categories: categoriesResult.recordset,
      items: itemsResult.recordset,
      upiSettings: upiResult.recordset[0] || null,
    });
  } catch (error) {
    console.error("POS menu error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load POS menu.",
    });
  }
};

// ==========================================
// CREATE POS ORDER
// POST /api/pos/orders
// ==========================================

exports.createOrder = async (req, res) => {
  let transaction;
  let transactionStarted = false;

  try {
    const userId = req.user.userId;

    const {
      branch_id,
      table_id,
      order_type = "TAKEAWAY",
      items,
      discount_amount = 0,
      customer_name,
      customer_phone,
      delivery_address,
      notes,
      payments = [],
    } = req.body;

    // --------------------------------------
    // 1. VALIDATE INPUT
    // --------------------------------------

    const branchId = Number(branch_id);

    if (!Number.isSafeInteger(branchId) || branchId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid branch.",
      });
    }

    const validOrderTypes = ["DINE_IN", "TAKEAWAY", "DELIVERY"];

    if (!validOrderTypes.includes(order_type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order type.",
      });
    }

    const tableId =
      table_id === undefined || table_id === null || table_id === ""
        ? null
        : Number(table_id);

    if (
      order_type === "DINE_IN" &&
      (!Number.isSafeInteger(tableId) || tableId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please select a dining table.",
      });
    }

    if (order_type !== "DINE_IN" && tableId !== null) {
      return res.status(400).json({
        success: false,
        message: "A table can only be selected for dine-in orders.",
      });
    }

    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Add between 1 and 100 order items.",
      });
    }

    const menuItemIds = [];

    for (const item of items) {
      const itemId = Number(item.menu_item_id);
      const quantity = Number(item.quantity);

      if (
        !Number.isSafeInteger(itemId) ||
        itemId <= 0 ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > 9999 ||
        !/^\d+(\.\d{1,3})?$/.test(String(item.quantity))
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid menu item or quantity.",
        });
      }

      menuItemIds.push(itemId);
    }

    if (new Set(menuItemIds).size !== menuItemIds.length) {
      return res.status(400).json({
        success: false,
        message: "Each menu item should appear only once in the cart.",
      });
    }

    const discount = Number(discount_amount);

    if (
      !Number.isFinite(discount) ||
      discount < 0 ||
      !/^\d+(\.\d{1,2})?$/.test(String(discount_amount))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid discount amount.",
      });
    }

    // Validate payment attempts.
    if (!Array.isArray(payments) || payments.length > 10) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment details.",
      });
    }

    const validPaymentMethods = ["CASH", "UPI", "BANK_TRANSFER", "OTHER"];

    for (const payment of payments) {
      if (
        !validPaymentMethods.includes(payment.payment_method) ||
        !Number.isFinite(Number(payment.amount)) ||
        Number(payment.amount) <= 0 ||
        !/^\d+(\.\d{1,2})?$/.test(String(payment.amount))
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment method or amount.",
        });
      }
    }

    // --------------------------------------
    // 2. CHECK RESTAURANT MEMBERSHIP
    // --------------------------------------

    const membership = await getMembership(userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const allowedRoles = ["owner", "admin", "manager", "cashier"];

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create orders.",
      });
    }

    if (
      membership.branch_id !== null &&
      Number(membership.branch_id) !== branchId
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this branch.",
      });
    }

    const pool = await getPool();

    const branchResult = await pool
      .request()
      .input("branchId", sql.BigInt, branchId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id).query(`
        SELECT TOP (1) id
        FROM branches
        WHERE id = @branchId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (branchResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Active branch not found.",
      });
    }

    // --------------------------------------
    // 3. FETCH MENU ITEMS FROM DATABASE
    // --------------------------------------

    const menuRequest = pool.request();

    menuRequest.input("branchId", sql.BigInt, branchId);
    menuRequest.input("restaurantId", sql.BigInt, membership.restaurant_id);

    const menuParameters = menuItemIds.map((id, index) => {
      const name = `menuItem${index}`;
      menuRequest.input(name, sql.BigInt, id);
      return `@${name}`;
    });

    const menuResult = await menuRequest.query(`
      SELECT
        mi.id,
        mi.item_name,
        mi.food_type,
        mi.price,
        mi.gst_rate,
        COALESCE(bmi.custom_price, mi.price) AS branch_price
      FROM menu_items mi
      LEFT JOIN menu_categories mc
        ON mc.id = mi.category_id
        AND mc.restaurant_id = mi.restaurant_id
      LEFT JOIN branch_menu_items bmi
        ON bmi.menu_item_id = mi.id
        AND bmi.branch_id = @branchId
        AND bmi.restaurant_id = mi.restaurant_id
      WHERE mi.restaurant_id = @restaurantId
        AND mi.id IN (${menuParameters.join(", ")})
        AND mi.is_active = 1
        AND mi.is_available = 1
        AND COALESCE(bmi.is_available, 1) = 1
        AND (mi.category_id IS NULL OR mc.is_active = 1)
    `);

    const menuItems = menuResult.recordset;

    if (menuItems.length !== menuItemIds.length) {
      return res.status(400).json({
        success: false,
        message: "One or more menu items are unavailable or invalid.",
      });
    }

    const menuMap = new Map(menuItems.map((item) => [String(item.id), item]));

    // --------------------------------------
    // 4. CALCULATE BILL AMOUNTS
    // --------------------------------------

    const calculatedItems = items.map((item) => {
      const menuItem = menuMap.get(String(item.menu_item_id));

      const quantity = Number(item.quantity);
      const unitPrice = Number(menuItem.branch_price);
      const gstRate = Number(menuItem.gst_rate);

      const basePaise = toPaise(unitPrice * quantity);

      return {
        menuItem,
        quantity,
        unitPrice,
        gstRate,
        basePaise,
        discountPaise: 0,
        taxablePaise: 0,
        taxPaise: 0,
        lineTotalPaise: 0,
        itemNotes: item.item_notes
          ? String(item.item_notes).slice(0, 500)
          : null,
      };
    });

    const subtotalPaise = calculatedItems.reduce(
      (sum, item) => sum + item.basePaise,
      0,
    );

    const discountPaise = toPaise(discount);

    if (discountPaise > subtotalPaise) {
      return res.status(400).json({
        success: false,
        message: "Discount cannot exceed the subtotal.",
      });
    }

    // Allocate discount proportionally to each item.
    let remainingDiscount = discountPaise;

    calculatedItems.forEach((item, index) => {
      const allocatedDiscount =
        index === calculatedItems.length - 1
          ? remainingDiscount
          : subtotalPaise === 0
            ? 0
            : Math.min(
                remainingDiscount,
                Math.round((discountPaise * item.basePaise) / subtotalPaise),
              );

      item.discountPaise = allocatedDiscount;
      remainingDiscount -= allocatedDiscount;

      item.taxablePaise = item.basePaise - allocatedDiscount;

      // GST is calculated after discount.
      item.taxPaise = Math.round((item.taxablePaise * item.gstRate) / 100);

      item.lineTotalPaise = item.taxablePaise + item.taxPaise;
    });

    const taxPaise = calculatedItems.reduce(
      (sum, item) => sum + item.taxPaise,
      0,
    );

    const grandTotalPaise = calculatedItems.reduce(
      (sum, item) => sum + item.lineTotalPaise,
      0,
    );

    // Combined payment attempts cannot exceed bill total.
    const totalAttemptedPaymentPaise = payments.reduce(
      (sum, payment) => sum + toPaise(payment.amount),
      0,
    );

    if (totalAttemptedPaymentPaise > grandTotalPaise) {
      return res.status(400).json({
        success: false,
        message: "Combined payments cannot exceed the bill total.",
      });
    }

    // Only CASH is treated as received during order creation.
    // UPI, bank transfer and other methods remain pending.
    const totalPaymentPaise = payments.reduce((sum, payment) => {
      return payment.payment_method === "CASH"
        ? sum + toPaise(payment.amount)
        : sum;
    }, 0);

    const paymentStatus =
      totalPaymentPaise === 0
        ? "UNPAID"
        : totalPaymentPaise === grandTotalPaise
          ? "PAID"
          : "PARTIAL";

    const balanceDuePaise = grandTotalPaise - totalPaymentPaise;

    // --------------------------------------
    // 5. CREATE ORDER TRANSACTION
    // --------------------------------------

    transaction = new sql.Transaction(pool);

    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
    transactionStarted = true;

    // Lock the selected table so two cashiers cannot book it at once.
    if (order_type === "DINE_IN") {
      const tableResult = await new sql.Request(transaction)
        .input("tableId", sql.BigInt, tableId)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("branchId", sql.BigInt, branchId).query(`
          SELECT
            id,
            status
          FROM dining_tables WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
          WHERE id = @tableId
            AND restaurant_id = @restaurantId
            AND branch_id = @branchId
            AND is_active = 1
        `);

      if (tableResult.recordset.length === 0) {
        const tableError = new Error("Selected dining table was not found.");
        tableError.statusCode = 404;
        throw tableError;
      }

      if (tableResult.recordset[0].status !== "AVAILABLE") {
        const tableError = new Error("Selected table is not available.");
        tableError.statusCode = 409;
        throw tableError;
      }
    }

    const orderNumber =
      `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-` +
      crypto.randomUUID().slice(0, 8).toUpperCase();

    const orderResult = await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branchId)
      .input("tableId", sql.BigInt, tableId)
      .input("userId", sql.BigInt, userId)
      .input("orderNumber", sql.NVarChar(100), orderNumber)
      .input("orderType", sql.NVarChar(30), order_type)
      .input("paymentStatus", sql.NVarChar(30), paymentStatus)
      .input("customerName", sql.NVarChar(150), customer_name || null)
      .input("customerPhone", sql.NVarChar(30), customer_phone || null)
      .input(
        "deliveryAddress",
        sql.NVarChar(sql.MAX),
        order_type === "DELIVERY" ? delivery_address || null : null,
      )
      .input("subtotal", sql.Decimal(18, 2), Number(fromPaise(subtotalPaise)))
      .input("discount", sql.Decimal(18, 2), Number(fromPaise(discountPaise)))
      .input("tax", sql.Decimal(18, 2), Number(fromPaise(taxPaise)))
      .input(
        "grandTotal",
        sql.Decimal(18, 2),
        Number(fromPaise(grandTotalPaise)),
      )
      .input(
        "amountPaid",
        sql.Decimal(18, 2),
        Number(fromPaise(totalPaymentPaise)),
      )
      .input(
        "balanceDue",
        sql.Decimal(18, 2),
        Number(fromPaise(balanceDuePaise)),
      )
      .input("notes", sql.NVarChar(sql.MAX), notes || null).query(`
        INSERT INTO orders (
          restaurant_id,
          branch_id,
          table_id,
          created_by_user_id,
          order_number,
          order_type,
          order_status,
          payment_status,
          customer_name,
          customer_phone,
          delivery_address,
          subtotal,
          discount_amount,
          tax_amount,
          rounding_adjustment,
          grand_total,
          amount_paid,
          balance_due,
          notes,
          placed_at
        )
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId,
          @branchId,
          @tableId,
          @userId,
          @orderNumber,
          @orderType,
          'PLACED',
          @paymentStatus,
          @customerName,
          @customerPhone,
          @deliveryAddress,
          @subtotal,
          @discount,
          @tax,
          0.00,
          @grandTotal,
          @amountPaid,
          @balanceDue,
          @notes,
          GETDATE()
        )
      `);

    const orderId = orderResult.recordset[0].id;

    // --------------------------------------
    // DEDUCT RECIPE INVENTORY
    // --------------------------------------

    const stockDeductions = await deductRecipeStock(transaction, {
      restaurantId: membership.restaurant_id,
      branchId,
      orderId,
      userId,
      items: calculatedItems,
    });

    // Mark the selected table occupied within the same transaction.
    if (order_type === "DINE_IN") {
      const tableUpdate = await new sql.Request(transaction)
        .input("tableId", sql.BigInt, tableId)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("branchId", sql.BigInt, branchId).query(`
          UPDATE dining_tables
          SET status = 'OCCUPIED'
          WHERE id = @tableId
            AND restaurant_id = @restaurantId
            AND branch_id = @branchId
            AND status = 'AVAILABLE'
            AND is_active = 1
        `);

      if (tableUpdate.rowsAffected[0] !== 1) {
        const tableError = new Error("Unable to reserve the selected table.");
        tableError.statusCode = 409;
        throw tableError;
      }
    }

    // --------------------------------------
    // 6. SAVE ORDER ITEMS
    // --------------------------------------

    for (const item of calculatedItems) {
      await new sql.Request(transaction)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("branchId", sql.BigInt, branchId)
        .input("orderId", sql.BigInt, orderId)
        .input("menuItemId", sql.BigInt, item.menuItem.id)
        .input("itemName", sql.NVarChar(150), item.menuItem.item_name)
        .input("foodType", sql.NVarChar(20), item.menuItem.food_type)
        .input("quantity", sql.Decimal(18, 3), item.quantity)
        .input(
          "unitPrice",
          sql.Decimal(18, 2),
          Number(fromPaise(toPaise(item.unitPrice))),
        )
        .input("gstRate", sql.Decimal(5, 2), item.gstRate)
        .input(
          "discount",
          sql.Decimal(18, 2),
          Number(fromPaise(item.discountPaise)),
        )
        .input(
          "taxable",
          sql.Decimal(18, 2),
          Number(fromPaise(item.taxablePaise)),
        )
        .input("tax", sql.Decimal(18, 2), Number(fromPaise(item.taxPaise)))
        .input(
          "lineTotal",
          sql.Decimal(18, 2),
          Number(fromPaise(item.lineTotalPaise)),
        )
        .input("itemNotes", sql.NVarChar(500), item.itemNotes).query(`
          INSERT INTO order_items (
            restaurant_id,
            branch_id,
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
            line_total,
            item_notes
          )
          VALUES (
            @restaurantId,
            @branchId,
            @orderId,
            @menuItemId,
            @itemName,
            @foodType,
            @quantity,
            @unitPrice,
            @gstRate,
            @discount,
            @taxable,
            @tax,
            @lineTotal,
            @itemNotes
          )
        `);
    }

    // --------------------------------------
    // 7. SAVE PAYMENT RECORDS
    // --------------------------------------

    const createdPayments = [];

    for (const payment of payments) {
      const method = payment.payment_method;

      // Cash is received at the counter.
      // Other payment methods remain pending until confirmed.
      const individualPaymentStatus = method === "CASH" ? "SUCCESS" : "PENDING";

      const paymentProvider =
        method === "UPI"
          ? "MANUAL_UPI"
          : method === "CASH"
            ? "CASH_COUNTER"
            : "MANUAL";

      const paymentResult = await new sql.Request(transaction)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("branchId", sql.BigInt, branchId)
        .input("orderId", sql.BigInt, orderId)
        .input("method", sql.NVarChar(30), method)
        .input("paymentStatus", sql.NVarChar(30), individualPaymentStatus)
        .input(
          "amount",
          sql.Decimal(18, 2),
          Number(Number(payment.amount).toFixed(2)),
        )
        .input(
          "reference",
          sql.NVarChar(255),
          individualPaymentStatus === "SUCCESS"
            ? payment.transaction_reference || null
            : null,
        )
        .input("paymentNotes", sql.NVarChar(500), payment.payment_notes || null)
        .input("userId", sql.BigInt, userId)
        .input("paymentProvider", sql.NVarChar(50), paymentProvider).query(`
          INSERT INTO order_payments (
            restaurant_id,
            branch_id,
            order_id,
            payment_method,
            payment_status,
            amount,
            transaction_reference,
            payment_notes,
            received_by_user_id,
            paid_at,
            payment_provider
          )
          OUTPUT INSERTED.id
          VALUES (
            @restaurantId,
            @branchId,
            @orderId,
            @method,
            @paymentStatus,
            @amount,
            @reference,
            @paymentNotes,
            @userId,
            CASE
              WHEN @paymentStatus = 'SUCCESS' THEN GETDATE()
              ELSE NULL
            END,
            @paymentProvider
          )
        `);

      createdPayments.push({
        id: paymentResult.recordset[0].id,
        payment_method: method,
        payment_status: individualPaymentStatus,
        amount: Number(payment.amount).toFixed(2),
      });
    }

    // All database operations succeeded.
    await transaction.commit();
    transactionStarted = false;

    // --------------------------------------
    // 8. SEND SUCCESS RESPONSE
    // --------------------------------------

    return res.status(201).json({
      success: true,
      message: "Order created successfully.",
      order: {
        id: orderId,
        order_number: orderNumber,
        branch_id: branchId,
        table_id: tableId,
        order_type,
        order_status: "PLACED",
        payment_status: paymentStatus,
        subtotal: fromPaise(subtotalPaise),
        discount_amount: fromPaise(discountPaise),
        tax_amount: fromPaise(taxPaise),
        grand_total: fromPaise(grandTotalPaise),
        amount_paid: fromPaise(totalPaymentPaise),
        balance_due: fromPaise(balanceDuePaise),
        payments: createdPayments,
        stock_deductions: stockDeductions,
      },
    });
  } catch (error) {
    if (transaction && transactionStarted) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error("POS rollback error:", rollbackError);
      }
    }

    console.error("Create POS order error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Unable to create order.",
      ...(error.inventoryDetails
        ? { inventoryDetails: error.inventoryDetails }
        : {}),
    });
  }
};

// ==========================================
// GET ORDER INVOICE DETAILS
// GET /api/pos/orders/:orderId/invoice
// Read-only: does not create or update transactions.
// ==========================================

exports.getOrderInvoice = async (req, res) => {
  try {
    const userId = req.user.userId;
    const orderId = Number(req.params.orderId);

    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid order ID.",
      });
    }

    const membership = await getMembership(userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const allowedRoles = ["owner", "admin", "manager", "cashier"];

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view invoices.",
      });
    }

    const pool = await getPool();

    // Load the original order and restaurant/branch details.
    const orderRequest = pool.request();

    orderRequest.input("orderId", sql.BigInt, orderId);
    orderRequest.input("restaurantId", sql.BigInt, membership.restaurant_id);

    let branchCondition = "";

    if (membership.branch_id !== null) {
      branchCondition = "AND o.branch_id = @branchId";

      orderRequest.input("branchId", sql.BigInt, membership.branch_id);
    }

    const orderResult = await orderRequest.query(`
  SELECT TOP (1)
    o.*,

    -- Preserve SQL Server local date/time as text (no timezone conversion)
    CONVERT(varchar(19), o.created_at, 120) AS created_at_local,
    CONVERT(varchar(19), o.placed_at, 120) AS placed_at_local,

    dt.table_number,

        r.legal_name,
        r.display_name,
        r.email AS restaurant_email,
        r.phone AS restaurant_phone,
        r.address_line1,
        r.address_line2,
        r.city AS restaurant_city,
        r.state AS restaurant_state,
        r.postal_code AS restaurant_postal_code,
        r.gstin,
        r.logo_path,
        r.website,
        r.currency_code,
        r.bank_account_holder,
        r.bank_name,
        r.bank_account_number,
        r.bank_ifsc_code,
        r.bank_branch_name,
        r.upi_id,
        r.upi_payee_name,
        r.upi_enabled,
        r.show_bank_details_on_invoice,
        r.show_upi_qr_on_invoice,

        b.branch_code,
        b.branch_name,
        b.address AS branch_address,
        b.city AS branch_city,
        b.state AS branch_state,
        b.postal_code AS branch_postal_code,
        b.phone AS branch_phone

      FROM orders o

      INNER JOIN restaurants r
        ON r.id = o.restaurant_id

      INNER JOIN branches b
        ON b.id = o.branch_id
        AND b.restaurant_id = o.restaurant_id

      LEFT JOIN dining_tables dt
        ON dt.id = o.table_id
        AND dt.restaurant_id = o.restaurant_id
        AND dt.branch_id = o.branch_id

      WHERE o.id = @orderId
        AND o.restaurant_id = @restaurantId
        ${branchCondition}
    `);

    if (orderResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Order not found or you do not have access.",
      });
    }

    const order = orderResult.recordset[0];

    // Load saved order items.
    const itemsResult = await pool
      .request()
      .input("orderId", sql.BigInt, orderId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id).query(`
        SELECT
          id,
          item_name,
          food_type,
          quantity,
          unit_price,
          gst_rate,
          discount_amount,
          taxable_amount,
          tax_amount,
          line_total,
          item_notes
        FROM order_items
        WHERE order_id = @orderId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY id ASC
      `);

    // Load saved payment records.
    // Do not expose provider_signature in invoice responses.
    const paymentsResult = await pool
      .request()
      .input("orderId", sql.BigInt, orderId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id).query(`
        SELECT
          id,
          payment_method,
          payment_status,
          amount,
          transaction_reference,
          payment_notes,
          paid_at,
          payment_provider,
          provider_order_id,
          provider_payment_id
        FROM order_payments
        WHERE order_id = @orderId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY id ASC
      `);

    return res.status(200).json({
      success: true,
      invoice: {
        ...order,
        display_number: order.invoice_number || order.order_number,
        items: itemsResult.recordset,
        payments: paymentsResult.recordset,
      },
    });
  } catch (error) {
    console.error("Get order invoice error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load invoice details.",
    });
  }
};

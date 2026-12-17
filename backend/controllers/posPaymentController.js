const crypto = require("crypto");
const Razorpay = require("razorpay");
const { sql, getPool } = require("../config/sqlServer");

const toPaise = (value) => Math.round(Number(value) * 100);
const fromPaise = (value) => (value / 100).toFixed(2);

const allowedRoles = ["owner", "admin", "manager", "cashier"];

function normalizeRazorpayPaymentMethod(providerMethod) {
  const method = String(providerMethod || "").toLowerCase();

  const methodMap = {
    card: "CARD",
    netbanking: "BANK_TRANSFER",
    upi: "UPI",
    wallet: "OTHER",
  };

  return methodMap[method] || null;
}

function getRazorpay() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    const error = new Error(
      "Razorpay payments are not configured. Add Razorpay API keys to backend/.env.",
    );
    error.statusCode = 503;
    throw error;
  }

  return {
    client: new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    }),
    keyId,
    keySecret,
  };
}

function getRequest(connection) {
  return connection instanceof sql.Transaction
    ? new sql.Request(connection)
    : connection.request();
}

async function getAuthorizedOrder(userId, orderId) {
  const pool = await getPool();

  const membershipResult = await pool
    .request()
    .input("userId", sql.BigInt, userId).query(`
      SELECT TOP (1)
        restaurant_id,
        branch_id,
        role
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY id ASC
    `);

  const memberships = membershipResult.recordset;

  if (!memberships.length || !allowedRoles.includes(memberships[0].role)) {
    const error = new Error(
      "You do not have permission to collect this payment.",
    );
    error.statusCode = 403;
    throw error;
  }

  const membership = memberships[0];

  const orderResult = await pool
    .request()
    .input("orderId", sql.BigInt, orderId)
    .input("restaurantId", sql.BigInt, membership.restaurant_id).query(`
      SELECT
        id,
        restaurant_id,
        branch_id,
        order_status,
        grand_total,
        amount_paid,
        balance_due,
        payment_status
      FROM orders
      WHERE id = @orderId
        AND restaurant_id = @restaurantId
    `);

  if (!orderResult.recordset.length) {
    const error = new Error("Order not found.");
    error.statusCode = 404;
    throw error;
  }

  const order = orderResult.recordset[0];

  if (order.order_status === "CANCELLED") {
    const error = new Error("Cancelled orders cannot accept payments.");
    error.statusCode = 409;
    throw error;
  }

  if (
    membership.branch_id !== null &&
    Number(membership.branch_id) !== Number(order.branch_id)
  ) {
    const error = new Error("You do not have access to this order branch.");
    error.statusCode = 403;
    throw error;
  }

  return { membership, order };
}

async function updateOrderPaymentTotals(
  connection,
  restaurantId,
  branchId,
  orderId,
) {
  const orderResult = await getRequest(connection)
    .input("orderId", sql.BigInt, orderId)
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId).query(`
      SELECT grand_total
      FROM orders WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
      WHERE id = @orderId
        AND restaurant_id = @restaurantId
        AND branch_id = @branchId
    `);

  if (!orderResult.recordset.length) {
    throw new Error("Order not found while updating payment totals.");
  }

  const paymentsResult = await getRequest(connection)
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId)
    .input("orderId", sql.BigInt, orderId).query(`
      SELECT COALESCE(SUM(amount), 0) AS paid
      FROM order_payments
      WHERE restaurant_id = @restaurantId
        AND branch_id = @branchId
        AND order_id = @orderId
        AND payment_status = 'SUCCESS'
    `);

  const totalPaise = toPaise(orderResult.recordset[0].grand_total);
  const paidPaise = toPaise(paymentsResult.recordset[0].paid);

  if (paidPaise > totalPaise) {
    throw new Error("Collected payments exceed the order total.");
  }

  const balancePaise = totalPaise - paidPaise;

  const status =
    paidPaise === 0 ? "UNPAID" : balancePaise === 0 ? "PAID" : "PARTIAL";

  await getRequest(connection)
    .input("amountPaid", sql.Decimal(18, 2), fromPaise(paidPaise))
    .input("balanceDue", sql.Decimal(18, 2), fromPaise(balancePaise))
    .input("paymentStatus", sql.NVarChar(20), status)
    .input("orderId", sql.BigInt, orderId)
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("branchId", sql.BigInt, branchId).query(`
      UPDATE orders
      SET amount_paid = @amountPaid,
          balance_due = @balanceDue,
          payment_status = @paymentStatus,
          completed_at =
            CASE
              WHEN @paymentStatus = 'PAID'
              THEN COALESCE(completed_at, SYSDATETIME())
              ELSE completed_at
            END
      WHERE id = @orderId
        AND restaurant_id = @restaurantId
        AND branch_id = @branchId
    `);

  return {
    amount_paid: fromPaise(paidPaise),
    balance_due: fromPaise(balancePaise),
    payment_status: status,
  };
}

// ========================================
// CREATE RAZORPAY ORDER
// POST /api/pos/payments/razorpay/order
// ========================================

exports.createRazorpayOrder = async (req, res) => {
  try {
    const orderId = Number(req.body.order_id);
    const amount = Number(req.body.amount);

    const paymentMethod = String(
      req.body.payment_method || "CARD",
    ).toUpperCase();

    if (!["CARD", "UPI"].includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Unsupported Razorpay payment method.",
      });
    }

    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !/^\d+(\.\d{1,2})?$/.test(String(req.body.amount))
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid order and payment amount.",
      });
    }

    const { membership, order } = await getAuthorizedOrder(
      req.user.userId,
      orderId,
    );

    const amountPaise = toPaise(amount);
    const balancePaise = toPaise(order.balance_due);

    if (amountPaise > balancePaise) {
      return res.status(400).json({
        success: false,
        message: "Payment amount cannot exceed the remaining balance.",
      });
    }

    const { client, keyId } = getRazorpay();

    const gatewayOrder = await client.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `pos_${orderId}_${crypto.randomUUID().slice(0, 8)}`,
      notes: {
        pos_order_id: String(orderId),
        restaurant_id: String(membership.restaurant_id),
      },
    });

    const pool = await getPool();

    await pool
      .request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .input("orderId", sql.BigInt, orderId)
      .input("amount", sql.Decimal(18, 2), fromPaise(amountPaise))
      .input("gatewayOrderId", sql.NVarChar(255), gatewayOrder.id)
      .input("paymentMethod", sql.NVarChar(30), paymentMethod)
      .input("userId", sql.BigInt, req.user.userId).query(`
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
          payment_provider,
          provider_order_id
        )
        VALUES (
          @restaurantId,
          @branchId,
          @orderId,
          @paymentMethod,
          'PENDING',
          @amount,
          @gatewayOrderId,
          CASE
            WHEN @paymentMethod = 'UPI'
            THEN 'Razorpay UPI Checkout initiated'
            ELSE 'Razorpay Checkout initiated'
          END,
          @userId,
          NULL,
          'RAZORPAY',
          @gatewayOrderId
        )
      `);

    return res.status(201).json({
      success: true,
      key_id: keyId,
      amount: gatewayOrder.amount,
      currency: gatewayOrder.currency,
      razorpay_order_id: gatewayOrder.id,
      restaurant_name: process.env.PAYMENT_BRAND_NAME || "Restaurant",
      order_id: orderId,
      payment_method: paymentMethod,
    });
  } catch (error) {
    console.error("Create Razorpay order error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Unable to start online card payment.",
    });
  }
};

// Dedicated UPI order endpoint
exports.createRazorpayUpiOrder = (req, res) => {
  req.body = {
    ...(req.body || {}),
    payment_method: "UPI",
  };

  return exports.createRazorpayOrder(req, res);
};

// ========================================
// VERIFY RAZORPAY PAYMENT
// POST /api/pos/payments/razorpay/verify
// ========================================

exports.verifyRazorpayPayment = async (req, res) => {
  let transaction;

  try {
    const {
      razorpay_order_id: gatewayOrderId,
      razorpay_payment_id: gatewayPaymentId,
      razorpay_signature: signature,
    } = req.body;

    if (!gatewayOrderId || !gatewayPaymentId || !signature) {
      return res.status(400).json({
        success: false,
        message: "Missing Razorpay payment verification details.",
      });
    }

    const { client, keySecret } = getRazorpay();

    const expected = crypto
      .createHmac("sha256", keySecret)
      .update(`${gatewayOrderId}|${gatewayPaymentId}`)
      .digest("hex");

    const expectedBuffer = Buffer.from(expected, "utf8");
    const receivedBuffer = Buffer.from(String(signature), "utf8");

    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment signature verification failed.",
      });
    }

    const pool = await getPool();

    const paymentResult = await pool
      .request()
      .input("gatewayOrderId", sql.NVarChar(255), gatewayOrderId).query(`
        SELECT
          id,
          restaurant_id,
          branch_id,
          order_id,
          payment_status,
          payment_method,
          amount
        FROM order_payments
        WHERE provider_order_id = @gatewayOrderId
          AND payment_provider = 'RAZORPAY'
      `);

    if (!paymentResult.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Payment attempt not found.",
      });
    }

    const payment = paymentResult.recordset[0];

    const { membership } = await getAuthorizedOrder(
      req.user.userId,
      payment.order_id,
    );

    if (Number(membership.restaurant_id) !== Number(payment.restaurant_id)) {
      return res.status(403).json({
        success: false,
        message: "Payment does not belong to your restaurant.",
      });
    }

    const providerPayment = await client.payments.fetch(gatewayPaymentId);

    const actualPaymentMethod = normalizeRazorpayPaymentMethod(
      providerPayment.method,
    );

    if (
      providerPayment.order_id !== gatewayOrderId ||
      providerPayment.status !== "captured" ||
      providerPayment.currency !== "INR" ||
      Number(providerPayment.amount) !== toPaise(payment.amount) ||
      !actualPaymentMethod ||
      (payment.payment_method === "UPI" && actualPaymentMethod !== "UPI")
    ) {
      return res.status(409).json({
        success: false,
        message:
          payment.payment_method === "UPI"
            ? "Captured UPI payment does not match this POS payment attempt."
            : "Captured Razorpay payment does not match this POS payment attempt.",
      });
    }

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    const lockedResult = await new sql.Request(transaction).input(
      "gatewayOrderId",
      sql.NVarChar(255),
      gatewayOrderId,
    ).query(`
        SELECT id, payment_status
        FROM order_payments WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
        WHERE provider_order_id = @gatewayOrderId
          AND payment_provider = 'RAZORPAY'
      `);

    if (!lockedResult.recordset.length) {
      throw new Error("Payment attempt no longer exists.");
    }

    const lockedPayment = lockedResult.recordset[0];

    if (lockedPayment.payment_status !== "SUCCESS") {
      await new sql.Request(transaction)
        .input("gatewayPaymentId", sql.NVarChar(255), gatewayPaymentId)
        .input("signature", sql.NVarChar(500), signature)
        .input("paymentMethod", sql.NVarChar(30), actualPaymentMethod)
        .input("paymentId", sql.BigInt, lockedPayment.id).query(`
      UPDATE order_payments
      SET payment_status = 'SUCCESS',
          payment_method = @paymentMethod,
          transaction_reference = @gatewayPaymentId,
          provider_payment_id = @gatewayPaymentId,
          provider_signature = @signature,
          payment_notes = 'Razorpay payment captured and signature verified',
          paid_at = SYSDATETIME()
      WHERE id = @paymentId
    `);
    }

    const totals = await updateOrderPaymentTotals(
      transaction,
      payment.restaurant_id,
      payment.branch_id,
      payment.order_id,
    );

    await transaction.commit();
    transaction = null;

    return res.json({
      success: true,
      message: `${actualPaymentMethod} payment verified successfully.`,
      order_id: payment.order_id,
      payment_method: actualPaymentMethod,
      ...totals,
    });
  } catch (error) {
    if (transaction) {
      await transaction.rollback().catch(() => {});
    }

    console.error("Verify Razorpay payment error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Unable to verify card payment.",
    });
  }
};

// ========================================
// PHYSICAL CARD TERMINAL CONFIRMATION
// POST /api/pos/payments/terminal/confirm
// ========================================

exports.confirmTerminalPayment = async (req, res) => {
  let transaction;

  try {
    const orderId = Number(req.body.order_id);
    const amount = Number(req.body.amount);

    const reference = String(req.body.terminal_reference || "").trim();

    const terminalName = String(
      req.body.terminal_name || "External card machine",
    )
      .trim()
      .slice(0, 100);

    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !/^\d+(\.\d{1,2})?$/.test(String(req.body.amount)) ||
      reference.length < 3 ||
      reference.length > 150
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Enter a valid amount and the transaction reference shown by the card machine.",
      });
    }

    const { membership, order } = await getAuthorizedOrder(
      req.user.userId,
      orderId,
    );

    const amountPaise = toPaise(amount);

    if (amountPaise > toPaise(order.balance_due)) {
      return res.status(400).json({
        success: false,
        message: "Card amount cannot exceed the remaining balance.",
      });
    }

    const pool = await getPool();

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    const duplicates = await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("reference", sql.NVarChar(150), reference).query(`
        SELECT id
        FROM order_payments WITH (UPDLOCK, HOLDLOCK)
        WHERE restaurant_id = @restaurantId
          AND payment_provider = 'EXTERNAL_TERMINAL'
          AND provider_payment_id = @reference
      `);

    if (duplicates.recordset.length) {
      const error = new Error(
        "This terminal transaction reference has already been used.",
      );
      error.statusCode = 409;
      throw error;
    }

    await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .input("orderId", sql.BigInt, orderId)
      .input("amount", sql.Decimal(18, 2), fromPaise(amountPaise))
      .input("reference", sql.NVarChar(150), reference)
      .input(
        "paymentNotes",
        sql.NVarChar(500),
        `${terminalName}: cashier confirmed approval on physical terminal`,
      )
      .input("userId", sql.BigInt, req.user.userId).query(`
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
          payment_provider,
          provider_payment_id
        )
        VALUES (
          @restaurantId,
          @branchId,
          @orderId,
          'CARD',
          'SUCCESS',
          @amount,
          @reference,
          @paymentNotes,
          @userId,
          SYSDATETIME(),
          'EXTERNAL_TERMINAL',
          @reference
        )
      `);

    const totals = await updateOrderPaymentTotals(
      transaction,
      membership.restaurant_id,
      order.branch_id,
      orderId,
    );

    await transaction.commit();
    transaction = null;

    return res.status(201).json({
      success: true,
      message:
        "Terminal payment recorded. Keep the terminal receipt for reconciliation.",
      order_id: orderId,
      ...totals,
    });
  } catch (error) {
    if (transaction) {
      await transaction.rollback().catch(() => {});
    }

    console.error("Confirm terminal payment error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Unable to record terminal payment.",
    });
  }
};

// ========================================
// MANUAL UPI PAYMENT CONFIRMATION
// POST /api/pos/payments/upi/confirm
// ========================================

// This is a manual cashier confirmation.
// It is NOT automatic bank verification.

exports.confirmUpiPayment = async (req, res) => {
  let transaction;

  try {
    const orderId = Number(req.body.order_id);
    const paymentId = Number(req.body.payment_id);
    const utr = String(req.body.utr || "").trim();

    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      !Number.isSafeInteger(paymentId) ||
      paymentId <= 0 ||
      utr.length < 6 ||
      utr.length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid order, payment and UPI UTR/reference number.",
      });
    }

    const { membership, order } = await getAuthorizedOrder(
      req.user.userId,
      orderId,
    );

    const pool = await getPool();

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    const lockedOrders = await new sql.Request(transaction)
      .input("orderId", sql.BigInt, orderId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id).query(`
        SELECT
          id,
          restaurant_id,
          branch_id,
          order_status,
          grand_total
        FROM orders WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
        WHERE id = @orderId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
      `);

    if (
      !lockedOrders.recordset.length ||
      lockedOrders.recordset[0].order_status === "CANCELLED"
    ) {
      const error = new Error("Order not found or cannot accept payments.");
      error.statusCode = 409;
      throw error;
    }

    const paymentResult = await new sql.Request(transaction)
      .input("paymentId", sql.BigInt, paymentId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .input("orderId", sql.BigInt, orderId).query(`
        SELECT id, amount, payment_method, payment_status
        FROM order_payments WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
        WHERE id = @paymentId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND order_id = @orderId
      `);

    if (!paymentResult.recordset.length) {
      const error = new Error(
        "Pending UPI payment was not found for this order.",
      );
      error.statusCode = 404;
      throw error;
    }

    const payment = paymentResult.recordset[0];

    if (payment.payment_status !== "PENDING") {
      const error = new Error("This UPI payment is no longer pending.");
      error.statusCode = 409;
      throw error;
    }

    const duplicateResult = await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("utr", sql.NVarChar(150), utr).query(`
        SELECT id
        FROM order_payments WITH (UPDLOCK, HOLDLOCK)
        WHERE restaurant_id = @restaurantId
          AND payment_provider = 'MANUAL_UPI'
          AND provider_payment_id = @utr
      `);

    if (duplicateResult.recordset.length) {
      const error = new Error("This UPI UTR/reference has already been used.");
      error.statusCode = 409;
      throw error;
    }

    await new sql.Request(transaction)
      .input("utr", sql.NVarChar(150), utr)
      .input("paymentId", sql.BigInt, paymentId).query(`
        UPDATE order_payments
        SET payment_status = 'SUCCESS',
            transaction_reference = @utr,
            payment_notes = 'Cashier manually confirmed credit in merchant UPI app',
            paid_at = SYSDATETIME(),
            payment_provider = 'MANUAL_UPI',
            provider_payment_id = @utr
        WHERE id = @paymentId
          AND payment_status = 'PENDING'
      `);

    const totals = await updateOrderPaymentTotals(
      transaction,
      membership.restaurant_id,
      order.branch_id,
      orderId,
    );

    await transaction.commit();
    transaction = null;

    return res.json({
      success: true,
      message: "UPI payment recorded after manual cashier confirmation.",
      order_id: orderId,
      payment_id: paymentId,
      ...totals,
    });
  } catch (error) {
    if (transaction) {
      await transaction.rollback().catch(() => {});
    }

    console.error("Confirm UPI payment error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Unable to record the UPI payment confirmation.",
    });
  }
};

// ========================================
// RAZORPAY WEBHOOK
// POST /api/webhooks/razorpay
// ========================================

exports.razorpayWebhook = async (req, res) => {
  let transaction;

  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      return res.status(503).json({
        success: false,
        message: "Razorpay webhook secret is not configured.",
      });
    }

    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Expected raw webhook request body.",
      });
    }

    const signature = req.get("x-razorpay-signature") || "";

    const expected = crypto
      .createHmac("sha256", webhookSecret)
      .update(req.body)
      .digest("hex");

    const expectedBuffer = Buffer.from(expected, "utf8");
    const receivedBuffer = Buffer.from(signature, "utf8");

    if (
      !signature ||
      expectedBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid Razorpay webhook signature.",
      });
    }

    const event = JSON.parse(req.body.toString("utf8"));

    if (event.event !== "payment.captured") {
      return res.status(200).json({
        success: true,
        received: true,
      });
    }

    const providerPayment = event.payload?.payment?.entity;

    if (!providerPayment?.order_id || !providerPayment?.id) {
      return res.status(400).json({
        success: false,
        message: "Captured payment payload is incomplete.",
      });
    }

    const pool = await getPool();

    const paymentResult = await pool
      .request()
      .input("gatewayOrderId", sql.NVarChar(255), providerPayment.order_id)
      .query(`
    SELECT
      id,
      restaurant_id,
      branch_id,
      order_id,
      payment_status,
      payment_method,
      amount
    FROM order_payments
    WHERE provider_order_id = @gatewayOrderId
      AND payment_provider = 'RAZORPAY'
  `);

    if (!paymentResult.recordset.length) {
      return res.status(200).json({
        success: true,
        received: true,
      });
    }

    const payment = paymentResult.recordset[0];

    const actualPaymentMethod = normalizeRazorpayPaymentMethod(
      providerPayment.method,
    );

    if (
      providerPayment.currency !== "INR" ||
      Number(providerPayment.amount) !== toPaise(payment.amount) ||
      !actualPaymentMethod ||
      (payment.payment_method === "UPI" && actualPaymentMethod !== "UPI")
    ) {
      return res.status(400).json({
        success: false,
        message: "Webhook payment does not match the POS payment attempt.",
      });
    }
    

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    const lockedResult = await new sql.Request(transaction).input(
      "paymentId",
      sql.BigInt,
      payment.id,
    ).query(`
        SELECT id, payment_status
        FROM order_payments WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
        WHERE id = @paymentId
      `);

    if (
      lockedResult.recordset.length &&
      lockedResult.recordset[0].payment_status !== "SUCCESS"
    ) {
      await new sql.Request(transaction)
        .input("providerPaymentId", sql.NVarChar(255), providerPayment.id)
        .input("paymentMethod", sql.NVarChar(30), actualPaymentMethod)
        .input("paymentId", sql.BigInt, payment.id).query(`
    UPDATE order_payments
    SET payment_status = 'SUCCESS',
        payment_method = @paymentMethod,
        transaction_reference = @providerPaymentId,
        provider_payment_id = @providerPaymentId,
        payment_notes = 'Captured via Razorpay webhook',
        paid_at = SYSDATETIME()
    WHERE id = @paymentId
  `);
    }

    await updateOrderPaymentTotals(
      transaction,
      payment.restaurant_id,
      payment.branch_id,
      payment.order_id,
    );

    await transaction.commit();
    transaction = null;

    return res.status(200).json({
      success: true,
      received: true,
    });
  } catch (error) {
    if (transaction) {
      await transaction.rollback().catch(() => {});
    }

    console.error("Razorpay webhook error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to process Razorpay webhook.",
    });
  }
};

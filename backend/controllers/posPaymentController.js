const db = require("../config/db");
const crypto = require("crypto");
const Razorpay = require("razorpay");

const toPaise = (value) => Math.round(Number(value) * 100);
const fromPaise = (value) => (value / 100).toFixed(2);

const allowedRoles = ["owner", "admin", "manager", "cashier"];

function getRazorpay() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    const error = new Error(
      "Online card payments are not configured. Add Razorpay API keys to backend/.env.",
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

async function getAuthorizedOrder(userId, orderId) {
  const [memberships] = await db.execute(
    `SELECT restaurant_id, branch_id, role
     FROM restaurant_memberships
     WHERE user_id = ? AND status = 'active'
     ORDER BY id ASC LIMIT 1`,
    [userId],
  );

  if (!memberships.length || !allowedRoles.includes(memberships[0].role)) {
    const error = new Error(
      "You do not have permission to collect this payment.",
    );
    error.statusCode = 403;
    throw error;
  }

  const membership = memberships[0];

  const [orders] = await db.execute(
    `SELECT id, restaurant_id, branch_id, order_status,
            grand_total, amount_paid, balance_due, payment_status
     FROM orders
     WHERE id = ? AND restaurant_id = ?
     LIMIT 1`,
    [orderId, membership.restaurant_id],
  );

  if (!orders.length) {
    const error = new Error("Order not found.");
    error.statusCode = 404;
    throw error;
  }

  const order = orders[0];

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
  const [rows] = await connection.execute(
    `SELECT grand_total
     FROM orders
     WHERE id = ? AND restaurant_id = ? AND branch_id = ?
     FOR UPDATE`,
    [orderId, restaurantId, branchId],
  );

  if (!rows.length) {
    throw new Error("Order not found while updating payment totals.");
  }

  const [payments] = await connection.execute(
    `SELECT COALESCE(SUM(amount), 0) AS paid
     FROM order_payments
     WHERE restaurant_id = ?
       AND branch_id = ?
       AND order_id = ?
       AND payment_status = 'SUCCESS'`,
    [restaurantId, branchId, orderId],
  );

  const totalPaise = toPaise(rows[0].grand_total);
  const paidPaise = toPaise(payments[0].paid);

  if (paidPaise > totalPaise) {
    throw new Error("Collected payments exceed the order total.");
  }

  const balancePaise = totalPaise - paidPaise;

  const status =
    paidPaise === 0 ? "UNPAID" : balancePaise === 0 ? "PAID" : "PARTIAL";

  await connection.execute(
    `UPDATE orders
     SET amount_paid = ?,
         balance_due = ?,
         payment_status = ?,
         completed_at =
           CASE
             WHEN ? = 'PAID'
             THEN COALESCE(completed_at, NOW())
             ELSE completed_at
           END
     WHERE id = ?
       AND restaurant_id = ?
       AND branch_id = ?`,
    [
      fromPaise(paidPaise),
      fromPaise(balancePaise),
      status,
      status,
      orderId,
      restaurantId,
      branchId,
    ],
  );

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

    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !/^\d+(\.\d{1,2})?$/.test(String(req.body.amount))
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid order and card payment amount.",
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
        message: "Card amount cannot exceed the remaining balance.",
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

    await db.execute(
      `INSERT INTO order_payments (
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
        ?, ?, ?, 'CARD', 'PENDING', ?, ?,
        'Razorpay Checkout initiated', ?, NULL,
        'RAZORPAY', ?
      )`,
      [
        membership.restaurant_id,
        order.branch_id,
        orderId,
        fromPaise(amountPaise),
        gatewayOrder.id,
        req.user.userId,
        gatewayOrder.id,
      ],
    );

    return res.status(201).json({
      success: true,
      key_id: keyId,
      amount: gatewayOrder.amount,
      currency: gatewayOrder.currency,
      razorpay_order_id: gatewayOrder.id,
      restaurant_name: process.env.PAYMENT_BRAND_NAME || "Restaurant",
      order_id: orderId,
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

// ========================================
// VERIFY RAZORPAY PAYMENT
// POST /api/pos/payments/razorpay/verify
// ========================================

exports.verifyRazorpayPayment = async (req, res) => {
  let connection;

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

    const [paymentRows] = await db.execute(
      `SELECT op.id, op.restaurant_id, op.branch_id,
              op.order_id, op.payment_status, op.amount
       FROM order_payments op
       WHERE op.provider_order_id = ?
         AND op.payment_provider = 'RAZORPAY'
       LIMIT 1`,
      [gatewayOrderId],
    );

    if (!paymentRows.length) {
      return res.status(404).json({
        success: false,
        message: "Payment attempt not found.",
      });
    }

    const payment = paymentRows[0];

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

    if (
      providerPayment.order_id !== gatewayOrderId ||
      providerPayment.status !== "captured" ||
      providerPayment.currency !== "INR" ||
      Number(providerPayment.amount) !== toPaise(payment.amount)
    ) {
      return res.status(409).json({
        success: false,
        message:
          "Captured card payment does not match this POS payment attempt.",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [lockedPayments] = await connection.execute(
      `SELECT id, payment_status
       FROM order_payments
       WHERE provider_order_id = ?
         AND payment_provider = 'RAZORPAY'
       FOR UPDATE`,
      [gatewayOrderId],
    );

    if (!lockedPayments.length) {
      throw new Error("Payment attempt no longer exists.");
    }

    if (lockedPayments[0].payment_status !== "SUCCESS") {
      await connection.execute(
        `UPDATE order_payments
         SET payment_status = 'SUCCESS',
             transaction_reference = ?,
             provider_payment_id = ?,
             provider_signature = ?,
             payment_notes =
               'Razorpay payment captured and signature verified',
             paid_at = NOW()
         WHERE id = ?`,
        [gatewayPaymentId, gatewayPaymentId, signature, lockedPayments[0].id],
      );
    }

    const totals = await updateOrderPaymentTotals(
      connection,
      payment.restaurant_id,
      payment.branch_id,
      payment.order_id,
    );

    await connection.commit();

    return res.json({
      success: true,
      message: "Card payment verified successfully.",
      order_id: payment.order_id,
      ...totals,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Verify Razorpay payment error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Unable to verify card payment.",
    });
  } finally {
    if (connection) connection.release();
  }
};

// ========================================
// PHYSICAL CARD TERMINAL CONFIRMATION
// POST /api/pos/payments/terminal/confirm
// ========================================

exports.confirmTerminalPayment = async (req, res) => {
  let connection;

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

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [duplicates] = await connection.execute(
      `SELECT id
       FROM order_payments
       WHERE restaurant_id = ?
         AND payment_provider = 'EXTERNAL_TERMINAL'
         AND provider_payment_id = ?
       LIMIT 1 FOR UPDATE`,
      [membership.restaurant_id, reference],
    );

    if (duplicates.length) {
      const error = new Error(
        "This terminal transaction reference has already been used.",
      );
      error.statusCode = 409;
      throw error;
    }

    await connection.execute(
      `INSERT INTO order_payments (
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
        ?, ?, ?, 'CARD', 'SUCCESS', ?, ?, ?, ?,
        NOW(), 'EXTERNAL_TERMINAL', ?
      )`,
      [
        membership.restaurant_id,
        order.branch_id,
        orderId,
        fromPaise(amountPaise),
        reference,
        `${terminalName}: cashier confirmed approval on physical terminal`,
        req.user.userId,
        reference,
      ],
    );

    const totals = await updateOrderPaymentTotals(
      connection,
      membership.restaurant_id,
      order.branch_id,
      orderId,
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message:
        "Terminal payment recorded. Keep the terminal receipt for reconciliation.",
      order_id: orderId,
      ...totals,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Confirm terminal payment error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Unable to record terminal payment.",
    });
  } finally {
    if (connection) connection.release();
  }
};

// ========================================
// MANUAL UPI PAYMENT CONFIRMATION
// POST /api/pos/payments/upi/confirm
// ========================================

exports.confirmUpiPayment = async (req, res) => {
  let connection;

  try {
    const orderId = Number(req.body.order_id);
    const paymentId = Number(req.body.payment_id);
    const reference = String(req.body.utr || "").trim();

    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      !Number.isSafeInteger(paymentId) ||
      paymentId <= 0 ||
      reference.length < 3 ||
      reference.length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid order, payment and UPI UTR reference.",
      });
    }

    const { membership, order } = await getAuthorizedOrder(
      req.user.userId,
      orderId,
    );

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Lock the order before confirming its payment.
    const [lockedOrders] = await connection.execute(
      `SELECT id, grand_total
       FROM orders
       WHERE id = ?
         AND restaurant_id = ?
         AND branch_id = ?
       FOR UPDATE`,
      [orderId, membership.restaurant_id, order.branch_id],
    );

    if (!lockedOrders.length) {
      const error = new Error("Order not found.");
      error.statusCode = 404;
      throw error;
    }

    // Lock the exact pending UPI payment.
    const [payments] = await connection.execute(
      `SELECT id, amount, payment_status
       FROM order_payments
       WHERE id = ?
         AND restaurant_id = ?
         AND branch_id = ?
         AND order_id = ?
         AND payment_method = 'UPI'
       FOR UPDATE`,
      [paymentId, membership.restaurant_id, order.branch_id, orderId],
    );

    if (!payments.length) {
      const error = new Error("UPI payment attempt not found.");
      error.statusCode = 404;
      throw error;
    }

    const payment = payments[0];

    if (payment.payment_status !== "PENDING") {
      const error = new Error(
        `This UPI payment is already ${payment.payment_status}.`,
      );
      error.statusCode = 409;
      throw error;
    }

    // Check whether this UTR has already been used.
    const [duplicates] = await connection.execute(
      `SELECT id
       FROM order_payments
       WHERE restaurant_id = ?
         AND payment_provider = 'MANUAL_UPI'
         AND provider_payment_id = ?
       LIMIT 1`,
      [membership.restaurant_id, reference],
    );

    if (duplicates.length) {
      const error = new Error(
        "This UPI transaction reference has already been used.",
      );
      error.statusCode = 409;
      throw error;
    }

    // Cashier confirms this only after checking the merchant UPI app.
    await connection.execute(
      `UPDATE order_payments
       SET payment_status = 'SUCCESS',
           transaction_reference = ?,
           payment_provider = 'MANUAL_UPI',
           provider_payment_id = ?,
           payment_notes = 'Manually confirmed by cashier after checking merchant UPI account',
           paid_at = NOW()
       WHERE id = ?
         AND payment_status = 'PENDING'`,
      [reference, reference, paymentId],
    );

    const totals = await updateOrderPaymentTotals(
      connection,
      membership.restaurant_id,
      order.branch_id,
      orderId,
    );

    await connection.commit();

    return res.json({
      success: true,
      message: "UPI payment confirmed successfully.",
      order_id: orderId,
      payment_id: paymentId,
      transaction_reference: reference,
      ...totals,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Confirm UPI payment error:", error);

    return res
      .status(error.statusCode || (error.code === "ER_DUP_ENTRY" ? 409 : 500))
      .json({
        success: false,
        message: error.statusCode
          ? error.message
          : error.code === "ER_DUP_ENTRY"
            ? "This UPI transaction reference has already been used."
            : "Unable to confirm UPI payment.",
      });
  } finally {
    if (connection) connection.release();
  }
};

// ========================================
// RAZORPAY WEBHOOK
// POST /api/webhooks/razorpay
// ========================================

exports.razorpayWebhook = async (req, res) => {
  let connection;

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

    const [paymentRows] = await db.execute(
      `SELECT id, restaurant_id, branch_id,
              order_id, payment_status, amount
       FROM order_payments
       WHERE provider_order_id = ?
         AND payment_provider = 'RAZORPAY'
       LIMIT 1`,
      [providerPayment.order_id],
    );

    if (!paymentRows.length) {
      return res.status(200).json({
        success: true,
        received: true,
      });
    }

    const payment = paymentRows[0];

    if (
      providerPayment.currency !== "INR" ||
      Number(providerPayment.amount) !== toPaise(payment.amount)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Webhook payment amount does not match the POS payment attempt.",
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [locked] = await connection.execute(
      `SELECT id, payment_status
       FROM order_payments
       WHERE id = ?
       FOR UPDATE`,
      [payment.id],
    );

    if (locked.length && locked[0].payment_status !== "SUCCESS") {
      await connection.execute(
        `UPDATE order_payments
         SET payment_status = 'SUCCESS',
             transaction_reference = ?,
             provider_payment_id = ?,
             payment_notes = 'Captured via Razorpay webhook',
             paid_at = NOW()
         WHERE id = ?`,
        [providerPayment.id, providerPayment.id, payment.id],
      );
    }

    await updateOrderPaymentTotals(
      connection,
      payment.restaurant_id,
      payment.branch_id,
      payment.order_id,
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      received: true,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Razorpay webhook error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to process Razorpay webhook.",
    });
  } finally {
    if (connection) connection.release();
  }
};


// ========================================
// MANUAL UPI PAYMENT CONFIRMATION
// POST /api/pos/payments/upi/confirm
// ========================================

// Records cashier confirmation after checking the credit
// in the restaurant's merchant UPI app.
// This is NOT automatic bank verification.

exports.confirmUpiPayment = async (req, res) => {
  let connection;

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
        message:
          "Enter a valid order, payment and UPI UTR/reference number.",
      });
    }

    const { membership, order } = await getAuthorizedOrder(
      req.user.userId,
      orderId
    );

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Lock the order to prevent simultaneous payment confirmations.
    const [lockedOrders] = await connection.execute(
      `SELECT id, restaurant_id, branch_id, order_status, grand_total
       FROM orders
       WHERE id = ?
         AND restaurant_id = ?
         AND branch_id = ?
       FOR UPDATE`,
      [orderId, membership.restaurant_id, order.branch_id]
    );

    if (
      !lockedOrders.length ||
      lockedOrders[0].order_status === "CANCELLED"
    ) {
      const error = new Error(
        "Order not found or cannot accept payments."
      );
      error.statusCode = 409;
      throw error;
    }

    // Find the pending UPI payment belonging to this order.
    const [paymentRows] = await connection.execute(
      `SELECT id, amount, payment_method, payment_status
       FROM order_payments
       WHERE id = ?
         AND restaurant_id = ?
         AND branch_id = ?
         AND order_id = ?
       FOR UPDATE`,
      [
        paymentId,
        membership.restaurant_id,
        order.branch_id,
        orderId,
      ]
    );

    if (!paymentRows.length) {
      const error = new Error(
        "Pending UPI payment was not found for this order."
      );
      error.statusCode = 404;
      throw error;
    }

    const payment = paymentRows[0];

    if (payment.payment_method !== "UPI") {
      const error = new Error(
        "The selected payment record is not a UPI payment."
      );
      error.statusCode = 409;
      throw error;
    }

    if (payment.payment_status !== "PENDING") {
      const error = new Error(
        "This UPI payment is no longer pending."
      );
      error.statusCode = 409;
      throw error;
    }

    // Prevent the same UTR from being used twice.
    const [duplicateRows] = await connection.execute(
      `SELECT id
       FROM order_payments
       WHERE restaurant_id = ?
         AND payment_provider = 'MANUAL_UPI'
         AND provider_payment_id = ?
       LIMIT 1`,
      [membership.restaurant_id, utr]
    );

    if (duplicateRows.length) {
      const error = new Error(
        "This UPI UTR/reference has already been used."
      );
      error.statusCode = 409;
      throw error;
    }

    // Mark the pending payment as successful.
    await connection.execute(
      `UPDATE order_payments
       SET payment_status = 'SUCCESS',
           transaction_reference = ?,
           payment_notes = 'Cashier manually confirmed credit in merchant UPI app',
           paid_at = NOW(),
           payment_provider = 'MANUAL_UPI',
           provider_payment_id = ?
       WHERE id = ?
         AND payment_status = 'PENDING'`,
      [utr, utr, paymentId]
    );

    // Recalculate amount_paid, balance_due and payment_status.
    const totals = await updateOrderPaymentTotals(
      connection,
      membership.restaurant_id,
      order.branch_id,
      orderId
    );

    await connection.commit();

    return res.json({
      success: true,
      message:
        "UPI payment recorded after manual cashier confirmation.",
      order_id: orderId,
      payment_id: paymentId,
      ...totals,
    });

  } catch (error) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Confirm UPI payment error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "This UPI UTR/reference has already been used.",
      });
    }

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Unable to record the UPI payment confirmation.",
    });

  } finally {
    if (connection) {
      connection.release();
    }
  }
};

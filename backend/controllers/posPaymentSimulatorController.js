
const { sql, getPool } = require("../config/sqlServer");
const crypto = require("crypto");

const allowedRoles = ["owner", "admin", "manager", "cashier"];

const toPaise = (value) => Math.round(Number(value) * 100);
const fromPaise = (value) => (value / 100).toFixed(2);

exports.simulateCardPayment = async (req, res) => {
  let transaction;

  try {
    // Never allow the simulator in production.
    if (
      process.env.NODE_ENV === "production" ||
      process.env.ENABLE_PAYMENT_SIMULATOR !== "true"
    ) {
      return res.status(403).json({
        success: false,
        message: "Payment simulator is disabled.",
      });
    }

    const orderId = Number(req.body.order_id);
    const amount = Number(req.body.amount);
    const outcome = String(req.body.outcome || "").toUpperCase();

    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !/^\d+(\.\d{1,2})?$/.test(String(req.body.amount)) ||
      !["APPROVED", "DECLINED"].includes(outcome)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid order, amount, or simulation result.",
      });
    }

    const pool = await getPool();

    // Find active restaurant membership.
    const membershipResult = await pool
      .request()
      .input("userId", sql.BigInt, req.user.userId)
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

    const memberships = membershipResult.recordset;

    if (
      !memberships.length ||
      !allowedRoles.includes(memberships[0].role)
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to collect payments.",
      });
    }

    const membership = memberships[0];

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    // Lock the order while processing its payment.
    const orderResult = await new sql.Request(transaction)
      .input("orderId", sql.BigInt, orderId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
          id,
          restaurant_id,
          branch_id,
          order_status,
          grand_total,
          amount_paid,
          balance_due
        FROM orders WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
        WHERE id = @orderId
          AND restaurant_id = @restaurantId
      `);

    if (!orderResult.recordset.length) {
      await transaction.rollback();
      transaction = null;

      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    const order = orderResult.recordset[0];

    if (
      order.order_status === "CANCELLED" ||
      (membership.branch_id !== null &&
        Number(membership.branch_id) !== Number(order.branch_id))
    ) {
      await transaction.rollback();
      transaction = null;

      return res.status(403).json({
        success: false,
        message: "This order cannot accept payment.",
      });
    }

    const amountPaise = toPaise(amount);
    const balancePaise = toPaise(order.balance_due);

    if (amountPaise !== balancePaise) {
      await transaction.rollback();
      transaction = null;

      return res.status(400).json({
        success: false,
        message: `Card payment must match the remaining balance of ₹${fromPaise(balancePaise)}.`,
      });
    }

    const reference = crypto.randomUUID();

    const paymentStatus =
      outcome === "APPROVED" ? "SUCCESS" : "FAILED";

    // Record the simulated card payment.
    await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .input("orderId", sql.BigInt, orderId)
      .input("paymentStatus", sql.NVarChar(20), paymentStatus)
      .input("amount", sql.Decimal(18, 2), fromPaise(amountPaise))
      .input("reference", sql.NVarChar(255), reference)
      .input(
        "paymentNotes",
        sql.NVarChar(500),
        outcome === "APPROVED"
          ? "Development simulator: simulated card approval"
          : "Development simulator: simulated card decline"
      )
      .input("userId", sql.BigInt, req.user.userId)
      .input(
        "providerOrderId",
        sql.NVarChar(255),
        `DEV_ORDER_${reference}`
      )
      .input(
        "providerPaymentId",
        sql.NVarChar(255),
        `DEV_PAYMENT_${reference}`
      )
      .query(`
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
          provider_order_id,
          provider_payment_id
        )
        VALUES (
          @restaurantId,
          @branchId,
          @orderId,
          'CARD',
          @paymentStatus,
          @amount,
          @reference,
          @paymentNotes,
          @userId,
          CASE
            WHEN @paymentStatus = 'SUCCESS'
            THEN SYSDATETIME()
            ELSE NULL
          END,
          'DEVELOPMENT_SIMULATOR',
          @providerOrderId,
          @providerPaymentId
        )
      `);

    // Only successful payments contribute to the order balance.
    const paymentResult = await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .input("orderId", sql.BigInt, orderId)
      .query(`
        SELECT COALESCE(SUM(amount), 0) AS paid
        FROM order_payments
        WHERE restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND order_id = @orderId
          AND payment_status = 'SUCCESS'
      `);

    const paidPaise = toPaise(paymentResult.recordset[0].paid);
    const totalPaise = toPaise(order.grand_total);

    if (paidPaise > totalPaise) {
      throw new Error("Collected payments exceed the order total.");
    }

    const balanceDuePaise = totalPaise - paidPaise;

    const newPaymentStatus =
      paidPaise === 0
        ? "UNPAID"
        : balanceDuePaise === 0
          ? "PAID"
          : "PARTIAL";

    // Update order payment totals.
    await new sql.Request(transaction)
      .input("amountPaid", sql.Decimal(18, 2), fromPaise(paidPaise))
      .input("balanceDue", sql.Decimal(18, 2), fromPaise(balanceDuePaise))
      .input("paymentStatus", sql.NVarChar(20), newPaymentStatus)
      .input("orderId", sql.BigInt, orderId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .query(`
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

    await transaction.commit();
    transaction = null;

    return res.status(201).json({
      success: true,
      outcome,
      payment_status: paymentStatus,
      message:
        outcome === "APPROVED"
          ? "Simulated card payment approved."
          : "Simulated card payment declined.",
      order_id: orderId,
      amount_paid: fromPaise(paidPaise),
      balance_due: fromPaise(balanceDuePaise),
      order_payment_status: newPaymentStatus,
      transaction_reference: reference,
      simulator: true,
    });
  } catch (error) {
    if (transaction) {
      await transaction.rollback().catch(() => {});
    }

    console.error("Card payment simulator error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to simulate card payment.",
    });
  }
};


exports.simulateUpiPayment = async (req, res) => {
  let transaction;

  try {
    // Development-only protection.
    if (
      process.env.NODE_ENV === "production" ||
      process.env.ENABLE_PAYMENT_SIMULATOR !== "true"
    ) {
      return res.status(403).json({
        success: false,
        message: "Payment simulator is disabled.",
      });
    }

    const orderId = Number(req.body.order_id);
    const amount = Number(req.body.amount);
    const outcome = String(req.body.outcome || "").toUpperCase();

    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !/^\d+(\.\d{1,2})?$/.test(String(req.body.amount)) ||
      !["SUCCESS", "FAILURE", "PENDING"].includes(outcome)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid order, amount, or UPI simulation result.",
      });
    }

    const pool = await getPool();

    // Verify active restaurant membership.
    const membershipResult = await pool
      .request()
      .input("userId", sql.BigInt, req.user.userId)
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

    const memberships = membershipResult.recordset;

    if (
      !memberships.length ||
      !allowedRoles.includes(memberships[0].role)
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to collect payments.",
      });
    }

    const membership = memberships[0];

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    // Lock the order during payment processing.
    const orderResult = await new sql.Request(transaction)
      .input("orderId", sql.BigInt, orderId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
          id,
          restaurant_id,
          branch_id,
          order_status,
          grand_total,
          amount_paid,
          balance_due
        FROM orders WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
        WHERE id = @orderId
          AND restaurant_id = @restaurantId
      `);

    if (!orderResult.recordset.length) {
      await transaction.rollback();
      transaction = null;

      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    const order = orderResult.recordset[0];

    if (
      order.order_status === "CANCELLED" ||
      (
        membership.branch_id !== null &&
        Number(membership.branch_id) !== Number(order.branch_id)
      )
    ) {
      await transaction.rollback();
      transaction = null;

      return res.status(403).json({
        success: false,
        message: "This order cannot accept payment.",
      });
    }

    const amountPaise = toPaise(amount);
    const balancePaise = toPaise(order.balance_due);

    if (amountPaise !== balancePaise) {
      await transaction.rollback();
      transaction = null;

      return res.status(400).json({
        success: false,
        message: `UPI payment must match the remaining balance of ₹${fromPaise(balancePaise)}.`,
      });
    }

    const reference = crypto.randomUUID();

    const paymentStatus =
      outcome === "SUCCESS"
        ? "SUCCESS"
        : outcome === "FAILURE"
          ? "FAILED"
          : "PENDING";

    const paymentNotes = {
      SUCCESS: "Development simulator: simulated UPI success",
      FAILURE: "Development simulator: simulated UPI failure",
      PENDING: "Development simulator: simulated UPI pending",
    };

    // Record the simulated UPI payment.
    await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .input("orderId", sql.BigInt, orderId)
      .input("paymentStatus", sql.NVarChar(20), paymentStatus)
      .input("amount", sql.Decimal(18, 2), fromPaise(amountPaise))
      .input("reference", sql.NVarChar(255), reference)
      .input("paymentNotes", sql.NVarChar(500), paymentNotes[outcome])
      .input("userId", sql.BigInt, req.user.userId)
      .input(
        "providerOrderId",
        sql.NVarChar(255),
        `DEV_UPI_ORDER_${reference}`
      )
      .input(
        "providerPaymentId",
        sql.NVarChar(255),
        `DEV_UPI_PAYMENT_${reference}`
      )
      .query(`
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
          provider_order_id,
          provider_payment_id
        )
        VALUES (
          @restaurantId,
          @branchId,
          @orderId,
          'UPI',
          @paymentStatus,
          @amount,
          @reference,
          @paymentNotes,
          @userId,
          CASE
            WHEN @paymentStatus = 'SUCCESS'
            THEN SYSDATETIME()
            ELSE NULL
          END,
          'DEVELOPMENT_SIMULATOR',
          @providerOrderId,
          @providerPaymentId
        )
      `);

    // Only successful payments count toward the order balance.
    const paymentResult = await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .input("orderId", sql.BigInt, orderId)
      .query(`
        SELECT COALESCE(SUM(amount), 0) AS paid
        FROM order_payments
        WHERE restaurant_id = @restaurantId
          AND branch_id = @branchId
          AND order_id = @orderId
          AND payment_status = 'SUCCESS'
      `);

    const paidPaise = toPaise(paymentResult.recordset[0].paid);
    const totalPaise = toPaise(order.grand_total);

    if (paidPaise > totalPaise) {
      throw new Error("Collected payments exceed the order total.");
    }

    const balanceDuePaise = totalPaise - paidPaise;

    const newPaymentStatus =
      paidPaise === 0
        ? "UNPAID"
        : balanceDuePaise === 0
          ? "PAID"
          : "PARTIAL";

    await new sql.Request(transaction)
      .input("amountPaid", sql.Decimal(18, 2), fromPaise(paidPaise))
      .input("balanceDue", sql.Decimal(18, 2), fromPaise(balanceDuePaise))
      .input("paymentStatus", sql.NVarChar(20), newPaymentStatus)
      .input("orderId", sql.BigInt, orderId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, order.branch_id)
      .query(`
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

    await transaction.commit();
    transaction = null;

    return res.status(201).json({
      success: true,
      outcome,
      payment_status: paymentStatus,
      message:
        outcome === "SUCCESS"
          ? "Simulated UPI payment successful."
          : outcome === "FAILURE"
            ? "Simulated UPI payment failed."
            : "Simulated UPI payment is pending.",
      order_id: orderId,
      amount_paid: fromPaise(paidPaise),
      balance_due: fromPaise(balanceDuePaise),
      order_payment_status: newPaymentStatus,
      transaction_reference: reference,
      simulator: true,
    });
  } catch (error) {
    if (transaction) {
      await transaction.rollback().catch(() => {});
    }

    console.error("UPI payment simulator error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to simulate UPI payment.",
    });
  }
};

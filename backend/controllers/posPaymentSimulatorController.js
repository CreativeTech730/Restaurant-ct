const db = require("../config/db");
const crypto = require("crypto");

const allowedRoles = ["owner", "admin", "manager", "cashier"];

const toPaise = (value) => Math.round(Number(value) * 100);
const fromPaise = (value) => (value / 100).toFixed(2);

exports.simulateCardPayment = async (req, res) => {
  let connection;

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

    const [memberships] = await db.execute(
      `SELECT restaurant_id, branch_id, role
       FROM restaurant_memberships
       WHERE user_id = ? AND status = 'active'
       ORDER BY id ASC
       LIMIT 1`,
      [req.user.userId],
    );

    if (!memberships.length || !allowedRoles.includes(memberships[0].role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to collect payments.",
      });
    }

    const membership = memberships[0];

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [orders] = await connection.execute(
      `SELECT id, restaurant_id, branch_id, order_status,
              grand_total, amount_paid, balance_due
       FROM orders
       WHERE id = ? AND restaurant_id = ?
       FOR UPDATE`,
      [orderId, membership.restaurant_id],
    );

    if (!orders.length) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    const order = orders[0];

    if (
      order.order_status === "CANCELLED" ||
      (membership.branch_id !== null &&
        Number(membership.branch_id) !== Number(order.branch_id))
    ) {
      await connection.rollback();

      return res.status(403).json({
        success: false,
        message: "This order cannot accept payment.",
      });
    }

    const amountPaise = toPaise(amount);
    const balancePaise = toPaise(order.balance_due);

    if (amountPaise !== balancePaise) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: `Card payment must match the remaining balance of ₹${fromPaise(balancePaise)}.`,
      });
    }

    const reference = crypto.randomUUID();
    const paymentStatus = outcome === "APPROVED" ? "SUCCESS" : "FAILED";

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
        provider_order_id,
        provider_payment_id
      )
      VALUES (?, ?, ?, 'CARD', ?, ?, ?, ?, ?,
              CASE WHEN ? = 'SUCCESS' THEN NOW() ELSE NULL END,
              'DEVELOPMENT_SIMULATOR', ?, ?)`,
      [
        membership.restaurant_id,
        order.branch_id,
        orderId,
        paymentStatus,
        fromPaise(amountPaise),
        reference,
        outcome === "APPROVED"
          ? "Development simulator: simulated card approval"
          : "Development simulator: simulated card decline",
        req.user.userId,
        paymentStatus,
        `DEV_ORDER_${reference}`,
        `DEV_PAYMENT_${reference}`,
      ],
    );

    // Only successful payments contribute to the order balance.
    const [paymentRows] = await connection.execute(
      `SELECT COALESCE(SUM(amount), 0) AS paid
       FROM order_payments
       WHERE restaurant_id = ?
         AND branch_id = ?
         AND order_id = ?
         AND payment_status = 'SUCCESS'`,
      [membership.restaurant_id, order.branch_id, orderId],
    );

    const paidPaise = toPaise(paymentRows[0].paid);
    const totalPaise = toPaise(order.grand_total);

    if (paidPaise > totalPaise) {
      throw new Error("Collected payments exceed the order total.");
    }

    const balanceDuePaise = totalPaise - paidPaise;

    const newPaymentStatus =
      paidPaise === 0 ? "UNPAID" : balanceDuePaise === 0 ? "PAID" : "PARTIAL";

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
        fromPaise(balanceDuePaise),
        newPaymentStatus,
        newPaymentStatus,
        orderId,
        membership.restaurant_id,
        order.branch_id,
      ],
    );

    await connection.commit();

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
    if (connection) {
      await connection.rollback().catch(() => {});
    }

    console.error("Card payment simulator error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to simulate card payment.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

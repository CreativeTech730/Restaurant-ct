
const db = require("../config/db");

// Get the logged-in user's active restaurant membership.
async function getMembership(userId) {
  const [rows] = await db.execute(
    `SELECT restaurant_id, branch_id, role
     FROM restaurant_memberships
     WHERE user_id = ? AND status = 'active'
     ORDER BY id ASC
     LIMIT 1`,
    [userId]
  );

  return rows[0] || null;
}

const allowedRoles = ["owner", "admin", "manager", "cashier", "kitchen"];

const validStatuses = [
  "DRAFT",
  "PLACED",
  "PREPARING",
  "READY",
  "COMPLETED",
  "CANCELLED"
];

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// ==========================================
// GET ALL ORDERS
// GET /api/orders
// ==========================================

exports.getOrders = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found."
      });
    }

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view orders."
      });
    }

    const {
      branchId,
      status,
      search,
      from,
      to
    } = req.query;

    const conditions = ["o.restaurant_id = ?"];
    const params = [membership.restaurant_id];

    // Branch access restriction.
    if (membership.branch_id !== null) {
      conditions.push("o.branch_id = ?");
      params.push(membership.branch_id);
    } else if (branchId) {
      const selectedBranch = Number(branchId);

      if (!Number.isSafeInteger(selectedBranch) || selectedBranch <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid branch."
        });
      }

      conditions.push("o.branch_id = ?");
      params.push(selectedBranch);
    }

    // Status filter.
    if (status) {
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order status."
        });
      }

      conditions.push("o.order_status = ?");
      params.push(status);
    }

    // Search by order number, customer name or phone.
    if (search && String(search).trim()) {
      const searchValue = `%${String(search).trim().slice(0, 100)}%`;

      conditions.push(
        "(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ?)"
      );

      params.push(searchValue, searchValue, searchValue);
    }

    // Date filters.
    if (from) {
      if (!validDate(from)) {
        return res.status(400).json({
          success: false,
          message: "Invalid start date. Use YYYY-MM-DD."
        });
      }

      conditions.push("o.created_at >= ?");
      params.push(`${from} 00:00:00`);
    }

    if (to) {
      if (!validDate(to)) {
        return res.status(400).json({
          success: false,
          message: "Invalid end date. Use YYYY-MM-DD."
        });
      }

      conditions.push("o.created_at < DATE_ADD(?, INTERVAL 1 DAY)");
      params.push(to);
    }

    if (from && to && from > to) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date."
      });
    }

    const whereClause = conditions.join(" AND ");

    const [orders] = await db.execute(
      `SELECT
          o.id,
          o.order_number,
          o.invoice_number,
          o.branch_id,
          b.branch_name,
          o.order_type,
          o.order_status,
          o.payment_status,
          o.customer_name,
          o.customer_phone,
          o.subtotal,
          o.discount_amount,
          o.tax_amount,
          o.grand_total,
          o.amount_paid,
          o.balance_due,
          o.placed_at,
          o.completed_at,
          o.created_at,
          (SELECT COUNT(*)
           FROM order_items oi
           WHERE oi.order_id = o.id
             AND oi.restaurant_id = o.restaurant_id) AS item_count
       FROM orders o
       INNER JOIN branches b
          ON b.id = o.branch_id
          AND b.restaurant_id = o.restaurant_id
       WHERE ${whereClause}
       ORDER BY o.created_at DESC, o.id DESC`,
      params
    );

    return res.json({
      success: true,
      count: orders.length,
      orders
    });
  } catch (error) {
    console.error("Get orders error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load orders."
    });
  }
};

// ==========================================
// GET SINGLE ORDER DETAILS
// GET /api/orders/:id
// ==========================================

exports.getOrderDetails = async (req, res) => {
  try {
    const orderId = Number(req.params.id);

    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID."
      });
    }

    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found."
      });
    }

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view order details."
      });
    }

    const conditions = ["o.id = ?", "o.restaurant_id = ?"];
    const params = [orderId, membership.restaurant_id];

    if (membership.branch_id !== null) {
      conditions.push("o.branch_id = ?");
      params.push(membership.branch_id);
    }

    const [orders] = await db.execute(
      `SELECT
          o.*,
          b.branch_name,
          b.branch_code
       FROM orders o
       INNER JOIN branches b
          ON b.id = o.branch_id
          AND b.restaurant_id = o.restaurant_id
       WHERE ${conditions.join(" AND ")}
       LIMIT 1`,
      params
    );

    if (orders.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    const [items] = await db.execute(
      `SELECT
          id,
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
       FROM order_items
       WHERE order_id = ?
         AND restaurant_id = ?
         AND branch_id = ?
       ORDER BY id ASC`,
      [orderId, membership.restaurant_id, orders[0].branch_id]
    );

    const [payments] = await db.execute(
      `SELECT
          id,
          payment_method,
          payment_status,
          amount,
          transaction_reference,
          payment_notes,
          received_by_user_id,
          paid_at,
          created_at
       FROM order_payments
       WHERE order_id = ?
         AND restaurant_id = ?
         AND branch_id = ?
       ORDER BY id ASC`,
      [orderId, membership.restaurant_id, orders[0].branch_id]
    );

    return res.json({
      success: true,
      order: {
        ...orders[0],
        items,
        payments
      }
    });
  } catch (error) {
    console.error("Get order details error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load order details."
    });
  }
};

// ==========================================
// UPDATE ORDER STATUS
// PATCH /api/orders/:id/status
// ==========================================

exports.updateOrderStatus = async (req, res) => {
  let connection;
  let transactionStarted = false;

  try {
    const orderId = Number(req.params.id);
    const { order_status } = req.body;

    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID."
      });
    }

    if (!validStatuses.includes(order_status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order status."
      });
    }

    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found."
      });
    }

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update orders."
      });
    }

    const conditions = ["id = ?", "restaurant_id = ?"];
    const params = [orderId, membership.restaurant_id];

    if (membership.branch_id !== null) {
      conditions.push("branch_id = ?");
      params.push(membership.branch_id);
    }

    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    // Lock this order so two users cannot update its status simultaneously.
    const [orders] = await connection.execute(
      `SELECT id, order_status, order_type, table_id, branch_id
       FROM orders
       WHERE ${conditions.join(" AND ")}
       LIMIT 1
       FOR UPDATE`,
      params
    );

    if (orders.length === 0) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    const currentOrder = orders[0];
    const currentStatus = currentOrder.order_status;

    const allowedTransitions = {
      DRAFT: ["PLACED", "CANCELLED"],
      PLACED: ["PREPARING", "CANCELLED"],
      PREPARING: ["READY", "CANCELLED"],
      READY: ["COMPLETED", "CANCELLED"],
      COMPLETED: [],
      CANCELLED: []
    };

    if (!allowedTransitions[currentStatus].includes(order_status)) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(400).json({
        success: false,
        message: `Cannot change order status from ${currentStatus} to ${order_status}.`
      });
    }

    await connection.execute(
      `UPDATE orders
       SET order_status = ?,
           completed_at = CASE
             WHEN ? = 'COMPLETED' THEN NOW()
             ELSE completed_at
           END,
           cancelled_at = CASE
             WHEN ? = 'CANCELLED' THEN NOW()
             ELSE cancelled_at
           END
       WHERE ${conditions.join(" AND ")}`,
      [order_status, order_status, order_status, ...params]
    );

    let tableReleased = false;

    // Release a dine-in table only when this order is completed/cancelled
    // and no other active order is still using the same table.
    const isTerminalStatus =
      order_status === "COMPLETED" || order_status === "CANCELLED";

    if (
      isTerminalStatus &&
      currentOrder.order_type === "DINE_IN" &&
      currentOrder.table_id !== null
    ) {
      // Lock the table row before checking for other active orders.
      const [tables] = await connection.execute(
        `SELECT id, status
         FROM dining_tables
         WHERE id = ?
           AND restaurant_id = ?
           AND branch_id = ?
         FOR UPDATE`,
        [
          currentOrder.table_id,
          membership.restaurant_id,
          currentOrder.branch_id
        ]
      );

      if (tables.length > 0 && tables[0].status === "OCCUPIED") {
        const [activeOrders] = await connection.execute(
          `SELECT id
           FROM orders
           WHERE restaurant_id = ?
             AND branch_id = ?
             AND table_id = ?
             AND id <> ?
             AND order_status IN ('DRAFT', 'PLACED', 'PREPARING', 'READY')
           LIMIT 1`,
          [
            membership.restaurant_id,
            currentOrder.branch_id,
            currentOrder.table_id,
            orderId
          ]
        );

        if (activeOrders.length === 0) {
          const [releaseResult] = await connection.execute(
            `UPDATE dining_tables
             SET status = 'AVAILABLE'
             WHERE id = ?
               AND restaurant_id = ?
               AND branch_id = ?
               AND status = 'OCCUPIED'`,
            [
              currentOrder.table_id,
              membership.restaurant_id,
              currentOrder.branch_id
            ]
          );

          tableReleased = releaseResult.affectedRows === 1;
        }
      }
    }

    await connection.commit();
    transactionStarted = false;

    return res.json({
      success: true,
      message: "Order status updated successfully.",
      order: {
        id: orderId,
        previous_status: currentStatus,
        order_status
      },
      table: currentOrder.table_id
        ? {
            id: currentOrder.table_id,
            released: tableReleased,
            status: tableReleased ? "AVAILABLE" : undefined
          }
        : null
    });

  } catch (error) {
    if (connection && transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Order status rollback error:", rollbackError);
      }
    }

    console.error("Update order status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update order status."
    });

  } finally {
    if (connection) {
      connection.release();
    }
  }
};

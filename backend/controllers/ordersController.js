
const { sql, getPool } = require("../config/sqlServer");

// Get the logged-in user's selected active restaurant membership.
async function getMembership(userId, membershipId) {
  if (!membershipId) {
    return null;
  }

  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .input("membershipId", sql.BigInt, membershipId)
    .query(`
      SELECT TOP (1)
        id AS membership_id,
        restaurant_id,
        branch_id,
        role
      FROM restaurant_memberships
      WHERE id = @membershipId
        AND user_id = @userId
        AND status = 'active'
    `);

  return result.recordset[0] || null;
}

const allowedRoles = [
  "owner",
  "admin",
  "manager",
  "cashier",
  "captain",
  "kitchen"
];

const validStatuses = [
  "DRAFT",
  "PLACED",
  "PREPARING",
  "READY",
  "COMPLETED",
  "CANCELLED"
];

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// ==========================================
// GET ALL ORDERS
// GET /api/orders
// ==========================================

exports.getOrders = async (req, res) => {
  try {
    const membership = await getMembership(
      req.user.userId,
      req.user.membershipId
    );

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found."
      });
    }

    const role = String(membership.role || "").toLowerCase();

    if (!allowedRoles.includes(role)) {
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

    const conditions = ["o.restaurant_id = @restaurantId"];

    const pool = await getPool();
    const request = pool.request();

    request.input(
      "restaurantId",
      sql.BigInt,
      membership.restaurant_id
    );

    // Branch access restriction.
    if (membership.branch_id !== null) {
      conditions.push("o.branch_id = @branchId");

      request.input(
        "branchId",
        sql.BigInt,
        membership.branch_id
      );
    } else if (branchId) {
      const selectedBranch = Number(branchId);

      if (!Number.isSafeInteger(selectedBranch) || selectedBranch <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid branch."
        });
      }

      conditions.push("o.branch_id = @branchId");

      request.input(
        "branchId",
        sql.BigInt,
        selectedBranch
      );
    }

    // Status filter.
    if (status) {
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order status."
        });
      }

      conditions.push("o.order_status = @status");

      request.input(
        "status",
        sql.NVarChar(30),
        status
      );
    }

    // Search by order number, customer name or phone.
    if (search && String(search).trim()) {
      const searchValue = `%${String(search).trim().slice(0, 100)}%`;

      conditions.push(`
        (
          o.order_number LIKE @search
          OR o.customer_name LIKE @search
          OR o.customer_phone LIKE @search
        )
      `);

      request.input(
        "search",
        sql.NVarChar(300),
        searchValue
      );
    }

    // Start date filter.
    if (from) {
      if (!validDate(from)) {
        return res.status(400).json({
          success: false,
          message: "Invalid start date. Use YYYY-MM-DD."
        });
      }

      conditions.push("o.created_at >= @fromDate");

      request.input(
        "fromDate",
        sql.Date,
        from
      );
    }

    // End date filter.
    if (to) {
      if (!validDate(to)) {
        return res.status(400).json({
          success: false,
          message: "Invalid end date. Use YYYY-MM-DD."
        });
      }

      conditions.push("o.created_at < DATEADD(DAY, 1, @toDate)");

      request.input(
        "toDate",
        sql.Date,
        to
      );
    }

    if (from && to && from > to) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date."
      });
    }

    const whereClause = conditions.join(" AND ");

    const result = await request.query(`
      SELECT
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
        (
          SELECT COUNT(*)
          FROM order_items oi
          WHERE oi.order_id = o.id
            AND oi.restaurant_id = o.restaurant_id
        ) AS item_count
      FROM orders o
      INNER JOIN branches b
        ON b.id = o.branch_id
        AND b.restaurant_id = o.restaurant_id
      WHERE ${whereClause}
      ORDER BY o.created_at DESC, o.id DESC
    `);

    return res.json({
      success: true,
      count: result.recordset.length,
      orders: result.recordset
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

    const membership = await getMembership(
      req.user.userId,
      req.user.membershipId
    );

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found."
      });
    }

    const role = String(membership.role || "").toLowerCase();

    if (!allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view order details."
      });
    }

    const pool = await getPool();

    const conditions = [
      "o.id = @orderId",
      "o.restaurant_id = @restaurantId"
    ];

    const request = pool.request();

    request.input("orderId", sql.BigInt, orderId);

    request.input(
      "restaurantId",
      sql.BigInt,
      membership.restaurant_id
    );

    if (membership.branch_id !== null) {
      conditions.push("o.branch_id = @branchId");

      request.input(
        "branchId",
        sql.BigInt,
        membership.branch_id
      );
    }

    const orderResult = await request.query(`
      SELECT TOP (1)
        o.*,
        b.branch_name,
        b.branch_code
      FROM orders o
      INNER JOIN branches b
        ON b.id = o.branch_id
        AND b.restaurant_id = o.restaurant_id
      WHERE ${conditions.join(" AND ")}
    `);

    if (orderResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    const order = orderResult.recordset[0];

    const itemsResult = await pool.request()
      .input("orderId", sql.BigInt, orderId)
      .input(
        "restaurantId",
        sql.BigInt,
        membership.restaurant_id
      )
      .input("branchId", sql.BigInt, order.branch_id)
      .query(`
        SELECT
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
        WHERE order_id = @orderId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY id ASC
      `);

    const paymentsResult = await pool.request()
      .input("orderId", sql.BigInt, orderId)
      .input(
        "restaurantId",
        sql.BigInt,
        membership.restaurant_id
      )
      .input("branchId", sql.BigInt, order.branch_id)
      .query(`
        SELECT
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
        WHERE order_id = @orderId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY id ASC
      `);

    return res.json({
      success: true,
      order: {
        ...order,
        items: itemsResult.recordset,
        payments: paymentsResult.recordset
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
  let transaction;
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

    const membership = await getMembership(
      req.user.userId,
      req.user.membershipId
    );

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found."
      });
    }

    const role = String(membership.role || "").toLowerCase();

    if (!allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update orders."
      });
    }

    const pool = await getPool();

    transaction = new sql.Transaction(pool);

    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
    transactionStarted = true;

    // Build the order lookup conditions.
    const conditions = [
      "id = @orderId",
      "restaurant_id = @restaurantId"
    ];

    const orderRequest = new sql.Request(transaction);

    orderRequest.input("orderId", sql.BigInt, orderId);

    orderRequest.input(
      "restaurantId",
      sql.BigInt,
      membership.restaurant_id
    );

    if (membership.branch_id !== null) {
      conditions.push("branch_id = @branchId");

      orderRequest.input(
        "branchId",
        sql.BigInt,
        membership.branch_id
      );
    }

    // Lock this order while checking and updating its status.
    const orderResult = await orderRequest.query(`
      SELECT TOP (1)
        id,
        order_status,
        order_type,
        table_id,
        branch_id
      FROM orders WITH (UPDLOCK, ROWLOCK)
      WHERE ${conditions.join(" AND ")}
    `);

    if (orderResult.recordset.length === 0) {
      await transaction.rollback();
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    const currentOrder = orderResult.recordset[0];
    const currentStatus = currentOrder.order_status;

    // General order status transitions.
    const allowedTransitions = {
      DRAFT: ["PLACED", "CANCELLED"],
      PLACED: ["PREPARING", "CANCELLED"],
      PREPARING: ["READY", "CANCELLED"],
      READY: ["COMPLETED", "CANCELLED"],
      COMPLETED: [],
      CANCELLED: []
    };

    // Role-specific status transitions.
    const roleTransitions = {
      owner: allowedTransitions,
      admin: allowedTransitions,
      manager: allowedTransitions,

      cashier: {
        DRAFT: ["PLACED", "CANCELLED"],
        PLACED: ["CANCELLED"],
        PREPARING: [],
        READY: ["COMPLETED"],
        COMPLETED: [],
        CANCELLED: []
      },

      captain: {
        DRAFT: ["PLACED", "CANCELLED"],
        PLACED: [],
        PREPARING: [],
        READY: [],
        COMPLETED: [],
        CANCELLED: []
      },

      kitchen: {
        DRAFT: [],
        PLACED: ["PREPARING"],
        PREPARING: ["READY"],
        READY: [],
        COMPLETED: [],
        CANCELLED: []
      }
    };

    const roleAllowedTransitions = roleTransitions[role] || {};
    const permittedNextStatuses =
      roleAllowedTransitions[currentStatus] || [];

    if (!permittedNextStatuses.includes(order_status)) {
      await transaction.rollback();
      transactionStarted = false;

      return res.status(403).json({
        success: false,
        message: `Your role (${role}) cannot change order status from ${currentStatus} to ${order_status}.`
      });
    }

    // Update the order status.
    const updateRequest = new sql.Request(transaction);

    updateRequest.input(
      "newStatus",
      sql.NVarChar(30),
      order_status
    );

    updateRequest.input("orderId", sql.BigInt, orderId);

    updateRequest.input(
      "restaurantId",
      sql.BigInt,
      membership.restaurant_id
    );

    if (membership.branch_id !== null) {
      updateRequest.input(
        "branchId",
        sql.BigInt,
        membership.branch_id
      );
    }

    await updateRequest.query(`
      UPDATE orders
      SET
        order_status = @newStatus,
        completed_at = CASE
          WHEN @newStatus = 'COMPLETED' THEN GETDATE()
          ELSE completed_at
        END,
        cancelled_at = CASE
          WHEN @newStatus = 'CANCELLED' THEN GETDATE()
          ELSE cancelled_at
        END
      WHERE id = @orderId
        AND restaurant_id = @restaurantId
        ${
          membership.branch_id !== null
            ? "AND branch_id = @branchId"
            : ""
        }
    `);

    let tableReleased = false;

    // Release a dine-in table only when the order is completed/cancelled
    // and no other active order is still using that table.
    const isTerminalStatus =
      order_status === "COMPLETED" ||
      order_status === "CANCELLED";

    if (
      isTerminalStatus &&
      currentOrder.order_type === "DINE_IN" &&
      currentOrder.table_id !== null
    ) {
      // Lock the table row before checking for other active orders.
      const tableResult = await new sql.Request(transaction)
        .input("tableId", sql.BigInt, currentOrder.table_id)
        .input(
          "restaurantId",
          sql.BigInt,
          membership.restaurant_id
        )
        .input("branchId", sql.BigInt, currentOrder.branch_id)
        .query(`
          SELECT
            id,
            status
          FROM dining_tables WITH (UPDLOCK, ROWLOCK)
          WHERE id = @tableId
            AND restaurant_id = @restaurantId
            AND branch_id = @branchId
        `);

      if (
        tableResult.recordset.length > 0 &&
        tableResult.recordset[0].status === "OCCUPIED"
      ) {
        const activeOrdersResult = await new sql.Request(transaction)
          .input(
            "restaurantId",
            sql.BigInt,
            membership.restaurant_id
          )
          .input("branchId", sql.BigInt, currentOrder.branch_id)
          .input("tableId", sql.BigInt, currentOrder.table_id)
          .input("orderId", sql.BigInt, orderId)
          .query(`
            SELECT TOP (1)
              id
            FROM orders
            WHERE restaurant_id = @restaurantId
              AND branch_id = @branchId
              AND table_id = @tableId
              AND id <> @orderId
              AND order_status IN (
                'DRAFT',
                'PLACED',
                'PREPARING',
                'READY'
              )
          `);

        if (activeOrdersResult.recordset.length === 0) {
          const releaseResult = await new sql.Request(transaction)
            .input(
              "tableId",
              sql.BigInt,
              currentOrder.table_id
            )
            .input(
              "restaurantId",
              sql.BigInt,
              membership.restaurant_id
            )
            .input(
              "branchId",
              sql.BigInt,
              currentOrder.branch_id
            )
            .query(`
              UPDATE dining_tables
              SET status = 'AVAILABLE'
              WHERE id = @tableId
                AND restaurant_id = @restaurantId
                AND branch_id = @branchId
                AND status = 'OCCUPIED'
            `);

          tableReleased = releaseResult.rowsAffected[0] === 1;
        }
      }
    }

    await transaction.commit();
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
    if (transaction && transactionStarted) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error("Order status rollback error:", rollbackError);
      }
    }

    console.error("Update order status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update order status."
    });
  }
};


const db = require("../config/db");

const adminRoles = ["owner", "admin", "manager"];

async function getMembership(userId) {
  const [rows] = await db.execute(
    `SELECT restaurant_id, branch_id, role
     FROM restaurant_memberships
     WHERE user_id = ?
       AND status = 'active'
     ORDER BY id ASC
     LIMIT 1`,
    [userId]
  );

  return rows[0] || null;
}

function validateCustomer(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "Invalid customer data.";
  }

  const { customer_name } = data;

  if (
    typeof customer_name !== "string" ||
    !customer_name.trim() ||
    customer_name.trim().length > 150
  ) {
    return "Customer name is required (maximum 150 characters).";
  }

  const fields = [
    ["phone", 30],
    ["email", 150],
    ["gst_number", 20],
    ["address", 10000],
    ["city", 100],
    ["state", 100],
    ["postal_code", 20],
    ["notes", 10000],
  ];

  for (const [field, maxLength] of fields) {
    const value = data[field];

    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "string" || value.length > maxLength)
    ) {
      return `${field} must be text with a maximum length of ${maxLength} characters.`;
    }
  }

  if (
    data.email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())
  ) {
    return "Please enter a valid email address.";
  }

  if (
    data.customer_type !== undefined &&
    !["INDIVIDUAL", "BUSINESS"].includes(data.customer_type)
  ) {
    return "Customer type must be INDIVIDUAL or BUSINESS.";
  }

  if (
    data.opening_balance !== undefined &&
    (!Number.isFinite(Number(data.opening_balance)) ||
      Number(data.opening_balance) < 0)
  ) {
    return "Opening balance must be a non-negative number.";
  }

  return null;
}

// GET /api/customers
exports.getCustomers = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const [customers] = await db.execute(
      `SELECT
         c.*,
         COUNT(
           DISTINCT CASE
             WHEN o.order_status <> 'CANCELLED' THEN o.id
           END
         ) AS total_orders,
         COALESCE(
           SUM(
             CASE
               WHEN o.order_status <> 'CANCELLED'
               THEN o.balance_due
               ELSE 0
             END
           ),
           0
         ) AS order_balance_due,
         (
           c.opening_balance +
           COALESCE(
             SUM(
               CASE
                 WHEN o.order_status <> 'CANCELLED'
                 THEN o.balance_due
                 ELSE 0
               END
             ),
             0
           )
         ) AS outstanding_balance
       FROM customers c
       LEFT JOIN orders o
         ON o.customer_id = c.id
        AND o.restaurant_id = c.restaurant_id
       WHERE c.restaurant_id = ?
       GROUP BY c.id
       ORDER BY c.customer_name ASC`,
      [membership.restaurant_id]
    );

    return res.json({
      success: true,
      count: customers.length,
      customers,
    });
  } catch (error) {
    console.error("Get customers error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load customers.",
    });
  }
};

// POST /api/customers
exports.createCustomer = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create customers.",
      });
    }

    const errorMessage = validateCustomer(req.body);

    if (errorMessage) {
      return res.status(400).json({
        success: false,
        message: errorMessage,
      });
    }

    const {
      customer_type,
      customer_name,
      phone,
      email,
      gst_number,
      address,
      city,
      state,
      postal_code,
      opening_balance,
      notes,
    } = req.body;

    const [result] = await db.execute(
      `INSERT INTO customers (
         restaurant_id,
         customer_type,
         customer_name,
         phone,
         email,
         gst_number,
         address,
         city,
         state,
         postal_code,
         opening_balance,
         notes
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        membership.restaurant_id,
        customer_type || "INDIVIDUAL",
        customer_name.trim(),
        phone?.trim() || null,
        email?.trim() || null,
        gst_number?.trim() || null,
        address?.trim() || null,
        city?.trim() || null,
        state?.trim() || null,
        postal_code?.trim() || null,
        Number(opening_balance ?? 0),
        notes?.trim() || null,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Customer created successfully.",
      customer_id: result.insertId,
    });
  } catch (error) {
    console.error("Create customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create customer.",
    });
  }
};

// PUT /api/customers/:id
// Updates customer details OR changes activation status.
exports.updateCustomer = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update customers.",
      });
    }

    const customerId = Number(req.params.id);

    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID.",
      });
    }

    const [existingRows] = await db.execute(
      `SELECT *
       FROM customers
       WHERE id = ?
         AND restaurant_id = ?
       LIMIT 1`,
      [customerId, membership.restaurant_id]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }

    const existing = existingRows[0];

    // Activate or deactivate customer.
    if (
      Object.keys(req.body).length === 1 &&
      Object.prototype.hasOwnProperty.call(req.body, "is_active")
    ) {
      const value = req.body.is_active;

      if (![0, 1, "0", "1", true, false].includes(value)) {
        return res.status(400).json({
          success: false,
          message: "is_active must be 1 or 0.",
        });
      }

      const isActive =
        value === 1 || value === "1" || value === true ? 1 : 0;

      await db.execute(
        `UPDATE customers
         SET is_active = ?
         WHERE id = ?
           AND restaurant_id = ?`,
        [isActive, customerId, membership.restaurant_id]
      );

      return res.json({
        success: true,
        message: isActive
          ? "Customer activated successfully."
          : "Customer deactivated successfully.",
      });
    }

    // Preserve existing values when fields are not submitted.
    const updated = {
      customer_type: req.body.customer_type ?? existing.customer_type,
      customer_name: req.body.customer_name ?? existing.customer_name,
      phone: req.body.phone ?? existing.phone ?? "",
      email: req.body.email ?? existing.email ?? "",
      gst_number: req.body.gst_number ?? existing.gst_number ?? "",
      address: req.body.address ?? existing.address ?? "",
      city: req.body.city ?? existing.city ?? "",
      state: req.body.state ?? existing.state ?? "",
      postal_code: req.body.postal_code ?? existing.postal_code ?? "",
      opening_balance:
        req.body.opening_balance ?? existing.opening_balance ?? 0,
      notes: req.body.notes ?? existing.notes ?? "",
    };

    const errorMessage = validateCustomer(updated);

    if (errorMessage) {
      return res.status(400).json({
        success: false,
        message: errorMessage,
      });
    }

    await db.execute(
      `UPDATE customers
       SET customer_type = ?,
           customer_name = ?,
           phone = ?,
           email = ?,
           gst_number = ?,
           address = ?,
           city = ?,
           state = ?,
           postal_code = ?,
           opening_balance = ?,
           notes = ?
       WHERE id = ?
         AND restaurant_id = ?`,
      [
        updated.customer_type,
        updated.customer_name.trim(),
        updated.phone?.trim() || null,
        updated.email?.trim() || null,
        updated.gst_number?.trim() || null,
        updated.address?.trim() || null,
        updated.city?.trim() || null,
        updated.state?.trim() || null,
        updated.postal_code?.trim() || null,
        Number(updated.opening_balance),
        updated.notes?.trim() || null,
        customerId,
        membership.restaurant_id,
      ]
    );

    return res.json({
      success: true,
      message: "Customer updated successfully.",
    });
  } catch (error) {
    console.error("Update customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update customer.",
    });
  }
};

// DELETE /api/customers/:id
// Normal DELETE = deactivate.
// DELETE ?permanent=true = permanently delete if no linked orders.
exports.deleteCustomer = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete customers.",
      });
    }

    const customerId = Number(req.params.id);

    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID.",
      });
    }

    const [customers] = await db.execute(
      `SELECT id
       FROM customers
       WHERE id = ?
         AND restaurant_id = ?
       LIMIT 1`,
      [customerId, membership.restaurant_id]
    );

    if (customers.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }

    // Permanent deletion.
    if (req.query.permanent === "true") {
      const [orders] = await db.execute(
        `SELECT COUNT(*) AS total
         FROM orders
         WHERE customer_id = ?
           AND restaurant_id = ?`,
        [customerId, membership.restaurant_id]
      );

      if (Number(orders[0].total) > 0) {
        return res.status(409).json({
          success: false,
          message:
            "This customer has linked orders and cannot be permanently deleted. Deactivate the customer instead.",
        });
      }

      await db.execute(
        `DELETE FROM customers
         WHERE id = ?
           AND restaurant_id = ?`,
        [customerId, membership.restaurant_id]
      );

      return res.json({
        success: true,
        message: "Customer permanently deleted.",
      });
    }

    // Normal delete means deactivate.
    await db.execute(
      `UPDATE customers
       SET is_active = 0
       WHERE id = ?
         AND restaurant_id = ?`,
      [customerId, membership.restaurant_id]
    );

    return res.json({
      success: true,
      message: "Customer deactivated successfully.",
    });
  } catch (error) {
    console.error("Delete customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete customer.",
    });
  }
};

// GET /api/customers/:id/orders
exports.getCustomerOrders = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "Active restaurant membership not found.",
      });
    }

    const customerId = Number(req.params.id);

    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID.",
      });
    }

    const [customers] = await db.execute(
      `SELECT
         id,
         customer_name,
         customer_type,
         phone,
         email,
         opening_balance,
         is_active
       FROM customers
       WHERE id = ?
         AND restaurant_id = ?
       LIMIT 1`,
      [customerId, membership.restaurant_id]
    );

    if (customers.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }

    const [orders] = await db.execute(
      `SELECT
         id,
         order_number,
         invoice_number,
         order_type,
         order_status,
         payment_status,
         subtotal,
         discount_amount,
         tax_amount,
         grand_total,
         amount_paid,
         balance_due,
         placed_at,
         completed_at,
         created_at
       FROM orders
       WHERE customer_id = ?
         AND restaurant_id = ?
       ORDER BY created_at DESC`,
      [customerId, membership.restaurant_id]
    );

    const [balanceRows] = await db.execute(
      `SELECT
         COALESCE(SUM(
           CASE
             WHEN order_status <> 'CANCELLED' THEN balance_due
             ELSE 0
           END
         ), 0) AS order_balance_due
       FROM orders
       WHERE customer_id = ?
         AND restaurant_id = ?`,
      [customerId, membership.restaurant_id]
    );

    const customer = {
      ...customers[0],
      outstanding_balance:
        Number(customers[0].opening_balance || 0) +
        Number(balanceRows[0].order_balance_due || 0),
    };

    return res.json({
      success: true,
      customer,
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.error("Get customer orders error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load customer order history.",
    });
  }
};

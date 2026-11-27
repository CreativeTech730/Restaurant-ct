
const { sql, getPool } = require("../config/sqlServer");

const adminRoles = ["owner", "admin", "manager"];

async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1) restaurant_id, branch_id, role
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY id ASC
    `);

  return result.recordset[0] || null;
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
    ["notes", 10000]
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
        message: "Active restaurant membership not found."
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
          c.*,
          COALESCE(order_totals.total_orders, 0) AS total_orders,
          COALESCE(order_totals.order_balance_due, 0) AS order_balance_due,
          c.opening_balance +
            COALESCE(order_totals.order_balance_due, 0) AS outstanding_balance
        FROM customers c
        LEFT JOIN (
          SELECT
            customer_id,
            restaurant_id,
            COUNT(DISTINCT CASE
              WHEN order_status <> 'CANCELLED' THEN id
            END) AS total_orders,
            SUM(CASE
              WHEN order_status <> 'CANCELLED' THEN balance_due
              ELSE 0
            END) AS order_balance_due
          FROM orders
          GROUP BY customer_id, restaurant_id
        ) order_totals
          ON order_totals.customer_id = c.id
         AND order_totals.restaurant_id = c.restaurant_id
        WHERE c.restaurant_id = @restaurantId
        ORDER BY c.customer_name ASC
      `);

    const customers = result.recordset;

    return res.json({
      success: true,
      count: customers.length,
      customers
    });
  } catch (error) {
    console.error("Get customers error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load customers."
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
        message: "Active restaurant membership not found."
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create customers."
      });
    }

    const errorMessage = validateCustomer(req.body);

    if (errorMessage) {
      return res.status(400).json({
        success: false,
        message: errorMessage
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
      notes
    } = req.body;

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("customerType", sql.NVarChar(20), customer_type || "INDIVIDUAL")
      .input("customerName", sql.NVarChar(150), customer_name.trim())
      .input("phone", sql.NVarChar(30), phone?.trim() || null)
      .input("email", sql.NVarChar(150), email?.trim() || null)
      .input("gstNumber", sql.NVarChar(20), gst_number?.trim() || null)
      .input("address", sql.NVarChar(sql.MAX), address?.trim() || null)
      .input("city", sql.NVarChar(100), city?.trim() || null)
      .input("state", sql.NVarChar(100), state?.trim() || null)
      .input("postalCode", sql.NVarChar(20), postal_code?.trim() || null)
      .input("openingBalance", sql.Decimal(18, 2), Number(opening_balance ?? 0))
      .input("notes", sql.NVarChar(sql.MAX), notes?.trim() || null)
      .query(`
        INSERT INTO customers (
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
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId,
          @customerType,
          @customerName,
          @phone,
          @email,
          @gstNumber,
          @address,
          @city,
          @state,
          @postalCode,
          @openingBalance,
          @notes
        )
      `);

    return res.status(201).json({
      success: true,
      message: "Customer created successfully.",
      customer_id: result.recordset[0].id
    });
  } catch (error) {
    console.error("Create customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create customer."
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
        message: "Active restaurant membership not found."
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update customers."
      });
    }

    const customerId = Number(req.params.id);

    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID."
      });
    }

    const pool = await getPool();

    const existingResult = await pool.request()
      .input("customerId", sql.BigInt, customerId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) *
        FROM customers
        WHERE id = @customerId
          AND restaurant_id = @restaurantId
      `);

    if (existingResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    const existing = existingResult.recordset[0];

    // Activate or deactivate customer.
    if (
      Object.keys(req.body).length === 1 &&
      Object.prototype.hasOwnProperty.call(req.body, "is_active")
    ) {
      const value = req.body.is_active;

      if (![0, 1, "0", "1", true, false].includes(value)) {
        return res.status(400).json({
          success: false,
          message: "is_active must be 1 or 0."
        });
      }

      const isActive =
        value === 1 || value === "1" || value === true ? 1 : 0;

      await pool.request()
        .input("isActive", sql.Bit, isActive)
        .input("customerId", sql.BigInt, customerId)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          UPDATE customers
          SET is_active = @isActive
          WHERE id = @customerId
            AND restaurant_id = @restaurantId
        `);

      return res.json({
        success: true,
        message: isActive
          ? "Customer activated successfully."
          : "Customer deactivated successfully."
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
      notes: req.body.notes ?? existing.notes ?? ""
    };

    const errorMessage = validateCustomer(updated);

    if (errorMessage) {
      return res.status(400).json({
        success: false,
        message: errorMessage
      });
    }

    await pool.request()
      .input("customerType", sql.NVarChar(20), updated.customer_type)
      .input("customerName", sql.NVarChar(150), updated.customer_name.trim())
      .input("phone", sql.NVarChar(30), updated.phone?.trim() || null)
      .input("email", sql.NVarChar(150), updated.email?.trim() || null)
      .input("gstNumber", sql.NVarChar(20), updated.gst_number?.trim() || null)
      .input("address", sql.NVarChar(sql.MAX), updated.address?.trim() || null)
      .input("city", sql.NVarChar(100), updated.city?.trim() || null)
      .input("state", sql.NVarChar(100), updated.state?.trim() || null)
      .input("postalCode", sql.NVarChar(20), updated.postal_code?.trim() || null)
      .input("openingBalance", sql.Decimal(18, 2), Number(updated.opening_balance))
      .input("notes", sql.NVarChar(sql.MAX), updated.notes?.trim() || null)
      .input("customerId", sql.BigInt, customerId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE customers
        SET
          customer_type = @customerType,
          customer_name = @customerName,
          phone = @phone,
          email = @email,
          gst_number = @gstNumber,
          address = @address,
          city = @city,
          state = @state,
          postal_code = @postalCode,
          opening_balance = @openingBalance,
          notes = @notes
        WHERE id = @customerId
          AND restaurant_id = @restaurantId
      `);

    return res.json({
      success: true,
      message: "Customer updated successfully."
    });
  } catch (error) {
    console.error("Update customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update customer."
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
        message: "Active restaurant membership not found."
      });
    }

    if (!adminRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete customers."
      });
    }

    const customerId = Number(req.params.id);

    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID."
      });
    }

    const pool = await getPool();

    const customerResult = await pool.request()
      .input("customerId", sql.BigInt, customerId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id
        FROM customers
        WHERE id = @customerId
          AND restaurant_id = @restaurantId
      `);

    if (customerResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    // Permanent deletion.
    if (req.query.permanent === "true") {
      const ordersResult = await pool.request()
        .input("customerId", sql.BigInt, customerId)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          SELECT COUNT(*) AS total
          FROM orders
          WHERE customer_id = @customerId
            AND restaurant_id = @restaurantId
        `);

      if (Number(ordersResult.recordset[0].total) > 0) {
        return res.status(409).json({
          success: false,
          message:
            "This customer has linked orders and cannot be permanently deleted. Deactivate the customer instead."
        });
      }

      await pool.request()
        .input("customerId", sql.BigInt, customerId)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          DELETE FROM customers
          WHERE id = @customerId
            AND restaurant_id = @restaurantId
        `);

      return res.json({
        success: true,
        message: "Customer permanently deleted."
      });
    }

    // Normal delete means deactivate.
    await pool.request()
      .input("customerId", sql.BigInt, customerId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE customers
        SET is_active = 0
        WHERE id = @customerId
          AND restaurant_id = @restaurantId
      `);

    return res.json({
      success: true,
      message: "Customer deactivated successfully."
    });
  } catch (error) {
    console.error("Delete customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete customer."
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
        message: "Active restaurant membership not found."
      });
    }

    const customerId = Number(req.params.id);

    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID."
      });
    }

    const pool = await getPool();

    const customerResult = await pool.request()
      .input("customerId", sql.BigInt, customerId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1)
          id,
          customer_name,
          customer_type,
          phone,
          email,
          opening_balance,
          is_active
        FROM customers
        WHERE id = @customerId
          AND restaurant_id = @restaurantId
      `);

    if (customerResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found."
      });
    }

    const ordersResult = await pool.request()
      .input("customerId", sql.BigInt, customerId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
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
        WHERE customer_id = @customerId
          AND restaurant_id = @restaurantId
        ORDER BY created_at DESC
      `);

    const balanceResult = await pool.request()
      .input("customerId", sql.BigInt, customerId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT
          COALESCE(SUM(
            CASE
              WHEN order_status <> 'CANCELLED' THEN balance_due
              ELSE 0
            END
          ), 0) AS order_balance_due
        FROM orders
        WHERE customer_id = @customerId
          AND restaurant_id = @restaurantId
      `);

    const customerRow = customerResult.recordset[0];
    const orders = ordersResult.recordset;
    const balanceRow = balanceResult.recordset[0];

    const customer = {
      ...customerRow,
      outstanding_balance:
        Number(customerRow.opening_balance || 0) +
        Number(balanceRow.order_balance_due || 0)
    };

    return res.json({
      success: true,
      customer,
      count: orders.length,
      orders
    });
  } catch (error) {
    console.error("Get customer orders error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load customer order history."
    });
  }
};

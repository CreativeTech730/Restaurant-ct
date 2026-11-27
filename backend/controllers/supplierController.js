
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

function validateSupplier(data) {
  const { supplier_name } = data;

  if (
    typeof supplier_name !== "string" ||
    !supplier_name.trim() ||
    supplier_name.trim().length > 150
  ) {
    return "Supplier name is required (maximum 150 characters).";
  }

  const fields = [
    ["contact_person", 150],
    ["phone", 20],
    ["email", 150],
    ["gst_number", 20],
    ["city", 100],
    ["state", 100],
    ["postal_code", 15]
  ];

  for (const [field, maxLength] of fields) {
    const value = data[field];

    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "string" || value.length > maxLength)
    ) {
      return `${field} must be text with a maximum length of ${maxLength}.`;
    }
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

// GET /api/suppliers
exports.getSuppliers = async (req, res) => {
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
        SELECT *
        FROM suppliers
        WHERE restaurant_id = @restaurantId
        ORDER BY supplier_name ASC
      `);

    const suppliers = result.recordset;

    return res.json({
      success: true,
      count: suppliers.length,
      suppliers
    });
  } catch (error) {
    console.error("Get suppliers error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load suppliers."
    });
  }
};

// POST /api/suppliers
exports.createSupplier = async (req, res) => {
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
        message: "You do not have permission to create suppliers."
      });
    }

    const errorMessage = validateSupplier(req.body);

    if (errorMessage) {
      return res.status(400).json({
        success: false,
        message: errorMessage
      });
    }

    const {
      supplier_name,
      contact_person,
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
      .input("supplierName", sql.NVarChar(150), supplier_name.trim())
      .input("contactPerson", sql.NVarChar(150), contact_person?.trim() || null)
      .input("phone", sql.NVarChar(20), phone?.trim() || null)
      .input("email", sql.NVarChar(150), email?.trim() || null)
      .input("gstNumber", sql.NVarChar(20), gst_number?.trim() || null)
      .input("address", sql.NVarChar(sql.MAX), address?.trim() || null)
      .input("city", sql.NVarChar(100), city?.trim() || null)
      .input("state", sql.NVarChar(100), state?.trim() || null)
      .input("postalCode", sql.NVarChar(15), postal_code?.trim() || null)
      .input("openingBalance", sql.Decimal(18, 2), Number(opening_balance ?? 0))
      .input("notes", sql.NVarChar(sql.MAX), notes?.trim() || null)
      .query(`
        INSERT INTO suppliers (
          restaurant_id,
          supplier_name,
          contact_person,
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
          @supplierName,
          @contactPerson,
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
      message: "Supplier created successfully.",
      supplier_id: result.recordset[0].id
    });
  } catch (error) {
    console.error("Create supplier error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create supplier."
    });
  }
};

// PUT /api/suppliers/:id
exports.updateSupplier = async (req, res) => {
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
        message: "You do not have permission to update suppliers."
      });
    }

    const supplierId = Number(req.params.id);

    if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid supplier ID."
      });
    }

    const errorMessage = validateSupplier(req.body);

    if (errorMessage) {
      return res.status(400).json({
        success: false,
        message: errorMessage
      });
    }

    const {
      supplier_name,
      contact_person,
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
      .input("supplierName", sql.NVarChar(150), supplier_name.trim())
      .input("contactPerson", sql.NVarChar(150), contact_person?.trim() || null)
      .input("phone", sql.NVarChar(20), phone?.trim() || null)
      .input("email", sql.NVarChar(150), email?.trim() || null)
      .input("gstNumber", sql.NVarChar(20), gst_number?.trim() || null)
      .input("address", sql.NVarChar(sql.MAX), address?.trim() || null)
      .input("city", sql.NVarChar(100), city?.trim() || null)
      .input("state", sql.NVarChar(100), state?.trim() || null)
      .input("postalCode", sql.NVarChar(15), postal_code?.trim() || null)
      .input("openingBalance", sql.Decimal(18, 2), Number(opening_balance ?? 0))
      .input("notes", sql.NVarChar(sql.MAX), notes?.trim() || null)
      .input("supplierId", sql.BigInt, supplierId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE suppliers
        SET
          supplier_name = @supplierName,
          contact_person = @contactPerson,
          phone = @phone,
          email = @email,
          gst_number = @gstNumber,
          address = @address,
          city = @city,
          state = @state,
          postal_code = @postalCode,
          opening_balance = @openingBalance,
          notes = @notes
        OUTPUT INSERTED.id
        WHERE id = @supplierId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Active supplier not found."
      });
    }

    return res.json({
      success: true,
      message: "Supplier updated successfully."
    });
  } catch (error) {
    console.error("Update supplier error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update supplier."
    });
  }
};

// DELETE /api/suppliers/:id
// Soft deactivation; supplier history is preserved.
exports.deleteSupplier = async (req, res) => {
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
        message: "You do not have permission to deactivate suppliers."
      });
    }

    const supplierId = Number(req.params.id);

    if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid supplier ID."
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("supplierId", sql.BigInt, supplierId)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE suppliers
        SET is_active = 0
        OUTPUT INSERTED.id
        WHERE id = @supplierId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Active supplier not found."
      });
    }

    return res.json({
      success: true,
      message: "Supplier deactivated successfully."
    });
  } catch (error) {
    console.error("Deactivate supplier error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to deactivate supplier."
    });
  }
};

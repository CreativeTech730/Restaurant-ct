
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

    const [suppliers] = await db.execute(
      `SELECT *
       FROM suppliers
       WHERE restaurant_id = ?
       ORDER BY supplier_name ASC`,
      [membership.restaurant_id]
    );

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

    const [result] = await db.execute(
      `INSERT INTO suppliers (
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
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        membership.restaurant_id,
        supplier_name.trim(),
        contact_person?.trim() || null,
        phone?.trim() || null,
        email?.trim() || null,
        gst_number?.trim() || null,
        address?.trim() || null,
        city?.trim() || null,
        state?.trim() || null,
        postal_code?.trim() || null,
        Number(opening_balance ?? 0),
        notes?.trim() || null
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Supplier created successfully.",
      supplier_id: result.insertId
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

    const [result] = await db.execute(
      `UPDATE suppliers
       SET supplier_name = ?,
           contact_person = ?,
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
         AND restaurant_id = ?
         AND is_active = 1`,
      [
        supplier_name.trim(),
        contact_person?.trim() || null,
        phone?.trim() || null,
        email?.trim() || null,
        gst_number?.trim() || null,
        address?.trim() || null,
        city?.trim() || null,
        state?.trim() || null,
        postal_code?.trim() || null,
        Number(opening_balance ?? 0),
        notes?.trim() || null,
        supplierId,
        membership.restaurant_id
      ]
    );

    if (result.affectedRows === 0) {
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

    const [result] = await db.execute(
      `UPDATE suppliers
       SET is_active = 0
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1`,
      [supplierId, membership.restaurant_id]
    );

    if (result.affectedRows === 0) {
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

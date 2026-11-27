
const fs = require("fs");
const path = require("path");
const { sql, getPool } = require("../config/sqlServer");

// Helper: safely delete an uploaded file.
const deleteFile = (filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (error) {
    console.error("File deletion error:", error.message);
  }
};

// Get the logged-in user's restaurant profile.
exports.getProfile = async (req, res, next) => {
  try {
    const pool = await getPool();

    const result = await pool.request()
      .input("userId", sql.BigInt, req.user.userId)
      .query(`
        SELECT TOP (1)
          r.id,
          r.legal_name,
          r.display_name,
          r.slug,
          r.email,
          r.phone,
          r.gstin,
          r.logo_path,
          r.address_line1,
          r.address_line2,
          r.city,
          r.state,
          r.postal_code,
          r.website,
          r.country_code,
          r.currency_code,
          r.timezone,
          r.locale,

          r.bank_account_holder,
          r.bank_name,
          r.bank_account_number,
          r.bank_ifsc_code,
          r.bank_branch_name,

          r.upi_id,
          r.upi_payee_name,
          r.upi_enabled,

          r.show_bank_details_on_invoice,
          r.show_upi_qr_on_invoice

        FROM restaurant_memberships rm
        INNER JOIN restaurants r
          ON r.id = rm.restaurant_id
        WHERE rm.user_id = @userId
          AND rm.status = 'active'
          AND r.status IN ('trial', 'active')
        ORDER BY r.id ASC
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant found."
      });
    }

    return res.status(200).json({
      success: true,
      restaurant: result.recordset[0]
    });
  } catch (error) {
    next(error);
  }
};

// Update the logged-in user's restaurant profile.
exports.updateProfile = async (req, res, next) => {
  try {
    const allowedFields = [
      "legal_name",
      "display_name",
      "email",
      "phone",
      "gstin",
      "address_line1",
      "address_line2",
      "city",
      "state",
      "postal_code",
      "website",
      "country_code",
      "currency_code",
      "timezone",
      "locale",

      "bank_account_holder",
      "bank_name",
      "bank_account_number",
      "bank_ifsc_code",
      "bank_branch_name",

      "upi_id",
      "upi_payee_name",
      "upi_enabled",

      "show_bank_details_on_invoice",
      "show_upi_qr_on_invoice"
    ];

    const updates = {};

    const booleanFields = [
      "upi_enabled",
      "show_bank_details_on_invoice",
      "show_upi_qr_on_invoice"
    ];

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        let value = req.body[field];

        // GSTIN validation.
        if (field === "gstin" && value) {
          value = String(value).trim().toUpperCase();

          const gstinPattern =
            /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

          if (!gstinPattern.test(value)) {
            return res.status(400).json({
              success: false,
              message: "Please enter a valid 15-character GSTIN."
            });
          }
        }

        // Normalize UPI ID.
        if (field === "upi_id" && value) {
          value = String(value).trim().toLowerCase();

          const upiPattern =
            /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/;

          if (!upiPattern.test(value)) {
            return res.status(400).json({
              success: false,
              message: "Please enter a valid UPI ID."
            });
          }
        }

        // Normalize IFSC code.
        if (field === "bank_ifsc_code" && value) {
          value = String(value).trim().toUpperCase();

          const ifscPattern = /^[A-Z]{4}0[A-Z0-9]{6}$/;

          if (!ifscPattern.test(value)) {
            return res.status(400).json({
              success: false,
              message: "Please enter a valid 11-character IFSC code."
            });
          }
        }

        // Normalize account number.
        if (field === "bank_account_number" && value) {
          value = String(value).trim();

          if (!/^[0-9]{6,30}$/.test(value)) {
            return res.status(400).json({
              success: false,
              message: "Please enter a valid bank account number."
            });
          }
        }

        // Normalize boolean database fields.
        if (booleanFields.includes(field)) {
          if (
            value === true ||
            value === 1 ||
            value === "1" ||
            value === "true"
          ) {
            value = 1;
          } else if (
            value === false ||
            value === 0 ||
            value === "0" ||
            value === "false"
          ) {
            value = 0;
          } else {
            return res.status(400).json({
              success: false,
              message: `Invalid value for ${field}.`
            });
          }
        }

        // Trim text fields.
        if (
          typeof value === "string" &&
          !booleanFields.includes(field)
        ) {
          value = value.trim();
        }

        updates[field] = value === "" ? null : value;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid profile fields were provided."
      });
    }

    // Required restaurant names.
    if (
      updates.display_name !== undefined &&
      !updates.display_name
    ) {
      return res.status(400).json({
        success: false,
        message: "Restaurant display name is required."
      });
    }

    if (
      updates.legal_name !== undefined &&
      !updates.legal_name
    ) {
      return res.status(400).json({
        success: false,
        message: "Legal restaurant name is required."
      });
    }

    const pool = await getPool();

    const membershipResult = await pool.request()
      .input("userId", sql.BigInt, req.user.userId)
      .query(`
        SELECT TOP (1)
          r.id,
          rm.role
        FROM restaurant_memberships rm
        INNER JOIN restaurants r
          ON r.id = rm.restaurant_id
        WHERE rm.user_id = @userId
          AND rm.status = 'active'
          AND r.status IN ('trial', 'active')
        ORDER BY r.id ASC
      `);

    if (membershipResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant found."
      });
    }

    const membership = membershipResult.recordset[0];

    // Only owner and admin can update restaurant settings.
    if (!["owner", "admin"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update restaurant settings."
      });
    }

    // UPI must have an ID and payee name when enabled.
    if (
      updates.upi_enabled === 1 &&
      (
        (!updates.upi_id && !updates.upi_payee_name)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Please configure the UPI ID and payee name before enabling UPI."
      });
    }

    const request = pool.request();
    request.input("restaurantId", sql.BigInt, membership.id);

    const fields = Object.keys(updates);

    const setClause = fields.map((field, index) => {
      if (booleanFields.includes(field)) {
        request.input(`value${index}`, sql.Bit, updates[field]);
      } else {
        request.input(`value${index}`, sql.NVarChar(sql.MAX), updates[field]);
      }

      return `[${field}] = @value${index}`;
    }).join(", ");

    await request.query(`
      UPDATE restaurants
      SET ${setClause}
      WHERE id = @restaurantId
    `);

    return res.status(200).json({
      success: true,
      message: "Restaurant profile updated successfully."
    });
  } catch (error) {
    next(error);
  }
};

// Upload restaurant logo.
exports.uploadLogo = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid logo image."
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("userId", sql.BigInt, userId)
      .query(`
        SELECT TOP (1)
          r.id,
          r.logo_path,
          rm.role
        FROM restaurant_memberships rm
        INNER JOIN restaurants r
          ON r.id = rm.restaurant_id
        WHERE rm.user_id = @userId
          AND rm.status = 'active'
          AND r.status IN ('trial', 'active')
        ORDER BY r.id ASC
      `);

    if (result.recordset.length === 0) {
      deleteFile(req.file.path);

      return res.status(404).json({
        success: false,
        message: "No active restaurant found."
      });
    }

    const membership = result.recordset[0];

    if (!["owner", "admin"].includes(membership.role)) {
      deleteFile(req.file.path);

      return res.status(403).json({
        success: false,
        message: "You do not have permission to upload a restaurant logo."
      });
    }

    // Generate the uploaded logo path.
    const logoPath = `/uploads/restaurant-logos/${req.file.filename}`;

    // Save the logo path in SQL Server.
    await pool.request()
      .input("logoPath", sql.NVarChar(500), logoPath)
      .input("restaurantId", sql.BigInt, membership.id)
      .query(`
        UPDATE restaurants
        SET logo_path = @logoPath
        WHERE id = @restaurantId
      `);

    // Delete the previous logo after successful database update.
    if (membership.logo_path) {
      const oldFilename = path.basename(membership.logo_path);

      const oldLogoPath = path.join(
        __dirname,
        "..",
        "uploads",
        "restaurant-logos",
        oldFilename
      );

      deleteFile(oldLogoPath);
    }

    return res.status(200).json({
      success: true,
      message: "Restaurant logo uploaded successfully.",
      logo_path: logoPath
    });
  } catch (error) {
    // Delete the newly uploaded file if the operation fails.
    if (req.file) {
      deleteFile(req.file.path);
    }

    next(error);
  }
};

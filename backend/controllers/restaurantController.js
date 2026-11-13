
const fs = require("fs");
const path = require("path");
const pool = require("../config/db");

// Helper: safely delete an uploaded file
const deleteFile = (filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (error) {
    console.error("File deletion error:", error.message);
  }
};

// Get the logged-in user's restaurant profile
exports.getProfile = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [rows] = await pool.execute(
      `SELECT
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
        r.locale
       FROM restaurant_memberships rm
       INNER JOIN restaurants r
         ON r.id = rm.restaurant_id
       WHERE rm.user_id = ?
         AND rm.status = 'active'
         AND r.status IN ('trial', 'active')
       ORDER BY r.id ASC
       LIMIT 1`,
      [userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant found."
      });
    }

    return res.status(200).json({
      success: true,
      restaurant: rows[0]
    });
  } catch (error) {
    next(error);
  }
};


// Update the logged-in user's restaurant profile
exports.updateProfile = async (req, res, next) => {
  try {
    const userId = req.user.userId;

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
      "locale"
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        let value = req.body[field];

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

        updates[field] = value === "" ? null : value;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid profile fields were provided."
      });
    }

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

    const [memberships] = await pool.execute(
      `SELECT r.id, rm.role
       FROM restaurant_memberships rm
       INNER JOIN restaurants r
         ON r.id = rm.restaurant_id
       WHERE rm.user_id = ?
         AND rm.status = 'active'
         AND r.status IN ('trial', 'active')
       ORDER BY r.id ASC
       LIMIT 1`,
      [userId]
    );

    if (memberships.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No active restaurant found."
      });
    }

    const membership = memberships[0];

    if (!["owner", "admin"].includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update restaurant settings."
      });
    }

    const restaurantId = membership.id;
    const fields = Object.keys(updates);

    const setClause = fields
      .map((field) => `\`${field}\` = ?`)
      .join(", ");

    const values = fields.map((field) => updates[field]);

    await pool.execute(
      `UPDATE restaurants
       SET ${setClause}
       WHERE id = ?`,
      [...values, restaurantId]
    );

    return res.status(200).json({
      success: true,
      message: "Restaurant profile updated successfully."
    });
  } catch (error) {
    next(error);
  }
};


// Upload restaurant logo
exports.uploadLogo = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid logo image."
      });
    }

    const [memberships] = await pool.execute(
      `SELECT r.id, r.logo_path, rm.role
       FROM restaurant_memberships rm
       INNER JOIN restaurants r
         ON r.id = rm.restaurant_id
       WHERE rm.user_id = ?
         AND rm.status = 'active'
         AND r.status IN ('trial', 'active')
       ORDER BY r.id ASC
       LIMIT 1`,
      [userId]
    );

    if (memberships.length === 0) {
      deleteFile(req.file.path);

      return res.status(404).json({
        success: false,
        message: "No active restaurant found."
      });
    }

    const membership = memberships[0];

    if (!["owner", "admin"].includes(membership.role)) {
      deleteFile(req.file.path);

      return res.status(403).json({
        success: false,
        message: "You do not have permission to upload a restaurant logo."
      });
    }

    // Generate the uploaded logo path
    const logoPath = `/uploads/restaurant-logos/${req.file.filename}`;

    // Save the logo path in the restaurants table
    await pool.execute(
      `UPDATE restaurants
       SET logo_path = ?
       WHERE id = ?`,
      [logoPath, membership.id]
    );

    // Delete the previous logo after successful database update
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
    // Delete the newly uploaded file if the operation fails
    if (req.file) {
      deleteFile(req.file.path);
    }

    next(error);
  }
};

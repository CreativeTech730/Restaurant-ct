
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const pool = require("../config/db");
const { sendEmail } = require("../services/emailService");

function createSlug(value) {
  const base = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return `${base}-${crypto.randomBytes(3).toString("hex")}`;
}

function createToken(userId) {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

function setAuthCookie(res, token) {
  res.cookie("accessToken", token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    maxAge: 60 * 60 * 1000,
    path: "/",
  });
}

// REGISTER RESTAURANT OWNER
exports.register = async (req, res) => {
  const { name, email, phone, password, restaurantName } = req.body;

  if (!name || !email || !password || !restaurantName) {
    return res.status(400).json({
      success: false,
      message: "Name, email, password and restaurant name are required.",
    });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid email address.",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      success: false,
      message: "Password must contain at least 8 characters.",
    });
  }

  if (name.length > 150 || restaurantName.length > 190) {
    return res.status(400).json({
      success: false,
      message: "Name or restaurant name is too long.",
    });
  }

  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existingUsers] = await connection.execute(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email.trim().toLowerCase()]
    );

    if (existingUsers.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [userResult] = await connection.execute(
      `INSERT INTO users (name, email, phone, password_hash)
       VALUES (?, ?, ?, ?)`,
      [
        name.trim(),
        email.trim().toLowerCase(),
        phone ? phone.trim() : null,
        passwordHash,
      ]
    );

    const slug = createSlug(restaurantName);

    const [restaurantResult] = await connection.execute(
      `INSERT INTO restaurants
       (legal_name, display_name, slug, email, phone)
       VALUES (?, ?, ?, ?, ?)`,
      [
        restaurantName.trim(),
        restaurantName.trim(),
        slug,
        email.trim().toLowerCase(),
        phone ? phone.trim() : null,
      ]
    );

    await connection.execute(
      `INSERT INTO restaurant_memberships
       (restaurant_id, user_id, role, status)
       VALUES (?, ?, 'owner', 'active')`,
      [restaurantResult.insertId, userResult.insertId]
    );

    await connection.commit();

    const token = createToken(userResult.insertId);
    setAuthCookie(res, token);

    return res.status(201).json({
      success: true,
      message: "Restaurant registered successfully.",
      user: {
        id: userResult.insertId,
        name: name.trim(),
        email: email.trim().toLowerCase(),
      },
      restaurant: {
        id: restaurantResult.insertId,
        name: restaurantName.trim(),
        slug,
      },
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Registration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to register restaurant. Please try again.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// LOGIN
exports.login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: "Email and password are required.",
    });
  }

  try {
    const [users] = await pool.execute(
      `SELECT id, name, email, password_hash, is_active
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const user = users[0];

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: "This account is inactive.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const [memberships] = await pool.execute(
      `SELECT
         rm.restaurant_id,
         rm.role,
         rm.branch_id,
         r.display_name AS restaurant_name,
         r.slug AS restaurant_slug
       FROM restaurant_memberships rm
       INNER JOIN restaurants r
         ON r.id = rm.restaurant_id
       WHERE rm.user_id = ?
         AND rm.status = 'active'
         AND r.status IN ('trial', 'active')
       ORDER BY rm.id ASC`,
      [user.id]
    );

    if (memberships.length === 0) {
      return res.status(403).json({
        success: false,
        message: "No active restaurant access is assigned to this account.",
      });
    }

    const token = createToken(user.id);
    setAuthCookie(res, token);

    return res.json({
      success: true,
      message: "Login successful.",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      memberships,
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to log in. Please try again.",
    });
  }
};

// CURRENT LOGGED-IN USER
exports.me = async (req, res) => {
  try {
    const [users] = await pool.execute(
      `SELECT id, name, email, phone
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const [memberships] = await pool.execute(
      `SELECT
         rm.restaurant_id,
         rm.role,
         rm.branch_id,
         r.display_name AS restaurant_name,
         r.slug AS restaurant_slug
       FROM restaurant_memberships rm
       INNER JOIN restaurants r
         ON r.id = rm.restaurant_id
       WHERE rm.user_id = ?
         AND rm.status = 'active'
         AND r.status IN ('trial', 'active')`,
      [req.user.userId]
    );

    return res.json({
      success: true,
      user: users[0],
      memberships,
    });
  } catch (error) {
    console.error("User lookup error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve account.",
    });
  }
};

// LOGOUT
exports.logout = (req, res) => {
  res.clearCookie("accessToken", {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    path: "/",
  });

  return res.json({
    success: true,
    message: "Logged out successfully.",
  });
};

// SEND PASSWORD RESET OTP
exports.checkResetEmail = async (req, res) => {
  const { email } = req.body;

  if (!email || !email.trim()) {
    return res.status(400).json({
      success: false,
      message: "Email address is required.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const [users] = await pool.execute(
      `SELECT id, email, name
       FROM users
       WHERE email = ? AND is_active = 1
       LIMIT 1`,
      [normalizedEmail]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: "This email is not registered.",
      });
    }

    const user = users[0];

    // Generate a secure 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    // Hash OTP before storing
    const otpHash = crypto
      .createHash("sha256")
      .update(otp)
      .digest("hex");

    // Remove previous OTPs for this user
    await pool.execute(
      `DELETE FROM password_reset_otps WHERE user_id = ?`,
      [user.id]
    );

    // Save OTP hash with 5-minute expiry
    const [insertResult] = await pool.execute(
      `INSERT INTO password_reset_otps
       (user_id, email, otp_hash, expires_at, attempts)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE), 0)`,
      [user.id, user.email, otpHash]
    );

    try {
      await sendEmail({
        to: user.email,
        subject: "Restaurant SaaS - Password Reset OTP",
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
            <h2 style="color: #16a34a;">Restaurant SaaS</h2>
            <p>Hello ${user.name || "User"},</p>
            <p>You requested to reset your password.</p>
            <p>Your verification code is:</p>
            <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; padding: 16px 0; color: #111827;">
              ${otp}
            </div>
            <p>This OTP expires in <strong>5 minutes</strong>.</p>
            <p>If you did not request this password reset, please ignore this email.</p>
            <hr />
            <p style="font-size: 12px; color: #6b7280;">
              This is an automated email. Please do not reply.
            </p>
          </div>
        `,
      });
    } catch (emailError) {
      await pool.execute(
        `DELETE FROM password_reset_otps WHERE id = ?`,
        [insertResult.insertId]
      );

      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message: "OTP sent successfully to your registered email.",
    });
  } catch (error) {
    console.error("Password reset OTP error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to send OTP. Please try again later.",
    });
  }
};

// VERIFY PASSWORD RESET OTP
exports.verifyResetOTP = async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({
      success: false,
      message: "Email and OTP are required.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedOTP = String(otp).trim();

  if (!/^\d{6}$/.test(normalizedOTP)) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid 6-digit OTP.",
    });
  }

  try {
    const [records] = await pool.execute(
      `SELECT id, user_id, otp_hash, expires_at, attempts, verified_at
       FROM password_reset_otps
       WHERE email = ?
       ORDER BY created_at DESC
       LIMIT 1`,
      [normalizedEmail]
    );

    if (records.length === 0) {
      return res.status(400).json({
        success: false,
        message: "OTP not found. Please request a new OTP.",
      });
    }

    const resetRecord = records[0];

    if (resetRecord.verified_at) {
      return res.status(400).json({
        success: false,
        message: "OTP has already been verified.",
      });
    }

    if (resetRecord.attempts >= 5) {
      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Please request a new OTP.",
      });
    }

    // Check expiry
    const [expiryCheck] = await pool.execute(
      `SELECT (expires_at <= NOW()) AS expired
       FROM password_reset_otps
       WHERE id = ?
       LIMIT 1`,
      [resetRecord.id]
    );

    if (expiryCheck[0].expired) {
      await pool.execute(
        `DELETE FROM password_reset_otps WHERE id = ?`,
        [resetRecord.id]
      );

      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please request a new OTP.",
      });
    }

    // Hash the submitted OTP
    const submittedHash = crypto
      .createHash("sha256")
      .update(normalizedOTP)
      .digest("hex");

    const storedHash = resetRecord.otp_hash;

    // Constant-time comparison
    const submittedBuffer = Buffer.from(submittedHash, "hex");
    const storedBuffer = Buffer.from(storedHash, "hex");

    const isMatch =
      submittedBuffer.length === storedBuffer.length &&
      crypto.timingSafeEqual(submittedBuffer, storedBuffer);

    if (!isMatch) {
      await pool.execute(
        `UPDATE password_reset_otps
         SET attempts = attempts + 1
         WHERE id = ?`,
        [resetRecord.id]
      );

      return res.status(400).json({
        success: false,
        message: "Incorrect OTP. Please try again.",
      });
    }

    // OTP verified successfully
    await pool.execute(
      `UPDATE password_reset_otps
       SET verified_at = NOW()
       WHERE id = ?`,
      [resetRecord.id]
    );

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully.",
    });
  } catch (error) {
    console.error("OTP verification error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to verify OTP. Please try again.",
    });
  }
};

// RESET PASSWORD
exports.resetPassword = async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return res.status(400).json({
      success: false,
      message: "Email, OTP and new password are required.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedOTP = String(otp).trim();

  if (!/^\d{6}$/.test(normalizedOTP)) {
    return res.status(400).json({
      success: false,
      message: "Invalid OTP format.",
    });
  }

  if (typeof newPassword !== "string" || newPassword.length < 8) {
    return res.status(400).json({
      success: false,
      message: "Password must contain at least 8 characters.",
    });
  }

  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Lock the OTP record while resetting the password
    const [records] = await connection.execute(
      `SELECT id, user_id, otp_hash, expires_at, attempts, verified_at
       FROM password_reset_otps
       WHERE email = ?
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [normalizedEmail]
    );

    if (records.length === 0) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Password reset session not found. Request a new OTP.",
      });
    }

    const resetRecord = records[0];

    // OTP must have been verified previously
    if (!resetRecord.verified_at) {
      await connection.rollback();

      return res.status(403).json({
        success: false,
        message: "Please verify your OTP before resetting your password.",
      });
    }

    // OTP must not have expired
    if (new Date(resetRecord.expires_at) <= new Date()) {
      await connection.execute(
        `DELETE FROM password_reset_otps
         WHERE id = ?`,
        [resetRecord.id]
      );

      await connection.commit();

      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please request a new OTP.",
      });
    }

    // Validate OTP again during password reset
    const submittedHash = crypto
      .createHash("sha256")
      .update(normalizedOTP)
      .digest("hex");

    const submittedBuffer = Buffer.from(submittedHash, "hex");
    const storedBuffer = Buffer.from(resetRecord.otp_hash, "hex");

    const isMatch =
      submittedBuffer.length === storedBuffer.length &&
      crypto.timingSafeEqual(submittedBuffer, storedBuffer);

    if (!isMatch) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "OTP verification failed. Please verify again.",
      });
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(newPassword, 12);

    // Update the user's password
    const [updateResult] = await connection.execute(
      `UPDATE users
       SET password_hash = ?
       WHERE id = ?
         AND is_active = 1`,
      [passwordHash, resetRecord.user_id]
    );

    if (updateResult.affectedRows === 0) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Unable to reset password for this account.",
      });
    }

    // Delete OTP so it cannot be reused
    await connection.execute(
      `DELETE FROM password_reset_otps
       WHERE id = ?`,
      [resetRecord.id]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: "Password reset successfully. You can now log in.",
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Password reset error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to reset password. Please try again.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};
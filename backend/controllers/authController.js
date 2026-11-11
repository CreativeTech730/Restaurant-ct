
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const pool = require("../config/db");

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
    path: "/"
  });
}

// REGISTER RESTAURANT OWNER
exports.register = async (req, res) => {
  const { name, email, phone, password, restaurantName } = req.body;

  if (!name || !email || !password || !restaurantName) {
    return res.status(400).json({
      success: false,
      message: "Name, email, password and restaurant name are required."
    });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid email address."
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      success: false,
      message: "Password must contain at least 8 characters."
    });
  }

  if (name.length > 150 || restaurantName.length > 190) {
    return res.status(400).json({
      success: false,
      message: "Name or restaurant name is too long."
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
        message: "An account with this email already exists."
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
        passwordHash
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
        phone ? phone.trim() : null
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
        email: email.trim().toLowerCase()
      },
      restaurant: {
        id: restaurantResult.insertId,
        name: restaurantName.trim(),
        slug
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Registration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to register restaurant. Please try again."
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
      message: "Email and password are required."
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
        message: "Invalid email or password."
      });
    }

    const user = users[0];

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: "This account is inactive."
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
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
        message: "No active restaurant access is assigned to this account."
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
        email: user.email
      },
      memberships
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to log in. Please try again."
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
        message: "User not found."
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
      memberships
    });
  } catch (error) {
    console.error("User lookup error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve account."
    });
  }
};

// LOGOUT
exports.logout = (req, res) => {
  res.clearCookie("accessToken", {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    path: "/"
  });

  return res.json({
    success: true,
    message: "Logged out successfully."
  });
};

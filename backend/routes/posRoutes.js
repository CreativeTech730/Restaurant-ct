
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getPosMenu,
  createOrder
} = require("../controllers/posController");

// All POS routes require authentication
router.use(authenticate);

// Load branch menu
router.get("/menu", getPosMenu);

// Create new order
router.post("/orders", createOrder);

module.exports = router;

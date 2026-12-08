
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getOrders,
  getOrderDetails,
  updateOrderStatus
} = require("../controllers/ordersController");

// All order routes require authentication.
router.use(authenticate);

// Get all orders.
router.get("/", getOrders);

// Get one order with its items and payments.
router.get("/:id", getOrderDetails);

// Update order status.
router.patch("/:id/status", updateOrderStatus);

module.exports = router;

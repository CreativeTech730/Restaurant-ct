const express = require("express");
const router = express.Router();

const {
  createRazorpayOrder,
  verifyRazorpayPayment,
  confirmTerminalPayment
} = require("../controllers/posPaymentController");

const {
  simulateCardPayment
} = require("../controllers/posPaymentSimulatorController");

// Razorpay online payments
router.post("/razorpay/order", createRazorpayOrder);
router.post("/razorpay/verify", verifyRazorpayPayment);

// Physical card machine
router.post("/terminal/confirm", confirmTerminalPayment);

// Local development simulator
router.post("/simulator/card", simulateCardPayment);

module.exports = router;

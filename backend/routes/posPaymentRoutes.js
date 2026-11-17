
const express = require("express");
const router = express.Router();

const {
  createRazorpayOrder,
  verifyRazorpayPayment,
  confirmTerminalPayment,
  confirmUpiPayment,
} = require("../controllers/posPaymentController");

const {
  simulateCardPayment,
} = require("../controllers/posPaymentSimulatorController");

// Razorpay online payments
router.post("/razorpay/order", createRazorpayOrder);
router.post("/razorpay/verify", verifyRazorpayPayment);

// Physical card machine
router.post("/terminal/confirm", confirmTerminalPayment);

// Manual UPI confirmation
router.post("/upi/confirm", confirmUpiPayment);

// Local development card simulator
router.post("/simulator/card", simulateCardPayment);

module.exports = router;

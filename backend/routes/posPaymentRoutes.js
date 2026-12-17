
const express = require("express");
const router = express.Router();

const {
  createRazorpayOrder,
  createRazorpayUpiOrder,
  verifyRazorpayPayment,
  confirmTerminalPayment,
  confirmUpiPayment,
} = require("../controllers/posPaymentController");

const {
  simulateUpiPayment,
} = require("../controllers/posPaymentSimulatorController");

const {
  simulateCardPayment,
} = require("../controllers/posPaymentSimulatorController");

// Razorpay Online Checkout
router.post("/razorpay/order", createRazorpayOrder);
router.post("/razorpay/verify", verifyRazorpayPayment);

// Independent Razorpay UPI
router.post("/razorpay/upi/order", createRazorpayUpiOrder);

// Physical card machine
router.post("/terminal/confirm", confirmTerminalPayment);

// Manual UPI confirmation
router.post("/upi/confirm", confirmUpiPayment);

// Development card simulator
router.post("/simulator/card", simulateCardPayment);

router.post("/simulator/upi", simulateUpiPayment);
module.exports = router;

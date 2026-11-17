
const express = require('express');
const router = express.Router();

const {
  createRazorpayOrder,
  verifyRazorpayPayment,
  confirmTerminalPayment
} = require('../controllers/posPaymentController');

router.post('/razorpay/order', createRazorpayOrder);
router.post('/razorpay/verify', verifyRazorpayPayment);
router.post('/terminal/confirm', confirmTerminalPayment);

module.exports = router;

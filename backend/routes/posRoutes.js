
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const posPaymentRoutes = require("./posPaymentRoutes");

const {
  getPosMenu,
  createOrder,
  getOrderInvoice
} = require("../controllers/posController");

// All POS routes require authentication
router.use(authenticate);

// Card payment routes
router.use("/payments", posPaymentRoutes);

// Load branch menu
router.get("/menu", getPosMenu);

// Create new order
router.post("/orders", createOrder);

// Load existing invoice
router.get("/orders/:orderId/invoice", getOrderInvoice);

module.exports = router;

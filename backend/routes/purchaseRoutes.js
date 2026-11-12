const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getPurchases,
  getPurchaseById,
  createPurchase,
  receivePurchase,
  addPurchasePayment,
  cancelPurchase
} = require("../controllers/purchaseController");

router.use(authenticate);

// Purchase management
router.get("/", getPurchases);
router.get("/:id", getPurchaseById);
router.post("/", createPurchase);

// Receive purchase and update inventory
router.post("/:id/receive", receivePurchase);

// Purchase payments
router.post("/:id/payments", addPurchasePayment);

// Cancel draft purchase
router.post("/:id/cancel", cancelPurchase);

module.exports = router;
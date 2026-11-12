
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getOrders,
  getOrderDetails,
  updateOrderStatus
} = require("../controllers/ordersController");

router.use(authenticate);

router.get("/", getOrders);
router.get("/:id", getOrderDetails);
router.patch("/:id/status", updateOrderStatus);

module.exports = router;

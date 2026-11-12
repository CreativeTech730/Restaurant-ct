
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerOrders
} = require("../controllers/customerController");

router.use(authenticate);

router.get("/", getCustomers);
router.post("/", createCustomer);

// Keep this route before the general /:id route.
router.get("/:id/orders", getCustomerOrders);

router.put("/:id", updateCustomer);
router.delete("/:id", deleteCustomer);

module.exports = router;


const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier
} = require("../controllers/supplierController");

router.use(authenticate);

router.get("/", getSuppliers);
router.post("/", createSupplier);
router.put("/:id", updateSupplier);
router.delete("/:id", deleteSupplier);

module.exports = router;

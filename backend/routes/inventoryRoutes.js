
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  getItems,
  createItem,
  addStock,
  getStock,
  getTransactions


} = require("../controllers/inventoryController");

// All inventory routes require authentication.
router.use(authenticate);

// Inventory category routes
router.get("/categories", getCategories);
router.post("/categories", createCategory);
router.put("/categories/:id", updateCategory);
router.delete("/categories/:id", deleteCategory);
router.get("/items", getItems);
router.post("/items", createItem);
router.post("/stock", addStock);
router.get("/stock", getStock);
router.get("/transactions", getTransactions);
module.exports = router;

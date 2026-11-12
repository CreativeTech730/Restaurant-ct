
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
  updateItem,
  deleteItem,
  addStock,
  getStock,
  updateBranchStock,
  deleteBranchStock,
  getTransactions,
} = require("../controllers/inventoryController");

// All inventory routes require authentication.
router.use(authenticate);

// Categories
router.get("/categories", getCategories);
router.post("/categories", createCategory);
router.put("/categories/:id", updateCategory);
router.delete("/categories/:id", deleteCategory);

// Inventory items
router.get("/items", getItems);
router.post("/items", createItem);
router.put("/items/:id", updateItem);
router.delete("/items/:id", deleteItem);

// Branch stock
router.post("/stock", addStock);
router.get("/stock", getStock);
router.put("/stock/:id", updateBranchStock);
router.delete("/stock/:id", deleteBranchStock);

// Transaction history
router.get("/transactions", getTransactions);

module.exports = router;

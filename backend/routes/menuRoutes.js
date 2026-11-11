
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  getMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem
} = require("../controllers/menuController");

// All menu routes require login
router.use(authenticate);

// Category routes
router.get("/categories", getCategories);
router.post("/categories", createCategory);
router.put("/categories/:id", updateCategory);
router.delete("/categories/:id", deleteCategory);

// Menu item routes
router.get("/items", getMenuItems);
router.post("/items", createMenuItem);
router.put("/items/:id", updateMenuItem);
router.delete("/items/:id", deleteMenuItem);

module.exports = router;

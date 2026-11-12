const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getTables,
  createTable,
  updateTable,
  updateTableStatus,
  deleteTable
} = require("../controllers/tablesController");

// All table routes require login
router.use(authenticate);

// Table management routes
router.get("/", getTables);
router.post("/", createTable);
router.put("/:id", updateTable);
router.patch("/:id/status", updateTableStatus);
router.delete("/:id", deleteTable);

module.exports = router;
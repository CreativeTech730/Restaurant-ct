
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getSalesReport
} = require("../controllers/reportsController");

router.use(authenticate);

router.get("/sales", getSalesReport);

module.exports = router;

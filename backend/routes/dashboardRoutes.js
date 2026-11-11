
const express = require("express");
const router = express.Router();

const { getOverview } = require("../controllers/dashboardController");
const authenticate = require("../middleware/authenticate");

router.get("/overview", authenticate, getOverview);

module.exports = router;

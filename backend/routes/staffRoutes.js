
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getStaff,
  createStaff,
  updateStaff,
  updateStaffStatus
} = require("../controllers/staffController");

router.use(authenticate);

router.get("/", getStaff);
router.post("/", createStaff);
router.put("/:id", updateStaff);
router.patch("/:id/status", updateStaffStatus);

module.exports = router;

const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getBranchSettings,
  updateBranchSettings
} = require("../controllers/branchSettingsController");

router.use(authenticate);

router.get("/:branchId", getBranchSettings);
router.put("/:branchId", updateBranchSettings);

module.exports = router;
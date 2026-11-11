const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getBranches,
  createBranch,
  updateBranch,
  updateBranchStatus
} = require("../controllers/branchController");

router.use(authenticate);

router.get("/", getBranches);
router.post("/", createBranch);
router.put("/:id", updateBranch);
router.patch("/:id/status", updateBranchStatus);

module.exports = router;
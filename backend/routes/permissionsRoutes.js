
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getPermissionsMatrix,
  updateRolePermissions,
} = require("../controllers/permissionsController");

router.use(authenticate);

router.get("/", getPermissionsMatrix);

router.put("/role", updateRolePermissions);

module.exports = router;

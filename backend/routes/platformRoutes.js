
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getPlatformConnections,
  savePlatformConnection,
  updatePlatformConnectionStatus
} = require("../controllers/platformConnectionController");

const {
  getPlatformMenuMappings,
  savePlatformMenuMapping,
  deletePlatformMenuMapping
} = require("../controllers/platformMenuMappingController");

// Authentication
router.use(authenticate);

// Platform connections
router.get("/connections", getPlatformConnections);
router.post("/connections", savePlatformConnection);
router.patch("/connections/:id/status", updatePlatformConnectionStatus);

// Platform menu mappings
router.get("/menu-mappings", getPlatformMenuMappings);
router.post("/menu-mappings", savePlatformMenuMapping);
router.delete("/menu-mappings/:id", deletePlatformMenuMapping);

module.exports = router;

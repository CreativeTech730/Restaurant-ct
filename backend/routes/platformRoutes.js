
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

// ======================================================
// PLATFORM CONNECTION CONTROLLER
// ======================================================

const {
  getPlatformConnections,
  savePlatformConnection,
  updatePlatformConnectionStatus,
} = require("../controllers/platformConnectionController");

// ======================================================
// PLATFORM MENU MAPPING CONTROLLER
// ======================================================

const {
  getPlatformMenuMappings,
  savePlatformMenuMapping,
  deletePlatformMenuMapping,
} = require("../controllers/platformMenuMappingController");

// ======================================================
// PLATFORM INCOMING ORDER CONTROLLER
// ======================================================

const {
  simulateIncomingPlatformOrder,
  getIncomingPlatformOrders,
  getIncomingPlatformOrderById,
  acceptIncomingPlatformOrder,
  rejectIncomingPlatformOrder,
} = require("../controllers/platformIncomingOrderController");

// ======================================================
// AUTHENTICATION
// ======================================================

router.use(authenticate);

// ======================================================
// PLATFORM CONNECTIONS
// ======================================================

// Get all platform connections
router.get(
  "/connections",
  getPlatformConnections
);

// Create or update platform connection
router.post(
  "/connections",
  savePlatformConnection
);

// Enable or disable platform connection
router.patch(
  "/connections/:id/status",
  updatePlatformConnectionStatus
);

// ======================================================
// PLATFORM MENU MAPPINGS
// ======================================================

// Get menu mappings
router.get(
  "/menu-mappings",
  getPlatformMenuMappings
);

// Create menu mapping
router.post(
  "/menu-mappings",
  savePlatformMenuMapping
);

// Delete menu mapping
router.delete(
  "/menu-mappings/:id",
  deletePlatformMenuMapping
);

// ======================================================
// INCOMING PLATFORM ORDERS
// ======================================================

// Simulate incoming Zomato / Swiggy order
router.post(
  "/incoming-orders/simulate",
  simulateIncomingPlatformOrder
);

// Get all incoming platform orders
router.get(
  "/incoming-orders",
  getIncomingPlatformOrders
);

// Get individual incoming order
router.get(
  "/incoming-orders/:id",
  getIncomingPlatformOrderById
);

// Accept incoming platform order
router.patch(
  "/incoming-orders/:id/accept",
  acceptIncomingPlatformOrder
);

// Reject incoming platform order
router.patch(
  "/incoming-orders/:id/reject",
  rejectIncomingPlatformOrder
);

// ======================================================
// EXPORT ROUTER
// ======================================================

module.exports = router;

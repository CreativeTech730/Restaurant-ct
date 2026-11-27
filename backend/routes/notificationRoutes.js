const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const notificationController = require("../controllers/notificationController");

router.use(authenticate);

router.get("/", notificationController.getNotifications);

router.patch("/read-all", notificationController.markAllAsRead);

router.patch("/:id/read", notificationController.markAsRead);

module.exports = router;
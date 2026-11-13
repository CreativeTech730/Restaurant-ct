
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const restaurantLogoUpload = require("../middleware/restaurantLogoUpload");

const {
  getProfile,
  updateProfile,
  uploadLogo
} = require("../controllers/restaurantController");

router.get("/profile", authenticate, getProfile);
router.put("/profile", authenticate, updateProfile);

router.post(
  "/profile/logo",
  authenticate,
  restaurantLogoUpload.single("logo"),
  uploadLogo
);

module.exports = router;

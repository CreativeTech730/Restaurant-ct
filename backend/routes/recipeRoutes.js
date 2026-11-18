
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");

const {
  getRecipes,
  saveRecipe,
  deleteRecipe,
} = require("../controllers/recipeController");

router.use(authenticate);

router.get("/", getRecipes);

router.put("/:menuItemId", saveRecipe);

router.delete("/:menuItemId", deleteRecipe);

module.exports = router;

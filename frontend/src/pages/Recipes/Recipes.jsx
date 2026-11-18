
import { useEffect, useState } from "react";
import api from "../../services/api";
import "./Recipes.css";

export default function Recipes() {
  const [menuItems, setMenuItems] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [recipes, setRecipes] = useState([]);

  const [selectedMenu, setSelectedMenu] = useState("");
  const [ingredients, setIngredients] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [menuResponse, inventoryResponse, recipeResponse] =
        await Promise.all([
          api.get("/menu/items"),
          api.get("/inventory/items"),
          api.get("/recipes"),
        ]);

      const menus =
        menuResponse.data.items ||
        menuResponse.data.menuItems ||
        [];

      const stockItems =
        inventoryResponse.data.items ||
        inventoryResponse.data.inventoryItems ||
        [];

      setMenuItems(menus);
      setInventoryItems(stockItems);
      setRecipes(recipeResponse.data.recipes || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load recipe information."
      );
    } finally {
      setLoading(false);
    }
  }

  function selectMenuItem(menuId) {
    setSelectedMenu(menuId);
    setMessage("");
    setError("");

    const existing = recipes.find(
      recipe =>
        String(recipe.menu_item_id) === String(menuId)
    );

    setIngredients(
      existing
        ? existing.ingredients.map(item => ({
            inventory_item_id: String(item.inventory_item_id),
            quantity_required: String(item.quantity_required),
            unit: item.unit,
            notes: item.notes || "",
          }))
        : []
    );
  }

  function addIngredient() {
    setIngredients(previous => [
      ...previous,
      {
        inventory_item_id: "",
        quantity_required: "1",
        unit: "",
        notes: "",
      },
    ]);
  }

  function updateIngredient(index, field, value) {
    setIngredients(previous =>
      previous.map((item, i) => {
        if (i !== index) return item;

        const updated = { ...item, [field]: value };

        if (field === "inventory_item_id") {
          const selected = inventoryItems.find(
            stock => String(stock.id) === String(value)
          );

          updated.unit = selected?.unit || "";
        }

        return updated;
      })
    );
  }

  function removeIngredient(index) {
    setIngredients(previous =>
      previous.filter((_, i) => i !== index)
    );
  }

  async function saveRecipe() {
    if (!selectedMenu) {
      setError("Please select a menu item.");
      return;
    }

    if (!ingredients.length) {
      setError("Add at least one ingredient.");
      return;
    }

    const invalid = ingredients.some(item =>
      !item.inventory_item_id ||
      !item.unit ||
      !Number.isFinite(Number(item.quantity_required)) ||
      Number(item.quantity_required) <= 0
    );

    if (invalid) {
      setError("Please enter valid ingredient quantities.");
      return;
    }

    const ids = ingredients.map(
      item => item.inventory_item_id
    );

    if (new Set(ids).size !== ids.length) {
      setError("An ingredient cannot be added twice.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await api.put(`/recipes/${selectedMenu}`, {
        ingredients: ingredients.map(item => ({
          inventory_item_id: Number(item.inventory_item_id),
          quantity_required: Number(item.quantity_required),
          unit: item.unit,
          notes: item.notes,
        })),
      });

      setMessage("Recipe saved successfully.");
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to save recipe."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecipe() {
    if (!selectedMenu) return;

    if (!window.confirm("Remove this recipe?")) return;

    try {
      await api.delete(`/recipes/${selectedMenu}`);

      setIngredients([]);
      setMessage("Recipe removed successfully.");
      setError("");

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to remove recipe."
      );
    }
  }

  const selectedMenuName = menuItems.find(
    item => String(item.id) === String(selectedMenu)
  )?.item_name;

  return (
    <div className="recipes-page">
      <div className="recipes-header">
        <div>
          <h1>Recipe Management</h1>
          <p>
            Connect your restaurant menu items with
            inventory ingredients.
          </p>
        </div>
      </div>

      {error && (
        <div className="recipe-alert error">
          {error}
        </div>
      )}

      {message && (
        <div className="recipe-alert success">
          {message}
        </div>
      )}

      {loading ? (
        <div className="recipe-loading">
          Loading recipes...
        </div>
      ) : (
        <div className="recipe-card">
          <div className="recipe-field">
            <label>Select Menu Item</label>

            <select
              value={selectedMenu}
              onChange={e => selectMenuItem(e.target.value)}
            >
              <option value="">Choose menu item</option>

              {menuItems.map(item => (
                <option key={item.id} value={item.id}>
                  {item.item_name}
                </option>
              ))}
            </select>
          </div>

          {selectedMenu && (
            <>
              <div className="recipe-section-header">
                <div>
                  <h2>{selectedMenuName}</h2>
                  <p>Ingredients required per serving</p>
                </div>

                <button
                  type="button"
                  onClick={addIngredient}
                  className="recipe-add-button"
                >
                  + Add Ingredient
                </button>
              </div>

              {ingredients.length === 0 ? (
                <div className="recipe-empty">
                  No ingredients added yet.
                </div>
              ) : (
                <div className="recipe-table-wrapper">
                  <table className="recipe-table">
                    <thead>
                      <tr>
                        <th>Ingredient</th>
                        <th>Quantity</th>
                        <th>Unit</th>
                        <th>Notes</th>
                        <th>Action</th>
                      </tr>
                    </thead>

                    <tbody>
                      {ingredients.map((ingredient, index) => (
                        <tr key={index}>
                          <td>
                            <select
                              value={ingredient.inventory_item_id}
                              onChange={e =>
                                updateIngredient(
                                  index,
                                  "inventory_item_id",
                                  e.target.value
                                )
                              }
                            >
                              <option value="">
                                Select ingredient
                              </option>

                              {inventoryItems.map(stock => (
                                <option
                                  key={stock.id}
                                  value={stock.id}
                                >
                                  {stock.item_name}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td>
                            <input
                              type="number"
                              min="0.001"
                              step="0.001"
                              value={ingredient.quantity_required}
                              onChange={e =>
                                updateIngredient(
                                  index,
                                  "quantity_required",
                                  e.target.value
                                )
                              }
                            />
                          </td>

                          <td>
                            <select
                              value={ingredient.unit}
                              onChange={e =>
                                updateIngredient(
                                  index,
                                  "unit",
                                  e.target.value
                                )
                              }
                            >
                              <option value="">Unit</option>
                              <option value="kg">kg</option>
                              <option value="g">g</option>
                              <option value="litre">litre</option>
                              <option value="ml">ml</option>
                              <option value="pieces">pieces</option>
                            </select>
                          </td>

                          <td>
                            <input
                              value={ingredient.notes}
                              placeholder="Optional"
                              onChange={e =>
                                updateIngredient(
                                  index,
                                  "notes",
                                  e.target.value
                                )
                              }
                            />
                          </td>

                          <td>
                            <button
                              type="button"
                              className="recipe-remove-button"
                              onClick={() => removeIngredient(index)}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="recipe-actions">
                <button
                  type="button"
                  onClick={saveRecipe}
                  disabled={saving}
                  className="recipe-save-button"
                >
                  {saving ? "Saving..." : "Save Recipe"}
                </button>

                <button
                  type="button"
                  onClick={deleteRecipe}
                  className="recipe-delete-button"
                >
                  Remove Recipe
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

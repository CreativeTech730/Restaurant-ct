
import { useEffect, useMemo, useState } from "react";
import {
  Package,
  Plus,
  Search,
  RefreshCw,
  Boxes,
  AlertTriangle,
  Tags,
  X,
  Pencil,
  Power,
} from "lucide-react";

import api from "../../services/api";
import "./Inventory.css";

const emptyCategory = {
  category_name: "",
  description: "",
};

const emptyItem = {
  category_id: "",
  item_name: "",
  item_code: "",
  description: "",
  unit: "kg",
  minimum_stock: "0",
  purchase_price: "0",
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(Number(amount) || 0);

const getArray = (response, key) => {
  const value = response?.data?.[key];
  return Array.isArray(value) ? value : [];
};

export default function Inventory() {
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");

  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [stock, setStock] = useState([]);

  const [activeTab, setActiveTab] = useState("stock");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showItemModal, setShowItemModal] = useState(false);

  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [categoryForm, setCategoryForm] = useState(emptyCategory);
  const [itemForm, setItemForm] = useState(emptyItem);

  const loadBranches = async () => {
    try {
      const response = await api.get("/branches");
      const activeBranches = getArray(response, "branches").filter(
        (branch) => Boolean(Number(branch.is_active))
      );

      setBranches(activeBranches);

      if (activeBranches.length > 0) {
        setBranchId((current) =>
          current &&
          activeBranches.some((branch) => String(branch.id) === String(current))
            ? current
            : String(activeBranches[0].id)
        );
      } else {
        setBranchId("");
        setStock([]);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load branches.");
    }
  };

  const loadInventory = async (selectedBranchId = branchId) => {
    setLoading(true);
    setError("");

    try {
      const requests = [
        api.get("/inventory/categories"),
        api.get("/inventory/items"),
      ];

      if (selectedBranchId) {
        requests.push(
          api.get("/inventory/stock", {
            params: { branchId: selectedBranchId },
          })
        );
      }

      const responses = await Promise.all(requests);

      setCategories(getArray(responses[0], "categories"));
      setItems(getArray(responses[1], "items"));
      setStock(
        selectedBranchId ? getArray(responses[2], "stock") : []
      );
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load inventory information."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
  }, []);

  useEffect(() => {
    if (branchId) {
      loadInventory(branchId);
    } else if (branches.length === 0) {
      setLoading(false);
    }
  }, [branchId]);

  const filteredStock = useMemo(() => {
    const term = search.trim().toLowerCase();

    return stock.filter((item) =>
      [
        item.item_name,
        item.item_code,
        item.category_name,
      ].some((value) => String(value || "").toLowerCase().includes(term))
    );
  }, [stock, search]);

  const activeCategories = categories.filter(
    (category) => Number(category.is_active) === 1
  );

  const lowStockCount = stock.filter(
    (item) => Number(item.is_low_stock) === 1
  ).length;

  const openCategoryModal = (category = null) => {
    setError("");
    setEditingCategoryId(category?.id || null);
    setCategoryForm(
      category
        ? {
            category_name: category.category_name || "",
            description: category.description || "",
          }
        : emptyCategory
    );
    setShowCategoryModal(true);
  };

  const saveCategory = async (event) => {
    event.preventDefault();

    if (!categoryForm.category_name.trim()) {
      setError("Category name is required.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        category_name: categoryForm.category_name.trim(),
        description: categoryForm.description.trim(),
      };

      if (editingCategoryId) {
        await api.put(`/inventory/categories/${editingCategoryId}`, payload);
        setSuccess("Category updated successfully.");
      } else {
        await api.post("/inventory/categories", payload);
        setSuccess("Category created successfully.");
      }

      setShowCategoryModal(false);
      setEditingCategoryId(null);
      setCategoryForm(emptyCategory);
      await loadInventory();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save category.");
    } finally {
      setSaving(false);
    }
  };

  const deactivateCategory = async (category) => {
    if (
      !window.confirm(
        `Are you sure you want to deactivate ${category.category_name}?`
      )
    ) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      await api.delete(`/inventory/categories/${category.id}`);

      setSuccess("Category deactivated successfully.");
      await loadInventory();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to deactivate category.");
    }
  };

  const saveItem = async (event) => {
    event.preventDefault();

    if (!itemForm.item_name.trim() || !itemForm.unit.trim()) {
      setError("Item name and measurement unit are required.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await api.post("/inventory/items", {
        ...itemForm,
        category_id: itemForm.category_id || null,
        item_name: itemForm.item_name.trim(),
        item_code: itemForm.item_code.trim(),
        description: itemForm.description.trim(),
        minimum_stock: Number(itemForm.minimum_stock),
        purchase_price: Number(itemForm.purchase_price),
      });

      setSuccess("Inventory item created successfully.");
      setShowItemModal(false);
      setItemForm(emptyItem);
      await loadInventory();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to create inventory item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="inventory-page">
      <div className="inventory-heading">
        <div>
          <span className="inventory-eyebrow">RESTAURANT MANAGEMENT</span>
          <h1>Inventory Management</h1>
          <p>Track ingredients, stock levels and inventory categories.</p>
        </div>

        <button
          className="inventory-primary-btn"
          onClick={() => {
            setError("");
            setItemForm(emptyItem);
            setShowItemModal(true);
          }}
        >
          <Plus size={18} />
          Add Inventory Item
        </button>
      </div>

      {success && (
        <div className="inventory-alert inventory-alert-success">
          {success}
          <button onClick={() => setSuccess("")} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {error && !showCategoryModal && !showItemModal && (
        <div className="inventory-alert inventory-alert-error">
          {error}
          <button onClick={() => setError("")} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="inventory-toolbar">
        <div className="inventory-branch-select">
          <label htmlFor="inventory-branch">Select Branch</label>
          <select
            id="inventory-branch"
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
          >
            {branches.length === 0 && (
              <option value="">No active branches</option>
            )}
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.branch_name}
              </option>
            ))}
          </select>
        </div>

        <button
          className="inventory-refresh-btn"
          onClick={() => loadInventory()}
          disabled={loading}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      <div className="inventory-stats-grid">
        <article className="inventory-stat-card">
          <span className="inventory-stat-icon total">
            <Package size={21} />
          </span>
          <div>
            <span>Total Items</span>
            <strong>{items.length}</strong>
          </div>
        </article>

        <article className="inventory-stat-card">
          <span className="inventory-stat-icon categories">
            <Tags size={21} />
          </span>
          <div>
            <span>Categories</span>
            <strong>{activeCategories.length}</strong>
          </div>
        </article>

        <article className="inventory-stat-card">
          <span className="inventory-stat-icon stock">
            <Boxes size={21} />
          </span>
          <div>
            <span>Stock Records</span>
            <strong>{stock.length}</strong>
          </div>
        </article>

        <article className="inventory-stat-card">
          <span className="inventory-stat-icon warning">
            <AlertTriangle size={21} />
          </span>
          <div>
            <span>Low Stock Items</span>
            <strong>{lowStockCount}</strong>
          </div>
        </article>
      </div>

      <section className="inventory-content-card">
        <div className="inventory-tabs">
          <button
            className={activeTab === "stock" ? "selected" : ""}
            onClick={() => setActiveTab("stock")}
          >
            Branch Stock
          </button>
          <button
            className={activeTab === "items" ? "selected" : ""}
            onClick={() => setActiveTab("items")}
          >
            Inventory Items
          </button>
          <button
            className={activeTab === "categories" ? "selected" : ""}
            onClick={() => setActiveTab("categories")}
          >
            Categories
          </button>
        </div>

        <div className="inventory-content-header">
          <div>
            <h2>
              {activeTab === "stock"
                ? "Branch Stock"
                : activeTab === "items"
                  ? "Inventory Items"
                  : "Inventory Categories"}
            </h2>
            <p>
              {activeTab === "stock"
                ? "Current stock quantities for the selected branch."
                : activeTab === "items"
                  ? "Manage the ingredients and supplies used by your restaurant."
                  : "Organize inventory items into categories."}
            </p>
          </div>

          {activeTab === "categories" && (
            <button
              className="inventory-secondary-btn"
              onClick={() => openCategoryModal()}
            >
              <Plus size={17} />
              Add Category
            </button>
          )}
        </div>

        {activeTab !== "categories" && (
          <div className="inventory-search">
            <Search size={18} />
            <input
              placeholder="Search inventory items..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        )}

        {loading ? (
          <div className="inventory-state">
            <RefreshCw className="inventory-loading-icon" size={25} />
            <p>Loading inventory...</p>
          </div>
        ) : !branchId ? (
          <div className="inventory-state">
            <Package size={38} />
            <h3>No active branch found</h3>
            <p>Create or activate a branch before managing branch stock.</p>
          </div>
        ) : activeTab === "stock" ? (
          filteredStock.length === 0 ? (
            <div className="inventory-state">
              <Boxes size={38} />
              <h3>No stock records found</h3>
              <p>Add stock for your inventory items to see them here.</p>
            </div>
          ) : (
            <div className="inventory-table-wrapper">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th>ITEM</th>
                    <th>CATEGORY</th>
                    <th>AVAILABLE STOCK</th>
                    <th>REORDER LEVEL</th>
                    <th>AVERAGE COST</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStock.map((item) => (
                    <tr key={item.branch_inventory_id}>
                      <td>
                        <strong>{item.item_name}</strong>
                        <small>{item.item_code || "No item code"}</small>
                      </td>
                      <td>{item.category_name || "Uncategorized"}</td>
                      <td>
                        <strong>
                          {Number(item.current_quantity).toLocaleString("en-IN")}{" "}
                          {item.unit}
                        </strong>
                      </td>
                      <td>
                        {Number(item.reorder_level).toLocaleString("en-IN")}{" "}
                        {item.unit}
                      </td>
                      <td>{formatCurrency(item.average_cost)}</td>
                      <td>
                        <span
                          className={`inventory-status ${
                            Number(item.is_low_stock) === 1 ? "low" : "good"
                          }`}
                        >
                          {Number(item.is_low_stock) === 1
                            ? "Low Stock"
                            : "In Stock"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === "items" ? (
          items.filter((item) =>
            [item.item_name, item.item_code, item.category_name].some(
              (value) =>
                String(value || "").toLowerCase().includes(search.toLowerCase())
            )
          ).length === 0 ? (
            <div className="inventory-state">
              <Package size={38} />
              <h3>No inventory items found</h3>
              <p>Add your first inventory item to get started.</p>
            </div>
          ) : (
            <div className="inventory-table-wrapper">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th>ITEM NAME</th>
                    <th>ITEM CODE</th>
                    <th>CATEGORY</th>
                    <th>UNIT</th>
                    <th>MINIMUM STOCK</th>
                    <th>PURCHASE PRICE</th>
                  </tr>
                </thead>
                <tbody>
                  {items
                    .filter((item) =>
                      [item.item_name, item.item_code, item.category_name].some(
                        (value) =>
                          String(value || "")
                            .toLowerCase()
                            .includes(search.toLowerCase())
                      )
                    )
                    .map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.item_name}</strong></td>
                        <td>{item.item_code || "—"}</td>
                        <td>{item.category_name || "Uncategorized"}</td>
                        <td>{item.unit}</td>
                        <td>{item.minimum_stock}</td>
                        <td>{formatCurrency(item.purchase_price)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )
        ) : categories.length === 0 ? (
          <div className="inventory-state">
            <Tags size={38} />
            <h3>No categories found</h3>
            <p>Create categories such as Vegetables, Dairy and Groceries.</p>
          </div>
        ) : (
          <div className="inventory-category-list">
            {categories.map((category) => (
              <article className="inventory-category-card" key={category.id}>
                <div className="inventory-category-icon">
                  <Tags size={21} />
                </div>
                <div className="inventory-category-info">
                  <strong>{category.category_name}</strong>
                  <p>{category.description || "No description added"}</p>
                  <span
                    className={`inventory-status ${
                      Number(category.is_active) === 1 ? "good" : "inactive"
                    }`}
                  >
                    {Number(category.is_active) === 1 ? "Active" : "Inactive"}
                  </span>
                </div>
                {Number(category.is_active) === 1 && (
                  <div className="inventory-category-actions">
                    <button
                      onClick={() => openCategoryModal(category)}
                      title="Edit category"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() => deactivateCategory(category)}
                      title="Deactivate category"
                    >
                      <Power size={16} />
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {showCategoryModal && (
        <div
          className="inventory-modal-overlay"
          onClick={() => !saving && setShowCategoryModal(false)}
        >
          <div
            className="inventory-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="inventory-modal-header">
              <div>
                <h2>{editingCategoryId ? "Edit Category" : "Add Category"}</h2>
                <p>Enter the inventory category details.</p>
              </div>
              <button
                onClick={() => setShowCategoryModal(false)}
                disabled={saving}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveCategory}>
              <label>
                Category Name *
                <input
                  value={categoryForm.category_name}
                  onChange={(event) =>
                    setCategoryForm({
                      ...categoryForm,
                      category_name: event.target.value,
                    })
                  }
                  placeholder="e.g. Vegetables"
                  maxLength={120}
                  required
                />
              </label>

              <label>
                Description
                <textarea
                  value={categoryForm.description}
                  onChange={(event) =>
                    setCategoryForm({
                      ...categoryForm,
                      description: event.target.value,
                    })
                  }
                  placeholder="Short description"
                  rows={3}
                />
              </label>

              {error && (
                <div className="inventory-alert inventory-alert-error">
                  {error}
                </div>
              )}

              <div className="inventory-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showItemModal && (
        <div
          className="inventory-modal-overlay"
          onClick={() => !saving && setShowItemModal(false)}
        >
          <div
            className="inventory-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="inventory-modal-header">
              <div>
                <h2>Add Inventory Item</h2>
                <p>Enter the ingredient or supply details.</p>
              </div>
              <button
                onClick={() => setShowItemModal(false)}
                disabled={saving}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveItem}>
              <div className="inventory-form-grid">
                <label>
                  Item Name *
                  <input
                    value={itemForm.item_name}
                    onChange={(event) =>
                      setItemForm({ ...itemForm, item_name: event.target.value })
                    }
                    placeholder="e.g. Rice"
                    maxLength={150}
                    required
                  />
                </label>

                <label>
                  Item Code
                  <input
                    value={itemForm.item_code}
                    onChange={(event) =>
                      setItemForm({ ...itemForm, item_code: event.target.value })
                    }
                    placeholder="e.g. RAW002"
                    maxLength={50}
                  />
                </label>

                <label>
                  Category
                  <select
                    value={itemForm.category_id}
                    onChange={(event) =>
                      setItemForm({
                        ...itemForm,
                        category_id: event.target.value,
                      })
                    }
                  >
                    <option value="">Uncategorized</option>
                    {activeCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.category_name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Measurement Unit *
                  <input
                    value={itemForm.unit}
                    onChange={(event) =>
                      setItemForm({ ...itemForm, unit: event.target.value })
                    }
                    placeholder="kg, litre, pieces"
                    maxLength={30}
                    required
                  />
                </label>

                <label>
                  Minimum Stock
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={itemForm.minimum_stock}
                    onChange={(event) =>
                      setItemForm({
                        ...itemForm,
                        minimum_stock: event.target.value,
                      })
                    }
                  />
                </label>

                <label>
                  Purchase Price (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={itemForm.purchase_price}
                    onChange={(event) =>
                      setItemForm({
                        ...itemForm,
                        purchase_price: event.target.value,
                      })
                    }
                  />
                </label>

                <label className="inventory-full-width">
                  Description
                  <textarea
                    rows={3}
                    value={itemForm.description}
                    onChange={(event) =>
                      setItemForm({
                        ...itemForm,
                        description: event.target.value,
                      })
                    }
                    placeholder="Optional item description"
                  />
                </label>
              </div>

              {error && (
                <div className="inventory-alert inventory-alert-error">
                  {error}
                </div>
              )}

              <div className="inventory-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Create Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

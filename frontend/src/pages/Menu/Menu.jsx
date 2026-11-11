
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Utensils,
  X,
  Leaf,
  Egg,
  RefreshCw
} from "lucide-react";
import api from "../../services/api";
import "./Menu.css";

const initialForm = {
  category_id: "",
  item_name: "",
  description: "",
  food_type: "VEG",
  price: "",
  gst_rate: "5"
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2
  }).format(Number(amount) || 0);

function getArray(response, key) {
  const value = response?.data?.[key];
  return Array.isArray(value) ? value : [];
}

export default function Menu() {
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [foodFilter, setFoodFilter] = useState("ALL");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(initialForm);

  const loadMenu = async () => {
    setLoading(true);
    setError("");

    try {
      const [categoryResponse, itemResponse] = await Promise.all([
        api.get("/menu/categories"),
        api.get("/menu/items")
      ]);

      setCategories(getArray(categoryResponse, "categories"));
      setItems(getArray(itemResponse, "items"));
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load menu. Please check your connection."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMenu();
  }, []);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.item_name?.toLowerCase().includes(search.toLowerCase()) ||
        item.description?.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        activeCategory === "all" ||
        String(item.category_id) === String(activeCategory);

      const matchesFood =
        foodFilter === "ALL" || item.food_type === foodFilter;

      return matchesSearch && matchesCategory && matchesFood;
    });
  }, [items, search, activeCategory, foodFilter]);

  const openAddModal = () => {
    setEditingId(null);
    setForm({
      ...initialForm,
      category_id: categories[0]?.id || ""
    });
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditingId(item.id);
    setForm({
      category_id: item.category_id || "",
      item_name: item.item_name || "",
      description: item.description || "",
      food_type: item.food_type || "VEG",
      price: item.price ?? "",
      gst_rate: item.gst_rate ?? "0"
    });
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        ...form,
        category_id: Number(form.category_id),
        price: Number(form.price),
        gst_rate: Number(form.gst_rate),
        food_type: form.food_type
      };

      if (editingId) {
        await api.put(`/menu/items/${editingId}`, payload);
        setSuccess("Menu item updated successfully.");
      } else {
        await api.post("/menu/items", payload);
        setSuccess("Menu item added successfully.");
      }

      setShowModal(false);
      setForm(initialForm);
      await loadMenu();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to save menu item. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${item.item_name}"?`
    );

    if (!confirmed) return;

    try {
      await api.delete(`/menu/items/${item.id}`);
      setSuccess("Menu item deleted successfully.");
      await loadMenu();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to delete this menu item."
      );
    }
  };

  const foodLabel = (type) => {
    if (type === "NON_VEG") return "Non-Veg";
    if (type === "EGG") return "Egg";
    return "Veg";
  };

  const totalItems = items.length;
  const activeItems = items.filter((item) => Number(item.is_active) === 1).length;
  const vegItems = items.filter((item) => item.food_type === "VEG").length;

  return (
    <div className="menu-page">
      <div className="menu-heading">
        <div>
          <span className="menu-eyebrow">RESTAURANT MANAGEMENT</span>
          <h1>Menu Management</h1>
          <p>Manage your restaurant's categories, dishes and pricing.</p>
        </div>

        <div className="menu-heading-actions">
          <button className="menu-refresh-btn" onClick={loadMenu}>
            <RefreshCw size={17} />
            Refresh
          </button>
          <button className="menu-add-btn" onClick={openAddModal}>
            <Plus size={18} />
            Add Menu Item
          </button>
        </div>
      </div>

      {error && !showModal && (
        <div className="menu-alert menu-alert-error">{error}</div>
      )}

      {success && (
        <div className="menu-alert menu-alert-success">{success}</div>
      )}

      <div className="menu-stats">
        <div className="menu-stat-card">
          <span>Total Menu Items</span>
          <strong>{totalItems}</strong>
          <Utensils size={22} />
        </div>
        <div className="menu-stat-card">
          <span>Active Items</span>
          <strong>{activeItems}</strong>
          <span className="menu-stat-dot active-dot" />
        </div>
        <div className="menu-stat-card">
          <span>Veg Items</span>
          <strong>{vegItems}</strong>
          <Leaf size={22} />
        </div>
        <div className="menu-stat-card">
          <span>Categories</span>
          <strong>{categories.length}</strong>
          <Egg size={22} />
        </div>
      </div>

      <div className="menu-toolbar">
        <div className="menu-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search menu items..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select
          value={foodFilter}
          onChange={(event) => setFoodFilter(event.target.value)}
          aria-label="Filter by food type"
        >
          <option value="ALL">All food types</option>
          <option value="VEG">Veg</option>
          <option value="NON_VEG">Non-Veg</option>
          <option value="EGG">Egg</option>
        </select>
      </div>

      <div className="menu-category-tabs">
        <button
          className={activeCategory === "all" ? "selected" : ""}
          onClick={() => setActiveCategory("all")}
        >
          All Items
        </button>

        {categories.map((category) => (
          <button
            key={category.id}
            className={
              String(activeCategory) === String(category.id) ? "selected" : ""
            }
            onClick={() => setActiveCategory(String(category.id))}
          >
            {category.category_name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="menu-loading">Loading menu items...</div>
      ) : filteredItems.length === 0 ? (
        <div className="menu-empty">
          <Utensils size={38} />
          <h3>No menu items found</h3>
          <p>Add a menu item or change your search filters.</p>
          <button className="menu-add-btn" onClick={openAddModal}>
            <Plus size={17} />
            Add Menu Item
          </button>
        </div>
      ) : (
        <div className="menu-item-grid">
          {filteredItems.map((item) => (
            <article className="menu-item-card" key={item.id}>
              <div className="menu-item-card-top">
                <span className={`food-indicator ${item.food_type?.toLowerCase()}`}>
                  <span />
                  {foodLabel(item.food_type)}
                </span>

                <span className="menu-item-category">
                  {item.category_name || "Uncategorized"}
                </span>
              </div>

              <h3>{item.item_name}</h3>
              <p className="menu-item-description">
                {item.description || "No description added."}
              </p>

              <div className="menu-item-price-row">
                <strong>{formatCurrency(item.price)}</strong>
                <span>GST {Number(item.gst_rate || 0)}%</span>
              </div>

              <div className="menu-item-actions">
                <button onClick={() => openEditModal(item)}>
                  <Pencil size={15} />
                  Edit
                </button>
                <button
                  className="delete-action"
                  onClick={() => handleDelete(item)}
                >
                  <Trash2 size={15} />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {showModal && (
        <div
          className="menu-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowModal(false);
          }}
        >
          <div className="menu-modal">
            <div className="menu-modal-header">
              <div>
                <h2>{editingId ? "Edit Menu Item" : "Add Menu Item"}</h2>
                <p>Enter the dish details and pricing.</p>
              </div>
              <button
                className="menu-modal-close"
                onClick={() => setShowModal(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            {error && <div className="menu-alert menu-alert-error">{error}</div>}

            <form onSubmit={handleSubmit}>
              <label>
                Item Name *
                <input
                  name="item_name"
                  value={form.item_name}
                  onChange={handleChange}
                  placeholder="e.g. Paneer Tikka"
                  required
                  maxLength={150}
                />
              </label>

              <label>
                Category *
                <select
                  name="category_id"
                  value={form.category_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.category_name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Description
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Describe the dish..."
                  rows={3}
                />
              </label>

              <div className="menu-form-row">
                <label>
                  Food Type *
                  <select
                    name="food_type"
                    value={form.food_type}
                    onChange={handleChange}
                    required
                  >
                    <option value="VEG">Veg</option>
                    <option value="NON_VEG">Non-Veg</option>
                    <option value="EGG">Egg</option>
                  </select>
                </label>

                <label>
                  Price (₹) *
                  <input
                    name="price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={handleChange}
                    placeholder="180.00"
                    required
                  />
                </label>
              </div>

              <label>
                GST Rate (%)
                <input
                  name="gst_rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.gst_rate}
                  onChange={handleChange}
                />
              </label>

              <div className="menu-modal-actions">
                <button
                  type="button"
                  className="menu-cancel-btn"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="menu-add-btn"
                  disabled={saving || categories.length === 0}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Item"
                      : "Save Menu Item"}
                </button>
              </div>

              {categories.length === 0 && (
                <p className="menu-form-note">
                  Create a category before adding menu items.
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Tags,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
  Utensils
} from "lucide-react";
import api from "../../services/api";
import "./Categories.css";

const emptyForm = {
  category_name: "",
  description: "",
  display_order: "0"
};

function getErrorMessage(error, fallback) {
  return error?.response?.data?.message || fallback;
}

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadCategories = async () => {
    setLoading(true);
    setError("");

    try {
      const [categoryResponse, itemResponse] = await Promise.all([
        api.get("/menu/categories"),
        api.get("/menu/items")
      ]);

      const categoryData = categoryResponse?.data?.categories;
      const itemData = itemResponse?.data?.items;

      setCategories(Array.isArray(categoryData) ? categoryData : []);
      setItems(Array.isArray(itemData) ? itemData : []);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load categories."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const itemCounts = useMemo(() => {
    return items.reduce((counts, item) => {
      const categoryId = String(item.category_id);
      counts[categoryId] = (counts[categoryId] || 0) + 1;
      return counts;
    }, {});
  }, [items]);

  const activeCount = categories.filter(
    (category) => Number(category.is_active) === 1
  ).length;

  const filteredCategories = categories.filter((category) => {
    const matchesSearch =
      category.category_name?.toLowerCase().includes(search.toLowerCase()) ||
      category.description?.toLowerCase().includes(search.toLowerCase());

    const isActive = Number(category.is_active) === 1;
    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "ACTIVE" && isActive) ||
      (statusFilter === "INACTIVE" && !isActive);

    return matchesSearch && matchesStatus;
  });

  const openAddModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setShowModal(true);
  };

  const openEditModal = (category) => {
    setEditingId(category.id);
    setForm({
      category_name: category.category_name || "",
      description: category.description || "",
      display_order: String(category.display_order ?? 0)
    });
    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const categoryName = form.category_name.trim();

    if (!categoryName) {
      setError("Please enter a category name.");
      return;
    }

    if (categoryName.length > 100) {
      setError("Category name cannot exceed 100 characters.");
      return;
    }

    const payload = {
      category_name: categoryName,
      description: form.description.trim(),
      display_order: Number(form.display_order) || 0
    };

    setSaving(true);

    try {
      if (editingId) {
        const existingCategory = categories.find(
          (category) => String(category.id) === String(editingId)
        );

        await api.put(`/menu/categories/${editingId}`, {
          ...payload,
          is_active: Number(existingCategory?.is_active) === 1
        });

        setSuccess("Category updated successfully.");
      } else {
        await api.post("/menu/categories", payload);
        setSuccess("Category created successfully.");
      }

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);
      await loadCategories();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to save category."));
    } finally {
      setSaving(false);
    }
  };

  const toggleCategoryStatus = async (category) => {
    const currentlyActive = Number(category.is_active) === 1;
    const nextStatus = currentlyActive ? 0 : 1;

    setError("");
    setSuccess("");

    try {
      await api.put(`/menu/categories/${category.id}`, {
        category_name: category.category_name,
        description: category.description || "",
        display_order: Number(category.display_order) || 0,
        is_active: nextStatus
      });

      setSuccess(
        `Category ${nextStatus ? "activated" : "deactivated"} successfully.`
      );
      await loadCategories();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to change category status."));
    }
  };

  const deleteCategory = async (category) => {
    const count = itemCounts[String(category.id)] || 0;

    const message = count > 0
      ? `"${category.category_name}" has ${count} menu item(s). Delete may be blocked while items are assigned to it. Continue?`
      : `Are you sure you want to delete "${category.category_name}"?`;

    if (!window.confirm(message)) return;

    setError("");
    setSuccess("");

    try {
      await api.delete(`/menu/categories/${category.id}`);
      setSuccess("Category deleted successfully.");
      await loadCategories();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to delete this category. It may contain menu items."
        )
      );
    }
  };

  return (
    <div className="categories-page">
      <div className="categories-header">
        <div>
          <div className="categories-eyebrow">MENU MANAGEMENT</div>
          <h1>Category Management</h1>
          <p>Organize your menu items into clear categories.</p>
        </div>

        <div className="categories-header-actions">
          <button
            className="categories-refresh-btn"
            onClick={loadCategories}
            disabled={loading}
            type="button"
          >
            <RefreshCw size={17} className={loading ? "categories-spinning" : ""} />
            Refresh
          </button>

          <button
            className="categories-primary-btn"
            onClick={openAddModal}
            type="button"
          >
            <Plus size={18} />
            Add Category
          </button>
        </div>
      </div>

      {error && !showModal && (
        <div className="categories-alert categories-alert-error">
          <AlertCircle size={18} />
          {error}
          <button onClick={() => setError("")} type="button" aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {success && (
        <div className="categories-alert categories-alert-success">
          <CheckCircle2 size={18} />
          {success}
          <button onClick={() => setSuccess("")} type="button" aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="categories-stats">
        <div className="categories-stat-card">
          <div className="categories-stat-icon"><Tags size={21} /></div>
          <div>
            <span>Total Categories</span>
            <strong>{categories.length}</strong>
          </div>
        </div>

        <div className="categories-stat-card">
          <div className="categories-stat-icon categories-stat-green"><CheckCircle2 size={21} /></div>
          <div>
            <span>Active Categories</span>
            <strong>{activeCount}</strong>
          </div>
        </div>

        <div className="categories-stat-card">
          <div className="categories-stat-icon categories-stat-orange"><Utensils size={21} /></div>
          <div>
            <span>Total Menu Items</span>
            <strong>{items.length}</strong>
          </div>
        </div>
      </div>

      <div className="categories-toolbar">
        <div className="categories-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search categories..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          aria-label="Filter categories by status"
        >
          <option value="ALL">All Categories</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {loading ? (
        <div className="categories-loading">
          <RefreshCw size={25} className="categories-spinning" />
          <p>Loading categories...</p>
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="categories-empty">
          <Tags size={38} />
          <h3>No categories found</h3>
          <p>
            {search || statusFilter !== "ALL"
              ? "Try changing your search or filter."
              : "Create your first category to organize your menu."}
          </p>
          {!search && statusFilter === "ALL" && (
            <button className="categories-primary-btn" onClick={openAddModal} type="button">
              <Plus size={17} /> Add Category
            </button>
          )}
        </div>
      ) : (
        <div className="categories-table-wrap">
          <table className="categories-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Description</th>
                <th>Menu Items</th>
                <th>Display Order</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCategories.map((category) => {
                const isActive = Number(category.is_active) === 1;

                return (
                  <tr key={category.id}>
                    <td>
                      <div className="categories-name-cell">
                        <span className="categories-name-icon"><Tags size={17} /></span>
                        <strong>{category.category_name}</strong>
                      </div>
                    </td>
                    <td className="categories-description">
                      {category.description || "—"}
                    </td>
                    <td>
                      <span className="categories-item-count">
                        {itemCounts[String(category.id)] || 0}
                      </span>
                    </td>
                    <td>{category.display_order ?? 0}</td>
                    <td>
                      <button
                        type="button"
                        className={`categories-status ${isActive ? "is-active" : "is-inactive"}`}
                        onClick={() => toggleCategoryStatus(category)}
                        title="Click to change status"
                      >
                        <span />
                        {isActive ? "Active" : "Inactive"}
                      </button>
                    </td>
                    <td>
                      <div className="categories-actions">
                        <button
                          type="button"
                          className="categories-action-edit"
                          onClick={() => openEditModal(category)}
                          title="Edit category"
                          aria-label={`Edit ${category.category_name}`}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="categories-action-delete"
                          onClick={() => deleteCategory(category)}
                          title="Delete category"
                          aria-label={`Delete ${category.category_name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="categories-modal-backdrop" onMouseDown={closeModal}>
          <div
            className="categories-modal"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="categories-modal-header">
              <div>
                <span>MENU ORGANIZATION</span>
                <h2>{editingId ? "Edit Category" : "Add New Category"}</h2>
              </div>
              <button type="button" onClick={closeModal} disabled={saving} aria-label="Close">
                <X size={21} />
              </button>
            </div>

            {error && (
              <div className="categories-alert categories-alert-error">
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <label>
                Category Name <span>*</span>
                <input
                  type="text"
                  maxLength={100}
                  placeholder="Example: Starters"
                  value={form.category_name}
                  onChange={(event) =>
                    setForm({ ...form, category_name: event.target.value })
                  }
                  required
                  autoFocus
                />
              </label>

              <label>
                Description
                <textarea
                  rows={3}
                  placeholder="Brief description of this category"
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                />
              </label>

              <label>
                Display Order
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.display_order}
                  onChange={(event) =>
                    setForm({ ...form, display_order: event.target.value })
                  }
                />
                <small>Lower numbers appear first in the category list.</small>
              </label>

              <div className="categories-modal-actions">
                <button
                  type="button"
                  className="categories-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="categories-primary-btn"
                  disabled={saving}
                >
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Create Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

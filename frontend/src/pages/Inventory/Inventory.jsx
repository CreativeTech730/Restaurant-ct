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
  History,
  ClipboardList,
} from "lucide-react";

import api from "../../services/api";
import "./Inventory.css";

const emptyCategory = {
  category_name: "",
  description: "",
};

const UNIT_OPTIONS = {
  weight: [
    { value: "kg", label: "Kilogram (kg)" },
    { value: "g", label: "Gram (g)" },
  ],
  volume: [
    { value: "litre", label: "Litre (L)" },
    { value: "ml", label: "Millilitre (ml)" },
  ],
  count: [
    { value: "pieces", label: "Pieces (pcs)" },
  ],
};

const getMeasurementTypeFromUnit = (unit) => {
  const normalized = String(unit || "").trim().toLowerCase();

  if (["kg", "g", "gram", "grams"].includes(normalized)) return "weight";
  if (["litre", "liter", "l", "ml", "millilitre", "milliliter"].includes(normalized)) {
    return "volume";
  }
  if (["piece", "pieces", "pc", "pcs"].includes(normalized)) return "count";

  return "weight";
};

const getCanonicalUnit = (unit) => {
  const normalized = String(unit || "").trim().toLowerCase();
  const aliases = {
    gram: "g",
    grams: "g",
    liter: "litre",
    l: "litre",
    millilitre: "ml",
    milliliter: "ml",
    piece: "pieces",
    pc: "pieces",
    pcs: "pieces",
  };

  return aliases[normalized] || normalized;
};

const emptyItem = {
  category_id: "",
  item_name: "",
  item_code: "",
  description: "",
  measurement_type: "weight",
  unit: "kg",
  minimum_stock: "0",
  purchase_price: "0",
};

const emptyStockForm = {
  inventory_item_id: "",
  transaction_type: "PURCHASE",
  quantity: "",
  unit_cost: "",
  notes: "",
};

const emptyStockEditForm = {
  current_quantity: "0",
  reorder_level: "0",
  maximum_stock: "",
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
  const [showStockModal, setShowStockModal] = useState(false);
  const [showStockEditModal, setShowStockEditModal] = useState(false);

  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [editingItemId, setEditingItemId] = useState(null);
  const [editingStockId, setEditingStockId] = useState(null);
  const [categoryForm, setCategoryForm] = useState(emptyCategory);
  const [itemForm, setItemForm] = useState(emptyItem);
  const [stockForm, setStockForm] = useState(emptyStockForm);
  const [stockEditForm, setStockEditForm] = useState(emptyStockEditForm);

  const [transactions, setTransactions] = useState([]);
  const [transactionLoading, setTransactionLoading] = useState(false);

  const loadBranches = async () => {
    try {
      const response = await api.get("/branches");
      const activeBranches = getArray(response, "branches").filter((branch) =>
        Boolean(Number(branch.is_active)),
      );

      setBranches(activeBranches);

      if (activeBranches.length > 0) {
        setBranchId((current) =>
          current &&
          activeBranches.some((branch) => String(branch.id) === String(current))
            ? current
            : String(activeBranches[0].id),
        );
      } else {
        setBranchId("");
        setStock([]);
        setTransactions([]);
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
          }),
        );
      }

      const responses = await Promise.all(requests);

      setCategories(getArray(responses[0], "categories"));
      setItems(getArray(responses[1], "items"));
      setStock(selectedBranchId ? getArray(responses[2], "stock") : []);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load inventory information.",
      );
    } finally {
      setLoading(false);
    }
  };

  const loadTransactions = async (selectedBranchId = branchId) => {
    if (!selectedBranchId) {
      setTransactions([]);
      return;
    }

    try {
      setTransactionLoading(true);

      const response = await api.get("/inventory/transactions", {
        params: { branchId: selectedBranchId },
      });

      setTransactions(getArray(response, "transactions"));
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load stock transactions.",
      );
    } finally {
      setTransactionLoading(false);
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

  useEffect(() => {
    if (branchId && activeTab === "transactions") {
      loadTransactions(branchId);
    }
  }, [branchId, activeTab]);

  const filteredStock = useMemo(() => {
    const term = search.trim().toLowerCase();

    return stock.filter((item) =>
      [item.item_name, item.item_code, item.category_name].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(term),
      ),
    );
  }, [stock, search]);

  const activeCategories = categories.filter(
    (category) => Number(category.is_active) === 1,
  );

  const lowStockCount = stock.filter(
    (item) => Number(item.is_low_stock) === 1,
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
        : emptyCategory,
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
        `Are you sure you want to deactivate ${category.category_name}?`,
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

  const openItemModal = (item = null) => {
    setError("");
    setEditingItemId(item?.id || null);
    setItemForm(
      item
        ? {
            category_id: item.category_id ? String(item.category_id) : "",
            item_name: item.item_name || "",
            item_code: item.item_code || "",
            description: item.description || "",
            measurement_type: getMeasurementTypeFromUnit(item.unit),
            unit: getCanonicalUnit(item.unit || "kg"),
            minimum_stock: String(item.minimum_stock ?? 0),
            purchase_price: String(item.purchase_price ?? 0),
          }
        : emptyItem,
    );
    setShowItemModal(true);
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

      const payload = {
        ...itemForm,
        category_id: itemForm.category_id || null,
        item_name: itemForm.item_name.trim(),
        item_code: itemForm.item_code.trim(),
        description: itemForm.description.trim(),
        // measurement_type is a UI grouping; the selected canonical unit is stored in MySQL.
        minimum_stock: Number(itemForm.minimum_stock),
        purchase_price: Number(itemForm.purchase_price),
      };

      if (editingItemId) {
        await api.put(`/inventory/items/${editingItemId}`, payload);
        setSuccess("Inventory item updated successfully.");
      } else {
        await api.post("/inventory/items", payload);
        setSuccess("Inventory item created successfully.");
      }

      setShowItemModal(false);
      setEditingItemId(null);
      setItemForm(emptyItem);
      await loadInventory();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save inventory item.");
    } finally {
      setSaving(false);
    }
  };

  const deactivateItem = async (item) => {
    if (!window.confirm(`Are you sure you want to deactivate ${item.item_name}?`)) {
      return;
    }

    try {
      setError("");
      setSuccess("");
      await api.delete(`/inventory/items/${item.id}`);
      setSuccess("Inventory item deactivated successfully.");
      await loadInventory();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to deactivate item.");
    }
  };

  const saveStockTransaction = async (event) => {
    event.preventDefault();

    if (!branchId || !stockForm.inventory_item_id) {
      setError("Please select a branch and inventory item.");
      return;
    }

    if (!Number.isFinite(Number(stockForm.quantity)) || Number(stockForm.quantity) <= 0) {
      setError("Quantity must be greater than zero.");
      return;
    }

    if (!Number.isFinite(Number(stockForm.unit_cost)) || Number(stockForm.unit_cost) < 0) {
      setError("Please enter a valid unit cost (zero or greater).");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await api.post("/inventory/stock", {
        branch_id: Number(branchId),
        inventory_item_id: Number(stockForm.inventory_item_id),
        transaction_type: stockForm.transaction_type,
        quantity: Number(stockForm.quantity),
        unit_cost: Number(stockForm.unit_cost),
        notes: stockForm.notes.trim(),
      });

      setSuccess("Stock transaction recorded successfully.");
      setShowStockModal(false);
      setStockForm(emptyStockForm);

      await loadInventory(branchId);
      await loadTransactions(branchId);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to record stock transaction.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openStockModal = () => {
    setError("");
    setStockForm(emptyStockForm);
    setShowStockModal(true);
  };

  const openStockEditModal = (item) => {
    setError("");
    setEditingStockId(item.branch_inventory_id);
    setStockEditForm({
      current_quantity: String(item.current_quantity ?? 0),
      reorder_level: String(item.reorder_level ?? 0),
      maximum_stock:
        item.maximum_stock === null || item.maximum_stock === undefined
          ? ""
          : String(item.maximum_stock),
    });
    setShowStockEditModal(true);
  };

  const saveStockEdit = async (event) => {
    event.preventDefault();

    const currentQuantity = Number(stockEditForm.current_quantity);
    const reorderLevel = Number(stockEditForm.reorder_level);
    const maximumStock =
      stockEditForm.maximum_stock === "" ? null : Number(stockEditForm.maximum_stock);

    if (
      !Number.isFinite(currentQuantity) ||
      currentQuantity < 0 ||
      !Number.isFinite(reorderLevel) ||
      reorderLevel < 0 ||
      (maximumStock !== null &&
        (!Number.isFinite(maximumStock) || maximumStock < reorderLevel))
    ) {
      setError("Enter valid stock, reorder and maximum quantities.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await api.put(`/inventory/stock/${editingStockId}`, {
        current_quantity: currentQuantity,
        reorder_level: reorderLevel,
        maximum_stock: maximumStock,
      });

      setShowStockEditModal(false);
      setEditingStockId(null);
      setStockEditForm(emptyStockEditForm);
      setSuccess("Branch stock updated successfully. Quantity adjustments are recorded in history.");
      await loadInventory(branchId);
      await loadTransactions(branchId);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update branch stock.");
    } finally {
      setSaving(false);
    }
  };

  const deactivateStock = async (item) => {
    if (
      !window.confirm(
        `Deactivate ${item.item_name} stock for this branch? Transaction history will be preserved.`,
      )
    ) {
      return;
    }

    try {
      setError("");
      setSuccess("");
      await api.delete(`/inventory/stock/${item.branch_inventory_id}`);
      setSuccess("Branch stock record deactivated successfully.");
      await loadInventory(branchId);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to deactivate branch stock.");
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
          onClick={() => openItemModal()}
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

      {error &&
        !showCategoryModal &&
        !showItemModal &&
        !showStockModal && (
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
          onClick={() => {
            loadInventory();
            if (activeTab === "transactions") {
              loadTransactions();
            }
          }}
          disabled={loading || transactionLoading}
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

          <button
            className={activeTab === "transactions" ? "selected" : ""}
            onClick={() => {
              setActiveTab("transactions");
              loadTransactions(branchId);
            }}
          >
            <History size={16} />
            Transaction History
          </button>
        </div>

        <div className="inventory-content-header">
          <div>
            <h2>
              {activeTab === "stock"
                ? "Branch Stock"
                : activeTab === "items"
                  ? "Inventory Items"
                  : activeTab === "transactions"
                    ? "Stock Transaction History"
                    : "Inventory Categories"}
            </h2>
            <p>
              {activeTab === "stock"
                ? "Current stock quantities for the selected branch."
                : activeTab === "items"
                  ? "Manage the ingredients and supplies used by your restaurant."
                  : activeTab === "transactions"
                    ? "Review purchases, returns, wastage and stock adjustments."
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

          {activeTab === "stock" && (
            <button
              className="inventory-primary-btn"
              onClick={openStockModal}
              disabled={items.length === 0}
            >
              <Plus size={17} />
              Add Stock
            </button>
          )}
        </div>

        {activeTab !== "categories" && activeTab !== "transactions" && (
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
                    <th>ACTIONS</th>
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
                          {Number(item.current_quantity).toLocaleString(
                            "en-IN",
                          )}{" "}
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
                      <td>
                        <div className="inventory-category-actions">
                          <button
                            type="button"
                            onClick={() => openStockEditModal(item)}
                            title="Edit branch stock"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deactivateStock(item)}
                            title="Deactivate branch stock"
                          >
                            <Power size={16} />
                          </button>
                        </div>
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
                String(value || "")
                  .toLowerCase()
                  .includes(search.toLowerCase()),
            ),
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
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {items
                    .filter((item) =>
                      [item.item_name, item.item_code, item.category_name].some(
                        (value) =>
                          String(value || "")
                            .toLowerCase()
                            .includes(search.toLowerCase()),
                      ),
                    )
                    .map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.item_name}</strong>
                        </td>
                        <td>{item.item_code || "—"}</td>
                        <td>{item.category_name || "Uncategorized"}</td>
                        <td>{item.unit}</td>
                        <td>
                          {Number(item.minimum_stock || 0).toLocaleString("en-IN")} {item.unit}
                        </td>
                        <td>{formatCurrency(item.purchase_price)}</td>
                        <td>
                          <div className="inventory-category-actions">
                            <button
                              type="button"
                              onClick={() => openItemModal(item)}
                              title="Edit item"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deactivateItem(item)}
                              title="Deactivate item"
                            >
                              <Power size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === "transactions" ? (
          transactionLoading ? (
            <div className="inventory-state">
              <RefreshCw className="inventory-loading-icon" size={25} />
              <p>Loading stock transactions...</p>
            </div>
          ) : transactions.length === 0 ? (
            <div className="inventory-state">
              <ClipboardList size={38} />
              <h3>No stock transactions found</h3>
              <p>Purchases, wastage and stock adjustments will appear here.</p>
            </div>
          ) : (
            <div className="inventory-table-wrapper">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>ITEM</th>
                    <th>TRANSACTION</th>
                    <th>QUANTITY</th>
                    <th>BEFORE</th>
                    <th>AFTER</th>
                    <th>UNIT COST</th>
                    <th>NOTES</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((transaction) => {
                    const isIncrease = [
                      "PURCHASE",
                      "RETURN",
                      "ADJUSTMENT_IN",
                    ].includes(transaction.transaction_type);

                    return (
                      <tr key={transaction.id}>
                        <td>
                          {transaction.created_at
                            ? new Date(
                                transaction.created_at,
                              ).toLocaleString("en-IN")
                            : "—"}
                        </td>
                        <td>
                          <strong>
                            {transaction.item_name || "Inventory item"}
                          </strong>
                        </td>
                        <td>
                          <span
                            className={`inventory-status ${
                              isIncrease ? "good" : "low"
                            }`}
                          >
                            {transaction.transaction_type || "—"}
                          </span>
                        </td>
                        <td>
                          <strong>
                            {Number(
                              transaction.quantity || 0,
                            ).toLocaleString("en-IN")}{" "}
                            {transaction.unit || ""}
                          </strong>
                        </td>
                        <td>
                          {Number(
                            transaction.quantity_before || 0,
                          ).toLocaleString("en-IN")}{" "}
                          {transaction.unit || ""}
                        </td>
                        <td>
                          {Number(
                            transaction.quantity_after || 0,
                          ).toLocaleString("en-IN")}{" "}
                          {transaction.unit || ""}
                        </td>
                        <td>{formatCurrency(transaction.unit_cost)}</td>
                        <td>{transaction.notes || "—"}</td>
                      </tr>
                    );
                  })}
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
                <h2>{editingItemId ? "Edit Inventory Item" : "Add Inventory Item"}</h2>
                <p>Enter the ingredient or supply details.</p>
              </div>
              <button onClick={() => setShowItemModal(false)} disabled={saving}>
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
                      setItemForm({
                        ...itemForm,
                        item_name: event.target.value,
                      })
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
                      setItemForm({
                        ...itemForm,
                        item_code: event.target.value,
                      })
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
                  Measurement Type *
                  <select
                    value={itemForm.measurement_type}
                    onChange={(event) => {
                      const nextType = event.target.value;
                      const firstUnit = UNIT_OPTIONS[nextType][0].value;

                      setItemForm({
                        ...itemForm,
                        measurement_type: nextType,
                        unit: firstUnit,
                      });
                    }}
                    required
                  >
                    <option value="weight">Weight</option>
                    <option value="volume">Volume</option>
                    <option value="count">Count</option>
                  </select>
                </label>

                <label>
                  Measurement Unit *
                  <select
                    value={itemForm.unit}
                    onChange={(event) =>
                      setItemForm({ ...itemForm, unit: event.target.value })
                    }
                    required
                  >
                    {UNIT_OPTIONS[itemForm.measurement_type].map((unitOption) => (
                      <option key={unitOption.value} value={unitOption.value}>
                        {unitOption.label}
                      </option>
                    ))}
                  </select>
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
                  {saving ? "Saving..." : editingItemId ? "Update Item" : "Create Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showStockEditModal && (
        <div
          className="inventory-modal-overlay"
          onClick={() => !saving && setShowStockEditModal(false)}
        >
          <div
            className="inventory-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="inventory-modal-header">
              <div>
                <h2>Edit Branch Stock</h2>
                <p>Update the available quantity and stock limits.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowStockEditModal(false)}
                disabled={saving}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveStockEdit}>
              <div className="inventory-form-grid">
                <label>
                  Available Quantity ({stock.find((item) => String(item.branch_inventory_id) === String(editingStockId))?.unit || "unit"}) *
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={stockEditForm.current_quantity}
                    onChange={(event) =>
                      setStockEditForm({
                        ...stockEditForm,
                        current_quantity: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <label>
                  Reorder Level ({stock.find((item) => String(item.branch_inventory_id) === String(editingStockId))?.unit || "unit"}) *
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={stockEditForm.reorder_level}
                    onChange={(event) =>
                      setStockEditForm({
                        ...stockEditForm,
                        reorder_level: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <label className="inventory-full-width">
                  Maximum Stock ({stock.find((item) => String(item.branch_inventory_id) === String(editingStockId))?.unit || "unit"})
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={stockEditForm.maximum_stock}
                    onChange={(event) =>
                      setStockEditForm({
                        ...stockEditForm,
                        maximum_stock: event.target.value,
                      })
                    }
                    placeholder="Leave empty for no maximum"
                  />
                </label>
              </div>

              <p className="inventory-form-hint">
                Changing the available quantity creates an adjustment entry in transaction history.
              </p>

              {error && (
                <div className="inventory-alert inventory-alert-error">
                  {error}
                </div>
              )}

              <div className="inventory-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowStockEditModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving}>
                  {saving ? "Updating..." : "Update Stock"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showStockModal && (
        <div
          className="inventory-modal-overlay"
          onClick={() => !saving && setShowStockModal(false)}
        >
          <div
            className="inventory-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="inventory-modal-header">
              <div>
                <h2>Record Stock Transaction</h2>
                <p>Add stock, record wastage or adjust branch quantity.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowStockModal(false)}
                disabled={saving}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveStockTransaction}>
              <div className="inventory-form-grid">
                <label className="inventory-full-width">
                  Inventory Item *
                  <select
                    value={stockForm.inventory_item_id}
                    onChange={(event) =>
                      setStockForm({
                        ...stockForm,
                        inventory_item_id: event.target.value,
                      })
                    }
                    required
                  >
                    <option value="">Select an inventory item</option>
                    {items
                      .filter((item) => Number(item.is_active) === 1)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.item_name}{" "}
                          {item.item_code ? `(${item.item_code})` : ""}
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  Transaction Type *
                  <select
                    value={stockForm.transaction_type}
                    onChange={(event) =>
                      setStockForm({
                        ...stockForm,
                        transaction_type: event.target.value,
                      })
                    }
                    required
                  >
                    <option value="PURCHASE">Purchase (Add Stock)</option>
                    <option value="RETURN">Return (Add Stock)</option>
                    <option value="ADJUSTMENT_IN">Adjustment In</option>
                    <option value="ADJUSTMENT_OUT">Adjustment Out</option>
                    <option value="WASTAGE">Wastage (Reduce Stock)</option>
                    <option value="USAGE">Usage (Reduce Stock)</option>
                  </select>
                </label>

                <label>
                  Quantity ({items.find((item) => String(item.id) === String(stockForm.inventory_item_id))?.unit || "unit"}) *
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={stockForm.quantity}
                    onChange={(event) =>
                      setStockForm({
                        ...stockForm,
                        quantity: event.target.value,
                      })
                    }
                    placeholder="Enter quantity"
                    required
                  />
                </label>

                <label>
                  Unit Cost (₹) *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={stockForm.unit_cost}
                    onChange={(event) =>
                      setStockForm({
                        ...stockForm,
                        unit_cost: event.target.value,
                      })
                    }
                    placeholder="Enter cost per unit"
                    required
                  />
                </label>

                <label className="inventory-full-width">
                  Notes
                  <textarea
                    rows={3}
                    value={stockForm.notes}
                    onChange={(event) =>
                      setStockForm({
                        ...stockForm,
                        notes: event.target.value,
                      })
                    }
                    placeholder="Optional reason or reference"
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
                  onClick={() => setShowStockModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Transaction"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

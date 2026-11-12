
import { useEffect, useMemo, useState } from "react";
import {
  ShoppingBag,
  Plus,
  Search,
  RefreshCw,
  X,
  Eye,
  Package,
  Truck,
  CreditCard,
  IndianRupee,
  ClipboardList,
  CheckCircle,
  Clock,
  Ban,
  Trash2,
} from "lucide-react";

import api from "../../services/api";
import "./Purchases.css";

const emptyPurchaseItem = {
  inventory_item_id: "",
  quantity: "1",
  unit_cost: "0",
  gst_rate: "0",
  discount_amount: "0",
};

const getLocalDateInputValue = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const emptyPurchaseForm = {
  supplier_id: "",
  supplier_invoice_number: "",
  purchase_date: getLocalDateInputValue(),
  notes: "",
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(Number(amount) || 0);

// MySQL DATE values may arrive as UTC timestamps. Display them in India time.
const formatDate = (value) => {
  if (!value) return "—";

  const dateText = String(value);
  const dateOnlyMatch = dateText.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  // Preserve a plain YYYY-MM-DD database date without timezone shifting.
  const date = dateOnlyMatch
    ? new Date(
        Date.UTC(
          Number(dateOnlyMatch[1]),
          Number(dateOnlyMatch[2]) - 1,
          Number(dateOnlyMatch[3]),
          6
        )
      )
    : new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
};

const getArray = (response, key) => {
  const value = response?.data?.[key];
  return Array.isArray(value) ? value : [];
};

const statusClass = (status) =>
  String(status || "").toLowerCase().replaceAll("_", "-");

export default function Purchases() {
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");

  const [suppliers, setSuppliers] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [purchases, setPurchases] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const [purchaseForm, setPurchaseForm] = useState(emptyPurchaseForm);
  const [purchaseItems, setPurchaseItems] = useState([
    { ...emptyPurchaseItem },
  ]);

  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    payment_method: "CASH",
    amount: "",
    transaction_reference: "",
    payment_notes: "",
  });

  const loadInitialData = async () => {
    try {
      setError("");

      const [branchResponse, supplierResponse, itemResponse] =
        await Promise.all([
          api.get("/branches"),
          api.get("/suppliers"),
          api.get("/inventory/items"),
        ]);

      const activeBranches = getArray(branchResponse, "branches").filter(
        (branch) => Number(branch.is_active) === 1
      );

      setBranches(activeBranches);
      setSuppliers(getArray(supplierResponse, "suppliers"));
      setInventoryItems(getArray(itemResponse, "items"));

      if (activeBranches.length > 0) {
        setBranchId((current) => {
          if (
            current &&
            activeBranches.some(
              (branch) => String(branch.id) === String(current)
            )
          ) {
            return current;
          }

          return String(activeBranches[0].id);
        });
      } else {
        setBranchId("");
        setPurchases([]);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load purchase management information."
      );
    }
  };

  const loadPurchases = async (selectedBranchId = branchId) => {
    if (!selectedBranchId) {
      setPurchases([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await api.get("/purchases", {
        params: { branchId: selectedBranchId },
      });

      setPurchases(getArray(response, "purchases"));
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load purchase records."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    if (branchId) {
      loadPurchases(branchId);
    } else {
      setPurchases([]);
      setLoading(false);
    }
  }, [branchId]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let tax = 0;

    purchaseItems.forEach((item) => {
      const quantity = Number(item.quantity) || 0;
      const unitCost = Number(item.unit_cost) || 0;
      const gstRate = Number(item.gst_rate) || 0;
      const itemDiscount = Number(item.discount_amount) || 0;

      const gross = quantity * unitCost;
      const taxable = Math.max(0, gross - itemDiscount);
      const itemTax = (taxable * gstRate) / 100;

      subtotal += gross;
      discount += itemDiscount;
      tax += itemTax;
    });

    return {
      subtotal,
      discount,
      tax,
      grandTotal: subtotal - discount + tax,
    };
  }, [purchaseItems]);

  const filteredPurchases = useMemo(() => {
    const term = search.trim().toLowerCase();

    return purchases.filter((purchase) => {
      const matchesSearch = [
        purchase.purchase_number,
        purchase.supplier_name,
        purchase.supplier_invoice_number,
      ].some((value) =>
        String(value || "").toLowerCase().includes(term)
      );

      const matchesStatus =
        statusFilter === "ALL" ||
        String(purchase.status) === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [purchases, search, statusFilter]);

  const stats = useMemo(() => {
    const total = purchases.length;

    const received = purchases.filter(
      (purchase) => purchase.status === "RECEIVED"
    ).length;

    const pending = purchases.filter(
      (purchase) => purchase.status === "DRAFT"
    ).length;

    const outstanding = purchases.reduce(
      (sum, purchase) => sum + Number(purchase.balance_due || 0),
      0
    );

    return { total, received, pending, outstanding };
  }, [purchases]);

  const updatePurchaseItem = (index, field, value) => {
    setPurchaseItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  };

  const addPurchaseItem = () => {
    setPurchaseItems((current) => [
      ...current,
      { ...emptyPurchaseItem },
    ]);
  };

  const removePurchaseItem = (index) => {
    setPurchaseItems((current) =>
      current.length === 1
        ? current
        : current.filter((_, itemIndex) => itemIndex !== index)
    );
  };

  const resetCreateForm = () => {
    setPurchaseForm(emptyPurchaseForm);
    setPurchaseItems([{ ...emptyPurchaseItem }]);
  };

  const createPurchase = async (event) => {
    event.preventDefault();

    if (!branchId) {
      setError("Please select a branch.");
      return;
    }

    if (!purchaseForm.supplier_id) {
      setError("Please select a supplier.");
      return;
    }

    const validItems = purchaseItems.filter(
      (item) =>
        item.inventory_item_id &&
        Number(item.quantity) > 0 &&
        Number(item.unit_cost) >= 0
    );

    if (validItems.length === 0) {
      setError("Add at least one valid purchase item.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        branch_id: Number(branchId),
        supplier_id: Number(purchaseForm.supplier_id),
        supplier_invoice_number:
          purchaseForm.supplier_invoice_number.trim(),
        purchase_date: purchaseForm.purchase_date,
        notes: purchaseForm.notes.trim(),
        items: validItems.map((item) => ({
          inventory_item_id: Number(item.inventory_item_id),
          quantity: Number(item.quantity),
          unit_cost: Number(item.unit_cost),
          gst_rate: Number(item.gst_rate),
          discount_amount: Number(item.discount_amount),
        })),
      };

      const response = await api.post("/purchases", payload);

      setSuccess(
        response.data?.message || "Purchase draft created successfully."
      );

      setShowCreateModal(false);
      resetCreateForm();
      await loadPurchases();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to create purchase."
      );
    } finally {
      setSaving(false);
    }
  };

  const receivePurchase = async (purchase) => {
    if (
      !window.confirm(
        `Receive purchase ${purchase.purchase_number}? This will update branch inventory stock.`
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.post(
        `/purchases/${purchase.id}/receive`
      );

      setSuccess(
        response.data?.message || "Purchase received successfully."
      );

      await loadPurchases();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to receive purchase."
      );
    } finally {
      setSaving(false);
    }
  };

  const cancelPurchase = async (purchase) => {
    if (
      !window.confirm(
        `Are you sure you want to cancel ${purchase.purchase_number}?`
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.post(
        `/purchases/${purchase.id}/cancel`
      );

      setSuccess(
        response.data?.message || "Purchase cancelled successfully."
      );

      await loadPurchases();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to cancel purchase."
      );
    } finally {
      setSaving(false);
    }
  };

  const openPaymentModal = (purchase) => {
    setSelectedPurchase(purchase);
    setPaymentForm({
      payment_method: "CASH",
      amount: String(purchase.balance_due || ""),
      transaction_reference: "",
      payment_notes: "",
    });
    setError("");
    setShowPaymentModal(true);
  };

  const addPayment = async (event) => {
    event.preventDefault();

    if (!selectedPurchase || Number(paymentForm.amount) <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.post(
        `/purchases/${selectedPurchase.id}/payments`,
        {
          payment_method: paymentForm.payment_method,
          amount: Number(paymentForm.amount),
          transaction_reference:
            paymentForm.transaction_reference.trim(),
          payment_notes: paymentForm.payment_notes.trim(),
        }
      );

      setSuccess(
        response.data?.message || "Payment recorded successfully."
      );

      setShowPaymentModal(false);
      setSelectedPurchase(null);
      await loadPurchases();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to record payment."
      );
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (purchase) => {
  try {
    setError("");

    const response = await api.get(`/purchases/${purchase.id}`);

    const purchaseData = response.data?.purchase || purchase;

    setSelectedPurchase({
      ...purchaseData,
      items: response.data?.items || [],
      payments: response.data?.payments || [],
    });

    setShowDetailsModal(true);
  } catch (err) {
    setError(
      err.response?.data?.message || "Unable to load purchase details."
    );
  }
};

  return (
    <div className="purchases-page">
      <div className="purchases-heading">
        <div>
          <span className="purchases-eyebrow">
            RESTAURANT MANAGEMENT
          </span>
          <h1>Purchase Management</h1>
          <p>
            Manage suppliers, record purchases and track payments and stock.
          </p>
        </div>

        <button
          className="purchase-primary-btn"
          onClick={() => {
            setError("");
            resetCreateForm();
            setShowCreateModal(true);
          }}
          disabled={branches.length === 0 || suppliers.length === 0}
        >
          <Plus size={18} />
          Create Purchase
        </button>
      </div>

      {success && (
        <div className="purchase-alert success">
          <CheckCircle size={18} />
          <span>{success}</span>
          <button onClick={() => setSuccess("")}>
            <X size={17} />
          </button>
        </div>
      )}

      {error && (
        <div className="purchase-alert error">
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X size={17} />
          </button>
        </div>
      )}

      <div className="purchase-toolbar">
        <div className="purchase-branch-select">
          <label htmlFor="purchase-branch">Select Branch</label>
          <select
            id="purchase-branch"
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
          className="purchase-refresh-btn"
          onClick={() => loadPurchases()}
          disabled={loading}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      <div className="purchase-stats-grid">
        <article className="purchase-stat-card">
          <span className="purchase-stat-icon purple">
            <ClipboardList size={21} />
          </span>
          <div>
            <span>Total Purchases</span>
            <strong>{stats.total}</strong>
          </div>
        </article>

        <article className="purchase-stat-card">
          <span className="purchase-stat-icon green">
            <CheckCircle size={21} />
          </span>
          <div>
            <span>Received</span>
            <strong>{stats.received}</strong>
          </div>
        </article>

        <article className="purchase-stat-card">
          <span className="purchase-stat-icon orange">
            <Clock size={21} />
          </span>
          <div>
            <span>Pending Drafts</span>
            <strong>{stats.pending}</strong>
          </div>
        </article>

        <article className="purchase-stat-card">
          <span className="purchase-stat-icon blue">
            <IndianRupee size={21} />
          </span>
          <div>
            <span>Outstanding Balance</span>
            <strong>{formatCurrency(stats.outstanding)}</strong>
          </div>
        </article>
      </div>

      <section className="purchase-content-card">
        <div className="purchase-content-header">
          <div>
            <h2>Purchase Records</h2>
            <p>View and manage your supplier purchases.</p>
          </div>
        </div>

        <div className="purchase-filters">
          <div className="purchase-search">
            <Search size={18} />
            <input
              placeholder="Search purchase number or supplier..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter purchase status"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="RECEIVED">Received</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <div className="purchase-state">
            <RefreshCw className="purchase-spin" size={27} />
            <p>Loading purchase records...</p>
          </div>
        ) : !branchId ? (
          <div className="purchase-state">
            <Package size={38} />
            <h3>No active branch found</h3>
            <p>Create or activate a branch first.</p>
          </div>
        ) : filteredPurchases.length === 0 ? (
          <div className="purchase-state">
            <ShoppingBag size={40} />
            <h3>No purchases found</h3>
            <p>Create your first purchase to see it here.</p>
            <button
              className="purchase-primary-btn"
              onClick={() => setShowCreateModal(true)}
              disabled={suppliers.length === 0}
            >
              <Plus size={17} />
              Create Purchase
            </button>
          </div>
        ) : (
          <div className="purchase-table-wrapper">
            <table className="purchase-table">
              <thead>
                <tr>
                  <th>PURCHASE NUMBER</th>
                  <th>SUPPLIER</th>
                  <th>DATE</th>
                  <th>GRAND TOTAL</th>
                  <th>PAID</th>
                  <th>BALANCE</th>
                  <th>STATUS</th>
                  <th>PAYMENT</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {filteredPurchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <td>
                      <strong>{purchase.purchase_number}</strong>
                      <small>
                        {purchase.supplier_invoice_number || "No supplier invoice"}
                      </small>
                    </td>

                    <td>{purchase.supplier_name || "Supplier"}</td>

                    <td>{formatDate(purchase.purchase_date)}</td>

                    <td>
                      <strong>{formatCurrency(purchase.grand_total)}</strong>
                    </td>

                    <td>{formatCurrency(purchase.amount_paid)}</td>

                    <td>{formatCurrency(purchase.balance_due)}</td>

                    <td>
                      <span
                        className={`purchase-status ${statusClass(
                          purchase.status
                        )}`}
                      >
                        {purchase.status}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`purchase-status ${statusClass(
                          purchase.payment_status
                        )}`}
                      >
                        {purchase.payment_status}
                      </span>
                    </td>

                    <td>
                      <div className="purchase-actions">
                        <button
                          title="View details"
                          onClick={() => openDetails(purchase)}
                        >
                          <Eye size={16} />
                        </button>

                        {purchase.status === "DRAFT" && (
                          <>
                            <button
                              title="Receive purchase"
                              onClick={() => receivePurchase(purchase)}
                              disabled={saving}
                            >
                              <Truck size={16} />
                            </button>

                            <button
                              title="Cancel purchase"
                              onClick={() => cancelPurchase(purchase)}
                              disabled={saving}
                            >
                              <Ban size={16} />
                            </button>
                          </>
                        )}

                        {purchase.status === "RECEIVED" &&
                          Number(purchase.balance_due) > 0 && (
                            <button
                              title="Record payment"
                              onClick={() => openPaymentModal(purchase)}
                              disabled={saving}
                            >
                              <CreditCard size={16} />
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create purchase modal */}
      {showCreateModal && (
        <div className="purchase-modal-overlay">
          <div className="purchase-modal purchase-create-modal">
            <div className="purchase-modal-header">
              <div>
                <h2>Create Purchase</h2>
                <p>Enter supplier and purchased inventory details.</p>
              </div>
              <button
                onClick={() => !saving && setShowCreateModal(false)}
                disabled={saving}
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={createPurchase}>
              <div className="purchase-form-grid">
                <label>
                  Supplier *
                  <select
                    value={purchaseForm.supplier_id}
                    onChange={(event) =>
                      setPurchaseForm({
                        ...purchaseForm,
                        supplier_id: event.target.value,
                      })
                    }
                    required
                  >
                    <option value="">Select Supplier</option>
                    {suppliers
                      .filter((supplier) => Number(supplier.is_active) === 1)
                      .map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.supplier_name}
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  Purchase Date *
                  <input
                    type="date"
                    value={purchaseForm.purchase_date}
                    onChange={(event) =>
                      setPurchaseForm({
                        ...purchaseForm,
                        purchase_date: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <label>
                  Supplier Invoice Number
                  <input
                    value={purchaseForm.supplier_invoice_number}
                    onChange={(event) =>
                      setPurchaseForm({
                        ...purchaseForm,
                        supplier_invoice_number: event.target.value,
                      })
                    }
                    placeholder="e.g. INV-001"
                    maxLength={100}
                  />
                </label>

                <label>
                  Branch
                  <input
                    value={
                      branches.find(
                        (branch) => String(branch.id) === String(branchId)
                      )?.branch_name || ""
                    }
                    disabled
                  />
                </label>
              </div>

              <div className="purchase-items-heading">
                <div>
                  <h3>Purchase Items</h3>
                  <p>Add the ingredients and quantities purchased.</p>
                </div>

                <button
                  type="button"
                  className="purchase-secondary-btn"
                  onClick={addPurchaseItem}
                >
                  <Plus size={16} />
                  Add Item
                </button>
              </div>

              <div className="purchase-item-list">
                {purchaseItems.map((item, index) => (
                  <div className="purchase-item-row" key={index}>
                    <div className="purchase-item-row-heading">
                      <strong>Item {index + 1}</strong>
                      <button
                        type="button"
                        onClick={() => removePurchaseItem(index)}
                        disabled={purchaseItems.length === 1}
                        title="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="purchase-item-fields">
                      <label className="purchase-item-name">
                        Inventory Item *
                        <select
                          value={item.inventory_item_id}
                          onChange={(event) =>
                            updatePurchaseItem(
                              index,
                              "inventory_item_id",
                              event.target.value
                            )
                          }
                          required
                        >
                          <option value="">Select Item</option>
                          {inventoryItems
                            .filter(
                              (inventoryItem) =>
                                Number(inventoryItem.is_active) === 1
                            )
                            .map((inventoryItem) => (
                              <option
                                key={inventoryItem.id}
                                value={inventoryItem.id}
                              >
                                {inventoryItem.item_name} ({inventoryItem.unit})
                              </option>
                            ))}
                        </select>
                      </label>

                      <label>
                        Quantity *
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={item.quantity}
                          onChange={(event) =>
                            updatePurchaseItem(
                              index,
                              "quantity",
                              event.target.value
                            )
                          }
                          required
                        />
                      </label>

                      <label>
                        Unit Cost (₹) *
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unit_cost}
                          onChange={(event) =>
                            updatePurchaseItem(
                              index,
                              "unit_cost",
                              event.target.value
                            )
                          }
                          required
                        />
                      </label>

                      <label>
                        GST %
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.gst_rate}
                          onChange={(event) =>
                            updatePurchaseItem(
                              index,
                              "gst_rate",
                              event.target.value
                            )
                          }
                        />
                      </label>

                      <label>
                        Discount (₹)
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.discount_amount}
                          onChange={(event) =>
                            updatePurchaseItem(
                              index,
                              "discount_amount",
                              event.target.value
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <label className="purchase-notes-field">
                Notes
                <textarea
                  rows={2}
                  value={purchaseForm.notes}
                  onChange={(event) =>
                    setPurchaseForm({
                      ...purchaseForm,
                      notes: event.target.value,
                    })
                  }
                  placeholder="Optional purchase notes"
                />
              </label>

              <div className="purchase-total-box">
                <div>
                  <span>Subtotal</span>
                  <strong>{formatCurrency(totals.subtotal)}</strong>
                </div>
                <div>
                  <span>Discount</span>
                  <strong>{formatCurrency(totals.discount)}</strong>
                </div>
                <div>
                  <span>GST</span>
                  <strong>{formatCurrency(totals.tax)}</strong>
                </div>
                <div className="grand-total">
                  <span>Grand Total</span>
                  <strong>{formatCurrency(totals.grandTotal)}</strong>
                </div>
              </div>

              {error && (
                <div className="purchase-alert error">{error}</div>
              )}

              <div className="purchase-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button type="submit" disabled={saving}>
                  {saving ? "Creating..." : "Save Purchase Draft"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment modal */}
      {showPaymentModal && selectedPurchase && (
        <div className="purchase-modal-overlay">
          <div className="purchase-modal purchase-small-modal">
            <div className="purchase-modal-header">
              <div>
                <h2>Record Payment</h2>
                <p>{selectedPurchase.purchase_number}</p>
              </div>

              <button onClick={() => setShowPaymentModal(false)}>
                <X size={21} />
              </button>
            </div>

            <form onSubmit={addPayment}>
              <div className="payment-balance">
                <span>Outstanding Balance</span>
                <strong>
                  {formatCurrency(selectedPurchase.balance_due)}
                </strong>
              </div>

              <label>
                Payment Method *
                <select
                  value={paymentForm.payment_method}
                  onChange={(event) =>
                    setPaymentForm({
                      ...paymentForm,
                      payment_method: event.target.value,
                    })
                  }
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>

              <label>
                Payment Amount (₹) *
                <input
                  type="number"
                  min="0.01"
                  max={Number(selectedPurchase.balance_due)}
                  step="0.01"
                  value={paymentForm.amount}
                  onChange={(event) =>
                    setPaymentForm({
                      ...paymentForm,
                      amount: event.target.value,
                    })
                  }
                  required
                />
              </label>

              <label>
                Transaction Reference
                <input
                  value={paymentForm.transaction_reference}
                  onChange={(event) =>
                    setPaymentForm({
                      ...paymentForm,
                      transaction_reference: event.target.value,
                    })
                  }
                  placeholder="Optional reference number"
                />
              </label>

              <label>
                Payment Notes
                <textarea
                  rows={2}
                  value={paymentForm.payment_notes}
                  onChange={(event) =>
                    setPaymentForm({
                      ...paymentForm,
                      payment_notes: event.target.value,
                    })
                  }
                />
              </label>

              <div className="purchase-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Record Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Purchase details modal */}
      {showDetailsModal && selectedPurchase && (
        <div className="purchase-modal-overlay">
          <div className="purchase-modal purchase-details-modal">
            <div className="purchase-modal-header">
              <div>
                <h2>Purchase Details</h2>
                <p>{selectedPurchase.purchase_number}</p>
              </div>

              <button onClick={() => setShowDetailsModal(false)}>
                <X size={21} />
              </button>
            </div>

            <div className="purchase-details-grid">
              <div>
                <span>Supplier</span>
                <strong>{selectedPurchase.supplier_name || "—"}</strong>
              </div>
              <div>
                <span>Purchase Date</span>
                <strong>
                  {formatDate(selectedPurchase.purchase_date)}
                </strong>
              </div>
              <div>
                <span>Status</span>
                <strong>{selectedPurchase.status || "—"}</strong>
              </div>
              <div>
                <span>Payment Status</span>
                <strong>{selectedPurchase.payment_status || "—"}</strong>
              </div>
              <div>
                <span>Grand Total</span>
                <strong>{formatCurrency(selectedPurchase.grand_total)}</strong>
              </div>
              <div>
                <span>Amount Paid</span>
                <strong>{formatCurrency(selectedPurchase.amount_paid)}</strong>
              </div>
              <div>
                <span>Balance Due</span>
                <strong>{formatCurrency(selectedPurchase.balance_due)}</strong>
              </div>
            </div>

            <h3 className="purchase-details-subtitle">Purchased Items</h3>

            {Array.isArray(selectedPurchase.items) &&
            selectedPurchase.items.length > 0 ? (
              <div className="purchase-table-wrapper">
                <table className="purchase-table">
                  <thead>
                    <tr>
                      <th>ITEM</th>
                      <th>QUANTITY</th>
                      <th>UNIT COST</th>
                      <th>TOTAL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPurchase.items.map((item, index) => (
                      <tr key={item.id || index}>
                        <td>{item.item_name}</td>
                        <td>{item.quantity} {item.unit}</td>
                        <td>{formatCurrency(item.unit_cost)}</td>
                        <td>{formatCurrency(item.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="purchase-state">
                <p>No item details were returned by the server.</p>
              </div>
            )}

            <div className="purchase-modal-footer">
              <button onClick={() => setShowDetailsModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

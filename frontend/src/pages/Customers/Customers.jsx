
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Users,
  UserRound,
  Building2,
  Phone,
  Mail,
  MapPin,
  Pencil,
  Trash2,
  Eye,
  X,
  RefreshCw,
  ShoppingBag,
  IndianRupee,
  CheckCircle2,
  Clock,
  AlertCircle,
} from "lucide-react";

import api from "../../services/api";
import "./Customers.css";

const emptyForm = {
  customer_type: "INDIVIDUAL",
  customer_name: "",
  phone: "",
  email: "",
  gst_number: "",
  address: "",
  city: "",
  state: "",
  postal_code: "",
  opening_balance: "0",
  notes: "",
};

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
};

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const [historyCustomer, setHistoryCustomer] = useState(null);
  const [historyOrders, setHistoryOrders] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Load customers
  const loadCustomers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/customers");

      setCustomers(response.data?.customers || []);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load customers."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  // Dashboard statistics
  const stats = useMemo(
    () => ({
      total: customers.length,

      active: customers.filter(
        (customer) => Number(customer.is_active) === 1
      ).length,

      businesses: customers.filter(
        (customer) => customer.customer_type === "BUSINESS"
      ).length,

      outstanding: customers.reduce(
        (sum, customer) =>
          sum + Number(customer.outstanding_balance || 0),
        0
      ),
    }),
    [customers]
  );

  // Search and filters
  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();

    return customers.filter((customer) => {
      const matchesSearch =
        !term ||
        [
          customer.customer_name,
          customer.phone,
          customer.email,
          customer.gst_number,
          customer.city,
        ].some((value) =>
          String(value || "").toLowerCase().includes(term)
        );

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" &&
          Number(customer.is_active) === 1) ||
        (statusFilter === "INACTIVE" &&
          Number(customer.is_active) === 0);

      const matchesType =
        typeFilter === "ALL" ||
        customer.customer_type === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [customers, search, statusFilter, typeFilter]);

  // Open create form
  const openCreateForm = () => {
    setEditingCustomer(null);
    setForm({ ...emptyForm });
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  // Open edit form
  const openEditForm = (customer) => {
    setEditingCustomer(customer);

    setForm({
      customer_type: customer.customer_type || "INDIVIDUAL",
      customer_name: customer.customer_name || "",
      phone: customer.phone || "",
      email: customer.email || "",
      gst_number: customer.gst_number || "",
      address: customer.address || "",
      city: customer.city || "",
      state: customer.state || "",
      postal_code: customer.postal_code || "",
      opening_balance: String(customer.opening_balance ?? 0),
      notes: customer.notes || "",
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  };

  // Form input changes
  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  // Create or update customer
  const saveCustomer = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!form.customer_name.trim()) {
      setError("Please enter the customer name.");
      return;
    }

    if (
      !Number.isFinite(Number(form.opening_balance)) ||
      Number(form.opening_balance) < 0
    ) {
      setError("Please enter a valid opening balance.");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        ...form,
        customer_name: form.customer_name.trim(),
        opening_balance: Number(form.opening_balance || 0),
      };

      if (editingCustomer) {
        await api.put(
          `/customers/${editingCustomer.id}`,
          payload
        );

        setSuccess("Customer updated successfully.");
      } else {
        await api.post("/customers", payload);

        setSuccess("Customer added successfully.");
      }

      setShowForm(false);
      setEditingCustomer(null);
      setForm({ ...emptyForm });

      await loadCustomers();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to save customer."
      );
    } finally {
      setSaving(false);
    }
  };

  // Activate or deactivate customer
  const toggleCustomerStatus = async (customer) => {
    const isActive = Number(customer.is_active) === 1;

    const action = isActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${customer.customer_name}?`
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      // Both actions use PUT.
      // This avoids the old DELETE/deactivation confusion.
      await api.put(`/customers/${customer.id}`, {
        is_active: isActive ? 0 : 1,
      });

      setSuccess(
        isActive
          ? "Customer deactivated successfully."
          : "Customer activated successfully."
      );

      await loadCustomers();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          `Unable to ${action} customer.`
      );
    }
  };

  // Permanently delete customer
  const permanentlyDeleteCustomer = async (customer) => {
    const confirmed = window.confirm(
      `Permanently delete ${customer.customer_name}?\n\n` +
        "This action cannot be undone.\n\n" +
        "Customers with linked orders cannot be permanently deleted."
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await api.delete(
        `/customers/${customer.id}?permanent=true`
      );

      setSuccess("Customer permanently deleted.");

      await loadCustomers();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to permanently delete customer."
      );
    }
  };

  // View customer order history
  const viewHistory = async (customer) => {
    setHistoryCustomer(customer);
    setHistoryOrders([]);
    setHistoryLoading(true);
    setError("");

    try {
      const response = await api.get(
        `/customers/${customer.id}/orders`
      );

      setHistoryOrders(response.data?.orders || []);

      if (response.data?.customer) {
        setHistoryCustomer(response.data.customer);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load customer history."
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="customers-page">
      {/* Page heading */}
      <div className="customers-heading">
        <div>
          <span className="customers-eyebrow">
            RELATIONSHIP MANAGEMENT
          </span>

          <h1>Customer Management</h1>

          <p>
            Manage customer profiles, contact details and order history.
          </p>
        </div>

        <div className="customers-heading-actions">
          <button
            className="customer-refresh-btn"
            onClick={loadCustomers}
            title="Refresh"
            disabled={loading}
          >
            <RefreshCw size={17} />
          </button>

          <button
            className="customer-primary-btn"
            onClick={openCreateForm}
          >
            <Plus size={18} />
            Add Customer
          </button>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="customer-alert customer-alert-error">
          <AlertCircle size={18} />

          <span>{error}</span>

          <button onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Success message */}
      {success && (
        <div className="customer-alert customer-alert-success">
          <CheckCircle2 size={18} />

          <span>{success}</span>

          <button onClick={() => setSuccess("")}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Statistics */}
      <div className="customer-stats">
        <div className="customer-stat-card">
          <div className="customer-stat-icon green">
            <Users size={21} />
          </div>

          <div>
            <span>Total Customers</span>
            <strong>{stats.total}</strong>
          </div>
        </div>

        <div className="customer-stat-card">
          <div className="customer-stat-icon blue">
            <UserRound size={21} />
          </div>

          <div>
            <span>Active Customers</span>
            <strong>{stats.active}</strong>
          </div>
        </div>

        <div className="customer-stat-card">
          <div className="customer-stat-icon purple">
            <Building2 size={21} />
          </div>

          <div>
            <span>Business Customers</span>
            <strong>{stats.businesses}</strong>
          </div>
        </div>

        <div className="customer-stat-card">
          <div className="customer-stat-icon orange">
            <IndianRupee size={21} />
          </div>

          <div>
            <span>Outstanding Balance</span>
            <strong>{formatCurrency(stats.outstanding)}</strong>
          </div>
        </div>
      </div>

      {/* Search and filters */}
      <div className="customer-toolbar">
        <div className="customer-search">
          <Search size={18} />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, phone, email, GST or city..."
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>

        <select
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
        >
          <option value="ALL">All types</option>
          <option value="INDIVIDUAL">Individual</option>
          <option value="BUSINESS">Business</option>
        </select>
      </div>

      {/* Customer directory */}
      <div className="customer-table-card">
        <div className="customer-table-heading">
          <div>
            <h2>Customer Directory</h2>

            <p>
              {filteredCustomers.length} customer(s) found
            </p>
          </div>
        </div>

        {loading ? (
          <div className="customer-empty">
            <RefreshCw
              className="customer-spin"
              size={25}
            />
            <p>Loading customers...</p>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="customer-empty">
            <Users size={36} />

            <h3>No customers found</h3>

            <p>
              Try changing your search or add a new customer.
            </p>

            <button
              className="customer-primary-btn"
              onClick={openCreateForm}
            >
              <Plus size={17} />
              Add Customer
            </button>
          </div>
        ) : (
          <div className="customer-table-scroll">
            <table className="customer-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>Location</th>
                  <th>Orders</th>
                  <th>Outstanding</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredCustomers.map((customer) => {
                  const isActive =
                    Number(customer.is_active) === 1;

                  return (
                    <tr key={customer.id}>
                      <td>
                        <div className="customer-name-cell">
                          <div className="customer-avatar">
                            {customer.customer_type === "BUSINESS" ? (
                              <Building2 size={18} />
                            ) : (
                              <UserRound size={18} />
                            )}
                          </div>

                          <div>
                            <strong>
                              {customer.customer_name}
                            </strong>

                            <span>
                              {customer.customer_type === "BUSINESS"
                                ? "Business"
                                : "Individual"}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="customer-contact-cell">
                          {customer.phone && (
                            <span>
                              <Phone size={13} />
                              {customer.phone}
                            </span>
                          )}

                          {customer.email && (
                            <span>
                              <Mail size={13} />
                              {customer.email}
                            </span>
                          )}

                          {!customer.phone &&
                            !customer.email &&
                            "—"}
                        </div>
                      </td>

                      <td>
                        <span className="customer-location">
                          <MapPin size={14} />

                          {[
                            customer.city,
                            customer.state,
                          ]
                            .filter(Boolean)
                            .join(", ") || "—"}
                        </span>
                      </td>

                      <td>
                        {Number(customer.total_orders || 0)}
                      </td>

                      <td className="customer-balance">
                        {formatCurrency(
                          customer.outstanding_balance
                        )}
                      </td>

                      <td>
                        <span
                          className={`customer-status ${
                            isActive ? "active" : "inactive"
                          }`}
                        >
                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td>
                        <div className="customer-actions">
                          {/* View history */}
                          <button
                            title="Order history"
                            onClick={() => viewHistory(customer)}
                          >
                            <Eye size={16} />
                          </button>

                          {/* Edit */}
                          <button
                            title="Edit customer"
                            onClick={() => openEditForm(customer)}
                          >
                            <Pencil size={16} />
                          </button>

                          {/* Activate / Deactivate */}
                          <button
                            title={
                              isActive
                                ? "Deactivate customer"
                                : "Activate customer"
                            }
                            className={
                              isActive ? "deactivate" : "activate"
                            }
                            onClick={() =>
                              toggleCustomerStatus(customer)
                            }
                          >
                            {isActive ? (
                              <X size={16} />
                            ) : (
                              <CheckCircle2 size={16} />
                            )}
                          </button>

                          {/* Permanent delete */}
                          <button
                            title="Permanently delete customer"
                            className="permanent-delete"
                            onClick={() =>
                              permanentlyDeleteCustomer(customer)
                            }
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
      </div>

      {/* Add / Edit customer modal */}
      {showForm && (
        <div
          className="customer-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowForm(false);
            }
          }}
        >
          <div className="customer-modal">
            <div className="customer-modal-header">
              <div>
                <h2>
                  {editingCustomer
                    ? "Edit Customer"
                    : "Add New Customer"}
                </h2>

                <p>
                  Enter the customer's information below.
                </p>
              </div>

              <button onClick={() => setShowForm(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveCustomer}>
              <div className="customer-form-grid">
                <label className="customer-form-full">
                  Customer Type

                  <select
                    name="customer_type"
                    value={form.customer_type}
                    onChange={handleFormChange}
                  >
                    <option value="INDIVIDUAL">
                      Individual
                    </option>

                    <option value="BUSINESS">
                      Business
                    </option>
                  </select>
                </label>

                <label className="customer-form-full">
                  Customer Name *

                  <input
                    name="customer_name"
                    value={form.customer_name}
                    onChange={handleFormChange}
                    required
                    maxLength={150}
                    placeholder="Enter customer name"
                  />
                </label>

                <label>
                  Phone Number

                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleFormChange}
                    maxLength={30}
                    placeholder="Phone number"
                  />
                </label>

                <label>
                  Email Address

                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleFormChange}
                    maxLength={150}
                    placeholder="Email address"
                  />
                </label>

                {form.customer_type === "BUSINESS" && (
                  <label className="customer-form-full">
                    GST Number

                    <input
                      name="gst_number"
                      value={form.gst_number}
                      onChange={handleFormChange}
                      maxLength={20}
                      placeholder="GSTIN"
                    />
                  </label>
                )}

                <label className="customer-form-full">
                  Address

                  <textarea
                    name="address"
                    value={form.address}
                    onChange={handleFormChange}
                    rows={2}
                    placeholder="Street address"
                  />
                </label>

                <label>
                  City

                  <input
                    name="city"
                    value={form.city}
                    onChange={handleFormChange}
                    maxLength={100}
                    placeholder="City"
                  />
                </label>

                <label>
                  State

                  <input
                    name="state"
                    value={form.state}
                    onChange={handleFormChange}
                    maxLength={100}
                    placeholder="State"
                  />
                </label>

                <label>
                  Postal Code

                  <input
                    name="postal_code"
                    value={form.postal_code}
                    onChange={handleFormChange}
                    maxLength={20}
                    placeholder="PIN code"
                  />
                </label>

                <label>
                  Opening Balance (₹)

                  <input
                    type="number"
                    name="opening_balance"
                    value={form.opening_balance}
                    onChange={handleFormChange}
                    min="0"
                    step="0.01"
                  />
                </label>

                <label className="customer-form-full">
                  Notes

                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={handleFormChange}
                    rows={3}
                    placeholder="Additional notes (optional)"
                  />
                </label>
              </div>

              {error && (
                <div className="customer-form-error">
                  {error}
                </div>
              )}

              <div className="customer-modal-footer">
                <button
                  type="button"
                  className="customer-cancel-btn"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="customer-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingCustomer
                      ? "Update Customer"
                      : "Save Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer order history modal */}
      {historyCustomer && (
        <div
          className="customer-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setHistoryCustomer(null);
            }
          }}
        >
          <div className="customer-modal customer-history-modal">
            <div className="customer-modal-header">
              <div>
                <h2>Customer Order History</h2>

                <p>{historyCustomer.customer_name}</p>
              </div>

              <button onClick={() => setHistoryCustomer(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="customer-history-summary">
              <div>
                <span>Total Orders</span>
                <strong>{historyOrders.length}</strong>
              </div>

              <div>
                <span>Opening Balance</span>
                <strong>
                  {formatCurrency(historyCustomer.opening_balance)}
                </strong>
              </div>

              <div>
                <span>Outstanding</span>
                <strong>
                  {formatCurrency(
                    historyCustomer.outstanding_balance
                  )}
                </strong>
              </div>
            </div>

            {historyLoading ? (
              <div className="customer-empty">
                <RefreshCw
                  className="customer-spin"
                  size={24}
                />
                <p>Loading order history...</p>
              </div>
            ) : historyOrders.length === 0 ? (
              <div className="customer-empty">
                <ShoppingBag size={34} />

                <h3>No orders yet</h3>

                <p>
                  Orders linked to this customer will appear here.
                </p>
              </div>
            ) : (
              <div className="customer-history-list">
                {historyOrders.map((order) => (
                  <div
                    className="customer-history-order"
                    key={order.id}
                  >
                    <div>
                      <strong>
                        {order.order_number ||
                          order.invoice_number ||
                          `Order #${order.id}`}
                      </strong>

                      <span>
                        <Clock size={13} />
                        {formatDate(
                          order.created_at || order.placed_at
                        )}
                      </span>
                    </div>

                    <div className="customer-history-order-right">
                      <strong>
                        {formatCurrency(order.grand_total)}
                      </strong>

                      <span
                        className={`customer-status ${
                          (order.order_status || "").toLowerCase()
                        }`}
                      >
                        {order.order_status || "—"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

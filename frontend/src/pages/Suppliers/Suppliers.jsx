
import { useEffect, useState } from "react";
import {
  Plus, Search, Pencil, Trash2, Truck, X, RefreshCw,
  Phone, Mail, MapPin
} from "lucide-react";
import api from "../../services/api";
import "./Suppliers.css";

const emptyForm = {
  supplier_name: "",
  contact_person: "",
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

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");

  const loadSuppliers = async () => {
    try {
      setLoading(true);
      const response = await api.get("/suppliers");
      const data = response.data?.suppliers || response.data?.data || [];
      setSuppliers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load suppliers.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSuppliers();
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
    setShowModal(true);
  };

  const openEdit = (supplier) => {
    setEditingId(supplier.id);
    setForm({
      ...emptyForm,
      ...supplier,
      opening_balance: String(supplier.opening_balance ?? 0),
    });
    setError("");
    setShowModal(true);
  };

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const saveSupplier = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        ...form,
        opening_balance: Number(form.opening_balance || 0),
      };

      if (editingId) {
        await api.put(`/suppliers/${editingId}`, payload);
      } else {
        await api.post("/suppliers", payload);
      }

      setShowModal(false);
      await loadSuppliers();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save supplier.");
    } finally {
      setSaving(false);
    }
  };

  const deactivateSupplier = async (supplier) => {
    if (!window.confirm(`Deactivate ${supplier.supplier_name}?`)) return;

    try {
      await api.delete(`/suppliers/${supplier.id}`);
      await loadSuppliers();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to deactivate supplier.");
    }
  };

  const filteredSuppliers = suppliers.filter((supplier) => {
    const term = search.toLowerCase();
    return [
      supplier.supplier_name,
      supplier.contact_person,
      supplier.phone,
      supplier.email,
      supplier.gst_number,
    ].some((value) => String(value || "").toLowerCase().includes(term));
  });

  const currency = (value) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
    }).format(Number(value || 0));

  return (
    <div className="suppliers-page">
      <div className="suppliers-header">
        <div>
          <span className="suppliers-eyebrow">PURCHASE MANAGEMENT</span>
          <h1>Suppliers</h1>
          <p>Manage your restaurant's supplier information.</p>
        </div>
        <button className="supplier-primary-btn" onClick={openAdd}>
          <Plus size={18} /> Add Supplier
        </button>
      </div>

      <div className="supplier-stats">
        <div className="supplier-stat-card">
          <span>Total Suppliers</span>
          <strong>{suppliers.length}</strong>
          <Truck size={23} />
        </div>
        <div className="supplier-stat-card">
          <span>Active Suppliers</span>
          <strong>{suppliers.filter((s) => Number(s.is_active) === 1).length}</strong>
          <span className="supplier-stat-dot" />
        </div>
      </div>

      {error && <div className="supplier-error">{error}</div>}

      <div className="supplier-toolbar">
        <div className="supplier-search">
          <Search size={18} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers, phone, email or GST..."
          />
        </div>
        <button className="supplier-refresh-btn" onClick={loadSuppliers}>
          <RefreshCw size={17} /> Refresh
        </button>
      </div>

      <div className="supplier-table-card">
        {loading ? (
          <div className="supplier-empty">Loading suppliers...</div>
        ) : filteredSuppliers.length === 0 ? (
          <div className="supplier-empty">
            <Truck size={35} />
            <strong>No suppliers found</strong>
            <span>Add a supplier to get started.</span>
          </div>
        ) : (
          <div className="supplier-table-scroll">
            <table className="supplier-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Contact</th>
                  <th>GST Number</th>
                  <th>Opening Balance</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSuppliers.map((supplier) => (
                  <tr key={supplier.id}>
                    <td>
                      <strong>{supplier.supplier_name}</strong>
                      <small>{supplier.city || "—"}{supplier.state ? `, ${supplier.state}` : ""}</small>
                    </td>
                    <td>
                      <div className="supplier-contact">
                        <span><Phone size={13} /> {supplier.phone || "—"}</span>
                        <span><Mail size={13} /> {supplier.email || "—"}</span>
                      </div>
                    </td>
                    <td>{supplier.gst_number || "—"}</td>
                    <td>{currency(supplier.opening_balance)}</td>
                    <td>
                      <span className={`supplier-status ${Number(supplier.is_active) === 1 ? "active" : "inactive"}`}>
                        {Number(supplier.is_active) === 1 ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="supplier-actions">
                        <button title="Edit" onClick={() => openEdit(supplier)}>
                          <Pencil size={16} />
                        </button>
                        {Number(supplier.is_active) === 1 && (
                          <button
                            className="delete"
                            title="Deactivate"
                            onClick={() => deactivateSupplier(supplier)}
                          >
                            <Trash2 size={16} />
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
      </div>

      {showModal && (
        <div className="supplier-modal-overlay">
          <div className="supplier-modal">
            <div className="supplier-modal-header">
              <div>
                <h2>{editingId ? "Edit Supplier" : "Add Supplier"}</h2>
                <p>Enter supplier details below.</p>
              </div>
              <button onClick={() => setShowModal(false)}><X /></button>
            </div>

            <form onSubmit={saveSupplier}>
              <div className="supplier-form-grid">
                <label className="full">
                  Supplier Name *
                  <input name="supplier_name" value={form.supplier_name} onChange={updateField} required maxLength={150} />
                </label>
                <label>
                  Contact Person
                  <input name="contact_person" value={form.contact_person || ""} onChange={updateField} />
                </label>
                <label>
                  Phone
                  <input name="phone" value={form.phone || ""} onChange={updateField} />
                </label>
                <label>
                  Email
                  <input name="email" type="email" value={form.email || ""} onChange={updateField} />
                </label>
                <label>
                  GST Number
                  <input name="gst_number" value={form.gst_number || ""} onChange={updateField} />
                </label>
                <label className="full">
                  Address
                  <input name="address" value={form.address || ""} onChange={updateField} />
                </label>
                <label>
                  City
                  <input name="city" value={form.city || ""} onChange={updateField} />
                </label>
                <label>
                  State
                  <input name="state" value={form.state || ""} onChange={updateField} />
                </label>
                <label>
                  Postal Code
                  <input name="postal_code" value={form.postal_code || ""} onChange={updateField} />
                </label>
                <label>
                  Opening Balance (₹)
                  <input name="opening_balance" type="number" min="0" step="0.01" value={form.opening_balance} onChange={updateField} />
                </label>
                <label className="full">
                  Notes
                  <textarea name="notes" rows="3" value={form.notes || ""} onChange={updateField} />
                </label>
              </div>

              {error && <div className="supplier-error">{error}</div>}

              <div className="supplier-modal-actions">
                <button type="button" className="supplier-cancel-btn" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="supplier-primary-btn" disabled={saving}>
                  {saving ? "Saving..." : editingId ? "Update Supplier" : "Save Supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

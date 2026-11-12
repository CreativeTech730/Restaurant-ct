
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Utensils,
  Users,
  Pencil,
  Power,
  RefreshCw,
  X,
  CheckCircle2,
  Clock,
  Sparkles,
} from "lucide-react";
import api from "../../services/api";
import "./Tables.css";

const emptyForm = {
  table_number: "",
  capacity: 4,
  section_name: "",
};

const statuses = ["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING"];

function Tables() {
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [tables, setTables] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadBranches = async () => {
    try {
      const response = await api.get("/branches");
      const activeBranches = (response.data.branches || []).filter(
        (branch) => Boolean(Number(branch.is_active))
      );

      setBranches(activeBranches);

      if (activeBranches.length > 0) {
        setBranchId((current) =>
          current && activeBranches.some((b) => String(b.id) === String(current))
            ? current
            : String(activeBranches[0].id)
        );
      } else {
        setBranchId("");
        setTables([]);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load branches.");
    }
  };

  const loadTables = async () => {
    if (!branchId) {
      setTables([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await api.get("/tables", {
        params: { branchId },
      });

      setTables(response.data.tables || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load tables.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
  }, []);

  useEffect(() => {
    loadTables();
  }, [branchId]);

  const filteredTables = useMemo(() => {
    const term = search.trim().toLowerCase();

    return tables.filter((table) => {
      const matchesStatus = filter === "ALL" || table.status === filter;

      const matchesSearch =
        !term ||
        String(table.table_number).toLowerCase().includes(term) ||
        String(table.section_name || "").toLowerCase().includes(term);

      return matchesStatus && matchesSearch;
    });
  }, [tables, search, filter]);

  const counts = {
    total: tables.length,
    AVAILABLE: tables.filter((t) => t.status === "AVAILABLE").length,
    OCCUPIED: tables.filter((t) => t.status === "OCCUPIED").length,
    RESERVED: tables.filter((t) => t.status === "RESERVED").length,
    CLEANING: tables.filter((t) => t.status === "CLEANING").length,
  };

  const openAddModal = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
    setShowModal(true);
  };

  const openEditModal = (table) => {
    setForm({
      table_number: table.table_number || "",
      capacity: table.capacity || 4,
      section_name: table.section_name || "",
    });
    setEditingId(table.id);
    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!branchId) {
      setError("Please select a branch.");
      return;
    }

    if (!form.table_number.trim()) {
      setError("Table number is required.");
      return;
    }

    const capacity = Number(form.capacity);

    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) {
      setError("Capacity must be between 1 and 100.");
      return;
    }

    const payload = {
      branch_id: Number(branchId),
      table_number: form.table_number.trim(),
      capacity,
      section_name: form.section_name.trim(),
    };

    try {
      setSaving(true);
      setError("");
      setMessage("");

      if (editingId) {
        await api.put(`/tables/${editingId}`, payload);
        setMessage("Table updated successfully.");
      } else {
        await api.post("/tables", payload);
        setMessage("Table created successfully.");
      }

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);
      await loadTables();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save table.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (table, status) => {
    try {
      setError("");
      setMessage("");

      await api.patch(`/tables/${table.id}/status`, {
        branch_id: Number(branchId),
        status,
      });

      setMessage(`${table.table_number} status changed to ${status}.`);
      await loadTables();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update table status.");
    }
  };

  const handleDeactivate = async (table) => {
    const confirmed = window.confirm(
      `Are you sure you want to deactivate ${table.table_number}?`
    );

    if (!confirmed) return;

    try {
      setError("");
      setMessage("");

      await api.delete(`/tables/${table.id}`, {
        data: { branch_id: Number(branchId) },
      });

      setMessage("Table deactivated successfully.");
      await loadTables();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to deactivate table.");
    }
  };

  const statusIcon = (status) => {
    if (status === "AVAILABLE") return <CheckCircle2 size={17} />;
    if (status === "OCCUPIED") return <Users size={17} />;
    if (status === "RESERVED") return <Clock size={17} />;
    return <Sparkles size={17} />;
  };

  return (
    <div className="tables-page">
      <div className="tables-heading">
        <div>
          <span className="tables-eyebrow">RESTAURANT MANAGEMENT</span>
          <h1>Table Management</h1>
          <p>Manage your dining tables, seating capacity and table status.</p>
        </div>

        <button
          className="tables-primary-btn"
          onClick={openAddModal}
          disabled={!branchId}
        >
          <Plus size={18} />
          Add Table
        </button>
      </div>

      {message && (
        <div className="tables-alert tables-alert-success">
          {message}
          <button onClick={() => setMessage("")} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {error && !showModal && (
        <div className="tables-alert tables-alert-error">
          {error}
          <button onClick={() => setError("")} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="tables-toolbar">
        <div className="tables-branch-select">
          <label htmlFor="tables-branch">Select Branch</label>
          <select
            id="tables-branch"
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
          >
            {branches.length === 0 && <option value="">No active branches</option>}
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.branch_name}
              </option>
            ))}
          </select>
        </div>

        <button
          className="tables-refresh-btn"
          onClick={loadTables}
          disabled={loading || !branchId}
          title="Refresh tables"
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      <div className="tables-stats-grid">
        <div className="tables-stat-card">
          <span className="tables-stat-icon total"><Utensils size={20} /></span>
          <div><span>Total Tables</span><strong>{counts.total}</strong></div>
        </div>
        <div className="tables-stat-card">
          <span className="tables-stat-icon available"><CheckCircle2 size={20} /></span>
          <div><span>Available</span><strong>{counts.AVAILABLE}</strong></div>
        </div>
        <div className="tables-stat-card">
          <span className="tables-stat-icon occupied"><Users size={20} /></span>
          <div><span>Occupied</span><strong>{counts.OCCUPIED}</strong></div>
        </div>
        <div className="tables-stat-card">
          <span className="tables-stat-icon reserved"><Clock size={20} /></span>
          <div><span>Reserved</span><strong>{counts.RESERVED}</strong></div>
        </div>
        <div className="tables-stat-card">
          <span className="tables-stat-icon cleaning"><Sparkles size={20} /></span>
          <div><span>Cleaning</span><strong>{counts.CLEANING}</strong></div>
        </div>
      </div>

      <section className="tables-content-card">
        <div className="tables-content-header">
          <div>
            <h2>Dining Tables</h2>
            <p>View and update the status of your restaurant tables.</p>
          </div>
          <span className="tables-result-count">
            {filteredTables.length} table(s)
          </span>
        </div>

        <div className="tables-filter-row">
          <div className="tables-search">
            <Search size={18} />
            <input
              placeholder="Search table number or section..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="tables-status-filters">
            {["ALL", ...statuses].map((status) => (
              <button
                key={status}
                className={filter === status ? "selected" : ""}
                onClick={() => setFilter(status)}
              >
                {status === "ALL" ? "All" : status.replace("_", " ")}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="tables-state">
            <RefreshCw className="tables-loading-icon" size={26} />
            <p>Loading dining tables...</p>
          </div>
        ) : !branchId ? (
          <div className="tables-state">
            <Utensils size={38} />
            <h3>No active branch found</h3>
            <p>Create or activate a branch before adding dining tables.</p>
          </div>
        ) : filteredTables.length === 0 ? (
          <div className="tables-state">
            <Utensils size={38} />
            <h3>{search || filter !== "ALL" ? "No matching tables" : "No tables yet"}</h3>
            <p>
              {search || filter !== "ALL"
                ? "Try changing your search or status filter."
                : "Add your first dining table to get started."}
            </p>
            {!search && filter === "ALL" && (
              <button className="tables-primary-btn" onClick={openAddModal}>
                <Plus size={17} />
                Add First Table
              </button>
            )}
          </div>
        ) : (
          <div className="tables-grid">
            {filteredTables.map((table) => (
              <article
                className={`dining-table-card table-${table.status.toLowerCase()}`}
                key={table.id}
              >
                <div className="dining-table-top">
                  <div className="dining-table-icon">
                    <Utensils size={22} />
                  </div>
                  <span className={`dining-table-status status-${table.status.toLowerCase()}`}>
                    {statusIcon(table.status)}
                    {table.status.replace("_", " ")}
                  </span>
                </div>

                <h3>{table.table_number}</h3>
                <p className="dining-table-section">
                  {table.section_name || "Main Section"}
                </p>

                <div className="dining-table-capacity">
                  <Users size={17} />
                  <span>Seats {table.capacity} people</span>
                </div>

                <div className="dining-table-actions">
                  <button onClick={() => openEditModal(table)}>
                    <Pencil size={15} />
                    Edit
                  </button>

                  <select
                    aria-label={`Change status for ${table.table_number}`}
                    value={table.status}
                    onChange={(event) =>
                      handleStatusChange(table, event.target.value)
                    }
                  >
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {status.replace("_", " ")}
                      </option>
                    ))}
                  </select>

                  <button
                    className="table-deactivate-btn"
                    onClick={() => handleDeactivate(table)}
                    title="Deactivate table"
                    aria-label={`Deactivate ${table.table_number}`}
                  >
                    <Power size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {showModal && (
        <div className="tables-modal-overlay" onClick={closeModal}>
          <div className="tables-modal" onClick={(event) => event.stopPropagation()}>
            <div className="tables-modal-header">
              <div>
                <h2>{editingId ? "Edit Table" : "Add New Table"}</h2>
                <p>
                  {editingId
                    ? "Update dining table information."
                    : "Enter the details for your new dining table."}
                </p>
              </div>
              <button onClick={closeModal} disabled={saving} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="tables-form-grid">
                <label>
                  Table Number *
                  <input
                    name="table_number"
                    value={form.table_number}
                    onChange={handleChange}
                    placeholder="e.g. T1"
                    required
                  />
                </label>

                <label>
                  Seating Capacity *
                  <input
                    type="number"
                    name="capacity"
                    min="1"
                    max="100"
                    value={form.capacity}
                    onChange={handleChange}
                    required
                  />
                </label>

                <label className="tables-full-width">
                  Section Name
                  <input
                    name="section_name"
                    value={form.section_name}
                    onChange={handleChange}
                    placeholder="e.g. Indoor, Outdoor, AC Hall"
                  />
                </label>
              </div>

              {error && (
                <div className="tables-alert tables-alert-error">{error}</div>
              )}

              <div className="tables-modal-footer">
                <button
                  type="button"
                  className="tables-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tables-primary-btn"
                  disabled={saving}
                >
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Create Table"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Tables;


import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  MapPin,
  Pencil,
  Power,
  X,
  Building2,
  RefreshCw
} from "lucide-react";
import api from "../../services/api";
import "./Branches.css";

const emptyForm = {
  branch_code: "",
  branch_name: "",
  address: "",
  city: "",
  state: "",
  postal_code: "",
  phone: ""
};

function Branches() {
  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadBranches = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/branches");
      setBranches(response.data.branches || []);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load branches."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
  }, []);

  const filteredBranches = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return branches;

    return branches.filter((branch) =>
      [
        branch.branch_code,
        branch.branch_name,
        branch.city,
        branch.state
      ].some((value) => String(value || "").toLowerCase().includes(term))
    );
  }, [branches, search]);

  const openAddModal = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
    setMessage("");
    setShowModal(true);
  };

  const openEditModal = (branch) => {
    setForm({
      branch_code: branch.branch_code || "",
      branch_name: branch.branch_name || "",
      address: branch.address || "",
      city: branch.city || "",
      state: branch.state || "",
      postal_code: branch.postal_code || "",
      phone: branch.phone || ""
    });

    setEditingId(branch.id);
    setError("");
    setMessage("");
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

    setForm((previous) => ({
      ...previous,
      [name]: value
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.branch_code.trim() || !form.branch_name.trim()) {
      setError("Branch code and branch name are required.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      if (editingId) {
        await api.put(`/branches/${editingId}`, form);
        setMessage("Branch updated successfully.");
      } else {
        await api.post("/branches", form);
        setMessage("Branch created successfully.");
      }

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

      await loadBranches();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to save branch."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (branch) => {
    const currentlyActive = Boolean(Number(branch.is_active));

    const confirmed = window.confirm(
      `Are you sure you want to ${
        currentlyActive ? "deactivate" : "activate"
      } ${branch.branch_name}?`
    );

    if (!confirmed) return;

    try {
      setError("");
      setMessage("");

      await api.patch(`/branches/${branch.id}/status`, {
        is_active: !currentlyActive
      });

      setMessage(
        currentlyActive
          ? "Branch deactivated successfully."
          : "Branch activated successfully."
      );

      await loadBranches();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to update branch status."
      );
    }
  };

  const activeCount = branches.filter(
    (branch) => Boolean(Number(branch.is_active))
  ).length;

  const inactiveCount = branches.length - activeCount;

  return (
    <div className="branches-page">
      <div className="branches-heading">
        <div>
          <span className="branches-eyebrow">RESTAURANT MANAGEMENT</span>
          <h1>Branches</h1>
          <p>Manage all your restaurant locations in one place.</p>
        </div>

        <button className="branch-primary-btn" onClick={openAddModal}>
          <Plus size={18} />
          Add Branch
        </button>
      </div>

      {message && (
        <div className="branch-alert branch-alert-success">
          {message}
          <button onClick={() => setMessage("")} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {error && !showModal && (
        <div className="branch-alert branch-alert-error">
          {error}
          <button onClick={() => setError("")} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="branch-stat-grid">
        <div className="branch-stat-card">
          <div className="branch-stat-icon">
            <Building2 size={21} />
          </div>
          <div>
            <span>Total Branches</span>
            <strong>{branches.length}</strong>
          </div>
        </div>

        <div className="branch-stat-card">
          <div className="branch-stat-icon active-icon">
            <MapPin size={21} />
          </div>
          <div>
            <span>Active Branches</span>
            <strong>{activeCount}</strong>
          </div>
        </div>

        <div className="branch-stat-card">
          <div className="branch-stat-icon inactive-icon">
            <Power size={21} />
          </div>
          <div>
            <span>Inactive Branches</span>
            <strong>{inactiveCount}</strong>
          </div>
        </div>
      </div>

      <section className="branch-content-card">
        <div className="branch-content-header">
          <div>
            <h2>All Branches</h2>
            <p>View and manage your restaurant locations.</p>
          </div>

          <button
            className="branch-refresh-btn"
            onClick={loadBranches}
            disabled={loading}
            title="Refresh branches"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        <div className="branch-toolbar">
          <div className="branch-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search by branch name, code or city..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <span className="branch-result-count">
            {filteredBranches.length} branch(es)
          </span>
        </div>

        {loading ? (
          <div className="branch-state">
            <RefreshCw className="branch-loading-icon" size={25} />
            <p>Loading branches...</p>
          </div>
        ) : filteredBranches.length === 0 ? (
          <div className="branch-state">
            <Building2 size={38} />
            <h3>{search ? "No matching branches" : "No branches yet"}</h3>
            <p>
              {search
                ? "Try another search term."
                : "Add your first restaurant branch to get started."}
            </p>
            {!search && (
              <button className="branch-primary-btn" onClick={openAddModal}>
                <Plus size={17} />
                Add First Branch
              </button>
            )}
          </div>
        ) : (
          <div className="branch-table-wrapper">
            <table className="branch-table">
              <thead>
                <tr>
                  <th>BRANCH</th>
                  <th>LOCATION</th>
                  <th>CONTACT</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {filteredBranches.map((branch) => {
                  const active = Boolean(Number(branch.is_active));

                  return (
                    <tr key={branch.id}>
                      <td>
                        <div className="branch-name-cell">
                          <div className="branch-avatar">
                            <Building2 size={19} />
                          </div>
                          <div>
                            <strong>{branch.branch_name}</strong>
                            <span>{branch.branch_code}</span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="branch-location-cell">
                          <MapPin size={15} />
                          <span>
                            {[branch.city, branch.state]
                              .filter(Boolean)
                              .join(", ") || "Not provided"}
                          </span>
                        </div>
                      </td>

                      <td>{branch.phone || "—"}</td>

                      <td>
                        <span
                          className={`branch-status ${
                            active ? "status-active" : "status-inactive"
                          }`}
                        >
                          <span />
                          {active ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td>
                        <div className="branch-actions">
                          <button
                            className="branch-action-btn"
                            onClick={() => openEditModal(branch)}
                            title="Edit branch"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            className={`branch-action-btn ${
                              active ? "deactivate-action" : "activate-action"
                            }`}
                            onClick={() => handleStatusChange(branch)}
                            title={active ? "Deactivate branch" : "Activate branch"}
                          >
                            <Power size={16} />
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
      </section>

      {showModal && (
        <div className="branch-modal-overlay" onClick={closeModal}>
          <div
            className="branch-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="branch-modal-header">
              <div>
                <h2>{editingId ? "Edit Branch" : "Add New Branch"}</h2>
                <p>
                  {editingId
                    ? "Update your branch information."
                    : "Enter the details of your new location."}
                </p>
              </div>

              <button
                className="branch-close-btn"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="branch-form-grid">
                <label>
                  Branch Code *
                  <input
                    name="branch_code"
                    value={form.branch_code}
                    onChange={handleChange}
                    placeholder="e.g. BR001"
                    required
                  />
                </label>

                <label>
                  Branch Name *
                  <input
                    name="branch_name"
                    value={form.branch_name}
                    onChange={handleChange}
                    placeholder="e.g. Hosur Main Branch"
                    required
                  />
                </label>

                <label className="branch-full-width">
                  Address
                  <input
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    placeholder="Street address"
                  />
                </label>

                <label>
                  City
                  <input
                    name="city"
                    value={form.city}
                    onChange={handleChange}
                    placeholder="City"
                  />
                </label>

                <label>
                  State
                  <input
                    name="state"
                    value={form.state}
                    onChange={handleChange}
                    placeholder="State"
                  />
                </label>

                <label>
                  Postal Code
                  <input
                    name="postal_code"
                    value={form.postal_code}
                    onChange={handleChange}
                    placeholder="Postal code"
                  />
                </label>

                <label>
                  Phone Number
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="Contact number"
                  />
                </label>
              </div>

              {error && (
                <div className="branch-alert branch-alert-error">
                  {error}
                </div>
              )}

              <div className="branch-modal-footer">
                <button
                  type="button"
                  className="branch-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="branch-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Save Changes"
                    : "Create Branch"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Branches;

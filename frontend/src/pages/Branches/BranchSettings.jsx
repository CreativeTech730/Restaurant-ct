
import { useEffect, useState } from "react";
import {
  Settings,
  Receipt,
  Clock,
  Package,
  ShoppingCart,
  Save,
  RotateCcw,
  RefreshCw,
  Building2
} from "lucide-react";
import api from "../../services/api";
import "./BranchSettings.css";

const defaultSettings = {
  invoice_prefix: "INV",
  receipt_footer: "",
  opening_time: "",
  closing_time: "",
  allow_negative_stock: 0,
  is_online_order_enabled: 1
};

function BranchSettings() {
  const [branches, setBranches] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState("");
  const [settings, setSettings] = useState(defaultSettings);
  const [originalSettings, setOriginalSettings] = useState(defaultSettings);

  const [loadingBranches, setLoadingBranches] = useState(true);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Load restaurant branches.
  useEffect(() => {
    const loadBranches = async () => {
      try {
        setLoadingBranches(true);
        setError("");

        const response = await api.get("/branches");
        const branchList = response.data.branches || [];

        setBranches(branchList);

        const activeBranches = branchList.filter(
          (branch) => Boolean(Number(branch.is_active))
        );

        if (activeBranches.length > 0) {
          setSelectedBranch(String(activeBranches[0].id));
        } else if (branchList.length > 0) {
          setSelectedBranch(String(branchList[0].id));
        } else {
          setError("No branches found. Please create a branch first.");
        }
      } catch (err) {
        setError(
          err.response?.data?.message || "Unable to load branches."
        );
      } finally {
        setLoadingBranches(false);
      }
    };

    loadBranches();
  }, []);

  // Load settings whenever the selected branch changes.
  useEffect(() => {
    if (!selectedBranch) return;

    const loadSettings = async () => {
      try {
        setLoadingSettings(true);
        setError("");
        setSuccess("");

        const response = await api.get(
          `/branch-settings/${selectedBranch}`
        );

        const data = response.data.settings || {};

        const loadedSettings = {
          invoice_prefix: data.invoice_prefix || "INV",
          receipt_footer: data.receipt_footer || "",
          opening_time: data.opening_time
            ? String(data.opening_time).slice(0, 5)
            : "",
          closing_time: data.closing_time
            ? String(data.closing_time).slice(0, 5)
            : "",
          allow_negative_stock: Number(data.allow_negative_stock || 0),
          is_online_order_enabled: Number(
            data.is_online_order_enabled ?? 1
          )
        };

        setSettings(loadedSettings);
        setOriginalSettings(loadedSettings);
      } catch (err) {
        setError(
          err.response?.data?.message ||
          "Unable to load branch settings."
        );
      } finally {
        setLoadingSettings(false);
      }
    };

    loadSettings();
  }, [selectedBranch]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setSettings((previous) => ({
      ...previous,
      [name]: value
    }));

    setSuccess("");
  };

  const handleToggle = (name) => {
    setSettings((previous) => ({
      ...previous,
      [name]: Number(previous[name]) === 1 ? 0 : 1
    }));

    setSuccess("");
  };

  const handleReset = () => {
    setSettings(originalSettings);
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!selectedBranch) {
      setError("Please select a branch.");
      return;
    }

    if (!settings.invoice_prefix.trim()) {
      setError("Invoice prefix is required.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.put(
        `/branch-settings/${selectedBranch}`,
        settings
      );

      setSuccess(
        response.data.message || "Branch settings saved successfully."
      );

      const savedSettings = { ...settings };
      setOriginalSettings(savedSettings);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to save branch settings."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loadingBranches) {
    return (
      <div className="branch-settings-loading">
        <RefreshCw className="branch-settings-spinner" size={26} />
        <p>Loading branches...</p>
      </div>
    );
  }

  return (
    <div className="branch-settings-page">
      <div className="branch-settings-heading">
        <div>
          <span className="branch-settings-eyebrow">
            RESTAURANT MANAGEMENT
          </span>
          <h1>Branch Settings</h1>
          <p>Configure billing and operational preferences for each branch.</p>
        </div>

        <div className="branch-settings-heading-icon">
          <Settings size={25} />
        </div>
      </div>

      <section className="branch-selector-card">
        <div className="branch-selector-icon">
          <Building2 size={22} />
        </div>

        <div className="branch-selector-content">
          <label htmlFor="settingsBranch">Select Branch</label>
          <select
            id="settingsBranch"
            value={selectedBranch}
            onChange={(event) => setSelectedBranch(event.target.value)}
          >
            {branches.map((branch) => (
              <option key={branch.id} value={String(branch.id)}>
                {branch.branch_name} ({branch.branch_code})
                {!Number(branch.is_active) ? " - Inactive" : ""}
              </option>
            ))}
          </select>
        </div>
      </section>

      {error && (
        <div className="branch-settings-alert error">
          {error}
        </div>
      )}

      {success && (
        <div className="branch-settings-alert success">
          {success}
        </div>
      )}

      {loadingSettings ? (
        <div className="branch-settings-loading">
          <RefreshCw className="branch-settings-spinner" size={26} />
          <p>Loading branch settings...</p>
        </div>
      ) : selectedBranch ? (
        <form onSubmit={handleSubmit}>
          <section className="branch-settings-card">
            <div className="branch-settings-card-heading">
              <div className="branch-settings-section-icon">
                <Receipt size={20} />
              </div>
              <div>
                <h2>Billing Configuration</h2>
                <p>Customize invoice and receipt details for this branch.</p>
              </div>
            </div>

            <div className="branch-settings-form-grid">
              <div className="branch-settings-field">
                <label>Invoice Prefix *</label>
                <input
                  name="invoice_prefix"
                  value={settings.invoice_prefix}
                  onChange={handleChange}
                  maxLength={20}
                  placeholder="e.g. HOS"
                  required
                />
                <small>
                  Example: HOS-001, HOS-002
                </small>
              </div>

              <div className="branch-settings-field full-width">
                <label>Receipt Footer Message</label>
                <textarea
                  name="receipt_footer"
                  value={settings.receipt_footer}
                  onChange={handleChange}
                  rows={3}
                  maxLength={1000}
                  placeholder="Thank you for visiting us!"
                />
                <small>
                  This message can be printed at the bottom of receipts.
                </small>
              </div>
            </div>
          </section>

          <section className="branch-settings-card">
            <div className="branch-settings-card-heading">
              <div className="branch-settings-section-icon">
                <Clock size={20} />
              </div>
              <div>
                <h2>Business Hours</h2>
                <p>Set the normal operating hours for this branch.</p>
              </div>
            </div>

            <div className="branch-settings-form-grid">
              <div className="branch-settings-field">
                <label>Opening Time</label>
                <input
                  type="time"
                  name="opening_time"
                  value={settings.opening_time}
                  onChange={handleChange}
                />
              </div>

              <div className="branch-settings-field">
                <label>Closing Time</label>
                <input
                  type="time"
                  name="closing_time"
                  value={settings.closing_time}
                  onChange={handleChange}
                />
              </div>
            </div>
          </section>

          <section className="branch-settings-card">
            <div className="branch-settings-card-heading">
              <div className="branch-settings-section-icon">
                <Package size={20} />
              </div>
              <div>
                <h2>Inventory Configuration</h2>
                <p>Control how stock availability is handled.</p>
              </div>
            </div>

            <div className="branch-settings-toggle-row">
              <div>
                <strong>Allow Negative Stock</strong>
                <p>
                  Allow billing even when the available stock is insufficient.
                </p>
              </div>

              <button
                type="button"
                className={`branch-settings-switch ${
                  Number(settings.allow_negative_stock) === 1
                    ? "enabled"
                    : ""
                }`}
                onClick={() => handleToggle("allow_negative_stock")}
                aria-pressed={Number(settings.allow_negative_stock) === 1}
                aria-label="Toggle negative stock"
              >
                <span />
              </button>
            </div>
          </section>

          <section className="branch-settings-card">
            <div className="branch-settings-card-heading">
              <div className="branch-settings-section-icon">
                <ShoppingCart size={20} />
              </div>
              <div>
                <h2>Online Orders</h2>
                <p>Control online ordering availability for this branch.</p>
              </div>
            </div>

            <div className="branch-settings-toggle-row">
              <div>
                <strong>Accept Online Orders</strong>
                <p>
                  Enable or disable online orders for this branch.
                </p>
              </div>

              <button
                type="button"
                className={`branch-settings-switch ${
                  Number(settings.is_online_order_enabled) === 1
                    ? "enabled"
                    : ""
                }`}
                onClick={() => handleToggle("is_online_order_enabled")}
                aria-pressed={
                  Number(settings.is_online_order_enabled) === 1
                }
                aria-label="Toggle online orders"
              >
                <span />
              </button>
            </div>
          </section>

          <div className="branch-settings-actions">
            <button
              type="button"
              className="branch-settings-reset-btn"
              onClick={handleReset}
              disabled={saving}
            >
              <RotateCcw size={17} />
              Reset Changes
            </button>

            <button
              type="submit"
              className="branch-settings-save-btn"
              disabled={saving}
            >
              <Save size={17} />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export default BranchSettings;

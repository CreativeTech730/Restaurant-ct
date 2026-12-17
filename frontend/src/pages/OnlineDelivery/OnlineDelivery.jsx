import React, { useEffect, useState } from "react";
import {
  Store,
  ShoppingBag,
  Utensils,
  RefreshCw,
  Trash2,
  Link2,
} from "lucide-react";

import api from "../../services/api";
import "./OnlineDelivery.css";

export default function OnlineDelivery() {
  const [connections, setConnections] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [mappings, setMappings] = useState([]);

  const [loading, setLoading] = useState(true);
  const [mappingLoading, setMappingLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedConnectionId, setSelectedConnectionId] = useState("");
  const [externalItemId, setExternalItemId] = useState("");
  const [selectedMenuItemId, setSelectedMenuItemId] = useState("");

  const platforms = [
    {
      name: "Zomato",
      key: "zomato",
      color: "#e23744",
      logo: "/images/zomato-logo.png",
      description: "Connect your restaurant to Zomato.",
    },
    {
      name: "Swiggy",
      key: "swiggy",
      color: "#fc8019",
      logo: "/images/swiggy-logo.svg",
      description: "Connect your restaurant to Swiggy.",
    },
  ];

  // Load platform connections and restaurant menu
  const fetchInitialData = async () => {
    try {
      setLoading(true);
      setError("");

      const [connectionResponse, menuResponse] = await Promise.all([
        api.get("/platforms/connections"),
        api.get("/menu/items"),
      ]);

      const connectionList = connectionResponse.data.connections || [];
      const menuList = menuResponse.data.items || [];

      setConnections(connectionList);
      setMenuItems(menuList);

      const firstEnabled = connectionList.find(
        (connection) => connection.is_enabled,
      );

      if (firstEnabled) {
        setSelectedConnectionId(String(firstEnabled.id));
      }
    } catch (err) {
      console.error("Online delivery loading error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load online delivery information.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  // Get connection for a platform
  const getConnection = (platformKey) => {
    return connections.find(
      (connection) => connection.platform?.toLowerCase() === platformKey,
    );
  };

  // Load mappings for selected platform connection
  const fetchMappings = async (connectionId) => {
    if (!connectionId) {
      setMappings([]);
      return;
    }

    try {
      setMappingLoading(true);
      setError("");

      const response = await api.get(
        `/platforms/menu-mappings?connectionId=${connectionId}`,
      );

      setMappings(response.data.mappings || []);
    } catch (err) {
      console.error("Menu mapping loading error:", err);

      setError(err.response?.data?.message || "Unable to load menu mappings.");

      setMappings([]);
    } finally {
      setMappingLoading(false);
    }
  };

  useEffect(() => {
    if (selectedConnectionId) {
      fetchMappings(selectedConnectionId);
    } else {
      setMappings([]);
    }
  }, [selectedConnectionId]);

  // Configure a platform
  const handleConfigure = async (platform) => {
    const existingConnection = getConnection(platform.key);

    const outletId = window.prompt(
      `Enter your ${platform.name} outlet ID:`,
      existingConnection?.external_outlet_id || "",
    );

    if (outletId === null) return;

    if (!outletId.trim()) {
      alert("Please enter a valid outlet ID.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await api.post("/platforms/connections", {
        platform: platform.key,
        externalOutletId: outletId.trim(),
      });

      setSuccess(
        `${platform.name} outlet details saved. API authorization is still pending.`,
      );

      await fetchInitialData();
    } catch (err) {
      console.error("Save platform connection error:", err);

      setError(
        err.response?.data?.message ||
          `Unable to save ${platform.name} connection.`,
      );
    } finally {
      setSaving(false);
    }
  };

  // Enable or disable a platform
  const handleToggle = async (connection) => {
    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await api.patch(`/platforms/connections/${connection.id}/status`, {
        isEnabled: !connection.is_enabled,
      });

      setSuccess("Platform status updated successfully.");

      await fetchInitialData();
    } catch (err) {
      console.error("Update platform status error:", err);

      setError(
        err.response?.data?.message || "Unable to update platform status.",
      );
    } finally {
      setSaving(false);
    }
  };

  // Save menu mapping
  const handleSaveMapping = async (e) => {
    e.preventDefault();

    if (!selectedConnectionId) {
      setError("Please select a connected platform.");
      return;
    }

    if (!externalItemId.trim() || !selectedMenuItemId) {
      setError("Enter the external item ID and select a restaurant menu item.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.post("/platforms/menu-mappings", {
        connectionId: Number(selectedConnectionId),
        externalItemId: externalItemId.trim(),
        menuItemId: Number(selectedMenuItemId),
      });

      setSuccess(response.data.message || "Menu mapping saved successfully.");

      setExternalItemId("");
      setSelectedMenuItemId("");

      await fetchMappings(selectedConnectionId);
    } catch (err) {
      console.error("Save menu mapping error:", err);

      setError(err.response?.data?.message || "Unable to save menu mapping.");
    } finally {
      setSaving(false);
    }
  };

  // Delete menu mapping
  const handleDeleteMapping = async (mappingId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this menu mapping?",
    );

    if (!confirmed) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.delete(
        `/platforms/menu-mappings/${mappingId}`,
      );

      setSuccess(response.data.message || "Menu mapping deleted successfully.");

      await fetchMappings(selectedConnectionId);
    } catch (err) {
      console.error("Delete menu mapping error:", err);

      setError(err.response?.data?.message || "Unable to delete menu mapping.");
    } finally {
      setSaving(false);
    }
  };

  const connectedCount = connections.filter(
    (connection) => connection.is_enabled,
  ).length;

  const selectedConnection = connections.find(
    (connection) => String(connection.id) === String(selectedConnectionId),
  );

  return (
    <div className="online-delivery-page">
      {/* PAGE HEADING */}
      <div className="online-delivery-heading">
        <div>
          <h1>Online Delivery</h1>
          <p>
            Manage your Zomato and Swiggy restaurant integrations from one
            place.
          </p>
        </div>
      </div>

      {/* ALERTS */}
      {error && <div className="online-delivery-error">{error}</div>}

      {success && <div className="online-delivery-success">{success}</div>}

      {loading ? (
        <p>Loading online delivery information...</p>
      ) : (
        <>
          {/* STATISTICS */}
          <div className="online-delivery-stats">
            <div className="online-delivery-stat">
              <Store />
              <div>
                <h3>{connectedCount}</h3>
                <p>Enabled Platforms</p>
              </div>
            </div>

            <div className="online-delivery-stat">
              <ShoppingBag />
              <div>
                <h3>0</h3>
                <p>Online Orders Today</p>
              </div>
            </div>

            <div className="online-delivery-stat">
              <Utensils />
              <div>
                <h3>{mappings.length}</h3>
                <p>Mapped Menu Items</p>
              </div>
            </div>
          </div>

          {/* PLATFORM CONNECTIONS */}
          <section className="online-delivery-section">
            <h2>Delivery Platforms</h2>
            <p>Connect your restaurant's delivery channels.</p>

            <div className="online-delivery-platforms">
              {platforms.map((platform) => {
                const connection = getConnection(platform.key);

                return (
                  <div className="online-delivery-card" key={platform.key}>
                    <div className="online-delivery-logo">
                      <img src={platform.logo} alt={`${platform.name} logo`} />
                    </div>

                    <div className="online-delivery-info">
                      <h3>{platform.name}</h3>
                      <p>{platform.description}</p>

                      <span>
                        {!connection
                          ? "Not Connected"
                          : connection.is_enabled
                            ? `Configured - ${connection.connection_status}`
                            : "Disabled"}
                      </span>

                      {connection && (
                        <p>Outlet ID: {connection.external_outlet_id}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleConfigure(platform)}
                    >
                      {connection ? "Edit" : "Configure"}
                    </button>

                    {connection && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleToggle(connection)}
                      >
                        {connection.is_enabled ? "Disable" : "Enable"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* MENU MAPPING */}
          <section className="online-delivery-section">
            <div className="mapping-heading">
              <div>
                <h2>Platform Menu Mapping</h2>
                <p>
                  Match Zomato and Swiggy menu items with your existing
                  restaurant menu.
                </p>
              </div>
              <Link2 size={23} />
            </div>

            {connections.filter((connection) => connection.is_enabled)
              .length === 0 ? (
              <div className="mapping-empty">
                <Store size={30} />
                <h3>No enabled platform connections</h3>
                <p>
                  Configure and enable Zomato or Swiggy before creating menu
                  mappings.
                </p>
              </div>
            ) : (
              <>
                <div className="mapping-form-card">
                  <h3>Create Menu Mapping</h3>

                  <form onSubmit={handleSaveMapping}>
                    <div className="mapping-form-grid">
                      <div className="mapping-field">
                        <label>Select Platform Outlet</label>
                        <select
                          value={selectedConnectionId}
                          onChange={(e) =>
                            setSelectedConnectionId(e.target.value)
                          }
                          required
                        >
                          <option value="">Select platform</option>

                          {connections
                            .filter((connection) => connection.is_enabled)
                            .map((connection) => (
                              <option key={connection.id} value={connection.id}>
                                {connection.platform.toUpperCase()} -{" "}
                                {connection.external_outlet_id}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="mapping-field">
                        <label>External Platform Item ID</label>
                        <input
                          type="text"
                          value={externalItemId}
                          onChange={(e) => setExternalItemId(e.target.value)}
                          placeholder="Enter Zomato / Swiggy item ID"
                          maxLength={200}
                          required
                        />
                      </div>

                      <div className="mapping-field">
                        <label>Select Restaurant Menu Item</label>
                        <select
                          value={selectedMenuItemId}
                          onChange={(e) =>
                            setSelectedMenuItemId(e.target.value)
                          }
                          required
                        >
                          <option value="">Select menu item</option>

                          {menuItems
                            .filter((item) => item.is_active)
                            .map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.item_name} - ₹
                                {Number(item.price).toFixed(2)}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="mapping-save-button"
                      disabled={saving || mappingLoading}
                    >
                      {saving ? "Saving..." : "Save Mapping"}
                    </button>
                  </form>
                </div>

                {/* EXISTING MAPPINGS */}
                <div className="mapping-list-card">
                  <div className="mapping-list-heading">
                    <div>
                      <h3>Existing Menu Mappings</h3>
                      <p>
                        {selectedConnection
                          ? `${selectedConnection.platform.toUpperCase()} outlet: ${selectedConnection.external_outlet_id}`
                          : "Select a platform outlet to view mappings."}
                      </p>
                    </div>

                    <span className="mapping-count">
                      {mappings.length} Mapped
                    </span>
                  </div>

                  {!selectedConnectionId ? (
                    <p className="mapping-empty-text">
                      Select a platform outlet to view its mappings.
                    </p>
                  ) : mappingLoading ? (
                    <p className="mapping-empty-text">Loading mappings...</p>
                  ) : mappings.length === 0 ? (
                    <div className="mapping-empty-text">
                      No menu mappings created for this outlet yet.
                    </div>
                  ) : (
                    <div className="mapping-table-wrapper">
                      <table className="mapping-table">
                        <thead>
                          <tr>
                            <th>Platform Item ID</th>
                            <th>Restaurant Menu Item</th>
                            <th>Price</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>

                        <tbody>
                          {mappings.map((mapping) => (
                            <tr key={mapping.mapping_id}>
                              <td>{mapping.external_item_id}</td>

                              <td>
                                <strong>{mapping.item_name}</strong>
                                {mapping.item_code && (
                                  <small>{mapping.item_code}</small>
                                )}
                              </td>

                              <td>₹{Number(mapping.price).toFixed(2)}</td>

                              <td>
                                <span
                                  className={
                                    mapping.is_enabled
                                      ? "mapping-status-enabled"
                                      : "mapping-status-disabled"
                                  }
                                >
                                  {mapping.is_enabled ? "Enabled" : "Disabled"}
                                </span>
                              </td>

                              <td>
                                <button
                                  type="button"
                                  className="mapping-delete-button"
                                  disabled={saving}
                                  onClick={() =>
                                    handleDeleteMapping(mapping.mapping_id)
                                  }
                                  title="Delete mapping"
                                >
                                  <Trash2 size={17} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>

          {/* OTHER FEATURES */}
          <section className="online-delivery-section">
            <h2>Menu & Order Synchronization</h2>

            <div className="online-delivery-features">
              <div>
                <Utensils />
                <h3>Menu Mapping</h3>
                <p>Match your restaurant menu with platform menu items.</p>
              </div>

              <div>
                <RefreshCw />
                <h3>Menu Synchronization</h3>
                <p>Manage menu availability and synchronization.</p>
              </div>

              <div>
                <ShoppingBag />
                <h3>Online Orders</h3>
                <p>Receive delivery orders in your existing Orders module.</p>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

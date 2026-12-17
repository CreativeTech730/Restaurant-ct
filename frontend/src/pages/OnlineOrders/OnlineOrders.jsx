
import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  ShoppingBag,
  Clock,
  CheckCircle,
  XCircle,
  Eye,
  MapPin,
  Phone,
  User,
  IndianRupee,
  Package,
  AlertCircle,
} from "lucide-react";

import api from "../../services/api";
import "./OnlineOrders.css";

const formatCurrency = (value) =>
  `₹${Number(value || 0).toFixed(2)}`;

const formatDate = (value) => {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const getPlatformName = (platform) => {
  if (platform === "ZOMATO") return "Zomato";
  if (platform === "SWIGGY") return "Swiggy";
  return platform || "Platform";
};

export default function OnlineOrders() {
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [platformFilter, setPlatformFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const loadOrders = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const response = await api.get(
        "/platforms/incoming-orders"
      );

      setOrders(response.data?.orders || []);
    } catch (err) {
      console.error("Online orders loading error:", err);

      setError(
        err.response?.data?.message ||
        "Unable to load online orders."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const openOrderDetails = async (orderId) => {
    try {
      setDetailLoading(true);
      setSelectedOrder(null);
      setError("");

      const response = await api.get(
        `/platforms/incoming-orders/${orderId}`
      );

      setSelectedOrder(response.data?.order || null);
    } catch (err) {
      console.error("Order details error:", err);

      setError(
        err.response?.data?.message ||
        "Unable to load order details."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredOrders = orders.filter((order) => {
    const matchesStatus =
      statusFilter === "ALL" ||
      order.acceptance_status === statusFilter;

    const matchesPlatform =
      platformFilter === "ALL" ||
      order.platform === platformFilter;

    return matchesStatus && matchesPlatform;
  });

  const pendingCount = orders.filter(
    (order) => order.acceptance_status === "PENDING"
  ).length;

  const acceptedCount = orders.filter(
    (order) => order.acceptance_status === "ACCEPTED"
  ).length;

  const rejectedCount = orders.filter(
    (order) => order.acceptance_status === "REJECTED"
  ).length;

  const closeDetails = () => {
    setSelectedOrder(null);
  };

  return (
    <div className="online-orders-page">

      {/* HEADER */}
      <div className="online-orders-header">
        <div>
          <h1>Online Orders</h1>
          <p>
            Manage incoming orders from Zomato and Swiggy.
          </p>
        </div>

        <button
          className="online-orders-refresh"
          onClick={() => loadOrders(false)}
          disabled={refreshing}
        >
          <RefreshCw
            size={17}
            className={refreshing ? "refresh-spinning" : ""}
          />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* ERROR */}
      {error && (
        <div className="online-orders-error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {/* STATISTICS */}
      <div className="online-orders-stats">

        <div className="online-stat-card">
          <div className="online-stat-icon pending-icon">
            <Clock size={21} />
          </div>

          <div>
            <span>Pending Orders</span>
            <h2>{pendingCount}</h2>
          </div>
        </div>

        <div className="online-stat-card">
          <div className="online-stat-icon accepted-icon">
            <CheckCircle size={21} />
          </div>

          <div>
            <span>Accepted Orders</span>
            <h2>{acceptedCount}</h2>
          </div>
        </div>

        <div className="online-stat-card">
          <div className="online-stat-icon rejected-icon">
            <XCircle size={21} />
          </div>

          <div>
            <span>Rejected Orders</span>
            <h2>{rejectedCount}</h2>
          </div>
        </div>

        <div className="online-stat-card">
          <div className="online-stat-icon total-icon">
            <ShoppingBag size={21} />
          </div>

          <div>
            <span>Total Orders</span>
            <h2>{orders.length}</h2>
          </div>
        </div>

      </div>

      {/* PLATFORM FILTERS */}
      <div className="online-platform-filters">
        <button
          className={platformFilter === "ALL" ? "active" : ""}
          onClick={() => setPlatformFilter("ALL")}
        >
          All Platforms
        </button>

        <button
          className={platformFilter === "ZOMATO" ? "active" : ""}
          onClick={() => setPlatformFilter("ZOMATO")}
        >
          Zomato
        </button>

        <button
          className={platformFilter === "SWIGGY" ? "active" : ""}
          onClick={() => setPlatformFilter("SWIGGY")}
        >
          Swiggy
        </button>
      </div>

      {/* MAIN CONTENT */}
      <div className="online-orders-content">

        <div className="online-orders-list-section">

          <div className="online-orders-section-header">
            <div>
              <h2>Incoming Orders</h2>
              <p>
                {filteredOrders.length} orders found
              </p>
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="PENDING">Pending</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="REJECTED">Rejected</option>
              <option value="FAILED">Failed</option>
              <option value="ALL">All Orders</option>
            </select>
          </div>

          {loading ? (
            <div className="online-orders-empty">
              <RefreshCw className="refresh-spinning" size={28} />
              <p>Loading online orders...</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="online-orders-empty">
              <ShoppingBag size={38} />
              <h3>No orders found</h3>
              <p>
                Incoming platform orders will appear here.
              </p>
            </div>
          ) : (
            <div className="online-order-cards">

              {filteredOrders.map((order) => (
                <div
                  className={`online-order-card ${
                    selectedOrder?.id === order.id ? "selected" : ""
                  }`}
                  key={order.id}
                >

                  <div className="online-order-card-top">
                    <div>
                      <span
                        className={`platform-label ${order.platform?.toLowerCase()}`}
                      >
                        {getPlatformName(order.platform)}
                      </span>

                      <h3>
                        {order.external_order_id}
                      </h3>
                    </div>

                    <span
                      className={`order-status-badge ${order.acceptance_status?.toLowerCase()}`}
                    >
                      {order.acceptance_status}
                    </span>
                  </div>

                  <div className="online-order-customer">
                    <User size={16} />
                    <span>
                      {order.customer_name || "Customer"}
                    </span>
                  </div>

                  <div className="online-order-info">
                    <div>
                      <Clock size={15} />
                      {formatDate(order.received_at)}
                    </div>

                    <div>
                      <IndianRupee size={15} />
                      <strong>
                        {formatCurrency(order.grand_total)}
                      </strong>
                    </div>
                  </div>

                  <div className="online-order-card-footer">
                    <span>
                      Internal ID: {order.id}
                    </span>

                    <button
                      onClick={() => openOrderDetails(order.id)}
                    >
                      <Eye size={16} />
                      View Details
                    </button>
                  </div>

                </div>
              ))}

            </div>
          )}

        </div>

        {/* ORDER DETAILS */}
        <div className="online-order-details-section">

          {detailLoading ? (
            <div className="online-orders-empty">
              <RefreshCw size={25} className="refresh-spinning" />
              <p>Loading order details...</p>
            </div>
          ) : selectedOrder ? (
            <div className="online-order-details">

              <div className="online-details-header">
                <div>
                  <span className="details-overline">
                    ORDER DETAILS
                  </span>

                  <h2>
                    {selectedOrder.external_order_id}
                  </h2>
                </div>

                <button
                  className="details-close"
                  onClick={closeDetails}
                  aria-label="Close order details"
                >
                  ×
                </button>
              </div>

              <div className="online-details-platform">
                <span
                  className={`platform-label ${selectedOrder.platform?.toLowerCase()}`}
                >
                  {getPlatformName(selectedOrder.platform)}
                </span>

                <span
                  className={`order-status-badge ${selectedOrder.acceptance_status?.toLowerCase()}`}
                >
                  {selectedOrder.acceptance_status}
                </span>
              </div>

              <div className="online-details-block">
                <h3>Customer Information</h3>

                <p>
                  <User size={16} />
                  {selectedOrder.customer_name || "Not provided"}
                </p>

                <p>
                  <Phone size={16} />
                  {selectedOrder.customer_phone || "Not provided"}
                </p>

                <p>
                  <MapPin size={16} />
                  {selectedOrder.details?.deliveryAddress ||
                    "Address not provided"}
                </p>
              </div>

              <div className="online-details-block">
                <h3>
                  <Package size={17} />
                  Ordered Items
                </h3>

                {selectedOrder.items?.length ? (
                  <div className="online-details-items">

                    {selectedOrder.items.map((item, index) => (
                      <div
                        className="online-details-item"
                        key={`${item.menuItemId}-${index}`}
                      >
                        <div>
                          <strong>{item.itemName}</strong>
                          <span>
                            {item.quantity} × {formatCurrency(item.unitPrice)}
                          </span>
                        </div>

                        <strong>
                          {formatCurrency(item.lineTotal)}
                        </strong>
                      </div>
                    ))}

                  </div>
                ) : (
                  <p>No item details available.</p>
                )}
              </div>

              <div className="online-details-block">
                <h3>Bill Summary</h3>

                <div className="online-bill-row">
                  <span>Subtotal</span>
                  <span>{formatCurrency(selectedOrder.subtotal)}</span>
                </div>

                <div className="online-bill-row">
                  <span>Discount</span>
                  <span>
                    - {formatCurrency(selectedOrder.discount_amount)}
                  </span>
                </div>

                <div className="online-bill-row">
                  <span>Tax</span>
                  <span>{formatCurrency(selectedOrder.tax_amount)}</span>
                </div>

                <div className="online-bill-row">
                  <span>Delivery Charge</span>
                  <span>
                    {formatCurrency(selectedOrder.delivery_charge)}
                  </span>
                </div>

                <div className="online-bill-total">
                  <strong>Grand Total</strong>
                  <strong>
                    {formatCurrency(selectedOrder.grand_total)}
                  </strong>
                </div>
              </div>

              <div className="online-details-footer">
                <span>Received At</span>
                <strong>{formatDate(selectedOrder.received_at)}</strong>
              </div>

              {selectedOrder.details?.simulated && (
                <div className="online-simulation-note">
                  <AlertCircle size={16} />
                  This is a simulated platform order.
                </div>
              )}

            </div>
          ) : (
            <div className="online-details-placeholder">
              <Eye size={36} />
              <h3>Order Details</h3>
              <p>
                Select an incoming order to view its complete details.
              </p>
            </div>
          )}

        </div>

      </div>

    </div>
  );
}

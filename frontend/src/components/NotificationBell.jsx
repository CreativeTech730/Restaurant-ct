import { useEffect, useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  Package,
  ShoppingBag,
  AlertTriangle,
  Users,
  Settings,
  X,
} from "lucide-react";
import api from "../services/api";
import "./NotificationBell.css";

export default function NotificationBell({ onNavigate }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(false);

  const fetchNotifications = async () => {
    try {
      const response = await api.get("/notifications");

      setNotifications(response.data.notifications || []);
      setUnreadCount(Number(response.data.unreadCount || 0));
    } catch (error) {
      console.error("Failed to load notifications:", error);
    }
  };

  useEffect(() => {
    fetchNotifications();

    const interval = setInterval(fetchNotifications, 30000);

    return () => clearInterval(interval);
  }, []);

  const markAsRead = async (notificationId) => {
    try {
      await api.patch(`/notifications/${notificationId}/read`);

      setNotifications((previous) =>
        previous.map((notification) =>
          notification.id === notificationId
            ? {
                ...notification,
                is_read: 1,
              }
            : notification
        )
      );

      setUnreadCount((previous) => Math.max(0, previous - 1));
    } catch (error) {
      console.error("Failed to mark notification as read:", error);
    }
  };

  const markAllAsRead = async () => {
    try {
      setLoading(true);

      await api.patch("/notifications/read-all");

      setNotifications((previous) =>
        previous.map((notification) => ({
          ...notification,
          is_read: 1,
        }))
      );

      setUnreadCount(0);
    } catch (error) {
      console.error("Failed to mark all notifications as read:", error);
    } finally {
      setLoading(false);
    }
  };

  const getIcon = (type) => {
    switch (type) {
      case "new_order":
      case "order_cancelled":
      case "order_delayed":
        return <ShoppingBag size={18} />;

      case "low_stock":
      case "out_of_stock":
        return <Package size={18} />;

      case "staff_alert":
        return <Users size={18} />;

      case "system_alert":
        return <Settings size={18} />;

      default:
        return <AlertTriangle size={18} />;
    }
  };

  const getNavigationPage = (notification) => {
    const type = notification.type?.toLowerCase();

    if (
      type?.includes("order") ||
      notification.related_entity_type === "order"
    ) {
      return "Orders";
    }

    if (
      type?.includes("stock") ||
      type?.includes("inventory") ||
      notification.related_entity_type === "inventory"
    ) {
      return "Inventory";
    }

    if (
      type?.includes("staff") ||
      notification.related_entity_type === "staff"
    ) {
      return "Staff";
    }

    return "Dashboard";
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.is_read) {
      await markAsRead(notification.id);
    }

    setOpen(false);

    if (onNavigate) {
      onNavigate(getNavigationPage(notification));
    }
  };

  const filteredNotifications =
    filter === "unread"
      ? notifications.filter((notification) => !notification.is_read)
      : notifications;

  return (
    <div className="notification-wrapper">
      <button
        className={`notification-button ${open ? "notification-active" : ""}`}
        aria-label="Notifications"
        onClick={() => setOpen((previous) => !previous)}
      >
        <Bell size={19} />

        {unreadCount > 0 && (
          <span className="notification-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="notification-backdrop"
            onClick={() => setOpen(false)}
          />

          <div className="notification-panel">
            <div className="notification-header">
              <div>
                <h3>Notifications</h3>
                <p>
                  {unreadCount > 0
                    ? `${unreadCount} unread notification${unreadCount !== 1 ? "s" : ""}`
                    : "You're all caught up"}
                </p>
              </div>

              <button
                className="notification-close"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
              >
                <X size={18} />
              </button>
            </div>

            <div className="notification-actions">
              <div className="notification-filters">
                <button
                  className={filter === "all" ? "active" : ""}
                  onClick={() => setFilter("all")}
                >
                  All
                </button>

                <button
                  className={filter === "unread" ? "active" : ""}
                  onClick={() => setFilter("unread")}
                >
                  Unread
                </button>
              </div>

              {unreadCount > 0 && (
                <button
                  className="mark-all-read"
                  onClick={markAllAsRead}
                  disabled={loading}
                >
                  <CheckCheck size={15} />
                  Mark all read
                </button>
              )}
            </div>

            <div className="notification-list">
              {filteredNotifications.length === 0 ? (
                <div className="notification-empty">
                  <div className="notification-empty-icon">
                    <Bell size={24} />
                  </div>

                  <strong>
                    {filter === "unread"
                      ? "No unread notifications"
                      : "No notifications yet"}
                  </strong>

                  <p>New updates will appear here.</p>
                </div>
              ) : (
                filteredNotifications.map((notification) => (
                  <button
                    key={notification.id}
                    className={`notification-item ${
                      !notification.is_read ? "unread" : ""
                    }`}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <div
                      className={`notification-icon ${
                        notification.priority || "normal"
                      }`}
                    >
                      {getIcon(notification.type)}
                    </div>

                    <div className="notification-content">
                      <div className="notification-title-row">
                        <strong>{notification.title}</strong>

                        {!notification.is_read && (
                          <span className="notification-unread-dot" />
                        )}
                      </div>

                      <p>{notification.message}</p>

                      <span className="notification-time">
                        {new Date(notification.created_at).toLocaleString(
                          "en-IN",
                          {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )}
                      </span>
                    </div>

                    {!notification.is_read && (
                      <span className="notification-read-indicator">
                        <Check size={14} />
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>

            <div className="notification-footer">
              <span>Restora Notification Center</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
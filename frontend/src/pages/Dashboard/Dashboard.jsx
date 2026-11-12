
import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";

import Inventory from "../Inventory/Inventory";
import Purchases from "../Purchases/Purchases";
import Suppliers from "../Suppliers/Suppliers";
import Customers from "../Customers/Customers";
import Staff from "../Staff/Staff";
import Reports from "../Reports/Reports";

import {
  LayoutDashboard,
  ShoppingCart,
  ClipboardList,
  Utensils,
  ChefHat,
  Package,
  ShoppingBag,
  Truck,
  Users,
  UserRound,
  BarChart3,
  Building2,
  Settings,
  Bell,
  Search,
  Menu,
  X,
  LogOut,
  ChevronDown,
  Plus,
  ArrowUpRight,
  Clock,
  IndianRupee,
  TrendingUp,
  CalendarDays,
  MoreHorizontal,
  SlidersHorizontal,
  Tags,
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const navigation = [
  {
    title: "OVERVIEW",
    items: [
      { name: "Dashboard", icon: LayoutDashboard },
      { name: "POS Billing", icon: ShoppingCart },
      { name: "Orders", icon: ClipboardList },
      { name: "Tables", icon: Utensils },
    ],
  },
  {
    title: "RESTAURANT",
    items: [
      { name: "Menu Management", icon: ChefHat },
      { name: "Category Management", icon: Tags },
      { name: "Kitchen Display", icon: ChefHat },
      { name: "Inventory", icon: Package },
      { name: "Purchases", icon: ShoppingBag },
      { name: "Suppliers", icon: Truck },
      { name: "Customers", icon: Users },
      { name: "Staff", icon: UserRound },
      { name: "Branches", icon: Building2 },
      { name: "Branch Settings", icon: SlidersHorizontal },
    ],
  },
  {
    title: "INSIGHTS",
    items: [
      { name: "Reports", icon: BarChart3 },
      { name: "Settings", icon: Settings },
    ],
  },
];

const statusColors = {
  COMPLETED: "#16a34a",
  PLACED: "#3b82f6",
  PREPARING: "#f59e0b",
  READY: "#8b5cf6",
  CANCELLED: "#ef4444",
  DRAFT: "#94a3b8",
  DEFAULT: "#64748b",
};

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");

  // Load dashboard information
  const fetchDashboard = async () => {
    try {
      setDashboardLoading(true);
      setDashboardError("");

      const response = await api.get("/dashboard/overview");

      setDashboardData(response.data);
    } catch (error) {
      console.error("Dashboard loading error:", error);

      setDashboardError(
        error.response?.data?.message ||
          "Unable to load your restaurant dashboard."
      );
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const restaurant = dashboardData?.restaurant;
  const statsData = dashboardData?.stats;

  const dailySales = dashboardData?.dailySales || [];
  const orderStatus = dashboardData?.orderStatus || [];
  const recentOrders = dashboardData?.recentOrders || [];
  const popularItems = dashboardData?.popularItems || [];

  const restaurantName = restaurant?.name || "My Restaurant";
  const restaurantRole = restaurant?.role || "Owner";
  const timezone = restaurant?.timezone || "Asia/Kolkata";

  // Format currency
  const formatCurrency = (amount) => {
    if (amount === null || amount === undefined) {
      return "—";
    }

    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: restaurant?.currency || "INR",
      maximumFractionDigits: 2,
    }).format(Number(amount));
  };

  // Format date according to restaurant timezone
  const formatDashboardDate = (date) => {
    if (!date) return "—";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "—";
    }

    return parsedDate.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      timeZone: timezone,
    });
  };

  // Format time according to restaurant timezone
  const formatDashboardTime = (date) => {
    if (!date) return "—";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "—";
    }

    return parsedDate.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timezone,
    });
  };

  // Prepare weekly sales chart data
  const salesChartData = dailySales.map((item) => ({
    ...item,
    day: new Date(item.date).toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      timeZone: timezone,
    }),
    totalSales: Number(item.totalSales || 0),
  }));

  const weeklySalesTotal = dailySales.reduce(
    (total, item) => total + Number(item.totalSales || 0),
    0
  );

  // Prepare order status chart data
  const orderChartData = orderStatus.map((item) => ({
    name: item.status.replaceAll("_", " "),
    value: Number(item.total || 0),
    color: statusColors[item.status] || statusColors.DEFAULT,
  }));

  // Logout
  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  // Sidebar navigation
  const handleNavigation = (name) => {
    setSidebarOpen(false);

    if (name === "Dashboard") {
      setActivePage("Dashboard");
      return;
    }

    if (name === "POS Billing") {
      navigate("/pos");
      return;
    }

    if (name === "Settings") {
      navigate("/settings/restaurant");
      return;
    }

    if (name === "Branches") {
      navigate("/branches");
      return;
    }

    if (name === "Branch Settings") {
      navigate("/branch-settings");
      return;
    }

    if (name === "Menu Management") {
      navigate("/menu");
      return;
    }

    if (name === "Category Management") {
      navigate("/categories");
      return;
    }

    if (name === "Orders") {
      navigate("/orders");
      return;
    }

    if (name === "Kitchen Display") {
      navigate("/kitchen");
      return;
    }

    if (name === "Tables") {
      navigate("/tables");
      return;
    }

    setActivePage(name);
  };

  // Dashboard statistics
  const stats = [
    {
      title: "Today's Revenue",
      value: formatCurrency(statsData?.todaySales),
      description: "Completed sales today",
      icon: IndianRupee,
      color: "green",
    },
    {
      title: "Total Orders",
      value: statsData?.totalOrders ?? "—",
      description: "Orders recorded today",
      icon: ShoppingCart,
      color: "blue",
    },
    {
      title: "Total Customers",
      value: statsData?.totalCustomers ?? "—",
      description: "Active registered customers",
      icon: Users,
      color: "purple",
    },
    {
      title: "Pending Orders",
      value: statsData?.pendingOrders ?? "—",
      description: "Orders awaiting completion",
      icon: Clock,
      color: "orange",
    },
  ];

  return (
    <div className="app-shell">

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <button
          className="sidebar-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`app-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>

        <div className="sidebar-brand">
          <div className="brand-symbol">
            <Utensils size={22} />
          </div>

          <div>
            <h2>Restora</h2>
            <span>RESTAURANT CLOUD</span>
          </div>

          <button
            className="mobile-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Restaurant information */}
        <div className="sidebar-restaurant">
          <div className="restaurant-avatar">
            <Utensils size={19} />
          </div>

          <div className="restaurant-info">
            <strong>{restaurantName}</strong>
            <span>{restaurantRole} account</span>
          </div>

          <ChevronDown size={16} />
        </div>

        {/* Navigation */}
        <nav className="sidebar-navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.title}>
              <p className="nav-group-title">{group.title}</p>

              {group.items.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  className={`nav-item ${
                    activePage === name ? "active" : ""
                  }`}
                  onClick={() => handleNavigation(name)}
                >
                  <Icon size={19} />
                  <span>{name}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        {/* Sidebar bottom */}
        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon">
              <TrendingUp size={18} />
            </div>

            <strong>Grow your business</strong>

            <p>
              Explore tools to manage your restaurant better.
            </p>

            <button onClick={() => handleNavigation("Settings")}>
              Explore features
              <ArrowUpRight size={15} />
            </button>
          </div>

          <div className="sidebar-footer">
            <span className="online-dot" />
            All systems operational
          </div>
        </div>
      </aside>

      {/* Main application */}
      <main className="app-main">

        {/* Header */}
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>

            <div className="breadcrumb">
              <span>Workspace</span>
              <span>/</span>
              <strong>{activePage}</strong>
            </div>
          </div>

          <div className="topbar-right">

            <div className="header-search">
              <Search size={17} />
              <input placeholder="Search anything..." />
              <kbd>⌘ K</kbd>
            </div>

            <button
              className="notification-button"
              aria-label="Notifications"
            >
              <Bell size={19} />
              <span />
            </button>

            {/* User profile */}
            <div className="profile-wrapper">
              <button
                className="profile-button"
                onClick={() => setProfileOpen(!profileOpen)}
              >
                <div className="profile-avatar">
                  {(user?.name || "U").charAt(0).toUpperCase()}
                </div>

                <div className="profile-details">
                  <strong>{user?.name || "User"}</strong>
                  <span>{restaurantRole}</span>
                </div>

                <ChevronDown size={16} />
              </button>

              {profileOpen && (
                <div className="profile-dropdown">
                  <p>{user?.email}</p>

                  <button onClick={handleLogout}>
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Dashboard content */}
        <div className="dashboard-content">

          {/* Loading state */}
          {dashboardLoading && (
            <section className="module-placeholder">
              <div className="placeholder-icon">
                <Utensils size={30} />
              </div>

              <h2>Loading your dashboard...</h2>
              <p>Fetching your restaurant information.</p>
            </section>
          )}

          {/* Error state */}
          {!dashboardLoading && dashboardError && (
            <section className="module-placeholder">
              <div className="placeholder-icon">
                <Utensils size={30} />
              </div>

              <h2>Dashboard could not load</h2>
              <p>{dashboardError}</p>

              <button
                className="primary-action"
                onClick={fetchDashboard}
              >
                Retry
              </button>
            </section>
          )}

          {/* Actual dashboard */}
          {!dashboardLoading &&
            !dashboardError &&
            activePage === "Dashboard" && (
              <>

                {/* Page heading */}
                <div className="page-heading">
                  <div>
                    <p className="page-eyebrow">
                      RESTAURANT OVERVIEW
                    </p>

                    <h1>
                      Good day,{" "}
                      {user?.name?.split(" ")[0] || "there"}! 👋
                    </h1>

                    <p className="page-subtitle">
                      Here's what's happening with your restaurant today.
                    </p>
                  </div>

                  <div className="heading-actions">
                    <button className="date-filter">
                      <CalendarDays size={17} />
                      Today
                      <ChevronDown size={15} />
                    </button>

                    <button
                      className="primary-action"
                      onClick={() => handleNavigation("POS Billing")}
                    >
                      <Plus size={18} />
                      New Order
                    </button>
                  </div>
                </div>

                {/* Statistics cards */}
                <section className="stats-grid">
                  {stats.map((stat) => {
                    const Icon = stat.icon;

                    return (
                      <article className="stat-card" key={stat.title}>
                        <div className="stat-card-top">
                          <div className={`stat-icon ${stat.color}`}>
                            <Icon size={21} />
                          </div>

                          <button
                            className="more-button"
                            aria-label="More options"
                          >
                            <MoreHorizontal size={20} />
                          </button>
                        </div>

                        <p className="stat-title">{stat.title}</p>

                        <h2>{stat.value}</h2>

                        <div className="stat-bottom">
                          <span className="neutral-change">
                            Live data
                          </span>

                          <span>{stat.description}</span>
                        </div>
                      </article>
                    );
                  })}
                </section>

                {/* Sales and order summary */}
                <section className="dashboard-middle">

                  {/* Sales overview */}
                  <article className="panel sales-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Sales Overview</h3>
                        <p>Revenue performance this week</p>
                      </div>

                      <span className="date-filter">
                        This week
                      </span>
                    </div>

                    <div className="sales-total">
                      <h2>{formatCurrency(weeklySalesTotal)}</h2>

                      <span>
                        Total completed sales this week
                      </span>
                    </div>

                    <div className="chart-container">
                      {salesChartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={250}>
                          <AreaChart
                            data={salesChartData}
                            margin={{
                              top: 10,
                              right: 15,
                              left: 5,
                              bottom: 5,
                            }}
                          >
                            <defs>
                              <linearGradient
                                id="salesGradient"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="0%"
                                  stopColor="#15945b"
                                  stopOpacity={0.28}
                                />
                                <stop
                                  offset="95%"
                                  stopColor="#15945b"
                                  stopOpacity={0.02}
                                />
                              </linearGradient>
                            </defs>

                            <CartesianGrid
                              strokeDasharray="3 3"
                              vertical={false}
                              stroke="#e8eee9"
                            />

                            <XAxis
                              dataKey="day"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "#829087", fontSize: 12 }}
                            />

                            <YAxis
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "#829087", fontSize: 11 }}
                              tickFormatter={(value) =>
                                `₹${value}`
                              }
                            />

                            <Tooltip
                              formatter={(value) => [
                                formatCurrency(value),
                                "Sales",
                              ]}
                              contentStyle={{
                                borderRadius: "10px",
                                border: "1px solid #e5ece7",
                              }}
                            />

                            <Area
                              type="monotone"
                              dataKey="totalSales"
                              stroke="#15945b"
                              strokeWidth={3}
                              fill="url(#salesGradient)"
                              activeDot={{ r: 6 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="module-placeholder">
                          <p>
                            No completed sales available for this week.
                          </p>
                        </div>
                      )}
                    </div>
                  </article>

                  {/* Order summary */}
                  <article className="panel order-summary-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Order Summary</h3>
                        <p>Today's order status</p>
                      </div>

                      <button
                        className="more-button"
                        aria-label="More options"
                      >
                        <MoreHorizontal size={20} />
                      </button>
                    </div>

                    <div className="order-summary-number">
                      <strong>
                        {statsData?.totalOrders ?? 0}
                      </strong>

                      <span>Total orders today</span>
                    </div>

                    {orderChartData.length > 0 ? (
                      <>
                        <div
                          style={{
                            width: "100%",
                            height: 190,
                            marginTop: 10,
                          }}
                        >
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={orderChartData}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={48}
                                outerRadius={75}
                                paddingAngle={3}
                              >
                                {orderChartData.map((entry, index) => (
                                  <Cell
                                    key={`status-${index}`}
                                    fill={entry.color}
                                  />
                                ))}
                              </Pie>

                              <Tooltip />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>

                        <div className="order-legend">
                          {orderChartData.map((item) => (
                            <div
                              key={item.name}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                marginBottom: 9,
                                fontSize: 13,
                              }}
                            >
                              <span
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <span
                                  style={{
                                    width: 9,
                                    height: 9,
                                    borderRadius: "50%",
                                    background: item.color,
                                  }}
                                />

                                {item.name}
                              </span>

                              <strong>{item.value}</strong>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="module-placeholder">
                        <p>No orders recorded today.</p>
                      </div>
                    )}

                    <button
                      className="text-link"
                      onClick={() => handleNavigation("Orders")}
                    >
                      View all orders
                      <ArrowUpRight size={15} />
                    </button>
                  </article>
                </section>

                {/* Recent orders and popular items */}
                <section className="dashboard-bottom">

                  {/* Recent orders */}
                  <article className="panel recent-orders-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Recent Orders</h3>
                        <p>
                          Latest transactions from your restaurant
                        </p>
                      </div>

                      <button
                        className="text-link"
                        onClick={() => handleNavigation("Orders")}
                      >
                        View all
                        <ArrowUpRight size={15} />
                      </button>
                    </div>

                    <div className="table-scroll">
                      <table className="orders-table">
                        <thead>
                          <tr>
                            <th>ORDER ID</th>
                            <th>CUSTOMER</th>
                            <th>TYPE</th>
                            <th>AMOUNT</th>
                            <th>STATUS</th>
                            <th>TIME</th>
                          </tr>
                        </thead>

                        <tbody>
                          {recentOrders.length > 0 ? (
                            recentOrders.map((order) => (
                              <tr key={order.id}>
                                <td>
                                  <strong>
                                    {order.order_number}
                                  </strong>
                                </td>

                                <td>
                                  {order.customer_name || "Walk-in Customer"}
                                </td>

                                <td>
                                  {order.order_type?.replaceAll("_", " ") ||
                                    "—"}
                                </td>

                                <td>
                                  <strong>
                                    {formatCurrency(order.grand_total)}
                                  </strong>
                                </td>

                                <td>
                                  <span
                                    style={{
                                      display: "inline-block",
                                      padding: "5px 9px",
                                      borderRadius: 20,
                                      fontSize: 11,
                                      fontWeight: 600,
                                      color:
                                        statusColors[order.order_status] ||
                                        statusColors.DEFAULT,
                                      background: `${
                                        statusColors[order.order_status] ||
                                        statusColors.DEFAULT
                                      }18`,
                                    }}
                                  >
                                    {order.order_status}
                                  </span>
                                </td>

                                <td>
                                  {formatDashboardTime(order.created_at)}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                colSpan="6"
                                style={{
                                  textAlign: "center",
                                  padding: 30,
                                }}
                              >
                                No orders recorded yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </article>

                  {/* Popular items */}
                  <article className="panel popular-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Popular Items</h3>
                        <p>Best sellers this week</p>
                      </div>

                      <button
                        className="more-button"
                        aria-label="More options"
                      >
                        <MoreHorizontal size={20} />
                      </button>
                    </div>

                    <div className="popular-list">
                      {popularItems.length > 0 ? (
                        popularItems.map((item, index) => (
                          <div
                            key={`${item.itemName}-${index}`}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 12,
                              padding: "13px 0",
                              borderBottom: "1px solid #edf1ee",
                            }}
                          >
                            <div>
                              <strong
                                style={{
                                  display: "block",
                                  fontSize: 13,
                                  color: "#25372c",
                                }}
                              >
                                {index + 1}. {item.itemName}
                              </strong>

                              <span
                                style={{
                                  fontSize: 12,
                                  color: "#839087",
                                }}
                              >
                                {item.totalQuantity} sold
                              </span>
                            </div>

                            <strong
                              style={{
                                fontSize: 13,
                                color: "#158052",
                              }}
                            >
                              {formatCurrency(item.totalSales)}
                            </strong>
                          </div>
                        ))
                      ) : (
                        <div className="module-placeholder">
                          <p>No popular items available this week.</p>
                        </div>
                      )}
                    </div>
                  </article>
                </section>
              </>
            )}

          {/* Other modules */}
          {!dashboardLoading &&
            !dashboardError &&
            activePage !== "Dashboard" &&
            (activePage === "Inventory" ? (
              <Inventory />
            ) : activePage === "Purchases" ? (
              <Purchases />
            ) : activePage === "Suppliers" ? (
              <Suppliers />
            ) : activePage === "Customers" ? (
              <Customers />
            ) : activePage === "Staff" ? (
              <Staff />
            ) : activePage === "Reports" ? (
              <Reports />
            ) : (
              <section className="module-placeholder">
                <div className="placeholder-icon">
                  <Utensils size={30} />
                </div>

                <p className="page-eyebrow">
                  RESTAURANT WORKSPACE
                </p>

                <h1>{activePage}</h1>

                <p>
                  The {activePage} module will be developed and connected
                  to your restaurant database in the next development stages.
                </p>

                <button
                  className="primary-action"
                  onClick={() => handleNavigation("Dashboard")}
                >
                  <LayoutDashboard size={17} />
                  Back to Dashboard
                </button>
              </section>
            ))}
        </div>
      </main>
    </div>
  );
}

export default Dashboard;

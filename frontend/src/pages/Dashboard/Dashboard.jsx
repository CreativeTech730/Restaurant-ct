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

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");

  // Load restaurant information from the backend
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
          "Unable to load your restaurant dashboard.",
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

  const restaurantName = restaurant?.name || "My Restaurant";
  const restaurantRole = restaurant?.role || "Owner";

  // Format currency using the restaurant's configured currency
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

    // Dashboard
    if (name === "Dashboard") {
      setActivePage("Dashboard");
      return;
    }

    // POS Billing
    if (name === "POS Billing") {
      navigate("/pos");
      return;
    }

    // Restaurant Settings
    if (name === "Settings") {
      navigate("/settings/restaurant");
      return;
    }

    // Branch Management
    if (name === "Branches") {
      navigate("/branches");
      return;
    }

    // Branch Settings
    if (name === "Branch Settings") {
      navigate("/branch-settings");
      return;
    }

    // Menu Management
    if (name === "Menu Management") {
      navigate("/menu");
      return;
    }

    // Category Management
    if (name === "Category Management") {
      navigate("/categories");
      return;
    }
    // Order Management
    if (name === "Orders") {
      navigate("/orders");
      return;
    }
    // Kitchen Display
    if (name === "Kitchen Display") {
      navigate("/kitchen");
      return;
    }
    // Table Management
    if (name === "Tables") {
      navigate("/tables");
      return;
    }

    // Other modules
    setActivePage(name);
  };

  // Real statistics supplied by the backend
  const stats = [
    {
      title: "Today's Revenue",
      value: formatCurrency(statsData?.todaySales),
      description: "Today's actual sales",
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
      description: "Registered customers",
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

        {/* Restaurant information from MySQL */}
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
                  className={`nav-item ${activePage === name ? "active" : ""}`}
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

            <p>Explore tools to manage your restaurant better.</p>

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

            <button className="notification-button" aria-label="Notifications">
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

              <button className="primary-action" onClick={fetchDashboard}>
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
                    <p className="page-eyebrow">RESTAURANT OVERVIEW</p>

                    <h1>
                      Good day, {user?.name?.split(" ")[0] || "there"}! 👋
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

                {/* Statistics */}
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
                          <span className="neutral-change">Not connected</span>

                          <span>{stat.description}</span>
                        </div>
                      </article>
                    );
                  })}
                </section>

                {/* Sales and order summary */}
                <section className="dashboard-middle">
                  <article className="panel sales-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Sales Overview</h3>
                        <p>Revenue performance this week</p>
                      </div>

                      <button className="date-filter">
                        This week
                        <ChevronDown size={15} />
                      </button>
                    </div>

                    <div className="sales-total">
                      <h2>{formatCurrency(null)}</h2>

                      <span>
                        Sales chart will be available after billing is
                        connected.
                      </span>
                    </div>

                    <div className="chart-container">
                      <div className="module-placeholder">
                        <p>No sales data available yet.</p>
                      </div>
                    </div>
                  </article>

                  <article className="panel order-summary-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Order Summary</h3>
                        <p>Today's order status</p>
                      </div>

                      <button className="more-button" aria-label="More options">
                        <MoreHorizontal size={20} />
                      </button>
                    </div>

                    <div className="order-summary-number">
                      <strong>{statsData?.totalOrders ?? "—"}</strong>

                      <span>Total orders today</span>
                    </div>

                    <div className="order-legend">
                      <p>
                        Order status breakdown will appear after the Orders
                        module is connected.
                      </p>
                    </div>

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
                  <article className="panel recent-orders-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Recent Orders</h3>
                        <p>Latest transactions from your restaurant</p>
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
                          <tr>
                            <td
                              colSpan="6"
                              style={{
                                textAlign: "center",
                                padding: "30px",
                              }}
                            >
                              No orders recorded yet.
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </article>

                  <article className="panel popular-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Popular Items</h3>
                        <p>Best sellers this week</p>
                      </div>

                      <button className="more-button" aria-label="More options">
                        <MoreHorizontal size={20} />
                      </button>
                    </div>

                    <div className="popular-list">
                      <p>No sales information available yet.</p>

                      <p>
                        Popular dishes will appear after menu and billing
                        modules are connected.
                      </p>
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

                <p className="page-eyebrow">RESTAURANT WORKSPACE</p>

                <h1>{activePage}</h1>

                <p>
                  The {activePage} module will be developed and connected to
                  your restaurant database in the next development stages.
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

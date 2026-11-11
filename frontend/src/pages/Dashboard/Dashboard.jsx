
import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard, ShoppingCart, ClipboardList, Utensils,
  ChefHat, Package, ShoppingBag, Users, UserRound,
  BarChart3, Settings, Bell, Search, Menu, X,
  LogOut, ChevronDown, Plus, ArrowUpRight,
  Clock, CheckCircle2, IndianRupee, TrendingUp,
  CalendarDays, MoreHorizontal
} from "lucide-react";

import {
  ResponsiveContainer, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip
} from "recharts";

const salesData = [
  { day: "Mon", sales: 12500 },
  { day: "Tue", sales: 15800 },
  { day: "Wed", sales: 11200 },
  { day: "Thu", sales: 19400 },
  { day: "Fri", sales: 16800 },
  { day: "Sat", sales: 24500 },
  { day: "Sun", sales: 22100 }
];

const orders = [
  { id: "#ORD-1024", customer: "Arun Kumar", type: "Dine In", amount: 850, status: "Completed", time: "10:42 AM" },
  { id: "#ORD-1023", customer: "Priya S", type: "Takeaway", amount: 420, status: "Preparing", time: "10:35 AM" },
  { id: "#ORD-1022", customer: "Rahul M", type: "Delivery", amount: 690, status: "Pending", time: "10:28 AM" },
  { id: "#ORD-1021", customer: "Divya R", type: "Dine In", amount: 1250, status: "Completed", time: "10:15 AM" },
  { id: "#ORD-1020", customer: "Suresh K", type: "Takeaway", amount: 560, status: "Completed", time: "09:58 AM" }
];

const popularItems = [
  { name: "Chicken Biryani", category: "Main Course", sold: 86, price: 180, icon: "🍛" },
  { name: "Masala Dosa", category: "South Indian", sold: 64, price: 80, icon: "🥞" },
  { name: "Paneer Butter Masala", category: "Main Course", sold: 48, price: 160, icon: "🍲" },
  { name: "Fresh Lime Juice", category: "Beverages", sold: 42, price: 50, icon: "🍋" }
];

const navigation = [
  { title: "OVERVIEW", items: [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "POS Billing", icon: ShoppingCart },
    { name: "Orders", icon: ClipboardList },
    { name: "Tables", icon: Utensils }
  ]},
  { title: "RESTAURANT", items: [
    { name: "Menu Management", icon: ChefHat },
    { name: "Kitchen Display", icon: ClipboardList },
    { name: "Inventory", icon: Package },
    { name: "Purchases", icon: ShoppingBag },
    { name: "Customers", icon: Users },
    { name: "Staff", icon: UserRound }
  ]},
  { title: "INSIGHTS", items: [
    { name: "Reports", icon: BarChart3 },
    { name: "Settings", icon: Settings }
  ]}
];

function Dashboard() {
  const { user, memberships, logout } = useAuth();
  const navigate = useNavigate();

  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const restaurant = memberships?.[0];
  const restaurantName =
    restaurant?.display_name ||
    restaurant?.restaurant_name ||
    restaurant?.legal_name ||
    "My Restaurant";

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleNavigation = (name) => {
    setActivePage(name);
    setSidebarOpen(false);
  };

  const stats = [
    {
      title: "Today's Revenue",
      value: "₹24,580",
      change: "+12.8%",
      description: "Compared to yesterday",
      icon: IndianRupee,
      color: "green"
    },
    {
      title: "Total Orders",
      value: "156",
      change: "+8.2%",
      description: "Compared to yesterday",
      icon: ShoppingCart,
      color: "blue"
    },
    {
      title: "Total Customers",
      value: "98",
      change: "+5.4%",
      description: "Compared to yesterday",
      icon: Users,
      color: "purple"
    },
    {
      title: "Pending Orders",
      value: "12",
      change: "Needs attention",
      description: "Orders awaiting completion",
      icon: Clock,
      color: "orange"
    }
  ];

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="sidebar-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`app-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-symbol"><Utensils size={22} /></div>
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

        <div className="sidebar-restaurant">
          <div className="restaurant-avatar"><Utensils size={19} /></div>
          <div className="restaurant-info">
            <strong>{restaurantName}</strong>
            <span>{restaurant?.role || "Owner"} account</span>
          </div>
          <ChevronDown size={16} />
        </div>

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
                  {name === "Orders" && <span className="nav-count">12</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon"><TrendingUp size={18} /></div>
            <strong>Grow your business</strong>
            <p>Explore tools to manage your restaurant better.</p>
            <button onClick={() => handleNavigation("Settings")}>
              Explore features <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="sidebar-footer">
            <span className="online-dot" />
            All systems operational
          </div>
        </div>
      </aside>

      <main className="app-main">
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
                  <span>{restaurant?.role || "Owner"}</span>
                </div>
                <ChevronDown size={16} />
              </button>

              {profileOpen && (
                <div className="profile-dropdown">
                  <p>{user?.email}</p>
                  <button onClick={handleLogout}>
                    <LogOut size={16} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          {activePage === "Dashboard" ? (
            <>
              <div className="page-heading">
                <div>
                  <p className="page-eyebrow">RESTAURANT OVERVIEW</p>
                  <h1>Good day, {user?.name?.split(" ")[0] || "there"}! 👋</h1>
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
                    <Plus size={18} /> New Order
                  </button>
                </div>
              </div>

              <section className="stats-grid">
                {stats.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <article className="stat-card" key={stat.title}>
                      <div className="stat-card-top">
                        <div className={`stat-icon ${stat.color}`}>
                          <Icon size={21} />
                        </div>
                        <button className="more-button" aria-label="More options">
                          <MoreHorizontal size={20} />
                        </button>
                      </div>
                      <p className="stat-title">{stat.title}</p>
                      <h2>{stat.value}</h2>
                      <div className="stat-bottom">
                        <span className={stat.color === "orange" ? "neutral-change" : "positive-change"}>
                          {stat.change}
                        </span>
                        <span>{stat.description}</span>
                      </div>
                    </article>
                  );
                })}
              </section>

              <section className="dashboard-middle">
                <article className="panel sales-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Sales Overview</h3>
                      <p>Revenue performance this week</p>
                    </div>
                    <button className="date-filter">
                      This week <ChevronDown size={15} />
                    </button>
                  </div>
                  <div className="sales-total">
                    <h2>₹1,22,300</h2>
                    <span><TrendingUp size={15} /> 12.8% this week</span>
                  </div>
                  <div className="chart-container">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={salesData} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#16845b" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#16845b" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#edf1ef" vertical={false} />
                        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#8b9690", fontSize: 12 }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8b9690", fontSize: 11 }} tickFormatter={(value) => `₹${value / 1000}k`} />
                        <Tooltip
                          formatter={(value) => [`₹${Number(value).toLocaleString("en-IN")}`, "Revenue"]}
                          contentStyle={{ border: "1px solid #e7eee9", borderRadius: 10, fontSize: 13 }}
                        />
                        <Area type="monotone" dataKey="sales" stroke="#16845b" strokeWidth={3} fill="url(#salesGradient)" />
                      </AreaChart>
                    </ResponsiveContainer>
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
                    <strong>156</strong>
                    <span>Total orders today</span>
                  </div>
                  <div className="order-progress">
                    <div className="progress-segment completed" />
                    <div className="progress-segment preparing" />
                    <div className="progress-segment pending" />
                  </div>
                  <div className="order-legend">
                    <div><span className="legend-dot green-dot" /> Completed <strong>112</strong></div>
                    <div><span className="legend-dot blue-dot" /> Preparing <strong>32</strong></div>
                    <div><span className="legend-dot orange-dot" /> Pending <strong>12</strong></div>
                  </div>
                  <button className="text-link" onClick={() => handleNavigation("Orders")}>
                    View all orders <ArrowUpRight size={15} />
                  </button>
                </article>
              </section>

              <section className="dashboard-bottom">
                <article className="panel recent-orders-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Recent Orders</h3>
                      <p>Latest transactions from your restaurant</p>
                    </div>
                    <button className="text-link" onClick={() => handleNavigation("Orders")}>
                      View all <ArrowUpRight size={15} />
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
                        {orders.map((order) => (
                          <tr key={order.id}>
                            <td className="order-id">{order.id}</td>
                            <td>{order.customer}</td>
                            <td>{order.type}</td>
                            <td className="order-amount">₹{order.amount.toLocaleString("en-IN")}</td>
                            <td>
                              <span className={`status-badge ${order.status.toLowerCase()}`}>
                                {order.status === "Completed" && <CheckCircle2 size={13} />}
                                {order.status === "Preparing" && <ChefHat size={13} />}
                                {order.status === "Pending" && <Clock size={13} />}
                                {order.status}
                              </span>
                            </td>
                            <td className="order-time">{order.time}</td>
                          </tr>
                        ))}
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
                    {popularItems.map((item, index) => (
                      <div className="popular-item" key={item.name}>
                        <div className="food-icon">{item.icon}</div>
                        <div className="food-details">
                          <strong>{item.name}</strong>
                          <span>{item.category} · {item.sold} sold</span>
                        </div>
                        <strong className="food-price">₹{item.price}</strong>
                      </div>
                    ))}
                  </div>
                </article>
              </section>
            </>
          ) : (
            <section className="module-placeholder">
              <div className="placeholder-icon"><Utensils size={30} /></div>
              <p className="page-eyebrow">RESTAURANT WORKSPACE</p>
              <h1>{activePage}</h1>
              <p>
                The {activePage} module will be developed and connected to your
                restaurant database in the next development stages.
              </p>
              <button className="primary-action" onClick={() => handleNavigation("Dashboard")}>
                <LayoutDashboard size={17} /> Back to Dashboard
              </button>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

export default Dashboard;


import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { LogOut, ShoppingBag, IndianRupee, Users, Utensils } from "lucide-react";

export default function Dashboard() {
  const { user, memberships, logout } = useAuth();
  const navigate = useNavigate();

  const restaurant = memberships[0];

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <div className="dashboard-logo">
          <Utensils />
          <strong>Restaurant SaaS</strong>
        </div>
        <button className="logout-button" onClick={handleLogout}>
          <LogOut size={17} /> Logout
        </button>
      </header>

      <main className="dashboard-content">
        <p className="dashboard-eyebrow">RESTAURANT OVERVIEW</p>
        <h1>Welcome, {user?.name}!</h1>
        <p className="dashboard-subtitle">
          Manage your restaurant operations from one place.
        </p>

        <div className="restaurant-banner">
          <div>
            <span>Your restaurant</span>
            <h2>{restaurant?.restaurant_name || "My Restaurant"}</h2>
            <p>Role: {restaurant?.role || "Owner"}</p>
          </div>
          <Utensils size={42} />
        </div>

        <div className="dashboard-stats">
          <div className="dashboard-stat">
            <ShoppingBag />
            <span>Total Orders</span>
            <strong>0</strong>
          </div>
          <div className="dashboard-stat">
            <IndianRupee />
            <span>Today's Sales</span>
            <strong>₹0.00</strong>
          </div>
          <div className="dashboard-stat">
            <Users />
            <span>Customers</span>
            <strong>0</strong>
          </div>
        </div>

        <div className="dashboard-welcome">
          <h2>Your restaurant workspace is ready!</h2>
          <p>
            We'll add menu management, POS billing, tables, kitchen orders,
            inventory and reports in the upcoming development stages.
          </p>
        </div>
      </main>
    </div>
  );
}

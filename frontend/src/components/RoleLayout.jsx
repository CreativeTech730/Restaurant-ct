
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  LogOut,
  Utensils,
} from "lucide-react";
import "./RoleLayout.css";

export default function RoleLayout({ children }) {
  const { user, activeMembership, logout } = useAuth();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);

  const userName =
    user?.name ||
    user?.full_name ||
    user?.username ||
    "Staff";

  const userEmail = user?.email || "";

  const userRole =
    activeMembership?.role ||
    activeMembership?.role_name ||
    user?.role ||
    user?.role_name ||
    user?.user_role ||
    "Staff";

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout error:", error);
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className="role-layout">
      <header className="role-topbar">
        <div className="role-brand">
          <div className="role-brand-icon">
            <Utensils size={21} />
          </div>

          <div>
            <strong>Restora</strong>
            <span>RESTAURANT CLOUD</span>
          </div>
        </div>

        <div className="role-profile-wrapper">
          <button
            type="button"
            className="role-profile-button"
            onClick={() => setProfileOpen((prev) => !prev)}
          >
            <div className="role-avatar">
              {userName.charAt(0).toUpperCase()}
            </div>

            <div className="role-profile-details">
              <strong>{userName}</strong>
              <span>{userRole}</span>
            </div>

            <ChevronDown size={16} />
          </button>

          {profileOpen && (
            <div className="role-profile-dropdown">
              {userEmail && (
                <p className="role-profile-email">
                  {userEmail}
                </p>
              )}

              <div className="role-profile-divider" />

              <button
                type="button"
                className="role-logout-button"
                onClick={handleLogout}
              >
                <LogOut size={16} />
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="role-page-content">
        {children}
      </main>
    </div>
  );
}

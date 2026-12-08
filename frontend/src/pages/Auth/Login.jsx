
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  Eye,
  EyeOff,
  Utensils,
  ShieldCheck,
  Calculator,
  Users,
  ChefHat,
  BriefcaseBusiness,
  Crown,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import "./Auth.css";

// ==========================================
// ROLE CONFIGURATION
// ==========================================

const roleConfig = {
  owner: {
    label: "owner",
    description: "Manage your restaurant and business.",
    icon: Crown,
    route: "/dashboard",
  },

  admin: {
    label: "Admin",
    description: "Manage restaurant operations and staff.",
    icon: ShieldCheck,
    route: "/dashboard",
  },

  manager: {
    label: "Manager",
    description: "Manage daily restaurant operations.",
    icon: BriefcaseBusiness,
    route: "/dashboard",
  },

  cashier: {
    label: "Cashier",
    description: "Handle billing, payments and receipts.",
    icon: Calculator,
    route: "/pos",
  },

  captain: {
    label: "Captain",
    description: "Manage tables and customer orders.",
    icon: Users,
    route: "/tables",
  },

  kitchen: {
    label: "Kitchen Staff",
    description: "View and manage kitchen orders.",
    icon: ChefHat,
    route: "/kitchen",
  },
};

// Normalize role names from the database.
const normalizeRole = (role) => {
  const normalized = String(role || "")
    .trim()
    .toLowerCase();

  if (
    normalized === "kitchen_staff" ||
    normalized === "kitchen staff"
  ) {
    return "kitchen";
  }

  return normalized;
};

// ==========================================
// LOGIN COMPONENT
// ==========================================

export default function Login() {
  const navigate = useNavigate();

  const {
    login,
    setActiveMembership,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [selectedRole, setSelectedRole] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [roleStep, setRoleStep] = useState(false);
  const [memberships, setMemberships] = useState([]);
  const [selectedMembership, setSelectedMembership] = useState(null);

  // ==========================================
  // LOGIN
  // ==========================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    if (!selectedRole) {
      setError("Please select your login role.");
      return;
    }

    setLoading(true);

    try {
      // Authenticate email and password.
      const response = await login(email, password);

      // Get memberships matching the selected role.
      const assignedMemberships = (
        response.memberships || []
      ).filter((membership) => {
        const role = normalizeRole(membership.role);

        return role === selectedRole;
      });

      // Check whether the account has this role.
      if (!assignedMemberships.length) {
        setError(
          `This account does not have an assigned ${roleConfig[selectedRole].label} role.`
        );
        return;
      }

      setMemberships(assignedMemberships);

      // If only one restaurant exists, select it directly.
      if (assignedMemberships.length === 1) {
        await handleRoleSelection(assignedMemberships[0]);
        return;
      }

      // If multiple restaurants exist, show restaurant selection.
      setSelectedMembership(assignedMemberships[0]);
      setRoleStep(true);

    } catch (err) {
      setError(
        err.response?.data?.message || "Login failed."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // SELECT RESTAURANT MEMBERSHIP
  // ==========================================

  const handleRoleSelection = async (membership) => {
    if (!membership) {
      setError("Please select a restaurant.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      // Verify selected membership through backend.
      const selected = await setActiveMembership(membership);

      const role = normalizeRole(selected.role);

      const route = roleConfig[role]?.route || "/dashboard";

      navigate(route, { replace: true });

    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to select your restaurant."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // CONTINUE FROM RESTAURANT SELECTION
  // ==========================================

  const handleRoleSubmit = async (event) => {
    event.preventDefault();

    if (!selectedMembership) {
      setError("Please select a restaurant to continue.");
      return;
    }

    await handleRoleSelection(selectedMembership);
  };

  // ==========================================
  // BACK TO LOGIN
  // ==========================================

  const resetRoleSelection = () => {
    setRoleStep(false);
    setSelectedMembership(null);
    setMemberships([]);
    setError("");
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="auth-page">

      {/* BRAND */}

      <div className="auth-brand">
        <div className="brand-icon">
          <Utensils size={25} />
        </div>

        <span>Restaurant SaaS</span>
      </div>

      <div className="auth-card">

        {!roleStep ? (
          <>
            {/* ==================================
                COMMON LOGIN SCREEN
            ================================== */}

            <div className="auth-heading">
              <div className="auth-symbol">
                <Utensils size={26} />
              </div>

              <h1>Welcome back</h1>

              <p>
                Log in to manage your restaurant.
              </p>
            </div>

            {error && (
              <div className="auth-error">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>

              {/* EMAIL */}

              <label>Email address</label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="username"
                required
                disabled={loading}
              />

              {/* PASSWORD */}

              <label>Password</label>

              <div className="password-field">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  disabled={loading}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword(!showPassword)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>

              {/* LOGIN ROLE DROPDOWN */}

              <label>Login as</label>

              <select
                className="login-role-select"
                value={selectedRole}
                onChange={(e) => {
                  setSelectedRole(e.target.value);
                  setError("");
                }}
                required
                disabled={loading}
              >
                <option value="">Select your role</option>

                <option value="owner">
                  owner
                </option>

                <option value="admin">
                  Admin
                </option>

                <option value="manager">
                  Manager
                </option>

                <option value="cashier">
                  Cashier
                </option>

                <option value="captain">
                  Captain
                </option>

                <option value="kitchen">
                  Kitchen Staff
                </option>
              </select>

              {/* FORGOT PASSWORD */}

              <div className="forgot-password-row">
                <Link to="/forgot-password">
                  Forgot Password?
                </Link>
              </div>

              {/* LOGIN BUTTON */}

              <button
                type="submit"
                className="auth-submit"
                disabled={loading}
              >
                {loading ? "Logging in..." : "Log in"}
              </button>

            </form>

            <p className="auth-footer">
              Don't have an account?{" "}
              <Link to="/register">
                Create an account
              </Link>
            </p>

          </>
        ) : (
          <>
            {/* ==================================
                RESTAURANT SELECTION SCREEN
            ================================== */}

            <div className="auth-role-heading">

              <button
                type="button"
                className="auth-role-back"
                onClick={resetRoleSelection}
                disabled={loading}
              >
                <ArrowLeft size={17} />
                Back
              </button>

              <div className="auth-symbol">
                <ShieldCheck size={26} />
              </div>

              <h1>Select Your Restaurant</h1>

              <p>
                Choose the restaurant you want to access.
              </p>

            </div>

            {error && (
              <div className="auth-error">
                {error}
              </div>
            )}

            <form onSubmit={handleRoleSubmit}>

              <div className="auth-role-list">

                {memberships.map((membership, index) => {
                  const role = normalizeRole(membership.role);

                  const config = roleConfig[role];

                  if (!config) return null;

                  const Icon = config.icon;

                  const isSelected =
                    String(selectedMembership?.membership_id) ===
                      String(membership.membership_id) &&
                    String(selectedMembership?.restaurant_id) ===
                      String(membership.restaurant_id) &&
                    String(selectedMembership?.branch_id ?? "") ===
                      String(membership.branch_id ?? "");

                  return (
                    <button
                      type="button"
                      key={
                        membership.membership_id ||
                        `${membership.restaurant_id}-${membership.branch_id}-${role}-${index}`
                      }
                      className={`auth-role-option ${
                        isSelected ? "selected" : ""
                      }`}
                      onClick={() => {
                        setSelectedMembership(membership);
                        setError("");
                      }}
                      disabled={loading}
                    >

                      <div className="auth-role-icon">
                        <Icon size={22} />
                      </div>

                      <div className="auth-role-info">

                        <strong>
                          {config.label}
                        </strong>

                        <span>
                          {config.description}
                        </span>

                        <small>
                          {membership.restaurant_name || "Restaurant"}
                        </small>

                      </div>

                      <div className="auth-role-radio">
                        {isSelected && <span />}
                      </div>

                    </button>
                  );
                })}

              </div>

              <button
                type="submit"
                className="auth-submit"
                disabled={!selectedMembership || loading}
              >
                {loading
                  ? "Please wait..."
                  : "Continue to Restaurant"}

                {!loading && <ArrowRight size={18} />}
              </button>

            </form>

          </>
        )}

      </div>
    </div>
  );
}

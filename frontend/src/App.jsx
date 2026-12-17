import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./routes/ProtectedRoute";
import RoleLayout from "./components/RoleLayout";

// Authentication pages
import Login from "./pages/Auth/Login";
import ForgotPassword from "./pages/Auth/ForgotPassword";
import Register from "./pages/Auth/Register";

// Dashboard
import Dashboard from "./pages/Dashboard/Dashboard";

// Restaurant settings
import RestaurantProfile from "./pages/Settings/RestaurantProfile";

// Branches
import Branches from "./pages/Branches/Branches";
import BranchSettings from "./pages/Branches/BranchSettings";

// Menu
import Menu from "./pages/Menu/Menu";
import Categories from "./pages/Menu/Categories";

// Restaurant operations
import POS from "./pages/POS/POS";
import Orders from "./pages/Orders/Orders";
import Kitchen from "./pages/Kitchen/Kitchen";
import Tables from "./pages/Tables/Tables";
import Recipes from "./pages/Recipes/Recipes";

// Finance
import FinanceDashboard from "./pages/Finance/FinanceDashboard";

// Online Orders
import OnlineOrders from "./pages/OnlineOrders/OnlineOrders";

import "./App.css";

// Roles
const MANAGEMENT_ROLES = ["owner", "admin", "manager"];

const OPERATION_ROLES = ["owner", "admin", "manager", "cashier"];

// Reusable protected page layout
function RoleProtectedPage({ allowedRoles, children }) {
  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <RoleLayout>{children}</RoleLayout>
    </ProtectedRoute>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Default route */}
          <Route path="/" element={<Navigate to="/login" replace />} />

          {/* Authentication */}
          <Route path="/login" element={<Login />} />

          <Route path="/forgot-password" element={<ForgotPassword />} />

          <Route path="/register" element={<Register />} />

          {/* Dashboard - already has its own profile and logout */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={MANAGEMENT_ROLES}>
                <Dashboard />
              </ProtectedRoute>
            }
          />

          {/* Restaurant Settings */}
          <Route
            path="/settings/restaurant"
            element={
              <RoleProtectedPage allowedRoles={["owner", "admin"]}>
                <RestaurantProfile />
              </RoleProtectedPage>
            }
          />

          {/* Branches */}
          <Route
            path="/branches"
            element={
              <RoleProtectedPage allowedRoles={MANAGEMENT_ROLES}>
                <Branches />
              </RoleProtectedPage>
            }
          />

          <Route
            path="/branch-settings"
            element={
              <RoleProtectedPage allowedRoles={MANAGEMENT_ROLES}>
                <BranchSettings />
              </RoleProtectedPage>
            }
          />

          {/* Menu Management */}
          <Route
            path="/menu"
            element={
              <RoleProtectedPage allowedRoles={MANAGEMENT_ROLES}>
                <Menu />
              </RoleProtectedPage>
            }
          />

          <Route
            path="/categories"
            element={
              <RoleProtectedPage allowedRoles={MANAGEMENT_ROLES}>
                <Categories />
              </RoleProtectedPage>
            }
          />

          {/* POS Billing */}
          <Route
            path="/pos"
            element={
              <RoleProtectedPage allowedRoles={OPERATION_ROLES}>
                <POS />
              </RoleProtectedPage>
            }
          />

          {/* Orders */}
          <Route
            path="/orders"
            element={
              <RoleProtectedPage
                allowedRoles={[
                  "owner",
                  "admin",
                  "manager",
                  "cashier",
                  "captain",
                ]}
              >
                <Orders />
              </RoleProtectedPage>
            }
          />
          {/* Online Platform Orders */}
          <Route
            path="/online-orders"
            element={
              <RoleProtectedPage
                allowedRoles={["owner", "admin", "manager", "cashier"]}
              >
                <OnlineOrders />
              </RoleProtectedPage>
            }
          />
          {/* Kitchen */}
          <Route
            path="/kitchen"
            element={
              <RoleProtectedPage
                allowedRoles={[
                  "owner",
                  "admin",
                  "manager",
                  "kitchen_staff",
                  "kitchen staff",
                ]}
              >
                <Kitchen />
              </RoleProtectedPage>
            }
          />

          {/* Tables */}
          <Route
            path="/tables"
            element={
              <RoleProtectedPage
                allowedRoles={["owner", "admin", "manager", "captain"]}
              >
                <Tables />
              </RoleProtectedPage>
            }
          />

          {/* Recipes */}
          <Route
            path="/recipes"
            element={
              <RoleProtectedPage allowedRoles={MANAGEMENT_ROLES}>
                <Recipes />
              </RoleProtectedPage>
            }
          />

          {/* Finance & Accounts */}
          <Route
            path="/finance"
            element={
              <RoleProtectedPage allowedRoles={MANAGEMENT_ROLES}>
                <FinanceDashboard />
              </RoleProtectedPage>
            }
          />

          {/* Unknown routes */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;

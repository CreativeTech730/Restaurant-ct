
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./routes/ProtectedRoute";

// Auth pages
import Login from "./pages/Auth/Login";
import ForgotPassword from "./pages/Auth/ForgotPassword";
import Register from "./pages/Auth/Register";

// Main pages
import Dashboard from "./pages/Dashboard/Dashboard";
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

import "./App.css";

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

          {/* Dashboard */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />

          {/* Restaurant Settings */}
          <Route
            path="/settings/restaurant"
            element={
              <ProtectedRoute>
                <RestaurantProfile />
              </ProtectedRoute>
            }
          />

          {/* Branches */}
          <Route
            path="/branches"
            element={
              <ProtectedRoute>
                <Branches />
              </ProtectedRoute>
            }
          />

          <Route
            path="/branch-settings"
            element={
              <ProtectedRoute>
                <BranchSettings />
              </ProtectedRoute>
            }
          />

          {/* Menu Management */}
          <Route
            path="/menu"
            element={
              <ProtectedRoute>
                <Menu />
              </ProtectedRoute>
            }
          />

          <Route
            path="/categories"
            element={
              <ProtectedRoute>
                <Categories />
              </ProtectedRoute>
            }
          />

          {/* POS */}
          <Route
            path="/pos"
            element={
              <ProtectedRoute>
                <POS />
              </ProtectedRoute>
            }
          />

          {/* Orders */}
          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <Orders />
              </ProtectedRoute>
            }
          />

          {/* Kitchen */}
          <Route
            path="/kitchen"
            element={
              <ProtectedRoute>
                <Kitchen />
              </ProtectedRoute>
            }
          />

          {/* Tables */}
          <Route
            path="/tables"
            element={
              <ProtectedRoute>
                <Tables />
              </ProtectedRoute>
            }
          />

          {/* Recipes */}
          <Route
            path="/recipes"
            element={
              <ProtectedRoute>
                <Recipes />
              </ProtectedRoute>
            }
          />

          {/* Finance & Accounts */}
          <Route
            path="/finance"
            element={
              <ProtectedRoute>
                <FinanceDashboard />
              </ProtectedRoute>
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

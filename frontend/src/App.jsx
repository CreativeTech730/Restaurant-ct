import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./routes/ProtectedRoute";
import Menu from "./pages/Menu/Menu";
import Login from "./pages/Auth/Login";
import Register from "./pages/Auth/Register";
import Dashboard from "./pages/Dashboard/Dashboard";
import RestaurantProfile from "./pages/Settings/RestaurantProfile";
import Branches from "./pages/Branches/Branches";
import BranchSettings from "./pages/Branches/BranchSettings";

import "./App.css";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Default route */}
          <Route path="/" element={<Navigate to="/login" replace />} />

          {/* Authentication routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Dashboard route */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />

          {/* Restaurant Profile Settings */}
          <Route
            path="/settings/restaurant"
            element={
              <ProtectedRoute>
                <RestaurantProfile />
              </ProtectedRoute>
            }
          />
          {/* Branch Management */}
          <Route
            path="/branches"
            element={
              <ProtectedRoute>
                <Branches />
              </ProtectedRoute>
            }
          />
          {/* Branch Settings */}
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

          {/* Unknown routes */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;

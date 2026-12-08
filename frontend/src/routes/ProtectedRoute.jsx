
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({
  children,
  allowedRoles = [],
}) {
  const {
    user,
    activeMembership,
    loading,
  } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        Loading your account...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!activeMembership) {
    return <Navigate to="/login" replace />;
  }

  const role = String(
    activeMembership.role || ""
  ).trim().toLowerCase();

  const normalizedAllowedRoles = allowedRoles.map(
    (item) => String(item).trim().toLowerCase()
  );

  if (
    allowedRoles.length > 0 &&
    !normalizedAllowedRoles.includes(role)
  ) {
    const roleHome = {
      owner: "/dashboard",
      admin: "/dashboard",
      manager: "/dashboard",
      cashier: "/pos",
      captain: "/tables",
      kitchen: "/kitchen",
      kitchen_staff: "/kitchen",
      "kitchen staff": "/kitchen",
    };

    return (
      <Navigate
        to={roleHome[role] || "/login"}
        replace
      />
    );
  }

  return children;
}

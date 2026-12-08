import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [activeMembership, setActiveMembershipState] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = async () => {
    try {
      const response = await api.get("/auth/me");

      setUser(response.data.user);
      setMemberships(response.data.memberships || []);
      setActiveMembershipState(response.data.activeMembership || null);
    } catch {
      setUser(null);
      setMemberships([]);
      setActiveMembershipState(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", {
      email,
      password,
    });

    setUser(response.data.user || null);
    setMemberships(response.data.memberships || []);
    setActiveMembershipState(response.data.activeMembership || null);

    return response.data;
  };

  // Select and verify the restaurant membership through the backend.

  const setActiveMembership = async (membership) => {
    const membershipId = membership?.membership_id ?? membership?.id;

    if (!membershipId) {
      console.error("Invalid membership object:", membership);
      throw new Error(
        "Membership ID is missing. Please check the login API response.",
      );
    }

    const response = await api.post("/auth/select-membership", {
      membershipId,
    });

    const selectedMembership = response.data.activeMembership;

    if (!selectedMembership) {
      throw new Error("Backend did not return the selected membership.");
    }

    setActiveMembershipState(selectedMembership);

    return selectedMembership;
  };

  const register = async (formData) => {
    const response = await api.post("/auth/register", formData);

    setUser(response.data.user || null);
    setActiveMembershipState(response.data.activeMembership || null);

    await loadMemberships();

    return response.data;
  };

  const loadMemberships = async () => {
    const response = await api.get("/auth/me");

    setUser(response.data.user);
    setMemberships(response.data.memberships || []);
    setActiveMembershipState(response.data.activeMembership || null);
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setUser(null);
      setMemberships([]);
      setActiveMembershipState(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        memberships,
        activeMembership,
        loading,
        login,
        register,
        logout,
        setActiveMembership,
        loadMemberships,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

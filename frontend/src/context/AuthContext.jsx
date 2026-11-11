
import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadUser = async () => {
    try {
      const response = await api.get("/auth/me");
      setUser(response.data.user);
      setMemberships(response.data.memberships || []);
    } catch {
      setUser(null);
      setMemberships([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    setUser(response.data.user);
    setMemberships(response.data.memberships || []);
    return response.data;
  };

  const register = async (formData) => {
    const response = await api.post("/auth/register", formData);
    setUser(response.data.user);
    await loadMemberships();
    return response.data;
  };

  const loadMemberships = async () => {
    const response = await api.get("/auth/me");
    setUser(response.data.user);
    setMemberships(response.data.memberships || []);
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setUser(null);
      setMemberships([]);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, memberships, loading, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

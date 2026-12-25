// multi-tenant-saas/frontend/context/authContext.jsx

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { jwtDecode } from "jwt-decode";
import apiClient from "../api/client.js";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    delete apiClient.defaults.headers.common.Authorization;
    setToken(null);
    setUser(null);
  }, []);

  // Restore a valid session when the app starts.
  useEffect(() => {
    const storedToken = localStorage.getItem("token");
    const storedUser = localStorage.getItem("user");

    if (!storedToken) {
      setLoading(false);
      return;
    }

    try {
      const decoded = jwtDecode(storedToken);

      if (decoded.exp && decoded.exp * 1000 <= Date.now()) {
        clearSession();
        return;
      }

      setToken(storedToken);
      if (storedUser) setUser(JSON.parse(storedUser));
      apiClient.defaults.headers.common.Authorization = `Bearer ${storedToken}`;
    } catch (error) {
      console.error("Invalid authentication data:", error);
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  // Clear the session as soon as its JWT expires, even without another API request.
  useEffect(() => {
    if (!token) return;

    try {
      const decoded = jwtDecode(token);
      if (!decoded.exp) return;

      const delay = decoded.exp * 1000 - Date.now();
      if (delay <= 0) {
        clearSession();
        return;
      }

      const timeoutId = window.setTimeout(clearSession, delay);
      return () => window.clearTimeout(timeoutId);
    } catch {
      clearSession();
    }
  }, [token, clearSession]);

  // Keep other open tabs signed out after this tab clears the session.
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === "token" && !event.newValue) {
        clearSession();
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [clearSession]);

  // The API returns 403 for an invalid/expired JWT, so check its message as well as 401.
  useEffect(() => {
    const interceptorId = apiClient.interceptors.response.use(
      (response) => response,
      (error) => {
        const status = error.response?.status;
        const message = error.response?.data?.error || error.response?.data?.message || "";
        const invalidExpiredToken =
          status === 403 && /invalid or expired token/i.test(message);

        if (status === 401 || invalidExpiredToken) {
          clearSession();
        }

        return Promise.reject(error);
      },
    );

    return () => apiClient.interceptors.response.eject(interceptorId);
  }, [clearSession]);

  // -----------------------------------------
  // Login
  // -----------------------------------------
  const login = async (email, password) => {
    try {
      const response = await apiClient.post("/auth/login", {
        email,
        password,
      });
      // console.log("Login response:", response.data);
      const { token: newToken, user: userData } = response.data;

      // Save authentication data
      localStorage.setItem("token", newToken);
      localStorage.setItem("user", JSON.stringify(userData));

      // Update Axios
      apiClient.defaults.headers.common.Authorization = `Bearer ${newToken}`;

      // Update React state
      setToken(newToken);
      setUser(userData);

      return {
        success: true,
        user: userData,
      };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || "Invalid email or password",
      };
    }
  };

  // -----------------------------------------
  // Logout
  // -----------------------------------------
  const logout = clearSession;

  // -----------------------------------------
  // Update user
  // -----------------------------------------
  const updateUser = (updatedUser) => {
    setUser(updatedUser);

    localStorage.setItem("user", JSON.stringify(updatedUser));
  };

  // -----------------------------------------
  // Context value
  // -----------------------------------------
  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(user && token),
    login,
    logout,
    updateUser,
  };

  // Don't render application until auth is checked
  if (loading) {
    return null;
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// -----------------------------------------
// Custom hook
// -----------------------------------------
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
};

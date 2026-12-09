import axios from "axios";

const getDefaultApiBaseUrl = () => {
  if (import.meta.env.DEV && typeof window !== "undefined") {
    const { hostname, protocol } = window.location;
    const codespacesMatch = hostname.match(/^(.*)-5173(\.app\.github\.dev)$/i);
    if (codespacesMatch) {
      return `${protocol}//${codespacesMatch[1]}-5000${codespacesMatch[2]}/api`;
    }
    return "http://localhost:5000/api";
  }

  throw new Error(
    "VITE_API_BASE_URL is not configured. Set it to the deployed ShiftPulse API URL before building the production frontend."
  );
};

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const apiBaseUrl = (configuredApiBaseUrl || getDefaultApiBaseUrl()).replace(/\/$/, "");

const apiClient = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    "Content-Type": "application/json",
  },
});

export default apiClient;

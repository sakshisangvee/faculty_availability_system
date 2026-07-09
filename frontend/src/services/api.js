import axios from "axios";
import { API_URL, getAuthHeaders } from "../config";

const client = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000, // 10 second timeout for all requests
});

// Simple cache for read operations
const requestCache = new Map();
const CACHE_DURATION = 2 * 60 * 1000; // 2 minutes

const getCacheKey = (method, url, params) => {
  return `${method}:${url}:${JSON.stringify(params || {})}`;
};

const withCache = async (key, fetchFn) => {
  const cached = requestCache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.data;
  }

  const data = await fetchFn();
  requestCache.set(key, { data, timestamp: Date.now() });
  return data;
};

// Add error interceptor for better error handling
client.interceptors.response.use(
  (response) => {
    if (["POST", "PUT", "DELETE"].includes(response.config.method?.toUpperCase())) {
      requestCache.clear();
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid - clear auth
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/";
    }
    return Promise.reject(error);
  }
);

const withAuth = (config = {}) => ({
  ...config,
  headers: {
    ...(config.headers || {}),
    ...getAuthHeaders(),
  },
});

const api = {
  getFacultyDirectory: (filters) => {
    const key = getCacheKey("GET", "/api/auth/faculty-directory", filters);
    return withCache(key, () =>
      client.get("/api/auth/faculty-directory", {
        params: filters,
        ...withAuth(),
      }).then((res) => res.data)
    );
  },

  getStudentAppointments: (userId) => {
    const key = getCacheKey("GET", `/api/appointments/student/${userId}`, null);
    return withCache(key, () =>
      client.get(`/api/appointments/student/${userId}`, withAuth()).then((res) => res.data)
    );
  },

  getFacultyAvailability: (facultyId) => {
    const key = getCacheKey("GET", `/api/availability/faculty/${facultyId}`, null);
    return withCache(key, () =>
      client.get(`/api/availability/faculty/${facultyId}`, withAuth()).then((res) => res.data)
    );
  },

  getFacultyAppointments: (facultyId) => {
    const key = getCacheKey("GET", `/api/appointments/faculty/${facultyId}`, null);
    return withCache(key, () =>
      client.get(`/api/appointments/faculty/${facultyId}`, withAuth()).then((res) => res.data)
    );
  },

  getNotifications: (userId) => {
    const key = getCacheKey("GET", `/api/notifications/${userId}`, null);
    return withCache(key, () =>
      client.get(`/api/notifications/${userId}`, withAuth()).then((res) => res.data)
    );
  },

  createAppointment: (payload) =>
    client.post("/api/appointments/create", payload, withAuth()).then((res) => res.data),

  deleteAppointment: (id) =>
    client.delete(`/api/appointments/${id}`, withAuth()).then((res) => res.data),

  markNotificationRead: (id) =>
    client.put(`/api/notifications/${id}/read`, {}, withAuth()).then((res) => res.data),

  fetchProfile: () =>
    client.get("/api/auth/me", withAuth()).then((res) => res.data),

  addAvailabilitySlot: (payload) =>
    client.post("/api/availability/add", payload, withAuth()).then((res) => res.data),

  updateAvailabilitySlot: (slotId, status) =>
    client.put(`/api/availability/${slotId}`, { status }, withAuth()).then((res) => res.data),

  deleteAvailabilitySlot: (slotId) =>
    client.delete(`/api/availability/${slotId}`, withAuth()).then((res) => res.data),

  updateAppointmentStatus: (appointmentId, status) =>
    client.put(`/api/appointments/${appointmentId}`, { status }, withAuth()).then((res) => res.data),

  // Utility to clear cache when needed
  clearCache: () => requestCache.clear(),
};

export default api;


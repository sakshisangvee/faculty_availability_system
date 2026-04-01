export const API_URL = process.env.REACT_APP_API_URL || "http://localhost:5000";

export const getAuthHeaders = () => {
  const token = localStorage.getItem("token");

  if (!token || token === "undefined" || token === "null") {
    return {};
  }

  return {
    Authorization: `Bearer ${token}`,
  };
};

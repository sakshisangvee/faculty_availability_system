import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import api from "../../services/api";

function ProtectedRoute({ children, allowedRole }) {
  const [status, setStatus] = useState({ loading: true, user: null });

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem("user") || "null");
    const token = localStorage.getItem("token");

    if (!storedUser || !token) {
      localStorage.removeItem("user");
      localStorage.removeItem("token");
      setStatus({ loading: false, user: null });
      return;
    }

    let active = true;
    api.fetchProfile()
      .then((response) => {
        if (!active) return;
        const refreshedUser = response.user;
        localStorage.setItem("user", JSON.stringify(refreshedUser));
        setStatus({ loading: false, user: refreshedUser });
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem("user");
        localStorage.removeItem("token");
        setStatus({ loading: false, user: null });
      });

    return () => {
      active = false;
    };
  }, []);

  if (status.loading) {
    return null;
  }

  const user = status.user;

  if (!user) {
    return <Navigate to="/" replace />;
  }

  if (allowedRole && user.role !== allowedRole) {
    return <Navigate to={user.role === "faculty" ? "/faculty" : "/dashboard"} replace />;
  }

  return children;
}

export default ProtectedRoute;

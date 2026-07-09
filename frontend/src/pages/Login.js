import { useState } from "react";
import axios from "axios";
import { API_URL } from "../config";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      alert("Please enter both email and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/api/auth/login`, {
        email,
        password,
      });

      if (res.data?.token) {
        localStorage.setItem("token", res.data.token);
      }

      localStorage.setItem("user", JSON.stringify(res.data.user));
      alert(res.data.message);

      setTimeout(() => {
        if (res.data.user.role === "faculty") {
          window.location.href = "/faculty";
        } else {
          window.location.href = "/dashboard";
        }
      }, 100);

    } catch (err) {
      localStorage.removeItem("token");
      alert(err.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div className="glass-container animate-fade-in" style={styles.card}>
        <h2 style={styles.title}>Welcome Back 👋</h2>
        <p style={styles.subtitle}>Log in to Faculty Availability System</p>

        <form onSubmit={handleLogin} style={styles.form}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Email Address</label>
            <input
              type="email"
              placeholder="e.g. student@test.com"
              className="input-premium"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>Password</label>
            <input
              type="password"
              placeholder="••••••••"
              className="input-premium"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn-premium"
            style={styles.button}
            disabled={loading}
          >
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        <p style={styles.footerText}>
          New user? <a href="/register" style={styles.link}>Create an account</a>
        </p>
      </div>
    </div>
  );
}

const styles = {
  container: {
    height: "100vh",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    background: "linear-gradient(135deg, #ede9fe, #ddd6fe, #c084fc)",
    padding: "20px",
    boxSizing: "border-box",
  },
  card: {
    width: "100%",
    maxWidth: "400px",
    textAlign: "center",
    padding: "40px 30px",
  },
  title: {
    margin: "0 0 8px 0",
    color: "#1e1b4b",
    fontSize: "28px",
    fontWeight: "700",
  },
  subtitle: {
    margin: "0 0 30px 0",
    color: "#4b5563",
    fontSize: "15px",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    textAlign: "left",
  },
  inputGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  label: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#4c1d95",
    marginLeft: "4px",
  },
  button: {
    marginTop: "10px",
    padding: "14px",
    fontSize: "16px",
  },
  footerText: {
    marginTop: "24px",
    marginBottom: "0",
    fontSize: "14px",
    color: "#4b5563",
  },
  link: {
    color: "#6d28d9",
    fontWeight: "600",
    textDecoration: "none",
    transition: "color 0.2s ease",
  },
};

export default Login;
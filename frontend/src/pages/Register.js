import { useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { API_URL } from "../config";

function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "student",
    department: "",
    subjects: "",
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.password.trim()) {
      alert("Please fill all required fields.");
      return;
    }

    setLoading(true);

    try {
      const payload = {
        ...form,
        subjects:
          form.role === "faculty"
            ? form.subjects.split(",").map((item) => item.trim()).filter(Boolean)
            : [],
      };

      const res = await axios.post(`${API_URL}/api/auth/register`, payload);
      alert(res.data.message);
      navigate("/");
    } catch (error) {
      alert(error.response?.data?.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div className="glass-container animate-fade-in" style={styles.card}>
        <h2 style={styles.title}>Create Account 🚀</h2>
        <p style={styles.subtitle}>Join Faculty Availability System</p>

        <form style={styles.form} onSubmit={handleRegister}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Full Name</label>
            <input
              name="name"
              placeholder="e.g. John Doe"
              className="input-premium"
              value={form.name}
              onChange={handleChange}
              required
            />
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>Email Address</label>
            <input
              name="email"
              type="email"
              placeholder="e.g. user@test.com"
              className="input-premium"
              value={form.email}
              onChange={handleChange}
              required
            />
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>Password</label>
            <input
              name="password"
              type="password"
              placeholder="••••••••"
              className="input-premium"
              value={form.password}
              onChange={handleChange}
              required
            />
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>Department</label>
            <input
              name="department"
              placeholder="e.g. Computer Science"
              className="input-premium"
              value={form.department}
              onChange={handleChange}
            />
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>Account Role</label>
            <select
              name="role"
              className="input-premium"
              value={form.role}
              onChange={handleChange}
              style={{ cursor: "pointer" }}
            >
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
            </select>
          </div>

          {form.role === "faculty" && (
            <div style={styles.inputGroup} className="animate-fade-in">
              <label style={styles.label}>Teaching Subjects</label>
              <textarea
                name="subjects"
                placeholder="Comma separated, e.g. DBMS, AI, Networks"
                className="input-premium"
                style={{ minHeight: "80px", resize: "vertical" }}
                value={form.subjects}
                onChange={handleChange}
                required
              />
            </div>
          )}

          <button
            type="submit"
            className="btn-premium"
            style={styles.button}
            disabled={loading}
          >
            {loading ? "Creating account..." : "Register"}
          </button>
        </form>

        <p style={styles.footerText}>
          Already have an account? <Link to="/" style={styles.link}>Login</Link>
        </p>
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    background: "linear-gradient(135deg, #fbcfe8, #ddd6fe, #c084fc)",
    padding: "40px 20px",
    boxSizing: "border-box",
  },
  card: {
    width: "100%",
    maxWidth: "460px",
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
    gap: "18px",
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

export default Register;
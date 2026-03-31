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
      <form style={styles.card} onSubmit={handleRegister}>
        <h2 style={styles.title}>Create Account 🚀</h2>

        <input
          name="name"
          placeholder="Full name"
          style={styles.input}
          value={form.name}
          onChange={handleChange}
          required
        />

        <input
          name="email"
          type="email"
          placeholder="Email"
          style={styles.input}
          value={form.email}
          onChange={handleChange}
          required
        />

        <input
          name="password"
          type="password"
          placeholder="Password"
          style={styles.input}
          value={form.password}
          onChange={handleChange}
          required
        />

        <input
          name="department"
          placeholder="Department"
          style={styles.input}
          value={form.department}
          onChange={handleChange}
        />

        <select
          name="role"
          style={styles.input}
          value={form.role}
          onChange={handleChange}
        >
          <option value="student">Student</option>
          <option value="faculty">Faculty</option>
        </select>

        {form.role === "faculty" && (
          <textarea
            name="subjects"
            placeholder="Subjects (comma separated, e.g. DBMS, AI, Networks)"
            style={{ ...styles.input, minHeight: "90px", resize: "vertical" }}
            value={form.subjects}
            onChange={handleChange}
          />
        )}

        <button style={styles.button} type="submit" disabled={loading}>
          {loading ? "Creating account..." : "Register"}
        </button>

        <p style={{ marginTop: "10px" }}>
          Already have an account? <Link to="/">Login</Link>
        </p>
      </form>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    padding: "24px",
    background: "linear-gradient(135deg, #f48fb1, #81c784)",
  },
  card: {
    width: "100%",
    maxWidth: "460px",
    background: "rgba(255,255,255,0.14)",
    padding: "32px",
    borderRadius: "20px",
    backdropFilter: "blur(10px)",
    boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
    color: "#fff",
  },
  title: {
    marginBottom: "16px",
  },
  input: {
    width: "100%",
    padding: "12px",
    margin: "10px 0",
    borderRadius: "10px",
    border: "none",
    outline: "none",
    boxSizing: "border-box",
  },
  button: {
    width: "100%",
    padding: "12px",
    borderRadius: "10px",
    border: "none",
    background: "#7c1b49",
    color: "#fff",
    fontWeight: "bold",
    cursor: "pointer",
  },
};

export default Register;
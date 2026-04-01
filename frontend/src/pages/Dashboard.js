import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { io } from "socket.io-client";
import { API_URL, getAuthHeaders } from "../config";

const statusColors = {
  available: "#2e7d32",
  busy: "#ef6c00",
  in_class: "#1565c0",
  not_available: "#c62828",
  pending: "#ef6c00",
  accepted: "#2e7d32",
  rejected: "#c62828",
};

const formatStatus = (value = "") =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatDisplayDate = (value) => {
  if (!value) {
    return "Date not set";
  }

  const parsedValue =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00`)
      : new Date(value);

  if (Number.isNaN(parsedValue.getTime())) {
    return String(value);
  }

  return parsedValue.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const formatDisplayDateTime = (value) => {
  if (!value) {
    return "Time not scheduled";
  }

  const parsedValue = new Date(value);

  if (Number.isNaN(parsedValue.getTime())) {
    return String(value);
  }

  return parsedValue.toLocaleString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatSlot = (slot) => {
  if (!slot?.date || !slot?.start_time || !slot?.end_time) {
    return "No time slot added yet";
  }

  const slotDate = formatDisplayDate(slot.date);
  const start = String(slot.start_time).slice(0, 5);
  const end = String(slot.end_time).slice(0, 5);
  return `${slotDate} • ${start} - ${end}`;
};

function Dashboard() {
  const user = JSON.parse(localStorage.getItem("user") || "null");
  const [faculty, setFaculty] = useState([]);
  const [requests, setRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notes, setNotes] = useState({});
  const [filters, setFilters] = useState({
    department: "",
    subject: "",
    status: "",
  });
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  const logout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    window.location.href = "/";
  };

  const fetchFaculty = useCallback(async () => {
    setLoading(true);

    try {
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value)
      );
      const res = await axios.get(`${API_URL}/api/auth/faculty-directory`, {
        params,
        headers: getAuthHeaders(),
      });
      setFaculty(res.data);
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  const fetchRequests = useCallback(async () => {
    if (!user?.id) {
      return;
    }

    try {
      const res = await axios.get(`${API_URL}/api/appointments/student/${user.id}`, {
        headers: getAuthHeaders(),
      });
      setRequests(res.data);
    } catch (error) {
      console.log(error);
    }
  }, [user?.id]);

  const fetchNotifications = useCallback(async () => {
    if (!user?.id) {
      return;
    }

    try {
      const res = await axios.get(`${API_URL}/api/notifications/${user.id}`, {
        headers: getAuthHeaders(),
      });
      setNotifications(res.data);
    } catch (error) {
      console.log(error);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchFaculty();
  }, [fetchFaculty]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user?.id) {
      return undefined;
    }

    fetchRequests();
    fetchNotifications();

    const socket = io(API_URL);
    socket.on("availabilityUpdated", fetchFaculty);
    socket.on("appointmentsUpdated", () => {
      fetchRequests();
      fetchNotifications();
    });
    socket.on("notificationCreated", (payload) => {
      if (Number(payload?.userId) === Number(user.id)) {
        fetchNotifications();
      }
    });

    return () => socket.disconnect();
  }, [fetchFaculty, fetchNotifications, fetchRequests, user?.id]);

  const departments = useMemo(
    () => [...new Set(faculty.map((item) => item.department).filter(Boolean))],
    [faculty]
  );

  const subjects = useMemo(
    () =>
      [...new Set(
        faculty.flatMap((item) =>
          String(item.subjects || "")
            .split(", ")
            .filter(Boolean)
        )
      )],
    [faculty]
  );

  const bookAppointment = async (slot) => {
    try {
      const hasScheduledSlot =
        slot.status === "available" && slot.date && slot.start_time && slot.end_time;

      await axios.post(
        `${API_URL}/api/appointments/create`,
        {
          faculty_id: slot.faculty_id,
          message: notes[slot.faculty_id] || "Need help with consultation",
          scheduled_time: hasScheduledSlot
            ? `${String(slot.date).slice(0, 10)} ${String(slot.start_time).slice(0, 8)}`
            : null,
        },
        {
          headers: getAuthHeaders(),
        }
      );

      alert("Appointment requested successfully");
      setNotes((prev) => ({ ...prev, [slot.faculty_id]: "" }));
      fetchRequests();
      fetchNotifications();
    } catch (error) {
      alert(error.response?.data?.message || "Error booking appointment");
    }
  };

  const deleteRequest = async (id) => {
    const shouldDelete = window.confirm("Do you want to delete this request?");

    if (!shouldDelete) {
      return;
    }

    try {
      await axios.delete(`${API_URL}/api/appointments/${id}`, {
        headers: getAuthHeaders(),
      });
      alert("Request deleted successfully");
      fetchRequests();
      fetchNotifications();
    } catch (error) {
      alert(error.response?.data?.message || "Error deleting request");
    }
  };

  const markAsRead = async (id) => {
    try {
      await axios.put(
        `${API_URL}/api/notifications/${id}/read`,
        {},
        { headers: getAuthHeaders() }
      );
      fetchNotifications();
    } catch (error) {
      console.log(error);
    }
  };

  const pendingCount = requests.filter((item) => item.status === "pending").length;

  return (
    <div style={styles.container}>
      <div style={styles.headerRow}>
        <div>
          <h2 style={styles.title}>🎓 Student Dashboard</h2>
          <p style={styles.subtitle}>Welcome, {user?.name}</p>
          <p style={styles.subtitle}>Current Time: {currentTime.toLocaleString()}</p>
        </div>
        <button style={styles.logoutBtn} onClick={logout}>
          Logout
        </button>
      </div>

      <div style={styles.summaryRow}>
        <div style={styles.summaryCard}>
          <strong>{faculty.length}</strong>
          <span>Registered Faculty</span>
        </div>
        <div style={styles.summaryCard}>
          <strong>{requests.length}</strong>
          <span>Total Requests</span>
        </div>
        <div style={styles.summaryCard}>
          <strong>{pendingCount}</strong>
          <span>Pending Replies</span>
        </div>
      </div>

      <section style={styles.filterPanel}>
        <h3>🔍 Search Faculty</h3>
        <div style={styles.filterGrid}>
          <select
            style={styles.input}
            value={filters.department}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, department: e.target.value }))
            }
          >
            <option value="">All Departments</option>
            {departments.map((department) => (
              <option key={department} value={department}>
                {department}
              </option>
            ))}
          </select>

          <select
            style={styles.input}
            value={filters.subject}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, subject: e.target.value }))
            }
          >
            <option value="">All Subjects</option>
            {subjects.map((subject) => (
              <option key={subject} value={subject}>
                {subject}
              </option>
            ))}
          </select>

          <select
            style={styles.input}
            value={filters.status}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, status: e.target.value }))
            }
          >
            <option value="">All Statuses</option>
            <option value="available">Available</option>
            <option value="busy">Busy</option>
            <option value="in_class">In Class</option>
            <option value="not_available">Not Available</option>
          </select>
        </div>
      </section>

      <section>
        <h3 style={styles.sectionTitle}>�‍🏫 Registered Faculty</h3>
        {loading ? (
          <p>Loading faculty schedule...</p>
        ) : (
          <div style={styles.cardContainer}>
            {faculty.length === 0 && <p>No registered faculty match the selected filters.</p>}
            {faculty.map((slot) => {
              const canRequest = Boolean(notes[slot.faculty_id]?.trim());
              const hasScheduledSlot =
                slot.status === "available" && slot.date && slot.start_time && slot.end_time;

              return (
                <div key={slot.faculty_id} style={styles.card}>
                  <h4 style={styles.name}>{slot.name}</h4>
                  <p style={styles.text}>{slot.department || "Department not set"}</p>
                  <p style={styles.text}>Subjects: {slot.subjects || "Not assigned"}</p>
                  <p style={styles.text}>{formatSlot(slot)}</p>
                  <p>
                    Status:{" "}
                    <span style={{ color: statusColors[slot.status], fontWeight: "bold" }}>
                      {formatStatus(slot.status)}
                    </span>
                  </p>

                      <textarea
                    style={styles.textarea}
                    placeholder="Add a short reason for your request"
                    value={notes[slot.faculty_id] || ""}
                    onChange={(e) =>
                      setNotes((prev) => ({ ...prev, [slot.faculty_id]: e.target.value }))
                    }
                  />

                  <button
                    onClick={() => bookAppointment(slot)}
                    disabled={!canRequest}
                    style={{
                      ...styles.bookBtn,
                      background: canRequest ? "#5b42f3" : "#c7c7c7",
                      cursor: canRequest ? "pointer" : "not-allowed",
                    }}
                  >
                    {slot.status === "available"
                      ? "Send Request"
                      : "Send Message (faculty unavailable)"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section style={styles.bottomGrid}>
        <div style={styles.panel}>
          <h3>📩 My Request Status</h3>
          {requests.length === 0 ? (
            <p>No requests yet.</p>
          ) : (
            requests.map((request) => (
              <div key={request.id} style={styles.requestItem}>
                <strong>{request.faculty_name}</strong>
                <p>{request.department}</p>
                <p>{formatDisplayDateTime(request.scheduled_time)}</p>
                <p>{request.message}</p>
                <span
                  style={{
                    ...styles.badge,
                    background: statusColors[request.status] || "#666",
                  }}
                >
                  {formatStatus(request.status)}
                </span>
                <div style={styles.actionRow}>
                  <button style={styles.deleteBtn} onClick={() => deleteRequest(request.id)}>
                    Delete Request
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div style={styles.panel}>
          <h3>🔔 Notifications</h3>
          {notifications.length === 0 ? (
            <p>No notifications yet.</p>
          ) : (
            notifications.map((note) => (
              <div key={note.id} style={styles.notificationItem}>
                <p style={{ margin: 0 }}>{note.message}</p>
                <small>{formatDisplayDateTime(note.created_at)}</small>
                {!note.is_read && (
                  <button style={styles.smallBtn} onClick={() => markAsRead(note.id)}>
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    padding: "24px",
    background: "linear-gradient(to right, #f3edff, #e1f5fe)",
  },
  headerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "16px",
    flexWrap: "wrap",
  },
  title: {
    margin: 0,
    color: "#4527a0",
  },
  subtitle: {
    marginTop: "6px",
    color: "#444",
  },
  logoutBtn: {
    padding: "10px 16px",
    border: "none",
    borderRadius: "10px",
    background: "#6a1b9a",
    color: "#fff",
    cursor: "pointer",
  },
  summaryRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: "12px",
    margin: "20px 0",
  },
  summaryCard: {
    background: "#fff",
    padding: "16px",
    borderRadius: "14px",
    boxShadow: "0 6px 16px rgba(0,0,0,0.08)",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  filterPanel: {
    background: "#fff",
    padding: "18px",
    borderRadius: "16px",
    boxShadow: "0 6px 16px rgba(0,0,0,0.08)",
    marginBottom: "20px",
  },
  filterGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "12px",
  },
  input: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1px solid #ccc",
    boxSizing: "border-box",
  },
  sectionTitle: {
    color: "#4527a0",
  },
  cardContainer: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: "16px",
  },
  card: {
    background: "#fff",
    padding: "20px",
    borderRadius: "16px",
    boxShadow: "0 6px 16px rgba(0,0,0,0.08)",
  },
  name: {
    marginTop: 0,
    color: "#4a148c",
  },
  text: {
    color: "#555",
    marginBottom: "8px",
  },
  textarea: {
    width: "100%",
    minHeight: "80px",
    padding: "10px",
    borderRadius: "10px",
    border: "1px solid #ccc",
    boxSizing: "border-box",
    marginBottom: "10px",
  },
  bookBtn: {
    width: "100%",
    padding: "10px",
    border: "none",
    borderRadius: "10px",
    color: "#fff",
    fontWeight: "bold",
  },
  bottomGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "16px",
    marginTop: "24px",
  },
  panel: {
    background: "#fff",
    padding: "18px",
    borderRadius: "16px",
    boxShadow: "0 6px 16px rgba(0,0,0,0.08)",
  },
  requestItem: {
    borderBottom: "1px solid #eee",
    padding: "10px 0",
  },
  notificationItem: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "10px 0",
    borderBottom: "1px solid #eee",
  },
  badge: {
    display: "inline-block",
    color: "#fff",
    padding: "4px 10px",
    borderRadius: "999px",
    fontSize: "12px",
  },
  actionRow: {
    marginTop: "10px",
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
  },
  deleteBtn: {
    padding: "7px 12px",
    border: "none",
    borderRadius: "8px",
    background: "#c62828",
    color: "#fff",
    cursor: "pointer",
  },
  smallBtn: {
    width: "fit-content",
    padding: "6px 10px",
    border: "none",
    borderRadius: "8px",
    background: "#ede7f6",
    cursor: "pointer",
  },
};

export default Dashboard;
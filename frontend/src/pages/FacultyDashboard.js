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

const statusOptions = [
  { value: "available", label: "Available" },
  { value: "busy", label: "Busy" },
  { value: "in_class", label: "In Class" },
  { value: "not_available", label: "Not Available" },
];

const formatStatus = (value = "") =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

const getLocalDateValue = () => {
  const now = new Date();
  const timezoneOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - timezoneOffset).toISOString().slice(0, 10);
};

const formatDisplayDate = (value, includeWeekday = false) => {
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
    weekday: includeWeekday ? "long" : undefined,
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

function FacultyDashboard() {
  const storedUser = JSON.parse(localStorage.getItem("user") || "null");
  const [profile, setProfile] = useState(storedUser);
  const [availability, setAvailability] = useState([]);
  const [requests, setRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [slotForm, setSlotForm] = useState({
    date: getLocalDateValue(),
    start_time: "10:00",
    end_time: "11:00",
    status: "available",
  });

  const logout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    window.location.href = "/";
  };

  const fetchProfile = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/api/auth/me`, {
        headers: getAuthHeaders(),
      });
      setProfile(res.data.user);
      localStorage.setItem("user", JSON.stringify(res.data.user));
    } catch (error) {
      console.log(error);
    }
  }, []);

  const fetchAvailability = useCallback(async () => {
    if (!storedUser?.id) {
      return;
    }

    try {
      const res = await axios.get(`${API_URL}/api/availability/faculty/${storedUser.id}`, {
        headers: getAuthHeaders(),
      });
      setAvailability(res.data);
    } catch (error) {
      console.log(error);
    }
  }, [storedUser?.id]);

  const fetchRequests = useCallback(async () => {
    if (!storedUser?.id) {
      return;
    }

    try {
      const res = await axios.get(`${API_URL}/api/appointments/faculty/${storedUser.id}`, {
        headers: getAuthHeaders(),
      });
      setRequests(res.data);
    } catch (error) {
      console.log(error);
    }
  }, [storedUser?.id]);

  const fetchNotifications = useCallback(async () => {
    if (!storedUser?.id) {
      return;
    }

    try {
      const res = await axios.get(`${API_URL}/api/notifications/${storedUser.id}`, {
        headers: getAuthHeaders(),
      });
      setNotifications(res.data);
    } catch (error) {
      console.log(error);
    }
  }, [storedUser?.id]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetchProfile();
    fetchAvailability();
    fetchRequests();
    fetchNotifications();

    const socket = io(API_URL);
    socket.on("availabilityUpdated", (payload) => {
      if (!payload?.facultyId || Number(payload.facultyId) === Number(storedUser?.id)) {
        fetchAvailability();
      }
    });
    socket.on("appointmentsUpdated", (payload) => {
      if (!payload?.facultyId || Number(payload.facultyId) === Number(storedUser?.id)) {
        fetchRequests();
        fetchNotifications();
      }
    });
    socket.on("notificationCreated", (payload) => {
      if (Number(payload?.userId) === Number(storedUser?.id)) {
        fetchNotifications();
      }
    });

    return () => socket.disconnect();
  }, [fetchAvailability, fetchNotifications, fetchProfile, fetchRequests, storedUser?.id]);

  const saveSlot = async (event) => {
    event.preventDefault();

    try {
      await axios.post(`${API_URL}/api/availability/add`, slotForm, {
        headers: getAuthHeaders(),
      });
      alert("Time slot saved successfully");
      fetchAvailability();
    } catch (error) {
      alert(error.response?.data?.message || "Could not save slot");
    }
  };

  const updateAvailabilityStatus = async (id, status) => {
    try {
      await axios.put(
        `${API_URL}/api/availability/${id}`,
        { status },
        { headers: getAuthHeaders() }
      );
      fetchAvailability();
    } catch (error) {
      alert(error.response?.data?.message || "Error updating slot");
    }
  };

  const updateRequestStatus = async (id, status) => {
    try {
      await axios.put(
        `${API_URL}/api/appointments/${id}`,
        { status },
        { headers: getAuthHeaders() }
      );
      alert(`Request ${status}`);
      fetchRequests();
      fetchNotifications();
    } catch (error) {
      alert(error.response?.data?.message || "Error updating request");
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

  const today = getLocalDateValue();
  const todaySchedule = availability.filter(
    (slot) => String(slot.date).slice(0, 10) === today
  );
  const pendingRequests = requests.filter((request) => request.status === "pending");

  const weeklySchedule = useMemo(() => {
    return availability.reduce((acc, slot) => {
      const key = String(slot.date).slice(0, 10);
      acc[key] = acc[key] || [];
      acc[key].push(slot);
      return acc;
    }, {});
  }, [availability]);

  const subjectText = Array.isArray(profile?.subjects)
    ? profile.subjects.join(", ")
    : profile?.subjects || "Not assigned yet";

  return (
    <div style={styles.container}>
      <div style={styles.headerRow}>
        <div>
          <h2 style={styles.title}>👩‍🏫 Faculty Dashboard</h2>
          <p style={styles.subtitle}>Welcome, {profile?.name}</p>
          <p style={styles.subtitle}>Current Time: {currentTime.toLocaleString()}</p>
        </div>
        <button style={styles.logoutBtn} onClick={logout}>
          Logout
        </button>
      </div>

      <div style={styles.profileCard}>
        <h3 style={{ marginTop: 0 }}>Faculty Profile</h3>
        <p><strong>Name:</strong> {profile?.name}</p>
        <p><strong>Department:</strong> {profile?.department || "Not added"}</p>
        <p><strong>Subjects:</strong> {subjectText}</p>
      </div>

      <div style={styles.summaryRow}>
        <div style={styles.summaryCard}><strong>{todaySchedule.length}</strong><span>Today's Schedule</span></div>
        <div style={styles.summaryCard}><strong>{pendingRequests.length}</strong><span>Pending Requests</span></div>
        <div style={styles.summaryCard}><strong>{availability.length}</strong><span>Total Time Slots</span></div>
      </div>

      <div style={styles.layoutGrid}>
        <section style={styles.panel}>
          <h3>⏰ Time Slot Management</h3>
          <form onSubmit={saveSlot} style={styles.formGrid}>
            <input
              type="date"
              style={styles.input}
              value={slotForm.date}
              onChange={(e) => setSlotForm((prev) => ({ ...prev, date: e.target.value }))}
              required
            />
            <input
              type="time"
              style={styles.input}
              value={slotForm.start_time}
              onChange={(e) =>
                setSlotForm((prev) => ({ ...prev, start_time: e.target.value }))
              }
              required
            />
            <input
              type="time"
              style={styles.input}
              value={slotForm.end_time}
              onChange={(e) =>
                setSlotForm((prev) => ({ ...prev, end_time: e.target.value }))
              }
              required
            />
            <select
              style={styles.input}
              value={slotForm.status}
              onChange={(e) => setSlotForm((prev) => ({ ...prev, status: e.target.value }))}
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button type="submit" style={styles.primaryBtn}>
              Save Slot
            </button>
          </form>
        </section>

        <section style={styles.panel}>
          <h3>📩 Pending Requests</h3>
          {requests.length === 0 ? (
            <p>No student requests yet.</p>
          ) : (
            requests.map((request) => (
              <div key={request.id} style={styles.requestItem}>
                <strong>{request.student_name}</strong>
                <p>{request.student_department || "Student"}</p>
                <p>{request.message}</p>
                <p>{formatDisplayDateTime(request.scheduled_time)}</p>
                <span
                  style={{
                    ...styles.badge,
                    background: statusColors[request.status] || "#666",
                  }}
                >
                  {formatStatus(request.status)}
                </span>

                <div style={{ marginTop: "10px", display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {request.status === "pending" && (
                    <>
                      <button
                        style={{ ...styles.smallActionBtn, background: "#2e7d32", color: "#fff" }}
                        onClick={() => updateRequestStatus(request.id, "accepted")}
                      >
                        Accept
                      </button>
                      <button
                        style={{ ...styles.smallActionBtn, background: "#c62828", color: "#fff" }}
                        onClick={() => updateRequestStatus(request.id, "rejected")}
                      >
                        Reject
                      </button>
                    </>
                  )}
                  <button
                    style={{ ...styles.smallActionBtn, background: "#8e24aa", color: "#fff" }}
                    onClick={() => deleteRequest(request.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>

      <section style={styles.panel}>
        <h3>📅 Today's Schedule</h3>
        <div style={styles.cardGrid}>
          {todaySchedule.length === 0 && <p>No slots scheduled for today.</p>}
          {todaySchedule.map((slot) => (
            <div key={slot.id} style={styles.slotCard}>
              <p style={{ marginTop: 0 }}>
                <strong>{String(slot.start_time).slice(0, 5)} - {String(slot.end_time).slice(0, 5)}</strong>
              </p>
              <select
                style={styles.input}
                value={slot.status}
                onChange={(e) => updateAvailabilityStatus(slot.id, e.target.value)}
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </section>

      <div style={styles.layoutGrid}>
        <section style={styles.panel}>
          <h3>🗓️ Weekly Schedule View</h3>
          {Object.keys(weeklySchedule).length === 0 ? (
            <p>No schedule added yet.</p>
          ) : (
            Object.entries(weeklySchedule).map(([date, slots]) => (
              <div key={date} style={styles.weekBlock}>
                <strong>{formatDisplayDate(date, true)}</strong>
                {slots.map((slot) => (
                  <p key={slot.id} style={{ margin: "6px 0" }}>
                    {String(slot.start_time).slice(0, 5)} - {String(slot.end_time).slice(0, 5)} • {formatStatus(slot.status)}
                  </p>
                ))}
              </div>
            ))
          )}
        </section>

        <section style={styles.panel}>
          <h3>🔔 Notifications</h3>
          {notifications.length === 0 ? (
            <p>No notifications yet.</p>
          ) : (
            notifications.map((note) => (
              <div key={note.id} style={styles.notificationItem}>
                <p style={{ margin: 0 }}>{note.message}</p>
                <small>{formatDisplayDateTime(note.created_at)}</small>
                {!note.is_read && (
                  <button style={styles.smallActionBtn} onClick={() => markAsRead(note.id)}>
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    padding: "24px",
    background: "linear-gradient(to right, #5e35b1, #7e57c2)",
    color: "#fff",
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
  },
  subtitle: {
    color: "#ede7f6",
  },
  logoutBtn: {
    padding: "10px 16px",
    border: "none",
    borderRadius: "10px",
    background: "#b71c1c",
    color: "#fff",
    cursor: "pointer",
  },
  profileCard: {
    background: "rgba(255,255,255,0.12)",
    padding: "18px",
    borderRadius: "16px",
    margin: "18px 0",
  },
  summaryRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: "12px",
    marginBottom: "18px",
  },
  summaryCard: {
    background: "rgba(255,255,255,0.12)",
    padding: "16px",
    borderRadius: "14px",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  layoutGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "16px",
    marginBottom: "18px",
  },
  panel: {
    background: "rgba(255,255,255,0.12)",
    padding: "18px",
    borderRadius: "16px",
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
    gap: "10px",
  },
  input: {
    width: "100%",
    padding: "10px",
    borderRadius: "10px",
    border: "none",
    boxSizing: "border-box",
  },
  primaryBtn: {
    border: "none",
    borderRadius: "10px",
    background: "#1b5e20",
    color: "#fff",
    cursor: "pointer",
    fontWeight: "bold",
  },
  requestItem: {
    borderBottom: "1px solid rgba(255,255,255,0.15)",
    padding: "10px 0",
  },
  badge: {
    display: "inline-block",
    padding: "4px 10px",
    borderRadius: "999px",
    fontSize: "12px",
    color: "#fff",
  },
  smallActionBtn: {
    marginRight: "8px",
    padding: "7px 10px",
    border: "none",
    borderRadius: "8px",
    cursor: "pointer",
  },
  cardGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "12px",
  },
  slotCard: {
    background: "rgba(255,255,255,0.1)",
    padding: "14px",
    borderRadius: "12px",
  },
  weekBlock: {
    padding: "10px 0",
    borderBottom: "1px solid rgba(255,255,255,0.15)",
  },
  notificationItem: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "10px 0",
    borderBottom: "1px solid rgba(255,255,255,0.15)",
  },
};

export default FacultyDashboard;
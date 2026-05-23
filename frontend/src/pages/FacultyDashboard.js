import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "../components/common/Toast";
import { io } from "socket.io-client";
import api from "../services/api";
import { API_URL } from "../config";
import { formatStatus, formatDisplayDate, formatDisplayDateTime, statusColors } from "../utils/format";

const statusOptions = [
  { value: "available", label: "Available" },
  { value: "busy", label: "Busy" },
  { value: "in_class", label: "In Class" },
  { value: "not_available", label: "Not Available" },
];


const getLocalDateValue = () => {
  const now = new Date();
  const timezoneOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - timezoneOffset).toISOString().slice(0, 10);
};

function FacultyDashboard() {
  const { showToast } = useToast();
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
      const res = await api.fetchProfile();
      setProfile(res.user);
      localStorage.setItem("user", JSON.stringify(res.user));
    } catch (error) {
      console.error(error);
    }
  }, []);

  const fetchAvailability = useCallback(async () => {
    if (!storedUser?.id) return;

    try {
      const data = await api.getFacultyAvailability(storedUser.id);
      setAvailability(data);
    } catch (error) {
      console.error(error);
    }
  }, [storedUser?.id]);

  const fetchRequests = useCallback(async () => {
    if (!storedUser?.id) return;

    try {
      const data = await api.getFacultyAppointments(storedUser.id);
      setRequests(data);
    } catch (error) {
      console.error(error);
    }
  }, [storedUser?.id]);

  const fetchNotifications = useCallback(async () => {
    if (!storedUser?.id) return;

    try {
      const data = await api.getNotifications(storedUser.id);
      setNotifications(data);
    } catch (error) {
      console.error(error);
    }
  }, [storedUser?.id]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
  const interval = setInterval(() => {
    setAvailability((prevSlots) =>
      prevSlots.map((slot) => {
        const now = new Date();

        // Create full datetime for slot end
        const slotEnd = new Date(`${slot.date}T${slot.end_time}`);

        // If current time passed AND still available → update
        if (now > slotEnd && slot.status === "available") {
          return { ...slot, status: "not_available" };
        }

        return slot;
      })
    );
  }, 60000); // runs every 1 minute

  return () => clearInterval(interval);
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
      await api.addAvailabilitySlot(slotForm);
      showToast("Time slot saved successfully", "success");
      fetchAvailability();
    } catch (error) {
      showToast(error.response?.data?.message || "Could not save slot", "error");
    }
  };

  const updateAvailabilityStatus = async (id, status) => {
    try {
      await api.updateAvailabilitySlot(id, status);
      showToast("Slot updated", "success");
      fetchAvailability();
    } catch (error) {
      showToast(error.response?.data?.message || "Error updating slot", "error");
    }
  };

  const deleteSlot = async (id) => {
    const shouldDelete = window.confirm("Do you want to delete this time slot?");
    if (!shouldDelete) return;
    try {
      await api.deleteAvailabilitySlot(id);
      showToast("Time slot deleted successfully", "success");
      fetchAvailability();
    } catch (error) {
      showToast(error.response?.data?.message || "Error deleting time slot", "error");
    }
  };

  const updateRequestStatus = async (id, status) => {
    try {
      await api.updateAppointmentStatus(id, status);
      showToast(`Request ${status}`, "success");
      fetchRequests();
      fetchNotifications();
    } catch (error) {
      showToast(error.response?.data?.message || "Error updating request", "error");
    }
  };

  const deleteRequest = async (id) => {
    const shouldDelete = window.confirm("Do you want to delete this request?");

    if (!shouldDelete) return;

    try {
      await api.deleteAppointment(id);
      alert("Request deleted successfully");
      fetchRequests();
      fetchNotifications();
    } catch (error) {
      alert(error.response?.data?.message || "Error deleting request");
    }
  };

  const markAsRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      fetchNotifications();
    } catch (error) {
      console.error(error);
    }
  };

  const today = getLocalDateValue();
 const todaySchedule = availability.filter((slot) => {
  const slotDate = new Date(slot.date).toISOString().slice(0, 10);
  return slotDate === today;
});
  const pendingRequests = requests.filter((request) => request.status === "pending");

  const weeklySchedule = useMemo(() => {
    return availability.reduce((acc, slot) => {
      const key = String(slot.date).slice(0, 10);
      acc[key] = acc[key] || [];
      acc[key].push(slot);
      return acc;
    }, {});
  }, [availability]);

  const getSlotStatus = (slot) => {
    const now = new Date();
    const slotStart = new Date(`${slot.date}T${slot.start_time}`);
    const slotEnd = new Date(`${slot.date}T${slot.end_time}`);

    if (now < slotStart) {
      return slot.status; // Future slot - show stored status
    } else if (now >= slotStart && now <= slotEnd) {
      return "in_class"; // Currently active
    } else {
      return "not_available"; // Past slot
    }
  };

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
        <div style={styles.slotBlocks}>
          {todaySchedule.length === 0 && <p>No slots scheduled for today.</p>}
          {todaySchedule.map((slot) => {
            const currentStatus = getSlotStatus(slot);
            return (
              <div key={slot.id} style={styles.slotBlock}>
                <div style={styles.slotTime}>
                  <strong>{String(slot.start_time).slice(0, 5)} - {String(slot.end_time).slice(0, 5)}</strong>
                </div>
                <div style={styles.slotStatus}>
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
                  <div style={{ marginTop: "4px" }}>
                    <span style={{
                      ...styles.statusBadge,
                      background: statusColors[currentStatus] || "#666"
                    }}>
                      Current: {formatStatus(currentStatus)}
                    </span>
                  </div>
                </div>
                <div style={styles.slotActions}>
                  <button
                    style={{ ...styles.smallActionBtn, background: "#c62828", color: "#fff" }}
                    onClick={() => deleteSlot(slot.id)}
                  >
                    Delete slot
                  </button>
                </div>
              </div>
            );
          })}
        </div>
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
  statusBadge: {
    display: "inline-block",
    padding: "4px 10px",
    borderRadius: "999px",
    fontSize: "12px",
    color: "#fff",
    fontWeight: "bold",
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
  slotBlocks: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
  slotBlock: {
    background: "rgba(255,255,255,0.1)",
    padding: "16px",
    borderRadius: "12px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    flexWrap: "wrap",
  },
  slotTime: {
    flex: "1",
    minWidth: "120px",
  },
  slotStatus: {
    flex: "1",
    minWidth: "150px",
  },
  slotActions: {
    flex: "0 0 auto",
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
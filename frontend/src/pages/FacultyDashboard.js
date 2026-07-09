import { useCallback, useEffect, useState } from "react";
import { useToast } from "../components/common/Toast";
import { io } from "socket.io-client";
import api from "../services/api";
import { API_URL } from "../config";
import { formatStatus, formatDisplayDateTime } from "../utils/format";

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

  const normalizeDateKey = useCallback((value) => {
    if (!value) return "";

    let date;
    if (typeof value === "string") {
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return value;
      } else if (/^\d{2}-\d{2}-\d{4}$/.test(value)) {
        const [day, month, year] = value.split("-");
        return `${year}-${month}-${day}`;
      } else {
        date = new Date(value);
      }
    } else if (value instanceof Date) {
      date = value;
    } else {
      return "";
    }

    if (Number.isNaN(date.getTime())) return "";
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }, []);

  const buildDateTime = useCallback((slot, timeValue) => {
    const dateKey = normalizeDateKey(slot.date);
    if (!dateKey || !timeValue) return null;
    return new Date(`${dateKey}T${String(timeValue).slice(0, 8)}`);
  }, [normalizeDateKey]);

  const getSlotStatus = useCallback((slot) => {
    const now = new Date();
    const slotStart = buildDateTime(slot, slot.start_time);
    const slotEnd = buildDateTime(slot, slot.end_time);

    if (!slotStart || !slotEnd || Number.isNaN(slotStart.getTime()) || Number.isNaN(slotEnd.getTime())) {
      return slot.status || "not_available";
    }

    if (now < slotStart) {
      return slot.status; // Future slot
    } else if (now >= slotStart && now <= slotEnd) {
      return "in_class"; // Currently active
    } else {
      return "not_available"; // Past slot
    }
  }, [buildDateTime]);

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
          const slotEnd = buildDateTime(slot, slot.end_time);
          if (slotEnd && new Date() > slotEnd && slot.status === "available") {
            return { ...slot, status: "not_available" };
          }
          return slot;
        })
      );
    }, 60000);

    return () => clearInterval(interval);
  }, [buildDateTime]);

  useEffect(() => {
    fetchProfile();
    fetchAvailability();
    fetchRequests();
    fetchNotifications();

    const socket = io(API_URL);
    socket.emit("joinUser", storedUser?.id);

    socket.on("availabilityUpdated", (payload) => {
      if (!payload?.facultyId || Number(payload.facultyId) === Number(storedUser?.id)) {
        api.clearCache();
        fetchAvailability();
      }
    });
    socket.on("myAvailabilityUpdated", () => {
      api.clearCache();
      fetchAvailability();
    });
    socket.on("appointmentsUpdated", (payload) => {
      if (!payload?.facultyId || Number(payload.facultyId) === Number(storedUser?.id)) {
        api.clearCache();
        fetchRequests();
        fetchNotifications();
      }
    });
    socket.on("myAppointmentUpdated", (payload) => {
      if (Number(payload?.facultyId) === Number(storedUser?.id)) {
        api.clearCache();
        fetchRequests();
        fetchNotifications();
      }
    });
    socket.on("notificationCreated", (payload) => {
      if (Number(payload?.userId) === Number(storedUser?.id)) {
        api.clearCache();
        fetchNotifications();
      }
    });

    return () => {
      socket.disconnect();
      api.clearCache();
    };
  }, [fetchAvailability, fetchNotifications, fetchProfile, fetchRequests, storedUser?.id]);

  const saveSlot = async (event) => {
    event.preventDefault();
    if (slotForm.start_time >= slotForm.end_time) {
      showToast("End time must be after start time.", "error");
      return;
    }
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
      showToast("Slot status updated", "success");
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
      showToast("Request deleted successfully", "success");
      fetchRequests();
      fetchNotifications();
    } catch (error) {
      showToast(error.response?.data?.message || "Error deleting request", "error");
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
  const todaySchedule = availability.filter(
    (slot) => normalizeDateKey(slot.date) === today
  );
  const pendingRequests = requests.filter((request) => request.status === "pending");

  const subjectText = Array.isArray(profile?.subjects)
    ? profile.subjects.join(", ")
    : profile?.subjects || "Not assigned yet";

  return (
    <div style={styles.container}>
      <header style={styles.headerRow}>
        <div>
          <h2 style={styles.title}>👩‍🏫 Faculty Dashboard</h2>
          <p style={styles.subtitle}>Welcome back, {profile?.name}</p>
          <span style={styles.clock}>🕒 {currentTime.toLocaleTimeString()}</span>
        </div>
        <button className="btn-premium" style={styles.logoutBtn} onClick={logout}>
          Logout
        </button>
      </header>

      {/* Profile Card */}
      <div className="glass-container animate-fade-in" style={styles.profileCard}>
        <h3 style={{ marginTop: 0, color: "#1e1b4b", fontSize: "18px" }}>Faculty Profile</h3>
        <div style={styles.profileGrid}>
          <p style={styles.profileText}><strong>Name:</strong> {profile?.name}</p>
          <p style={styles.profileText}><strong>Department:</strong> {profile?.department || "Not added"}</p>
          <p style={styles.profileText}><strong>Subjects:</strong> <span style={{ color: "#6d28d9" }}>{subjectText}</span></p>
        </div>
      </div>

      {/* Summary Cards */}
      <div style={styles.summaryRow}>
        <div className="glass-card-simple" style={styles.summaryCard}>
          <span style={styles.summaryNumber}>{todaySchedule.length}</span>
          <span style={styles.summaryLabel}>Today's Schedule</span>
        </div>
        <div className="glass-card-simple" style={styles.summaryCard}>
          <span style={styles.summaryNumber}>{pendingRequests.length}</span>
          <span style={styles.summaryLabel}>Pending Requests</span>
        </div>
        <div className="glass-card-simple" style={styles.summaryCard}>
          <span style={styles.summaryNumber}>{availability.length}</span>
          <span style={styles.summaryLabel}>Total Time Slots</span>
        </div>
      </div>

      {/* Layout Grid */}
      <div className="dashboard-grid" style={{ marginBottom: "35px" }}>
        {/* Time Slot Management */}
        <section className="glass-container animate-fade-in" style={styles.panel}>
          <h3 style={styles.panelTitle}>⏰ Time Slot Management</h3>
          <form onSubmit={saveSlot} style={styles.formGrid}>
            <div style={styles.formGroup}>
              <label style={styles.formLabel}>Date</label>
              <input
                type="date"
                className="input-premium"
                value={slotForm.date}
                onChange={(e) => setSlotForm((prev) => ({ ...prev, date: e.target.value }))}
                required
              />
            </div>
            <div style={styles.formGroup}>
              <label style={styles.formLabel}>Start Time</label>
              <input
                type="time"
                className="input-premium"
                value={slotForm.start_time}
                onChange={(e) =>
                  setSlotForm((prev) => ({ ...prev, start_time: e.target.value }))
                }
                required
              />
            </div>
            <div style={styles.formGroup}>
              <label style={styles.formLabel}>End Time</label>
              <input
                type="time"
                className="input-premium"
                value={slotForm.end_time}
                onChange={(e) =>
                  setSlotForm((prev) => ({ ...prev, end_time: e.target.value }))
                }
                required
              />
            </div>
            <div style={styles.formGroup}>
              <label style={styles.formLabel}>Initial Status</label>
              <select
                className="input-premium"
                value={slotForm.status}
                onChange={(e) => setSlotForm((prev) => ({ ...prev, status: e.target.value }))}
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn-premium" style={{ gridColumn: "1/-1", marginTop: "10px" }}>
              Save New Slot
            </button>
          </form>
        </section>

        {/* Student Requests */}
        <section className="glass-container animate-fade-in" style={styles.panel}>
          <h3 style={styles.panelTitle}>📩 Student Requests</h3>
          <div style={styles.scrollList}>
            {requests.length === 0 ? (
              <p style={{ color: "#6b7280", fontStyle: "italic" }}>No requests received.</p>
            ) : (
              requests.map((request) => (
                <div key={request.id} style={styles.requestItem}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <strong style={{ color: "#1e1b4b", fontSize: "15px" }}>{request.student_name}</strong>
                      <span style={{ color: "#6b7280", fontSize: "12px", marginLeft: "8px" }}>
                        ({request.student_department || "Student"})
                      </span>
                    </div>
                    <span className={`status-pill status-${request.status}`} style={{ fontSize: "11px" }}>
                      {formatStatus(request.status)}
                    </span>
                  </div>
                  <p style={{ margin: "6px 0", color: "#4b5563", fontSize: "13px" }}>"{request.message}"</p>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <small style={{ color: "#9ca3af" }}>
                      {request.scheduled_time
                        ? `📅 Slot: ${formatDisplayDateTime(request.scheduled_time)}`
                        : "💬 General message (Unavailable)"}
                    </small>
                  </div>

                  <div style={{ marginTop: "12px", display: "flex", gap: "8px" }}>
                    {request.status === "pending" && (
                      <>
                        <button
                          className="btn-premium"
                          style={{ ...styles.smallActionBtn, background: "linear-gradient(135deg, #10b981, #059669)", color: "#fff" }}
                          onClick={() => updateRequestStatus(request.id, "accepted")}
                        >
                          Accept
                        </button>
                        <button
                          className="btn-premium"
                          style={{ ...styles.smallActionBtn, background: "linear-gradient(135deg, #ef4444, #dc2626)", color: "#fff" }}
                          onClick={() => updateRequestStatus(request.id, "rejected")}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    <button
                      className="btn-premium-outline"
                      style={{ ...styles.smallActionBtn, padding: "5px 10px", borderRadius: "8px" }}
                      onClick={() => deleteRequest(request.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Today's Schedule & Notifications list */}
      <div className="dashboard-grid" style={{ marginBottom: "40px" }}>
        {/* Today's Schedule Block */}
        <section className="glass-container animate-fade-in" style={styles.panel}>
          <h3 style={styles.panelTitle}>📅 Today's Schedule Details</h3>
          <div style={styles.scrollList}>
            {todaySchedule.length === 0 && (
              <p style={{ color: "#6b7280", fontStyle: "italic" }}>No slots scheduled for today.</p>
            )}
            {todaySchedule.map((slot) => {
              const currentStatus = getSlotStatus(slot);
              return (
                <div key={slot.id} style={styles.slotBlock}>
                  <div style={styles.slotTime}>
                    <strong style={{ fontSize: "16px", color: "#1e1b4b" }}>
                      🕒 {String(slot.start_time).slice(0, 5)} - {String(slot.end_time).slice(0, 5)}
                    </strong>
                  </div>
                  <div style={styles.slotStatus}>
                    <select
                      className="input-premium"
                      style={{ padding: "6px 10px", fontSize: "13px" }}
                      value={slot.status}
                      onChange={(e) => updateAvailabilityStatus(slot.id, e.target.value)}
                    >
                      {statusOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <div style={{ marginTop: "6px" }}>
                      <span className={`status-pill status-${currentStatus}`} style={{ fontSize: "11px" }}>
                        Current status: {formatStatus(currentStatus)}
                      </span>
                    </div>
                  </div>
                  <div style={styles.slotActions}>
                    <button
                      className="btn-premium"
                      style={{ ...styles.smallActionBtn, background: "linear-gradient(135deg, #ef4444, #dc2626)", padding: "7px 12px" }}
                      onClick={() => deleteSlot(slot.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Notifications */}
        <section className="glass-container animate-fade-in" style={styles.panel}>
          <h3 style={styles.panelTitle}>🔔 Inbox & Notifications</h3>
          <div style={styles.scrollList}>
            {notifications.length === 0 ? (
              <p style={{ color: "#6b7280", fontStyle: "italic" }}>No notifications yet.</p>
            ) : (
              notifications.map((note) => (
                <div
                  key={note.id}
                  style={{
                    ...styles.notificationRow,
                    borderLeft: note.is_read ? "3px solid #e2e8f0" : "3px solid #6d28d9",
                    backgroundColor: note.is_read ? "transparent" : "rgba(109, 40, 217, 0.02)",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontSize: "13px", color: "#1e1b4b" }}>{note.message}</p>
                    <small style={{ color: "#9ca3af", marginTop: "4px", display: "block" }}>
                      {formatDisplayDateTime(note.created_at)}
                    </small>
                  </div>
                  {!note.is_read && (
                    <button style={styles.smallReadBtn} onClick={() => markAsRead(note.id)}>
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    padding: "40px 24px",
    background: "linear-gradient(135deg, #4c1d95, #2e1065)",
    boxSizing: "border-box",
  },
  headerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "30px",
    flexWrap: "wrap",
    gap: "20px",
  },
  title: {
    margin: 0,
    color: "#fff",
    fontSize: "30px",
    fontWeight: "700",
  },
  subtitle: {
    margin: "4px 0 8px 0",
    color: "#ddd6fe",
    fontWeight: "500",
  },
  clock: {
    fontSize: "14px",
    color: "#ddd6fe",
    backgroundColor: "rgba(255,255,255,0.08)",
    padding: "6px 12px",
    borderRadius: "20px",
    border: "1px solid rgba(255,255,255,0.1)",
  },
  logoutBtn: {
    background: "linear-gradient(135deg, #ef4444, #dc2626)",
    boxShadow: "0 4px 12px rgba(239, 68, 68, 0.15)",
  },
  profileCard: {
    background: "rgba(255, 255, 255, 0.9)",
    marginBottom: "25px",
    padding: "20px 24px",
  },
  profileGrid: {
    display: "flex",
    flexWrap: "wrap",
    gap: "30px",
  },
  profileText: {
    margin: 0,
    fontSize: "14px",
    color: "#4b5563",
  },
  summaryRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "20px",
    marginBottom: "35px",
  },
  summaryCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "4px",
    padding: "20px",
    textAlign: "center",
    background: "rgba(255, 255, 255, 0.9)",
  },
  summaryNumber: {
    fontSize: "32px",
    fontWeight: "700",
    color: "#6d28d9",
  },
  summaryLabel: {
    fontSize: "14px",
    color: "#4b5563",
    fontWeight: "500",
  },
  panel: {
    background: "rgba(255, 255, 255, 0.9)",
    padding: "24px",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 8px 32px 0 rgba(0,0,0,0.2)",
  },
  panelTitle: {
    margin: "0 0 20px 0",
    color: "#1e1b4b",
    fontSize: "18px",
    fontWeight: "600",
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: "16px",
  },
  formGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  formLabel: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#4c1d95",
  },
  scrollList: {
    flex: 1,
    overflowY: "auto",
    maxHeight: "380px",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
  requestItem: {
    padding: "16px",
    backgroundColor: "rgba(255, 255, 255, 0.6)",
    border: "1px solid rgba(255, 255, 255, 0.4)",
    borderRadius: "14px",
    display: "flex",
    flexDirection: "column",
  },
  smallActionBtn: {
    padding: "6px 12px",
    fontSize: "12px",
    borderRadius: "8px",
    boxShadow: "none",
  },
  slotBlock: {
    padding: "14px",
    backgroundColor: "rgba(255, 255, 255, 0.6)",
    border: "1px solid rgba(255, 255, 255, 0.4)",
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
  notificationRow: {
    padding: "12px 14px",
    borderRadius: "10px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
  },
  smallReadBtn: {
    padding: "5px 10px",
    border: "none",
    borderRadius: "8px",
    background: "rgba(109, 40, 217, 0.08)",
    color: "#6d28d9",
    fontWeight: "600",
    fontSize: "11px",
    cursor: "pointer",
    transition: "all 0.2s ease",
  },
};

export default FacultyDashboard;
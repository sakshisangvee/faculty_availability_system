import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "../components/common/Toast";
import { io } from "socket.io-client";
import api from "../services/api";
import { API_URL } from "../config";
import {
  formatStatus,
  formatDisplayDate,
  formatDisplayDateTime,
} from "../utils/format";

function Dashboard() {
  const { showToast } = useToast();
  const user = JSON.parse(localStorage.getItem("user") || "null");
  const [faculty, setFaculty] = useState([]);
  const [requests, setRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notes, setNotes] = useState({});
  const [selectedSlots, setSelectedSlots] = useState({}); // facultyId -> slotObject
  const [filters, setFilters] = useState({
    department: "",
    subject: "",
    status: "",
    date: "",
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
      const data = await api.getFacultyDirectory(params);
      setFaculty(data);
    } catch (error) {
      console.error(error);
      showToast("Could not load faculty directory", "error");
    } finally {
      setLoading(false);
    }
  }, [filters, showToast]);

  const fetchRequests = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await api.getStudentAppointments(user.id);
      setRequests(data);
    } catch (error) {
      console.error(error);
    }
  }, [user?.id]);

  const fetchNotifications = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await api.getNotifications(user.id);
      setNotifications(data);
    } catch (error) {
      console.error(error);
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
    socket.emit("joinUser", user.id);

    socket.on("availabilityUpdated", () => {
      api.clearCache();
      fetchFaculty();
    });
    socket.on("appointmentsUpdated", () => {
      api.clearCache();
      fetchRequests();
      fetchNotifications();
    });
    socket.on("myAppointmentUpdated", () => {
      api.clearCache();
      fetchRequests();
      fetchNotifications();
    });
    socket.on("notificationCreated", (payload) => {
      if (Number(payload?.userId) === Number(user.id)) {
        api.clearCache();
        fetchNotifications();
      }
    });

    return () => {
      socket.disconnect();
      api.clearCache();
    };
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

  const normalizeDateKey = (value) => {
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
  };

  const buildDateTime = (slot, timeValue) => {
    const dateKey = normalizeDateKey(slot.date);
    if (!dateKey || !timeValue) return null;
    return new Date(`${dateKey}T${String(timeValue).slice(0, 8)}`);
  };

  const getSlotStatus = (slot) => {
    const now = new Date();
    const slotStart = buildDateTime(slot, slot.start_time);
    const slotEnd = buildDateTime(slot, slot.end_time);

    if (!slotStart || !slotEnd || Number.isNaN(slotStart.getTime()) || Number.isNaN(slotEnd.getTime())) {
      return slot.status || "not_available";
    }

    if (now < slotStart) {
      return slot.status; // Future slot - show stored status
    } else if (now >= slotStart && now <= slotEnd) {
      return "in_class"; // Currently active
    } else {
      return "not_available"; // Past slot
    }
  };

  const bookAppointment = async (facultyId) => {
    try {
      const slot = selectedSlots[facultyId];
      const messageText = notes[facultyId]?.trim();

      if (!messageText) {
        showToast("Please enter a short reason for your request.", "error");
        return;
      }

      await api.createAppointment({
        faculty_id: facultyId,
        message: messageText,
        scheduled_time: slot
          ? `${normalizeDateKey(slot.date)} ${String(slot.start_time).slice(0, 8)}`
          : null,
      });

      showToast("Appointment requested successfully", "success");
      setNotes((prev) => ({ ...prev, [facultyId]: "" }));
      setSelectedSlots((prev) => {
        const next = { ...prev };
        delete next[facultyId];
        return next;
      });
      fetchRequests();
      fetchNotifications();
    } catch (error) {
      showToast(error.response?.data?.message || "Error booking appointment", "error");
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

  const selectSlotToggle = (facultyId, slot) => {
    const currentStatus = getSlotStatus(slot);
    if (currentStatus !== "available") return; // Can only select available slots

    setSelectedSlots((prev) => {
      if (prev[facultyId]?.id === slot.id) {
        const copy = { ...prev };
        delete copy[facultyId];
        return copy;
      }
      return { ...prev, [facultyId]: slot };
    });
  };

  const pendingCount = requests.filter((item) => item.status === "pending").length;

  return (
    <div style={styles.container}>
      <header style={styles.headerRow}>
        <div>
          <h2 style={styles.title}>🎓 Student Dashboard</h2>
          <p style={styles.subtitle}>Welcome back, {user?.name}</p>
          <span style={styles.clock}>🕒 {currentTime.toLocaleTimeString()}</span>
        </div>
        <button className="btn-premium" style={styles.logoutBtn} onClick={logout}>
          Logout
        </button>
      </header>

      {/* Summary Section */}
      <section style={styles.summaryRow}>
        <div className="glass-card-simple" style={styles.summaryCard}>
          <span style={styles.summaryNumber}>{faculty.length}</span>
          <span style={styles.summaryLabel}>Registered Faculty</span>
        </div>
        <div className="glass-card-simple" style={styles.summaryCard}>
          <span style={styles.summaryNumber}>{requests.length}</span>
          <span style={styles.summaryLabel}>Total Requests</span>
        </div>
        <div className="glass-card-simple" style={styles.summaryCard}>
          <span style={styles.summaryNumber}>{pendingCount}</span>
          <span style={styles.summaryLabel}>Pending Replies</span>
        </div>
      </section>

      {/* Search & Filter Panel */}
      <section className="glass-container animate-fade-in" style={styles.filterPanel}>
        <h3 style={styles.panelTitle}>🔍 Search Faculty Directory</h3>
        <div style={styles.filterGrid}>
          <div style={styles.filterGroup}>
            <label style={styles.filterLabel}>Department</label>
            <select
              className="input-premium"
              value={filters.department}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, department: e.target.value }))
              }
            >
              <option value="">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div style={styles.filterGroup}>
            <label style={styles.filterLabel}>Subject</label>
            <select
              className="input-premium"
              value={filters.subject}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, subject: e.target.value }))
              }
            >
              <option value="">All Subjects</option>
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div style={styles.filterGroup}>
            <label style={styles.filterLabel}>Status</label>
            <select
              className="input-premium"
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

          <div style={styles.filterGroup}>
            <label style={styles.filterLabel}>Date</label>
            <input
              type="date"
              className="input-premium"
              value={filters.date}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, date: e.target.value }))
              }
            />
          </div>
        </div>
        {Object.values(filters).some(Boolean) && (
          <button
            className="btn-premium-outline"
            style={{ marginTop: "16px" }}
            onClick={() => setFilters({ department: "", subject: "", status: "", date: "" })}
          >
            Clear Filters
          </button>
        )}
      </section>

      {/* Faculty Directory Section */}
      <section style={{ marginBottom: "35px" }}>
        <h3 style={styles.sectionTitle}>👩‍🏫 Faculty Directory</h3>
        {loading ? (
          <div style={{ textAlign: "center", padding: "40px" }}>
            <span style={{ fontSize: "16px", color: "#6d28d9" }}>Loading faculty schedules...</span>
          </div>
        ) : (
          <div style={styles.cardContainer}>
            {faculty.length === 0 && (
              <p style={{ gridColumn: "1/-1", textAlign: "center", color: "#6b7280", padding: "40px 0" }}>
                No faculty members found matching your search.
              </p>
            )}
            {faculty.map((member) => {
              const selectedSlot = selectedSlots[member.faculty_id];
              const notesText = notes[member.faculty_id] || "";
              const canSend = notesText.trim().length > 0;

              return (
                <div key={member.faculty_id} className="glass-card-simple animate-fade-in" style={styles.facultyCard}>
                  <h4 style={styles.facultyName}>{member.name}</h4>
                  <p style={styles.facultySub}>{member.department || "Department not set"}</p>
                  <p style={styles.facultyText}>
                    <strong>Subjects: </strong>
                    <span style={{ color: "#4c1d95" }}>{member.subjects || "None assigned"}</span>
                  </p>

                  <div style={styles.slotsHeader}>Available Time Slots:</div>
                  <div style={styles.slotsContainer}>
                    {member.availability.length === 0 ? (
                      <span style={{ color: "#6b7280", fontSize: "13px", fontStyle: "italic" }}>
                        No availability slots scheduled.
                      </span>
                    ) : (
                      member.availability.map((slot) => {
                        const status = getSlotStatus(slot);
                        const isSelected = selectedSlot?.id === slot.id;
                        const isSlotAvailable = status === "available";

                        return (
                          <button
                            key={slot.id}
                            onClick={() => selectSlotToggle(member.faculty_id, slot)}
                            disabled={!isSlotAvailable}
                            style={{
                              ...styles.slotPill,
                              backgroundColor: isSelected
                                ? "#6d28d9"
                                : isSlotAvailable
                                ? "rgba(16, 185, 129, 0.1)"
                                : "rgba(239, 68, 68, 0.05)",
                              color: isSelected
                                ? "#fff"
                                : isSlotAvailable
                                ? "#047857"
                                : "#991b1b",
                              border: isSelected
                                ? "1.5px solid #4c1d95"
                                : isSlotAvailable
                                ? "1.5px dashed #10b981"
                                : "1.5px solid #fca5a5",
                              cursor: isSlotAvailable ? "pointer" : "not-allowed",
                              opacity: isSlotAvailable ? 1 : 0.6,
                            }}
                          >
                            <span>📅 {formatDisplayDate(slot.date)}</span>
                            <span style={{ fontWeight: "700" }}>
                              {String(slot.start_time).slice(0, 5)} - {String(slot.end_time).slice(0, 5)}
                            </span>
                            <span style={{ fontSize: "10px", textTransform: "uppercase" }}>
                              ({formatStatus(status)})
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div style={{ marginTop: "18px" }}>
                    <textarea
                      className="input-premium"
                      style={styles.textarea}
                      placeholder="Why do you want to connect? (e.g. Project Query, Thesis Review)"
                      value={notesText}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [member.faculty_id]: e.target.value }))
                      }
                    />

                    <button
                      className="btn-premium"
                      onClick={() => bookAppointment(member.faculty_id)}
                      disabled={!canSend}
                      style={{
                        ...styles.bookBtn,
                        background: canSend ? "linear-gradient(135deg, #6d28d9, #4c1d95)" : "#cbd5e1",
                      }}
                    >
                      {selectedSlot
                        ? `Book Slot: ${String(selectedSlot.start_time).slice(0, 5)}`
                        : "Send General Message"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Requests & Notifications split grid */}
      <section className="dashboard-grid" style={{ marginBottom: "40px" }}>
        {/* Appointment Status */}
        <div className="glass-container animate-fade-in" style={styles.bottomPanel}>
          <h3 style={styles.panelTitle}>📩 My Appointment Requests</h3>
          <div style={styles.panelContent}>
            {requests.length === 0 ? (
              <p style={{ color: "#6b7280", fontStyle: "italic" }}>No requests sent yet.</p>
            ) : (
              requests.map((req) => (
                <div key={req.id} style={styles.itemRow}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: "16px", color: "#1e1b4b" }}>{req.faculty_name}</strong>
                      <span className={`status-pill status-${req.status}`}>
                        {formatStatus(req.status)}
                      </span>
                    </div>
                    <p style={{ margin: "4px 0 6px 0", color: "#6b7280", fontSize: "13px" }}>
                      🏫 {req.department}
                    </p>
                    <p style={{ margin: "0 0 10px 0", color: "#4b5563", fontSize: "14px" }}>
                      "{req.message}"
                    </p>
                    <div style={{ display: "flex", justifyContent: "space-between", alignData: "center" }}>
                      <span style={{ fontSize: "12px", color: "#9ca3af" }}>
                        Requested: {formatDisplayDateTime(req.created_at)}
                      </span>
                      {req.scheduled_time && (
                        <span style={{ fontSize: "12px", color: "#6d28d9", fontWeight: "600" }}>
                          📅 Slot: {formatDisplayDateTime(req.scheduled_time)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "10px" }}>
                    <button style={styles.deleteBtn} onClick={() => deleteRequest(req.id)}>
                      Cancel Request
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Notifications */}
        <div className="glass-container animate-fade-in" style={styles.bottomPanel}>
          <h3 style={styles.panelTitle}>🔔 Inbox & Notifications</h3>
          <div style={styles.panelContent}>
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
                    <p style={{ margin: 0, fontSize: "14px", color: "#1e1b4b" }}>{note.message}</p>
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
        </div>
      </section>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    padding: "40px 24px",
    background: "linear-gradient(135deg, #f5f3ff, #ede9fe, #e0e7ff)",
    boxSizing: "border-box",
  },
  headerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "35px",
    flexWrap: "wrap",
    gap: "20px",
  },
  title: {
    margin: 0,
    color: "#1e1b4b",
    fontSize: "30px",
    fontWeight: "700",
  },
  subtitle: {
    margin: "4px 0 8px 0",
    color: "#6d28d9",
    fontWeight: "500",
  },
  clock: {
    fontSize: "14px",
    color: "#4b5563",
    backgroundColor: "#fff",
    padding: "6px 12px",
    borderRadius: "20px",
    boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
  },
  logoutBtn: {
    background: "linear-gradient(135deg, #ef4444, #dc2626)",
    boxShadow: "0 4px 12px rgba(239, 68, 68, 0.15)",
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
  filterPanel: {
    marginBottom: "35px",
    padding: "24px",
  },
  panelTitle: {
    margin: "0 0 20px 0",
    color: "#1e1b4b",
    fontSize: "18px",
    fontWeight: "600",
  },
  filterGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "20px",
  },
  filterGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  filterLabel: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#4c1d95",
  },
  sectionTitle: {
    color: "#1e1b4b",
    fontSize: "22px",
    fontWeight: "700",
    marginBottom: "20px",
  },
  cardContainer: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "24px",
  },
  facultyCard: {
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
  },
  facultyName: {
    margin: "0 0 4px 0",
    fontSize: "20px",
    color: "#1e1b4b",
    fontWeight: "700",
  },
  facultySub: {
    margin: "0 0 12px 0",
    fontSize: "14px",
    color: "#6b7280",
  },
  facultyText: {
    margin: "0 0 16px 0",
    fontSize: "14px",
    color: "#4b5563",
  },
  slotsHeader: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#4c1d95",
    marginBottom: "8px",
  },
  slotsContainer: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    maxHeight: "150px",
    overflowY: "auto",
    paddingRight: "4px",
    marginBottom: "16px",
  },
  slotPill: {
    width: "100%",
    padding: "8px 12px",
    borderRadius: "10px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: "13px",
    transition: "all 0.2s ease",
  },
  textarea: {
    minHeight: "70px",
    resize: "none",
    fontSize: "13px",
    marginBottom: "12px",
  },
  bookBtn: {
    width: "100%",
    padding: "12px",
    fontSize: "14px",
    boxShadow: "none",
  },
  bottomPanel: {
    padding: "24px",
    minHeight: "350px",
    display: "flex",
    flexDirection: "column",
  },
  panelContent: {
    flex: 1,
    overflowY: "auto",
    maxHeight: "450px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    marginTop: "10px",
  },
  itemRow: {
    padding: "16px",
    backgroundColor: "rgba(255, 255, 255, 0.4)",
    border: "1px solid rgba(255, 255, 255, 0.2)",
    borderRadius: "16px",
    display: "flex",
    flexDirection: "column",
  },
  notificationRow: {
    padding: "14px",
    borderRadius: "12px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    transition: "background-color 0.2s ease",
  },
  deleteBtn: {
    padding: "6px 12px",
    border: "none",
    borderRadius: "8px",
    background: "rgba(239, 68, 68, 0.08)",
    color: "#dc2626",
    fontWeight: "600",
    fontSize: "12px",
    cursor: "pointer",
    transition: "all 0.2s ease",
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

export default Dashboard;
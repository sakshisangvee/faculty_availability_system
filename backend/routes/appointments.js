const express = require("express");
const router = express.Router();
const db = require("../db");
const { authenticateToken } = require("../middleware/auth");

const createNotification = async (userId, message) => {
  if (!userId || !message) {
    return;
  }

  await db.query("INSERT INTO notifications (user_id, message) VALUES (?, ?)", [
    userId,
    message,
  ]);
};

router.post("/create", authenticateToken, async (req, res) => {
  const { faculty_id, message, scheduled_time } = req.body;

  if (req.user.role !== "student") {
    return res.status(403).json({ message: "Only students can send requests" });
  }

  if (!faculty_id) {
    return res.status(400).json({ message: "Faculty is required" });
  }

  if (!message || !String(message).trim()) {
    return res.status(400).json({ message: "Message is required" });
  }

  try {
    const [facultyRows] = await db.query(
      "SELECT id, name FROM users WHERE id = ? AND role = 'faculty' LIMIT 1",
      [faculty_id]
    );

    if (!facultyRows.length) {
      return res.status(404).json({ message: "Faculty member not found" });
    }

    await db.query(
      `INSERT INTO appointments (student_id, faculty_id, message, scheduled_time, status)
       VALUES (?, ?, ?, ?, 'pending')`,
      [
        req.user.id,
        faculty_id,
        message.trim(),
        scheduled_time ? scheduled_time : null,
      ]
    );

    const notificationMessage = scheduled_time
      ? `New appointment request received for ${scheduled_time}.`
      : `A student sent you a message while you're currently unavailable.`;

    await createNotification(faculty_id, notificationMessage);

    req.io?.emit("appointmentsUpdated", {
      facultyId: Number(faculty_id),
      studentId: Number(req.user.id),
    });
    req.io?.to(`user:${faculty_id}`).emit("myAppointmentUpdated", {
      facultyId: Number(faculty_id),
      studentId: Number(req.user.id),
    });
    req.io?.emit("notificationCreated", { userId: Number(faculty_id) });

    res.json({ message: "Appointment requested successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error creating appointment" });
  }
});

router.get("/", authenticateToken, async (req, res) => {
  try {
    let query = "SELECT * FROM appointments WHERE ";
    let params = [];

    if (req.user.role === "faculty") {
      query += "faculty_id = ?";
      params.push(req.user.id);
    } else if (req.user.role === "student") {
      query += "student_id = ?";
      params.push(req.user.id);
    } else {
      return res.status(403).json({ message: "Unauthorized" });
    }

    query += " ORDER BY created_at DESC";

    const [rows] = await db.query(query, params);
    res.json(rows);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error fetching appointments" });
  }
});

router.get("/faculty/:faculty_id", authenticateToken, async (req, res) => {
  const { faculty_id } = req.params;

  try {
    const [rows] = await db.query(
      `SELECT
        a.*,
        u.name AS student_name,
        u.department AS student_department
       FROM appointments a
       JOIN users u ON a.student_id = u.id
       WHERE a.faculty_id = ?
       ORDER BY (a.status = 'pending') DESC, a.scheduled_time ASC`,
      [faculty_id]
    );

    res.json(rows);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error fetching faculty requests" });
  }
});

router.get("/student/:student_id", authenticateToken, async (req, res) => {
  const { student_id } = req.params;

  try {
    const [rows] = await db.query(
      `SELECT
        a.*,
        u.name AS faculty_name,
        u.department,
        COALESCE(GROUP_CONCAT(DISTINCT s.name ORDER BY s.name SEPARATOR ', '), '') AS subjects
       FROM appointments a
       JOIN users u ON a.faculty_id = u.id
       LEFT JOIN faculty_subjects fs ON fs.faculty_id = u.id
       LEFT JOIN subjects s ON s.id = fs.subject_id
       WHERE a.student_id = ?
       GROUP BY a.id, u.name, u.department
       ORDER BY a.created_at DESC`,
      [student_id]
    );

    res.json(rows);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error fetching student requests" });
  }
});

router.put("/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!["accepted", "rejected"].includes(status)) {
    return res.status(400).json({ message: "Invalid appointment status" });
  }

  if (req.user.role !== "faculty") {
    return res.status(403).json({ message: "Only faculty can review requests" });
  }

  try {
    const [rows] = await db.query(
      "SELECT * FROM appointments WHERE id = ? AND faculty_id = ? LIMIT 1",
      [id, req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    const appointment = rows[0];

    await db.query("UPDATE appointments SET status = ? WHERE id = ?", [status, id]);

    await createNotification(
      appointment.student_id,
      `Your appointment request has been ${status}.`
    );

    req.io?.emit("appointmentsUpdated", {
      facultyId: Number(req.user.id),
      studentId: Number(appointment.student_id),
    });
    req.io?.to(`user:${appointment.student_id}`).emit("myAppointmentUpdated", {
      facultyId: Number(req.user.id),
      studentId: Number(appointment.student_id),
    });
    req.io?.emit("notificationCreated", {
      userId: Number(appointment.student_id),
    });

    res.json({ message: `Request ${status} successfully` });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error updating appointment" });
  }
});

router.delete("/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;

  if (!["student", "faculty"].includes(req.user.role)) {
    return res.status(403).json({ message: "You are not allowed to delete requests" });
  }

  try {
    const [rows] = await db.query("SELECT * FROM appointments WHERE id = ? LIMIT 1", [id]);

    if (!rows.length) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    const appointment = rows[0];
    const isStudentOwner =
      req.user.role === "student" && Number(appointment.student_id) === Number(req.user.id);
    const isFacultyOwner =
      req.user.role === "faculty" && Number(appointment.faculty_id) === Number(req.user.id);

    if (!isStudentOwner && !isFacultyOwner) {
      return res.status(403).json({ message: "You can only delete your own requests" });
    }

    await db.query("DELETE FROM appointments WHERE id = ?", [id]);

    const notificationUserId = isStudentOwner
      ? Number(appointment.faculty_id)
      : Number(appointment.student_id);
    const notificationMessage = isStudentOwner
      ? `A student cancelled the appointment request for ${appointment.scheduled_time}.`
      : `A faculty member deleted your appointment request for ${appointment.scheduled_time}.`;

    await createNotification(notificationUserId, notificationMessage);

    req.io?.emit("appointmentsUpdated", {
      facultyId: Number(appointment.faculty_id),
      studentId: Number(appointment.student_id),
    });
    req.io?.to(`user:${appointment.student_id}`).emit("myAppointmentUpdated", {
      facultyId: Number(appointment.faculty_id),
      studentId: Number(appointment.student_id),
    });
    req.io?.to(`user:${appointment.faculty_id}`).emit("myAppointmentUpdated", {
      facultyId: Number(appointment.faculty_id),
      studentId: Number(appointment.student_id),
    });
    req.io?.emit("notificationCreated", {
      userId: notificationUserId,
    });

    res.json({ message: "Request deleted successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error deleting appointment" });
  }
});

module.exports = router;
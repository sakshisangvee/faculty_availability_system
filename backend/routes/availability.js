const express = require("express");
const router = express.Router();
const db = require("../db");
const { authenticateToken } = require("../middleware/auth");

const VALID_STATUSES = ["available", "busy", "in_class", "not_available"];

router.post("/add", authenticateToken, async (req, res) => {
  const { faculty_id, status, start_time, end_time, date } = req.body;
  const facultyId = req.user.role === "faculty" ? req.user.id : faculty_id;

  if (req.user.role !== "faculty") {
    return res.status(403).json({ message: "Only faculty can manage slots" });
  }

  if (!date || !start_time || !end_time || !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ message: "Please provide a valid time slot" });
  }

  try {
    await db.query(
      `INSERT INTO availability (faculty_id, status, start_time, end_time, date)
       VALUES (?, ?, ?, ?, ?)`,
      [facultyId, status, start_time, end_time, date]
    );

    req.io?.emit("availabilityUpdated", { facultyId });
    req.io?.to(`user:${facultyId}`).emit("myAvailabilityUpdated", { facultyId });
    res.json({ message: "Availability slot saved successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error adding availability" });
  }
});

router.get("/", async (req, res) => {
  const { department, subject, status, date } = req.query;
  const conditions = ["users.role = 'faculty'"];
  const params = [];

  if (department) {
    conditions.push("users.department = ?");
    params.push(department);
  }

  if (status) {
    conditions.push("availability.status = ?");
    params.push(status);
  }

  if (date) {
    conditions.push("availability.date = ?");
    params.push(date);
  }

  if (subject) {
    conditions.push(`EXISTS (
      SELECT 1
      FROM faculty_subjects fs2
      JOIN subjects s2 ON s2.id = fs2.subject_id
      WHERE fs2.faculty_id = users.id AND s2.name LIKE ?
    )`);
    params.push(`%${subject}%`);
  }

  try {
    const [rows] = await db.query(
      `SELECT
        availability.id,
        availability.faculty_id,
        users.name,
        users.department,
        COALESCE(GROUP_CONCAT(DISTINCT subjects.name ORDER BY subjects.name SEPARATOR ', '), '') AS subjects,
        availability.status,
        availability.start_time,
        availability.end_time,
        availability.date
       FROM availability
       JOIN users ON availability.faculty_id = users.id
       LEFT JOIN faculty_subjects fs ON fs.faculty_id = users.id
       LEFT JOIN subjects ON subjects.id = fs.subject_id
       WHERE ${conditions.join(" AND ")}
       GROUP BY
        availability.id,
        availability.faculty_id,
        users.name,
        users.department,
        availability.status,
        availability.start_time,
        availability.end_time,
        availability.date
       ORDER BY availability.date ASC, availability.start_time ASC`,
      params
    );

    res.json(rows);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error fetching availability" });
  }
});

router.get("/faculty/:facultyId", authenticateToken, async (req, res) => {
  const { facultyId } = req.params;

  try {
    const [rows] = await db.query(
      `SELECT
        availability.id,
        availability.faculty_id,
        users.name,
        users.department,
        COALESCE(GROUP_CONCAT(DISTINCT subjects.name ORDER BY subjects.name SEPARATOR ', '), '') AS subjects,
        availability.status,
        availability.start_time,
        availability.end_time,
        availability.date
       FROM availability
       JOIN users ON availability.faculty_id = users.id
       LEFT JOIN faculty_subjects fs ON fs.faculty_id = users.id
       LEFT JOIN subjects ON subjects.id = fs.subject_id
       WHERE availability.faculty_id = ?
       GROUP BY
        availability.id,
        availability.faculty_id,
        users.name,
        users.department,
        availability.status,
        availability.start_time,
        availability.end_time,
        availability.date
       ORDER BY availability.date ASC, availability.start_time ASC`,
      [facultyId]
    );

    res.json(rows);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error fetching faculty schedule" });
  }
});

router.put("/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { status, date, start_time, end_time } = req.body;

  if (req.user.role !== "faculty") {
    return res.status(403).json({ message: "Only faculty can update slots" });
  }

  if (status && !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ message: "Invalid availability status" });
  }

  try {
    const [slots] = await db.query(
      "SELECT id FROM availability WHERE id = ? AND faculty_id = ? LIMIT 1",
      [id, req.user.id]
    );

    if (!slots.length) {
      return res.status(404).json({ message: "Availability slot not found" });
    }

    await db.query(
      `UPDATE availability
       SET status = COALESCE(?, status),
           date = COALESCE(?, date),
           start_time = COALESCE(?, start_time),
           end_time = COALESCE(?, end_time)
       WHERE id = ?`,
      [status || null, date || null, start_time || null, end_time || null, id]
    );

    req.io?.emit("availabilityUpdated", { facultyId: req.user.id });
    req.io?.to(`user:${req.user.id}`).emit("myAvailabilityUpdated", { facultyId: req.user.id });
    res.json({ message: "Availability updated successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error updating availability" });
  }
});

router.delete("/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;

  if (req.user.role !== "faculty") {
    return res.status(403).json({ message: "Only faculty can delete availability slots" });
  }

  try {
    const [slots] = await db.query(
      "SELECT id FROM availability WHERE id = ? AND faculty_id = ? LIMIT 1",
      [id, req.user.id]
    );

    if (!slots.length) {
      return res.status(404).json({ message: "Availability slot not found" });
    }

    await db.query("DELETE FROM availability WHERE id = ?", [id]);
    req.io?.emit("availabilityUpdated", { facultyId: req.user.id });
    req.io?.to(`user:${req.user.id}`).emit("myAvailabilityUpdated", { facultyId: req.user.id });
    res.json({ message: "Availability slot deleted successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error deleting availability slot" });
  }
});

module.exports = router;
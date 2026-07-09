const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const router = express.Router();
const db = require("../db");
const { authenticateToken, JWT_SECRET } = require("../middleware/auth");

const parseSubjects = (subjects) => {
  if (Array.isArray(subjects)) {
    return subjects.map((item) => String(item).trim()).filter(Boolean);
  }

  return String(subjects || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

const formatUserResponse = (user) => ({
  ...user,
  subjects: user?.subjects ? user.subjects.split(", ").filter(Boolean) : [],
});

const getUserWithSubjects = async (userId) => {
  const [rows] = await db.query(
    `SELECT
      u.id,
      u.name,
      u.email,
      u.role,
      u.department,
      COALESCE(GROUP_CONCAT(DISTINCT s.name ORDER BY s.name SEPARATOR ', '), '') AS subjects
     FROM users u
     LEFT JOIN faculty_subjects fs ON fs.faculty_id = u.id
     LEFT JOIN subjects s ON s.id = fs.subject_id
     WHERE u.id = ?
     GROUP BY u.id, u.name, u.email, u.role, u.department`,
    [userId]
  );

  return rows[0];
};

const syncFacultySubjects = async (facultyId, subjects) => {
  await db.query("DELETE FROM faculty_subjects WHERE faculty_id = ?", [facultyId]);

  if (subjects.length === 0) return;

  // Get or create subject IDs in batch
  const subjectIds = [];
  for (const subjectName of subjects) {
    const [existing] = await db.query(
      "SELECT id FROM subjects WHERE LOWER(name) = LOWER(?) LIMIT 1",
      [subjectName]
    );

    if (existing[0]) {
      subjectIds.push(existing[0].id);
    } else {
      const [result] = await db.query("INSERT INTO subjects (name) VALUES (?)", [
        subjectName,
      ]);
      subjectIds.push(result.insertId);
    }
  }

  // Batch insert faculty_subjects
  const values = subjectIds.map(id => `(${facultyId}, ${id})`).join(', ');
  await db.query(
    `INSERT IGNORE INTO faculty_subjects (faculty_id, subject_id) VALUES ${values}`
  );
};

router.post("/register", async (req, res) => {
  const { name, email, password, role, department, subjects } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ message: "Please fill all required fields" });
  }

  try {
    const [existingUsers] = await db.query(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email]
    );

    if (existingUsers.length) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      `INSERT INTO users (name, email, password, role, department)
       VALUES (?, ?, ?, ?, ?)`,
      [name, email, hashedPassword, role, department || null]
    );

    if (role === "faculty") {
      await syncFacultySubjects(result.insertId, parseSubjects(subjects));
    }

    const user = await getUserWithSubjects(result.insertId);

    res.status(201).json({
      message: "User registered successfully",
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Registration failed" });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    const [rows] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [
      email,
    ]);

    if (!rows.length) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password || "");

    if (!isMatch) {
      return res.status(400).json({ message: "Invalid password" });
    }

    const profile = await getUserWithSubjects(user.id);
    const token = jwt.sign(
      {
        id: profile.id,
        email: profile.email,
        role: profile.role,
      },
      JWT_SECRET,
      { expiresIn: "8h" }
    );

    res.json({
      message: "Login successful",
      token,
      user: formatUserResponse(profile),
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Login failed" });
  }
});

router.get("/me", authenticateToken, async (req, res) => {
  try {
    const user = await getUserWithSubjects(req.user.id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ user: formatUserResponse(user) });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Could not fetch profile" });
  }
});

router.get("/faculty-directory", authenticateToken, async (req, res) => {
  const { department, subject, status, date } = req.query;
  const conditions = ["u.role = 'faculty'"];
  const params = [];

  if (department) {
    conditions.push("u.department = ?");
    params.push(department);
  }

  if (subject) {
    conditions.push(`EXISTS (
      SELECT 1
      FROM faculty_subjects fs2
      JOIN subjects s2 ON s2.id = fs2.subject_id
      WHERE fs2.faculty_id = u.id AND s2.name LIKE ?
    )`);
    params.push(`%${subject}%`);
  }

  try {
    // 1. Fetch faculty list matching filters
    const [facultyRows] = await db.query(
      `SELECT
        u.id AS faculty_id,
        u.name,
        u.email,
        u.department,
        COALESCE(GROUP_CONCAT(DISTINCT s.name ORDER BY s.name SEPARATOR ', '), '') AS subjects
       FROM users u
       LEFT JOIN faculty_subjects fs ON fs.faculty_id = u.id
       LEFT JOIN subjects s ON s.id = fs.subject_id
       WHERE ${conditions.join(" AND ")}
       GROUP BY u.id, u.name, u.email, u.department
       ORDER BY u.name ASC`,
      params
    );

    if (facultyRows.length === 0) {
      return res.json([]);
    }

    const facultyIds = facultyRows.map(f => f.faculty_id);

    // 2. Fetch availability slots for these faculty
    const slotConditions = [`faculty_id IN (${facultyIds.map(() => '?').join(', ')})`];
    const slotParams = [...facultyIds];

    if (status) {
      slotConditions.push("status = ?");
      slotParams.push(status);
    }
    if (date) {
      slotConditions.push("date = ?");
      slotParams.push(date);
    }

    const [slotRows] = await db.query(
      `SELECT id, faculty_id, status, start_time, end_time, date
       FROM availability
       WHERE ${slotConditions.join(" AND ")}
       ORDER BY date ASC, start_time ASC`,
      slotParams
    );

    // 3. Map slots to faculty
    const facultyMap = new Map();
    facultyRows.forEach(row => {
      facultyMap.set(row.faculty_id, {
        ...row,
        availability: []
      });
    });

    slotRows.forEach(slot => {
      const fac = facultyMap.get(slot.faculty_id);
      if (fac) {
        fac.availability.push(slot);
      }
    });

    let result = Array.from(facultyMap.values());

    // 4. Post-filter based on status and date:
    if (status === "not_available") {
      result = result.filter(
        fac => fac.availability.length === 0 || fac.availability.some(s => s.status === "not_available")
      );
    } else if (status || date) {
      result = result.filter(fac => fac.availability.length > 0);
    }

    res.json(result);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Could not fetch faculty directory" });
  }
});

module.exports = router;
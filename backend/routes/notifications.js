const express = require("express");
const router = express.Router();
const db = require("../db");
const { authenticateToken } = require("../middleware/auth");

router.get("/:userId", authenticateToken, async (req, res) => {
  const { userId } = req.params;

  if (Number(req.user.id) !== Number(userId)) {
    return res.status(403).json({ message: "Unauthorized access" });
  }

  try {
    const [rows] = await db.query(
      `SELECT id, user_id, message, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 20`,
      [userId]
    );

    res.json(rows);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error fetching notifications" });
  }
});

router.put("/:id/read", authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const [rows] = await db.query(
      "SELECT user_id FROM notifications WHERE id = ? LIMIT 1",
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "Notification not found" });
    }

    if (Number(rows[0].user_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: "Unauthorized access" });
    }

    await db.query("UPDATE notifications SET is_read = 1 WHERE id = ?", [id]);
    res.json({ message: "Notification marked as read" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error updating notification" });
  }
});

module.exports = router;

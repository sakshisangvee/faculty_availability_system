const mysql = require("mysql2/promise");
require("dotenv").config();

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

let isInitialized = false;

const initDatabase = async () => {
  if (isInitialized) {
    return;
  }

  const connection = await db.getConnection();

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100),
        email VARCHAR(100) NOT NULL UNIQUE,
        password VARCHAR(255),
        role ENUM('student', 'faculty'),
        department VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS subjects (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) UNIQUE
      ) ENGINE=InnoDB
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS faculty_subjects (
        id INT AUTO_INCREMENT PRIMARY KEY,
        faculty_id INT,
        subject_id INT,
        UNIQUE KEY unique_faculty_subject (faculty_id, subject_id),
        FOREIGN KEY (faculty_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS availability (
        id INT AUTO_INCREMENT PRIMARY KEY,
        faculty_id INT,
        status ENUM('available', 'busy', 'in_class', 'not_available') DEFAULT 'available',
        start_time TIME,
        end_time TIME,
        date DATE,
        FOREIGN KEY (faculty_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS appointments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT,
        faculty_id INT,
        status ENUM('pending', 'accepted', 'rejected') DEFAULT 'pending',
        message TEXT,
        scheduled_time DATETIME,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (faculty_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        message TEXT NOT NULL,
        is_read TINYINT(1) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    // Add indexes for performance (ignore if already exists)
    try {
      await connection.query(`CREATE INDEX idx_users_email ON users(email)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_users_role ON users(role)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_appointments_student_id ON appointments(student_id)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_appointments_faculty_id ON appointments(faculty_id)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_appointments_status ON appointments(status)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_availability_faculty_id ON availability(faculty_id)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_availability_date ON availability(date)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_notifications_user_id ON notifications(user_id)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_faculty_subjects_faculty_id ON faculty_subjects(faculty_id)`);
    } catch (e) {}
    try {
      await connection.query(`CREATE INDEX idx_faculty_subjects_subject_id ON faculty_subjects(subject_id)`);
    } catch (e) {}

    console.log("MySQL Connected ✅");
    isInitialized = true;
  } catch (error) {
    console.log("DB Error:", error);
    throw error;
  } finally {
    connection.release();
  }
};

module.exports = db;
module.exports.initDatabase = initDatabase;

// Automatic slot status updater
const startSlotStatusUpdater = (io) => {
  console.log("Starting automatic slot status updater...");

  // Update every minute
  const interval = setInterval(async () => {
    try {
      const now = new Date();
      const currentDate = now.toISOString().slice(0, 10);
      const currentTime = now.toISOString().slice(11, 19);

      // Find slots that have ended and are still marked as available
      const [expiredSlots] = await db.query(`
        SELECT id, faculty_id, date, start_time, end_time, status
        FROM availability
        WHERE status = 'available'
        AND (
          (date < ?)
          OR (date = ? AND end_time <= ?)
        )
      `, [currentDate, currentDate, currentTime]);

      if (expiredSlots.length > 0) {
        console.log(`Updating ${expiredSlots.length} expired slots...`);

        // Update expired slots to not_available
        const slotIds = expiredSlots.map(slot => slot.id);
        await db.query(
          `UPDATE availability SET status = 'not_available' WHERE id IN (${slotIds.map(() => '?').join(',')})`,
          slotIds
        );

        // Notify affected faculty via socket
        const facultyIds = [...new Set(expiredSlots.map(slot => slot.faculty_id))];
        facultyIds.forEach(facultyId => {
          io?.emit("availabilityUpdated", { facultyId });
          console.log(`Notified faculty ${facultyId} about slot updates`);
        });
      }
    } catch (error) {
      console.error("Error in slot status updater:", error);
    }
  }, 60000); // Check every minute

  return interval;
};

module.exports.startSlotStatusUpdater = startSlotStatusUpdater;
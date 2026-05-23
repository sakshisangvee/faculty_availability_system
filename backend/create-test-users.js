require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');

async function createTestUsers() {
  try {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME
    });

    // Create test users
    const users = [
      {
        name: 'John Student',
        email: 'student@test.com',
        password: 'password123',
        role: 'student',
        department: 'Computer Science'
      },
      {
        name: 'Dr. Smith',
        email: 'faculty@test.com',
        password: 'password123',
        role: 'faculty',
        department: 'Computer Science'
      }
    ];

    for (const user of users) {
      const hashedPassword = await bcrypt.hash(user.password, 10);

      const [result] = await conn.query(
        'INSERT INTO users (name, email, password, role, department) VALUES (?, ?, ?, ?, ?)',
        [user.name, user.email, hashedPassword, user.role, user.department]
      );

      console.log(`Created user: ${user.name} (${user.email}) - ${user.role}`);

      // If faculty, add some subjects
      if (user.role === 'faculty') {
        // Insert subjects
        const subjects = ['Mathematics', 'Computer Science', 'Physics'];
        for (const subject of subjects) {
          await conn.query('INSERT IGNORE INTO subjects (name) VALUES (?)', [subject]);
          const [subjectResult] = await conn.query('SELECT id FROM subjects WHERE name = ?', [subject]);
          await conn.query('INSERT INTO faculty_subjects (faculty_id, subject_id) VALUES (?, ?)', [result.insertId, subjectResult[0].id]);
        }
        console.log(`Added subjects for ${user.name}`);
      }
    }

    console.log('\n✅ Test users created successfully!');
    console.log('\nLogin credentials:');
    console.log('Student: student@test.com / password123');
    console.log('Faculty: faculty@test.com / password123');

    conn.end();
  } catch (err) {
    console.error('Error:', err.message);
  }
}

createTestUsers();
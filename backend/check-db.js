require('dotenv').config();
const mysql = require('mysql2/promise');

async function checkDB() {
  try {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD
    });

    await conn.query('CREATE DATABASE IF NOT EXISTS availability');
    console.log('Database created/verified');

    await conn.query('USE availability');

    const [tables] = await conn.query('SHOW TABLES LIKE "users"');
    if (tables.length === 0) {
      console.log('Users table does not exist - will be created when server starts');
    } else {
      const [users] = await conn.query('SELECT COUNT(*) as count FROM users');
      console.log('Users in database:', users[0].count);
      if (users[0].count > 0) {
        const [userList] = await conn.query('SELECT id, name, email, role FROM users LIMIT 5');
        console.log('Sample users:');
        userList.forEach(user => {
          console.log(`- ${user.name} (${user.email}) - ${user.role}`);
        });
      }
    }

    conn.end();
  } catch (err) {
    console.error('Error:', err.message);
  }
}

checkDB();
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DB_DIR = path.join(__dirname, '..', 'database');
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const DB_PATH = path.join(DB_DIR, 'vault.db');

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Failed to connect to SQLite database:', err.message);
  } else {
    console.log('Connected to SQLite database at', DB_PATH);
  }
});

db.serialize(() => {
  db.run('PRAGMA foreign_keys = ON');

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      theme TEXT DEFAULT 'light',
      avatar TEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Other',
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      is_favourite INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_viewed_at DATETIME DEFAULT NULL,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed default admin (username: admin / password: Admin@123)
  db.get('SELECT COUNT(*) AS count FROM admins', (err, row) => {
    if (!err && row && row.count === 0) {
      const hash = bcrypt.hashSync('Admin@123', 10);
      db.run('INSERT INTO admins (username, password) VALUES (?, ?)', ['admin', hash], (e) => {
        if (!e) console.log('Seeded default admin -> username: admin | password: Admin@123');
      });
    }
  });

  // Seed a demo user (username: demo / password: Demo@123) so the app has sample data
  db.get('SELECT COUNT(*) AS count FROM users', (err, row) => {
    if (!err && row && row.count === 0) {
      const hash = bcrypt.hashSync('Demo@123', 10);
      db.run(
        'INSERT INTO users (name, username, email, password, theme) VALUES (?, ?, ?, ?, ?)',
        ['Demo User', 'demo', 'demo@example.com', hash, 'light'],
        function (e) {
          if (!e) {
            console.log('Seeded demo user -> username: demo | password: Demo@123');
          }
        }
      );
    }
  });
});

module.exports = db;

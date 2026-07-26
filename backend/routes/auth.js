const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/auth/register
router.post('/register', (req, res) => {
  const { name, username, email, password } = req.body;

  if (!name || !username || !email || !password) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }
  if (!EMAIL_REGEX.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  }
  if (username.trim().length < 3) {
    return res.status(400).json({ success: false, message: 'Username must be at least 3 characters.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
  }

  const cleanUsername = username.trim().toLowerCase();
  const cleanEmail = email.trim().toLowerCase();

  db.get(
    'SELECT id FROM users WHERE username = ? OR email = ?',
    [cleanUsername, cleanEmail],
    (err, row) => {
      if (err) return res.status(500).json({ success: false, message: 'Database error.' });
      if (row) return res.status(409).json({ success: false, message: 'Username or email already registered.' });

      const hash = bcrypt.hashSync(password, 10);
      db.run(
        'INSERT INTO users (name, username, email, password) VALUES (?, ?, ?, ?)',
        [name.trim(), cleanUsername, cleanEmail, hash],
        function (insertErr) {
          if (insertErr) return res.status(500).json({ success: false, message: 'Could not create account.' });
          return res.json({ success: true, message: 'Account created successfully. Please log in.' });
        }
      );
    }
  );
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return res.status(400).json({ success: false, message: 'Username/email and password are required.' });
  }

  const clean = identifier.trim().toLowerCase();

  db.get('SELECT * FROM users WHERE username = ? OR email = ?', [clean, clean], (err, user) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    if (!user) return res.status(401).json({ success: false, message: 'Invalid credentials.' });

    const match = bcrypt.compareSync(password, user.password);
    if (!match) return res.status(401).json({ success: false, message: 'Invalid credentials.' });

    req.session.userId = user.id;
    req.session.username = user.username;

    return res.json({
      success: true,
      message: 'Login successful.',
      user: { id: user.id, name: user.name, username: user.username, email: user.email, theme: user.theme }
    });
  });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('vault.sid');
    return res.json({ success: true, message: 'Logged out.' });
  });
});

// GET /api/auth/me
router.get('/me', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ success: false, message: 'Not logged in.' });
  }
  db.get(
    'SELECT id, name, username, email, theme, avatar, created_at FROM users WHERE id = ?',
    [req.session.userId],
    (err, user) => {
      if (err || !user) return res.status(401).json({ success: false, message: 'Session invalid.' });
      return res.json({ success: true, user });
    }
  );
});

// POST /api/auth/forgot-password  (step 1: verify username + email exist together)
router.post('/forgot-password', (req, res) => {
  const { username, email } = req.body;
  if (!username || !email) {
    return res.status(400).json({ success: false, message: 'Username and email are required.' });
  }
  const cleanUsername = username.trim().toLowerCase();
  const cleanEmail = email.trim().toLowerCase();

  db.get(
    'SELECT id FROM users WHERE username = ? AND email = ?',
    [cleanUsername, cleanEmail],
    (err, row) => {
      if (err) return res.status(500).json({ success: false, message: 'Database error.' });
      if (!row) return res.status(404).json({ success: false, message: 'No account matches that username and email.' });
      return res.json({ success: true, message: 'Identity verified. You can now reset your password.' });
    }
  );
});

// POST /api/auth/reset-password (step 2: set new password)
router.post('/reset-password', (req, res) => {
  const { username, email, newPassword } = req.body;
  if (!username || !email || !newPassword) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
  }
  const cleanUsername = username.trim().toLowerCase();
  const cleanEmail = email.trim().toLowerCase();

  db.get(
    'SELECT id FROM users WHERE username = ? AND email = ?',
    [cleanUsername, cleanEmail],
    (err, row) => {
      if (err) return res.status(500).json({ success: false, message: 'Database error.' });
      if (!row) return res.status(404).json({ success: false, message: 'No account matches that username and email.' });

      const hash = bcrypt.hashSync(newPassword, 10);
      db.run('UPDATE users SET password = ? WHERE id = ?', [hash, row.id], (updateErr) => {
        if (updateErr) return res.status(500).json({ success: false, message: 'Could not reset password.' });
        return res.json({ success: true, message: 'Password reset successful. Please log in.' });
      });
    }
  );
});

module.exports = router;

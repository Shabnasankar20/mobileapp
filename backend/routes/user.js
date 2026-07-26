const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.use(requireAuth);

// GET /api/user/profile
router.get('/profile', (req, res) => {
  db.get(
    'SELECT id, name, username, email, theme, avatar, created_at FROM users WHERE id = ?',
    [req.session.userId],
    (err, user) => {
      if (err || !user) return res.status(404).json({ success: false, message: 'User not found.' });
      return res.json({ success: true, user });
    }
  );
});

// PUT /api/user/profile
router.put('/profile', (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) {
    return res.status(400).json({ success: false, message: 'Name and email are required.' });
  }
  if (!EMAIL_REGEX.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  }

  db.run(
    'UPDATE users SET name = ?, email = ? WHERE id = ?',
    [name.trim(), email.trim().toLowerCase(), req.session.userId],
    function (err) {
      if (err) return res.status(500).json({ success: false, message: 'Email may already be in use.' });
      return res.json({ success: true, message: 'Profile updated.' });
    }
  );
});

// PUT /api/user/password
router.put('/password', (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: 'Both current and new password are required.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
  }

  db.get('SELECT * FROM users WHERE id = ?', [req.session.userId], (err, user) => {
    if (err || !user) return res.status(404).json({ success: false, message: 'User not found.' });

    const match = bcrypt.compareSync(currentPassword, user.password);
    if (!match) return res.status(401).json({ success: false, message: 'Current password is incorrect.' });

    const hash = bcrypt.hashSync(newPassword, 10);
    db.run('UPDATE users SET password = ? WHERE id = ?', [hash, user.id], (updateErr) => {
      if (updateErr) return res.status(500).json({ success: false, message: 'Could not update password.' });
      return res.json({ success: true, message: 'Password updated successfully.' });
    });
  });
});

// PUT /api/user/theme
router.put('/theme', (req, res) => {
  const { theme } = req.body;
  if (!['light', 'dark'].includes(theme)) {
    return res.status(400).json({ success: false, message: 'Invalid theme.' });
  }
  db.run('UPDATE users SET theme = ? WHERE id = ?', [theme, req.session.userId], (err) => {
    if (err) return res.status(500).json({ success: false, message: 'Could not update theme.' });
    return res.json({ success: true, message: 'Theme updated.' });
  });
});

module.exports = router;

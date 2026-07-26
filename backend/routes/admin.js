const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const db = require('../config/db');
const { requireAdmin } = require('../middleware/auth');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

// POST /api/admin/login
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password are required.' });
  }

  db.get('SELECT * FROM admins WHERE username = ?', [username.trim().toLowerCase()], (err, admin) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    if (!admin) return res.status(401).json({ success: false, message: 'Invalid admin credentials.' });

    const match = bcrypt.compareSync(password, admin.password);
    if (!match) return res.status(401).json({ success: false, message: 'Invalid admin credentials.' });

    req.session.isAdmin = true;
    req.session.adminId = admin.id;
    req.session.adminUsername = admin.username;

    return res.json({ success: true, message: 'Admin login successful.' });
  });
});

// POST /api/admin/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('vault.sid');
    return res.json({ success: true, message: 'Admin logged out.' });
  });
});

// GET /api/admin/me
router.get('/me', requireAdmin, (req, res) => {
  return res.json({ success: true, admin: { username: req.session.adminUsername } });
});

router.use(requireAdmin);

// GET /api/admin/stats
router.get('/stats', (req, res) => {
  db.get('SELECT COUNT(*) AS totalUsers FROM users', (e1, u) => {
    if (e1) return res.status(500).json({ success: false, message: 'Database error.' });
    db.get(
      'SELECT COUNT(*) AS totalDocuments, SUM(file_size) AS totalStorage FROM documents',
      (e2, d) => {
        if (e2) return res.status(500).json({ success: false, message: 'Database error.' });
        db.all(
          'SELECT category, COUNT(*) AS count FROM documents GROUP BY category',
          (e3, byCategory) => {
            if (e3) return res.status(500).json({ success: false, message: 'Database error.' });
            return res.json({
              success: true,
              totalUsers: u.totalUsers || 0,
              totalDocuments: d.totalDocuments || 0,
              totalStorage: d.totalStorage || 0,
              byCategory
            });
          }
        );
      }
    );
  });
});

// GET /api/admin/users
router.get('/users', (req, res) => {
  db.all(
    `SELECT u.id, u.name, u.username, u.email, u.created_at,
            (SELECT COUNT(*) FROM documents doc WHERE doc.user_id = u.id) AS documentCount
     FROM users u ORDER BY u.created_at DESC`,
    (err, users) => {
      if (err) return res.status(500).json({ success: false, message: 'Database error.' });
      return res.json({ success: true, users });
    }
  );
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', (req, res) => {
  const userId = req.params.id;
  db.all('SELECT stored_name FROM documents WHERE user_id = ?', [userId], (err, docs) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });

    db.run('DELETE FROM users WHERE id = ?', [userId], (deleteErr) => {
      if (deleteErr) return res.status(500).json({ success: false, message: 'Could not delete user.' });
      db.run('DELETE FROM documents WHERE user_id = ?', [userId]);
      docs.forEach((d) => fs.unlink(path.join(UPLOAD_DIR, d.stored_name), () => {}));
      return res.json({ success: true, message: 'User and their documents removed.' });
    });
  });
});

// GET /api/admin/documents
router.get('/documents', (req, res) => {
  db.all(
    `SELECT documents.*, users.username, users.name AS ownerName
     FROM documents JOIN users ON documents.user_id = users.id
     ORDER BY documents.created_at DESC`,
    (err, rows) => {
      if (err) return res.status(500).json({ success: false, message: 'Database error.' });
      return res.json({ success: true, documents: rows });
    }
  );
});

// DELETE /api/admin/documents/:id
router.delete('/documents/:id', (req, res) => {
  db.get('SELECT * FROM documents WHERE id = ?', [req.params.id], (err, doc) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

    db.run('DELETE FROM documents WHERE id = ?', [doc.id], (deleteErr) => {
      if (deleteErr) return res.status(500).json({ success: false, message: 'Could not delete document.' });
      fs.unlink(path.join(UPLOAD_DIR, doc.stored_name), () => {});
      return res.json({ success: true, message: 'Document deleted.' });
    });
  });
});

module.exports = router;

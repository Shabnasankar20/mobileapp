const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const db = require('../config/db');
const upload = require('../middleware/upload');
const { requireAuth } = require('../middleware/auth');
const CATEGORIES = require('../config/categories');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

router.use(requireAuth);

// GET /api/documents/categories - list of fixed categories
router.get('/categories', (req, res) => {
  res.json({ success: true, categories: CATEGORIES });
});

// POST /api/documents/upload
router.post('/upload', (req, res) => {
  upload.single('document')(req, res, function (err) {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: 'File too large. Max size is 10MB.' });
      }
      if (err.message === 'INVALID_FILE_TYPE') {
        return res.status(400).json({ success: false, message: 'Only PDF, JPG, JPEG, PNG files are allowed.' });
      }
      return res.status(400).json({ success: false, message: 'Upload failed.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file was uploaded.' });
    }

    let category = (req.body.category || 'Other').trim();
    if (!CATEGORIES.includes(category)) category = 'Other';

    const displayName = (req.body.name && req.body.name.trim()) || req.file.originalname;

    db.run(
      `INSERT INTO documents (user_id, original_name, stored_name, category, file_type, file_size)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.session.userId, displayName, req.file.filename, category, req.file.mimetype, req.file.size],
      function (insertErr) {
        if (insertErr) {
          fs.unlink(path.join(UPLOAD_DIR, req.file.filename), () => {});
          return res.status(500).json({ success: false, message: 'Could not save document record.' });
        }
        return res.json({ success: true, message: 'Document uploaded successfully.', id: this.lastID });
      }
    );
  });
});

// GET /api/documents - list with optional search, category, favourite, recent filters
router.get('/', (req, res) => {
  const { search, category, favourite, recent } = req.query;
  let sql = 'SELECT * FROM documents WHERE user_id = ?';
  const params = [req.session.userId];

  if (search) {
    sql += ' AND original_name LIKE ?';
    params.push('%' + search + '%');
  }
  if (category && category !== 'All') {
    sql += ' AND category = ?';
    params.push(category);
  }
  if (favourite === 'true') {
    sql += ' AND is_favourite = 1';
  }

  sql += recent === 'true' ? ' ORDER BY created_at DESC LIMIT 10' : ' ORDER BY created_at DESC';

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    return res.json({ success: true, documents: rows });
  });
});

// GET /api/documents/stats - counts for dashboard
router.get('/stats', (req, res) => {
  db.all(
    'SELECT category, COUNT(*) AS count FROM documents WHERE user_id = ? GROUP BY category',
    [req.session.userId],
    (err, rows) => {
      if (err) return res.status(500).json({ success: false, message: 'Database error.' });
      db.get(
        'SELECT COUNT(*) AS total, SUM(file_size) AS totalSize, SUM(is_favourite) AS favourites FROM documents WHERE user_id = ?',
        [req.session.userId],
        (err2, totals) => {
          if (err2) return res.status(500).json({ success: false, message: 'Database error.' });
          return res.json({
            success: true,
            byCategory: rows,
            total: totals.total || 0,
            totalSize: totals.totalSize || 0,
            favourites: totals.favourites || 0
          });
        }
      );
    }
  );
});

function getOwnedDoc(userId, id, cb) {
  db.get('SELECT * FROM documents WHERE id = ? AND user_id = ?', [id, userId], cb);
}

// GET /api/documents/:id/view
router.get('/:id/view', (req, res) => {
  getOwnedDoc(req.session.userId, req.params.id, (err, doc) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

    const filePath = path.join(UPLOAD_DIR, doc.stored_name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ success: false, message: 'File missing on server.' });

    db.run('UPDATE documents SET last_viewed_at = CURRENT_TIMESTAMP WHERE id = ?', [doc.id]);

    res.setHeader('Content-Type', doc.file_type);
    res.setHeader('Content-Disposition', 'inline; filename="' + doc.original_name + '"');
    return fs.createReadStream(filePath).pipe(res);
  });
});

// GET /api/documents/:id/download
router.get('/:id/download', (req, res) => {
  getOwnedDoc(req.session.userId, req.params.id, (err, doc) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

    const filePath = path.join(UPLOAD_DIR, doc.stored_name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ success: false, message: 'File missing on server.' });

    return res.download(filePath, doc.original_name);
  });
});

// PUT /api/documents/:id/rename
router.put('/:id/rename', (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, message: 'New name is required.' });
  }
  getOwnedDoc(req.session.userId, req.params.id, (err, doc) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

    db.run('UPDATE documents SET original_name = ? WHERE id = ?', [name.trim(), doc.id], (updateErr) => {
      if (updateErr) return res.status(500).json({ success: false, message: 'Could not rename document.' });
      return res.json({ success: true, message: 'Document renamed.' });
    });
  });
});

// PUT /api/documents/:id/favourite - toggle
router.put('/:id/favourite', (req, res) => {
  getOwnedDoc(req.session.userId, req.params.id, (err, doc) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

    const newVal = doc.is_favourite ? 0 : 1;
    db.run('UPDATE documents SET is_favourite = ? WHERE id = ?', [newVal, doc.id], (updateErr) => {
      if (updateErr) return res.status(500).json({ success: false, message: 'Could not update favourite.' });
      return res.json({ success: true, is_favourite: newVal });
    });
  });
});

// DELETE /api/documents/:id
router.delete('/:id', (req, res) => {
  getOwnedDoc(req.session.userId, req.params.id, (err, doc) => {
    if (err) return res.status(500).json({ success: false, message: 'Database error.' });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

    const filePath = path.join(UPLOAD_DIR, doc.stored_name);
    db.run('DELETE FROM documents WHERE id = ?', [doc.id], (deleteErr) => {
      if (deleteErr) return res.status(500).json({ success: false, message: 'Could not delete document.' });
      fs.unlink(filePath, () => {});
      return res.json({ success: true, message: 'Document deleted.' });
    });
  });
});

module.exports = router;

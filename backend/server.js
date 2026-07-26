require('dotenv').config();

const express = require('express');
const session = require('express-session');
const FileStore = require('session-file-store')(session);
const path = require('path');
const fs = require('fs');

// Ensure required folders exist before anything else touches them
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DB_DIR = path.join(__dirname, 'database');
const SESSIONS_DIR = path.join(DB_DIR, 'sessions');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
if (!fs.existsSync(SESSIONS_DIR)) fs.mkdirSync(SESSIONS_DIR, { recursive: true });

// Initializing config/db.js also creates tables & seed data
require('./config/db');

const authRoutes = require('./routes/auth');
const documentRoutes = require('./routes/documents');
const userRoutes = require('./routes/user');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    store: new FileStore({
      path: SESSIONS_DIR,
      ttl: 60 * 60 * 24 * 7, // 7 days, in seconds
      retries: 1,
      reapInterval: 60 * 60, // clean expired session files every hour
      logFn: function () {} // silence noisy store logging
    }),
    name: 'vault.sid',
    secret: process.env.SESSION_SECRET || 'document-vault-secret-key-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      httpOnly: true,
      secure: false // set true only if serving over HTTPS behind a trusted proxy
    }
  })
);

// Static frontend
app.use(express.static(path.join(__dirname, 'public')));

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);

// Health check (useful for Render)
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Document Vault server is running.' });
});

// Fallback 404 for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found.' });
});

// Serve index.html for the root and any unknown non-API route (simple SPA-style fallback)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Generic error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ success: false, message: 'Something went wrong on the server.' });
});

app.listen(PORT, () => {
  console.log('=================================================');
  console.log(' Document Vault server running on port ' + PORT);
  console.log(' Open: http://localhost:' + PORT);
  console.log(' Admin panel: http://localhost:' + PORT + '/admin-login.html');
  console.log('=================================================');
});

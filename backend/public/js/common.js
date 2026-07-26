/* ---------- Toast Notifications ---------- */
function ensureToastContainer() {
  let c = document.getElementById('toast-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'toast-container';
    document.body.appendChild(c);
  }
  return c;
}

function showToast(message, type) {
  type = type || 'info';
  const container = ensureToastContainer();
  const icons = { success: '✓', error: '✕', info: 'ℹ', warning: '⚠' };
  const toast = document.createElement('div');
  toast.className = 'toast ' + type;
  toast.innerHTML = '<span>' + (icons[type] || 'ℹ') + '</span><span>' + message + '</span>';
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3100);
}

/* ---------- Loading Overlay ---------- */
function ensureLoadingOverlay() {
  let el = document.getElementById('loading-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'loading-overlay';
    el.innerHTML = '<div class="spinner"></div>';
    document.body.appendChild(el);
  }
  return el;
}

function showLoading() {
  ensureLoadingOverlay().classList.add('show');
}

function hideLoading() {
  ensureLoadingOverlay().classList.remove('show');
}

/* ---------- API helper ---------- */
async function api(url, options) {
  options = options || {};
  const opts = Object.assign(
    {
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin'
    },
    options
  );
  if (opts.body && typeof opts.body !== 'string' && !(opts.body instanceof FormData)) {
    opts.body = JSON.stringify(opts.body);
  }
  if (opts.body instanceof FormData) {
    delete opts.headers['Content-Type'];
  }

  let res, data;
  try {
    res = await fetch(url, opts);
    data = await res.json();
  } catch (err) {
    throw new Error('Network error. Please check your connection.');
  }
  if (!res.ok) {
    const err = new Error(data && data.message ? data.message : 'Something went wrong.');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ---------- Theme ---------- */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
  localStorage.setItem('vault_theme', theme);
}

function initTheme() {
  const saved = localStorage.getItem('vault_theme') || 'light';
  applyTheme(saved);
  return saved;
}

initTheme();

/* ---------- Helpers ---------- */
function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(1) + ' KB';
  return (kb / 1024).toFixed(2) + ' MB';
}

function formatDate(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function fileIconFor(type) {
  if (type && type.indexOf('pdf') !== -1) return '📄';
  return '🖼️';
}

function categoryIcon(cat) {
  const map = {
    Aadhaar: '🆔',
    PAN: '💳',
    Passport: '📘',
    'Driving License': '🚘',
    'Voter ID': '🗳️',
    Medical: '⚕️',
    Education: '🎓',
    Insurance: '🛡️',
    Bank: '🏦',
    Other: '📁'
  };
  return map[cat] || '📁';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.innerText = str == null ? '' : str;
  return div.innerHTML;
}

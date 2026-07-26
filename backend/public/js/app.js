let CURRENT_USER = null;
let CATEGORIES = [];
let ACTIVE_CATEGORY = 'All';
let CURRENT_THEME = localStorage.getItem('vault_theme') || 'light';

/* ---------- Init ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  await loadSession();
  await loadCategories();
  wireNav();
  wireModals();
  wireForms();
  syncThemeUI();
  await refreshHome();
});

async function loadSession() {
  try {
    const data = await api('/api/auth/me');
    CURRENT_USER = data.user;
    if (CURRENT_USER.theme) {
      CURRENT_THEME = CURRENT_USER.theme;
      applyTheme(CURRENT_THEME);
    }
    renderProfile();
  } catch (err) {
    window.location.href = 'index.html';
  }
}

function renderProfile() {
  if (!CURRENT_USER) return;
  document.getElementById('profile-name').innerText = CURRENT_USER.name;
  document.getElementById('profile-email').innerText = CURRENT_USER.email;
  document.getElementById('profile-avatar').innerText = (CURRENT_USER.name || 'U').charAt(0).toUpperCase();
  document.getElementById('member-since').innerText = formatDate(CURRENT_USER.created_at) || '-';
}

async function loadCategories() {
  try {
    const data = await api('/api/documents/categories');
    CATEGORIES = data.categories;
    const select = document.getElementById('upload-category');
    select.innerHTML = CATEGORIES.map((c) => '<option value="' + c + '">' + c + '</option>').join('');

    const chipsWrap = document.getElementById('category-chips');
    chipsWrap.innerHTML =
      '<div class="chip active" data-cat="All">All</div>' +
      CATEGORIES.map((c) => '<div class="chip" data-cat="' + c + '">' + c + '</div>').join('');
    chipsWrap.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        chipsWrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        ACTIVE_CATEGORY = chip.getAttribute('data-cat');
        runSearch();
      });
    });

    const catGrid = document.getElementById('cat-grid');
    catGrid.innerHTML = CATEGORIES.map(
      (c) =>
        '<div class="cat-tile" data-cat="' +
        c +
        '"><div class="cat-icon">' +
        categoryIcon(c) +
        '</div><div class="cat-name">' +
        c +
        '</div><div class="cat-count" id="cat-count-' +
        c.replace(/\s+/g, '-') +
        '">0</div></div>'
    ).join('');
    catGrid.querySelectorAll('.cat-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        goToTab('search');
        ACTIVE_CATEGORY = tile.getAttribute('data-cat');
        document.querySelectorAll('#category-chips .chip').forEach((c) => {
          c.classList.toggle('active', c.getAttribute('data-cat') === ACTIVE_CATEGORY);
        });
        runSearch();
      });
    });
  } catch (err) {
    showToast('Could not load categories.', 'error');
  }
}

/* ---------- Navigation ---------- */
function wireNav() {
  document.querySelectorAll('.nav-item[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => goToTab(btn.getAttribute('data-tab')));
  });
  document.querySelectorAll('a[data-tab]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      goToTab(btn.getAttribute('data-tab'));
    });
  });
  document.getElementById('upload-fab-btn').addEventListener('click', () => openModal('upload-modal'));
  document.getElementById('logout-btn').addEventListener('click', doLogout);
  document.getElementById('admin-link-btn').addEventListener('click', () => (window.location.href = 'admin-login.html'));
  document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);
  document.getElementById('dark-mode-switch').addEventListener('click', toggleTheme);
  document.getElementById('row-edit-profile').addEventListener('click', openEditProfile);
  document.getElementById('row-change-password').addEventListener('click', () => openModal('change-password-modal'));
}

function goToTab(tab) {
  ['home', 'search', 'favourites', 'profile'].forEach((t) => {
    document.getElementById('view-' + t).classList.toggle('hidden', t !== tab);
  });
  document.querySelectorAll('.nav-item[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
  });
  const titles = { home: 'Document Vault', search: 'Search Documents', favourites: 'Favourites', profile: 'My Profile' };
  document.getElementById('topbar-title').innerText = titles[tab] || 'Document Vault';

  if (tab === 'search') runSearch();
  if (tab === 'favourites') loadFavourites();
  if (tab === 'home') refreshHome();
}

/* ---------- Theme ---------- */
function syncThemeUI() {
  applyTheme(CURRENT_THEME);
  document.getElementById('theme-toggle-btn').innerText = CURRENT_THEME === 'dark' ? '☀️' : '🌙';
  document.getElementById('dark-mode-switch').classList.toggle('on', CURRENT_THEME === 'dark');
}

async function toggleTheme() {
  CURRENT_THEME = CURRENT_THEME === 'dark' ? 'light' : 'dark';
  syncThemeUI();
  try {
    await api('/api/user/theme', { method: 'PUT', body: { theme: CURRENT_THEME } });
  } catch (err) {
    /* non-blocking */
  }
}

/* ---------- Home ---------- */
async function refreshHome() {
  try {
    const stats = await api('/api/documents/stats');
    document.getElementById('stat-total').innerText = stats.total;
    document.getElementById('stat-favourites').innerText = stats.favourites;
    document.getElementById('storage-used').innerText = formatBytes(stats.totalSize);

    CATEGORIES.forEach((c) => {
      const el = document.getElementById('cat-count-' + c.replace(/\s+/g, '-'));
      if (el) {
        const found = stats.byCategory.find((b) => b.category === c);
        el.innerText = found ? found.count + ' files' : '0 files';
      }
    });

    const recent = await api('/api/documents?recent=true');
    renderDocList('recent-list', recent.documents, true);
  } catch (err) {
    showToast('Could not load dashboard data.', 'error');
  }
}

/* ---------- Search ---------- */
let searchDebounce = null;
document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('search-input');
  if (input) {
    input.addEventListener('input', () => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(runSearch, 300);
    });
  }
});

async function runSearch() {
  const q = document.getElementById('search-input').value.trim();
  const params = new URLSearchParams();
  if (q) params.set('search', q);
  if (ACTIVE_CATEGORY && ACTIVE_CATEGORY !== 'All') params.set('category', ACTIVE_CATEGORY);

  try {
    const data = await api('/api/documents?' + params.toString());
    renderDocList('search-results', data.documents, false);
  } catch (err) {
    showToast('Search failed.', 'error');
  }
}

/* ---------- Favourites ---------- */
async function loadFavourites() {
  try {
    const data = await api('/api/documents?favourite=true');
    renderDocList('favourites-list', data.documents, false);
  } catch (err) {
    showToast('Could not load favourites.', 'error');
  }
}

/* ---------- Render document list ---------- */
function renderDocList(containerId, docs, compact) {
  const el = document.getElementById(containerId);
  if (!docs || docs.length === 0) {
    el.innerHTML =
      '<div class="empty-state"><div class="empty-icon">📭</div><div>No documents found</div></div>';
    return;
  }
  el.innerHTML = docs
    .map((doc) => {
      return (
        '<div class="doc-item" data-id="' +
        doc.id +
        '">' +
        '<div class="doc-icon">' +
        fileIconFor(doc.file_type) +
        '</div>' +
        '<div class="doc-info" data-action="view">' +
        '<div class="doc-name">' +
        escapeHtml(doc.original_name) +
        '</div>' +
        '<div class="doc-meta">' +
        escapeHtml(doc.category) +
        ' • ' +
        formatBytes(doc.file_size) +
        ' • ' +
        formatDate(doc.created_at) +
        '</div>' +
        '</div>' +
        '<div class="doc-actions">' +
        '<button data-action="favourite" title="Favourite" class="' +
        (doc.is_favourite ? 'fav-active' : '') +
        '">' +
        (doc.is_favourite ? '★' : '☆') +
        '</button>' +
        '<button data-action="download" title="Download">⬇</button>' +
        '<button data-action="rename" title="Rename">✎</button>' +
        '<button data-action="delete" title="Delete">🗑</button>' +
        '</div>' +
        '</div>'
      );
    })
    .join('');

  el.querySelectorAll('.doc-item').forEach((item) => {
    const id = item.getAttribute('data-id');
    item.querySelector('[data-action="view"]').addEventListener('click', () => viewDocument(id, item));
    item.querySelector('[data-action="favourite"]').addEventListener('click', () => toggleFavourite(id));
    item.querySelector('[data-action="download"]').addEventListener('click', () => downloadDocument(id));
    item.querySelector('[data-action="rename"]').addEventListener('click', () => openRename(id, item));
    item.querySelector('[data-action="delete"]').addEventListener('click', () => openDelete(id));
  });
}

function findDocNameInDom(item) {
  const nameEl = item.querySelector('.doc-name');
  return nameEl ? nameEl.innerText : 'Document';
}

/* ---------- Document actions ---------- */
async function viewDocument(id, item) {
  const name = findDocNameInDom(item);
  document.getElementById('viewer-title').innerText = name;
  const content = document.getElementById('viewer-content');
  const url = '/api/documents/' + id + '/view';

  if (/\.pdf$/i.test(name)) {
    content.innerHTML = '<iframe class="viewer-frame" src="' + url + '"></iframe>';
  } else {
    content.innerHTML = '<img class="viewer-img" src="' + url + '" alt="' + escapeHtml(name) + '" />';
  }
  openModal('viewer-modal', true);
}

async function toggleFavourite(id) {
  try {
    await api('/api/documents/' + id + '/favourite', { method: 'PUT' });
    showToast('Favourite updated', 'success');
    refreshAllViews();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function downloadDocument(id) {
  window.location.href = '/api/documents/' + id + '/download';
}

function openRename(id, item) {
  document.getElementById('rename-doc-id').value = id;
  document.getElementById('rename-input').value = findDocNameInDom(item);
  openModal('rename-modal', true);
}

function openDelete(id) {
  document.getElementById('delete-doc-id').value = id;
  openModal('delete-modal', true);
}

function refreshAllViews() {
  const activeTab = document.querySelector('.nav-item[data-tab].active');
  const tab = activeTab ? activeTab.getAttribute('data-tab') : 'home';
  goToTab(tab);
}

/* ---------- Modals ---------- */
function wireModals() {
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
  });
  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });
}

function openModal(id, center) {
  const overlay = document.getElementById(id);
  overlay.classList.add('show');
  if (center) overlay.classList.add('center-align');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('show');
}

/* ---------- Forms ---------- */
function wireForms() {
  // Upload dropzone
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('upload-file');
  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const wrap = document.getElementById('file-chosen-wrap');
    if (fileInput.files && fileInput.files[0]) {
      const f = fileInput.files[0];
      wrap.innerHTML = '<div class="file-chosen">📎 ' + escapeHtml(f.name) + ' (' + formatBytes(f.size) + ')</div>';
    } else {
      wrap.innerHTML = '';
    }
  });

  document.getElementById('upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = fileInput.files[0];
    if (!file) {
      showToast('Please choose a file to upload.', 'error');
      return;
    }
    const allowed = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (allowed.indexOf(file.type) === -1) {
      showToast('Only PDF, JPG, JPEG, PNG files are allowed.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('File too large. Max size is 10MB.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('document', file);
    formData.append('name', document.getElementById('upload-name').value.trim());
    formData.append('category', document.getElementById('upload-category').value);

    const progressTrack = document.getElementById('upload-progress-track');
    const progressFill = document.getElementById('upload-progress-fill');
    progressTrack.classList.remove('hidden');
    progressFill.style.width = '0%';

    try {
      await uploadWithProgress('/api/documents/upload', formData, (pct) => {
        progressFill.style.width = pct + '%';
      });
      showToast('Document uploaded successfully.', 'success');
      closeModal('upload-modal');
      resetUploadForm();
      refreshAllViews();
    } catch (err) {
      showToast(err.message || 'Upload failed.', 'error');
    } finally {
      progressTrack.classList.add('hidden');
    }
  });

  // Rename
  document.getElementById('rename-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('rename-doc-id').value;
    const name = document.getElementById('rename-input').value.trim();
    if (!name) return;
    showLoading();
    try {
      await api('/api/documents/' + id + '/rename', { method: 'PUT', body: { name } });
      showToast('Document renamed.', 'success');
      closeModal('rename-modal');
      refreshAllViews();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });

  // Delete confirm
  document.getElementById('confirm-delete-btn').addEventListener('click', async () => {
    const id = document.getElementById('delete-doc-id').value;
    showLoading();
    try {
      await api('/api/documents/' + id, { method: 'DELETE' });
      showToast('Document deleted.', 'success');
      closeModal('delete-modal');
      refreshAllViews();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });

  // Edit profile
  document.getElementById('edit-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('edit-name').value.trim();
    const email = document.getElementById('edit-email').value.trim();
    showLoading();
    try {
      await api('/api/user/profile', { method: 'PUT', body: { name, email } });
      CURRENT_USER.name = name;
      CURRENT_USER.email = email;
      renderProfile();
      showToast('Profile updated.', 'success');
      closeModal('edit-profile-modal');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });

  // Change password
  document.getElementById('change-password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    showLoading();
    try {
      const data = await api('/api/user/password', { method: 'PUT', body: { currentPassword, newPassword } });
      showToast(data.message || 'Password updated.', 'success');
      closeModal('change-password-modal');
      document.getElementById('change-password-form').reset();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });
}

function resetUploadForm() {
  document.getElementById('upload-form').reset();
  document.getElementById('file-chosen-wrap').innerHTML = '';
}

function openEditProfile() {
  document.getElementById('edit-name').value = CURRENT_USER.name;
  document.getElementById('edit-email').value = CURRENT_USER.email;
  openModal('edit-profile-modal', true);
}

/* ---------- Upload with progress (XHR, since fetch lacks upload progress) ---------- */
function uploadWithProgress(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch (err) {
        /* ignore parse error */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.success) {
        resolve(data);
      } else {
        reject(new Error(data.message || 'Upload failed.'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload.'));
    xhr.send(formData);
  });
}

/* ---------- Logout ---------- */
async function doLogout() {
  showLoading();
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch (err) {
    /* ignore */
  } finally {
    hideLoading();
    window.location.href = 'index.html';
  }
}

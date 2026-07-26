document.addEventListener('DOMContentLoaded', async () => {
  await checkAdminSession();
  wireAdminUI();
  await loadStats();
});

async function checkAdminSession() {
  try {
    await api('/api/admin/me');
  } catch (err) {
    window.location.href = 'admin-login.html';
  }
}

function wireAdminUI() {
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-admin-tab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.getAttribute('data-admin-tab');
      ['stats', 'users', 'documents'].forEach((t) => {
        document.getElementById('admin-view-' + t).classList.toggle('hidden', t !== tab);
      });
      if (tab === 'users') loadUsers();
      if (tab === 'documents') loadDocuments();
    });
  });

  document.getElementById('admin-logout-btn').addEventListener('click', async () => {
    showLoading();
    try {
      await api('/api/admin/logout', { method: 'POST' });
    } catch (err) {
      /* ignore */
    } finally {
      hideLoading();
      window.location.href = 'admin-login.html';
    }
  });

  const themeBtn = document.getElementById('admin-theme-toggle');
  let theme = localStorage.getItem('vault_theme') || 'light';
  applyTheme(theme);
  themeBtn.innerText = theme === 'dark' ? '☀️' : '🌙';
  themeBtn.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
    themeBtn.innerText = theme === 'dark' ? '☀️' : '🌙';
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => document.getElementById(btn.getAttribute('data-close-modal')).classList.remove('show'));
  });

  document.getElementById('admin-confirm-delete-user').addEventListener('click', async () => {
    const id = document.getElementById('admin-delete-user-id').value;
    showLoading();
    try {
      await api('/api/admin/users/' + id, { method: 'DELETE' });
      showToast('User removed.', 'success');
      document.getElementById('admin-delete-user-modal').classList.remove('show');
      loadUsers();
      loadStats();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });

  document.getElementById('admin-confirm-delete-doc').addEventListener('click', async () => {
    const id = document.getElementById('admin-delete-doc-id').value;
    showLoading();
    try {
      await api('/api/admin/documents/' + id, { method: 'DELETE' });
      showToast('Document deleted.', 'success');
      document.getElementById('admin-delete-doc-modal').classList.remove('show');
      loadDocuments();
      loadStats();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });
}

async function loadStats() {
  try {
    const data = await api('/api/admin/stats');
    document.getElementById('admin-total-users').innerText = data.totalUsers;
    document.getElementById('admin-total-docs').innerText = data.totalDocuments;
    document.getElementById('admin-total-storage').innerText = formatBytes(data.totalStorage);

    const wrap = document.getElementById('admin-category-breakdown');
    if (!data.byCategory || data.byCategory.length === 0) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-icon">📊</div><div>No documents yet</div></div>';
    } else {
      wrap.innerHTML = data.byCategory
        .map(
          (c) =>
            '<div class="list-row"><div class="row-label"><span class="row-icon">' +
            categoryIcon(c.category) +
            '</span>' +
            escapeHtml(c.category) +
            '</div><span class="badge">' +
            c.count +
            ' files</span></div>'
        )
        .join('');
    }
  } catch (err) {
    showToast('Could not load statistics.', 'error');
  }
}

async function loadUsers() {
  try {
    const data = await api('/api/admin/users');
    const body = document.getElementById('admin-users-body');
    if (!data.users || data.users.length === 0) {
      body.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No users found</td></tr>';
      return;
    }
    body.innerHTML = data.users
      .map(
        (u) =>
          '<tr><td>' +
          u.id +
          '</td><td>' +
          escapeHtml(u.name) +
          '</td><td>' +
          escapeHtml(u.username) +
          '</td><td>' +
          escapeHtml(u.email) +
          '</td><td><span class="badge">' +
          u.documentCount +
          '</span></td><td>' +
          formatDate(u.created_at) +
          '</td><td><button class="btn btn-danger btn-sm" data-del-user="' +
          u.id +
          '">Delete</button></td></tr>'
      )
      .join('');
    body.querySelectorAll('[data-del-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('admin-delete-user-id').value = btn.getAttribute('data-del-user');
        document.getElementById('admin-delete-user-modal').classList.add('show');
      });
    });
  } catch (err) {
    showToast('Could not load users.', 'error');
  }
}

async function loadDocuments() {
  try {
    const data = await api('/api/admin/documents');
    const body = document.getElementById('admin-documents-body');
    if (!data.documents || data.documents.length === 0) {
      body.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No documents found</td></tr>';
      return;
    }
    body.innerHTML = data.documents
      .map(
        (d) =>
          '<tr><td>' +
          d.id +
          '</td><td>' +
          escapeHtml(d.original_name) +
          '</td><td>' +
          escapeHtml(d.ownerName) +
          ' (' +
          escapeHtml(d.username) +
          ')</td><td><span class="badge">' +
          escapeHtml(d.category) +
          '</span></td><td>' +
          formatBytes(d.file_size) +
          '</td><td>' +
          formatDate(d.created_at) +
          '</td><td><button class="btn btn-danger btn-sm" data-del-doc="' +
          d.id +
          '">Delete</button></td></tr>'
      )
      .join('');
    body.querySelectorAll('[data-del-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('admin-delete-doc-id').value = btn.getAttribute('data-del-doc');
        document.getElementById('admin-delete-doc-modal').classList.add('show');
      });
    });
  } catch (err) {
    showToast('Could not load documents.', 'error');
  }
}

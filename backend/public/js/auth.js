// ---------- Login ----------
const loginForm = document.getElementById('login-form');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const identifier = document.getElementById('identifier').value.trim();
    const password = document.getElementById('password').value;

    showLoading();
    try {
      const data = await api('/api/auth/login', { method: 'POST', body: { identifier, password } });
      showToast(data.message || 'Login successful', 'success');
      setTimeout(() => (window.location.href = 'dashboard.html'), 500);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });
}

// ---------- Register ----------
const registerForm = document.getElementById('register-form');
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('name').value.trim();
    const username = document.getElementById('username').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (password !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }

    showLoading();
    try {
      const data = await api('/api/auth/register', { method: 'POST', body: { name, username, email, password } });
      showToast(data.message || 'Account created', 'success');
      setTimeout(() => (window.location.href = 'index.html'), 700);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });
}

// ---------- Forgot / Reset Password ----------
const verifyForm = document.getElementById('verify-form');
const resetForm = document.getElementById('reset-form');
let verifiedIdentity = null;

if (verifyForm) {
  verifyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const email = document.getElementById('email').value.trim();

    showLoading();
    try {
      const data = await api('/api/auth/forgot-password', { method: 'POST', body: { username, email } });
      showToast(data.message || 'Identity verified', 'success');
      verifiedIdentity = { username, email };
      verifyForm.classList.add('hidden');
      resetForm.classList.remove('hidden');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });
}

if (resetForm) {
  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPassword = document.getElementById('newPassword').value;
    const confirmNewPassword = document.getElementById('confirmNewPassword').value;

    if (newPassword !== confirmNewPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }
    if (!verifiedIdentity) {
      showToast('Please verify your identity first.', 'error');
      return;
    }

    showLoading();
    try {
      const data = await api('/api/auth/reset-password', {
        method: 'POST',
        body: Object.assign({}, verifiedIdentity, { newPassword })
      });
      showToast(data.message || 'Password reset', 'success');
      setTimeout(() => (window.location.href = 'index.html'), 700);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      hideLoading();
    }
  });
}

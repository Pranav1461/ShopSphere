import {
  apiRequest,
  fetchCsrfToken,
  initAccessibleFormValidation
} from './api.js';

const form = document.getElementById('admin-login-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const togglePasswordBtn = document.getElementById('toggle-password-btn');
const errorBanner = document.getElementById('login-error-banner');
const errorBannerText = document.getElementById('login-error-text');
const submitBtn = document.getElementById('login-submit-btn');

togglePasswordBtn?.addEventListener('click', () => {
  const isMasked = passwordInput.type === 'password';
  passwordInput.type = isMasked ? 'text' : 'password';
  togglePasswordBtn.textContent = isMasked ? 'Hide' : 'Show';
  togglePasswordBtn.setAttribute('aria-pressed', String(isMasked));
  togglePasswordBtn.setAttribute('aria-label', isMasked ? 'Hide password' : 'Show password');
});

function showLoginError(message) {
  errorBannerText.textContent = message;
  errorBanner.hidden = false;
}

function clearLoginError() {
  errorBanner.hidden = true;
  errorBannerText.textContent = '';
}

async function initLoginPage() {
  initAccessibleFormValidation(form);

  try {
    await fetchCsrfToken();
  } catch {
    showLoginError('Unable to reach the ShopSphere authentication server.');
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearLoginError();

    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      firstInvalid?.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: emailInput.value.trim(),
          password: passwordInput.value
        })
      });

      window.location.assign('/admin');
    } catch (err) {
      showLoginError(err.message || 'Sign-in failed. Please verify your credentials.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign in to Dashboard';
    }
  });
}

initLoginPage();

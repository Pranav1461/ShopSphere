import {
  apiRequest,
  escapeHtml,
  formatDateTime,
  initAccessibleFormValidation,
  initDialogClosedByFallback,
  setCsrfToken,
  showToast
} from './api.js';
import { FLAG_EFFECT_DESCRIPTIONS, notifyFlagsUpdated } from './featureFlags.js';

const state = {
  user: null,
  activeView: 'overview',
  overview: null,
  flags: [],
  logs: [],
  settings: null,
  filters: {
    flagSearch: '',
    flagCategory: 'all',
    flagStatus: 'all',
    logSearch: '',
    logFlagKey: 'all',
    logActionType: 'all'
  },
  pendingResetSource: null
};

const VIEW_TITLES = {
  overview: 'Overview',
  flags: 'Feature Flags',
  preview: 'Store Preview',
  activity: 'Activity Log',
  settings: 'Settings'
};

// Elements
const sidebarLinks = document.querySelectorAll('[data-view]');
const viewSections = document.querySelectorAll('.admin-view');
const breadcrumbEl = document.getElementById('topbar-view-name');
const mobileDrawer = document.getElementById('mobile-nav-drawer');
const mobileOpenBtn = document.getElementById('mobile-nav-open');
const mobileCloseBtn = document.getElementById('mobile-nav-close');
const resetDialog = document.getElementById('reset-confirm-dialog');
const resetConfirmBtn = document.getElementById('confirm-reset-btn');
const previewIframe = document.getElementById('store-preview-iframe');

function redirectToLogin() {
  window.location.assign('/admin/login');
}

function handleAuthError(err) {
  if (err.status === 401 || err.status === 403) {
    redirectToLogin();
    return true;
  }
  return false;
}

/**
 * Switches between the 5 dashboard views and updates active navigation indicators.
 */
function switchView(viewName) {
  if (!VIEW_TITLES[viewName]) return;
  state.activeView = viewName;

  sidebarLinks.forEach((btn) => {
    const isCurrent = btn.dataset.view === viewName;
    if (isCurrent) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  viewSections.forEach((section) => {
    section.hidden = section.id !== `view-${viewName}`;
  });

  breadcrumbEl.textContent = VIEW_TITLES[viewName];

  if (mobileDrawer?.open) {
    mobileDrawer.close();
  }

  if (viewName === 'overview') loadOverview();
  if (viewName === 'flags') loadFlags();
  if (viewName === 'preview') loadPreview();
  if (viewName === 'activity') loadActivityLogs();
  if (viewName === 'settings') loadSettings();
}

/* ==========================================================================
   Data Loaders
   ========================================================================== */

async function loadOverview() {
  try {
    const data = await apiRequest('/api/admin/overview');
    state.overview = data;
    renderOverview(data);
  } catch (err) {
    if (!handleAuthError(err)) {
      showToast(err.message, 'error');
    }
  }
}

async function loadFlags() {
  try {
    const params = new URLSearchParams();
    if (state.filters.flagSearch) params.set('search', state.filters.flagSearch);
    if (state.filters.flagCategory !== 'all') params.set('category', state.filters.flagCategory);
    if (state.filters.flagStatus !== 'all') params.set('status', state.filters.flagStatus);

    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiRequest(`/api/admin/flags${query}`);
    state.flags = data.flags || [];
    renderFlagsList(state.flags);
  } catch (err) {
    if (!handleAuthError(err)) {
      showToast(err.message, 'error');
    }
  }
}

async function loadPreview() {
  try {
    const data = await apiRequest('/api/admin/flags');
    state.flags = data.flags || [];
    renderStorePreview(state.flags);
  } catch (err) {
    if (!handleAuthError(err)) {
      showToast(err.message, 'error');
    }
  }
}

async function loadActivityLogs() {
  try {
    const params = new URLSearchParams();
    if (state.filters.logSearch) params.set('search', state.filters.logSearch);
    if (state.filters.logFlagKey !== 'all') params.set('flagKey', state.filters.logFlagKey);
    if (state.filters.logActionType !== 'all') params.set('actionType', state.filters.logActionType);

    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiRequest(`/api/admin/activity${query}`);
    state.logs = data.logs || [];
    renderActivityLogs(state.logs);
  } catch (err) {
    if (!handleAuthError(err)) {
      showToast(err.message, 'error');
    }
  }
}

async function loadSettings() {
  try {
    const data = await apiRequest('/api/admin/settings');
    state.settings = data;
    renderSettings(data);
  } catch (err) {
    if (!handleAuthError(err)) {
      showToast(err.message, 'error');
    }
  }
}

/* ==========================================================================
   Renderers
   ========================================================================== */

function renderOverview(data) {
  document.getElementById('stat-total-flags').textContent = String(data.totalFlags);
  document.getElementById('stat-enabled-flags').textContent = String(data.enabledFlags);
  document.getElementById('stat-disabled-flags').textContent = String(data.disabledFlags);
  document.getElementById('stat-last-updated').textContent = formatDateTime(data.lastUpdatedAt);

  // Category Breakdown Chart (real SQLite data only)
  const chartContainer = document.getElementById('overview-category-chart');
  if (!data.categoryBreakdown || data.categoryBreakdown.length === 0) {
    chartContainer.innerHTML = '<p class="muted">No feature flag categories available.</p>';
  } else {
    chartContainer.innerHTML = data.categoryBreakdown
      .map((item) => {
        const pct = item.total > 0 ? Math.round((item.enabled / item.total) * 100) : 0;
        return `
          <div class="chart-row">
            <div class="chart-row-head">
              <span>${escapeHtml(item.category)}</span>
              <span class="muted">${item.enabled} of ${item.total} enabled (${pct}%)</span>
            </div>
            <div class="chart-bar-track" role="img" aria-label="${escapeHtml(item.category)}: ${item.enabled} of ${item.total} enabled">
              <div class="chart-bar-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Recent Activity Table
  const recentBody = document.getElementById('overview-recent-tbody');
  if (!data.recentActivity || data.recentActivity.length === 0) {
    recentBody.innerHTML = `
      <tr>
        <td colspan="4" class="muted">No configuration changes have been recorded yet. Toggle a feature flag to create an audit entry.</td>
      </tr>
    `;
  } else {
    recentBody.innerHTML = data.recentActivity
      .map((log) => renderActivityCells(log, true))
      .join('');
  }
}

function renderFlagsList(flags) {
  const container = document.getElementById('flags-grid');
  const countEl = document.getElementById('flags-result-count');
  countEl.textContent = `${flags.length} flag${flags.length === 1 ? '' : 's'} shown`;

  if (flags.length === 0) {
    container.innerHTML = `
      <div class="card empty-state" style="grid-column: 1 / -1;">
        <h3>No matching feature flags</h3>
        <p style="margin-bottom:1rem;">Try clearing your search query or adjusting the category and status filters.</p>
        <button id="clear-flag-filters-btn" type="button" class="btn btn-secondary btn-sm">Clear Filters</button>
      </div>
    `;
    document.getElementById('clear-flag-filters-btn')?.addEventListener('click', () => {
      state.filters.flagSearch = '';
      state.filters.flagCategory = 'all';
      state.filters.flagStatus = 'all';
      document.getElementById('flag-search-input').value = '';
      document.getElementById('flag-category-filter').value = 'all';
      document.getElementById('flag-status-filter').value = 'all';
      loadFlags();
    });
    return;
  }

  container.innerHTML = flags
    .map((flag) => {
      const statusBadge = flag.enabled
        ? '<span class="badge badge-enabled"><span class="status-dot" aria-hidden="true"></span>Enabled</span>'
        : '<span class="badge badge-disabled"><span class="status-dot" aria-hidden="true"></span>Disabled</span>';

      const updatedBy = flag.updatedByEmail ? `by ${escapeHtml(flag.updatedByEmail)}` : 'System default';

      return `
        <article class="card flag-card" data-flag-key="${escapeHtml(flag.flagKey)}">
          <div class="flag-card-top">
            <div>
              <div class="flag-card-title">
                <h3>${escapeHtml(flag.name)}</h3>
                <code class="flag-key">${escapeHtml(flag.flagKey)}</code>
                <span class="badge badge-category">${escapeHtml(flag.category)}</span>
              </div>
              <p class="flag-desc">${escapeHtml(flag.description)}</p>
            </div>
            <div class="switch-control">
              <button
                type="button"
                class="switch-btn"
                role="switch"
                aria-checked="${flag.enabled ? 'true' : 'false'}"
                aria-label="Toggle ${escapeHtml(flag.name)}"
                data-toggle-flag="${escapeHtml(flag.flagKey)}"
              >
                <span class="switch-thumb" aria-hidden="true"></span>
              </button>
            </div>
          </div>

          <div class="flag-card-footer">
            <div style="display:flex; align-items:center; gap:0.5rem;">
              ${statusBadge}
              <span>Default: ${flag.defaultEnabled ? 'On' : 'Off'}</span>
            </div>
            <span>Updated ${escapeHtml(formatDateTime(flag.updatedAt))} (${updatedBy})</span>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderStorePreview(flags) {
  const grid = document.getElementById('preview-effects-grid');
  grid.innerHTML = flags
    .map((flag) => {
      const meta = FLAG_EFFECT_DESCRIPTIONS[flag.flagKey] || {
        enabledEffect: 'Feature is active on the storefront.',
        disabledEffect: 'Feature is disabled on the storefront.'
      };
      const statusBadge = flag.enabled
        ? '<span class="badge badge-enabled"><span class="status-dot" aria-hidden="true"></span>Enabled</span>'
        : '<span class="badge badge-disabled"><span class="status-dot" aria-hidden="true"></span>Disabled</span>';

      return `
        <article class="card preview-item">
          <div>
            <h3>${escapeHtml(flag.name)}</h3>
            <p>${escapeHtml(flag.enabled ? meta.enabledEffect : meta.disabledEffect)}</p>
          </div>
          ${statusBadge}
        </article>
      `;
    })
    .join('');

  if (previewIframe) {
    previewIframe.src = `/?preview=${Date.now()}`;
  }
}

function renderActivityCells(log, compact = false) {
  const prevBadge = log.previousValue
    ? '<span class="badge badge-enabled">Enabled</span>'
    : '<span class="badge badge-disabled">Disabled</span>';
  const nextBadge = log.newValue
    ? '<span class="badge badge-enabled">Enabled</span>'
    : '<span class="badge badge-disabled">Disabled</span>';

  if (compact) {
    return `
      <tr>
        <td data-label="Feature">
          <strong>${escapeHtml(log.featureName)}</strong>
          <div class="mono muted" style="font-size:0.75rem;">${escapeHtml(log.flagKey)}</div>
        </td>
        <td data-label="Change">${prevBadge} &rarr; ${nextBadge}</td>
        <td data-label="Admin">${escapeHtml(log.adminEmail)}</td>
        <td data-label="Timestamp">${escapeHtml(formatDateTime(log.createdAt))}</td>
      </tr>
    `;
  }

  return `
    <tr>
      <td data-label="Administrator">${escapeHtml(log.adminEmail)}</td>
      <td data-label="Feature">
        <strong>${escapeHtml(log.featureName)}</strong>
        <div class="mono muted" style="font-size:0.75rem;">${escapeHtml(log.flagKey)}</div>
      </td>
      <td data-label="Previous">${prevBadge}</td>
      <td data-label="New Value">${nextBadge}</td>
      <td data-label="Action"><span class="badge badge-category">${escapeHtml(log.actionType)}</span></td>
      <td data-label="Timestamp">${escapeHtml(formatDateTime(log.createdAt))}</td>
    </tr>
  `;
}

function renderActivityLogs(logs) {
  const tbody = document.getElementById('activity-tbody');
  if (logs.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="muted">No matching configuration changes recorded yet.</td>
      </tr>
    `;
    return;
  }
  tbody.innerHTML = logs.map((log) => renderActivityCells(log, false)).join('');
}

function renderSettings(data) {
  const { profile, sessionMaxAgeMinutes, defaults } = data;
  document.getElementById('settings-name').textContent = profile.displayName;
  document.getElementById('settings-email').textContent = profile.email;
  document.getElementById('settings-role').textContent = profile.role.toUpperCase();
  document.getElementById('settings-created').textContent = formatDateTime(profile.createdAt);
  document.getElementById('settings-session-ttl').textContent = `${sessionMaxAgeMinutes} minutes (HttpOnly cookie)`;

  const defaultsBody = document.getElementById('settings-defaults-tbody');
  defaultsBody.innerHTML = defaults
    .map((item) => {
      const defBadge = item.defaultEnabled
        ? '<span class="badge badge-enabled">Enabled</span>'
        : '<span class="badge badge-disabled">Disabled</span>';
      const curBadge = item.currentEnabled
        ? '<span class="badge badge-enabled">Enabled</span>'
        : '<span class="badge badge-disabled">Disabled</span>';
      return `
        <tr>
          <td data-label="Feature"><strong>${escapeHtml(item.name)}</strong></td>
          <td data-label="Identifier"><code class="flag-key">${escapeHtml(item.flagKey)}</code></td>
          <td data-label="Category">${escapeHtml(item.category)}</td>
          <td data-label="Default">${defBadge}</td>
          <td data-label="Current">${curBadge}</td>
        </tr>
      `;
    })
    .join('');
}

/* ==========================================================================
   Mutations (Flag Toggle, Reset, Logout)
   ========================================================================== */

async function handleFlagToggle(button) {
  const flagKey = button.dataset.toggleFlag;
  const current = button.getAttribute('aria-checked') === 'true';
  const targetValue = !current;

  button.disabled = true;

  try {
    const res = await apiRequest(`/api/admin/flags/${encodeURIComponent(flagKey)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: targetValue })
    });

    notifyFlagsUpdated();
    showToast(
      `${res.flag.name} is now ${res.flag.enabled ? 'enabled' : 'disabled'}.`,
      'success'
    );

    await loadFlags();
    if (state.overview) {
      loadOverview();
    }
  } catch (err) {
    if (!handleAuthError(err)) {
      // Do NOT update toggle UI on failure
      showToast(err.message || 'Failed to update feature flag.', 'error');
    }
  } finally {
    button.disabled = false;
  }
}

async function performResetAllFlags() {
  resetConfirmBtn.disabled = true;
  resetConfirmBtn.textContent = 'Resetting...';

  try {
    const res = await apiRequest('/api/admin/flags/reset', {
      method: 'POST',
      body: JSON.stringify({})
    });

    resetDialog.close();
    notifyFlagsUpdated();
    showToast(res.message, 'success');

    if (state.activeView === 'flags') await loadFlags();
    else if (state.activeView === 'settings') await loadSettings();
    else if (state.activeView === 'overview') await loadOverview();
  } catch (err) {
    if (!handleAuthError(err)) {
      showToast(err.message || 'Could not reset feature flags.', 'error');
    }
  } finally {
    resetConfirmBtn.disabled = false;
    resetConfirmBtn.textContent = 'Reset All Flags';
  }
}

async function handleLogout() {
  try {
    await apiRequest('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({})
    });
    redirectToLogin();
  } catch (err) {
    showToast(err.message || 'Failed to sign out.', 'error');
  }
}

/* ==========================================================================
   Event Wiring & Bootstrap
   ========================================================================== */

function wireEvents() {
  sidebarLinks.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView(btn.dataset.view);
    });
  });

  mobileOpenBtn?.addEventListener('click', () => {
    mobileDrawer.showModal();
  });

  mobileCloseBtn?.addEventListener('click', () => {
    mobileDrawer.close();
  });

  // Feature flags event delegation
  document.getElementById('flags-grid')?.addEventListener('click', (event) => {
    const toggleBtn = event.target.closest('[data-toggle-flag]');
    if (toggleBtn) {
      handleFlagToggle(toggleBtn);
    }
  });

  // Feature flags filters
  document.getElementById('flag-search-input')?.addEventListener('input', (e) => {
    state.filters.flagSearch = e.target.value;
    loadFlags();
  });

  document.getElementById('flag-category-filter')?.addEventListener('change', (e) => {
    state.filters.flagCategory = e.target.value;
    loadFlags();
  });

  document.getElementById('flag-status-filter')?.addEventListener('change', (e) => {
    state.filters.flagStatus = e.target.value;
    loadFlags();
  });

  // Activity log filters
  document.getElementById('activity-search-input')?.addEventListener('input', (e) => {
    state.filters.logSearch = e.target.value;
    loadActivityLogs();
  });

  document.getElementById('activity-flag-filter')?.addEventListener('change', (e) => {
    state.filters.logFlagKey = e.target.value;
    loadActivityLogs();
  });

  document.getElementById('activity-action-filter')?.addEventListener('change', (e) => {
    state.filters.logActionType = e.target.value;
    loadActivityLogs();
  });

  // Reset confirmation triggers
  document.getElementById('flags-reset-btn')?.addEventListener('click', () => {
    resetDialog.showModal();
  });
  document.getElementById('settings-reset-btn')?.addEventListener('click', () => {
    resetDialog.showModal();
  });
  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeDialog);
      target?.close();
    });
  });
  resetConfirmBtn?.addEventListener('click', performResetAllFlags);

  // Preview refresh button
  document.getElementById('refresh-preview-btn')?.addEventListener('click', () => {
    loadPreview();
    showToast('Storefront preview refreshed.', 'info');
  });

  // Logout buttons (sidebar, drawer, settings)
  document.querySelectorAll('[data-logout-btn]').forEach((btn) => {
    btn.addEventListener('click', handleLogout);
  });

  // Change password form
  const changePasswordForm = document.getElementById('change-password-form');
  initAccessibleFormValidation(changePasswordForm);
  changePasswordForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!changePasswordForm.checkValidity()) {
      changePasswordForm.querySelector(':invalid')?.focus();
      return;
    }

    const currentPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    const submitBtn = document.getElementById('change-password-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Updating...';

    try {
      const res = await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      changePasswordForm.reset();
      showToast(res.message || 'Password updated.', 'success');
    } catch (err) {
      if (!handleAuthError(err)) {
        showToast(err.message || 'Failed to update password.', 'error');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Update Password';
    }
  });

  // Keyboard shortcut: '/' focuses active view search box
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const targetId =
      state.activeView === 'flags'
        ? 'flag-search-input'
        : state.activeView === 'activity'
          ? 'activity-search-input'
          : null;
    if (targetId) {
      event.preventDefault();
      document.getElementById(targetId)?.focus();
    }
  });
}

async function initDashboard() {
  initDialogClosedByFallback();

  try {
    const me = await apiRequest('/api/auth/me');
    if (!me?.authenticated || !me.user) {
      redirectToLogin();
      return;
    }

    state.user = me.user;
    setCsrfToken(me.csrfToken);

    document.querySelectorAll('[data-admin-name]').forEach((el) => {
      el.textContent = me.user.displayName;
    });
    document.querySelectorAll('[data-admin-email]').forEach((el) => {
      el.textContent = me.user.email;
    });

    wireEvents();
    await loadOverview();
  } catch (err) {
    if (!handleAuthError(err)) {
      showToast('Failed to verify administrator session.', 'error');
      redirectToLogin();
    }
  }
}

initDashboard();

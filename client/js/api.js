// Use relative URL so it works in any environment
const API_URL = '/api';

class ApiService {
  constructor() {
    this.baseUrl = API_URL;
  }

  get headers() {
    const token = localStorage.getItem('forgepath_token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  }

  async request(endpoint, options = {}, retries = 2) {
    let attempt = 0;
    while (attempt <= retries) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout

        const response = await fetch(`${this.baseUrl}${endpoint}`, {
          ...options,
          headers: {
            ...this.headers,
            ...options.headers
          },
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        let data;
        const responseText = await response.text();
        
        try {
          if (!responseText || responseText.trim() === '') {
            // Produce helpful messages based on status code instead of generic "Empty response"
            if (response.ok) {
              data = { success: true, message: 'Success' };
            } else if (response.status === 429) {
              data = { success: false, message: 'Too many requests. Please wait a moment and try again.' };
            } else if (response.status === 401) {
              data = { success: false, message: 'Invalid email or password.' };
            } else if (response.status >= 500) {
              data = { success: false, message: 'Server error. Please try again in a moment.' };
            } else {
              data = { success: false, message: `Request failed (${response.status}). Please try again.` };
            }
          } else {
            data = JSON.parse(responseText);
          }
        } catch (e) {
          console.error('API Response Parse Error:', e, 'Raw Text:', responseText.substring(0, 200));
          data = { success: false, message: 'Invalid response from server. Please try again.' };
        }
        
        if (!response.ok) {
          // Auto-redirect to login on 401
          if (response.status === 401) {
            localStorage.removeItem('forgepath_token');
            localStorage.removeItem('forgepath_user');
            if (!window.location.pathname.includes('/login')) {
              window.location.href = '/login';
              return;
            }
          }

          // Do not retry client errors like 400 Bad Request, 401, 403, 404, 409, 429
          if (response.status >= 400 && response.status < 500) {
            const errObj = new Error(data.message || 'API request failed');
            errObj.status = response.status;
            Object.assign(errObj, data);
            throw errObj;
          }

          // Throw for 500+ errors to trigger retry catch block
          throw new Error(data.message || `Server error (${response.status})`);
        }
        
        return data;
      } catch (error) {
        console.error(`API Error on ${endpoint} (Attempt ${attempt + 1}):`, error);
        
        // If it's a client error throw directly, no retry
        if (error.status && error.status >= 400 && error.status < 500) {
          throw error;
        }

        if (attempt >= retries) {
          if (error.name === 'AbortError') {
            throw new Error('Request timed out. Please try again.');
          }
          throw error;
        }
        
        attempt++;
        // Exponential backoff for network/server errors
        const delay = Math.min(1000 * (2 ** (attempt - 1)), 5000);
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }

  // Helper to ensure no null or undefined values are sent
  _cleanBody(body) {
    if (!body || typeof body !== 'object') return body;
    const cleaned = { ...body };
    for (const key in cleaned) {
      if (cleaned[key] === null || cleaned[key] === undefined) {
        delete cleaned[key];
      }
    }
    return cleaned;
  }

  get(endpoint) { return this.request(endpoint); }
  post(endpoint, body) { return this.request(endpoint, { method: 'POST', body: JSON.stringify(this._cleanBody(body)) }); }
  put(endpoint, body) { return this.request(endpoint, { method: 'PUT', body: JSON.stringify(this._cleanBody(body)) }); }
  delete(endpoint) { return this.request(endpoint, { method: 'DELETE' }); }
}

const api = new ApiService();

// ═══ TOAST NOTIFICATIONS (Enhanced) ═══
function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <span>${message}</span>
    <div class="toast-progress"></div>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(30px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ═══ AUTH UTILITIES ═══
function checkAuth(redirectIfNotLoggedIn = true) {
  const token = localStorage.getItem('forgepath_token');
  if (!token && redirectIfNotLoggedIn) {
    window.location.href = '/login';
    return false;
  }
  return !!token;
}

function logout() {
  localStorage.removeItem('forgepath_token');
  localStorage.removeItem('forgepath_user');
  window.location.href = '/login';
}

function getUserData() {
  try {
    const data = localStorage.getItem('forgepath_user');
    return data ? JSON.parse(data) : null;
  } catch { return null; }
}

// ═══ MOBILE SIDEBAR TOGGLE ═══
function toggleSidebar() {
  const sidebar = document.querySelector('.sidebar');
  const overlay = document.querySelector('.sidebar-overlay');
  if (sidebar) sidebar.classList.toggle('open');
  if (overlay) overlay.classList.toggle('open');
}

// Close sidebar on overlay click
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('sidebar-overlay')) {
    toggleSidebar();
  }
});

// ═══ USER GREETING (All Pages) ═══
function initUserGreeting() {
  const greetEl = document.getElementById('userGreeting');
  if (greetEl) {
    const user = getUserData();
    if (user && user.name) {
      greetEl.textContent = `Hi, ${user.name}`;
    }
  }
}

// ═══ NOTIFICATION CENTER ═══
async function initNotifications() {
  const btn = document.getElementById('notifBtn');
  const dropdown = document.getElementById('notifDropdown');
  const badge = document.getElementById('notifBadge');
  const listEl = document.getElementById('notifList');
  const markReadBtn = document.getElementById('notifMarkRead');

  if (!btn || !dropdown) return;

  // Toggle dropdown
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.classList.toggle('open');
    if (dropdown.classList.contains('open')) {
      loadNotifications();
    }
  });

  // Close on outside click
  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target) && !btn.contains(e.target)) {
      dropdown.classList.remove('open');
    }
  });

  // Mark all read
  if (markReadBtn) {
    markReadBtn.addEventListener('click', async () => {
      try {
        await api.put('/notifications/read-all');
        if (badge) { badge.textContent = '0'; badge.dataset.count = '0'; }
        document.querySelectorAll('.notif-item.unread').forEach(el => el.classList.remove('unread'));
      } catch (e) { /* silent */ }
    });
  }

  // Initial badge count
  try {
    const res = await api.get('/notifications');
    if (res.success && badge) {
      const count = res.data.unreadCount || 0;
      badge.textContent = count > 9 ? '9+' : count;
      badge.dataset.count = count;
    }
  } catch (e) { /* silent */ }
}

async function loadNotifications() {
  const listEl = document.getElementById('notifList');
  if (!listEl) return;

  try {
    const res = await api.get('/notifications');
    if (res.success) {
      const notifs = res.data.notifications || [];
      if (notifs.length === 0) {
        listEl.innerHTML = '<div class="notif-empty"><span>🔔</span>No notifications yet</div>';
        return;
      }
      listEl.innerHTML = notifs.map(n => `
        <div class="notif-item ${n.read ? '' : 'unread'}">
          <span class="notif-icon">${n.icon || '🔔'}</span>
          <div class="notif-content">
            <div class="notif-title">${escapeHtml(n.title)}</div>
            <div class="notif-msg">${escapeHtml(n.message)}</div>
            <div class="notif-time">${timeAgo(n.createdAt)}</div>
          </div>
        </div>
      `).join('');
    }
  } catch (e) {
    listEl.innerHTML = '<div class="notif-empty"><span>⚠️</span>Failed to load</div>';
  }
}

function timeAgo(dateStr) {
  const diff = (Date.now() - new Date(dateStr)) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

// ═══ ESCAPE TEXT (XSS PROTECTION) ═══
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ═══ INIT ON PAGE LOAD ═══
document.addEventListener('DOMContentLoaded', () => {
  initUserGreeting();
  if (checkAuth(false)) {
    initNotifications();
  }
});

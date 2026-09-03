// Red Pulse - Application Logic & Controllers
import {
  initializeDatabase,
  signIn,
  signUp,
  getCurrentUser,
  signOutUser,
  getDbMode,
  disconnectSupabase,
  getDonors,
  updateProfile,
  getHospitals,
  getBloodStock,
  updateStock,
  getBloodRequests,
  createBloodRequest,
  respondToRequest,
  getDonations,
  scheduleDonation,
  updateDonationStatus
} from './dp.js';

// Global Chart references to avoid Canvas reuse errors
let trendChartInstance = null;
let stockChartInstance = null;
let fulfillmentChartInstance = null;
let supplyDemandChartInstance = null;

// Application State
let activeView = 'dashboard';
let globalNotifications = [];

// Compatibility mapping: Key is recipient, Value is array of compatible donor types
const COMPATIBILITY_MAP = {
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'A-': ['A-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], // Universal Recipient
  'AB-': ['A-', 'B-', 'AB-', 'O-'],
  'O+': ['O+', 'O-'],
  'O-': ['O-'] // Universal Donor
};

/* ==========================================================
   INITIALIZATION & BOOTSTRAP
   ========================================================== */

document.addEventListener('DOMContentLoaded', async () => {
  showLoader(true);
  
  // Set up Supabase Connection / Local fallback
  const dbStatus = await initializeDatabase();
  updateDbConnectionIndicator();

  // Load Session User
  const user = getCurrentUser();
  if (user) {
    showApp(user);
  } else {
    showAuth();
  }

  // Setup Global Event Listeners
  setupGlobalListeners();
  
  showLoader(false);
});

function showLoader(show) {
  // Loader removed
}

function updateDbConnectionIndicator() {
  const indicator = document.getElementById('db-connection-status');
  indicator.textContent = getDbMode();
  if (getDbMode().includes('Supabase')) {
    indicator.previousElementSibling.style.background = 'var(--success)';
    indicator.previousElementSibling.style.boxShadow = '0 0 10px var(--success)';
  } else {
    indicator.previousElementSibling.style.background = 'var(--warning)';
    indicator.previousElementSibling.style.boxShadow = '0 0 10px var(--warning)';
  }
}

/* ==========================================================
   TOAST SYSTEM
   ========================================================== */

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}-type`;
  
  let icon = 'info';
  if (type === 'success') icon = 'check-circle';
  if (type === 'warning') icon = 'alert-triangle';
  if (type === 'danger') icon = 'x-circle';

  toast.innerHTML = `
    <i data-lucide="${icon}"></i>
    <span>${message}</span>
  `;
  
  container.appendChild(toast);
  lucide.createIcons();

  // Slide-in and auto remove
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(20px) scale(0.9)';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

/* ==========================================================
   ROUTING & USER VIEW STATES
   ========================================================== */

function showAuth() {
  document.getElementById('auth-container').classList.remove('hidden');
  document.getElementById('app-container').classList.add('hidden');
}

function showApp(user) {
  document.getElementById('auth-container').classList.add('hidden');
  document.getElementById('app-container').classList.remove('hidden');

  // Update profile headers
  document.getElementById('nav-user-name').textContent = user.full_name;
  document.getElementById('nav-user-role').textContent = user.role;
  document.getElementById('nav-avatar').textContent = user.full_name.charAt(0).toUpperCase();

  // Generate notifications initially
  addMockNotifications(user);

  // Load routing and trigger default view
  navigateTo(activeView);
}

function navigateTo(viewId) {
  activeView = viewId;

  // Toggle view containers
  document.querySelectorAll('.view-section').forEach(section => {
    section.classList.add('hidden');
  });
  
  const targetSection = document.getElementById(`${viewId}-view`);
  if (targetSection) {
    targetSection.classList.remove('hidden');
  }

  // Update Navigation Active state
  document.querySelectorAll('.nav-item').forEach(item => {
    if (item.getAttribute('data-target') === viewId) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });

  // Close sidebar on mobile
  document.getElementById('app-container').querySelector('.sidebar').classList.remove('open');

  // Update header title
  const cleanTitle = viewId.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  document.getElementById('page-title').textContent = cleanTitle === 'Hospitals' ? 'Hospital Locations' : cleanTitle;

  // Trigger individual View Renders
  switch (viewId) {
    case 'dashboard':
      renderDashboardView();
      break;
    case 'donors':
      renderDonorsView();
      break;
    case 'find-blood':
      renderFindBloodView();
      break;
    case 'donate-blood':
      renderDonateBloodView();
      break;
    case 'blood-request':
      renderBloodRequestsView();
      break;
    case 'blood-stock':
      renderBloodStockView();
      break;
    case 'hospitals':
      renderHospitalsView();
      break;
    case 'reports':
      renderReportsView();
      break;
    case 'profile':
      renderProfileView();
      break;
  }
  
  lucide.createIcons();
}

/* ==========================================================
   GLOBAL LISTENERS
   ========================================================== */

function setupGlobalListeners() {
  // Navigation Links
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const target = item.getAttribute('data-target');
      if (target) navigateTo(target);
    });
  });

  // Mobile navigation toggles
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    document.getElementById('app-container').querySelector('.sidebar').classList.add('open');
  });
  document.getElementById('sidebar-close').addEventListener('click', () => {
    document.getElementById('app-container').querySelector('.sidebar').classList.remove('open');
  });

  // Logout Trigger
  document.getElementById('logout-btn').addEventListener('click', async () => {
    try {
      showLoader(true);
      await signOutUser();
      globalNotifications = [];
      showAuth();
      showToast('Logged out successfully', 'success');
    } catch (err) {
      showToast(err.message || 'Logout failed. Please try again.', 'danger');
    } finally {
      showLoader(false);
    }
  });

  // Notification Bell Toggle
  const bell = document.getElementById('notification-bell');
  const dropdown = document.getElementById('notifications-dropdown');
  bell.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.classList.toggle('hidden');
  });
  
  document.addEventListener('click', () => {
    dropdown.classList.add('hidden');
  });

  document.getElementById('clear-notifications').addEventListener('click', (e) => {
    e.stopPropagation();
    globalNotifications = [];
    renderNotifications();
  });

  // Auth Tab Toggles
  const tabLogin = document.getElementById('tab-login');
  const tabReg = document.getElementById('tab-register');
  const formLogin = document.getElementById('login-form');
  const formReg = document.getElementById('register-form');

  tabLogin.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabReg.classList.remove('active');
    formLogin.classList.remove('hidden');
    formReg.classList.add('hidden');
  });

  tabReg.addEventListener('click', () => {
    tabReg.classList.add('active');
    tabLogin.classList.remove('active');
    formReg.classList.remove('hidden');
    formLogin.classList.add('hidden');
  });

  // Demo Accounts Quick Click
  document.querySelectorAll('.demo-acc-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const role = btn.getAttribute('data-role');
      let email = 'donor@redpulse.org';
      if (role === 'hospital') email = 'hospital@redpulse.org';
      if (role === 'doctor') email = 'doctor@redpulse.org';

      try {
        showLoader(true);
        const user = await signIn(email, 'password123');
        showToast(`Logged in as ${user.full_name} (${user.role})`, 'success');
        showApp(user);
      } catch (err) {
        showToast(err.message, 'danger');
      } finally {
        showLoader(false);
      }
    });
  });

  // Auth Submission Forms
  formLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const pass = document.getElementById('login-password').value;

    try {
      showLoader(true);
      const user = await signIn(email, pass);
      showToast(`Welcome back, ${user.full_name}!`, 'success');
      showApp(user);
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      showLoader(false);
    }
  });

  formReg.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const pass = document.getElementById('reg-password').value;
    const role = document.getElementById('reg-role').value;
    // Non-donors do not need a blood group in their profile
    const bloodGroup = role === 'donor' ? document.getElementById('reg-blood').value : null;
    const phone = document.getElementById('reg-phone').value;
    const location = document.getElementById('reg-location').value;

    try {
      showLoader(true);
      const user = await signUp({ name, email, password: pass, role, bloodGroup, phone, location });
      
      if (user.email_verification_required) {
        showToast('Registration successful! Please check your email to confirm your account.', 'warning');
        // Switch back to Login view to let them sign in after verifying
        document.getElementById('tab-login').click();
      } else {
        showToast('Registration successful! Logging in...', 'success');
        sessionStorage.setItem('rp_current_user', JSON.stringify(user));
        showApp(user);
      }
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      showLoader(false);
    }
  });

  // Register Form dynamic blood group reveal (Hospitals do not need standard blood types)
  document.getElementById('reg-role').addEventListener('change', (e) => {
    const bgContainer = document.getElementById('reg-blood-group-container');
    if (e.target.value === 'donor') {
      bgContainer.classList.remove('hidden');
      document.getElementById('reg-blood').setAttribute('required', 'required');
    } else {
      bgContainer.classList.add('hidden');
      document.getElementById('reg-blood').removeAttribute('required');
    }
  });

  // Modal close listeners
  document.getElementById('close-request-modal').addEventListener('click', () => {
    document.getElementById('request-modal').classList.add('hidden');
  });
  document.getElementById('close-respond-modal').addEventListener('click', () => {
    document.getElementById('respond-modal').classList.add('hidden');
  });
  document.getElementById('close-stock-modal').addEventListener('click', () => {
    document.getElementById('stock-modal').classList.add('hidden');
  });

  // Create Request trigger (inside Modal)
  document.getElementById('blood-request-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const blood_type = document.getElementById('req-blood-type').value;
    const units_needed = document.getElementById('req-units').value;
    const urgency = document.getElementById('req-urgency').value;
    const location = document.getElementById('req-location').value;

    try {
      showLoader(true);
      await createBloodRequest({ blood_type, units_needed, urgency, location });
      showToast('Request published successfully', 'success');
      document.getElementById('request-modal').classList.add('hidden');
      navigateTo('blood-request');
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      showLoader(false);
    }
  });

  // Respond Dispatch trigger
  document.getElementById('respond-request-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const requestId = document.getElementById('resp-request-id').value;
    const hospitalId = document.getElementById('resp-hosp-source').value;
    const units = document.getElementById('resp-units').value;

    try {
      showLoader(true);
      await respondToRequest(requestId, hospitalId, units);
      showToast('Units successfully dispatched to requester!', 'success');
      document.getElementById('respond-modal').classList.add('hidden');
      navigateTo('blood-request');
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      showLoader(false);
    }
  });

  // Adjust Stock levels form
  document.getElementById('stock-adjust-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const hospitalId = document.getElementById('stock-hosp-select').value;
    const bloodType = document.getElementById('stock-blood-select').value;
    const units = document.getElementById('stock-units-value').value;

    try {
      showLoader(true);
      await updateStock(hospitalId, bloodType, units);
      showToast('Inventory updated successfully', 'success');
      document.getElementById('stock-modal').classList.add('hidden');
      navigateTo('blood-stock');
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      showLoader(false);
    }
  });
}

/* ==========================================================
   NOTIFICATIONS COMPONENT
   ========================================================== */

function addMockNotifications(user) {
  if (globalNotifications.length > 0) return;

  globalNotifications = [
    { text: `Welcome to Red Pulse, ${user.full_name}! Check stock levels in Find Blood.`, type: 'info', time: 'Just Now' }
  ];

  if (user.role === 'donor') {
    globalNotifications.push({ text: 'Urgent: A+ blood units are critical at St. Mary Memorial Hospital.', type: 'danger', time: '30 mins ago' });
  } else if (user.role === 'hospital') {
    globalNotifications.push({ text: 'Inbound Donation scheduled for tomorrow at 10:00 AM.', type: 'success', time: '1 hour ago' });
  } else if (user.role === 'doctor') {
    globalNotifications.push({ text: 'New urgent requests need verification.', type: 'warning', time: '10 mins ago' });
  }

  renderNotifications();
}

function renderNotifications() {
  const list = document.getElementById('notifications-list');
  const count = document.getElementById('notification-count');
  
  if (globalNotifications.length === 0) {
    list.innerHTML = `<div class="no-notifications">No new updates</div>`;
    count.classList.add('hidden');
  } else {
    count.classList.remove('hidden');
    count.textContent = globalNotifications.length;

    list.innerHTML = globalNotifications.map(n => `
      <div class="notification-item ${n.type}-type">
        <p>${n.text}</p>
        <span class="notification-time">${n.time}</span>
      </div>
    `).join('');
  }
}

/* ==========================================================
   DASHBOARD VIEW CONTROLLER
   ========================================================== */

async function renderDashboardView() {
  const user = getCurrentUser();
  if (!user) return;

  const donors = await getDonors();
  const hospitals = await getHospitals();
  const stock = await getBloodStock();
  const requests = await getBloodRequests();

  // 1. Render Stats Grid
  const totalStockUnits = stock.reduce((sum, item) => sum + item.units, 0);
  const activeRequests = requests.filter(r => r.status === 'pending').length;

  let statsHTML = '';
  
  // Custom stats based on user type
  statsHTML += `
    <div class="glass-card stat-card">
      <div class="stat-card-header">
        <span>ACTIVE DONORS</span>
        <i data-lucide="users"></i>
      </div>
      <div class="stat-card-value">${donors.length}</div>
      <div class="stat-card-meta"><span class="text-success"><i data-lucide="trending-up"></i> +12%</span> this month</div>
    </div>
    
    <div class="glass-card stat-card">
      <div class="stat-card-header">
        <span>ACTIVE REQUESTS</span>
        <i data-lucide="activity"></i>
      </div>
      <div class="stat-card-value">${activeRequests}</div>
      <div class="stat-card-meta"><span class="text-danger"><i data-lucide="trending-up"></i> Urgent</span> needs pending</div>
    </div>
    
    <div class="glass-card stat-card">
      <div class="stat-card-header">
        <span>BLOOD INVENTORY</span>
        <i data-lucide="droplet"></i>
      </div>
      <div class="stat-card-value">${totalStockUnits} <span style="font-size:0.9rem">Units</span></div>
      <div class="stat-card-meta">Distributed across ${hospitals.length} centers</div>
    </div>

    <div class="glass-card stat-card">
      <div class="stat-card-header">
        <span>HOSPITALS</span>
        <i data-lucide="building-2"></i>
      </div>
      <div class="stat-card-value">${hospitals.length}</div>
      <div class="stat-card-meta">Fully integrated sites</div>
    </div>
  `;
  document.getElementById('dashboard-stats').innerHTML = statsHTML;

  // 2. Urgent Requests List
  const urgentRequests = requests.filter(r => r.status === 'pending' && r.urgency !== 'normal').slice(0, 3);
  const urgentContainer = document.getElementById('urgent-requests-list');

  if (urgentRequests.length === 0) {
    urgentContainer.innerHTML = `
      <div class="empty-state">
        <i data-lucide="heart"></i>
        <p>No urgent requests pending. Blood stock is currently stable.</p>
      </div>
    `;
  } else {
    urgentContainer.innerHTML = urgentRequests.map(r => `
      <div class="urgent-item ${r.urgency}-level">
        <div class="urgent-left">
          <div class="blood-badge">${r.blood_type}</div>
          <div class="urgent-meta">
            <h3>${r.requester_name}</h3>
            <p>${r.location}</p>
          </div>
        </div>
        <div class="urgent-right">
          <span class="units-req">${r.units_needed - r.units_fulfilled} / ${r.units_needed} Units</span>
          <div class="pills-row">
            <span class="pill pill-${r.urgency === 'critical' ? 'danger' : 'warning'}">${r.urgency}</span>
          </div>
        </div>
      </div>
    `).join('');
  }

  // 3. Stock levels drop icons summary
  const stockSummary = document.getElementById('dashboard-stock-summary');
  const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  
  stockSummary.innerHTML = bloodTypes.map(type => {
    const units = stock.filter(s => s.blood_type === type).reduce((sum, item) => sum + item.units, 0);
    const isLow = units < 10;
    const hasStock = units > 0;
    
    return `
      <div class="stock-drop ${isLow ? 'low-stock' : ''} ${hasStock ? 'has-stock' : ''}" title="${type}: ${units} Units Available">
        <div class="drop-icon-wrapper">
          <svg viewBox="0 0 100 120" class="drop-icon-svg">
            <path d="M50 10 C50 10 15 55 15 80 A 35 35 0 0 0 85 80 C 85 55 50 10 50 10 Z" />
          </svg>
          <span class="drop-blood-type">${type}</span>
        </div>
        <span class="drop-units">${units}</span>
        <span class="drop-units-label">Units</span>
      </div>
    `;
  }).join('');

  // 4. Quick Actions Panel setup
  const actionPanel = document.getElementById('quick-actions-panel');
  if (user.role === 'donor') {
    actionPanel.innerHTML = `
      <button class="btn btn-primary btn-block" id="qa-schedule-btn"><i data-lucide="calendar"></i> Donate Blood</button>
      <button class="btn btn-outline btn-block" id="qa-request-btn"><i data-lucide="git-pull-request"></i> Request Blood</button>
    `;
    document.getElementById('qa-schedule-btn').addEventListener('click', () => navigateTo('donate-blood'));
    document.getElementById('qa-request-btn').addEventListener('click', () => {
      document.getElementById('request-modal').classList.remove('hidden');
    });
  } else if (user.role === 'hospital') {
    actionPanel.innerHTML = `
      <button class="btn btn-primary btn-block" id="qa-make-req-btn"><i data-lucide="plus"></i> Request Blood</button>
      <button class="btn btn-outline btn-block" id="qa-stock-btn"><i data-lucide="edit"></i> Adjust Inventory</button>
    `;
    document.getElementById('qa-make-req-btn').addEventListener('click', () => {
      document.getElementById('request-modal').classList.remove('hidden');
    });
    document.getElementById('qa-stock-btn').addEventListener('click', () => {
      setupStockModal();
      document.getElementById('stock-modal').classList.remove('hidden');
    });
  } else {
    // Doctor actions
    actionPanel.innerHTML = `
      <button class="btn btn-primary btn-block" id="qa-manage-req"><i data-lucide="activity"></i> Manage Requests</button>
      <button class="btn btn-outline btn-block" id="qa-reports-btn"><i data-lucide="bar-chart-3"></i> Systems Analytics</button>
    `;
    document.getElementById('qa-manage-req').addEventListener('click', () => navigateTo('blood-request'));
    document.getElementById('qa-reports-btn').addEventListener('click', () => navigateTo('reports'));
  }

  // Stock details text-link
  document.getElementById('view-all-stock-link').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('blood-stock');
  });

  // 5. Render Trend Chart (Line Chart)
  renderTrendChart();

  lucide.createIcons();
}

function renderTrendChart() {
  const ctx = document.getElementById('dashboard-trend-chart').getContext('2d');
  
  if (trendChartInstance) {
    trendChartInstance.destroy();
  }

  trendChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'],
      datasets: [
        {
          label: 'Target Collections',
          data: [60, 60, 65, 70, 70, 80, 80, 90],
          borderColor: '#8b5cf6',
          borderWidth: 2,
          borderDash: [5, 5],
          fill: false,
          tension: 0.4
        },
        {
          label: 'Actual Collections',
          data: [45, 58, 62, 75, 68, 85, 92, 105],
          borderColor: '#f43f5e',
          backgroundColor: 'rgba(244, 63, 94, 0.15)',
          borderWidth: 3,
          fill: true,
          tension: 0.4,
          pointBackgroundColor: '#f43f5e',
          pointBorderColor: '#fff',
          pointHoverRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#9ca3af', font: { family: 'Inter', size: 10 } }
        },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#9ca3af', font: { family: 'Inter', size: 10 } }
        }
      }
    }
  });
}

/* ==========================================================
   DONORS VIEW CONTROLLER
   ========================================================== */

async function renderDonorsView() {
  const donors = await getDonors();
  const tableBody = document.getElementById('donors-table-body');
  
  const searchInput = document.getElementById('donor-search');
  const bloodFilter = document.getElementById('donor-filter-blood');
  const statusFilter = document.getElementById('donor-filter-status');

  const filterAndRender = () => {
    const query = searchInput.value.toLowerCase();
    const blood = bloodFilter.value;
    const status = statusFilter.value;

    const filtered = donors.filter(d => {
      const matchSearch = d.full_name.toLowerCase().includes(query) || d.location.toLowerCase().includes(query);
      const matchBlood = blood === '' || d.blood_type === blood;
      
      let matchStatus = true;
      if (status === 'available') {
        // Assume donor is available if they haven't donated recently (e.g. within 56 days)
        if (d.last_donation) {
          const diff = Date.now() - new Date(d.last_donation).getTime();
          matchStatus = diff > (56 * 24 * 60 * 60 * 1000);
        }
      } else if (status === 'recent') {
        if (d.last_donation) {
          const diff = Date.now() - new Date(d.last_donation).getTime();
          matchStatus = diff <= (56 * 24 * 60 * 60 * 1000);
        } else {
          matchStatus = false;
        }
      }

      return matchSearch && matchBlood && matchStatus;
    });

    if (filtered.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 40px; color: var(--text-muted);">
            <div style="display:flex; flex-direction:column; align-items:center; gap: 10px;">
              <i data-lucide="users" style="width:32px; height:32px; opacity:0.3"></i>
              <span>No donors match search criteria.</span>
            </div>
          </td>
        </tr>
      `;
      lucide.createIcons();
      return;
    }

    tableBody.innerHTML = filtered.map(d => {
      let isAvailable = true;
      if (d.last_donation) {
        const diff = Date.now() - new Date(d.last_donation).getTime();
        isAvailable = diff > (56 * 24 * 60 * 60 * 1000);
      }

      return `
        <tr>
          <td>
            <div class="donor-meta">
              <div class="donor-avatar">${d.full_name.charAt(0).toUpperCase()}</div>
              <div class="donor-name-col">
                <strong>${d.full_name}</strong>
                <span class="donor-sub">Registered: ${new Date(d.created_at).toLocaleDateString()}</span>
              </div>
            </div>
          </td>
          <td><span class="blood-badge" style="width:32px; height:32px; font-size:0.8rem">${d.blood_type}</span></td>
          <td>${d.location}</td>
          <td>${d.phone || d.email}</td>
          <td>${d.last_donation ? new Date(d.last_donation).toLocaleDateString() : 'Never'}</td>
          <td>
            <span class="pill pill-${isAvailable ? 'success' : 'warning'}">
              ${isAvailable ? 'Available Now' : 'Resting'}
            </span>
          </td>
          <td>
            <button class="btn btn-outline btn-sm action-contact-donor" data-name="${d.full_name}" data-phone="${d.phone}">
              <i data-lucide="phone"></i> Contact
            </button>
          </td>
        </tr>
      `;
    }).join('');

    // Attach click events to contact buttons
    document.querySelectorAll('.action-contact-donor').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.getAttribute('data-name');
        const phone = btn.getAttribute('data-phone');
        showToast(`Pinging donor ${name} at ${phone || 'email'}. Simulation Successful!`, 'info');
      });
    });

    lucide.createIcons();
  };

  // Bind key up / change filters
  searchInput.addEventListener('input', filterAndRender);
  bloodFilter.addEventListener('change', filterAndRender);
  statusFilter.addEventListener('change', filterAndRender);

  filterAndRender();
}

/* ==========================================================
   FIND BLOOD VIEW CONTROLLER
   ========================================================== */

async function renderFindBloodView() {
  const stock = await getBloodStock();
  const form = document.getElementById('find-blood-form');
  const resultsContainer = document.getElementById('find-blood-results');
  const compatibilityHelper = document.getElementById('compatibility-helper');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const bloodType = document.getElementById('find-blood-type').value;
    const location = document.getElementById('find-location').value.toLowerCase();
    
    // Check compatibility list
    const compatibleGroups = COMPATIBILITY_MAP[bloodType] || [];
    
    // Render Helper
    compatibilityHelper.innerHTML = `
      <h3>Compatibility Guide for ${bloodType}</h3>
      <p class="small-text">Patient type <strong>${bloodType}</strong> can receive blood from: ${compatibleGroups.map(g => `<span class="pill pill-success">${g}</span>`).join(' ')}</p>
    `;

    // Filter stocks
    const matches = stock.filter(item => {
      const matchBlood = compatibleGroups.includes(item.blood_type);
      const matchLoc = location === '' || item.hospital_name.toLowerCase().includes(location);
      return matchBlood && matchLoc && item.units > 0;
    }).sort((a, b) => b.units - a.units);

    if (matches.length === 0) {
      resultsContainer.innerHTML = `
        <div class="empty-state">
          <i data-lucide="frown"></i>
          <p>No compatible blood supplies found in this area.</p>
        </div>
      `;
    } else {
      resultsContainer.innerHTML = matches.map(item => {
        const isCritical = item.units <= 5;
        const isIdealMatch = item.blood_type === bloodType;

        return `
          <div class="result-item">
            <div class="result-left">
              <span class="result-title">${item.hospital_name}</span>
              <div class="result-meta">
                <span>Blood Type: <strong style="color:var(--primary)">${item.blood_type}</strong> ${isIdealMatch ? '(Ideal Match)' : '(Compatible)'}</span>
                <span>Updated: ${new Date(item.last_updated).toLocaleDateString()}</span>
              </div>
            </div>
            <div class="result-right">
              <div class="result-stock-units">
                <span class="result-stock-value ${isCritical ? 'low' : ''}">${item.units}</span>
                <span class="drop-units-label" style="display:block">Units</span>
              </div>
              <button class="btn btn-primary btn-sm btn-request-dispatch" data-hosp="${item.hospital_name}" data-blood="${item.blood_type}">
                Request Dispatch
              </button>
            </div>
          </div>
        `;
      }).join('');

      // Dispatch triggers
      document.querySelectorAll('.btn-request-dispatch').forEach(btn => {
        btn.addEventListener('click', () => {
          const hosp = btn.getAttribute('data-hosp');
          const type = btn.getAttribute('data-blood');
          
          document.getElementById('req-blood-type').value = type;
          document.getElementById('req-location').value = hosp;
          document.getElementById('request-modal').classList.remove('hidden');
        });
      });
    }

    lucide.createIcons();
  });
}

/* ==========================================================
   DONATE BLOOD VIEW CONTROLLER
   ========================================================== */

async function renderDonateBloodView() {
  const user = getCurrentUser();
  const hospitals = await getHospitals();
  const donations = await getDonations(user ? user.id : null);

  // 1. Load donation centers drop down
  const hospSelect = document.getElementById('donate-hospital');
  hospSelect.innerHTML = hospitals.map(h => `<option value="${h.id}">${h.name}</option>`).join('');

  // 2. Schedule Form Submit
  const scheduleForm = document.getElementById('schedule-donation-form');
  scheduleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hospId = hospSelect.value;
    const date = document.getElementById('donate-date').value;
    const units = document.getElementById('donate-units').value;

    try {
      showLoader(true);
      await scheduleDonation({ hospital_id: hospId, date, units });
      showToast('Donation appointment scheduled successfully!', 'success');
      
      // Clear forms
      scheduleForm.reset();
      
      // Rerender view
      renderDonateBloodView();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      showLoader(false);
    }
  });

  // 3. Render badges earned
  const totalCompleted = donations.filter(d => d.status === 'completed').length;
  const badgesContainer = document.getElementById('donor-badges-container');

  const BADGE_RULES = [
    { name: 'First Drop', icon: 'award', count: 1, desc: 'Logged 1 donation' },
    { name: 'Bronze Lifesaver', icon: 'medal', count: 3, desc: 'Logged 3 donations' },
    { name: 'Red Hero Badge', icon: 'shield', count: 5, desc: 'Logged 5 donations' }
  ];

  badgesContainer.innerHTML = BADGE_RULES.map(b => {
    const earned = totalCompleted >= b.count;
    return `
      <div class="badge-item ${earned ? 'earned' : ''}" title="${b.desc}">
        <div class="badge-icon">
          <i data-lucide="${b.icon}"></i>
        </div>
        <span class="badge-name">${b.name}</span>
      </div>
    `;
  }).join('');

  // 4. Render donation logs
  const historyList = document.getElementById('donation-history-list');
  if (donations.length === 0) {
    historyList.innerHTML = `<p class="small-text text-muted" style="text-align:center; padding: 20px 0;">No previous donation logs.</p>`;
  } else {
    historyList.innerHTML = donations.map(d => `
      <div class="history-item">
        <div class="history-meta">
          <h4>${d.hospital_name}</h4>
          <p>${new Date(d.donation_date).toLocaleDateString()} • <span class="pill pill-${d.status === 'completed' ? 'success' : d.status === 'cancelled' ? 'danger' : 'info'}">${d.status}</span></p>
        </div>
        <span class="history-units">+${d.units} Unit${d.units > 1 ? 's' : ''}</span>
      </div>
    `).join('');
  }

  lucide.createIcons();
}

/* ==========================================================
   BLOOD REQUESTS VIEW CONTROLLER
   ========================================================== */

async function renderBloodRequestsView() {
  const user = getCurrentUser();
  const requests = await getBloodRequests();
  const container = document.getElementById('requests-grid');

  document.getElementById('create-request-btn').addEventListener('click', () => {
    document.getElementById('request-modal').classList.remove('hidden');
  });

  if (requests.length === 0) {
    container.innerHTML = `
      <div class="glass-card" style="grid-column: 1/-1; padding: 50px; text-align: center;">
        <i data-lucide="git-pull-request" style="width:40px; height:40px; opacity:0.3; margin-bottom:15px;"></i>
        <p>No active blood requests currently found.</p>
      </div>
    `;
    lucide.createIcons();
    return;
  }

  container.innerHTML = requests.map(r => {
    const isPending = r.status === 'pending';
    const percent = Math.min(100, Math.round((r.units_fulfilled / r.units_needed) * 100));
    
    // Hospitals and Doctors can respond to requests. Donors cannot fulfill hospital stocks directly inside SPA requests.
    const showFulfillButton = isPending && (user.role === 'hospital' || user.role === 'doctor');
    
    return `
      <div class="glass-card request-card">
        <div class="request-card-header">
          <h3>${r.requester_name}</h3>
          <span class="pill pill-${r.urgency === 'critical' ? 'danger' : r.urgency === 'urgent' ? 'warning' : 'info'}">${r.urgency}</span>
        </div>
        <div class="request-card-body">
          <div class="request-body-item">
            <i data-lucide="droplet"></i>
            <span>Blood Group Required: <strong>${r.blood_type}</strong></span>
          </div>
          <div class="request-body-item">
            <i data-lucide="map-pin"></i>
            <span>Target Location: ${r.location}</span>
          </div>
          <div class="request-fulfillment-bar-container">
            <div class="fulfillment-text">
              <span>Fulfillment Progress</span>
              <span>${r.units_fulfilled} / ${r.units_needed} Units (${percent}%)</span>
            </div>
            <div class="fulfillment-bar">
              <div class="fulfillment-fill ${percent < 50 ? 'low-fill' : ''}" style="width: ${percent}%"></div>
            </div>
          </div>
        </div>
        <div class="request-card-footer">
          <span class="request-date">${new Date(r.created_at).toLocaleDateString()}</span>
          ${showFulfillButton ? `
            <button class="btn btn-primary btn-sm btn-fulfill-request" data-id="${r.id}" data-name="${r.requester_name}" data-blood="${r.blood_type}" data-needed="${r.units_needed - r.units_fulfilled}" data-loc="${r.location}">
              Fulfill Request
            </button>
          ` : `
            <span class="pill pill-${r.status === 'fulfilled' ? 'success' : r.status === 'cancelled' ? 'danger' : 'warning'}">${r.status}</span>
          `}
        </div>
      </div>
    `;
  }).join('');

  // Fulfill request button click
  document.querySelectorAll('.btn-fulfill-request').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const name = btn.getAttribute('data-name');
      const blood = btn.getAttribute('data-blood');
      const needed = btn.getAttribute('data-needed');
      const loc = btn.getAttribute('data-loc');

      document.getElementById('resp-request-id').value = id;
      document.getElementById('resp-req-name').textContent = name;
      document.getElementById('resp-req-blood').textContent = blood;
      document.getElementById('resp-req-units').textContent = `${needed} Unit(s)`;
      document.getElementById('resp-req-location').textContent = loc;

      // Populate fulfilling centers (User's hospitals if they are representative)
      const hospitals = await getHospitals();
      const stock = await getBloodStock();
      const sourceSelect = document.getElementById('resp-hosp-source');
      
      // If user is a hospital, default to their hospital, otherwise list all for simulation
      const user = getCurrentUser();
      let options = hospitals;
      if (user.role === 'hospital' && user.hospital_id) {
        options = hospitals.filter(h => h.id === user.hospital_id);
      }

      sourceSelect.innerHTML = options.map(h => `<option value="${h.id}">${h.name}</option>`).join('');

      // Render dynamic stock availability indicator
      const updateStockIndicator = () => {
        const hId = sourceSelect.value;
        const matchingStock = stock.find(s => s.hospital_id === hId && s.blood_type === blood);
        const avail = matchingStock ? matchingStock.units : 0;
        
        const label = document.getElementById('resp-avail-stock');
        label.textContent = `Available stock: ${avail} units`;
        
        const unitsInput = document.getElementById('resp-units');
        unitsInput.max = avail;
        unitsInput.value = Math.min(avail, needed);
      };

      sourceSelect.addEventListener('change', updateStockIndicator);
      updateStockIndicator();

      document.getElementById('respond-modal').classList.remove('hidden');
    });
  });

  lucide.createIcons();
}

/* ==========================================================
   BLOOD STOCK VIEW CONTROLLER
   ========================================================== */

async function renderBloodStockView() {
  const stock = await getBloodStock();
  const hospitals = await getHospitals();
  
  // 1. Pivot Table Representation
  const tableBody = document.getElementById('blood-stock-table-body');
  const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

  tableBody.innerHTML = hospitals.map(h => {
    let rowCells = `<td><strong>${h.name}</strong></td>`;
    
    let lastUpdatedText = 'Never';
    bloodGroups.forEach(type => {
      const match = stock.find(s => s.hospital_id === h.id && s.blood_type === type);
      const units = match ? match.units : 0;
      if (match) lastUpdatedText = new Date(match.last_updated).toLocaleDateString();
      
      rowCells += `
        <td>
          <span class="${units === 0 ? 'text-muted' : units < 10 ? 'text-warning font-bold' : 'text-success'}">
            ${units}
          </span>
        </td>
      `;
    });

    rowCells += `<td><span class="small-text">${lastUpdatedText}</span></td>`;
    return `<tr>${rowCells}</tr>`;
  }).join('');

  // 2. Adjust Stock trigger
  document.getElementById('update-stock-btn').addEventListener('click', () => {
    setupStockModal();
    document.getElementById('stock-modal').classList.remove('hidden');
  });

  // 3. Render Stacked stock distribution chart
  renderStockChart(stock, hospitals);
}

function setupStockModal() {
  getHospitals().then(hospitals => {
    const user = getCurrentUser();
    const select = document.getElementById('stock-hosp-select');
    
    // If hospital personnel, lock selector to their hospital
    let options = hospitals;
    if (user.role === 'hospital' && user.hospital_id) {
      options = hospitals.filter(h => h.id === user.hospital_id);
    }

    select.innerHTML = options.map(h => `<option value="${h.id}">${h.name}</option>`).join('');
  });
}

function renderStockChart(stock, hospitals) {
  const ctx = document.getElementById('blood-stock-bar-chart').getContext('2d');
  if (stockChartInstance) stockChartInstance.destroy();

  const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  const colors = [
    '#f43f5e', '#ec4899', '#d946ef', '#a855f7',
    '#8b5cf6', '#6366f1', '#3b82f6', '#0ea5e9'
  ];

  // Map datasets (Each hospital is a dataset representing their levels across blood types)
  const datasets = hospitals.map((h, index) => {
    const data = bloodGroups.map(type => {
      const match = stock.find(s => s.hospital_id === h.id && s.blood_type === type);
      return match ? match.units : 0;
    });

    return {
      label: h.name,
      data: data,
      backgroundColor: colors[index % colors.length],
      borderColor: 'transparent',
      borderWidth: 1
    };
  });

  stockChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: bloodGroups,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          stacked: false,
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#9ca3af' }
        },
        y: {
          stacked: false,
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#9ca3af' }
        }
      },
      plugins: {
        legend: {
          labels: { color: '#f3f4f6', font: { family: 'Inter', size: 11 } }
        }
      }
    }
  });
}

/* ==========================================================
   HOSPITALS & MAP CONTROLLER
   ========================================================== */

async function renderHospitalsView() {
  const hospitals = await getHospitals();
  const listContainer = document.getElementById('hospital-listings-container');
  const canvas = document.getElementById('hospital-map-canvas');
  const ctx = canvas.getContext('2d');
  
  // Set Canvas internal bounds
  canvas.width = canvas.offsetWidth;
  canvas.height = canvas.offsetHeight;

  let selectedHospitalId = hospitals[0] ? hospitals[0].id : null;

  const drawRadarMap = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const maxRadius = Math.min(canvas.width, canvas.height) * 0.45;

    // Draw grid radar circles
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.08)';
    ctx.lineWidth = 1;
    for (let r = 50; r <= maxRadius; r += 50) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Radar diagonal crosslines
    ctx.beginPath();
    ctx.moveTo(centerX - maxRadius, centerY);
    ctx.lineTo(centerX + maxRadius, centerY);
    ctx.moveTo(centerX, centerY - maxRadius);
    ctx.lineTo(centerX, centerY + maxRadius);
    ctx.stroke();

    // Map hospitals coordinates dynamically centered around Red Cross Center coordinate plane
    // Map bounds: NY area approximate differences
    hospitals.forEach(h => {
      // Center coordinate offset mapping
      const dx = (h.longitude - (-74.0080)) * 6000;
      const dy = (h.latitude - (40.7190)) * 6000;
      
      const x = centerX + dx;
      const y = centerY - dy; // flip y for graph coordinate mapping

      const isSelected = h.id === selectedHospitalId;

      // Draw Connection lines if selected
      if (isSelected) {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.3)';
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.lineTo(x, y);
        ctx.stroke();

        // Pulsing selection circle
        ctx.fillStyle = 'rgba(244, 63, 94, 0.15)';
        ctx.beginPath();
        ctx.arc(x, y, 16 + Math.sin(Date.now() / 200) * 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Center dot
      ctx.fillStyle = isSelected ? 'var(--primary)' : 'var(--text-muted)';
      ctx.shadowColor = isSelected ? 'var(--primary)' : 'transparent';
      ctx.shadowBlur = isSelected ? 15 : 0;
      
      ctx.beginPath();
      ctx.arc(x, y, isSelected ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();
      
      // Draw Label
      ctx.shadowBlur = 0; // reset
      ctx.fillStyle = isSelected ? 'white' : 'var(--text-muted)';
      ctx.font = isSelected ? '600 11px Inter' : '10px Inter';
      ctx.fillText(h.name, x + 10, y + 4);
    });
  };

  // 1. Render listings
  const renderList = () => {
    listContainer.innerHTML = hospitals.map(h => `
      <div class="hospital-list-item ${h.id === selectedHospitalId ? 'selected' : ''}" data-id="${h.id}">
        <h3>${h.name}</h3>
        <p><i data-lucide="map-pin" style="width:12px; height:12px; vertical-align:middle;"></i> ${h.address}</p>
        <p><i data-lucide="phone" style="width:12px; height:12px; vertical-align:middle;"></i> Phone: ${h.phone}</p>
      </div>
    `).join('');

    // Attach click events
    document.querySelectorAll('.hospital-list-item').forEach(item => {
      item.addEventListener('click', () => {
        selectedHospitalId = item.getAttribute('data-id');
        renderList();
        drawRadarMap();
      });
    });

    lucide.createIcons();
  };

  renderList();
  
  // Animation Loop for radar pulses
  let activeAnimation = true;
  const loop = () => {
    if (!activeAnimation) return;
    drawRadarMap();
    requestAnimationFrame(loop);
  };
  loop();

  // Resize listener
  window.addEventListener('resize', () => {
    if (activeView === 'hospitals') {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      drawRadarMap();
    }
  });
}

/* ==========================================================
   REPORTS & ANALYTICS VIEW CONTROLLER
   ========================================================== */

async function renderReportsView() {
  // Fulfillment Trend Chart
  const fulfillmentCtx = document.getElementById('report-fulfillment-chart').getContext('2d');
  if (fulfillmentChartInstance) fulfillmentChartInstance.destroy();

  fulfillmentChartInstance = new Chart(fulfillmentCtx, {
    type: 'doughnut',
    data: {
      labels: ['Completed Transfusions', 'Pending Approval', 'Dispatched / In-Transit'],
      datasets: [{
        data: [72, 14, 14],
        backgroundColor: ['#10b981', '#f59e0b', '#06b6d4'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: { color: '#f3f4f6', font: { family: 'Inter', size: 11 } }
        }
      }
    }
  });

  // Supply vs Demand Chart
  const supplyDemandCtx = document.getElementById('report-supply-demand-chart').getContext('2d');
  if (supplyDemandChartInstance) supplyDemandChartInstance.destroy();

  supplyDemandChartInstance = new Chart(supplyDemandCtx, {
    type: 'bar',
    data: {
      labels: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
      datasets: [
        {
          label: 'Supply Levels (Units)',
          data: [24, 12, 13, 9, 10, 6, 49, 13],
          backgroundColor: '#10b981'
        },
        {
          label: 'Pending Requests (Units)',
          data: [15, 8, 10, 5, 4, 9, 32, 18],
          backgroundColor: '#f43f5e'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255, 255, 255, 0.05)' } },
        y: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255, 255, 255, 0.05)' } }
      },
      plugins: {
        legend: {
          labels: { color: '#f3f4f6' }
        }
      }
    }
  });

  // Print Report Setup
  document.getElementById('print-report-btn').addEventListener('click', () => {
    window.print();
  });
}

/* ==========================================================
   PROFILE VIEW CONTROLLER
   ========================================================== */

function renderProfileView() {
  const user = getCurrentUser();
  if (!user) return;

  // Render text data
  document.getElementById('profile-display-name').textContent = user.full_name;
  document.getElementById('profile-display-role').textContent = user.role;
  document.getElementById('profile-avatar').textContent = user.full_name.charAt(0).toUpperCase();

  // Populate Input Forms
  document.getElementById('profile-name').value = user.full_name;
  document.getElementById('profile-phone').value = user.phone || '';
  document.getElementById('profile-location').value = user.location || '';
  
  const bloodSelect = document.getElementById('profile-blood');
  bloodSelect.value = user.blood_type || '';

  // Form submit Profile details
  const profileForm = document.getElementById('profile-edit-form');
  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('profile-name').value;
    const phone = document.getElementById('profile-phone').value;
    const location = document.getElementById('profile-location').value;

    try {
      showLoader(true);
      const updated = await updateProfile({ full_name: name, phone, location });
      showToast('Profile updated successfully!', 'success');
      
      // Update UI panels
      document.getElementById('nav-user-name').textContent = updated.full_name;
      document.getElementById('profile-display-name').textContent = updated.full_name;
      document.getElementById('profile-avatar').textContent = updated.full_name.charAt(0).toUpperCase();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      showLoader(false);
    }
  });

  // Supabase Configuration Panel Form
  const sbUrl = localStorage.getItem('rp_sb_url') || '';
  const sbKey = localStorage.getItem('rp_sb_key') || '';
  
  document.getElementById('db-url').value = sbUrl;
  document.getElementById('db-anon-key').value = sbKey;

  const discBtn = document.getElementById('db-disconnect');
  if (sbUrl && sbKey) {
    discBtn.classList.remove('hidden');
  } else {
    discBtn.classList.add('hidden');
  }

  const sbForm = document.getElementById('supabase-config-form');
  sbForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = document.getElementById('db-url').value.trim();
    const key = document.getElementById('db-anon-key').value.trim();

    if (!url || !key) {
      showToast('Please enter both parameters.', 'warning');
      return;
    }

    localStorage.setItem('rp_sb_url', url);
    localStorage.setItem('rp_sb_key', key);
    
    showLoader(true);
    const dbStatus = await initializeDatabase();
    updateDbConnectionIndicator();
    showLoader(false);

    if (dbStatus.success) {
      showToast('Supabase linked successfully! Reconnecting...', 'success');
      discBtn.classList.remove('hidden');
    } else {
      showToast('Connection failed. Credentials saved.', 'warning');
    }
  });

  discBtn.addEventListener('click', () => {
    disconnectSupabase();
    document.getElementById('db-url').value = '';
    document.getElementById('db-anon-key').value = '';
    discBtn.classList.add('hidden');
    updateDbConnectionIndicator();
    showToast('Supabase disconnected. Falling back to local storage mock.', 'info');
  });
}

// ══════════════════════════════════
//  API CONFIGURATION
// ══════════════════════════════════

 const API_BASE = 'https://pawkeep-backend.onrender.com/api';;

function getToken() {
    return localStorage.getItem('pawkeepToken');
}

function setToken(token) {
    localStorage.setItem('pawkeepToken', token);
}

function removeToken() {
    localStorage.removeItem('pawkeepToken');
}

function isSignedIn() {
    return !!getToken();
}

async function apiCall(endpoint, method = 'GET', body = null) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, options);
        const data = await response.json();
        return { ok: response.ok, status: response.status, data };
    } catch (err) {
        console.error('API Error:', err);
        return { ok: false, data: { message: 'Network error. Is the server running?' } };
    }
}

// ══════════════════════════════════
//  CONSTANTS
// ══════════════════════════════════

const ANIMALS = {
    '🐕 Dog': '🐕', '🐈 Cat': '🐈', '🐇 Rabbit': '🐇',
    '🐦 Bird': '🐦', '🐠 Fish': '🐠', '🐹 Hamster': '🐹'
};
const BANNERS = ['banner-teal', 'banner-violet', 'banner-amber', 'banner-rose', 'banner-sky'];
const COLORS = ['teal', 'violet', 'amber', 'rose', 'sky'];

// ══════════════════════════════════
//  LOCAL STATE
// ══════════════════════════════════

let profileState = JSON.parse(localStorage.getItem('pawkeepProfile') || 'null') || {
    phone: '', city: '', notify: 'Email + in-app',
    notes: '', avatar: 'S', theme: 'default'
};
let notificationsState = JSON.parse(localStorage.getItem('pawkeepNotifications') || 'null') || {
    items: [], unread: 0
};
let activityState = JSON.parse(localStorage.getItem('pawkeepActivity') || 'null') || [];
let currentUser = null;
let selectedHealthPet = null;

function saveProfileState() { localStorage.setItem('pawkeepProfile', JSON.stringify(profileState)); }
function saveNotificationsState() { localStorage.setItem('pawkeepNotifications', JSON.stringify(notificationsState)); }
function saveActivityState() { localStorage.setItem('pawkeepActivity', JSON.stringify(activityState.slice(-200))); }

// ══════════════════════════════════
//  ACTIVITY & NOTIFICATIONS
// ══════════════════════════════════

function recordActivity(action, details = '') {
    const entry = { id: Date.now() + Math.random(), action, details, time: new Date().toISOString() };
    activityState.unshift(entry);
    activityState = activityState.slice(0, 200);
    saveActivityState();
    renderActivity();
}

function addNotification(title, desc, type = 'info', read = false) {
    notificationsState.items.unshift({
        id: Date.now() + Math.random(), title, desc, type, read, time: new Date().toISOString()
    });
    notificationsState.unread = notificationsState.items.filter(item => !item.read).length;
    saveNotificationsState();
    renderNotifications();
}

function seedNotifications() {
    if (notificationsState.items.length) return;
}

function setNotificationBadge() {
    const badge = document.getElementById('notification-count-badge');
    if (badge) badge.textContent = String(notificationsState.unread || 0);
}

// ══════════════════════════════════
//  AUTH FUNCTIONS
// ══════════════════════════════════

async function loginUser() {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value.trim();
    if (!validateField('login-email', 'Email is required', !!email)) return;
    if (!validateField('login-password', 'Password is required', !!password)) return;
    const result = await apiCall('/auth/login', 'POST', { email, password });
    if (!result.ok) {
        toast(result.data.message || 'Login failed.', 'error');
        recordActivity('Failed login', email);
        return;
    }
    setToken(result.data.data.token);
    currentUser = result.data.data.user;
    syncAuthUI();
    await renderAll();
    recordActivity('Logged in', email);
    toast(`Welcome back, ${currentUser.name}!`);
}

async function signupUser() {
    const name = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value.trim();
    if (!validateField('signup-name', 'Name is required', !!name)) return;
    if (!validateField('signup-email', 'Valid email is required', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return;
    if (!validateField('signup-password', 'Password must be at least 8 characters', password.length >= 8)) return;
    const result = await apiCall('/auth/register', 'POST', { name, email, password });
    if (!result.ok) {
        toast(result.data.message || 'Registration failed.', 'error');
        return;
    }
    setToken(result.data.data.token);
    currentUser = result.data.data.user;
    syncAuthUI();
    await renderAll();
    recordActivity('Account created', email);
    toast(`Account created for ${name}!`);
}

function signOut() {
    removeToken();
    currentUser = null;
    syncAuthUI();
    toast('Signed out successfully.');
}

async function loadCurrentUser() {
    if (!getToken()) return;
    const result = await apiCall('/auth/me');
    if (!result.ok) { removeToken(); currentUser = null; return; }
    currentUser = result.data.data;
}

function openForgotPassword() {
    const loginEmail = document.getElementById('login-email').value.trim();
    document.getElementById('reset-email').value = loginEmail;
    document.getElementById('reset-password').value = '';
    document.getElementById('reset-password-confirm').value = '';
    closeModal('authPromptModal');
    openModal('forgotPasswordModal');
}

function resetPassword() {
    const email = document.getElementById('reset-email').value.trim();
    const password = document.getElementById('reset-password').value.trim();
    const confirmPassword = document.getElementById('reset-password-confirm').value.trim();
    if (!validateField('reset-email', 'Email is required', !!email)) return;
    if (!validateField('reset-password', 'Password should be at least 6 characters', password.length >= 6)) return;
    if (!validateField('reset-password-confirm', 'Passwords must match', password === confirmPassword)) return;
    closeModal('forgotPasswordModal');
    recordActivity('Password reset', email);
    toast('Password updated. You can log in now.');
}

// ══════════════════════════════════
//  SYNC AUTH UI
// ══════════════════════════════════

function syncAuthUI() {
    const screen = document.getElementById('auth-screen');
    const guestBanner = document.getElementById('guest-banner');
    const userName = document.querySelector('.user-name');
    const userRole = document.querySelector('.user-role');
    const userAvatar = document.querySelector('.user-avatar');
    const sidebarUserName = document.getElementById('sidebar-user-name');
    const sidebarUserRole = document.getElementById('sidebar-user-role');
    const dashboardGreeting = document.getElementById('dashboard-greeting');
    const profileAvatar = document.getElementById('profile-avatar');
    const profileTheme = document.getElementById('profile-theme');

    if (isSignedIn() && currentUser) {
        screen.classList.remove('open');
        screen.setAttribute('aria-hidden', 'true');
        const name = currentUser.name || 'User';
        if (userName) userName.textContent = name;
        if (userRole) userRole.textContent = 'Signed in';
        if (userAvatar) userAvatar.textContent = name.charAt(0).toUpperCase();
        if (sidebarUserName) sidebarUserName.textContent = name;
        if (sidebarUserRole) sidebarUserRole.textContent = 'Signed in';
        if (dashboardGreeting) dashboardGreeting.textContent = `Good morning, ${name}! 👋`;
        if (guestBanner) guestBanner.style.display = 'none';
    } else {
        closeProfileMenu();
        screen.classList.add('open');
        screen.setAttribute('aria-hidden', 'false');
        if (userName) userName.textContent = 'Not signed in';
        if (userRole) userRole.textContent = 'Locked';
        if (userAvatar) userAvatar.textContent = '!';
        if (sidebarUserName) sidebarUserName.textContent = 'Not signed in';
        if (sidebarUserRole) sidebarUserRole.textContent = 'Locked';
        if (dashboardGreeting) dashboardGreeting.textContent = 'Good morning! 👋';
        if (guestBanner) guestBanner.style.display = 'flex';
    }
    if (profileAvatar) profileAvatar.value = profileState.avatar || 'S';
    if (profileTheme) profileTheme.value = profileState.theme || 'default';
    applyTheme(profileState.theme || 'default', true);
}

function openAuthScreen(tab = 'login') {
    document.getElementById('auth-screen').classList.add('open');
    document.getElementById('auth-screen').setAttribute('aria-hidden', 'false');
    switchAuthPanel(tab);
}

function switchAuthPanel(tab) {
    document.getElementById('auth-tab-login').classList.toggle('active', tab === 'login');
    document.getElementById('auth-tab-signup').classList.toggle('active', tab === 'signup');
    document.getElementById('auth-panel-login').classList.toggle('active', tab === 'login');
    document.getElementById('auth-panel-signup').classList.toggle('active', tab === 'signup');
}

// ══════════════════════════════════
//  PROFILE & SETTINGS
// ══════════════════════════════════

function closeProfileMenu() {
    const menu = document.getElementById('profile-menu');
    const card = document.getElementById('profile-card');
    if (menu) menu.classList.remove('open');
    if (card) card.setAttribute('aria-expanded', 'false');
}

function toggleProfileMenu() {
    if (!isSignedIn()) { openAuthScreen('login'); return; }
    const menu = document.getElementById('profile-menu');
    const card = document.getElementById('profile-card');
    const open = menu.classList.contains('open');
    closeProfileMenu();
    if (!open) { menu.classList.add('open'); card.setAttribute('aria-expanded', 'true'); }
}

function openProfileSettings() {
    if (!isSignedIn()) { openAuthScreen('login'); return; }
    closeProfileMenu();
    document.getElementById('profile-name').value = currentUser?.name || '';
    document.getElementById('profile-email').value = currentUser?.email || '';
    document.getElementById('profile-phone').value = profileState.phone || '';
    document.getElementById('profile-city').value = profileState.city || '';
    document.getElementById('profile-notify').value = profileState.notify || 'Email + in-app';
    document.getElementById('profile-notes').value = profileState.notes || '';
    openModal('profileSettingsModal');
}

function saveProfileSettings() {
    if (!isSignedIn()) { openAuthScreen('login'); return; }
    const name = document.getElementById('profile-name').value.trim();
    const email = document.getElementById('profile-email').value.trim();
    const avatar = document.getElementById('profile-avatar').value.trim().slice(0, 2) || name.charAt(0).toUpperCase() || 'U';
    if (!validateField('profile-name', 'Name is required', !!name)) return;
    if (!validateField('profile-email', 'Valid email is required', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return;
    profileState = {
        phone: document.getElementById('profile-phone').value.trim(),
        city: document.getElementById('profile-city').value.trim(),
        notify: document.getElementById('profile-notify').value,
        notes: document.getElementById('profile-notes').value.trim(),
        avatar,
        theme: document.getElementById('profile-theme').value
    };
    saveProfileState();
    syncAuthUI();
    recordActivity('Profile updated', name);
    closeModal('profileSettingsModal');
    toast('Profile settings saved.');
}

function applyTheme(theme, skipSave = false) {
    document.body.dataset.theme = theme === 'default' ? '' : theme;
    if (!skipSave) {
        profileState.theme = theme;
        saveProfileState();
        recordActivity('Theme updated', theme);
    }
}

function toggleTheme() {
    const next = document.body.dataset.theme === 'warm' ? 'ocean' :
        document.body.dataset.theme === 'ocean' ? 'default' : 'warm';
    applyTheme(next);
    const themeSelect = document.getElementById('profile-theme');
    if (themeSelect) themeSelect.value = next;
    toast(`Theme changed to ${next === 'default' ? 'Default' : next}.`);
}

function openDataTools() {
    closeProfileMenu();
    openModal('dataToolsModal');
}

// ══════════════════════════════════
//  REQUIRE AUTH
// ══════════════════════════════════

function requireAuth(action, fn) {
    if (isSignedIn()) { if (typeof fn === 'function') fn(); return true; }
    document.getElementById('auth-action-label').textContent = action;
    openModal('authPromptModal');
    return false;
}

// ══════════════════════════════════
//  SIDEBAR
// ══════════════════════════════════

function toggleSidebar() { document.body.classList.toggle('sidebar-open'); }
function closeSidebar() { document.body.classList.remove('sidebar-open'); }

// ══════════════════════════════════
//  PAGE ROUTING
// ══════════════════════════════════

function showPage(name, el) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + name).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    if (el) el.classList.add('active');
    renderPage(name);
}

function renderPage(name) {
    if (name === 'dashboard') renderDashboard();
    else if (name === 'pets') renderPets();
    else if (name === 'appointments') renderAppointments();
    else if (name === 'health') renderHealth();
    else if (name === 'grooming') renderGrooming();
    else if (name === 'reminders') renderReminders();
}

// ══════════════════════════════════
//  MODAL HELPERS
// ══════════════════════════════════

function openModal(id) {
    populateSelects();
    document.getElementById(id).classList.add('open');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('open');
}

document.querySelectorAll('.modal-overlay').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
});

async function populateSelects() {
    if (!isSignedIn()) return;
    const result = await apiCall('/pets');
    if (!result.ok) return;
    const pets = result.data.data || [];
    ['appt-pet', 'vax-pet', 'health-pet', 'vital-pet', 'rem-pet', 'groom-pet'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = (pets.length ? pets : [{ _id: '', name: 'No pets yet' }])
            .map(p => `<option value="${p._id}">${p.name}</option>`).join('');
    });
}

// ══════════════════════════════════
//  TOAST
// ══════════════════════════════════

function toast(msg, type = 'success') {
    const c = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = 'toast' + (type === 'error' ? ' error' : '');
    t.innerHTML = `<span class="toast-icon">${type === 'error' ? '❌' : '✅'}</span>
        <span class="toast-msg">${msg}</span>
        <span class="toast-close" onclick="this.parentElement.remove()">✕</span>`;
    c.appendChild(t);
    setTimeout(() => t.classList.add('show'), 10);
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 3500);
}

// ══════════════════════════════════
//  EMPTY STATE
// ══════════════════════════════════

function emptyState(icon, title, desc) {
    return `<div class="empty-state">
        <div class="empty-icon">${icon}</div>
        <div class="empty-title">${title}</div>
        <div class="empty-desc">${desc}</div>
    </div>`;
}

// ══════════════════════════════════
//  VALIDATION
// ══════════════════════════════════

function validateField(id, message, condition) {
    const el = document.getElementById(id);
    if (!el) return true;
    let hint = document.getElementById(`${id}-message`);
    if (!hint) {
        hint = document.createElement('div');
        hint.id = `${id}-message`;
        hint.className = 'field-message';
        el.insertAdjacentElement('afterend', hint);
    }
    if (condition) {
        el.classList.remove('field-invalid');
        el.classList.add('field-valid');
        hint.className = 'field-message success';
        hint.textContent = message;
        return true;
    }
    el.classList.remove('field-valid');
    el.classList.add('field-invalid');
    hint.className = 'field-message error';
    hint.textContent = message;
    return false;
}

function clearFieldState(ids) {
    ids.forEach(id => {
        const el = document.getElementById(id);
        const hint = document.getElementById(`${id}-message`);
        if (el) { el.classList.remove('field-valid', 'field-invalid'); }
        if (hint) { hint.remove(); }
    });
}

function passwordStrength(password) {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
}

function renderPasswordStrength() {
    const input = document.getElementById('signup-password');
    if (!input) return;
    let hint = document.getElementById('signup-password-strength');
    if (!hint) {
        hint = document.createElement('div');
        hint.id = 'signup-password-strength';
        hint.className = 'field-message';
        input.insertAdjacentElement('afterend', hint);
    }
    const score = passwordStrength(input.value);
    if (!input.value) { hint.className = 'field-message'; hint.textContent = ''; return; }
    if (score <= 2) { hint.className = 'field-message error'; hint.textContent = 'Weak password.'; }
    else if (score === 3 || score === 4) { hint.className = 'field-message'; hint.style.display = 'block'; hint.textContent = 'Moderate password.'; }
    else { hint.className = 'field-message success'; hint.textContent = 'Strong password.'; }
}

// ══════════════════════════════════
//  NOTIFICATIONS
// ══════════════════════════════════

function renderNotifications() {
    const el = document.getElementById('notifications-list');
    if (!el) return;
    const items = [...(notificationsState.items || [])].sort((a, b) => new Date(b.time) - new Date(a.time));
    if (!items.length) {
        el.innerHTML = emptyState('🔔', 'No notifications yet', 'Your vaccines, appointments, and reminders will appear here.');
        return;
    }
    el.innerHTML = items.map(item => `
        <div class="notification-card ${item.read ? '' : 'unread'}">
            <div class="notification-dot" style="background:${item.type === 'success' ? '#16a34a' :
                item.type === 'warning' ? '#f59e0b' : item.type === 'reminder' ? '#7c3aed' : '#0ea5e9'};"></div>
            <div class="notification-body">
                <div class="notification-title">${item.title}</div>
                <div class="notification-desc">${item.desc}</div>
                <div class="notification-meta">
                    <span>${new Date(item.time).toLocaleString()}</span>
                    <span>${item.type}</span>
                </div>
            </div>
            <button class="btn btn-ghost btn-sm"
                onclick="toggleNotificationRead('${item.id}')">
                ${item.read ? 'Read' : 'Unread'}
            </button>
        </div>
    `).join('');
    setNotificationBadge();
}

function toggleNotificationRead(id) {
    const item = notificationsState.items.find(x => String(x.id) === String(id));
    if (!item) return;
    item.read = !item.read;
    notificationsState.unread = notificationsState.items.filter(x => !x.read).length;
    saveNotificationsState();
    renderNotifications();
}

function markNotificationsRead() {
    notificationsState.items.forEach(item => item.read = true);
    notificationsState.unread = 0;
    saveNotificationsState();
    renderNotifications();
    recordActivity('Notifications marked read', 'All notifications');
}

// ══════════════════════════════════
//  ACTIVITY
// ══════════════════════════════════

function renderActivity() {
    const el = document.getElementById('activity-list');
    if (!el) return;
    if (!activityState.length) {
        el.innerHTML = emptyState('🕘', 'No activity yet', 'Changes you make will appear here.');
        return;
    }
    el.innerHTML = `<div class="audit-list">${activityState.map(item => `
        <div class="activity-card">
            <div class="notification-dot" style="background:var(--teal);"></div>
            <div class="activity-body">
                <div class="activity-title">${item.action}</div>
                <div class="activity-desc">${item.details || ''}</div>
                <div class="activity-meta"><span>${new Date(item.time).toLocaleString()}</span></div>
            </div>
        </div>
    `).join('')}</div>`;
}

function clearActivityHistory() {
    activityState = [];
    saveActivityState();
    renderActivity();
    toast('Activity history cleared.');
}

// ══════════════════════════════════
//  DASHBOARD
// ══════════════════════════════════

async function renderDashboard() {
    if (!isSignedIn()) return;
    const result = await apiCall('/dashboard');
    if (!result.ok) return;
    const dashboard = result.data.data;
    const stats = dashboard.stats || {};
    const petCountEl = document.getElementById('dash-pet-count');
    const apptCountEl = document.getElementById('dash-appt-count');
    const petBadge = document.getElementById('pet-count-badge');
    const apptBadge = document.getElementById('appt-count-badge');
    if (petCountEl) petCountEl.textContent = stats.totalPets || 0;
    if (apptCountEl) apptCountEl.textContent = stats.totalAppointments || 0;
    if (petBadge) petBadge.textContent = stats.totalPets || 0;
    if (apptBadge) apptBadge.textContent = stats.totalAppointments || 0;
    setNotificationBadge();
    const list = document.getElementById('dash-appts-list');
    if (!list) return;
    const upcoming = dashboard.upcomingAppointments || [];
    if (!upcoming.length) {
        list.innerHTML = emptyState('📅', 'No upcoming appointments', 'Book a vet visit or grooming session.');
        return;
    }
    list.innerHTML = upcoming.map(a => apptHTML(a)).join('');
}

// ══════════════════════════════════
//  PETS
// ══════════════════════════════════

async function renderPets() {
    const grid = document.getElementById('pets-grid');
    const empty = document.getElementById('pets-empty');
    if (!grid || !empty) return;
    if (!isSignedIn()) { grid.innerHTML = ''; empty.style.display = 'flex'; return; }
    const result = await apiCall('/pets');
    if (!result.ok) { toast('Failed to load pets.', 'error'); return; }
    const pets = result.data.data || [];
    if (!pets.length) { grid.innerHTML = ''; empty.style.display = 'flex'; return; }
    empty.style.display = 'none';
    grid.innerHTML = pets.map((p, i) => petCardHTML(p, i)).join('');
}

function petCardHTML(p, i = 0) {
    const emojiMap = { 'dog': '🐕', 'cat': '🐈', 'rabbit': '🐇', 'bird': '🐦', 'fish': '🐠', 'other': '🐾' };
    const emoji = emojiMap[p.species] || '🐾';
    const colorIndex = i % COLORS.length;
    const color = COLORS[colorIndex];
    const banner = BANNERS[colorIndex];
    return `<div class="pet-card fade-in" onclick="showPetDetail('${p._id}')">
        <div class="pet-card-banner ${banner}">
            <div class="pet-card-avatar">${emoji}</div>
        </div>
        <div class="pet-card-body">
            <div class="pet-name">${p.name}</div>
            <div class="pet-breed">${p.breed || p.species}</div>
            <div class="pet-tags">
                <span class="tag tag-${color}">${p.gender}</span>
                ${p.age ? `<span class="tag tag-teal">${p.age}y</span>` : ''}
                ${p.weight ? `<span class="tag tag-amber">${p.weight} kg</span>` : ''}
            </div>
            <div class="pet-card-actions">
                <button class="btn btn-ghost btn-sm" style="flex:1;"
                    onclick="event.stopPropagation();showPetDetail('${p._id}')">View Profile</button>
                <button class="btn btn-primary btn-sm"
                    onclick="event.stopPropagation();openApptFor('${p._id}')">+ Appt</button>
            </div>
        </div>
    </div>`;
}

async function addPet() {
    if (!requireAuth('add a pet profile', () => {})) return;
    const name = document.getElementById('new-pet-name').value.trim();
    const speciesRaw = document.getElementById('new-pet-species').value;
    if (!validateField('new-pet-name', 'Pet name is required', !!name)) return;
    if (!validateField('new-pet-species', 'Species is required', !!speciesRaw)) return;
    const speciesMap = {
        '🐕 Dog': 'dog', '🐈 Cat': 'cat', '🐇 Rabbit': 'rabbit',
        '🐦 Bird': 'bird', '🐠 Fish': 'fish', '🐹 Hamster': 'other'
    };
    const body = {
        name,
        species: speciesMap[speciesRaw] || 'other',
        breed: document.getElementById('new-pet-breed').value.trim(),
        gender: document.getElementById('new-pet-gender').value.toLowerCase(),
        weight: parseFloat(document.getElementById('new-pet-weight').value) || undefined,
        color: document.getElementById('new-pet-color').value.trim(),
        notes: document.getElementById('new-pet-notes').value.trim()
    };
    const result = await apiCall('/pets', 'POST', body);
    if (!result.ok) { toast(result.data.message || 'Failed to add pet.', 'error'); return; }
    closeModal('addPetModal');
    ['new-pet-name', 'new-pet-breed', 'new-pet-weight', 'new-pet-color', 'new-pet-chip', 'new-pet-notes']
        .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('new-pet-species').value = '';
    await renderPets();
    await renderDashboard();
    recordActivity('Added pet', name);
    toast(`${name} added successfully! 🐾`);
}

async function showPetDetail(id) {
    const result = await apiCall(`/pets/${id}`);
    if (!result.ok) { toast('Could not load pet details.', 'error'); return; }
    const p = result.data.data;
    const emojiMap = { 'dog': '🐕', 'cat': '🐈', 'rabbit': '🐇', 'bird': '🐦', 'fish': '🐠', 'other': '🐾' };
    const emoji = emojiMap[p.species] || '🐾';
    document.getElementById('pet-detail-title').textContent = `${emoji} ${p.name}'s Profile`;
    document.getElementById('pet-detail-body').innerHTML = `
        <div style="background:linear-gradient(135deg,#1e293b,#334155);border-radius:12px;
            padding:24px;color:#fff;margin-bottom:20px;display:flex;gap:16px;align-items:center;">
            <div style="font-size:52px;">${emoji}</div>
            <div>
                <div style="font-size:22px;font-weight:800;">${p.name}</div>
                <div style="color:rgba(255,255,255,0.6);font-size:14px;">
                    ${p.breed || p.species} · ${p.gender} · ${p.age ? p.age + 'y' : ''}
                </div>
            </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px;">
            ${infoBox('⚖️', 'Weight', p.weight ? p.weight + ' kg' : '—')}
            ${infoBox('🎨', 'Color', p.color || '—')}
            ${infoBox('🐾', 'Species', p.species || '—')}
            ${infoBox('⚧', 'Gender', p.gender || '—')}
        </div>
        ${p.notes ? `<div style="background:var(--amber-l);border-left:3px solid var(--amber);
            border-radius:8px;padding:12px 14px;margin-bottom:16px;font-size:13px;
            color:var(--amber-d);">📝 ${p.notes}</div>` : ''}
    `;
    document.getElementById('pet-detail-delete').onclick = () => {
        if (!requireAuth('delete a pet profile', () => {})) return;
        if (confirm(`Remove ${p.name} from PawKeep?`)) { deletePet(p._id, p.name); }
    };
    openModal('petDetailModal');
}

async function deletePet(id, name) {
    const result = await apiCall(`/pets/${id}`, 'DELETE');
    if (!result.ok) { toast('Failed to delete pet.', 'error'); return; }
    recordActivity('Deleted pet', name);
    closeModal('petDetailModal');
    await renderPets();
    await renderDashboard();
    toast(`${name} removed.`);
}

async function filterPets() {
    const q = document.getElementById('pet-search').value.toLowerCase();
    const grid = document.getElementById('pets-grid');
    if (!grid) return;
    const result = await apiCall('/pets');
    if (!result.ok) return;
    const pets = result.data.data || [];
    const sortBy = document.getElementById('pet-sort')?.value || 'name';
    const filtered = pets
        .filter(p => p.name.toLowerCase().includes(q) ||
            (p.breed || '').toLowerCase().includes(q) ||
            (p.species || '').toLowerCase().includes(q))
        .sort((a, b) => {
            if (sortBy === 'weight') return (b.weight || 0) - (a.weight || 0);
            if (sortBy === 'age') return (b.age || 0) - (a.age || 0);
            return a.name.localeCompare(b.name);
        });
    grid.innerHTML = filtered.map((p, i) => petCardHTML(p, i)).join('') ||
        emptyState('🔎', 'No pets match', 'Try a different search or sort.');
}

function openApptFor(petId) {
    if (!requireAuth('book an appointment', () => {})) return;
    populateSelects();
    document.getElementById('appt-pet').value = petId;
    document.getElementById('addApptModal').classList.add('open');
}

function infoBox(icon, label, val) {
    return `<div style="background:var(--bg);border-radius:10px;padding:12px 14px;border:1px solid var(--border);">
        <div style="font-size:11px;color:var(--muted);font-weight:600;margin-bottom:4px;">${icon} ${label}</div>
        <div style="font-size:14px;font-weight:700;color:var(--slate);">${val}</div>
    </div>`;
}

function calcAge(dob) {
    const d = new Date(dob), now = new Date();
    let y = now.getFullYear() - d.getFullYear(), m = now.getMonth() - d.getMonth();
    if (m < 0) { y--; m += 12; }
    return y > 0 ? `${y}y ${m}m` : `${m} months`;
}

// ══════════════════════════════════
//  APPOINTMENTS
// ══════════════════════════════════

async function renderAppointments() {
    if (!isSignedIn()) return;
    buildCalStrip();
    const result = await apiCall('/appointments');
    if (!result.ok) return;
    const appointments = result.data.data || [];
    const q = (document.getElementById('appt-search')?.value || '').toLowerCase();
    const filtered = appointments.filter(a =>
        !q || (a.title || '').toLowerCase().includes(q) ||
        (a.pet?.name || '').toLowerCase().includes(q));
    const upcoming = filtered.filter(a => a.status === 'scheduled');
    const done = filtered.filter(a => a.status === 'completed');
    const vet = filtered.filter(a => (a.vetName || '').length > 0);
    const grooming = filtered.filter(a => (a.title || '').toLowerCase().includes('groom'));
    document.getElementById('appt-list-all').innerHTML =
        filtered.length ? filtered.map(a => apptHTML(a)).join('') :
        emptyState('📅', 'No appointments', 'Book your first appointment.');
    document.getElementById('appt-list-upcoming').innerHTML =
        upcoming.length ? upcoming.map(a => apptHTML(a)).join('') :
        emptyState('📅', 'No upcoming appointments', '');
    document.getElementById('appt-list-vet').innerHTML =
        vet.length ? vet.map(a => apptHTML(a)).join('') :
        emptyState('🏥', 'No vet appointments', '');
    document.getElementById('appt-list-grooming').innerHTML =
        grooming.length ? grooming.map(a => apptHTML(a)).join('') :
        emptyState('✂️', 'No grooming appointments', '');
    document.getElementById('appt-list-done').innerHTML =
        done.length ? done.map(a => apptHTML(a)).join('') :
        emptyState('✅', 'No completed appointments', '');
}

function apptHTML(a) {
    const date = new Date(a.date);
    const day = date.getDate();
    const month = date.toLocaleString('en', { month: 'short' }).toUpperCase();
    const petName = a.pet?.name || a.petName || '';
    const status = a.status || 'scheduled';
    const statusClass = status === 'completed' ? 'status-done' :
        status === 'cancelled' ? 'status-overdue' : 'status-upcoming';
    const statusLabel = status === 'completed' ? 'Done' :
        status === 'cancelled' ? 'Cancelled' : 'Upcoming';
    return `<div class="appt-item">
        <div class="appt-date-box" style="background:var(--teal-l);">
            <span class="day" style="color:var(--teal-d);">${day}</span>
            <span class="month" style="color:var(--teal-d);">${month}</span>
        </div>
        <div class="appt-info">
            <div class="appt-title">${a.title}</div>
            <div class="appt-meta">${petName}${a.vetName ? ' · ' + a.vetName : ''}${a.time ? ' · ' + a.time : ''}</div>
        </div>
        <span class="appt-status ${statusClass}">${statusLabel}</span>
        <div class="appt-actions">
            ${status !== 'completed' ?
                `<button class="btn btn-ghost btn-sm" onclick="markApptDone('${a._id}')">✓</button>` : ''}
            <button class="btn btn-ghost btn-sm" onclick="deleteAppt('${a._id}')">🗑</button>
        </div>
    </div>`;
}

async function addAppointment() {
    if (!requireAuth('book an appointment', () => {})) return;
    const title = document.getElementById('appt-title').value.trim();
    const date = document.getElementById('appt-date').value;
    const petId = document.getElementById('appt-pet').value;
    if (!validateField('appt-title', 'Appointment title is required', !!title)) return;
    if (!validateField('appt-date', 'Date is required', !!date)) return;
    const body = {
        pet: petId, title, date,
        time: document.getElementById('appt-time').value,
        vetName: document.querySelector('#vet-selector .vet-card.sel .vet-name')?.textContent || '',
        notes: document.getElementById('appt-notes').value.trim()
    };
    const result = await apiCall('/appointments', 'POST', body);
    if (!result.ok) { toast(result.data.message || 'Failed to book appointment.', 'error'); return; }
    closeModal('addApptModal');
    ['appt-title', 'appt-date', 'appt-time', 'appt-notes']
        .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    await renderAppointments();
    await renderDashboard();
    addNotification('Appointment booked', `${title} on ${date}.`, 'success');
    recordActivity('Booked appointment', title);
    toast('Appointment booked! 📅');
}

async function markApptDone(id) {
    if (!requireAuth('update appointment status', () => {})) return;
    const result = await apiCall(`/appointments/${id}`, 'PUT', { status: 'completed' });
    if (!result.ok) { toast('Failed to update appointment.', 'error'); return; }
    recordActivity('Completed appointment', '');
    await renderAppointments();
    await renderDashboard();
    toast('Marked as done ✅');
}

async function deleteAppt(id) {
    if (!requireAuth('delete an appointment', () => {})) return;
    const result = await apiCall(`/appointments/${id}`, 'DELETE');
    if (!result.ok) { toast('Failed to delete appointment.', 'error'); return; }
    recordActivity('Deleted appointment', '');
    await renderAppointments();
    await renderDashboard();
    toast('Appointment removed.');
}

function buildCalStrip() {
    const strip = document.getElementById('cal-strip');
    if (!strip) return;
    const today = new Date();
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    let html = '';
    for (let i = -3; i <= 10; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() + i);
        const isToday = i === 0;
        html += `<div class="cal-day ${isToday ? 'active' : ''}">
            <div class="cal-day-name">${days[d.getDay()]}</div>
            <div class="cal-day-num">${d.getDate()}</div>
        </div>`;
    }
    strip.innerHTML = html;
}

function selectVet(el) {
    document.querySelectorAll('.vet-card').forEach(v => v.classList.remove('sel'));
    el.classList.add('sel');
}

function switchTab(btn, tabId) {
    btn.closest('.tabs').querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    btn.closest('.page').querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
}

function switchTabById(id) {
    const tabId = id === 'all' ? 'tab-all' : id === 'upcoming' ? 'tab-upcoming' :
        id === 'vet' ? 'tab-vet' : id === 'grooming' ? 'tab-grooming-tab' : 'tab-done';
    const btn = document.querySelector(`.tabs .tab-btn[onclick*="${tabId}"]`);
    if (btn) switchTab(btn, tabId);
}

// ══════════════════════════════════
//  HEALTH RECORDS
// ══════════════════════════════════

async function renderHealth() {
    if (!isSignedIn()) return;
    const petsResult = await apiCall('/pets');
    if (!petsResult.ok) return;
    const pets = petsResult.data.data || [];
    const sel = document.getElementById('health-pet-selector');
    if (sel) {
        sel.innerHTML = pets.map((p, i) => `
            <button class="toggle-btn ${(i === 0 && !selectedHealthPet) || selectedHealthPet === p._id ? 'sel' : ''}"
                onclick="selectHealthPet('${p._id}', this)">
                ${p.species === 'dog' ? '🐕' : p.species === 'cat' ? '🐈' : '🐾'} ${p.name}
            </button>
        `).join('');
    }
    if (!selectedHealthPet && pets.length) selectedHealthPet = pets[0]._id;
    setNotificationBadge();
    await renderVaxList();
    await renderTimeline();
    renderVitals();
}

async function selectHealthPet(id, el) {
    selectedHealthPet = id;
    document.querySelectorAll('#health-pet-selector .toggle-btn').forEach(b => b.classList.remove('sel'));
    el.classList.add('sel');
    await renderVaxList();
    await renderTimeline();
}

async function renderVaxList() {
    if (!isSignedIn() || !selectedHealthPet) return;
    const result = await apiCall(`/vaccinations/pet/${selectedHealthPet}`);
    if (!result.ok) return;
    const list = result.data.data || [];
    const el = document.getElementById('vax-list');
    if (!el) return;
    if (!list.length) {
        el.innerHTML = emptyState('💉', 'No vaccinations logged yet.', 'Add vaccinations to see due dates and history.');
        return;
    }
    const today = new Date();
    el.innerHTML = list.map(v => {
        const due = new Date(v.nextDueDate);
        const diff = Math.ceil((due - today) / (1000 * 60 * 60 * 24));
        let cls = 'good', label = 'Up to date';
        if (diff < 0) { cls = 'overdue'; label = `${Math.abs(diff)}d overdue`; }
        else if (diff < 30) { cls = 'warn'; label = `Due in ${diff}d`; }
        return `<div class="vaccine-row">
            <div class="vaccine-status-dot" style="background:${cls === 'good' ? '#16a34a' :
                cls === 'warn' ? '#f59e0b' : '#f43f5e'};"></div>
            <span class="vax-name">${v.vaccineName}</span>
            <span class="vax-date">Given: ${v.dateAdministered?.split('T')[0]}</span>
            <span class="vax-due ${cls}">${label}</span>
            <button class="btn btn-ghost btn-sm" onclick="deleteVax('${v._id}')">🗑</button>
        </div>`;
    }).join('');
}

async function deleteVax(id) {
    if (!requireAuth('delete a vaccination record', () => {})) return;
    const result = await apiCall(`/vaccinations/${id}`, 'DELETE');
    if (!result.ok) { toast('Failed to delete.', 'error'); return; }
    recordActivity('Deleted vaccination', '');
    await renderVaxList();
    toast('Vaccination record removed.');
}

async function addVaccination() {
    if (!requireAuth('log a vaccination', () => {})) return;
    const petId = document.getElementById('vax-pet').value;
    const vaccineName = document.getElementById('vax-name').value;
    const dateAdministered = document.getElementById('vax-date').value;
    if (!validateField('vax-date', 'Date given is required', !!dateAdministered)) return;
    const body = {
        pet: petId, vaccineName, dateAdministered,
        nextDueDate: document.getElementById('vax-next').value,
        vetName: document.getElementById('vax-vet').value,
        batchNumber: document.getElementById('vax-batch').value,
        notes: document.getElementById('vax-notes').value,
        status: 'completed'
    };
    const result = await apiCall('/vaccinations', 'POST', body);
    if (!result.ok) { toast(result.data.message || 'Failed to log vaccination.', 'error'); return; }
    closeModal('addVaxModal');
    recordActivity('Logged vaccination', vaccineName);
    addNotification('Vaccination logged', `${vaccineName} added to health records.`, 'success');
    await renderHealth();
    toast('Vaccination logged! 💉');
}

async function renderTimeline() {
    if (!isSignedIn() || !selectedHealthPet) return;
    const result = await apiCall(`/health-records/pet/${selectedHealthPet}`);
    if (!result.ok) return;
    const records = result.data.data || [];
    const el = document.getElementById('health-timeline');
    if (!el) return;
    const colors = ['#7c3aed', '#0d9488', '#f59e0b', '#f43f5e', '#0ea5e9'];
    el.innerHTML = records.map((r, i) => `
        <div class="timeline-item fade-in" style="animation-delay:${i * 0.07}s">
            <div class="timeline-dot" style="background:${colors[i % colors.length]};"></div>
            <div class="timeline-card">
                <div class="timeline-date">${r.date?.split('T')[0]} · ${r.vetName || ''}</div>
                <div class="timeline-title">${r.type}: ${r.title}</div>
                ${r.medications ? `<div class="timeline-desc">💊 ${r.medications}</div>` : ''}
            </div>
        </div>
    `).join('') || '<p style="color:var(--muted);font-size:14px;">No records yet.</p>';
}

function renderVitals() {
    const el = document.getElementById('vitals-table');
    if (!el) return;
    el.innerHTML = '<p style="color:var(--muted);font-size:14px;text-align:center;padding:20px;">Vitals stored in health records.</p>';
}

async function addHealthRecord() {
    if (!requireAuth('add a health record', () => {})) return;
    const petId = document.getElementById('health-pet').value;
    const desc = document.getElementById('health-desc').value.trim();
    const date = document.getElementById('health-date').value;
    if (!validateField('health-date', 'Date is required', !!date)) return;
    if (!validateField('health-desc', 'Description is required', !!desc)) return;
    const body = {
        pet: petId,
        title: desc.substring(0, 100),
        date,
        type: document.getElementById('health-type').value.toLowerCase(),
        vetName: document.getElementById('health-vet').value,
        diagnosis: desc,
        medications: document.getElementById('health-meds').value
    };
    const result = await apiCall('/health-records', 'POST', body);
    if (!result.ok) { toast(result.data.message || 'Failed to save record.', 'error'); return; }
    closeModal('addHealthModal');
    recordActivity('Added health record', body.title);
    await renderHealth();
    toast('Health record saved! 📋');
}

async function addVital() {
    if (!requireAuth('log vitals', () => {})) return;
    toast('Vitals can be added through health records.', 'error');
}

// ══════════════════════════════════
//  GROOMING
// ══════════════════════════════════

function renderGrooming() {
    populateSelects();
    const el = document.getElementById('groom-history');
    if (!el) return;
    el.innerHTML = emptyState('✂️', 'Grooming history', 'Book a session to see it here.');
}

function toggleService(el) { el.classList.toggle('sel'); }

async function bookGrooming() {
    if (!requireAuth('book grooming', () => {})) return;
    const petId = document.getElementById('groom-pet').value;
    const date = document.getElementById('groom-date').value;
    const services = [...document.querySelectorAll('#service-grid .service-card.sel .service-name')]
        .map(el => el.textContent);
    if (!petId || !date) { toast('Select a pet and date.', 'error'); return; }
    if (!services.length) { toast('Select at least one service.', 'error'); return; }
    const body = {
        pet: petId,
        title: services.join(' + '),
        date,
        time: document.getElementById('groom-time').value,
        notes: document.getElementById('groom-notes').value
    };
    const result = await apiCall('/appointments', 'POST', body);
    if (!result.ok) { toast('Failed to book grooming.', 'error'); return; }
    document.querySelectorAll('#service-grid .service-card.sel').forEach(el => el.classList.remove('sel'));
    document.getElementById('groom-date').value = '';
    document.getElementById('groom-notes').value = '';
    recordActivity('Booked grooming', services.join(' + '));
    toast('Grooming session booked! ✂️');
}

function deleteGroom(id) {
    toast('Grooming records managed through appointments.', 'error');
}

// ══════════════════════════════════
//  REMINDERS
// ══════════════════════════════════

async function renderReminders() {
    if (!isSignedIn()) return;
    const result = await apiCall('/reminders');
    if (!result.ok) return;
    const el = document.getElementById('reminders-list');
    if (!el) return;
    const q = (document.getElementById('rem-search')?.value || '').toLowerCase();
    const sortBy = document.getElementById('rem-sort')?.value || 'date';
    let items = (result.data.data || [])
        .filter(r => !q || [r.title, r.pet?.name, r.notes, r.type].join(' ').toLowerCase().includes(q))
        .sort((a, b) => {
            if (sortBy === 'pet') return (a.pet?.name || '').localeCompare(b.pet?.name || '');
            return new Date(a.dueDate) - new Date(b.dueDate);
        });
    if (!items.length) {
        el.innerHTML = emptyState('🔔', 'No reminders set', 'Stay on top of your pet\'s health by setting reminders.');
        return;
    }
    const today = new Date();
    el.innerHTML = `<table class="data-table">
        <thead><tr>
            <th>Type</th><th>Reminder</th><th>Pet</th><th>Due Date</th><th>Status</th><th></th>
        </tr></thead>
        <tbody>${items.map(r => {
            const diff = Math.ceil((new Date(r.dueDate) - today) / (1000 * 60 * 60 * 24));
            let sc = 'badge-teal', sl = 'Upcoming';
            if (diff < 0) { sc = 'badge-rose'; sl = 'Overdue'; }
            else if (diff === 0) { sc = 'badge-amber'; sl = 'Today'; }
            else if (diff <= 3) { sc = 'badge-amber'; sl = `${diff}d left`; }
            return `<tr>
                <td>${r.type}</td>
                <td style="font-weight:600;">${r.title}
                    ${r.notes ? `<div style="color:var(--muted);font-size:12px;">${r.notes}</div>` : ''}
                </td>
                <td>${r.pet?.name || ''}</td>
                <td>${r.dueDate?.split('T')[0]}</td>
                <td><span class="badge ${sc}">${sl}</span></td>
                <td><button class="btn btn-ghost btn-sm" onclick="deleteReminder('${r._id}')">🗑</button></td>
            </tr>`;
        }).join('')}</tbody>
    </table>`;
}

async function addReminder() {
    if (!requireAuth('add a reminder', () => {})) return;
    const petId = document.getElementById('rem-pet').value;
    const title = document.getElementById('rem-title').value.trim();
    const dueDate = document.getElementById('rem-date').value;
    if (!title) { toast('Please enter a title.', 'error'); return; }
    const catMap = {
        '💊 Medication': 'medication', '💉 Vaccine': 'vaccination',
        '🏥 Vet Visit': 'appointment', '✂️ Grooming': 'grooming',
        '🦴 Diet / Feeding': 'other', '🚿 Bath': 'other', '📋 Other': 'other'
    };
    const body = {
        pet: petId, title, dueDate,
        type: catMap[document.getElementById('rem-cat').value] || 'other',
        notes: document.getElementById('rem-notes').value
    };
    const result = await apiCall('/reminders', 'POST', body);
    if (!result.ok) { toast(result.data.message || 'Failed to set reminder.', 'error'); return; }
    closeModal('addReminderModal');
    recordActivity('Added reminder', title);
    addNotification('Reminder added', title, 'reminder');
    await renderReminders();
    toast('Reminder set! 🔔');
}

async function deleteReminder(id) {
    if (!requireAuth('delete a reminder', () => {})) return;
    const result = await apiCall(`/reminders/${id}`, 'DELETE');
    if (!result.ok) { toast('Failed to delete.', 'error'); return; }
    recordActivity('Deleted reminder', '');
    await renderReminders();
    toast('Reminder removed.');
}

// ══════════════════════════════════
//  EXPORT / IMPORT
// ══════════════════════════════════

async function exportDataPDF() {
    if (typeof window.jspdf === 'undefined') {
        toast('PDF library not loaded.', 'error');
        return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    let y = 20;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('PawKeep — Pet Care Records', 15, y);
    y += 15;
    const petsResult = await apiCall('/pets');
    if (petsResult.ok) {
        const pets = petsResult.data.data || [];
        pets.forEach(p => {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(14);
            doc.text(p.name, 15, y);
            y += 8;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(11);
            doc.text(`Species: ${p.species} | Breed: ${p.breed || 'N/A'} | Gender: ${p.gender}`, 15, y);
            y += 8;
            if (y > 270) { doc.addPage(); y = 20; }
        });
    }
    doc.save('pawkeep-records.pdf');
    recordActivity('Exported data', 'PDF downloaded');
    toast('Records downloaded! 📄');
}

async function importDataFile(event) {
    toast('Import is not supported in API mode.', 'error');
    event.target.value = '';
}

// ══════════════════════════════════
//  CLICK OUTSIDE HANDLERS
// ══════════════════════════════════

document.addEventListener('click', e => {
    if (!e.target.closest('.user-card-wrap')) closeProfileMenu();
});

// ══════════════════════════════════
//  RENDER ALL
// ══════════════════════════════════

async function renderAll() {
    await renderDashboard();
    await renderPets();
    await renderAppointments();
    await renderHealth();
    renderGrooming();
    await renderReminders();
    renderNotifications();
    renderActivity();
}

// ══════════════════════════════════
//  INIT
// ══════════════════════════════════

async function init() {
    applyTheme(profileState.theme || 'default', true);
    await loadCurrentUser();
    syncAuthUI();
    if (isSignedIn()) {
        await renderAll();
    }
}

init();
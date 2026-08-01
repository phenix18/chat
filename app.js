// ===== STATE =====
let currentUser = null;
let pinBuffer = '';
let currentConv = null;
let ephemeralMode = false;
let mediaMode = false;
let siteClosed = false;
let ephemeralTimers = [];

const ADMIN_PIN = '0000';
const USER_PIN = '1234';
const STORAGE_KEY = 'securechat_state_v1';

let conversations = [
  { id: 1, name: 'Léa Martin', avatar: 'LM', online: true, time: '14:32', preview: 'Tu as vu le nouveau projet ?', unread: 2, banned: false },
  { id: 2, name: 'Thomas Dubois', avatar: 'TD', online: false, time: '12:15', preview: 'On se retrouve à 18h ?', unread: 0, banned: false },
  { id: 3, name: 'Équipe Design', avatar: 'ED', online: true, time: 'Hier', preview: 'Camille: J\'ai mis à jour les maquettes', unread: 5, banned: false },
  { id: 4, name: 'Sophie Bernard', avatar: 'SB', online: false, time: 'Hier', preview: 'Merci pour ton retour !', unread: 0, banned: false },
  { id: 5, name: 'Alexandre Petit', avatar: 'AP', online: true, time: 'Lun', preview: 'Photo envoyée', unread: 1, banned: false },
];

let rooms = [
  { name: 'Général', topic: 'Discussions libres et présentations', members: 142, locked: false },
  { name: 'Dev-Frontend', topic: 'React, Vue, CSS et animations', members: 38, locked: false },
  { name: 'Confidential', topic: 'Accès restreint — NDA requis', members: 12, locked: true },
  { name: 'Design Crit', topic: 'Revue de portfolios hebdo', members: 24, locked: false },
];

let chatHistory = {
  1: [
    { from: 'them', text: 'Salut ! Tu as eu le temps de regarder le brief ?', time: '14:28', ephemeral: false },
    { from: 'me', text: 'Oui, je viens de le finir. C\'est assez dense !', time: '14:30', ephemeral: false },
    { from: 'them', text: 'Tu as vu le nouveau projet ?', time: '14:32', ephemeral: false },
  ],
  2: [
    { from: 'me', text: 'Hé, tu es dispo ce soir ?', time: '11:50', ephemeral: false },
    { from: 'them', text: 'Oui ! On se retrouve où ?', time: '12:05', ephemeral: false },
    { from: 'me', text: 'Café de la Place, 18h ?', time: '12:10', ephemeral: false },
    { from: 'them', text: 'On se retrouve à 18h ?', time: '12:15', ephemeral: false },
  ],
  3: [
    { from: 'them', text: 'Camille: J\'ai mis à jour les maquettes', time: 'Hier 16:20', ephemeral: false },
    { from: 'them', text: 'Lucas: Je regarde ça cet après-midi', time: 'Hier 17:05', ephemeral: false },
    { from: 'me', text: 'Top, merci à tous', time: 'Hier 17:30', ephemeral: false },
    { from: 'them', text: 'Nouveau fichier: maquettes-v3.fig', time: 'Hier 18:00', ephemeral: false, media: true },
  ],
  4: [
    { from: 'them', text: 'Merci pour ton retour !', time: 'Hier 09:15', ephemeral: false },
  ],
  5: [
    { from: 'them', text: 'Regarde ces photos du week-end', time: 'Lun 20:10', ephemeral: false, media: true },
    { from: 'me', text: 'Incroyable ! Où c\'était ?', time: 'Lun 20:25', ephemeral: false },
  ],
};

// ===== PERSISTENCE =====
// Les messages éphémères ne sont jamais persistés : ils doivent
// s'auto-détruire, pas survivre à un rechargement de page.
function saveState() {
  try {
    const persistedHistory = {};
    Object.keys(chatHistory).forEach(id => {
      persistedHistory[id] = chatHistory[id].filter(m => !m.ephemeral);
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      conversations, chatHistory: persistedHistory, rooms, siteClosed
    }));
  } catch (e) { /* stockage indisponible (mode privé, quota, ...) */ }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (Array.isArray(data.conversations)) conversations = data.conversations;
    if (data.chatHistory) chatHistory = data.chatHistory;
    if (Array.isArray(data.rooms)) rooms = data.rooms;
    if (typeof data.siteClosed === 'boolean') siteClosed = data.siteClosed;
  } catch (e) { /* état corrompu : on repart des données par défaut */ }
}

// ===== PIN SYSTEM =====
function enterPin(digit) {
  if (pinBuffer.length >= 4) return;
  pinBuffer += digit;
  updatePinDots();
  if (pinBuffer.length === 4) {
    setTimeout(checkPin, 200);
  }
}

function deletePin() {
  pinBuffer = pinBuffer.slice(0, -1);
  updatePinDots();
  document.getElementById('pinError').classList.remove('show');
}

function updatePinDots() {
  const dots = document.querySelectorAll('.pin-dot');
  dots.forEach((d, i) => {
    d.classList.toggle('filled', i < pinBuffer.length);
    d.classList.remove('error');
  });
}

function checkPin() {
  if (pinBuffer === ADMIN_PIN) {
    currentUser = { role: 'admin', name: 'Admin' };
    unlockApp();
  } else if (pinBuffer === USER_PIN) {
    currentUser = { role: 'user', name: 'Utilisateur' };
    unlockApp();
  } else {
    const dots = document.querySelectorAll('.pin-dot');
    dots.forEach(d => d.classList.add('error'));
    document.getElementById('pinError').classList.add('show');
    setTimeout(() => {
      pinBuffer = '';
      updatePinDots();
      document.getElementById('pinError').classList.remove('show');
    }, 800);
  }
}

function unlockApp() {
  document.getElementById('lockScreen').classList.add('hidden');
  showToast('Bienvenue, ' + (currentUser.role === 'admin' ? 'Administrateur' : 'Utilisateur'));
  if (currentUser.role === 'admin') {
    document.getElementById('adminPanel').style.display = 'block';
    renderAdminPanel();
  }
}

// ===== ADMIN =====
function renderAdminPanel() {
  const list = document.getElementById('adminUsersList');
  list.innerHTML = conversations.map(c => `
    <div class="admin-row">
      <div class="admin-user">
        <div class="admin-avatar">${c.avatar}</div>
        <div>
          <div style="font-weight:600;">${c.name}</div>
          <div style="font-size:11px;color:#8e8e93;">ID: #${1000+c.id}</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <span class="admin-status ${c.banned ? 'banned' : 'active'}">${c.banned ? 'Banni' : 'Actif'}</span>
        <div class="admin-actions">
          ${c.banned
            ? `<button class="admin-btn" onclick="unbanUser(${c.id})">Débloquer</button>`
            : `<button class="admin-btn danger" onclick="banUser(${c.id})">Bannir</button>`
          }
        </div>
      </div>
    </div>
  `).join('');
}

function banUser(id) {
  const c = conversations.find(x => x.id === id);
  if (c) { c.banned = true; renderConversations(); renderAdminPanel(); showToast(c.name + ' a été banni'); saveState(); }
}

function unbanUser(id) {
  const c = conversations.find(x => x.id === id);
  if (c) { c.banned = false; renderConversations(); renderAdminPanel(); showToast(c.name + ' a été débloqué'); saveState(); }
}

function shutdownSite() {
  siteClosed = true;
  document.getElementById('siteClosedOverlay').classList.add('active');
  saveState();
}

// ===== TOAST =====
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

// ===== RENDERERS =====
function renderConversations() {
  const list = document.getElementById('convList');
  list.innerHTML = conversations.map(c => `
    <div class="conv-item ${c.banned ? 'banned' : ''}" onclick="${c.banned ? '' : `openChat(${c.id})`}">
      <div class="conv-avatar ${c.online && !c.banned ? 'online' : ''}" style="position:relative;">${c.avatar}</div>
      <div class="conv-info">
        <div class="conv-name">
          <span>${c.name}</span>
          <span class="conv-time">${c.time}</span>
        </div>
        <div style="display:flex;align-items:center;">
          <div class="conv-preview">${c.banned ? 'Accès suspendu' : c.preview}</div>
          ${!c.banned && c.unread > 0 ? `<div class="conv-badge">${c.unread}</div>` : ''}
        </div>
      </div>
    </div>
  `).join('');
}

function renderRooms() {
  const list = document.getElementById('roomsList');
  list.innerHTML = rooms.map(r => `
    <div class="room-card ${r.locked ? 'locked' : ''}" onclick="${r.locked ? '' : `joinRoom('${r.name}')`}">
      <div class="room-name">
        <span style="font-size:18px;">#</span> ${r.name}
        ${r.locked ? '<span class="room-tag locked">Verrouillé</span>' : '<span class="room-tag">Ouvert</span>'}
      </div>
      <div class="room-topic">${r.topic}</div>
      <div class="room-meta">
        <span>${r.members} membres</span>
        <span>•</span>
        <span>${r.locked ? 'Invitation requise' : 'Rejoindre librement'}</span>
      </div>
    </div>
  `).join('');
}

function openChat(id) {
  const c = conversations.find(x => x.id === id);
  if (c.banned) return;
  currentConv = id;
  document.getElementById('headerTitle').textContent = c.name;
  document.getElementById('headerMeta').textContent = c.online ? 'En ligne' : 'Hors ligne';
  document.getElementById('backBtn').style.display = 'flex';
  document.getElementById('bottomNav').style.display = 'none';
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-chat').classList.add('active');
  renderMessages();
  setTimeout(() => document.getElementById('chatMessages').scrollTop = 99999, 50);
}

function renderMessages() {
  const container = document.getElementById('chatMessages');
  const msgs = chatHistory[currentConv] || [];
  container.innerHTML = msgs.map((m, i) => {
    const isMe = m.from === 'me';
    const avatar = isMe ? 'Moi' : conversations.find(c => c.id === currentConv)?.avatar || '?';
    let content = m.media
      ? `<div class="msg-media"><div class="msg-media-placeholder"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom:4px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><div>Fichier média</div></div></div>${m.text || ''}`
      : m.text;
    const ephemeralBar = m.ephemeral ? `<div class="ephemeral-timer" id="timer-${currentConv}-${i}" style="width:100%;"></div>` : '';
    const ephemeralLabel = m.ephemeral ? `<div class="ephemeral-label"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Éphémère</div>` : '';
    return `
      <div class="msg-row ${isMe ? 'sent' : 'received'}" id="msg-${currentConv}-${i}">
        ${!isMe ? `<div class="msg-avatar-small">${avatar}</div>` : ''}
        <div class="msg-bubble ${m.ephemeral ? 'msg-ephemeral' : ''}">
          ${content}
          <div class="msg-time">${m.time}${ephemeralLabel}</div>
          ${ephemeralBar}
        </div>
      </div>
    `;
  }).join('');
  msgs.forEach((m, i) => {
    if (m.ephemeral && !m.timerStarted) {
      m.timerStarted = true;
      startEphemeralTimer(currentConv, i, 10);
    }
  });
}

function startEphemeralTimer(convId, msgIdx, seconds) {
  let remaining = seconds;
  const interval = setInterval(() => {
    remaining--;
    const bar = document.getElementById(`timer-${convId}-${msgIdx}`);
    if (bar) bar.style.width = (remaining / seconds * 100) + '%';
    if (remaining <= 0) {
      clearInterval(interval);
      const msgEl = document.getElementById(`msg-${convId}-${msgIdx}`);
      if (msgEl) {
        msgEl.style.opacity = '0'; msgEl.style.transform = 'scale(0.9)'; msgEl.style.transition = 'all 0.5s ease';
        setTimeout(() => {
          const msgs = chatHistory[convId];
          if (msgs) { msgs.splice(msgIdx, 1); if (currentConv === convId) renderMessages(); }
        }, 500);
      }
    }
  }, 1000);
  ephemeralTimers.push(interval);
}

function sendMessage() {
  if (siteClosed) return;
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text && !mediaMode) return;
  const now = new Date();
  const time = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
  const msg = { from: 'me', text: text || (mediaMode ? 'Photo envoyée' : ''), time: time, ephemeral: ephemeralMode, media: mediaMode, timerStarted: false };
  if (!chatHistory[currentConv]) chatHistory[currentConv] = [];
  chatHistory[currentConv].push(msg);
  input.value = '';
  renderMessages();
  saveState();
  setTimeout(() => { const c = document.getElementById('chatMessages'); c.scrollTop = c.scrollHeight; }, 50);
  if (!ephemeralMode && !mediaMode) {
    setTimeout(() => {
      showTyping();
      setTimeout(() => {
        hideTyping();
        const replies = ['D\'accord !', 'Je vois', 'Parfait', 'OK merci', 'Haha', 'Intéressant'];
        chatHistory[currentConv].push({ from: 'them', text: replies[Math.floor(Math.random() * replies.length)], time: time, ephemeral: false });
        if (currentConv === currentConv) renderMessages();
        saveState();
        setTimeout(() => { const c = document.getElementById('chatMessages'); c.scrollTop = c.scrollHeight; }, 50);
      }, 1500);
    }, 800);
  }
  if (mediaMode) toggleMediaMode();
}

function showTyping() {
  const container = document.getElementById('chatMessages');
  const typing = document.createElement('div');
  typing.className = 'typing-indicator';
  typing.id = 'typing-indicator';
  typing.innerHTML = '<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>';
  container.appendChild(typing);
  container.scrollTop = container.scrollHeight;
}
function hideTyping() { const el = document.getElementById('typing-indicator'); if (el) el.remove(); }

function toggleEphemeral() {
  ephemeralMode = !ephemeralMode;
  document.getElementById('ephemeralBtn').classList.toggle('active', ephemeralMode);
  document.getElementById('chatInput').placeholder = ephemeralMode ? 'Message éphémère...' : 'Écrire un message...';
}
function toggleMediaMode() {
  mediaMode = !mediaMode;
  document.getElementById('mediaBtn').classList.toggle('active', mediaMode);
  document.getElementById('chatInput').placeholder = mediaMode ? 'Légende du média...' : 'Écrire un message...';
}
function toggleSetting(el) { el.classList.toggle('on'); }

function switchTab(tab, btn) {
  if (siteClosed) return;
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + tab).classList.add('active');
  document.getElementById('headerTitle').textContent = tab === 'conversations' ? 'Messages' : tab === 'rooms' ? 'Salons' : 'Réglages';
  document.getElementById('headerMeta').textContent = '';
  document.getElementById('backBtn').style.display = 'none';
  document.getElementById('bottomNav').style.display = 'flex';
  currentConv = null;
}

function goBack() {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-conversations').classList.add('active');
  document.getElementById('headerTitle').textContent = 'Messages';
  document.getElementById('headerMeta').textContent = '';
  document.getElementById('backBtn').style.display = 'none';
  document.getElementById('bottomNav').style.display = 'flex';
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelectorAll('.nav-item')[0].classList.add('active');
  currentConv = null;
}

function showNewChat() { if (!currentConv && !siteClosed) showToast('Nouvelle conversation'); }
function joinRoom(name) { if (!siteClosed) showToast('Rejoindre : ' + name); }

// Anti-screenshot & anti-copy protection
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'v' || e.key === 'x' || e.key === 'a' || e.key === 'p' || e.key === 's')) {
    e.preventDefault();
    showToast('Action désactivée pour la sécurité');
  }
});

// Init
loadState();
if (siteClosed) document.getElementById('siteClosedOverlay').classList.add('active');
renderConversations();
renderRooms();

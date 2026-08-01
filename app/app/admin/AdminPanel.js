'use client';

import { useCallback, useEffect, useState } from 'react';

const STATUS_LABEL = { pending: 'En attente', approved: 'Actif', rejected: 'Refusé', banned: 'Banni' };

function initials(pseudo) {
  return (pseudo || '?').slice(0, 2);
}

export default function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  const [settings, setSettings] = useState(null);
  const [siteName, setSiteName] = useState('');
  const [ephemeralSeconds, setEphemeralSeconds] = useState(10);
  const [openSignup, setOpenSignup] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const [currentAdminPin, setCurrentAdminPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [newAdminPin2, setNewAdminPin2] = useState('');
  const [changingPin, setChangingPin] = useState(false);

  const [newUserPseudo, setNewUserPseudo] = useState('');
  const [newUserPin, setNewUserPin] = useState('');
  const [newUserCanCreateRooms, setNewUserCanCreateRooms] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserOpen, setCreateUserOpen] = useState(false);

  const [blockedIps, setBlockedIps] = useState([]);
  const [newBlockedIp, setNewBlockedIp] = useState('');
  const [newBlockedIpNote, setNewBlockedIpNote] = useState('');

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/users');
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users);
    }
    setLoading(false);
  }, []);

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings');
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setSiteName(data.settings.siteName);
      setEphemeralSeconds(data.settings.ephemeralSeconds);
      setOpenSignup(data.settings.openSignup);
    }
  }, []);

  const loadBlockedIps = useCallback(async () => {
    const res = await fetch('/api/admin/blocked-ips');
    if (res.ok) {
      const data = await res.json();
      setBlockedIps(data.blockedIps);
    }
  }, []);

  useEffect(() => {
    load();
    loadSettings();
    loadBlockedIps();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [load, loadSettings, loadBlockedIps]);

  async function act(userId, action) {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      load();
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Action impossible.');
    }
  }

  async function removeUser(userId, pseudo) {
    if (!window.confirm(`Supprimer définitivement le compte "${pseudo}" ?`)) return;
    const res = await fetch(`/api/admin/users/${userId}`, { method: 'DELETE' });
    if (res.ok) {
      load();
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Suppression impossible.');
    }
  }

  async function saveSiteSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteName, ephemeralSeconds: Number(ephemeralSeconds), openSignup }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSettings(data.settings);
        showToast('Réglages enregistrés.');
      } else {
        showToast(data.error || 'Échec de la sauvegarde.');
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function changeAdminPin(e) {
    e.preventDefault();
    if (newAdminPin !== newAdminPin2) {
      showToast('Les deux nouveaux PIN ne correspondent pas.');
      return;
    }
    setChangingPin(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentAdminPin, newAdminPin }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast('Code PIN administrateur mis à jour.');
        setCurrentAdminPin('');
        setNewAdminPin('');
        setNewAdminPin2('');
      } else {
        showToast(data.error || 'Échec du changement de PIN.');
      }
    } finally {
      setChangingPin(false);
    }
  }

  async function createUser(e) {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pseudo: newUserPseudo.trim(), pin: newUserPin, canCreateRooms: newUserCanCreateRooms }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(`Compte "${data.user.pseudo}" créé et approuvé.`);
        setNewUserPseudo('');
        setNewUserPin('');
        setNewUserCanCreateRooms(false);
        setCreateUserOpen(false);
        load();
      } else {
        showToast(data.error || 'Échec de la création du compte.');
      }
    } finally {
      setCreatingUser(false);
    }
  }

  async function blockIp(ip, note) {
    const res = await fetch('/api/admin/blocked-ips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip, note }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setBlockedIps(data.blockedIps);
      showToast(`IP ${ip} bloquée.`);
    } else {
      showToast(data.error || 'Blocage impossible.');
    }
  }

  async function unblockIp(ip) {
    const res = await fetch('/api/admin/blocked-ips', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setBlockedIps(data.blockedIps);
      showToast(`IP ${ip} débloquée.`);
    } else {
      showToast(data.error || 'Déblocage impossible.');
    }
  }

  async function addBlockedIp(e) {
    e.preventDefault();
    const ip = newBlockedIp.trim();
    if (!ip) return;
    await blockIp(ip, newBlockedIpNote.trim() || null);
    setNewBlockedIp('');
    setNewBlockedIpNote('');
  }

  const blockedIpSet = new Set(blockedIps.map((b) => b.ip));
  const pending = users.filter((u) => u.status === 'pending');
  const others = users.filter((u) => u.status !== 'pending');

  return (
    <div className="app-shell">
      <div className="toast" style={{ opacity: toast ? 1 : 0, transform: toast ? 'translateX(-50%) translateY(0)' : undefined }}>
        {toast}
      </div>

      <div className="chat-header">
        <div className="header-left">
          <a className="back-btn" href="/app">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </a>
          <div className="chat-header-title">Administration</div>
        </div>
      </div>

      <div className="screen active">
        <div className="settings-section" style={{ paddingBottom: 0 }}>
          <div className="settings-title">Réglages du site</div>
        </div>
        <form className="new-room-form" onSubmit={saveSiteSettings}>
          <label className="admin-field-label" htmlFor="siteName">Nom du site</label>
          <input id="siteName" type="text" value={siteName} onChange={(e) => setSiteName(e.target.value)} maxLength={40} required />

          <label className="admin-field-label" htmlFor="ephemeralSeconds">Durée des messages éphémères (secondes)</label>
          <input
            id="ephemeralSeconds"
            type="number"
            min={3}
            max={300}
            value={ephemeralSeconds}
            onChange={(e) => setEphemeralSeconds(e.target.value)}
            required
          />

          <label>
            <input type="checkbox" checked={openSignup} onChange={(e) => setOpenSignup(e.target.checked)} />
            Autoriser l&apos;inscription libre (sinon, seul l&apos;admin peut créer des comptes)
          </label>

          <button className="btn-primary" type="submit" disabled={savingSettings || !settings}>
            {savingSettings ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </form>

        <form className="new-room-form" onSubmit={changeAdminPin}>
          <div className="admin-field-label" style={{ marginTop: 0 }}>Changer le code PIN administrateur</div>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="PIN actuel"
            value={currentAdminPin}
            onChange={(e) => setCurrentAdminPin(e.target.value.replace(/\D/g, ''))}
            required
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="Nouveau PIN (6 chiffres)"
            value={newAdminPin}
            onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, ''))}
            required
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="Confirmer le nouveau PIN"
            value={newAdminPin2}
            onChange={(e) => setNewAdminPin2(e.target.value.replace(/\D/g, ''))}
            required
          />
          <button className="btn-primary" type="submit" disabled={changingPin}>
            {changingPin ? 'Mise à jour...' : 'Changer le PIN'}
          </button>
        </form>

        <div className="settings-section" style={{ paddingBottom: 0 }}>
          <div className="settings-title">Demandes en attente {pending.length > 0 ? `(${pending.length})` : ''}</div>
        </div>
        <div className="admin-panel">
          {loading && <div className="admin-row">Chargement...</div>}
          {!loading && pending.length === 0 && <div className="admin-row">Aucune demande en attente.</div>}
          {pending.map((u) => (
            <div className="admin-row" key={u.id}>
              <div className="admin-user">
                <div className="admin-avatar">{initials(u.pseudo)}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.pseudo}</div>
                  <div style={{ fontSize: 11, color: '#8e8e93' }}>{new Date(u.created_at).toLocaleDateString('fr-FR')}</div>
                </div>
              </div>
              <div className="admin-actions">
                <button className="admin-btn primary" onClick={() => act(u.id, 'approve')} type="button">Approuver</button>
                <button className="admin-btn danger" onClick={() => act(u.id, 'reject')} type="button">Refuser</button>
              </div>
            </div>
          ))}
        </div>

        <div className="settings-section" style={{ paddingBottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="settings-title" style={{ marginBottom: 0 }}>Créer un utilisateur</div>
          <button type="button" className="admin-btn" onClick={() => setCreateUserOpen((v) => !v)}>
            {createUserOpen ? 'Fermer' : '+ Ajouter'}
          </button>
        </div>
        {createUserOpen && (
          <form className="new-room-form" onSubmit={createUser}>
            <input
              type="text"
              placeholder="Pseudo"
              value={newUserPseudo}
              onChange={(e) => setNewUserPseudo(e.target.value)}
              maxLength={20}
              required
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="Code PIN (6 chiffres)"
              value={newUserPin}
              onChange={(e) => setNewUserPin(e.target.value.replace(/\D/g, ''))}
              required
            />
            <label>
              <input type="checkbox" checked={newUserCanCreateRooms} onChange={(e) => setNewUserCanCreateRooms(e.target.checked)} />
              Autoriser la création de salons
            </label>
            <button className="btn-primary" type="submit" disabled={creatingUser}>
              {creatingUser ? 'Création...' : 'Créer le compte (auto-approuvé)'}
            </button>
          </form>
        )}

        <div className="settings-section" style={{ paddingBottom: 0 }}>
          <div className="settings-title">Adresses IP bloquées {blockedIps.length > 0 ? `(${blockedIps.length})` : ''}</div>
        </div>
        <div className="admin-panel">
          {blockedIps.length === 0 && <div className="admin-row">Aucune adresse IP bloquée.</div>}
          {blockedIps.map((b) => (
            <div className="admin-row" key={b.ip}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontFamily: 'monospace', fontSize: 13 }}>{b.ip}</div>
                {b.note && <div style={{ fontSize: 11, color: '#8e8e93' }}>{b.note}</div>}
              </div>
              <button className="admin-btn" onClick={() => unblockIp(b.ip)} type="button">Débloquer</button>
            </div>
          ))}
        </div>
        <form className="new-room-form" onSubmit={addBlockedIp}>
          <input
            type="text"
            placeholder="Adresse IP à bloquer (ex : 203.0.113.42)"
            value={newBlockedIp}
            onChange={(e) => setNewBlockedIp(e.target.value)}
            maxLength={45}
            required
          />
          <input
            type="text"
            placeholder="Note (optionnel)"
            value={newBlockedIpNote}
            onChange={(e) => setNewBlockedIpNote(e.target.value)}
            maxLength={100}
          />
          <button className="btn-primary" type="submit">Bloquer cette IP</button>
        </form>

        <div className="settings-section" style={{ paddingBottom: 0 }}>
          <div className="settings-title">Tous les utilisateurs</div>
        </div>
        <div className="admin-panel">
          {others.map((u) => (
            <div className="admin-row" key={u.id} style={{ flexWrap: 'wrap' }}>
              <div className="admin-user">
                <div className="admin-avatar">{initials(u.pseudo)}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{u.pseudo}</div>
                  {u.last_ip && (
                    <div style={{ fontSize: 10, color: '#8e8e93', fontFamily: 'monospace' }}>
                      {u.last_ip}
                      {blockedIpSet.has(u.last_ip) && ' 🚫'}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <span className={`admin-status ${u.status}`}>{STATUS_LABEL[u.status] || u.status}</span>
                {u.role === 'admin' && <span className="admin-status approved">Admin</span>}
                {u.role !== 'admin' && u.can_create_rooms && <span className="admin-status approved">Salons ✓</span>}
                {u.status === 'approved' && u.role !== 'admin' && (
                  <>
                    <button
                      className="admin-btn"
                      onClick={() => act(u.id, u.can_create_rooms ? 'revoke_rooms' : 'grant_rooms')}
                      type="button"
                    >
                      {u.can_create_rooms ? 'Retirer salons' : 'Autoriser salons'}
                    </button>
                    <button className="admin-btn" onClick={() => act(u.id, 'promote')} type="button">Promouvoir admin</button>
                    <button className="admin-btn danger" onClick={() => act(u.id, 'ban')} type="button">Bannir</button>
                    {u.last_ip && !blockedIpSet.has(u.last_ip) && (
                      <button className="admin-btn danger" onClick={() => blockIp(u.last_ip, `Utilisateur : ${u.pseudo}`)} type="button">
                        Bloquer IP
                      </button>
                    )}
                    <button className="admin-btn danger" onClick={() => removeUser(u.id, u.pseudo)} type="button">Supprimer</button>
                  </>
                )}
                {u.status === 'banned' && u.last_ip && !blockedIpSet.has(u.last_ip) && (
                  <button className="admin-btn danger" onClick={() => blockIp(u.last_ip, `Utilisateur : ${u.pseudo}`)} type="button">
                    Bloquer IP
                  </button>
                )}
                {u.role === 'admin' && (
                  <button className="admin-btn danger" onClick={() => act(u.id, 'demote')} type="button">Rétrograder</button>
                )}
                {u.status === 'banned' && (
                  <button className="admin-btn" onClick={() => act(u.id, 'unban')} type="button">Débloquer</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

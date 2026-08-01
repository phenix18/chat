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

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/users');
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [load]);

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

        <div className="settings-section" style={{ paddingBottom: 0 }}>
          <div className="settings-title">Tous les utilisateurs</div>
        </div>
        <div className="admin-panel">
          {others.map((u) => (
            <div className="admin-row" key={u.id}>
              <div className="admin-user">
                <div className="admin-avatar">{initials(u.pseudo)}</div>
                <div style={{ fontWeight: 600 }}>{u.pseudo}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={`admin-status ${u.status}`}>{STATUS_LABEL[u.status] || u.status}</span>
                {u.role === 'admin' && <span className="admin-status approved">Admin</span>}
                {u.status === 'approved' && u.role !== 'admin' && (
                  <button className="admin-btn danger" onClick={() => act(u.id, 'ban')} type="button">Bannir</button>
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

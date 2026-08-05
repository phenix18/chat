'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/components/SessionProvider';
import PinPad from '@/components/PinPad';

function initials(pseudo) {
  return (pseudo || '?').slice(0, 2);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

const CATEGORY_ICON = { word: '📄', pdf: '📕', image: '🖼️', audio: '🎵', video: '🎬', other: '📁' };

function statusOf(s) {
  if (s.isRevoked) return { label: 'Révoqué', cls: 'banned' };
  if (s.isExpired) return { label: 'Expiré', cls: 'rejected' };
  if (s.isConsumed) return { label: 'Consommé', cls: 'rejected' };
  if (s.isLockedOut) return { label: 'Verrouillé', cls: 'banned' };
  if (s.viewedAt) return { label: 'Consulté', cls: 'approved' };
  return { label: 'Nouveau', cls: 'pending' };
}

export default function AppPage() {
  const user = useSession();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState('received');
  const [received, setReceived] = useState([]);
  const [sent, setSent] = useState([]);
  const [toast, setToast] = useState('');

  const [unlockShare, setUnlockShare] = useState(null); // share metadata being unlocked
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const [viewer, setViewer] = useState(null); // { share, meta, blobUrl }

  const [candidateUsers, setCandidateUsers] = useState([]);
  const [recipientId, setRecipientId] = useState('');
  const [file, setFile] = useState(null);
  const [sharePin, setSharePin] = useState('');
  const [sharePin2, setSharePin2] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [oneTime, setOneTime] = useState(false);
  const [expiresInHours, setExpiresInHours] = useState('');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState('');
  const fileInputRef = useRef(null);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }

  const loadReceived = useCallback(async () => {
    const res = await fetch('/api/shares?box=received');
    if (res.ok) setReceived((await res.json()).shares);
  }, []);
  const loadSent = useCallback(async () => {
    const res = await fetch('/api/shares?box=sent');
    if (res.ok) setSent((await res.json()).shares);
  }, []);
  const loadUsers = useCallback(async () => {
    const res = await fetch('/api/users');
    if (res.ok) setCandidateUsers((await res.json()).users);
  }, []);

  useEffect(() => {
    loadReceived();
    loadSent();
    loadUsers();
    const id = setInterval(() => {
      loadReceived();
      loadSent();
    }, 10000);
    return () => clearInterval(id);
  }, [loadReceived, loadSent, loadUsers]);

  function openUnlock(share) {
    setUnlockShare(share);
    setUnlockPin('');
    setUnlockError('');
  }

  async function submitUnlock(pin) {
    if (!unlockShare) return;
    setUnlocking(true);
    setUnlockError('');
    try {
      const res = await fetch(`/api/shares/${unlockShare.id}/view`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setUnlockError(data.error || 'Code PIN incorrect.');
        setUnlockPin('');
        loadReceived();
        return;
      }
      const meta = JSON.parse(res.headers.get('X-Share-Meta'));
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      setViewer({ share: unlockShare, meta, blobUrl });
      setUnlockShare(null);
      loadReceived();
    } catch {
      setUnlockError('Erreur réseau, réessaie.');
      setUnlockPin('');
    } finally {
      setUnlocking(false);
    }
  }

  function handleUnlockPinChange(value) {
    setUnlockPin(value);
    setUnlockError('');
    if (value.length === 6) submitUnlock(value);
  }

  function closeViewer() {
    if (viewer?.blobUrl) URL.revokeObjectURL(viewer.blobUrl);
    setViewer(null);
  }

  async function revokeShare(id) {
    if (!window.confirm('Révoquer ce partage ? Le destinataire ne pourra plus le consulter.')) return;
    const res = await fetch(`/api/shares/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Partage révoqué.');
      loadSent();
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Révocation impossible.');
    }
  }

  async function submitNewShare(e) {
    e.preventDefault();
    setFormError('');

    if (!file) return setFormError('Choisis un fichier à envoyer.');
    if (!recipientId) return setFormError('Choisis un destinataire.');
    if (!/^\d{6}$/.test(sharePin)) return setFormError('Le code PIN doit contenir exactement 6 chiffres.');
    if (sharePin !== sharePin2) return setFormError('Les deux codes PIN ne correspondent pas.');

    setSending(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('recipientId', recipientId);
      fd.append('pin', sharePin);
      fd.append('allowDownload', String(allowDownload));
      fd.append('oneTime', String(oneTime));
      if (expiresInHours) fd.append('expiresInHours', expiresInHours);

      const res = await fetch('/api/shares', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Échec de l'envoi.");
        return;
      }
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setRecipientId('');
      setSharePin('');
      setSharePin2('');
      setAllowDownload(true);
      setOneTime(false);
      setExpiresInHours('');
      showToast('Fichier envoyé avec succès.');
      setActiveTab('sent');
      loadSent();
    } finally {
      setSending(false);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  }

  if (!user) return null;

  const maxFileSizeMb = user?.settings?.maxFileSizeMb || 4;
  const TAB_TITLES = { received: 'Reçus', sent: 'Envoyés', new: 'Nouveau partage', settings: 'Réglages' };

  return (
    <div className="app-shell">
      <div className="toast" style={{ opacity: toast ? 1 : 0, transform: toast ? 'translateX(-50%) translateY(0)' : undefined }}>
        {toast}
      </div>

      <div className="chat-header">
        <div className="header-left">
          <div>
            <div className="chat-header-title">{TAB_TITLES[activeTab]}</div>
          </div>
        </div>
      </div>

      <div className={`screen ${activeTab === 'received' ? 'active' : ''}`}>
        {received.length === 0 ? (
          <div className="empty-state">
            Aucun fichier reçu pour l&apos;instant.
            <br />
            Il apparaîtra ici dès qu&apos;on t&apos;en enverra un.
          </div>
        ) : (
          <div className="conv-list">
            {received.map((s) => {
              const st = statusOf(s);
              const locked = !s.isRevoked && !s.isExpired && !s.isConsumed && !s.isLockedOut;
              return (
                <div className="file-item" key={s.id} onClick={() => locked && openUnlock(s)} style={{ cursor: locked ? 'pointer' : 'default' }}>
                  <div className="file-icon">{CATEGORY_ICON[s.category] || '📁'}</div>
                  <div className="conv-info">
                    <div className="conv-name">
                      <span>{s.filename}</span>
                      <span className="conv-time">{formatDate(s.createdAt)}</span>
                    </div>
                    <div className="conv-preview">
                      De {s.otherPseudo} · {formatBytes(s.sizeBytes)}
                    </div>
                  </div>
                  <span className={`admin-status ${st.cls}`}>{st.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className={`screen ${activeTab === 'sent' ? 'active' : ''}`}>
        {sent.length === 0 ? (
          <div className="empty-state">
            Aucun envoi pour l&apos;instant.
            <br />
            Touche + pour envoyer ton premier fichier.
          </div>
        ) : (
          <div className="conv-list">
            {sent.map((s) => {
              const st = statusOf(s);
              const canRevoke = !s.isRevoked && !s.isExpired && !s.isConsumed;
              return (
                <div className="file-item" key={s.id}>
                  <div className="file-icon">{CATEGORY_ICON[s.category] || '📁'}</div>
                  <div className="conv-info">
                    <div className="conv-name">
                      <span>{s.filename}</span>
                      <span className="conv-time">{formatDate(s.createdAt)}</span>
                    </div>
                    <div className="conv-preview">
                      À {s.otherPseudo} · {formatBytes(s.sizeBytes)} {s.viewedAt ? '· vu' : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    <span className={`admin-status ${st.cls}`}>{st.label}</span>
                    {canRevoke && (
                      <button className="admin-btn danger" type="button" onClick={() => revokeShare(s.id)}>
                        Révoquer
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className={`screen ${activeTab === 'new' ? 'active' : ''}`}>
        <form className="new-room-form" style={{ margin: 16 }} onSubmit={submitNewShare}>
          {formError && <div className="banner banner-error">{formError}</div>}

          <label className="admin-field-label" htmlFor="recipient">Destinataire</label>
          <select id="recipient" value={recipientId} onChange={(e) => setRecipientId(e.target.value)} required>
            <option value="">— Choisir —</option>
            {candidateUsers.map((u) => (
              <option key={u.id} value={u.id}>{u.pseudo}</option>
            ))}
          </select>

          <label className="admin-field-label" htmlFor="file">
            Fichier (Word, PDF, image, audio, vidéo — {maxFileSizeMb} Mo max)
          </label>
          <input
            id="file"
            ref={fileInputRef}
            type="file"
            accept=".doc,.docx,.pdf,.jpg,.jpeg,.png,.gif,.webp,.mp3,.wav,.ogg,.m4a,.mp4,.webm,.mov"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            required
          />

          <label className="admin-field-label" htmlFor="sharePin">Code PIN de protection (6 chiffres)</label>
          <input
            id="sharePin"
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="Code PIN"
            value={sharePin}
            onChange={(e) => setSharePin(e.target.value.replace(/\D/g, ''))}
            required
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="Confirmer le code PIN"
            value={sharePin2}
            onChange={(e) => setSharePin2(e.target.value.replace(/\D/g, ''))}
            required
          />

          <label className="admin-field-label" htmlFor="expiresInHours">Expiration</label>
          <select id="expiresInHours" value={expiresInHours} onChange={(e) => setExpiresInHours(e.target.value)}>
            <option value="">Jamais</option>
            <option value="1">Dans 1 heure</option>
            <option value="24">Dans 24 heures</option>
            <option value="72">Dans 3 jours</option>
            <option value="168">Dans 7 jours</option>
          </select>

          <label>
            <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} />
            Autoriser le téléchargement (sinon, aperçu seul)
          </label>
          <label>
            <input type="checkbox" checked={oneTime} onChange={(e) => setOneTime(e.target.checked)} />
            Lecture unique (le fichier devient inaccessible après la première consultation)
          </label>

          <button className="btn-primary" type="submit" disabled={sending}>
            {sending ? 'Envoi en cours...' : 'Envoyer le fichier'}
          </button>
        </form>
      </div>

      <div className={`screen ${activeTab === 'settings' ? 'active' : ''}`}>
        <div className="settings-section">
          <div className="settings-title">Compte</div>
          <div className="settings-row">
            <span>Pseudo</span>
            <span className="settings-value">{user.pseudo}</span>
          </div>
          <div className="settings-row">
            <span>Rôle</span>
            <span className="settings-value">{user.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</span>
          </div>
        </div>
        {user.role === 'admin' && (
          <a className="admin-link-btn" href="/app/admin">
            Panneau d&apos;administration
          </a>
        )}
        <button className="logout-btn" onClick={logout} type="button">
          Se déconnecter
        </button>
      </div>

      <div className="bottom-nav">
        <button className={`nav-item ${activeTab === 'received' ? 'active' : ''}`} onClick={() => setActiveTab('received')} type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 12h-6l-2 3h-4l-2-3H2" />
            <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
          </svg>
          <span>Reçus</span>
        </button>
        <button className={`nav-item ${activeTab === 'sent' ? 'active' : ''}`} onClick={() => setActiveTab('sent')} type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
          <span>Envoyés</span>
        </button>
        <button className={`nav-item ${activeTab === 'new' ? 'active' : ''}`} onClick={() => setActiveTab('new')} type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>Nouveau</span>
        </button>
        <button className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')} type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>Réglages</span>
        </button>
      </div>

      {unlockShare && (
        <div className="modal-overlay" onClick={() => setUnlockShare(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">
              {unlockShare.filename}
              <button className="modal-close" onClick={() => setUnlockShare(null)} type="button">×</button>
            </div>
            <div className="modal-body" style={{ padding: '24px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div className="auth-subtitle">Entre le code PIN fourni par {unlockShare.otherPseudo} pour déverrouiller ce fichier.</div>
              {unlockError && <div className="banner banner-error">{unlockError}</div>}
              <PinPad value={unlockPin} onChange={handleUnlockPinChange} error={!!unlockError} disabled={unlocking} />
            </div>
          </div>
        </div>
      )}

      {viewer && (
        <div className="modal-overlay" onClick={closeViewer}>
          <div className="modal-sheet" style={{ maxHeight: '92%', height: '92%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">
              {viewer.meta.filename}
              <button className="modal-close" onClick={closeViewer} type="button">×</button>
            </div>
            <div className="file-preview">
              {viewer.meta.category === 'image' && <img src={viewer.blobUrl} alt={viewer.meta.filename} />}
              {viewer.meta.category === 'video' && <video src={viewer.blobUrl} controls autoPlay />}
              {viewer.meta.category === 'audio' && <audio src={viewer.blobUrl} controls autoPlay style={{ width: '100%', marginTop: 40 }} />}
              {viewer.meta.category === 'pdf' && <iframe src={viewer.blobUrl} title={viewer.meta.filename} />}
              {(viewer.meta.category === 'word' || viewer.meta.category === 'other') && (
                <div className="empty-state">
                  {CATEGORY_ICON[viewer.meta.category] || '📁'}
                  <br />
                  Aperçu non disponible pour ce type de fichier dans le navigateur.
                  {viewer.meta.allowDownload ? ' Télécharge-le pour l\'ouvrir.' : ''}
                </div>
              )}
              {viewer.meta.allowDownload ? (
                <a className="btn-primary" style={{ textDecoration: 'none', textAlign: 'center', margin: 12 }} href={viewer.blobUrl} download={viewer.meta.filename}>
                  Télécharger
                </a>
              ) : (
                <div className="empty-state" style={{ flex: 'none', padding: 12 }}>Téléchargement désactivé par l&apos;expéditeur — aperçu seul.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/components/SessionProvider';

function initials(pseudo) {
  return (pseudo || '?').slice(0, 2);
}

const DEFAULT_EPHEMERAL_SECONDS = 10;

export default function AppPage() {
  const user = useSession();
  const router = useRouter();
  const ephemeralSeconds = user?.settings?.ephemeralSeconds || DEFAULT_EPHEMERAL_SECONDS;

  const [activeTab, setActiveTab] = useState('messages');
  const [conversations, setConversations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [openConv, setOpenConv] = useState(null); // { id, title, subtitle }
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [ephemeral, setEphemeral] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [candidateUsers, setCandidateUsers] = useState([]);
  const [toast, setToast] = useState('');
  const [newRoomOpen, setNewRoomOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomTopic, setNewRoomTopic] = useState('');
  const [newRoomLocked, setNewRoomLocked] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());

  const messagesEndRef = useRef(null);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }

  const loadConversations = useCallback(async () => {
    const res = await fetch('/api/conversations');
    if (res.ok) {
      const data = await res.json();
      setConversations(data.conversations);
    }
  }, []);

  const loadRooms = useCallback(async () => {
    const res = await fetch('/api/rooms');
    if (res.ok) {
      const data = await res.json();
      setRooms(data.rooms);
    }
  }, []);

  useEffect(() => {
    loadConversations();
    loadRooms();
  }, [loadConversations, loadRooms]);

  // Poll conversation list for new previews while on the messages tab (no open thread)
  useEffect(() => {
    if (activeTab !== 'messages' || openConv) return;
    const id = setInterval(loadConversations, 5000);
    return () => clearInterval(id);
  }, [activeTab, openConv, loadConversations]);

  const loadMessages = useCallback(async (convId) => {
    const res = await fetch(`/api/conversations/${convId}/messages`);
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages);
    }
  }, []);

  // Poll open conversation's messages
  useEffect(() => {
    if (!openConv) return;
    loadMessages(openConv.id);
    const id = setInterval(() => loadMessages(openConv.id), 3000);
    return () => clearInterval(id);
  }, [openConv, loadMessages]);

  // Tick every second for ephemeral countdowns while a thread is open
  useEffect(() => {
    if (!openConv) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [openConv]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  async function openConversation(conv) {
    const title = conv.type === 'dm' ? conv.other_pseudo : `# ${conv.room_name}`;
    setOpenConv({ id: conv.id, title, subtitle: conv.type === 'dm' ? 'Message direct' : 'Salon' });
    setMessages([]);
  }

  function closeConversation() {
    setOpenConv(null);
    setMessages([]);
    loadConversations();
  }

  async function sendMessage() {
    const text = messageText.trim();
    if (!text || !openConv) return;
    setMessageText('');
    const res = await fetch(`/api/conversations/${openConv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, ephemeral }),
    });
    if (res.ok) {
      setEphemeral(false);
      loadMessages(openConv.id);
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || "Échec de l'envoi.");
    }
  }

  async function openNewChat() {
    const res = await fetch('/api/users');
    if (res.ok) {
      const data = await res.json();
      setCandidateUsers(data.users);
      setShowNewChat(true);
    }
  }

  async function startDM(targetUserId) {
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId }),
    });
    if (res.ok) {
      const data = await res.json();
      setShowNewChat(false);
      await loadConversations();
      const target = candidateUsers.find((u) => u.id === targetUserId);
      setOpenConv({ id: data.conversationId, title: target?.pseudo || 'Conversation', subtitle: 'Message direct' });
      setMessages([]);
      setActiveTab('messages');
    }
  }

  async function joinRoom(room) {
    const res = await fetch(`/api/rooms/${room.id}/join`, { method: 'POST' });
    if (res.ok) {
      showToast(`Rejoint : ${room.name}`);
      loadRooms();
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Impossible de rejoindre ce salon.');
    }
  }

  async function openRoomConversation(room) {
    setActiveTab('messages');
    setOpenConv({ id: room.conversation_id, title: `# ${room.name}`, subtitle: 'Salon' });
    setMessages([]);
  }

  async function createRoom(e) {
    e.preventDefault();
    const name = newRoomName.trim();
    if (!name) return;
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, topic: newRoomTopic.trim(), locked: newRoomLocked }),
    });
    if (res.ok) {
      setNewRoomName('');
      setNewRoomTopic('');
      setNewRoomLocked(false);
      setNewRoomOpen(false);
      loadRooms();
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Impossible de créer le salon.');
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  }

  if (!user) return null;

  return (
    <div className="app-shell">
      <div className="toast" style={{ opacity: toast ? 1 : 0, transform: toast ? 'translateX(-50%) translateY(0)' : undefined }}>
        {toast}
      </div>

      <div className="chat-header">
        <div className="header-left">
          {openConv && (
            <button className="back-btn" onClick={closeConversation} type="button">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
          )}
          <div>
            <div className="chat-header-title">
              {openConv ? openConv.title : activeTab === 'messages' ? 'Messages' : activeTab === 'rooms' ? 'Salons' : 'Réglages'}
            </div>
            <div className="chat-header-meta">{openConv ? openConv.subtitle : ''}</div>
          </div>
        </div>
        {!openConv && activeTab === 'messages' && (
          <button className="icon-btn" onClick={openNewChat} type="button" title="Nouvelle conversation">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
        )}
      </div>

      {openConv ? (
        <div className="screen active">
          <div className="chat-messages">
            {messages.length === 0 && <div className="empty-state">Aucun message pour l&apos;instant. Dis bonjour !</div>}
            {messages.map((m) => {
              const isMe = m.sender_id === user.id;
              const secondsLeft = m.ephemeral && m.expires_at ? Math.max(0, Math.round((new Date(m.expires_at).getTime() - nowTick) / 1000)) : null;
              return (
                <div key={m.id} className={`msg-row ${isMe ? 'sent' : 'received'}`}>
                  {!isMe && <div className="msg-avatar-small">{initials(m.sender_pseudo)}</div>}
                  <div className={`msg-bubble ${m.ephemeral ? 'msg-ephemeral' : ''}`}>
                    {!isMe && <div className="msg-sender">{m.sender_pseudo}</div>}
                    {m.text}
                    <div className="msg-time">
                      {new Date(m.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      {m.ephemeral && (
                        <div className="ephemeral-label">
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          Éphémère · {secondsLeft}s
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
          <div className="chat-input-area">
            <button
              className={`icon-btn ${ephemeral ? 'active' : ''}`}
              onClick={() => setEphemeral((v) => !v)}
              title={`Message éphémère (${ephemeralSeconds}s)`}
              type="button"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </button>
            <input
              className="chat-input"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
              placeholder={ephemeral ? 'Message éphémère...' : 'Écrire un message...'}
              onCopy={(e) => e.preventDefault()}
              onCut={(e) => e.preventDefault()}
              onPaste={(e) => e.preventDefault()}
            />
            <button className="icon-btn send" onClick={sendMessage} disabled={!messageText.trim()} type="button">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className={`screen ${activeTab === 'messages' ? 'active' : ''}`}>
            {conversations.length === 0 ? (
              <div className="empty-state">
                Aucune conversation.
                <br />
                Touche + pour démarrer une discussion.
              </div>
            ) : (
              <div className="conv-list">
                {conversations.map((c) => (
                  <div className="conv-item" key={c.id} onClick={() => openConversation(c)}>
                    <div className="conv-avatar">{initials(c.type === 'dm' ? c.other_pseudo : c.room_name)}</div>
                    <div className="conv-info">
                      <div className="conv-name">
                        <span>{c.type === 'dm' ? c.other_pseudo : `# ${c.room_name}`}</span>
                        {c.last_message_at && (
                          <span className="conv-time">
                            {new Date(c.last_message_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>
                      <div className="conv-preview">{c.last_message_text || 'Aucun message'}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={`screen ${activeTab === 'rooms' ? 'active' : ''}`}>
            <div className="rooms-header">
              <div>
                <div className="rooms-title">Salons</div>
                <div className="rooms-subtitle">Rejoignez des conversations de groupe</div>
              </div>
            </div>
            {rooms.map((r) => (
              <div className="room-card" key={r.id}>
                <div className="room-name">
                  <span style={{ fontSize: 18 }}>#</span> {r.name}
                  {r.locked ? <span className="room-tag locked">Verrouillé</span> : <span className="room-tag">Ouvert</span>}
                </div>
                {r.topic && <div className="room-topic">{r.topic}</div>}
                <div className="room-meta">
                  <span>{r.member_count} membre(s)</span>
                  {r.is_member ? (
                    <button className="room-action-btn" onClick={() => openRoomConversation(r)} type="button">
                      Ouvrir
                    </button>
                  ) : (
                    <button className="room-action-btn" onClick={() => joinRoom(r)} disabled={r.locked} type="button">
                      {r.locked ? 'Invitation requise' : 'Rejoindre'}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {(user.role === 'admin' || user.can_create_rooms) && (
              <>
                {newRoomOpen ? (
                  <form className="new-room-form" onSubmit={createRoom}>
                    <input
                      type="text"
                      placeholder="Nom du salon"
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                      maxLength={40}
                      required
                    />
                    <input
                      type="text"
                      placeholder="Sujet (optionnel)"
                      value={newRoomTopic}
                      onChange={(e) => setNewRoomTopic(e.target.value)}
                      maxLength={100}
                    />
                    <label>
                      <input type="checkbox" checked={newRoomLocked} onChange={(e) => setNewRoomLocked(e.target.checked)} />
                      Verrouillé (ajout manuel des membres uniquement)
                    </label>
                    <button className="btn-primary" type="submit">Créer</button>
                  </form>
                ) : (
                  <button className="admin-link-btn" style={{ border: '1px dashed #d1d5db', background: 'none' }} onClick={() => setNewRoomOpen(true)} type="button">
                    + Créer un salon
                  </button>
                )}
              </>
            )}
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
              {user.role !== 'admin' && (
                <div className="settings-row">
                  <span>Créer des salons</span>
                  <span className="settings-value">{user.can_create_rooms ? 'Autorisé' : 'Non autorisé'}</span>
                </div>
              )}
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
        </>
      )}

      {!openConv && (
        <div className="bottom-nav">
          <button className={`nav-item ${activeTab === 'messages' ? 'active' : ''}`} onClick={() => setActiveTab('messages')} type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>Messages</span>
          </button>
          <button className={`nav-item ${activeTab === 'rooms' ? 'active' : ''}`} onClick={() => setActiveTab('rooms')} type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>Salons</span>
          </button>
          <button className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')} type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Réglages</span>
          </button>
        </div>
      )}

      {showNewChat && (
        <div className="modal-overlay" onClick={() => setShowNewChat(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">
              Nouvelle conversation
              <button className="modal-close" onClick={() => setShowNewChat(false)} type="button">×</button>
            </div>
            <div className="modal-body">
              {candidateUsers.length === 0 && <div className="empty-state">Aucun autre utilisateur approuvé pour l&apos;instant.</div>}
              {candidateUsers.map((u) => (
                <div className="conv-item" key={u.id} onClick={() => startDM(u.id)}>
                  <div className="conv-avatar">{initials(u.pseudo)}</div>
                  <div className="conv-info">
                    <div className="conv-name">
                      <span>{u.pseudo}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

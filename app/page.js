'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import PinPad from '@/components/PinPad';

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState('user'); // 'user' | 'admin'
  const [mode, setMode] = useState('login'); // 'login' | 'signup' (onglet user)
  const [pseudo, setPseudo] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) router.replace('/app');
        else setChecking(false);
      })
      .catch(() => setChecking(false));
  }, [router]);

  const submit = useCallback(
    async (finalPin) => {
      setSubmitting(true);
      setError('');
      setInfo('');
      try {
        let endpoint;
        let payload;
        if (tab === 'admin') {
          endpoint = '/api/auth/admin-login';
          payload = { pin: finalPin };
        } else {
          if (!pseudo.trim()) {
            setError('Entre ton pseudo avant le code PIN.');
            setPin('');
            setSubmitting(false);
            return;
          }
          endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
          payload = { pseudo: pseudo.trim(), pin: finalPin };
        }

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));

        if (tab === 'user' && mode === 'signup') {
          if (!res.ok) {
            setError(data.error || 'Erreur lors de la création du compte.');
          } else {
            setInfo(data.message);
            setMode('login');
          }
          setPin('');
          return;
        }

        if (!res.ok) {
          if (res.status === 403 && data.status) {
            setInfo(data.error);
          } else {
            setError(data.error || 'Erreur de connexion.');
          }
          setPin('');
          return;
        }

        router.push('/app');
      } catch {
        setError('Erreur réseau, réessaie.');
        setPin('');
      } finally {
        setSubmitting(false);
      }
    },
    [tab, mode, pseudo, router]
  );

  function handlePinChange(value) {
    setPin(value);
    setError('');
    if (value.length === 6) {
      submit(value);
    }
  }

  function switchTab(next) {
    setTab(next);
    setMode('login');
    setPin('');
    setError('');
    setInfo('');
  }

  if (checking) {
    return (
      <div className="app-shell">
        <div className="auth-screen" />
      </div>
    );
  }

  const isAdmin = tab === 'admin';

  return (
    <div className="app-shell">
      <div className="auth-screen">
        <div className="auth-icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
        <div className="auth-title">SecureChat</div>

        <div className="auth-tabs">
          <button type="button" className={`auth-tab ${!isAdmin ? 'active' : ''}`} onClick={() => switchTab('user')}>
            Utilisateur
          </button>
          <button type="button" className={`auth-tab ${isAdmin ? 'active' : ''}`} onClick={() => switchTab('admin')}>
            Admin
          </button>
        </div>

        <div className="auth-subtitle">
          {isAdmin
            ? 'Entre le code PIN administrateur.'
            : mode === 'login'
              ? 'Ton pseudo, puis ton code PIN à 6 chiffres.'
              : 'Choisis un pseudo et un code PIN à 6 chiffres.'}
        </div>

        {error && <div className="banner banner-error">{error}</div>}
        {info && <div className="banner banner-info">{info}</div>}

        {!isAdmin && (
          <div className="field">
            <label htmlFor="pseudo">Pseudo</label>
            <input
              id="pseudo"
              type="text"
              value={pseudo}
              onChange={(e) => setPseudo(e.target.value)}
              placeholder="ex : alex_92"
              maxLength={20}
              disabled={submitting}
              autoComplete="username"
            />
          </div>
        )}

        <PinPad value={pin} onChange={handlePinChange} error={!!error} disabled={submitting} />

        {!isAdmin && (
          <button
            type="button"
            className="auth-toggle"
            onClick={() => {
              setMode((m) => (m === 'login' ? 'signup' : 'login'));
              setPin('');
              setError('');
              setInfo('');
            }}
          >
            {mode === 'login' ? 'Pas de compte ? Créer un compte' : 'Déjà un compte ? Se connecter'}
          </button>
        )}
      </div>
    </div>
  );
}

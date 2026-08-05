'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import PinPad from '@/components/PinPad';

const SECRET_TAP_COUNT = 5;
const SECRET_TAP_WINDOW_MS = 2500;

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [siteName, setSiteName] = useState('SecureShare');
  const [openSignup, setOpenSignup] = useState(true);
  const [tab, setTab] = useState('user'); // 'user' | 'admin' (admin est caché, accès via geste secret)
  const [mode, setMode] = useState('login'); // 'login' | 'signup' (onglet user)
  const [pseudo, setPseudo] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const tapCountRef = useRef(0);
  const tapTimerRef = useRef(null);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) router.replace('/app');
        else setChecking(false);
      })
      .catch(() => setChecking(false));

    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.siteName) setSiteName(data.siteName);
        if (typeof data?.openSignup === 'boolean') setOpenSignup(data.openSignup);
      })
      .catch(() => {});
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

  // Accès admin caché : taper 5 fois sur le logo en moins de 2,5s.
  function handleLogoTap() {
    if (tab === 'admin') return;
    tapCountRef.current += 1;
    clearTimeout(tapTimerRef.current);
    if (tapCountRef.current >= SECRET_TAP_COUNT) {
      tapCountRef.current = 0;
      switchTab('admin');
      return;
    }
    tapTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0;
    }, SECRET_TAP_WINDOW_MS);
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
        <button type="button" className="auth-icon" onClick={handleLogoTap} aria-label={siteName}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </button>
        <div className="auth-title">{siteName}</div>

        {isAdmin && (
          <div className="auth-tabs">
            <button type="button" className="auth-tab active">
              Administrateur
            </button>
            <button type="button" className="auth-tab" onClick={() => switchTab('user')}>
              Retour
            </button>
          </div>
        )}

        <div className="auth-subtitle">
          {isAdmin
            ? 'Accès administrateur — entre le code PIN.'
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

        {!isAdmin && openSignup && (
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

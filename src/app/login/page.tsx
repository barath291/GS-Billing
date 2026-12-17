'use client';

import { FormEvent, useEffect, useState } from 'react';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || loading) return;
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;

      if (!res.ok) {
        setError(data?.error || 'Invalid username or password.');
        setLoading(false);
        return;
      }

      window.location.replace('/');
    } catch {
      setError('Unable to reach server. Please try again.');
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        background: 'var(--bg)'
      }}
    >
      <section
        className="panel"
        style={{
          width: 'min(420px, 100%)',
          padding: '28px'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            marginBottom: '22px'
          }}
        >
          <b className="mark" style={{ flexShrink: 0 }}>
            GS
          </b>
          <div>
            <strong style={{ display: 'block', fontSize: '20px', letterSpacing: '-0.5px' }}>
              G.S. Transport
            </strong>
            <small
              style={{
                fontSize: '11px',
                letterSpacing: '2px',
                color: 'var(--muted)',
                fontWeight: 700
              }}
            >
              FREIGHT DESK · OWNER SIGN IN
            </small>
          </div>
        </div>

        <form onSubmit={handleSubmit} method="post" action="/api/auth/login" style={{ display: 'grid', gap: '14px' }}>
          <label className="field">
            <span>Username</span>
            <input
              type="text"
              name="username"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {error ? (
            <p
              role="alert"
              style={{
                margin: 0,
                padding: '10px 12px',
                borderRadius: '7px',
                background: '#f6e7e5',
                color: '#915050',
                fontSize: '14px',
                fontWeight: 600
              }}
            >
              {error}
            </p>
          ) : null}

          <button className="btn primary" type="submit" disabled={!ready || loading}>
            {loading ? 'Signing in...' : ready ? 'Sign in' : 'Loading...'}
          </button>
        </form>
      </section>
    </main>
  );
}

import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import Dashboard from './components/Dashboard.jsx';
import { api } from './services/api.js';

function Login({ onLogin }) {
  const [email, setEmail] = useState('admin@rootx.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try { const { data } = await api.post('/auth/login', { email, password }); onLogin(data); }
    catch (e) { setError(e.response?.data?.error || 'Could not connect to the RootX API.'); }
    finally { setBusy(false); }
  }
  return <main className="login-page"><div className="login-card"><Brand /><h1>Welcome back</h1><p>Sign in to your engineering workspace.</p><form onSubmit={submit}><label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>{error && <div className="form-error">{error}</div>}<button className="primary-button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in to RootX'}</button></form><div className="login-note">Create the local admin with <code>npm run db:seed</code></div></div></main>;
}

function Brand() { return <div className="brand"><div className="brand-mark"><Activity size={19} strokeWidth={2.5} /></div><span>root<span className="brand-x">x</span></span></div>; }

export default function App() {
  const [session, setSession] = useState(() => {
    const token = localStorage.getItem('rootx_token');
    const user = localStorage.getItem('rootx_user');
    return token && user ? { token, user: JSON.parse(user) } : null;
  });
  const [checking, setChecking] = useState(Boolean(session));
  useEffect(() => {
    if (!session) return;
    api.get('/auth/me').then(({ data }) => { const next = { ...session, user: data.user }; localStorage.setItem('rootx_user', JSON.stringify(data.user)); setSession(next); }).catch(() => { localStorage.removeItem('rootx_token'); localStorage.removeItem('rootx_user'); setSession(null); }).finally(() => setChecking(false));
  }, []);
  function login(data) { localStorage.setItem('rootx_token', data.token); localStorage.setItem('rootx_user', JSON.stringify(data.user)); setSession({ token: data.token, user: data.user }); }
  function logout() { localStorage.removeItem('rootx_token'); localStorage.removeItem('rootx_user'); setSession(null); }
  if (checking) return <div className="loading-screen"><Brand /><span>Loading your workspace…</span></div>;
  return session ? <Dashboard user={session.user} onLogout={logout} /> : <Login onLogin={login} />;
}

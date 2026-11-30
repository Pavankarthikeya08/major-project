import { useState } from 'react';
import { api } from '../services/api.js';
import { useLiveData } from '../services/useLiveData.js';

const roles = ['VIEWER', 'ENGINEER', 'ADMIN'];

export default function Accounts({ user }) {
  const { data, error, reload } = useLiveData('/accounts');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(method, path, body) {
    setActionError('');
    setBusy(true);
    try { await api[method](path, body); reload(); return true; }
    catch (failure) { setActionError(failure.response?.data?.error || 'Could not save account.'); return false; }
    finally { setBusy(false); }
  }
  return <main className="page-content">
    <div className="page-heading"><h1>Accounts</h1></div>
    {(error || actionError) && <p role="alert" className="form-error">{actionError || error}</p>}
    <section className="panel incident-timeline">
      <h2>Create account</h2>
      <form className="simulation-controls" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        if (await save('post', '/accounts', Object.fromEntries(new FormData(form)))) form.reset();
      }}>
        <input name="name" aria-label="Name" placeholder="Name" required minLength={2} maxLength={80} />
        <input name="email" aria-label="Email" placeholder="Email" type="email" required />
        <input name="password" aria-label="Temporary password" placeholder="Password (12+ characters)" type="password"
          autoComplete="new-password" required minLength={12} />
        <select name="role" aria-label="New account role">{roles.map((role) => <option key={role}>{role}</option>)}</select>
        <button className="primary-button" disabled={busy}>Create account</button>
      </form>
    </section>
    <section className="panel incident-timeline">
      <h2>Workspace access</h2>
      {data?.accounts.map((account) => <form className="ops-row" key={`${account.id}:${account.active}:${account.role}`}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          save('patch', `/accounts/${account.id}`, { role: form.get('role'), active: form.has('active') });
        }}>
        <div><strong>{account.name}</strong><small>{account.email}</small></div>
        <select name="role" aria-label={`Role of ${account.name}`} defaultValue={account.role} disabled={account.id === user.id}>
          {roles.map((role) => <option key={role}>{role}</option>)}
        </select>
        <label><input type="checkbox" name="active" defaultChecked={account.active} disabled={account.id === user.id} /> Active</label>
        {account.id !== user.id && <button className="primary-button" disabled={busy}>Save access</button>}
      </form>)}
    </section>
  </main>;
}

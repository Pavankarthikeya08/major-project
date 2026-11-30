import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api.js';
import { useLiveData } from '../services/useLiveData.js';

const labels = { incidents: 'Incidents', services: 'Service health', deployments: 'Deployments',
  remediations: 'Remediations', rules: 'Detection rules' };
const severityLevels = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const states = ['OPEN', 'INVESTIGATING', 'AWAITING_APPROVAL', 'ROOT_CAUSE_IDENTIFIED', 'REMEDIATING', 'RESOLVED', 'CLOSED'];
const date = (value) => new Date(value).toLocaleString();

function Rule({ rule, admin, mutate }) {
  return <form key={rule.id} className="ops-row" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    mutate('patch', `/detection-rules/${rule.id}`, {
      threshold: Number(data.get('threshold')), enabled: data.has('enabled'), severity: data.get('severity'),
    });
  }}>
    <div><strong>{rule.name}</strong><small>{rule.metric}</small></div>
    {admin ? <>
      <label>Threshold <input name="threshold" type="number" min="0" max="100000" step="any" required defaultValue={rule.threshold} /></label>
      <select name="severity" aria-label="Severity" defaultValue={rule.severity}>{severityLevels.map((level) => <option key={level}>{level}</option>)}</select>
      <label><input type="checkbox" name="enabled" defaultChecked={rule.enabled} /> Enabled</label>
      <button className="primary-button">Save</button>
    </> : <span>{rule.operator} {rule.threshold} · {rule.severity} · {rule.enabled ? 'Enabled' : 'Disabled'}</span>}
  </form>;
}

export default function Operations({ view, user }) {
  const [filters, setFilters] = useState({ severity: '', status: '' });
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState('');
  const navigate = useNavigate();
  const canOperate = ['ADMIN', 'ENGINEER'].includes(user.role);
  const params = new URLSearchParams(Object.entries({ ...filters, page }).filter(([, value]) => value));
  const path = view === 'incidents' ? `/incidents?${params}` : view === 'rules' ? '/detection-rules' : labels[view] ? `/${view}` : null;
  const { data, error, reload } = useLiveData(path);
  const { data: serviceData } = useLiveData(view === 'incidents' && canOperate ? '/services' : null);

  async function mutate(method, target, body) {
    setActionError('');
    try {
      const result = await api[method](target, body);
      if (method === 'post' && result.data.incident) navigate(`/incidents/${result.data.incident.id}`);
      else reload();
    } catch (failure) { setActionError(failure.response?.data?.error || 'The operation failed.'); }
  }

  if (!path) return <main className="page-content"><h1>Page not found</h1><Link to="/">Overview</Link></main>;
  return <main className="page-content">
    <div className="page-heading"><h1>{labels[view]}</h1></div>
    {(error || actionError) && <p role="alert" className="form-error">{actionError || error}</p>}
    {view === 'incidents' && <>
      <div className="simulation-controls">
        {Object.entries({ status: states, severity: severityLevels }).map(([key, values]) =>
          <select key={key} value={filters[key]} aria-label={key} onChange={(event) => {
            setFilters({ ...filters, [key]: event.target.value }); setPage(1);
          }}><option value="">All {key === 'status' ? 'statuses' : 'severities'}</option>
            {values.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
          </select>)}
      </div>
      {serviceData && <details className="panel incident-timeline"><summary>Open a manual incident</summary>
        <form className="simulation-controls" onSubmit={(event) => {
          event.preventDefault();
          mutate('post', '/incidents', Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <input name="title" aria-label="Title" placeholder="Title" minLength={3} maxLength={120} required />
          <input name="description" aria-label="Description" placeholder="Description" minLength={3} maxLength={2000} required />
          <select name="serviceId" aria-label="Service">{serviceData.services.map((service) => <option key={service.id} value={service.id}>{service.displayName}</option>)}</select>
          <select name="severity" aria-label="Severity">{severityLevels.map((level) => <option key={level}>{level}</option>)}</select>
          <button className="primary-button">Create incident</button>
        </form>
      </details>}
    </>}
    <section className="panel incident-timeline">
      {!data && !error && <p>Loading…</p>}
      {view === 'incidents' && data?.incidents?.map((item) => <div key={item.id} className="ops-row">
        <Link className="incident-link" to={`/incidents/${item.id}`}>{item.title}</Link>
        <span>{item.service.displayName} · {item.severity} · {item.status.replaceAll('_', ' ')}</span>
      </div>)}
      {view === 'incidents' && data && <>
        {!data.incidents.length && <p>No incidents match these filters.</p>}
        <div className="simulation-controls">
          <button className="primary-button" onClick={() => setPage(page - 1)} disabled={page < 2}>Previous</button>
          <span>Page {page} · {data.total} incidents</span>
          <button className="primary-button" onClick={() => setPage(page + 1)} disabled={page * 25 >= data.total}>Next</button>
        </div>
      </>}
      {data?.services?.map((item) => <div key={item.id} className="ops-row"><strong>{item.displayName}</strong><span>{item.health}</span></div>)}
      {data?.deployments?.length === 0 && <p>No simulated deployments recorded.</p>}
      {data?.deployments?.map((item) => <div key={item.id} className="ops-row">
        <strong>{item.service.displayName} · {item.version}</strong><span>{item.summary} · {date(item.deployedAt)}</span>
      </div>)}
      {data?.approvals?.length === 0 && <p>No remediation requests.</p>}
      {data?.approvals?.map((item) => <div key={item.id} className="ops-row">
        <Link className="incident-link" to={`/incidents/${item.incident.id}`}>{item.incident.title}</Link>
        <span>{item.actionKey.replaceAll('_', ' ')} · {item.status}</span>
      </div>)}
      {data?.rules?.map((rule) => <Rule key={`${rule.id}-${rule.updatedAt}`} rule={rule} admin={user.role === 'ADMIN'} mutate={mutate} />)}
    </section>
  </main>;
}

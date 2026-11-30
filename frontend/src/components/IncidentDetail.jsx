import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveData } from '../services/useLiveData.js';
import InvestigationPanel from './InvestigationPanel.jsx';
import { api } from '../services/api.js';

const dateTime = (value) => new Date(value).toLocaleString();
const eventName = {
  THRESHOLD_BREACH: 'Threshold crossed',
  SIMULATION_RESET: 'Simulation reset',
};

export default function IncidentDetail({ id, user }) {
  const { data, error, reload } = useLiveData(`/incidents/${encodeURIComponent(id)}`);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const incident = data?.incident;
  const canOperate = ['ADMIN', 'ENGINEER'].includes(user.role);
  async function mutate(method, path, body = {}) {
    setActionError('');
    setBusy(true);
    try { await api[method](path, body); reload(); }
    catch (failure) { setActionError(failure.response?.data?.error || 'Could not complete the operation.'); }
    finally { setBusy(false); }
  }

  return <main className="page-content">
    <Link to="/" className="incident-link">← Incident overview</Link>
    {(error || actionError) && <p role="alert" className="form-error">{actionError || error}</p>}
    {!incident && !error && <p>Loading incident…</p>}
    {incident && <>
      <div className="page-heading"><div>
        <p className="eyebrow">{incident.service.displayName} · {incident.severity}</p>
        <h1>{incident.title}</h1>
        <p>{incident.description}</p>
      </div></div>
      <dl className="incident-facts">
        <div><dt>Status</dt><dd>{incident.status.replaceAll('_', ' ')}</dd></div>
        <div><dt>Opened</dt><dd>{dateTime(incident.openedAt)}</dd></div>
        {incident.resolvedAt && <div><dt>Resolved</dt><dd>{dateTime(incident.resolvedAt)}</dd></div>}
      </dl>
      {canOperate && incident.status === 'RESOLVED' && <button className="primary-button" disabled={busy}
        onClick={() => mutate('patch', `/incidents/${id}`, { status: 'CLOSED' })}>Close incident</button>}
      <InvestigationPanel incident={incident} canOperate={canOperate} busy={busy} mutate={mutate} />
      <section className="panel incident-timeline">
        <h2>Event timeline</h2>
        {!incident.events.length && <p>No events recorded.</p>}
        <ol>
          {incident.events.map((event) => <li key={event.id}>
            <div><strong>{eventName[event.type] || event.type}</strong> · <time dateTime={event.createdAt}>{dateTime(event.createdAt)}</time></div>
            <p>{event.message}</p>
            {event.metadata?.geminiSummary && <p>Gemini summary: {event.metadata.geminiSummary}</p>}
            {typeof event.metadata?.verified === 'boolean' && <p>Recovery sample {event.metadata.value} {event.metadata.unit} · Threshold {event.metadata.threshold} {event.metadata.unit}</p>}
            {event.type === 'THRESHOLD_BREACH' && event.metadata &&
              <p>Observed {event.metadata.value} {event.metadata.unit ?? 'ms'} · Threshold {event.metadata.threshold} {event.metadata.unit ?? 'ms'}</p>}
          </li>)}
        </ol>
      </section>
    </>}
  </main>;
}

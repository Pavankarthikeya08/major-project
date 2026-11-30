import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';

const dateTime = (value) => new Date(value).toLocaleString();
const eventName = {
  THRESHOLD_BREACH: 'Threshold crossed',
  SIMULATION_RESET: 'Simulation reset',
};

export default function IncidentDetail({ id }) {
  const [incident, setIncident] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function refresh() {
      try {
        const { data } = await api.get(`/incidents/${encodeURIComponent(id)}`, {
          timeout: 10000, signal: controller.signal,
        });
        setIncident(data.incident);
        setError('');
      } catch (failure) {
        if (controller.signal.aborted) return;
        setError(failure.response?.data?.error || 'Could not load the incident.');
        if ([401, 404].includes(failure.response?.status)) return;
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 2000);
    }
    refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id]);

  return <main className="page-content">
    <Link to="/" className="incident-link">← Incident overview</Link>
    {error && <p role="alert" className="form-error">{error}</p>}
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
      <section className="panel incident-timeline">
        <h2>Event timeline</h2>
        {!incident.events.length && <p>No events recorded.</p>}
        <ol>
          {incident.events.map((event) => <li key={event.id}>
            <div><strong>{eventName[event.type] || event.type}</strong> · <time dateTime={event.createdAt}>{dateTime(event.createdAt)}</time></div>
            <p>{event.message}</p>
            {event.type === 'THRESHOLD_BREACH' && event.metadata &&
              <p>Observed {event.metadata.value} {event.metadata.unit ?? 'ms'} · Threshold {event.metadata.threshold} {event.metadata.unit ?? 'ms'}</p>}
          </li>)}
        </ol>
      </section>
    </>}
  </main>;
}

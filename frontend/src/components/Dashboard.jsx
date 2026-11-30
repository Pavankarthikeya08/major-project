import { useState } from 'react';
import { Link, useMatch } from 'react-router-dom';
import { useLiveData } from '../services/useLiveData.js';
import Accounts from './Accounts.jsx';
import Operations from './Operations.jsx';
import IncidentDetail from './IncidentDetail.jsx';
import { Activity, TriangleAlert } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts';
import { api } from '../services/api.js';

const time = (value) => new Date(value).toLocaleTimeString();
const errorText = (error) => error.response?.data?.error || 'Could not reach the RootX API.';

export default function Dashboard({ user, onLogout }) {
  const incidentId = useMatch('/incidents/:id')?.params.id;
  const [selectedScenario, setSelectedScenario] = useState('');
  const operations = useMatch('/operations/:view')?.params.view;
  const { data: overview, error: loadError, reload } = useLiveData(incidentId || operations ? null : '/incident-overview');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  async function changeSimulation(action) {
    setBusy(true);
    setActionError('');
    try {
      await api.post(`/simulation/${action}`, { scenario: choice }, { timeout: 10000 });
      reload();
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  const { simulation, incidents, activeCount, criticalCount, resolvedCount, averageResolutionSeconds } = overview || {};
  const options = simulation?.availableScenarios ?? [];
  const choice = selectedScenario || options[0]?.id || '';
  const displayedScenario = options.find(({ id }) => id === simulation?.scenarioId);
  const samples = simulation?.samples || [];
  const canOperate = ['ADMIN', 'ENGINEER'].includes(user.role);
  const status = simulation?.active ? displayedScenario?.label || 'Running' : 'Idle';

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark"><Activity size={18} /></span>RootX</div>
      <nav className="app-nav" aria-label="Workspace">
        <Link to="/">Overview</Link><Link to="/operations/incidents">Incidents</Link>
        <Link to="/operations/services">Services</Link><Link to="/operations/deployments">Deployments</Link>
        <Link to="/operations/remediations">Remediations</Link><Link to="/operations/rules">Rules</Link>
        {user.role === 'ADMIN' && <Link to="/operations/accounts">Accounts</Link>}
      </nav>
      <div className="top-actions">
        <span>{user.name} · {user.role}</span>
        <button className="primary-button" onClick={onLogout}>Sign out</button>
      </div>
    </header>
    {incidentId ? <IncidentDetail id={incidentId} key={incidentId} user={user} /> : operations === 'accounts' && user.role === 'ADMIN' ? <Accounts user={user} /> : operations ? <Operations view={operations} key={operations} user={user} /> : <main className="page-content">
      <div className="page-heading">
        <div><div className="eyebrow">LOCAL SIMULATION</div><h1>Incident overview</h1></div>
        {simulation?.enabled && canOperate && <div className="simulation-controls">
          {!simulation.active && <select aria-label="Simulation scenario" value={choice}
            onChange={(event) => setSelectedScenario(event.target.value)}>
            {options.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
          </select>}
          <button className="primary-button" disabled={busy || Boolean(loadError) || !choice}
            onClick={() => changeSimulation(simulation.active ? 'reset' : 'trigger')}>
            <TriangleAlert size={16} /> {simulation.active ? 'Reset simulation' : 'Trigger scenario'}
          </button>
        </div>}
      </div>
      {(loadError || actionError) && <p role="alert" className="form-error">{actionError || loadError}</p>}
      {!overview ? <p>{loadError ? 'Waiting for the API to recover.' : 'Loading incident data…'}</p> : <>
        <div className="stat-grid">
          <section className="stat-card"><div className="stat-label">Active incidents</div><div className="stat-value">{activeCount}</div></section>
          <section className="stat-card"><div className="stat-label">Critical open</div><div className="stat-value">{criticalCount}</div></section>
          <section className="stat-card"><div className="stat-label">Resolved</div><div className="stat-value">{resolvedCount}</div>
            {averageResolutionSeconds !== null && <div className="stat-note">Average {Math.round(averageResolutionSeconds)} seconds</div>}
          </section>
          <section className="stat-card"><div className="stat-label">Simulation</div><div className="stat-value">{simulation.enabled ? status : 'Disabled'}</div></section>
        </div>
        <div className="content-grid">
          <section className="panel">
            <div className="panel-header"><div><h2>Incident history</h2><p>Latest 25 incidents</p></div></div>
            <div className="incident-list">
              {!incidents.length && <p>No incidents recorded yet.</p>}
              {incidents.map((incident) => <article className="incident-row" key={incident.id}>
                <div className="incident-info">
                  <Link className="incident-link" to={`/incidents/${incident.id}`}>{incident.title}</Link>
                  <div className="incident-meta">{incident.service.displayName} · {new Date(incident.openedAt).toLocaleString()}</div>
                  <p>{incident.description}</p>
                </div>
                <span className="pill orange">{incident.severity}</span>
                <span className={`status ${incident.status.toLowerCase()}`}>{incident.status.replaceAll('_', ' ')}</span>
              </article>)}
            </div>
          </section>
          <section className="panel">
            <div className="panel-header"><div><h2>{displayedScenario?.chartTitle || 'Simulation telemetry'}</h2><p>Latest simulation run</p></div></div>
            {samples.length ? <ResponsiveContainer width="100%" height={200}>
              <LineChart data={samples}>
                <XAxis dataKey="at" tickFormatter={time} minTickGap={30} />
                <YAxis width={55} />
                <Tooltip labelFormatter={time} formatter={(value) => [`${value} ${displayedScenario?.unit ?? ''}`, displayedScenario?.chartTitle]} />
                <Line dataKey="value" name="Measurement" stroke="#a293ff" isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer> : <p className="incident-list">Trigger a scenario to collect telemetry.</p>}
          </section>
        </div>
      </>}
    </main>}
  </div>;
}

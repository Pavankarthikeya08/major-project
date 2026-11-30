import { useState } from 'react';

function Approval({ approval, incident, canOperate, busy, mutate }) {
  const actions = approval.status === 'PENDING' ? ['approve', 'reject', 'cancel']
    : approval.status === 'APPROVED' && incident.status === 'AWAITING_APPROVAL' ? ['execute'] : [];
  return <section>
    <h3>{approval.actionKey.replaceAll('_', ' ')}</h3>
    <p>{approval.status} · {approval.reason}</p>
    {approval.result && <p>{approval.result.verified ? 'Recovery verified' : 'Recovery not verified'}</p>}
    {canOperate && <div className="simulation-controls">
      {actions.map((action) => <button className="primary-button" key={action} disabled={busy}
        onClick={() => mutate('post', `/remediations/${approval.id}/${action}`)}>{action === 'execute' ? 'Execute in simulator' : action}</button>)}
    </div>}
    {approval.auditLogs?.length > 0 && <details><summary>Audit trail</summary><ul>
      {approval.auditLogs.map((entry) => <li key={entry.id}>{entry.action} · {new Date(entry.createdAt).toLocaleString()}</li>)}
    </ul></details>}
  </section>;
}

export default function InvestigationPanel({ incident, canOperate, busy, mutate }) {
  const [question, setQuestion] = useState('');
  const [evidenceType, setEvidenceType] = useState('');
  const run = incident.investigations[0];
  const evidence = incident.evidence.filter((item) => !evidenceType || item.type === evidenceType);
  const types = [...new Set(incident.evidence.map(({ type }) => type))];

  return <section className="panel incident-timeline">
    <h2>Investigation</h2>
    {run ? <p>Latest run: <strong>{run.status}</strong>{run.status === 'COMPLETED' && ` · ${run.provider}`}</p>
      : <p>No investigation runs recorded.</p>}
    {run?.question && <p>Question: {run.question}</p>}
    {run?.errorMessage && <p role="alert">{run.errorMessage}</p>}
    {canOperate && ['OPEN', 'ROOT_CAUSE_IDENTIFIED'].includes(incident.status) &&
      <form className="simulation-controls" onSubmit={(event) => {
        event.preventDefault();
        mutate('post', `/incidents/${incident.id}/investigate`, question.trim() ? { question: question.trim() } : {});
      }}>
        <input aria-label="Investigation question" placeholder="What caused this incident?" maxLength={1000}
          value={question} onChange={(event) => setQuestion(event.target.value)} />
        <button className="primary-button" disabled={busy}>Run investigation</button>
      </form>}
    {canOperate && ['QUEUED', 'RUNNING'].includes(run?.status) && <button className="primary-button" disabled={busy}
      onClick={() => mutate('post', `/investigations/${run.id}/cancel`)}>Cancel investigation</button>}
    {incident.rootCauses.map((cause) => <section key={cause.id}>
      <h3>{cause.title}</h3><p>{cause.explanation}</p>
      <p><strong>{cause.confidence}/100 confidence</strong> · {cause.confidenceReason}</p>
      <ul>{cause.evidenceLinks.map(({ evidenceId }) => {
        const item = incident.evidence.find(({ id }) => id === evidenceId);
        return item && <li key={evidenceId}><a className="incident-link" href={`#evidence-${item.id}`}
          onClick={(event) => {
            event.preventDefault();
            setEvidenceType('');
            requestAnimationFrame(() => document.getElementById(`evidence-${item.id}`)?.scrollIntoView());
          }}>{item.summary}</a></li>;
      })}</ul>
    </section>)}
    {incident.recommendations.slice(0, 1).map((item) => <section key={item.id}>
      <h3>Recommendation</h3><p>{item.description} {item.expectedOutcome}</p><p>{item.sideEffects}</p>
    </section>)}
    {incident.approvals.map((approval) => <Approval key={approval.id} {...{ approval, incident, canOperate, busy, mutate }} />)}
    <h3>Evidence explorer</h3>
    {types.length > 0 && <select aria-label="Evidence type" value={evidenceType} onChange={(event) => setEvidenceType(event.target.value)}>
      <option value="">All evidence</option>{types.map((type) => <option key={type}>{type}</option>)}
    </select>}
    {!evidence.length && <p>No telemetry captured for this incident.</p>}
    {evidence.map((item) => <details id={`evidence-${item.id}`} key={item.id}>
      <summary>{item.type} · {item.summary}</summary>
      <p>{item.source} · {new Date(item.observedAt).toLocaleString()}</p>
      <pre>{JSON.stringify(item.payload, null, 2)}</pre>
    </details>)}
  </section>;
}

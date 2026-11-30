from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer,
    Table, TableStyle, Flowable, KeepTogether, PageBreak)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from pathlib import Path

OUT = Path(__file__).with_name('rootx_ieee_conference_paper.pdf')
PAGE_W, PAGE_H = letter
BLUE = HexColor('#173B63')
INK = HexColor('#15191e')
MID = HexColor('#516170')
LIGHT = HexColor('#eaf0f6')

class Diagram(Flowable):
    def __init__(self, width=3.22*inch, height=1.48*inch):
        super().__init__(); self.width=width; self.height=height
    def draw(self):
        c=self.canv; w=self.width; h=self.height
        boxes=[(0.03*w,.59*h,.20*w,.25*h,'Web UI','React'),(.27*w,.59*h,.20*w,.25*h,'API','Express'),(.52*w,.59*h,.20*w,.25*h,'Queue','Redis'),(.77*w,.59*h,.20*w,.25*h,'Worker','BullMQ'),(.27*w,.12*h,.20*w,.25*h,'Records','PostgreSQL'),(.62*w,.12*h,.20*w,.25*h,'Evidence','MCP tools')]
        for x,y,bw,bh,title,sub in boxes:
            c.setFillColor(LIGHT); c.setStrokeColor(BLUE); c.roundRect(x,y,bw,bh,4,fill=1,stroke=1)
            c.setFillColor(BLUE); c.setFont('Helvetica-Bold',6.8); c.drawCentredString(x+bw/2,y+bh*.62,title)
            c.setFillColor(MID); c.setFont('Helvetica',6.2); c.drawCentredString(x+bw/2,y+bh*.26,sub)
        c.setStrokeColor(MID); c.setLineWidth(.8)
        def line(a,b): c.line(a[0]*w,a[1]*h,b[0]*w,b[1]*h)
        line((.23,.715),(.27,.715)); line((.47,.715),(.52,.715)); line((.72,.715),(.77,.715))
        line((.37,.59),(.37,.37)); line((.87,.59),(.72,.37)); line((.47,.245),(.62,.245))
        for x,y,d in [(.27,.715,0),(.52,.715,0),(.77,.715,0),(.37,.37,1),(.72,.37,1),(.62,.245,1)]:
            c.setFillColor(MID); p=c.beginPath(); p.moveTo(x*w,y*h); p.lineTo((x*w)+(3 if d==0 else -3),y*h+2); p.lineTo((x*w)+(3 if d==0 else -3),y*h-2); p.close(); c.drawPath(p,fill=1,stroke=0)
        c.setFont('Helvetica-Oblique',6.1); c.setFillColor(MID)
        c.drawCentredString(.50*w,.94*h,'Operator approval gates simulator-only remediation')

class FlowDiagram(Flowable):
    def __init__(self,width=3.22*inch,height=1.18*inch): super().__init__(); self.width=width; self.height=height
    def draw(self):
        c=self.canv; w=self.width; h=self.height
        labels=['Trigger','Capture','Correlate','Approve','Execute','Verify']
        bw=.145*w; gap=.025*w; y=.43*h
        for i,lab in enumerate(labels):
            x=.012*w+i*(bw+gap)
            c.setFillColor(LIGHT); c.setStrokeColor(BLUE); c.roundRect(x,y,bw,.29*h,3,fill=1,stroke=1)
            c.setFillColor(INK); c.setFont('Helvetica-Bold',6.1); c.drawCentredString(x+bw/2,y+.11*h,lab)
            if i<5:
                xx=x+bw; c.setStrokeColor(MID); c.line(xx,y+.145*h,xx+gap,y+.145*h)
        c.setFont('Helvetica',6.2); c.setFillColor(MID)
        c.drawCentredString(.5*w,.1*h,'Recovery is accepted only when the new sample satisfies the rule.')

class PaperDoc(BaseDocTemplate):
    def __init__(self, path):
        super().__init__(str(path), pagesize=letter, leftMargin=.68*inch,rightMargin=.68*inch,topMargin=.48*inch,bottomMargin=.55*inch)
        gutter=.22*inch; cw=(PAGE_W-self.leftMargin-self.rightMargin-gutter)/2
        titleframe=Frame(self.leftMargin, PAGE_H-1.75*inch, PAGE_W-self.leftMargin-self.rightMargin, 1.2*inch,id='title',leftPadding=0,rightPadding=0,topPadding=0,bottomPadding=0,showBoundary=0)
        left1=Frame(self.leftMargin,.55*inch,cw,PAGE_H-1.9*inch,id='left1',leftPadding=1,rightPadding=1,topPadding=2,bottomPadding=2)
        right1=Frame(self.leftMargin+cw+gutter,.55*inch,cw,PAGE_H-1.9*inch,id='right1',leftPadding=1,rightPadding=1,topPadding=2,bottomPadding=2)
        left=Frame(self.leftMargin,.55*inch,cw,PAGE_H-1.25*inch,id='left',leftPadding=1,rightPadding=1,topPadding=2,bottomPadding=2)
        right=Frame(self.leftMargin+cw+gutter,.55*inch,cw,PAGE_H-1.25*inch,id='right',leftPadding=1,rightPadding=1,topPadding=2,bottomPadding=2)
        self.addPageTemplates([PageTemplate(id='First',frames=[titleframe,left1,right1],onPage=self.decorate),PageTemplate(id='Later',frames=[left,right],onPage=self.decorate)])
    def afterPage(self):
        if self.page==1: self.handle_nextPageTemplate('Later')
    def decorate(self,canv,doc):
        canv.saveState(); canv.setTitle('RootX: Evidence-Grounded Incident Investigation and Guarded Recovery'); canv.setAuthor('R. T. Pavan Karthikeya'); canv.setSubject('IEEE-style conference manuscript'); canv.setFillColor(MID); canv.setFont('Helvetica',7)
        canv.drawString(self.leftMargin,.32*inch,'RootX | IEEE-style conference manuscript')
        canv.drawRightString(PAGE_W-self.rightMargin,.32*inch,str(doc.page))
        canv.setStrokeColor(HexColor('#c7d1dc')); canv.line(self.leftMargin,.43*inch,PAGE_W-self.rightMargin,.43*inch)
        canv.restoreState()

styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='TitleX',parent=styles['Title'],fontName='Helvetica-Bold',fontSize=18,leading=21,alignment=TA_CENTER,textColor=INK,spaceAfter=7))
styles.add(ParagraphStyle(name='AuthorX',fontName='Helvetica',fontSize=9,leading=11,alignment=TA_CENTER,textColor=INK,spaceAfter=3))
styles.add(ParagraphStyle(name='AbstractX',fontName='Times-Roman',fontSize=8.5,leading=10.5,alignment=TA_JUSTIFY,spaceAfter=4))
styles.add(ParagraphStyle(name='HeadingX',fontName='Helvetica-Bold',fontSize=9.2,leading=11,textColor=BLUE,spaceBefore=5,spaceAfter=3,keepWithNext=True))
styles.add(ParagraphStyle(name='SubHeadingX',fontName='Helvetica-Bold',fontSize=8.2,leading=9.5,textColor=INK,spaceBefore=3,spaceAfter=2,keepWithNext=True))
styles.add(ParagraphStyle(name='BodyX',fontName='Times-Roman',fontSize=9.6,leading=11.8,alignment=TA_JUSTIFY,spaceAfter=4.2,allowWidows=0,allowOrphans=0))
styles.add(ParagraphStyle(name='CaptionX',fontName='Helvetica',fontSize=7.3,leading=8.7,alignment=TA_CENTER,textColor=INK,spaceBefore=2,spaceAfter=5))
styles.add(ParagraphStyle(name='RefX',fontName='Times-Roman',fontSize=7.25,leading=8.6,leftIndent=12,firstLineIndent=-12,spaceAfter=2.4))
styles.add(ParagraphStyle(name='KeyX',fontName='Times-Roman',fontSize=8.2,leading=10,alignment=TA_LEFT,spaceAfter=2))

story=[]
def p(text,style='BodyX'): story.append(Paragraph(text,styles[style]))
def h(text): p(text,'HeadingX')
def sh(text): p(text,'SubHeadingX')
def fig(obj,cap): story.extend([obj,Paragraph(cap,styles['CaptionX'])])
def para(text): p(text)

story += [Paragraph('RootX: Evidence-Grounded Incident Investigation and Guarded Recovery in a Local SRE Simulator',styles['TitleX']),
Paragraph('R. T. Pavan Karthikeya<br/>CVR College of Engineering, Hyderabad, India',styles['AuthorX']),Spacer(1,4)]
p('<b>Abstract—</b>Incident response in distributed services requires operators to combine signals from metrics, logs, traces, databases, caches, and deployment history while avoiding unsafe changes during diagnosis. This paper presents RootX, a local, deterministic simulator for investigating service incidents and practicing controlled recovery. RootX generates five failure scenarios, detects threshold breaches, stores incident evidence in PostgreSQL, and dispatches investigation work through Redis and BullMQ. A worker invokes an incident-scoped, read-only Model Context Protocol (MCP) server to retrieve evidence. A rule-based correlator proposes a cause only when the triggering metric, trace-linked log, and scenario-specific supporting evidence agree. A confidence score is a transparent heuristic, not a calibrated probability. Remediation requires authenticated human approval and a separate execution request; execution changes only simulator state and is verified against a fresh measurement. We describe the architecture, workflow, implementation, and functional verification. Tests cover the five scenarios and key authorization and state-transition paths, while unit tests and the frontend production build pass. The current evaluation establishes functional coverage in a controlled simulator; it does not establish diagnostic accuracy on production incidents, operational performance at scale, or live infrastructure safety.')
p('<b>Index Terms—</b>incident management, site reliability engineering, observability, Model Context Protocol, human approval, simulation, remediation.', 'KeyX')
h('I. INTRODUCTION')
para('Modern service incidents produce evidence across multiple systems. A latency alert alone rarely identifies whether the cause is a slow database query, cache pressure, an application regression, worker saturation, or resource exhaustion. An operator must correlate observations, establish a plausible causal chain, decide what action is permitted, and check whether service behavior actually recovers. Incident-response guidance emphasizes preparation, detection, response, and recovery as coordinated risk-management activities [1]. Yet building a safe environment to practice this full loop is difficult: reproducing failures on live services creates risk, and isolated dashboards do not exercise approval, evidence provenance, and post-action verification together.')
para('RootX addresses this training and demonstration gap with a local simulator that turns a configured signal into an incident, gathers a bounded evidence snapshot, produces an evidence-linked hypothesis, and runs an approved simulated action. Its design deliberately separates detection, investigation, approval, execution, and verification. The system does not connect to production services or change live infrastructure. In its default configuration, it uses deterministic rules rather than a language model; optional Gemini-based summarization is an extension and was not included in the reported verification.')
para('This paper makes three contributions. First, it describes a reproducible full-stack incident workflow in which evidence collection is isolated behind a read-only MCP interface. Second, it specifies a conservative correlation rule and explicit approval gate around simulated actions. Third, it reports functional verification across five representative scenarios and states the limits of that evidence. RootX is a teaching and prototyping artifact rather than a validated autonomous operations system.')
h('II. BACKGROUND AND DESIGN GOALS')
para('A. Incident response and observability')
para('Incident response is a lifecycle that connects preparation, detection, response, and recovery; organizational processes and technical controls must work together [1]. In service operations, observability commonly combines metrics, logs, and traces because the signals answer different questions: metrics summarize behavior over time, logs record events, and traces link work across components. RootX uses these signal types alongside database, cache, and deployment observations. Its evidence model is intentionally synthetic and scenario-bounded; it supports workflow experiments but is not a substitute for instrumentation or a production telemetry platform.')
para('B. Bounded tool access')
para('MCP defines a protocol for exposing tools and context to model clients [2]. RootX uses an MCP server as an adapter between an investigation worker and a fixed incident snapshot. The server exposes read operations only, reducing the capabilities available during diagnosis. The application, rather than the model, controls the permitted remediation actions. This is a defense-in-depth choice: protocol-level tool access is not equivalent to authorization to modify infrastructure.')
para('C. Design goals')
para('The system targets five goals: (1) repeatable creation of representative incidents; (2) evidence with stable links to the incident timeline; (3) a conservative, explainable hypothesis; (4) human control over simulated state changes; and (5) visible recovery verification and audit history. The corresponding non-goals are production integrations, causal inference, performance benchmarking, and automatic real-world remediation.')
h('III. SYSTEM ARCHITECTURE')
para('RootX is a browser-based dashboard backed by an Express API, PostgreSQL, Redis/BullMQ, a worker, and an MCP evidence server. React/Vite renders incidents, telemetry, investigation findings, approvals, and event history. The API handles authentication, role checks, scenario triggers, detection, and workflow transitions. PostgreSQL is the system of record for users, rules, incidents, evidence, recommendations, approvals, simulation state, and audit records. Redis carries investigation and execution jobs. The worker reconciles eligible records with queued work and retries bounded failures. Socket.IO publishes change notifications; authenticated REST requests reload authoritative data. Prometheus and a provisioned Grafana dashboard expose application-level operational metrics [3]. Fig. 1 shows these components and the read-only evidence boundary.')
fig(Diagram(), 'Fig. 1. RootX components and trust boundary. The worker reads an incident-scoped evidence snapshot through MCP; remediation remains in the application workflow and simulator.')
para('The MCP server is launched as a child process of the worker and scoped to one incident. It offers typed read tools for the saved evidence snapshot; it has no remediation tool. This boundary narrows the diagnosis component’s authority and keeps evidence retrieval separate from action execution. It does not by itself guarantee safe behavior: access control, validation, and transactional state checks remain necessary in the API and worker.')
para('RootX uses transaction-level coordination for competing scenario triggers and workflow changes. PostgreSQL stores authoritative state, while Redis is a delivery mechanism; explicit locking provides transaction-level coordination [4]. Stable job identifiers and reconciliation allow pending records to be rediscovered after worker interruption. BullMQ supports retry and backoff configuration for failed jobs [5]. The workflow treats these mechanisms as reliability aids, not as a proof of exactly-once execution; state checks and idempotent transitions protect application-level invariants.')
para('The evidence snapshot provides a temporal boundary. Investigation uses records captured for the incident rather than an unrestricted search over changing live systems. This makes runs easier to reproduce and keeps evidence links stable for review. The tradeoff is that a snapshot can become stale if a real system changes after capture. A future live integration should report timestamps, source identity, and freshness explicitly, and require an operator to decide whether evidence must be refreshed before an action.')
para('The architecture defines a narrow trust boundary. Browser requests are authenticated and checked against role permissions. The evidence process receives a single incident identifier and tools for reading saved records; it does not receive general database credentials through a model-facing tool. The API validates the requested action against the active scenario, while the worker verifies that approval is still current at execution time. A duplicate or stale request should therefore fail a state check instead of silently repeating a transition. These controls are useful for demonstrating workflow constraints, although they do not replace an external security review.')
para('The application has two distinct planes. The control plane contains users, detection rules, incident transitions, and approvals. The simulation plane contains generated measurements and predeclared scenario actions. This separation prevents a successful demo from being mistaken for a live infrastructure change. PostgreSQL transactions keep related records, such as an approval transition and its audit event, together. Redis can lose or redeliver work without becoming the authority for whether an action is allowed; the worker consults persisted state before processing.')
h('IV. INVESTIGATION AND RESPONSE WORKFLOW')
para('Fig. 2 summarizes the ordered incident lifecycle from detection through recovery verification.')
fig(FlowDiagram(), 'Fig. 2. Incident lifecycle. Separate approval and execution transitions prevent diagnosis from immediately changing even simulated state.')
sh('A. Scenario detection and capture')
para('A run selects one of five scenarios: slow database query, Redis memory pressure, API failure after deployment, high CPU, or database connection exhaustion. Each scenario defines a metric, threshold, severity, baseline, abnormal range, and supporting evidence. A trigger emits synthetic telemetry and tests the configured detection rule over its time window. On a breach, the API creates an incident, timeline event, and investigation request and persists an evidence snapshot. A transaction lock prevents simultaneous triggers from creating conflicting active runs.')
sh('B. Evidence retrieval and correlation')
para('The worker requests the incident-scoped MCP tools and records tool-result events. The deterministic correlator checks three gates: (i) the captured metric exceeds the threshold; (ii) the log and trace share the same trace identifier and match a known code/span pair; and (iii) scenario-specific evidence corroborates the pair. Examples include a slow-query record and a preceding deployment for the database case, cache evictions with a low hit rate for Redis, or zero available database connections with pending requests for pool exhaustion. A finding without the required evidence is withheld rather than guessed.')
para('For a supported finding, the score is computed from fixed contributions: threshold breach (25), trace/log match (25), corroborating signal (15), up to 20 points for independent evidence types, and 10 points for aligned timing. The score is bounded by the implementation’s rule and is presented with a textual breakdown. These weights are engineering heuristics. They have not been learned from labeled incidents, calibrated, or evaluated as probabilities; users should interpret them only as relative evidence strength within the simulator.')
para('The mapping from hypothesis to action is static and allowlisted. A finding identifies one predefined simulator operation; it cannot compose arbitrary shell commands or database statements. The interface presents the title, evidence, explanation, and expected outcome before approval. The operator can inspect source observations and reject a recommendation, preserving an explicit path for disagreement. A correlation result can be plausible while still being wrong, particularly when several symptoms occur together.')
para('The correlation step can be summarized as a conjunction. Let m denote a breach, t a trace/log identifier match, h a recognized hypothesis signature, and s its supporting scenario evidence. A recommendation is emitted only if m, t, h, and s are all true. The first failed gate yields no supported finding, preventing a high score from compensating for missing mandatory evidence. This is intentionally conservative for a fixed set of scenarios. It may reduce coverage when telemetry is incomplete, and it cannot discover a cause that is absent from the scenario catalogue. Evidence links point back to persisted items so that an operator can inspect the observations behind a recommendation.')
sh('C. Approval, execution, and verification')
para('A recommendation enters an awaiting-approval state. An authenticated engineer must approve it; the API rejects execution before approval. Execution is separately requested and placed on the worker queue. Before applying a simulator action, the worker rechecks the approval status, the active scenario, and the action-to-scenario mapping. The action changes synthetic scenario state only. The system records an audit event and a fresh recovery measurement. A value within the configured threshold resolves the incident; a failed sample is retained, marked as failed, and leaves the simulation active for another response attempt. This explicit verify step distinguishes “action ran” from “service recovered.”')
para('Role controls separate administration, engineering, and view-only access. Administrators manage local accounts and detection rules; engineers trigger scenarios, investigate, approve, and execute simulated actions; viewers can inspect operational records but cannot trigger changes. State transitions and audit events are written together, while the timeline and interface provide an inspectable record of what occurred.')
para('The incident timeline records trigger and detection, investigation start, MCP tool results, recommendation, approval or rejection, execution request, outcome, and verification. This helps learners follow the causal chain from alert to action and reviewers distinguish a recommendation from a completed response. Audit events are application records for demonstration; they are not an immutable compliance log and would need stronger retention and integrity guarantees for regulated operations.')
para('The transition order is designed to make invalid operations visible. An incident may be open while evidence is collected; a successful analysis creates a pending approval. Rejection leaves the operator able to investigate again. Approval alone does not execute the recommendation. The separate execution request moves work to the queue, where status is checked a second time. Only the verified sample closes the incident. A failed sample is preserved as an event and leaves the simulation active so that the operator can see that an attempted response did not meet the target. Reset is a separate operator action and is not labeled as recovery.')
h('V. IMPLEMENTATION')
para('The project is implemented as a JavaScript monorepo. The frontend uses React and Vite; the backend uses Express and Prisma with PostgreSQL. Redis and BullMQ coordinate background jobs. The MCP server uses standard input/output transport within the worker process. Docker Compose provisions PostgreSQL, Redis, migrations/seed, API, worker, web front end, Prometheus, and Grafana for local operation. The API publishes an OpenAPI 3.1 description [6]. Socket.IO carries change notifications, with REST as the source of record and polling fallback.')
para('The built-in recovery operations are scenario-specific simulator actions: roll back an orders query, restore cache headroom, roll back an API release, pause a batch worker, or recycle a simulated connection pool. Each writes a measurement rather than touching a real database, Redis cache, deployment, or process. Optional Gemini/LangChain integration can prioritize tool retrieval and create an evidence-linked summary, but deterministic correlation and the action allowlist remain authoritative. The optional provider path is not part of the test results in this paper.')
para('Operational visibility is provided through counters, latency measurements, incident counts, and the current simulation measurement exported for Prometheus scraping, with a provisioned Grafana dashboard for local inspection. These metrics describe application operation; they are not a benchmark dataset. The interface uses real-time notifications to signal changes and then reloads the underlying records through the authenticated API. This approach keeps the database authoritative even if a socket update is missed. A polling fallback supports basic operation when a persistent connection is unavailable.')
h('VI. FUNCTIONAL EVALUATION')
para('A. Method')
para('We evaluated behavior through unit tests and local end-to-end checks with the API, worker, PostgreSQL, and Redis. The end-to-end path exercised all five seeded scenarios: trigger, incident creation, investigation, evidence links, approval, simulator execution, recovery measurement, audit trail, and resolution. Additional checks covered an unauthorized viewer, concurrent triggers, execution before approval, rejection and re-investigation, and real-time change notification. The current test suite contains three backend unit tests, including threshold detection, evidence correlation, and persistence of failed recovery measurements. The frontend was built for production. No incident datasets or real services were used.')
para('For each scenario, metric and threshold are deterministic and configured explicitly: database p95 latency above 1000 ms, Redis memory above 85%, API error rate above 5%, application CPU above 85%, and connection-pool utilization above 90%. These are test parameters, not recommended service-level objectives. Real thresholds depend on workload, measurement windows, and the operational cost of false alerts.')
para('B. Results')
para('All five scenario paths completed the expected deterministic workflow during local functional verification. Each investigation included trace evidence and at least three evidence links, and the scenario outcomes were recorded as simulator-only verified recoveries. The checks also confirmed that concurrent triggers produce one accepted run and one conflict, a viewer cannot trigger a scenario or access account administration, and execution is rejected before approval. A rejected recommendation can be investigated again and approved. The three backend unit tests passed, and the production frontend build completed successfully. The build emitted a bundle-size advisory for the chart chunk; it did not fail.')
# Compact scenario table
rows=[['Scenario','Trigger signal','Supporting evidence'],['DB slowdown','p95 latency > 1000 ms','Slow query; release timing'],['Redis pressure','Memory > 85%','Evictions; low hit rate'],['API after deploy','5xx rate > 5%','Handler exception; release'],['High CPU','CPU > 85%','Busy batch span'],['DB pool exhaustion','Pool > 90%','No free connections; queue']]
t=Table(rows,colWidths=[.91*inch,.88*inch,1.34*inch],repeatRows=1)
t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),BLUE),('TEXTCOLOR',(0,0),(-1,0),colors.white),('FONTNAME',(0,0),(-1,0),'Helvetica-Bold'),('FONTNAME',(0,1),(-1,-1),'Helvetica'),('FONTSIZE',(0,0),(-1,-1),6.7),('LEADING',(0,0),(-1,-1),8),('GRID',(0,0),(-1,-1),.35,HexColor('#aab8c5')),('VALIGN',(0,0),(-1,-1),'TOP'),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,HexColor('#f4f7fa')]),('LEFTPADDING',(0,0),(-1,-1),3),('RIGHTPADDING',(0,0),(-1,-1),3),('TOPPADDING',(0,0),(-1,-1),3),('BOTTOMPADDING',(0,0),(-1,-1),3)]))
story.extend([Spacer(1,2),t,Paragraph('TABLE I. CONFIGURED SCENARIOS AND CORROBORATING SIGNALS',styles['CaptionX'])])
para('C. Interpretation')
para('These results support functional completeness for the defined simulator paths and state constraints. They do not measure precision, recall, false-positive rate, time-to-diagnosis, queue throughput, recovery time, resilience under load, or user learning. The scenario definitions and evidence are generated by the same application, so success demonstrates internal workflow consistency rather than general diagnostic validity. The score is not a calibrated confidence estimate. Optional Gemini behavior, container deployment on a separate host, and external service integrations were not evaluated here.')
para('A useful next evaluation would freeze a versioned set of incidents and evidence snapshots, hide the expected labels from the correlator, and report per-scenario true positives, false positives, and abstentions. Human participants could then compare investigation time and evidence recall with and without RootX. Queue reliability should be evaluated separately by interrupting workers at defined points and checking that persisted state converges after restart. Such experiments are required before making claims about diagnostic quality, usability, or resilience beyond the current acceptance checks.')
para('Queue reliability should be evaluated separately by interrupting workers at defined transition points and checking that persisted state converges after restart. A benchmark should freeze versioned evidence snapshots, conceal expected labels, and report per-scenario true positives, false positives, and abstentions. Human participants could compare investigation time and evidence recall with and without RootX. These experiments are required before claims about diagnostic quality, usability, or resilience can extend beyond acceptance checks.')
h('VII. LIMITATIONS AND RESPONSIBLE USE')
para('RootX is designed to make a bounded workflow inspectable, not to certify operational readiness. Synthetic traces, logs, and metrics are predictable and cover only five hand-authored cases. The rule-based correlator may miss unknown causes and may overfit its scenario signatures. The local simulator’s successful recovery sample is not evidence that the same action would be safe, effective, or reversible in a real service. Production use would require least-privilege integrations, tenant isolation, secret management, policy enforcement, change controls, safety testing, and evaluation on representative incident data. The optional language-model pathway also needs its own security and quality evaluation, including prompt-injection resistance and citation checking.')
para('The current security boundary is local and application-specific. It has not been independently penetration tested, and no formal threat model or privacy assessment is claimed. Synthetic incident content avoids the need to place customer telemetry in the demo, but operators should still protect credentials and avoid entering sensitive data into optional external provider prompts. Before any production adapter is considered, a deployment would need explicit authentication to each data source, scoped credentials, encrypted transport, retention policy, approval identity, and a rollback plan reviewed by service owners.')
para('The intended use is education, demonstrations, and prototyping of approval-aware incident workflows. The deployment binds local development ports and provides example credentials for local setup; operators should follow the repository guidance to configure secrets and rotate local dashboard credentials. The paper’s reported results apply only to the local, deterministic configuration.')
para('There are limits to reproducibility. Scenario thresholds and rules are editable by an administrator, so results can change if configuration changes between runs. A rigorous benchmark should record the software revision, rule configuration, generated seed, and provider setting with each test. Current checks target the default configuration and confirm expected state transitions; they do not compare RootX with another system or a baseline human workflow.')
h('VIII. CONCLUSION AND FUTURE WORK')
para('This paper presented RootX, a local incident-investigation simulator that connects threshold detection, read-only evidence retrieval, deterministic correlation, human approval, queued simulated remediation, and post-action verification. Its key engineering property is the separation of evidence gathering from action authority, together with a persisted audit timeline and a recovery check. Functional checks cover five scenarios and important workflow constraints. Future work should add a reproducible benchmark with independently labeled incidents, measure diagnostic errors and workflow time, test restart and load behavior, conduct usability studies, and evaluate any live-service adapter behind explicit policy and rollback controls. Until that evaluation exists, RootX should be treated as a simulator and teaching tool.')
h('REFERENCES')
refs=[
'[1] A. Nelson, S. Rekhi, M. Souppaya, and K. Scarfone, “Incident Response Recommendations and Considerations for Cybersecurity Risk Management: A CSF 2.0 Community Profile,” NIST Special Publication 800-61 Rev. 3, Apr. 2025. doi: 10.6028/NIST.SP.800-61r3.',
'[2] Model Context Protocol, “Model Context Protocol Specification: Tools,” 2025-06-18 edition. [Online]. Available: https://modelcontextprotocol.io/specification/2025-06-18/server/tools. Accessed: Nov. 30, 2026.',
'[3] Prometheus Authors, “Overview,” Prometheus Documentation. [Online]. Available: https://prometheus.io/docs/introduction/overview/. Accessed: Nov. 30, 2026.',
'[4] PostgreSQL Global Development Group, “Explicit Locking,” PostgreSQL 16 Documentation. [Online]. Available: https://www.postgresql.org/docs/16/explicit-locking.html. Accessed: Nov. 30, 2026.',
'[5] Taskforce.sh, “Retrying failing jobs,” BullMQ Documentation. [Online]. Available: https://docs.bullmq.io/guide/retrying-failing-jobs. Accessed: Nov. 30, 2026.',
'[6] OpenAPI Initiative, “OpenAPI Specification, Version 3.1.0,” Feb. 2021. [Online]. Available: https://spec.openapis.org/oas/v3.1.0. Accessed: Nov. 30, 2026.'
]
for ref in refs: p(ref,'RefX')

doc=PaperDoc(OUT)
doc.build(story)
print(OUT)

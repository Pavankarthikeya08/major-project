const string = { type: 'string' };
const number = { type: 'number' };
const bool = { type: 'boolean' };
const severity = { ...string, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] };
const role = { ...string, enum: ['ADMIN', 'ENGINEER', 'VIEWER'] };
const document = (summary, status = 200, properties, required = []) => ({
  summary,
  responses: {
    [status]: { description: status === 204 ? 'No content' : 'Success' },
    400: { description: 'Invalid input' }, 401: { description: 'Authentication required' },
    403: { description: 'Forbidden' }, 404: { description: 'Not found' }, 409: { description: 'State conflict' },
  },
  ...(properties && { requestBody: { required: required.length > 0, content: {
    'application/json': { schema: { type: 'object', properties, required } },
  } } }),
});
const get = (summary) => ({ get: document(summary) });
const id = { name: 'id', in: 'path', required: true, schema: string };

export const openapi = {
  openapi: '3.1.0',
  info: { title: 'RootX API', version: '1.0.0', description: 'Local simulated incident investigation and recovery.' },
  servers: [{ url: '/api' }],
  security: [{ bearer: [] }],
  components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths: {
    '/health': { get: { ...document('Check database readiness'), security: [] } },
    '/auth/login': { post: { ...document('Sign in', 200, { email: string, password: string }, ['email', 'password']), security: [] } },
    '/auth/me': get('Get current account'),
    '/auth/logout': { post: document('Sign out client', 204) },
    '/incident-overview': get('Get dashboard state and latest incidents'),
    '/incidents': {
      get: { ...document('List incidents'), parameters: ['status', 'severity', 'serviceId', 'page'].map((name) => ({ name, in: 'query', schema: name === 'page' ? { type: 'integer', minimum: 1 } : string })) },
      post: document('Create manual incident', 201, { title: string, description: string, serviceId: string, severity }, ['title', 'description', 'serviceId', 'severity']),
    },
    '/incidents/{id}': { parameters: [id], ...get('Get incident, evidence and timeline'), patch: document('Close resolved incident', 204, { status: { const: 'CLOSED' } }, ['status']) },
    '/incidents/{id}/investigate': { parameters: [id], post: document('Queue an investigation', 202, { question: string }) },
    '/investigations/{id}': { parameters: [id], ...get('Get investigation and structured report') },
    '/investigations/{id}/cancel': { parameters: [id], post: document('Cancel investigation', 204) },
    '/simulation/scenarios': get('List scenarios'),
    '/simulation/status': get('Get simulation status'),
    '/simulation/trigger': { post: document('Start scenario', 202, { scenario: string }, ['scenario']) },
    '/simulation/reset': { post: document('Reset active simulation', 204) },
    '/services': get('List services and simulated health'),
    '/deployments': get('List simulated deployments'),
    '/remediations': get('List remediation requests'),
    '/remediations/{id}': { parameters: [id], ...get('Get request and audit records') },
    ...Object.fromEntries(['approve', 'reject', 'cancel', 'execute'].map((action) => [
      `/remediations/{id}/${action}`, { parameters: [id], post: document(`${action} remediation`, action === 'execute' ? 202 : 204) },
    ])),
    '/detection-rules': get('List detection rules'),
    '/detection-rules/{id}': { parameters: [id], patch: document('Edit detection rule as an admin', 204, { threshold: number, windowSecs: number, enabled: bool, severity }) },
    '/accounts': { ...get('List accounts as an admin'), post: document('Create account as an admin', 201, { name: string, email: string, password: string, role }, ['name', 'email', 'password', 'role']) },
    '/accounts/{id}': { parameters: [id], patch: document('Change account access as an admin', 204, { role, active: bool }) },
  },
};

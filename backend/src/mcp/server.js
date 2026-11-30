import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { evidenceTools } from './tools.js';

const incidentId = z.string().min(1).max(100).parse(process.argv[2]);
const server = new McpServer({ name: 'rootx-evidence', version: '1.0.0' });

for (const [name, type] of Object.entries(evidenceTools)) {
  server.registerTool(name, {
    description: `Read ${type.toLowerCase()} evidence captured for this simulated incident.`,
    inputSchema: { keyword: z.string().max(120).optional() },
  }, async ({ keyword }) => {
    const rows = await prisma.evidence.findMany({
      where: { incidentId, type, investigationId: null,
        ...(keyword && { summary: { contains: keyword, mode: 'insensitive' } }) },
      orderBy: { observedAt: 'desc' }, take: 20,
    });
    return { content: [{ type: 'text', text: JSON.stringify(rows) }] };
  });
}
server.registerTool('get_available_remediations', {
  description: 'Read recorded remediation recommendations for this incident.',
  inputSchema: {},
}, async () => {
  const rows = await prisma.recommendation.findMany({ where: { incidentId }, take: 20 });
  return { content: [{ type: 'text', text: JSON.stringify(rows) }] };
});
await server.connect(new StdioServerTransport());

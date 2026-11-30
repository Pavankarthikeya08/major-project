import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { evidenceTools } from '../mcp/tools.js';

const serverPath = fileURLToPath(new URL('../mcp/server.js', import.meta.url));

export async function collectEvidence(incidentId, selectTools, signal, onToolResult) {
  const limit = Number(process.env.MAX_TOOL_CALLS || 6);
  const client = new Client({ name: 'rootx-worker', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath, args: [serverPath, incidentId],
    env: { DATABASE_URL: process.env.DATABASE_URL, NODE_ENV: 'production' }, stderr: 'inherit',
  });
  try {
    await client.connect(transport, { timeout: 8000, signal });
    const { tools } = await client.listTools({}, { timeout: 8000, signal });
    const names = tools.map(({ name }) => name).filter((name) => Object.hasOwn(evidenceTools, name));
    const preferred = await selectTools(names, signal);
    const ordered = [...new Set([...preferred.filter((name) => names.includes(name)), ...names])];
    const evidence = [];
    for (const name of ordered.slice(0, Number.isInteger(limit) && limit > 0 ? limit : 6)) {
      const result = await client.callTool({ name, arguments: {} }, undefined, { timeout: 8000, signal });
      if (result.isError) throw new Error(`Evidence tool failed: ${name}`);
      const rows = JSON.parse(result.content[0].text);
      await onToolResult(name, rows.length);
      evidence.push(...rows);
    }
    return evidence;
  } finally {
    await client.close();
  }
}

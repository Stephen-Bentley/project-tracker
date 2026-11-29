import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { getActorFromToken } from '../utils/authentication';
import { prepareDatabaseSchema } from '../config/db';
import { createMcpServer } from './server';

const token = process.env.MCP_ACCESS_TOKEN;

if (!token) {
  process.stderr.write('MCP_ACCESS_TOKEN is required.\n');
  process.exit(1);
}

const start = async () => {
  const server = createMcpServer(getActorFromToken(token!));
  await prepareDatabaseSchema();
  await server.connect(new StdioServerTransport());
};

void start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error';
  process.stderr.write(
    'Unable to start Project Tracker MCP: ' + message + '\n'
  );
  process.exit(1);
});

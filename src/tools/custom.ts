/**
 * Custom tools — add your domain-specific tools here.
 *
 * This file is intentionally minimal. Copy patterns from the generic tools
 * in files.ts and adapt them for your project's specific needs.
 *
 * Examples of what you might add:
 *   - get_schema     — Return DB migrations/schema files (like person-id)
 *   - get_api        — Return route handler source (like person-id)
 *   - find_bridge    — Trace cross-layer implementations (like ReactVision)
 *   - get_subsystem  — Group files by subsystem (like ReactVision)
 *   - list_endpoints — Extract and format REST endpoints
 *   - get_env        — Return .env.example with descriptions
 *
 * To register: import this in src/index.ts and call registerCustomTools(server, db)
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { config } from '../../config.js';
import type { StarterDb } from '../db.js';

const P = config.toolPrefix;

export function registerCustomTools(server: McpServer, db: StarterDb): void {
  // ── Example: get a specific category of files ──────────────────────────────
  //
  // server.registerTool(`${P}_get_schema`, {
  //   title: 'Get Database Schema',
  //   description: 'Returns SQL schema files...',
  //   inputSchema: z.object({ target: z.enum(['full', 'list']).default('full') }).strict(),
  //   annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  // }, async ({ target }) => {
  //   if (target === 'list') {
  //     const { rows } = db.listFiles({ language: 'sql', limit: 50, offset: 0 });
  //     return { content: [{ type: 'text', text: rows.map(r => r.path).join('\n') }] };
  //   }
  //   const f = db.getFile('schema.sql');
  //   if (!f || f === 'multiple') return { content: [{ type: 'text', text: 'Not found.' }] };
  //   return { content: [{ type: 'text', text: f.source }] };
  // });

  void server; void db; void P; void z; // suppress unused warnings until tools are added
}

import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createWriteStream, existsSync } from 'fs';
import { mkdir } from 'fs/promises';
import https from 'https';
import http from 'http';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';
import { openDb } from './db.js';
import { registerFileTools } from './tools/files.js';
import { registerCustomTools } from './tools/custom.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const KB_DIR  = join(__dirname, '..', '..', 'knowledge');
const DB_PATH = join(KB_DIR, config.dbName);

// ─── Download helper ──────────────────────────────────────────────────────────

function downloadFile(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log(`⬇  Downloading knowledge base:\n   ${url}`);
    const request = (u: string, t: typeof https | typeof http): void => {
      t.get(u, (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode ?? 0)) {
          const loc = res.headers['location'];
          if (!loc) return reject(new Error('Redirect with no Location'));
          return request(loc, loc.startsWith('https') ? https : http);
        }
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
        const total = parseInt(res.headers['content-length'] ?? '0', 10);
        let done = 0; let last = -1;
        const file = createWriteStream(dest);
        res.on('data', (chunk: Buffer) => {
          done += chunk.length;
          if (total > 0) {
            const pct = Math.floor((done / total) * 100);
            if (pct !== last && pct % 10 === 0) { console.log(`   ${pct}%`); last = pct; }
          }
        });
        res.pipe(file);
        file.on('finish', () => { file.close(); console.log('   ✓ Done'); resolve(); });
        file.on('error', reject);
      }).on('error', reject);
    };
    request(url, url.startsWith('https') ? https : http);
  });
}

// ─── Ensure DB ────────────────────────────────────────────────────────────────

async function ensureDb(): Promise<void> {
  if (existsSync(DB_PATH)) { console.log(`✓ Found knowledge/${config.dbName}`); return; }
  const KB_URL = process.env['KB_URL'];
  if (!KB_URL) {
    console.error(`❌ knowledge/${config.dbName} not found and KB_URL is not set.`);
    console.error('   Run `npm run index` locally, or set KB_URL to a public download URL.');
    process.exit(1);
  }
  await mkdir(KB_DIR, { recursive: true });
  await downloadFile(KB_URL, DB_PATH);
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

await ensureDb();

let pdb: ReturnType<typeof openDb>;
try {
  pdb = openDb();
  const m = pdb.meta();
  console.log(`✓ Knowledge base: ${m.file_count} files, ${m.doc_count} docs`);
  console.log(`  Generated : ${m.generated_at}`);
  console.log(`  Project   : ${m.project}`);
} catch (e) {
  console.error(`❌ Could not open knowledge/${config.dbName} — run: npm run index`);
  console.error(e); process.exit(1);
}

// ─── MCP factory ─────────────────────────────────────────────────────────────

function createMcpServer(): McpServer {
  const server = new McpServer({ name: config.name, version: config.version });
  registerFileTools(server, pdb);
  registerCustomTools(server, pdb);
  return server;
}

// ─── Express ─────────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  const m = pdb.meta();
  res.json({ status: 'ok', server: config.name, version: config.version,
    files: m.file_count, docs: m.doc_count, generated_at: m.generated_at });
});

app.post('/mcp', async (req, res) => {
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => transport.close());
  const server = createMcpServer();
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

const PORT = Number(process.env['PORT'] ?? config.port);
app.listen(PORT, () => {
  console.log(`\n🚀 ${config.name} listening on port ${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/health`);
  console.log(`   MCP:    http://localhost:${PORT}/mcp`);
});

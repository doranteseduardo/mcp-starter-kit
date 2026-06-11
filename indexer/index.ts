#!/usr/bin/env tsx
/**
 * mcp-starter — Generic Indexer (SQLite + FTS5)
 *
 * Reads config.ts and walks the specified directories.
 * No project-specific logic here — everything comes from config.
 *
 * Run: npm run index
 * Output: knowledge/<config.dbName>
 */

import { readdir, readFile, stat } from 'fs/promises';
import { join, extname, relative, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync, existsSync } from 'fs';
import Database from 'better-sqlite3';
import { config } from '../config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const KB_DIR  = join(__dirname, '..', 'knowledge');
const DB_PATH = join(KB_DIR, config.dbName);

// ─── Language detection ───────────────────────────────────────────────────────

function getLanguage(filename: string): string {
  const ext = extname(filename).toLowerCase();
  const base = filename.toLowerCase();
  if (['.ts', '.tsx', '.js', '.jsx'].includes(ext))             return 'typescript';
  if (['.py'].includes(ext))                                     return 'python';
  if (['.go'].includes(ext))                                     return 'go';
  if (['.rb'].includes(ext))                                     return 'ruby';
  if (['.rs'].includes(ext))                                     return 'rust';
  if (['.java', '.kt', '.swift'].includes(ext))                  return 'jvm';
  if (['.sql', '.graphql', '.proto'].includes(ext))              return 'sql';
  if (['.md'].includes(ext))                                     return 'markdown';
  if (['.css', '.scss', '.sass'].includes(ext))                  return 'css';
  if (['.json', '.toml', '.yaml', '.yml', '.conf'].includes(ext)) return 'config';
  if (base === 'dockerfile' || base.startsWith('.env'))          return 'config';
  return 'other';
}

// ─── Walker ───────────────────────────────────────────────────────────────────

interface FileRow {
  path: string;
  pkg: string;
  language: string;
  size: number;
  source: string;
}

async function exists(p: string): Promise<boolean> {
  try { await stat(p); return true; } catch { return false; }
}

async function walkDir(
  dir: string,
  pkg: string,
  projectRoot: string,
  skipExtra: Set<string>,
  results: FileRow[],
): Promise<void> {
  let items: string[];
  try { items = await readdir(dir); } catch { return; }

  for (const item of items) {
    const full = join(dir, item);
    const ext  = extname(item).toLowerCase();
    const base = item.toLowerCase();

    let info: Awaited<ReturnType<typeof stat>>;
    try { info = await stat(full); } catch { continue; }

    if (info.isDirectory()) {
      if (config.globalSkipDirs.has(item) || skipExtra.has(item) || item.startsWith('.')) continue;
      await walkDir(full, pkg, projectRoot, skipExtra, results);
      continue;
    }

    if (config.skipExts.has(ext)) continue;

    const shouldIndex = config.sourceExts.has(ext) || config.sourceExts.has(base);
    if (!shouldIndex) continue;

    const relPath = relative(projectRoot, full);
    const language = getLanguage(item);

    try {
      const source = await readFile(full, 'utf-8');
      results.push({ path: relPath, pkg, language, size: info.size, source });
    } catch {
      console.warn(`  ⚠ Could not read: ${relPath}`);
    }
  }
}

// ─── Doc indexer ─────────────────────────────────────────────────────────────

interface DocRow { name: string; path: string; content: string; }

async function indexDocs(results: DocRow[]): Promise<void> {
  for (const f of config.docs) {
    const full = join(config.projectDir, f);
    if (!(await exists(full))) continue;
    const content = await readFile(full, 'utf-8');
    results.push({ name: basename(f, '.md'), path: f, content });
    console.log(`   ✓ ${f}`);
  }
}

// ─── SQLite ───────────────────────────────────────────────────────────────────

function createDatabase(): Database.Database {
  if (!existsSync(KB_DIR)) mkdirSync(KB_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.exec(`
    DROP TABLE IF EXISTS files_fts;
    DROP TABLE IF EXISTS files;
    DROP TABLE IF EXISTS docs;
    DROP TABLE IF EXISTS metadata;

    CREATE TABLE files (
      id       INTEGER PRIMARY KEY,
      path     TEXT NOT NULL UNIQUE,
      pkg      TEXT NOT NULL,
      language TEXT NOT NULL,
      size     INTEGER NOT NULL,
      source   TEXT NOT NULL
    );

    CREATE VIRTUAL TABLE files_fts USING fts5(
      path, source,
      content='files', content_rowid='id',
      tokenize='porter unicode61'
    );

    CREATE TABLE docs (
      id      INTEGER PRIMARY KEY,
      name    TEXT NOT NULL,
      path    TEXT NOT NULL,
      content TEXT NOT NULL
    );

    CREATE TABLE metadata (
      key TEXT PRIMARY KEY, value TEXT NOT NULL
    );
  `);
  return db;
}

function populateDatabase(db: Database.Database, files: FileRow[], docs: DocRow[]): void {
  const insFile = db.prepare(`INSERT OR IGNORE INTO files (path, pkg, language, size, source) VALUES (@path, @pkg, @language, @size, @source)`);
  const insFts  = db.prepare(`INSERT INTO files_fts (rowid, path, source) VALUES (?, ?, ?)`);
  const insDoc  = db.prepare(`INSERT INTO docs (name, path, content) VALUES (@name, @path, @content)`);
  const insMeta = db.prepare(`INSERT INTO metadata (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`);

  console.log(`\n💾 Writing ${files.length} files to SQLite...`);

  db.transaction(() => {
    for (const f of files) {
      const info = insFile.run(f);
      if (info.changes > 0) insFts.run(info.lastInsertRowid, f.path, f.source);
    }
  })();

  db.transaction(() => { for (const d of docs) insDoc.run(d); })();

  insMeta.run('generated_at', new Date().toISOString());
  insMeta.run('project', config.projectDir);
  insMeta.run('file_count', String(files.length));
  insMeta.run('doc_count', String(docs.length));
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log(`🔍 ${config.name} — Indexer`);
  console.log(`   Project : ${config.projectDir}`);
  console.log(`   Output  : ${DB_PATH}\n`);

  if (!(await exists(config.projectDir))) {
    console.error(`❌ Project not found: ${config.projectDir}`);
    console.error('   Set PROJECT_DIR env var or update config.ts');
    process.exit(1);
  }

  const files: FileRow[] = [];

  // Walk configured directories
  for (const walk of config.walks) {
    const dir = join(config.projectDir, walk.dir);
    if (!(await exists(dir))) { console.warn(`⚠ Skipping (not found): ${walk.dir}`); continue; }
    console.log(`📦 Indexing ${walk.label} (${walk.dir})...`);
    const before = files.length;
    await walkDir(dir, walk.label, config.projectDir, new Set(walk.skipDirs), files);
    console.log(`   ✓ ${files.length - before} files`);
  }

  // Root infra files
  if (config.rootFiles.length > 0) {
    console.log('🐳 Indexing root files...');
    for (const f of config.rootFiles) {
      const full = join(config.projectDir, f);
      if (!(await exists(full))) continue;
      const info = await stat(full);
      const source = await readFile(full, 'utf-8');
      files.push({ path: f, pkg: 'infra', language: getLanguage(f), size: info.size, source });
      console.log(`   ✓ ${f}`);
    }
  }

  // Infra dirs
  for (const d of config.infraDirs) {
    const dir = join(config.projectDir, d);
    if (!(await exists(dir))) continue;
    await walkDir(dir, 'infra', config.projectDir, new Set(), files);
  }

  // Breakdown
  const byPkg: Record<string, number> = {};
  const byLang: Record<string, number> = {};
  for (const f of files) {
    byPkg[f.pkg]      = (byPkg[f.pkg] ?? 0) + 1;
    byLang[f.language] = (byLang[f.language] ?? 0) + 1;
  }
  console.log('\n📊 By package:');
  for (const [k, v] of Object.entries(byPkg).sort())  console.log(`   ${k}: ${v}`);
  console.log('📊 By language:');
  for (const [k, v] of Object.entries(byLang).sort()) console.log(`   ${k}: ${v}`);

  // Docs
  console.log('\n📄 Indexing docs...');
  const docs: DocRow[] = [];
  await indexDocs(docs);

  const db = createDatabase();
  populateDatabase(db, files, docs);
  db.close();

  const dbStat = await stat(DB_PATH);
  console.log(`\n✅ Done — knowledge/${config.dbName} (${(dbStat.size / 1024 / 1024).toFixed(1)} MB)`);
  console.log(`   Files: ${files.length} | Docs: ${docs.length}`);
  console.log('Next: npm run build && node dist/src/index.js');
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });

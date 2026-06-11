/**
 * mcp-starter — SQLite connection + query helpers
 * Generic: works for any project indexed via config.ts
 */

import Database from 'better-sqlite3';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, '..', '..', 'knowledge', config.dbName);

type B = Record<string, string | number | null>;

export interface FileRowMeta {
  id: number;
  path: string;
  pkg: string;
  language: string;
  size: number;
}

export interface FileRow extends FileRowMeta {
  source: string;
}

export interface DocRow {
  id: number;
  name: string;
  path: string;
  content: string;
}

export interface SearchHit {
  path: string;
  pkg: string;
  language: string;
  line: number;
  text: string;
}

export interface StarterDb {
  db: Database.Database;
  listFiles(opts: { pkg?: string; language?: string; path?: string; limit: number; offset: number }): { total: number; rows: FileRowMeta[] };
  getFile(partial: string): FileRow | undefined | 'multiple';
  search(opts: { query: string; pkg?: string; language?: string; limit: number }): SearchHit[];
  getDoc(name: string): DocRow | undefined;
  listDocs(): Pick<DocRow, 'id' | 'name' | 'path'>[];
  meta(): { generated_at: string; project: string; file_count: number; doc_count: number };
}

export function openDb(): StarterDb {
  const db = new Database(DB_PATH, { readonly: true });
  db.pragma('journal_mode = WAL');

  const stmtCount = db.prepare<[B], { n: number }>(`
    SELECT COUNT(*) AS n FROM files WHERE 1=1
      AND (@pkg      IS NULL OR pkg      = @pkg)
      AND (@language IS NULL OR language = @language)
      AND (@path     IS NULL OR LOWER(path) LIKE '%' || LOWER(@path) || '%')
  `);

  const stmtList = db.prepare<[B], FileRowMeta>(`
    SELECT id, path, pkg, language, size FROM files WHERE 1=1
      AND (@pkg      IS NULL OR pkg      = @pkg)
      AND (@language IS NULL OR language = @language)
      AND (@path     IS NULL OR LOWER(path) LIKE '%' || LOWER(@path) || '%')
    ORDER BY path LIMIT @limit OFFSET @offset
  `);

  const stmtExact   = db.prepare<[string], FileRow>(`SELECT * FROM files WHERE path = ?`);
  const stmtPartial = db.prepare<[string], FileRow>(`SELECT * FROM files WHERE LOWER(path) LIKE '%' || LOWER(?) || '%' ORDER BY path`);
  const stmtSource  = db.prepare<[number], { source: string }>(`SELECT source FROM files WHERE id = ?`);

  const stmtFts = db.prepare<[B], { id: number; path: string; pkg: string; language: string; rank: number }>(`
    SELECT f.id, f.path, f.pkg, f.language, fts.rank
    FROM files_fts fts JOIN files f ON f.id = fts.rowid
    WHERE files_fts MATCH @query
      AND (@pkg      IS NULL OR f.pkg      = @pkg)
      AND (@language IS NULL OR f.language = @language)
    ORDER BY fts.rank LIMIT @limit
  `);

  const stmtGetDoc  = db.prepare<[string, string], DocRow>(`SELECT * FROM docs WHERE LOWER(name) = LOWER(?) OR LOWER(name) LIKE '%' || LOWER(?) || '%' LIMIT 1`);
  const stmtListDoc = db.prepare<[], Pick<DocRow, 'id' | 'name' | 'path'>>(`SELECT id, name, path FROM docs ORDER BY name`);
  const stmtMeta    = db.prepare<[], { key: string; value: string }>(`SELECT key, value FROM metadata`);

  function lineHits(rows: { id: number; path: string; pkg: string; language: string }[], regex: RegExp, limit: number): SearchHit[] {
    const hits: SearchHit[] = [];
    for (const row of rows) {
      if (hits.length >= limit) break;
      const src = stmtSource.get(row.id);
      if (!src) continue;
      const lines = src.source.split('\n');
      for (let i = 0; i < lines.length && hits.length < limit; i++) {
        if (regex.test(lines[i]!)) {
          hits.push({ path: row.path, pkg: row.pkg, language: row.language, line: i + 1, text: lines[i]!.trim() });
        }
      }
    }
    return hits;
  }

  return {
    db,

    listFiles({ pkg, language, path, limit, offset }) {
      const p: B = { pkg: pkg ?? null, language: language ?? null, path: path ?? null, limit, offset };
      const { n } = stmtCount.get(p)!;
      return { total: n, rows: stmtList.all(p) };
    },

    getFile(partial) {
      const exact = stmtExact.get(partial);
      if (exact) return exact;
      const matches = stmtPartial.all(partial);
      if (matches.length === 0) return undefined;
      if (matches.length === 1) return matches[0];
      return 'multiple';
    },

    search({ query, pkg, language, limit }) {
      let ftsRows: { id: number; path: string; pkg: string; language: string; rank: number }[] = [];
      try { ftsRows = stmtFts.all({ query, pkg: pkg ?? null, language: language ?? null, limit: limit * 5 }); } catch { /* fallback */ }

      let regex: RegExp;
      try { regex = new RegExp(query, 'i'); } catch { return []; }

      if (ftsRows.length > 0) return lineHits(ftsRows, regex, limit);

      const pool = stmtList.all({ pkg: pkg ?? null, language: language ?? null, path: null, limit: 99999, offset: 0 });
      return lineHits(pool, regex, limit);
    },

    getDoc(name) {
      const q = name.replace(/\.md$/i, '');
      return stmtGetDoc.get(q, q);
    },

    listDocs() { return stmtListDoc.all(); },

    meta() {
      const m: Record<string, string> = {};
      for (const { key, value } of stmtMeta.all()) m[key] = value;
      return { generated_at: m['generated_at'] ?? '', project: m['project'] ?? '',
        file_count: Number(m['file_count'] ?? 0), doc_count: Number(m['doc_count'] ?? 0) };
    },
  };
}

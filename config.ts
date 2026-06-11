/**
 * mcp-starter — Project Configuration
 *
 * This is the ONLY file you need to edit to create a new MCP server.
 * Everything else (indexer, server, tools, Dockerfile) works from this config.
 */

export const config = {
  // ── Identity ───────────────────────────────────────────────────────────────

  /** MCP server name — shown in Claude Desktop / VS Code */
  name: 'my-project-mcp',

  /** Version string */
  version: '1.0.0',

  /** Port the HTTP server listens on */
  port: 3002,

  /** Prefix for all tool names. "myproject" → "myproject_list_files" */
  toolPrefix: 'myproject',

  // ── Project location ───────────────────────────────────────────────────────

  /** Absolute path to the project root. Override with PROJECT_DIR env var. */
  projectDir: process.env['PROJECT_DIR'] ?? '/path/to/your/project',

  /** Filename for the SQLite knowledge base (lives in knowledge/) */
  dbName: 'my-project.db',

  // ── What to index ─────────────────────────────────────────────────────────

  /**
   * Directories to walk, relative to projectDir.
   * label   — shown in list_files results (e.g. "backend", "frontend")
   * dir     — path relative to projectDir
   * skipDirs — extra dirs to skip inside this walk (adds to globalSkipDirs)
   */
  walks: [
    { label: 'backend',  dir: 'src',        skipDirs: [] as string[] },
    { label: 'frontend', dir: 'client/src',  skipDirs: [] as string[] },
    // Add more as needed:
    // { label: 'scripts', dir: 'scripts', skipDirs: [] },
  ],

  /**
   * Individual files at project root to always include (relative paths).
   * These become package: "infra".
   */
  rootFiles: [
    'docker-compose.yml',
    'docker-compose.yaml',
    '.env.example',
    'package.json',
    'Makefile',
  ],

  /**
   * Subdirectories of project root to include as "infra" (e.g. nginx/, scripts/).
   */
  infraDirs: [] as string[],

  // ── File filtering ────────────────────────────────────────────────────────

  /** Source file extensions to index */
  sourceExts: new Set([
    '.ts', '.tsx', '.js', '.jsx',
    '.py', '.go', '.rb', '.rs', '.java', '.kt', '.swift',
    '.sql', '.graphql', '.proto',
    '.md',
    '.json', '.toml', '.yaml', '.yml', '.conf',
    '.css', '.scss',
    'dockerfile',
  ]),

  /** Directories always skipped (across all walks) */
  globalSkipDirs: new Set([
    'node_modules', 'dist', 'build', '.git', '.venv', 'venv',
    '__pycache__', 'vendor', 'target', '.gradle', 'DerivedData',
    'coverage', '.nyc_output', '.cache',
  ]),

  /** File extensions always skipped (binary, lock files, etc.) */
  skipExts: new Set([
    '.lock', '.snap', '.map', '.min.js', '.min.css',
    '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp',
    '.mp4', '.webm', '.mov', '.mp3', '.wav',
    '.bin', '.wasm', '.tflite', '.pb', '.onnx',
    '.zip', '.tar', '.gz',
  ]),

  // ── Docs ──────────────────────────────────────────────────────────────────

  /**
   * Markdown files at project root to index as searchable docs.
   */
  docs: [
    'README.md',
    'ARCHITECTURE.md',
    'CONTRIBUTING.md',
    'CHANGELOG.md',
  ],

  // ── Tool descriptions ─────────────────────────────────────────────────────

  /**
   * Used in the tool descriptions shown to Claude.
   * Describe your project and packages so Claude picks the right tools.
   */
  projectDescription: `
A full-stack TypeScript application.

Packages:
  - "backend"  — Node.js REST API
  - "frontend" — React SPA
  - "infra"    — Docker, nginx, config files
`.trim(),
};

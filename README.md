# mcp-starter

Generic MCP server template. Gives AI agents full source-level knowledge of any codebase — indexed into SQLite with FTS5.

Comes with 4 tools out of the box and a clean slot for domain-specific tools.

---

## How to use this template

### 1. Copy the template

```bash
cp -r mcp-starter my-project-mcp
cd my-project-mcp
```

### 2. Edit `config.ts` — the only file you need to change

```ts
export const config = {
  name: "my-project-mcp",
  toolPrefix: "myproject", // → "myproject_list_files", etc.
  port: 3002,
  projectDir: "/path/to/project",
  dbName: "my-project.db",

  walks: [
    { label: "backend", dir: "src", skipDirs: [] },
    { label: "frontend", dir: "client/src", skipDirs: [] },
  ],

  rootFiles: ["docker-compose.yml", "package.json"],
  docs: ["README.md", "ARCHITECTURE.md"],

  projectDescription: `
Your project description — shown to Claude in tool descriptions.
  `.trim(),
};
```

### 3. Add domain-specific tools (optional)

Edit `src/tools/custom.ts` and uncomment the examples or add your own.

### 4. Install, index, run

```bash
npm install
npm run index     # generates knowledge/<dbName>
npm run build
node dist/src/index.js
```

---

## Tools included (out of the box)

| Tool                  | What it does                               |
| --------------------- | ------------------------------------------ |
| `{prefix}_list_files` | Browse files by package, language, or path |
| `{prefix}_get_file`   | Read any file's full source                |
| `{prefix}_search`     | FTS + regex search with line numbers       |
| `{prefix}_get_docs`   | Read indexed markdown docs                 |

Tool names use your `toolPrefix` from `config.ts`.

---

## Deploying

### Docker

```bash
docker build -t my-project-mcp .
docker run -p 3002:3002 -e KB_URL=https://your-host/my-project.db my-project-mcp
```

The DB is downloaded at runtime from `KB_URL`. Upload `knowledge/<dbName>` to any public URL after indexing.

### Connect to Claude Desktop

```json
{
  "mcpServers": {
    "my-project": {
      "type": "http",
      "url": "https://your-host/mcp"
    }
  }
}
```

### Claude Code (CLI)

```bash
claude mcp add --transport http my-project https://your-host/mcp
```

---

## What to customize in `config.ts`

| Field                | What it controls                          |
| -------------------- | ----------------------------------------- |
| `name`               | Server name shown in Claude               |
| `toolPrefix`         | Prefix for all tool names                 |
| `port`               | HTTP port (default 3002)                  |
| `projectDir`         | Root of the project to index              |
| `dbName`             | SQLite filename in `knowledge/`           |
| `walks`              | Which directories to walk + labels        |
| `rootFiles`          | Individual files to include as "infra"    |
| `infraDirs`          | Extra dirs indexed as "infra"             |
| `sourceExts`         | File extensions to index                  |
| `globalSkipDirs`     | Directories always skipped                |
| `skipExts`           | Extensions always skipped                 |
| `docs`               | Markdown files indexed as searchable docs |
| `projectDescription` | Text shown in tool descriptions to Claude |

## Updating the knowledge base

```bash
npm run index                         # re-index
# upload knowledge/<dbName> to public URL
# restart server — re-downloads on cold start
```

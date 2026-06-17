---
description: Render this project's database schema as an interactive diagram (schema-viz MCP)
argument-hint: "[optional: path to a .dbml file, or paste DBML text]"
allowed-tools: ["mcp__schema-viz__display_schema", "Bash", "Glob", "Read"]
---

Render a database schema as an interactive, dbdiagram.io-style diagram using the
**schema-viz** MCP connector's `display_schema` tool, then tell the user the URL
(`http://127.0.0.1:4477`) and that a browser tab should open.

Argument provided (may be empty): `$ARGUMENTS`

Decide what to render, in this order:

1. **If `$ARGUMENTS` is a path to a `.dbml` file** → call `display_schema` with
   `filePath` set to it.
2. **If `$ARGUMENTS` looks like raw DBML** (contains `Table ` or `Ref:`) → call
   `display_schema` with `dbml` set to that text.
3. **If `$ARGUMENTS` is empty** → auto-detect a schema file in the current project.
   Look (in order) for: `schema.dbml`, `prisma/schema.dbml`, `db/schema.dbml`,
   then any other `*.dbml` file. Use a quick `Glob`/`Bash` check.
   - Exactly one found → render it with `filePath`.
   - Several found → list them and ask which one.
   - None found, but a **Prisma** schema exists (`prisma/schema.prisma`) → tell the
     user the viewer reads DBML, not Prisma directly, and offer to convert the
     Prisma schema to DBML first (don't auto-convert).
   - Nothing found → ask the user for a `.dbml` path or to paste DBML.

Always pass a sensible `title` (e.g. the project folder name + " — Schema").
Keep your reply short: what you rendered (table/relationship counts come back from
the tool) and the URL.

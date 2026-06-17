---
description: X-ray this project — explain its structure, stack, backend/data layer, data flow, live runtime state, and a visual architecture map
argument-hint: "[subfolder | runtime | backend | blank for full]"
allowed-tools: ["Bash", "Read", "Glob", "Grep", "Task", "mcp__visualize__read_me", "mcp__visualize__show_widget", "mcp__schema-viz__display_schema"]
---

You are giving the user an **X-ray of this project**: a clear, plain-English explanation of what
it is, how it is built, what is happening behind the scenes, and a visual map. Investigate the
**current working directory** strictly **read-only** and then report.

Argument (may be empty): `$ARGUMENTS`
- empty → full report on the whole project
- a path → focus the report on that subfolder
- `runtime` → only the live runtime snapshot (step 6)
- `backend` → focus on the backend / data layer (steps 4–6)

## Investigate (read-only)

1. **Detect the project type** from signals: `package.json` (and its `dependencies` + `scripts`),
   `requirements.txt`/`pyproject.toml`, `go.mod`, `Cargo.toml`, `index.html`, `Gemfile`, a
   `README`/`CLAUDE.md`. Decide: web app / API / static site / script / library, and the stack.
2. **Map the structure.** List the important directories and files and what each is for. **Ignore
   noise:** `node_modules`, `.next`, `dist`, `build`, `.git`, `venv`, `.venv`, `__pycache__`,
   `target`, `.turbo`, coverage. Prefer `git ls-files`, `Glob`, and a shallow `ls`. **If the repo
   is large** (hundreds of files), spawn an **Explore** subagent (Task tool) to gather the
   structured facts and synthesize its digest instead of reading everything inline.
3. **Stack & dependencies** — the framework and the handful of key libraries that matter.
4. **Backend & data layer** — find server entrypoints and API routes (e.g. `app/api`,
   `pages/api`, `server.*`, Flask/FastAPI app, Express), the database (Prisma/Drizzle schema,
   `*.sqlite`/`*.db`, `*.sql`, ORM models), and external services (Stripe, Supabase, FormSubmit,
   auth providers, analytics — infer from deps and `fetch`/SDK calls). Read env files only to list
   **key NAMES** — **never read, print, or echo a secret value**. If there is no backend (e.g. a
   static site), say so plainly.
5. **Data flow** — trace ONE representative path end to end in plain English
   (e.g. "user swipes → server action → Prisma upsert → SQLite", or
   "form submit → FormSubmit POST → email inbox").
6. **Live runtime snapshot** — run only **safe, read-only** commands, each guarded so a failure is
   harmless:
   - `git status -s` and `git log --oneline -5` (state + recent work).
   - Listening dev servers/ports: `lsof -iTCP -sTCP:LISTEN -P -n 2>/dev/null | grep -i node` (or
     similar) — report which ports are live.
   - If a local DB file exists (e.g. `prisma/dev.db` or a `*.sqlite`): **read-only** row counts,
     e.g. `sqlite3 <file> "SELECT name FROM sqlite_master WHERE type='table';"` then a `SELECT
     count(*)` per interesting table. Never write.
   - Env: list key **names** from `.env`/`.env.example` (names only).
   - `grep -rn "TODO\|FIXME" --include=*.{ts,tsx,js,py,html,css} . 2>/dev/null | head` for WIP markers.
7. **State, risks & next steps** — is it finished or WIP? Gaps, rough edges, suggested next moves.

## Visual map (always attempt)

Render an **architecture map** so the user can *see* the shape of the project:
- First call `mcp__visualize__read_me` (modules: diagram), then `mcp__visualize__show_widget` with
  an SVG/HTML diagram: boxes for the major pieces (Frontend / Pages, Server or API routes,
  Database, External services, Build/Deploy) with arrows showing the data flow from step 5. Keep it
  faithful to THIS project (a static site has no DB box; show its real pieces).
- **Fallback:** if the visualize tool is unavailable, include a **Mermaid** `graph` diagram in your
  written reply instead, so the command still works everywhere.
- **Interactive dashboard (preferred when a `.dbml` exists):** call
  `mcp__schema-viz__display_schema` with the `.dbml` `filePath` AND a `context` object built from the
  facts you just gathered — this turns the diagram into a tabbed dashboard (Schema / Infrastructure /
  How it was built). Shape:
  - `context.infrastructure`: an array of `{ title, rows: [[label, value], ...] }` cards — e.g.
    Database (provider, host/ports, security, table count), Authentication (library, providers,
    sessions), Hosting & code (repo, deploy target), Environment (var **NAMES** only, never values),
    Tooling (any MCPs). Mirror the "Backend & data" + "Runtime snapshot" findings.
  - `context.buildSteps` (optional): `[{ phase, items: [{ what, why }] }]` if the build history is
    known (e.g. from this session); otherwise omit it and only the Infrastructure tab appears.
  - If only `prisma/schema.prisma` exists (no `.dbml`), note the schema can be visualized once
    converted to DBML, but do not block on it.

## Output format

A scannable markdown report with these headings, then the visual:
**TL;DR** · **Stack** · **Folder map** · **Backend & data** · **Data flow** · **Runtime snapshot**
· **State & next steps**. Keep it tight and plain-English — this is an orientation, not an audit.

## Safety (hard rules)
- **Read-only.** Do not write, edit, install, migrate, delete, or start/stop anything.
- **Never reveal secrets.** Env values, tokens, API keys, connection strings → list the key NAME
  only, never the value.
- Only run commands whose purpose is inspection. When unsure, describe instead of running.

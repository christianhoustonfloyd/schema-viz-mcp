import http from "node:http";
import { readFileSync } from "node:fs";
import { resolve, isAbsolute } from "node:path";
import { exec } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseDbml } from "./parseDbml.js";
import { renderHtml } from "./renderHtml.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_SCHEMA = join(__dirname, "..", "schema.dbml");

const PORT = Number(process.env.SCHEMA_VIZ_PORT) || 4477;

let server = null;
let currentHtml = "<!doctype html><title>Schema</title><p>No schema loaded yet.</p>";
let version = 0;
let lastTitle = "Database Schema";

function ensureServer() {
  if (server) return Promise.resolve();
  return new Promise((res, rej) => {
    server = http.createServer((req, reqRes) => {
      if (req.url === "/version") {
        reqRes.writeHead(200, { "Content-Type": "text/plain" });
        reqRes.end(String(version));
        return;
      }
      reqRes.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      reqRes.end(currentHtml);
    });
    server.on("error", rej);
    server.listen(PORT, "127.0.0.1", () => res());
  });
}

function openBrowser(url) {
  const cmd =
    process.platform === "darwin"
      ? `open "${url}"`
      : process.platform === "win32"
        ? `start "" "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

/**
 * Render a schema and serve it. Returns { url, tables, refs, enums, title }.
 * Provide either `dbml` (raw text) or `filePath`. With neither, the bundled
 * default schema is used. `open` controls whether the browser is launched.
 */
export async function displaySchema({ dbml, filePath, title, context, open = true } = {}) {
  let source = dbml;
  let resolvedPath = null;
  if (!source) {
    resolvedPath = filePath
      ? isAbsolute(filePath)
        ? filePath
        : resolve(process.cwd(), filePath)
      : DEFAULT_SCHEMA;
    source = readFileSync(resolvedPath, "utf8");
  }

  const model = parseDbml(source);
  if (!model.tables.length) {
    throw new Error("No tables found. Is this valid DBML?");
  }

  lastTitle = title || lastTitle;
  version += 1;
  currentHtml = renderHtml(model, lastTitle, version, context);

  const firstStart = !server;
  await ensureServer();
  const url = `http://127.0.0.1:${PORT}`;
  if (open && firstStart) openBrowser(url);

  return {
    url,
    title: lastTitle,
    source: resolvedPath,
    tables: model.tables.map((t) => t.name),
    refs: model.refs.length,
    enums: model.enums.map((e) => e.name),
  };
}

export function getStatus() {
  return {
    running: !!server,
    url: server ? `http://127.0.0.1:${PORT}` : null,
    version,
    title: lastTitle,
  };
}

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Read the styles/client fresh on each render so edits show up on the next
// display_schema call without restarting the MCP server.
function loadAssets() {
  return {
    css: readFileSync(join(__dirname, "styles.css"), "utf8"),
    clientJs: readFileSync(join(__dirname, "client.js"), "utf8"),
  };
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Safe-encode a JS value for embedding in a <script> as a literal.
function jsonForScript(value) {
  return JSON.stringify(value ?? null)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e");
}

/**
 * @param context optional { infrastructure: [{title, rows:[[label,value]]}], buildSteps: [{phase, items:[{what,why}]}] }
 *   When present, an "Infrastructure" and/or "How it was built" tab appear next to "Schema".
 */
export function renderHtml(model, title, version, context) {
  const { css, clientJs } = loadAssets();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>${css}</style>
</head>
<body>
<div id="toolbar">
  <span id="title"></span>
  <span id="meta"></span>
  <div id="tabs">
    <button data-tab="schema" class="tab active">Schema</button>
    <button data-tab="infra" class="tab">Infrastructure</button>
    <button data-tab="history" class="tab">How it was built</button>
  </div>
  <span class="spacer"></span>
  <span id="diagram-controls">
    <button data-act="toggle-explanations">Show explanations</button>
    <button data-act="zoomout">−</button>
    <button data-act="reset">Reset</button>
    <button data-act="zoomin">+</button>
    <button data-act="arrange">Auto-arrange</button>
  </span>
</div>
<div id="stage">
  <div id="canvas"><svg id="edges"></svg></div>
</div>
<div id="infra" class="panel" style="display:none"></div>
<div id="history" class="panel" style="display:none"></div>
<div id="about" style="display:none"></div>
<div id="enums" style="display:none"></div>
<script>
window.SCHEMA = ${jsonForScript(model)};
window.TITLE = ${JSON.stringify(title)};
window.VERSION = ${JSON.stringify(String(version))};
window.CONTEXT = ${jsonForScript(context)};
</script>
<script>${clientJs}</script>
</body>
</html>`;
}

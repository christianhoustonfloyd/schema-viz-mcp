// Serve a specific .dbml file on a chosen port, without going through MCP.
// Usage: node scripts/serve-file.js <path-to.dbml> [port]
process.env.SCHEMA_VIZ_PORT = process.argv[3] || "4488";

const { displaySchema } = await import("../lib/viewer.js");

const file = process.argv[2];
const r = await displaySchema({
  filePath: file,
  title: "LLM Tinder — Schema (explain mode)",
  open: false,
});
console.log("Serving at:", r.url);
console.log("Tables:", r.tables.length, "| Relationships:", r.refs);
console.log("Press Ctrl+C to stop.");

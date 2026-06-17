// Standalone smoke test: renders the bundled schema and opens it in the browser
// without going through MCP. Run with `npm run demo`.
import { displaySchema } from "../lib/viewer.js";

const r = await displaySchema({ title: "LLM Tinder — Schema" });
console.log("Serving at:", r.url);
console.log("Tables:", r.tables.join(", "));
console.log("Relationships:", r.refs);
console.log("Enums:", r.enums.join(", ") || "(none)");
console.log("Press Ctrl+C to stop.");

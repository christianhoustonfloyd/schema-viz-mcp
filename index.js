#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { displaySchema, getStatus } from "./lib/viewer.js";

const server = new Server(
  { name: "schema-viz", version: "0.1.0" },
  { capabilities: { tools: {} } }
);

const TOOLS = [
  {
    name: "display_schema",
    description:
      "Render a database schema as an interactive, dbdiagram.io-style ER diagram " +
      "(draggable table cards, relationship lines, pan/zoom) in the local browser. " +
      "Accepts DBML text via `dbml`, or a path to a .dbml file via `filePath`. " +
      "With neither, it shows the bundled project schema. The browser view live-reloads " +
      "when you call this again with an updated schema.",
    inputSchema: {
      type: "object",
      properties: {
        dbml: {
          type: "string",
          description: "Raw DBML source (dbdiagram.io syntax). Takes precedence over filePath.",
        },
        filePath: {
          type: "string",
          description: "Path to a .dbml file (absolute, or relative to the server's cwd).",
        },
        title: {
          type: "string",
          description: "Title shown in the diagram toolbar.",
        },
        open: {
          type: "boolean",
          description: "Open the browser automatically on first render (default true).",
        },
        context: {
          type: "object",
          description:
            "Optional extra panels beyond the schema diagram. When provided, an 'Infrastructure' " +
            "and/or 'How it was built' tab appear. Shape: { infrastructure: [{ title, rows: [[label, value], ...] }], " +
            "buildSteps: [{ phase, items: [{ what, why }] }] }. Use for live wiring (database, auth/OAuth, env var NAMES " +
            "only — never secret values, repo, MCP) and the build narrative.",
          properties: {
            infrastructure: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  rows: { type: "array", items: { type: "array", items: { type: "string" } } },
                },
              },
            },
            buildSteps: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  phase: { type: "string" },
                  items: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: { what: { type: "string" }, why: { type: "string" } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  {
    name: "get_schema_viewer_status",
    description:
      "Return whether the schema viewer server is running and its URL.",
    inputSchema: { type: "object", properties: {} },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;
  try {
    if (name === "display_schema") {
      const r = await displaySchema(args);
      const lines = [
        `Schema rendered and served at ${r.url}`,
        `Title: ${r.title}`,
        `Tables (${r.tables.length}): ${r.tables.join(", ")}`,
        `Relationships: ${r.refs}`,
        r.enums.length ? `Enums: ${r.enums.join(", ")}` : null,
        r.source ? `Source: ${r.source}` : `Source: inline DBML`,
        `The browser view auto-reloads on the next display_schema call.`,
      ].filter(Boolean);
      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    if (name === "get_schema_viewer_status") {
      const s = getStatus();
      return { content: [{ type: "text", text: JSON.stringify(s, null, 2) }] };
    }
    return {
      content: [{ type: "text", text: `Unknown tool: ${name}` }],
      isError: true,
    };
  } catch (err) {
    return {
      content: [{ type: "text", text: `Error: ${err.message}` }],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("schema-viz MCP server running on stdio");

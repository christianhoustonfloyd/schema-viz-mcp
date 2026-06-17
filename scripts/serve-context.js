// Serve a .dbml file WITH an infrastructure + build-history context, so the
// viewer shows the Schema / Infrastructure / How-it-was-built tabs.
// Usage: node scripts/serve-context.js <path-to.dbml> [port]
process.env.SCHEMA_VIZ_PORT = process.argv[3] || "4499";

const { displaySchema } = await import("../lib/viewer.js");

const context = {
  infrastructure: [
    {
      title: "Database",
      rows: [
        ["Type", "Supabase Postgres (cloud)"],
        ["Project", "qjtidopotedjqvvdecje"],
        ["App connection", "pooled · port 6543"],
        ["Migrations", "direct · port 5432"],
        ["Security", "Row-Level Security on"],
        ["Tables", "9"],
      ],
    },
    {
      title: "Authentication",
      rows: [
        ["Library", "Auth.js (NextAuth v5)"],
        ["Providers", "Email + password, Google OAuth"],
        ["Sessions", "JWT"],
        ["OAuth client", "704862809723-…googleusercontent.com"],
        ["Local OAuth port", "3100"],
      ],
    },
    {
      title: "Hosting & code",
      rows: [
        ["Repo", "github.com/christianhoustonfloyd/llm-tinder"],
        ["Visibility", "Public"],
        ["Deploy target", "Vercel (pending)"],
      ],
    },
    {
      title: "Environment (names only)",
      rows: [
        ["DATABASE_URL", "pooled Postgres connection"],
        ["DIRECT_URL", "direct connection (migrations)"],
        ["AUTH_SECRET", "signs login sessions"],
        ["AUTH_GOOGLE_ID / _SECRET", "Google OAuth credentials"],
        ["AUTH_URL", "OAuth callback base"],
      ],
    },
    {
      title: "Tooling (MCP)",
      rows: [
        ["Supabase MCP", "inspect the live database"],
        ["schema-viz MCP", "this diagram tool"],
      ],
    },
  ],
  buildSteps: [
    {
      phase: "Plan & reusable tools",
      items: [
        { what: "Designed the app + data model, wrote CLAUDE.md", why: "A blueprint before any code" },
        { what: "Built the Database Visualizer (/schema)", why: "See the database as a diagram, not raw text" },
        { what: "Built /xray", why: "One command explains any project's backend" },
      ],
    },
    {
      phase: "Built the app",
      items: [
        { what: "Scaffolded Next.js + Prisma + Tailwind", why: "Foundation for pages, data, and styling" },
        { what: "Swipe deck + matches list", why: "The core thing users actually do" },
        { what: "Email + password login (Auth.js)", why: "So accounts and matches belong to someone" },
        { what: "Seeded 10 real AI models", why: "Real content to swipe on from day one" },
      ],
    },
    {
      phase: "Moved to the cloud & secured it",
      items: [
        { what: "Migrated SQLite → Supabase Postgres", why: "A real cloud database: always on, shareable" },
        { what: "Enabled Row-Level Security", why: "Closes the public back door to your data" },
        { what: "Connected the Supabase MCP", why: "Lets Claude read the live database directly" },
      ],
    },
    {
      phase: "Shipped & extended",
      items: [
        { what: "Pushed to a public GitHub repo", why: "Backup, history, and a portfolio piece" },
        { what: "Added Google OAuth sign-in", why: "One-click login, no new password" },
        { what: "Updated docs, Vercel-ready", why: "The next chat can deploy with no guesswork" },
      ],
    },
  ],
};

const file = process.argv[2];
const r = await displaySchema({
  filePath: file,
  title: "LLM Tinder — Dashboard",
  context,
  open: false,
});
console.log("Serving at:", r.url, "| tables:", r.tables.length);
console.log("Press Ctrl+C to stop.");

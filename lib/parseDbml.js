// A small, dependency-free DBML parser.
// Supports the subset used by dbdiagram.io that we care about:
//   Enum <name> { ... }
//   Table <name> [settings] { <fields...>  Indexes { ... }  Note { ... } }
//   field:  <name> <type> [pk, unique, not null, ref: > t.f, default: ...]
//   Ref:   a.b > c.d [delete: cascade]   (also <, -)
//
// Returns: { tables: [{name, fields:[{name,type,pk,unique,notNull,fk}]}],
//            enums: [{name, values:[..]}],
//            refs:  [{fromTable, fromField, toTable, toField}] }

function stripComments(src) {
  // Remove block comments, then line comments (// ...). Backtick defaults like
  // `now()` contain no //, so a naive line-comment strip is safe for our inputs.
  src = src.replace(/\/\*[\s\S]*?\*\//g, "");
  return src
    .split(/\r?\n/)
    .map((line) => {
      const i = line.indexOf("//");
      return i === -1 ? line : line.slice(0, i);
    })
    .join("\n");
}

function unquote(s) {
  if (!s) return s;
  return s.replace(/^["'`]|["'`]$/g, "");
}

// Pull the text out of a quoted DBML string (single/double/backtick or triple).
function extractQuoted(s) {
  if (!s) return null;
  s = s.trim();
  let m = s.match(/^'''([\s\S]*?)'''/);
  if (m) return m[1].trim();
  m = s.match(/^(['"`])([\s\S]*?)\1/);
  if (m) return m[2].trim();
  return s.replace(/^['"`]|['"`]$/g, "").trim();
}

// Split a source string into top-level items: brace blocks and single lines.
function splitTopLevel(src) {
  const items = [];
  let buf = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "{") {
      let depth = 1;
      let j = i + 1;
      let body = "";
      while (j < src.length && depth > 0) {
        const cj = src[j];
        if (cj === "{") depth++;
        else if (cj === "}") {
          depth--;
          if (depth === 0) break;
        }
        body += cj;
        j++;
      }
      items.push({ type: "block", header: buf.trim(), body });
      buf = "";
      i = j; // skip to closing brace
      continue;
    }
    if (c === "\n") {
      if (buf.trim()) items.push({ type: "line", text: buf.trim() });
      buf = "";
      continue;
    }
    buf += c;
  }
  if (buf.trim()) items.push({ type: "line", text: buf.trim() });
  return items;
}

// Split field settings by comma, respecting parens and quotes.
function splitSettings(s) {
  const out = [];
  let cur = "";
  let depth = 0;
  let quote = null;
  for (const ch of s) {
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

function makeRef(a, op, b) {
  // ">" => left is the many side (holds the FK). "<" => right side holds FK.
  if (op === "<") {
    return { fromTable: b.table, fromField: b.field, toTable: a.table, toField: a.field };
  }
  return { fromTable: a.table, fromField: a.field, toTable: b.table, toField: b.field };
}

function parseField(text, tableName, refs) {
  const m = text.match(/\[([\s\S]*)\]\s*$/);
  let settings = "";
  let head = text;
  if (m) {
    settings = m[1];
    head = text.slice(0, m.index).trim();
  }
  const parts = head.split(/\s+/).filter(Boolean);
  if (parts.length < 1) return null;
  const name = unquote(parts[0]);
  if (!name) return null;
  const type = parts.slice(1).join(" ");
  const field = { name, type, pk: false, unique: false, notNull: false, fk: false };

  for (const raw of splitSettings(settings)) {
    const o = raw.trim();
    const lower = o.toLowerCase();
    if (lower === "pk" || lower === "primary key") field.pk = true;
    else if (lower === "unique") field.unique = true;
    else if (lower === "not null") field.notNull = true;
    else if (lower.startsWith("ref:")) {
      const rm = o.match(/ref:\s*([<>-])\s*([\w.\"']+)\.(["'`]?\w+["'`]?)/i);
      if (rm) {
        refs.push(
          makeRef(
            { table: tableName, field: name },
            rm[1],
            { table: unquote(rm[2]), field: unquote(rm[3]) }
          )
        );
      }
    } else if (lower.startsWith("note:")) {
      // Plain-English annotation. Convention: 'What it is || Why it matters'.
      const nm = o.match(/note:\s*([\s\S]*)$/i);
      if (nm) field.note = extractQuoted(nm[1]);
    }
  }
  return field;
}

export function parseDbml(src) {
  const cleaned = stripComments(src);
  const items = splitTopLevel(cleaned);

  const tables = [];
  const enums = [];
  const refs = [];
  let project = null;

  for (const item of items) {
    if (item.type === "block") {
      const header = item.header;
      let hm;
      if ((hm = header.match(/^Project\b\s*(["'`][^"'`]+["'`]|[\w.-]+)?/i))) {
        // Whole-schema overview. Grab the Note (single or triple-quoted, possibly
        // multi-line) straight from the raw body so newlines survive.
        const nameRaw = hm[1] ? unquote(hm[1]) : null;
        const noteMatch = item.body.match(
          /Note\s*:?\s*('''[\s\S]*?'''|"""[\s\S]*?"""|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`)/i
        );
        project = {
          name: nameRaw,
          note: noteMatch ? extractQuoted(noteMatch[1]) : null,
        };
      } else if ((hm = header.match(/^Enum\s+(["'`]?[\w.]+["'`]?)/i))) {
        const name = unquote(hm[1]);
        const values = splitTopLevel(item.body)
          .filter((b) => b.type === "line")
          .map((b) => unquote(b.text.split(/\s|\[/)[0]))
          .filter(Boolean);
        enums.push({ name, values });
      } else if ((hm = header.match(/^Table\s+(["'`]?[\w.]+["'`]?)/i))) {
        const name = unquote(hm[1]);
        const table = { name, fields: [], note: null };
        for (const sub of splitTopLevel(item.body)) {
          if (sub.type === "block") {
            // Note { '...' } block → table-level explainer; Indexes { } skipped.
            if (/^Note\b/i.test(sub.header)) table.note = extractQuoted(sub.body);
            continue;
          }
          const t = sub.text;
          if (/^Indexes\b/i.test(t)) continue;
          const nm = t.match(/^Note:\s*([\s\S]+)$/i);
          if (nm) {
            table.note = extractQuoted(nm[1]);
            continue;
          }
          const field = parseField(t, name, refs);
          if (field) table.fields.push(field);
        }
        tables.push(table);
      }
      continue;
    }

    // single line: only Ref statements matter at top level
    const rm = item.text.match(
      /^Ref\b[^:]*:\s*(["'`]?[\w.]+["'`]?)\.(["'`]?\w+["'`]?)\s*([<>-])\s*(["'`]?[\w.]+["'`]?)\.(["'`]?\w+["'`]?)/i
    );
    if (rm) {
      refs.push(
        makeRef(
          { table: unquote(rm[1]), field: unquote(rm[2]) },
          rm[3],
          { table: unquote(rm[4]), field: unquote(rm[5]) }
        )
      );
    }
  }

  // Mark foreign-key fields (those on the "from" side of a ref).
  const fkSet = new Set(refs.map((r) => `${r.fromTable}.${r.fromField}`));
  for (const t of tables) {
    for (const f of t.fields) {
      if (fkSet.has(`${t.name}.${f.name}`)) f.fk = true;
    }
  }

  return { tables, enums, refs, project };
}

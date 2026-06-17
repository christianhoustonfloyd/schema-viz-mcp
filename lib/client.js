/* Browser-side interactive ER diagram renderer.
 * Globals injected by the page: window.SCHEMA, window.TITLE, window.VERSION.
 * No build step, no dependencies — plain DOM.
 *
 * When the DBML carries plain-English notes, each table shows a "Why this table
 * matters" banner (always on) and can reveal two extra columns per field
 * (What it is / Why it matters). Those columns are OFF by default and toggle via
 * a button on each table, or all at once via the toolbar button. */
(function () {
  const SCHEMA = window.SCHEMA;

  const HAS_NOTES = SCHEMA.tables.some((t) => t.fields.some((f) => f.note));
  const WIDE = 600;
  const NARROW = 250;
  const GAP_Y = 56;
  const INIT = { tx: 40, ty: 24, scale: 1 };

  const stage = document.getElementById("stage");
  const canvas = document.getElementById("canvas");
  const edges = document.getElementById("edges");

  document.getElementById("title").textContent = window.TITLE || "Database Schema";
  document.getElementById("meta").textContent =
    SCHEMA.tables.length + " tables · " + SCHEMA.refs.length + " relationships";

  const view = { ...INIT };
  const pos = {};       // table name -> {x, y}
  const nodes = {};     // table name -> table DOM element
  const rowEls = {};    // table name -> { fieldName -> row DOM element }

  // Per-table: are the explanation columns showing? Default OFF.
  const showCols = {};
  SCHEMA.tables.forEach((t) => (showCols[t.name] = false));
  let globalShow = false;

  function hue(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return h;
  }

  function hasFieldNotes(t) {
    return t.fields.some((f) => f.note);
  }

  function tableWidth(t) {
    return showCols[t.name] ? WIDE : NARROW;
  }

  function splitNote(note) {
    if (!note) return ["", ""];
    const i = note.indexOf("||");
    if (i === -1) return [note.trim(), ""];
    return [note.slice(0, i).trim(), note.slice(i + 2).trim()];
  }

  // Split free text into paragraphs (blank line separates; lines within a block
  // are joined with a space so DBML indentation does not leak through).
  function paragraphs(text) {
    return text
      .split(/\n\s*\n/)
      .map((block) =>
        block
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .join(" ")
      )
      .filter(Boolean);
  }

  function badge(cls, text) {
    const b = document.createElement("span");
    b.className = "badge " + cls;
    b.textContent = text;
    return b;
  }

  function cell(cls, text) {
    const c = document.createElement("div");
    c.className = "cell " + cls;
    if (text) c.textContent = text;
    return c;
  }

  // Build (or rebuild) a table's inner content based on its current showCols flag.
  function renderTableInner(el, t) {
    const explain = showCols[t.name];
    el.innerHTML = "";
    el.className = "tbl" + (explain ? " explain" : "");
    el.style.width = tableWidth(t) + "px";

    // Header: name + (optional) per-table toggle button.
    const header = document.createElement("div");
    header.className = "tbl-header";
    header.style.background = "hsl(" + hue(t.name) + " 62% 48%)";
    const titleSpan = document.createElement("span");
    titleSpan.className = "th-name";
    titleSpan.textContent = t.name;
    header.appendChild(titleSpan);

    if (HAS_NOTES && hasFieldNotes(t)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tbl-toggle";
      btn.textContent = explain ? "Hide" : "Explain";
      // Stop the card drag from starting when pressing the button.
      btn.addEventListener("pointerdown", (e) => e.stopPropagation());
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        showCols[t.name] = !showCols[t.name];
        rebuildTable(t);
        renderEdges();
      });
      header.appendChild(btn);
    }
    el.appendChild(header);

    // Table-level "why this matters" banner — always shown when present.
    if (t.note) {
      const note = document.createElement("div");
      note.className = "tbl-note";
      const label = document.createElement("span");
      label.className = "nb-label";
      label.textContent = "Why this table matters";
      note.appendChild(label);
      note.appendChild(document.createTextNode(t.note));
      el.appendChild(note);
    }

    // Column headers (only when explanations are showing).
    if (explain) {
      const ch = document.createElement("div");
      ch.className = "tbl-row colhead";
      ["Field", "Type", "What it is", "Why it matters"].forEach((l) =>
        ch.appendChild(cell("", l))
      );
      el.appendChild(ch);
    }

    rowEls[t.name] = {};
    t.fields.forEach((f) => {
      const row = document.createElement("div");
      row.className = "tbl-row" + (f.pk ? " pk" : "");

      if (explain) {
        const nameCell = cell("cell-name");
        const nm = document.createElement("span");
        nm.className = "fname";
        nm.textContent = f.name;
        nameCell.appendChild(nm);
        if (f.pk) nameCell.appendChild(badge("pk", "PK"));
        if (f.fk) nameCell.appendChild(badge("fk", "FK"));
        if (f.unique && !f.pk) nameCell.appendChild(badge("uq", "U"));
        row.appendChild(nameCell);

        row.appendChild(cell("cell-type", f.type));
        const [what, why] = splitNote(f.note);
        row.appendChild(cell("cell-what", what));
        row.appendChild(cell("cell-why", why));
      } else {
        const name = document.createElement("span");
        name.className = "fname";
        name.textContent = f.name;
        row.appendChild(name);
        if (f.pk) row.appendChild(badge("pk", "PK"));
        if (f.fk) row.appendChild(badge("fk", "FK"));
        if (f.unique && !f.pk) row.appendChild(badge("uq", "U"));
        const type = document.createElement("span");
        type.className = "ftype";
        type.textContent = f.type;
        row.appendChild(type);
      }

      el.appendChild(row);
      rowEls[t.name][f.name] = row;
    });
  }

  function buildTables() {
    canvas.querySelectorAll(".tbl").forEach((n) => n.remove());
    SCHEMA.tables.forEach((t) => {
      const el = document.createElement("div");
      el.className = "tbl";
      canvas.appendChild(el);
      nodes[t.name] = el;
      // The whole card is a drag handle; the listener survives innerHTML rebuilds.
      makeDraggable(el, el, t.name);
      renderTableInner(el, t);
    });
  }

  function rebuildTable(t) {
    renderTableInner(nodes[t.name], t);
    placeNode(t.name);
  }

  function autoArrange() {
    // Masonry into columns. Column width = widest current table so columns never
    // overlap even when some tables are expanded and others compact.
    const widths = SCHEMA.tables.map((t) => nodes[t.name].offsetWidth);
    const colW = Math.max.apply(null, widths);
    const gapX = colW > 400 ? 130 : 90;
    const n = SCHEMA.tables.length;
    const cols = Math.max(1, Math.round(Math.sqrt(n) * (colW > 400 ? 0.8 : 1.3)));
    const colH = new Array(cols).fill(0);
    SCHEMA.tables.forEach((t) => {
      let c = 0;
      for (let i = 1; i < cols; i++) if (colH[i] < colH[c]) c = i;
      pos[t.name] = { x: c * (colW + gapX), y: colH[c] };
      colH[c] += nodes[t.name].offsetHeight + GAP_Y;
    });
  }

  function placeNode(name) {
    const p = pos[name];
    const el = nodes[name];
    el.style.left = p.x + "px";
    el.style.top = p.y + "px";
  }

  // Anchor on the edge of a specific field row, measured from the live DOM so it
  // works regardless of row height or table width.
  function anchor(tableName, fieldName, side) {
    const p = pos[tableName];
    const node = nodes[tableName];
    const row = rowEls[tableName] && rowEls[tableName][fieldName];
    const y = row ? p.y + row.offsetTop + row.offsetHeight / 2 : p.y + 20;
    const x = side === "right" ? p.x + node.offsetWidth : p.x;
    return { x, y };
  }

  function renderEdges() {
    let svg = "";
    SCHEMA.refs.forEach((r) => {
      if (!nodes[r.fromTable] || !nodes[r.toTable]) return;
      const fromRow = rowEls[r.fromTable] && rowEls[r.fromTable][r.fromField];
      const toRow = rowEls[r.toTable] && rowEls[r.toTable][r.toField];
      if (!fromRow || !toRow) return;

      const fromCx = pos[r.fromTable].x + nodes[r.fromTable].offsetWidth / 2;
      const toCx = pos[r.toTable].x + nodes[r.toTable].offsetWidth / 2;
      const fromSide = fromCx <= toCx ? "right" : "left";
      const toSide = fromCx <= toCx ? "left" : "right";
      const a = anchor(r.fromTable, r.fromField, fromSide);
      const b = anchor(r.toTable, r.toField, toSide);
      const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
      const c1x = fromSide === "right" ? a.x + dx : a.x - dx;
      const c2x = toSide === "right" ? b.x + dx : b.x - dx;
      svg +=
        '<path d="M ' + a.x + " " + a.y + " C " + c1x + " " + a.y + ", " +
        c2x + " " + b.y + ", " + b.x + " " + b.y + '"/>';
      svg += '<circle cx="' + a.x + '" cy="' + a.y + '" r="3.5"/>';
      svg += '<circle cx="' + b.x + '" cy="' + b.y + '" r="3.5"/>';
    });
    edges.innerHTML = svg;
  }

  function applyTransform() {
    canvas.style.transform =
      "translate(" + view.tx + "px," + view.ty + "px) scale(" + view.scale + ")";
  }

  function makeDraggable(el, handle, name) {
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return; // left button only
      e.stopPropagation(); // don't start a background pan
      const start = { mx: e.clientX, my: e.clientY, x: pos[name].x, y: pos[name].y };
      const move = (ev) => {
        pos[name].x = start.x + (ev.clientX - start.mx) / view.scale;
        pos[name].y = start.y + (ev.clientY - start.my) / view.scale;
        placeNode(name);
        renderEdges();
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      // Window-level listeners (no setPointerCapture) — robust across browsers.
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });
  }

  // Pan by dragging the background.
  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".tbl")) return;
    stage.classList.add("panning");
    const start = { mx: e.clientX, my: e.clientY, tx: view.tx, ty: view.ty };
    const move = (ev) => {
      view.tx = start.tx + (ev.clientX - start.mx);
      view.ty = start.ty + (ev.clientY - start.my);
      applyTransform();
    };
    const up = () => {
      stage.classList.remove("panning");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });

  // Zoom to cursor.
  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      const newScale = Math.min(2.5, Math.max(0.2, view.scale * factor));
      const k = newScale / view.scale;
      view.tx = px - k * (px - view.tx);
      view.ty = py - k * (py - view.ty);
      view.scale = newScale;
      applyTransform();
    },
    { passive: false }
  );

  function zoomBy(factor) {
    const rect = stage.getBoundingClientRect();
    const px = rect.width / 2;
    const py = rect.height / 2;
    const newScale = Math.min(2.5, Math.max(0.2, view.scale * factor));
    const k = newScale / view.scale;
    view.tx = px - k * (px - view.tx);
    view.ty = py - k * (py - view.ty);
    view.scale = newScale;
    applyTransform();
  }

  function reset() {
    view.tx = INIT.tx;
    view.ty = INIT.ty;
    view.scale = INIT.scale;
    applyTransform();
  }

  function setGlobalExplain(on) {
    globalShow = on;
    SCHEMA.tables.forEach((t) => (showCols[t.name] = on));
    SCHEMA.tables.forEach((t) => rebuildTable(t));
    autoArrange();
    Object.keys(nodes).forEach(placeNode);
    renderEdges();
    const gb = document.querySelector("[data-act=toggle-explanations]");
    if (gb) gb.textContent = on ? "Hide explanations" : "Show explanations";
  }

  document.getElementById("toolbar").addEventListener("click", (e) => {
    const act = e.target.getAttribute("data-act");
    if (act === "zoomin") zoomBy(1.2);
    else if (act === "zoomout") zoomBy(1 / 1.2);
    else if (act === "reset") reset();
    else if (act === "toggle-explanations") setGlobalExplain(!globalShow);
    else if (act === "arrange") {
      autoArrange();
      Object.keys(nodes).forEach(placeNode);
      renderEdges();
    }
  });

  // Hide the global toggle when there are no explanations to show.
  if (!HAS_NOTES) {
    const gb = document.querySelector("[data-act=toggle-explanations]");
    if (gb) gb.style.display = "none";
  }

  // Whole-schema overview panel (collapsible). Explains the project as a whole
  // and why it is split into these tables.
  if (SCHEMA.project && SCHEMA.project.note) {
    const about = document.getElementById("about");
    about.style.display = "block";
    about.dataset.has = "1";

    const head = document.createElement("div");
    head.className = "about-head";
    const titleWrap = document.createElement("div");
    const eyebrow = document.createElement("div");
    eyebrow.className = "about-eyebrow";
    eyebrow.textContent = "Start here · about this schema";
    const title = document.createElement("div");
    title.className = "about-title";
    title.textContent = SCHEMA.project.name || "Overview";
    titleWrap.appendChild(eyebrow);
    titleWrap.appendChild(title);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "about-toggle";
    btn.textContent = "Collapse";
    head.appendChild(titleWrap);
    head.appendChild(btn);

    const body = document.createElement("div");
    body.className = "about-body";
    paragraphs(SCHEMA.project.note).forEach((p) => {
      const el = document.createElement("p");
      el.textContent = p;
      body.appendChild(el);
    });

    about.appendChild(head);
    about.appendChild(body);
    btn.addEventListener("click", () => {
      const collapsed = about.classList.toggle("collapsed");
      btn.textContent = collapsed ? "Expand" : "Collapse";
    });
  }

  // Enum legend.
  if (SCHEMA.enums && SCHEMA.enums.length) {
    const box = document.getElementById("enums");
    box.style.display = "block";
    let html = "<h4>Enums</h4>";
    SCHEMA.enums.forEach((en) => {
      html +=
        '<div><span class="enum-name">' + en.name + "</span>: " +
        en.values.join(", ") + "</div>";
    });
    box.innerHTML = html;
    box.dataset.has = "1";
  }

  // ── Tabs: Schema / Infrastructure / How it was built ──
  // The two extra tabs appear only when the caller supplies CONTEXT (e.g. /xray
  // gathers the live wiring + build story and passes it to display_schema).
  const CONTEXT = window.CONTEXT;
  const tabBar = document.getElementById("tabs");
  const stagePanel = document.getElementById("stage");
  const infraPanel = document.getElementById("infra");
  const historyPanel = document.getElementById("history");
  const diagramControls = document.getElementById("diagram-controls");
  const aboutPanel = document.getElementById("about");
  const enumsPanel = document.getElementById("enums");

  const hasInfra = !!(CONTEXT && CONTEXT.infrastructure && CONTEXT.infrastructure.length);
  const hasHistory = !!(CONTEXT && CONTEXT.buildSteps && CONTEXT.buildSteps.length);

  function panelHead(title, sub) {
    const wrap = document.createElement("div");
    const h = document.createElement("div");
    h.className = "panel-head";
    h.textContent = title;
    const s = document.createElement("div");
    s.className = "panel-sub";
    s.textContent = sub;
    wrap.appendChild(h);
    wrap.appendChild(s);
    return wrap;
  }

  function buildInfra(groups) {
    const inner = document.createElement("div");
    inner.className = "panel-inner";
    inner.appendChild(
      panelHead(
        "What this project is wired to",
        "The live connections behind the schema — where the data lives and how sign-in works."
      )
    );
    const grid = document.createElement("div");
    grid.className = "infra-grid";
    groups.forEach((g) => {
      const card = document.createElement("div");
      card.className = "infra-card";
      const h = document.createElement("div");
      h.className = "infra-title";
      h.textContent = g.title;
      card.appendChild(h);
      (g.rows || []).forEach((row) => {
        const r = document.createElement("div");
        r.className = "infra-row";
        const k = document.createElement("span");
        k.className = "infra-k";
        k.textContent = row[0];
        const v = document.createElement("span");
        v.className = "infra-v";
        v.textContent = row[1] != null ? row[1] : "";
        r.appendChild(k);
        r.appendChild(v);
        card.appendChild(r);
      });
      grid.appendChild(card);
    });
    inner.appendChild(grid);
    infraPanel.appendChild(inner);
  }

  function buildHistory(steps) {
    const inner = document.createElement("div");
    inner.className = "panel-inner";
    inner.appendChild(
      panelHead(
        "How everything was built",
        "From an empty folder to a deploy-ready app, step by step."
      )
    );
    const tl = document.createElement("div");
    tl.className = "timeline";
    steps.forEach((step, i) => {
      const ph = document.createElement("div");
      ph.className = "tl-phase";
      const head = document.createElement("div");
      head.className = "tl-head";
      const num = document.createElement("span");
      num.className = "tl-num";
      num.textContent = String(i + 1);
      const ttl = document.createElement("span");
      ttl.className = "tl-title";
      ttl.textContent = step.phase;
      head.appendChild(num);
      head.appendChild(ttl);
      ph.appendChild(head);
      (step.items || []).forEach((it) => {
        const row = document.createElement("div");
        row.className = "tl-row";
        const what = document.createElement("div");
        what.className = "tl-what";
        what.textContent = it.what;
        const why = document.createElement("div");
        why.className = "tl-why";
        why.textContent = it.why || "";
        row.appendChild(what);
        row.appendChild(why);
        ph.appendChild(row);
      });
      tl.appendChild(ph);
    });
    inner.appendChild(tl);
    historyPanel.appendChild(inner);
  }

  function setTab(name) {
    const onSchema = name === "schema";
    stagePanel.style.display = onSchema ? "block" : "none";
    infraPanel.style.display = name === "infra" ? "block" : "none";
    historyPanel.style.display = name === "history" ? "block" : "none";
    if (diagramControls) diagramControls.style.display = onSchema ? "" : "none";
    if (aboutPanel)
      aboutPanel.style.display =
        onSchema && aboutPanel.dataset.has === "1" ? "block" : "none";
    if (enumsPanel)
      enumsPanel.style.display =
        onSchema && enumsPanel.dataset.has === "1" ? "block" : "none";
    if (tabBar) {
      tabBar.querySelectorAll(".tab").forEach((b) =>
        b.classList.toggle("active", b.getAttribute("data-tab") === name)
      );
    }
  }

  if (!hasInfra && !hasHistory) {
    if (tabBar) tabBar.style.display = "none"; // pure schema view
  } else {
    if (!hasInfra) tabBar.querySelector('[data-tab="infra"]').style.display = "none";
    if (!hasHistory) tabBar.querySelector('[data-tab="history"]').style.display = "none";
    if (hasInfra) buildInfra(CONTEXT.infrastructure);
    if (hasHistory) buildHistory(CONTEXT.buildSteps);
    tabBar.addEventListener("click", (e) => {
      const t = e.target.getAttribute("data-tab");
      if (t) setTab(t);
    });
  }

  // Live reload: poll the server's version and refresh when the schema changes.
  setInterval(() => {
    fetch("/version")
      .then((r) => r.text())
      .then((v) => {
        if (v.trim() !== String(window.VERSION)) location.reload();
      })
      .catch(() => {});
  }, 1500);

  buildTables();   // create DOM first so heights can be measured
  autoArrange();   // place using measured heights
  Object.keys(nodes).forEach(placeNode);
  renderEdges();
  applyTransform();
  setTab("schema"); // set initial tab visibility (schema + its side panels)
})();

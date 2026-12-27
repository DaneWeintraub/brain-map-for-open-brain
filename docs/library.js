// Read only the files explicitly supplied by the browser or the Windows launcher.
// Both use this parser, so the installed and portable maps agree.
(function (root) {
  "use strict";
  const groups = {
    project: ["projects", "Projects"], topic: ["topics", "Topics"],
    wiki: ["wiki-pages", "Wiki pages"], overview: ["overviews", "Overviews"],
    chat: ["chats", "Chats"], curated: ["curated-notes", "Notes"],
    trouble: ["troubleshooting", "Fixes"], artifact: ["artifacts", "References"]
  };
  const clean = s => s.trim().replace(/^(['"])(.*)\1$/, "$2");
  const list = s => (s || "").replace(/^\[|\]$/g, "").split(",").map(clean).filter(Boolean).slice(0, 32);
  const key = s => s.replace(/\\/g, "/").replace(/\.(?:md|markdown)$/i, "").normalize("NFC").toLowerCase();
  const slug = s => key(s).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

  function parse(text) {
    const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const header = source.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
    const fields = Object.create(null);
    let field = "";
    if (header) for (const line of header[1].split("\n")) {
      const pair = line.match(/^([\w-]+):[ \t]*(.*)$/);
      if (pair) {
        field = pair[1].toLowerCase();
        fields[field] = clean(pair[2]);
      } else if (field && /^\s*-\s+/.test(line)) {
        fields[field] += "," + clean(line.replace(/^\s*-\s+/, ""));
      } else field = "";
    }
    return { fields, body: source.slice(header?.[0].length || 0) };
  }

  function classify(path, fields) {
    const dirs = key(path).split("/");
    const file = dirs.pop();
    const domain = key(fields.domain || "");
    if (fields.overview_type || domain.endsWith("-overview") || dirs.includes("overviews")) return "overview";
    if (file === "troubleshooting" || dirs.includes("troubleshooting") || domain === "troubleshooting") return "trouble";
    if (dirs.some(d => ["chats","codex-chats"].includes(d)) || domain === "chat") return "chat";
    if (domain === "project" || dirs.includes("projects")) return "project";
    if (domain === "topic" || dirs.includes("topics")) return "topic";
    if (domain === "note" || dirs.some(d => ["notes","curated"].includes(d))) return "curated";
    return "wiki";
  }

  function build(source) {
    const nodes = [], edges = [], byId = new Map(), seen = new Set();
    const paths = new Map(), shortNames = new Map(), topics = new Map(), docs = [];
    const add = (id, type, label, group, meta = {}) => {
      if (byId.has(id)) return byId.get(id);
      const node = { id, type, label, group, meta };
      nodes.push(node);
      byId.set(id, node);
      return node;
    };
    function link(a, b, label) {
      if (!a || !b || a === b) return;
      const identity = JSON.stringify([a.id, b.id, label]);
      if (seen.has(identity)) return;
      seen.add(identity);
      edges.push({ source: a.id, target: b.id, label });
    }
    const center = add("brain", "center", "BRAIN Map", "", {
      summary: source.demo
        ? "Explore a fictional community garden wiki. Select a circle to see its links, or open All Notes to read the source pages."
        : "Select a circle to explore related notes. Search for a phrase, or use All Notes to read a document.",
      documents: source.files.length
    });
    function member(id, type, title, meta) {
      const [name, label] = groups[type];
      const hub = add("group:" + name, "group", label, "overview");
      link(center, hub, "contains");
      const node = add(id, type, title, label, meta);
      link(hub, node, "contains");
      return node;
    }
    function alias(name, node) {
      if (shortNames.has(name) && shortNames.get(name) !== node) shortNames.set(name, null);
      else shortNames.set(name, node);
    }
    for (const file of source.files) {
      const { fields, body } = parse(file.text);
      const stem = file.path.split("/").pop().replace(/\.(md|markdown)$/i, "");
      const type = classify(file.path, fields);
      const title = (fields.title || body.match(/^#[ \t]+(.+)$/m)?.[1] || stem).trim();
      const summary = fields.summary || body.split("\n").find(line => line.trim() && !/^#/.test(line)) || "";
      const tags = list(fields.tags);
      const node = member("page:" + file.path, type, title, {
        documentContent: file.text, documentTitle: title, relativePath: file.path,
        lastWrite: file.date, summary: summary.slice(0, 230), tags: tags.join(", "), domain: fields.domain || ""
      });
      docs.push({ node, fields, body, tags, stem });
      paths.set(key(file.path), node);
      alias(key(stem), node);
      alias(key(title), node);
      if (type === "topic") {
        topics.set(key(title), node);
        topics.set(key(stem), node);
      }
    }
    function resolve(from, name) {
      let ref = name.split(/[|#]/)[0].trim();
      if (!ref || /^([a-z]+:|\/\/)/i.test(ref)) return;
      try { ref = decodeURIComponent(ref); } catch { return; }
      const parts = ref.startsWith("/") ? [] : from.split("/").slice(0, -1);
      for (const piece of ref.split("/")) {
        if (piece === "..") parts.pop();
        else if (piece && piece !== ".") parts.push(piece);
      }
      return paths.get(key(parts.join("/"))) || paths.get(key(ref)) || shortNames.get(key(ref));
    }
    let extra = 0;
    for (const { node, fields, body, tags, stem } of docs) {
      for (const tag of tags) {
        const name = key(tag.replace(/^#/, ""));
        if (!name) continue;
        if (!topics.has(name) && extra < 1000) {
          topics.set(name, member("topic:" + name, "topic", tag, {}));
          extra++;
        }
        link(node, topics.get(name), "tagged");
      }
      for (const name of [...list(fields.sources), ...list(fields.artifacts)]) {
        let target = resolve(node.meta.relativePath, name);
        if (!target) {
          const id = "ref:" + key(name.split("/").pop());
          if (!byId.has(id) && extra >= 1000) continue;
          if (!byId.has(id)) extra++;
          target = member(id, "artifact", name, { summary: "Reference from a note header. File contents were not loaded." });
        }
        link(node, target, "cites");
      }
      let references = 0;
      for (const match of body.matchAll(/\[\[([^\]\n]{1,500})\]\]|\[[^\]\n]{0,500}\]\(([^)\n]{1,500})\)/g)) {
        if (++references > 100) break;
        link(node, resolve(node.meta.relativePath, match[1] || match[2]), "links to");
      }
      if (node.type === "overview") {
        const type = fields.overview_type === "topic" || /\/topics\//i.test(node.meta.relativePath) ? "topic" : "project";
        const wanted = slug(fields.target_slug || fields.target || stem);
        const target = nodes.find(n => n.type === type && (slug(n.label) === wanted ||
          slug(n.meta.relativePath?.split("/").pop() || "") === wanted));
        if (target) {
          Object.assign(target.meta, { overviewNodeId: node.id, overviewContent: node.meta.documentContent,
            overviewRelativePath: node.meta.relativePath, overviewLastWrite: node.meta.lastWrite,
            overviewStatus: fields.development_status || "" });
          link(target, node, "overview");
        }
      }
    }
    const counts = { nodes: nodes.length, edges: edges.length };
    return { nodes, edges, counts, demo: !!source.demo, installed: !!source.installed,
      generatedAt: source.generatedAt || new Date().toISOString(), brainRoot: source.name };
  }

  async function readFiles(selection) {
    const files = [];
    let total = 0;
    for (const item of selection) {
      const parts = (item.webkitRelativePath || item.name).split("/");
      if (parts.length > 1) parts.shift();
      if (parts.some(s => s.startsWith(".") || s.toLowerCase() === "node_modules")) continue;
      if (!/\.(md|markdown)$/i.test(item.name)) continue;
      if (files.length >= 1000 || item.size > 1048576 || (total += item.size) > 16777216)
        throw new Error("Choose a smaller folder. The limit is 1,000 notes, 1 MiB each and 16 MiB total.");
      const text = await item.text();
      files.push({ path: parts.join("/"), date: new Date(item.lastModified).toISOString(), text });
    }
    if (!files.length) throw new Error("No Markdown files found. Choose a wiki or a folder with .md or .markdown files.");
    return { files, name: "Local folder · this tab only" };
  }
  root.BrainLibrary = { build, readFiles };
})(globalThis);

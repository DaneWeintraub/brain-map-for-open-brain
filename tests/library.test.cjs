const test = require("node:test");
const assert = require("node:assert/strict");
global.window = global;
require("../docs/library.js");
require("../docs/sample.js");
const { build, readFiles } = BrainLibrary;
const page = (path, text) => ({ path, text, date: "2026-01-01" });

test("sample, project overviews, cross-links and citations", () => {
  const map = build(brainSample);
  assert.equal(map.nodes.length, 29);
  assert.equal(map.nodes.filter(n => n.type === "artifact").length, 4);
  assert.equal(map.nodes.find(n => n.label === "Seed library").meta.overviewStatus, "In progress");
  assert.ok(map.edges.some(e => e.source === "page:projects/rain-garden.md" && e.target === "page:plant-list.md"));
  assert.ok(map.edges.some(e => e.source === "page:projects/seed-library.md" && e.target === "page:notes/seed-packets.md"));
  for (const {source, target} of map.edges) {
    assert.ok(map.nodes.some(n => n.id === source));
    assert.ok(map.nodes.some(n => n.id === target));
  }
});

test("plain exports, links, repeated filenames, Unicode and basic frontmatter lists", () => {
  const map = build({ files: [
    page("a/a.md", "---\r\ntitle: Rain\r\ntags:\r\n  - gardens\r\nsources:\r\n  - seed-bank\r\n---\r\n[[paper|See paper]] [map](../garden%20map.markdown)"),
    page("a/paper.md", "# Été"), page("b/paper.md", "# Winter"),
    page("garden map.markdown", "[[paper]] [[Été#Notes]]"), page("Empty.md", "")
  ] });
  assert.ok(map.nodes.some(n => n.id === "topic:gardens"));
  assert.ok(map.nodes.some(n => n.id === "ref:seed-bank"));
  assert.ok(map.nodes.some(n => n.label === "Rain"));
  assert.ok(map.edges.some(e => e.target === "page:garden map.markdown" && e.label === "links to"));
  assert.equal(map.edges.filter(e => e.label === "links to" && e.target === "page:a/paper.md").length, 2);
  assert.ok(!map.edges.some(e => e.target === "page:b/paper.md" && e.label === "links to"));
});

test("portable reader skips dot folders, dependencies and unrelated formats before reading any content", async () => {
  const item = (path, size = 50) => ({
    name: path.split("/").pop(), webkitRelativePath: "Export/" + path,
    text: async () => { assert.equal(path, "notes/Test.MD"); return "# First note"; },
    size, lastModified: 1234000000000
  });
  const data = await readFiles([".hidden/a.md","notes/Test.MD","node_modules/a.md","intro.pdf"].map(p => item(p)));
  assert.equal(data.files.length, 1);
  assert.equal(data.files[0].path, "notes/Test.MD");
  assert.equal(build(data).nodes.find(n => n.type === "curated").label, "First note");
  await assert.rejects(readFiles([]), /No Markdown/);
  await assert.rejects(readFiles([item("huge.md", 1048577)]), /smaller/);
});

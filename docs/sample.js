// Fictional sample library. No file access is needed to explore the demo.
window.brainSample = {
  demo: true, name: "Sample wiki · Lantern Garden",
  files: [
    ["projects/seed-library", "Seed library", "06-13", "Seeds, Volunteers", "Collect seeds for the neighborhood swap. See [[Seed packets]] for labeling and [[Opening day]] for the handover.\n\n## This week\n- Count the dry envelopes\n- Label each variety\n- Reserve a table for seed exchange", "artifacts: [packet-template, seed-inventory]"],
    ["projects/rain-garden", "Rain garden", "06-12", "Water, Native plants", "Turn the low corner of the garden into a place for rainwater to collect. Start with the [plant list](../plant-list.md) and [[Drainage test]].", "sources: [drainage-sketch]"],
    ["projects/opening-day", "Opening day", "06-15", "Volunteers, Events", "Meet at the greenhouse before the gates open. The welcome table needs the [[Garden map]] and [[Seed library]] boxes.\n\n## Schedule\n- Set up the welcome table at 9 am\n- Lead a tour at 10 am\n- Start the seed exchange at noon"],
    ["overviews/projects/seed-library", "Seed library overview", "06-11", "Seeds", "Visitors can borrow a packet in spring and return dried seeds in autumn. The first collection focuses on ten easy-to-grow varieties.", "overview_type: project\ntarget_slug: seed-library\ndevelopment_status: In progress"],
    ["topics/water", "Water", "06-10", "Native plants", "The greenhouse and the [[Rain garden]] share one collection barrel."],
    ["plant-list", "Plant list", "06-09", "Native plants, Water", "Blue flag iris, switchgrass and swamp milkweed grow well in the damp corner. Check [[Drainage test]] before planting."],
    ["garden-map", "Garden map", "06-07", "Events", "Start at the north gate, follow the herb border and turn toward the greenhouse. See [[Opening day]].", "artifacts: [site-plan, drainage-sketch]"],
    ["notes/seed-packets", "Seed packets", "06-08", "Seeds", "Write the variety, harvest month and planting depth on each packet. Store envelopes in the cool cupboard.", "sources: [packet-template]"],
    ["notes/drainage-test", "Drainage test", "06-14", "Water", "The east bed drained overnight. The west bed still needs a shallow channel toward the [[Rain garden]]."],
    ["chats/roster", "Volunteer planning", "06-05", "Events, Volunteers", "The team agreed to run two optional tours on [[Opening day]]."],
    ["troubleshooting/hose", "Low hose pressure", "06-03", "Water", "Clean the screen at the barrel outlet, then reopen the valve slowly. Check the seals for grit."],
    ["notes/wildflowers", "Pollinator strip", "06-01", "Native plants, Seeds", "Keep a strip of wildflowers beside the fence and save seeds for the [[Seed library]]."]
  ].map(([path, title, day, tags, body, extra]) => ({
    path: path + ".md", date: "2026-" + day + "T12:00:00Z",
    text: ["---", "title: " + title, "tags: [" + tags + "]", extra || "", "---", "# " + title, "", body].join("\n")
  }))
};

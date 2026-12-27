const onDisk = location.protocol === "file:";
const initialSource = (onDisk && window.brainSource) || window.brainSample;
let data, nodes, edges, nodeById;
const folder = document.getElementById("folderPicker");
const openFolder = document.getElementById("openFolder");
const restoreLibrary = document.getElementById("restoreLibrary");
const statusLine = document.getElementById("sourceStatus");
const sourceName = document.getElementById("sourceName");

const canvas = document.getElementById("graphCanvas");
const ctx = canvas.getContext("2d");
const details = document.getElementById("details");
const mapArea = document.querySelector(".map-area");
const contentView = document.getElementById("contentView");
const searchInput = document.getElementById("searchInput");
const stats = document.getElementById("stats");
const focusChips = document.getElementById("focusChips");
const typeInputs = [...document.querySelectorAll("[data-type]")];
const navButtons = [...document.querySelectorAll("[data-view]")];
const settingsPanel = document.getElementById("settingsPanel");
const settingInputs = [...document.querySelectorAll("[data-setting]")];
const pageZoomValue = document.getElementById("pageZoomValue");
const documentModal = document.getElementById("documentModal");
const documentTitle = document.getElementById("documentTitle");
const documentPath = document.getElementById("documentPath");
const documentSummary = document.getElementById("documentSummary");
const documentBody = document.getElementById("documentBody");
const documentActions = document.getElementById("documentActions");
const settingsKey = "brainMapForOpenBrain.visualSettings.v1";
const defaultVisualSettings = {
  spread: 1.12,
  centerSpacing: 1.28,
  labelDensity: 0.55,
  connectionBrightness: 0.5,
  nodeSize: 1,
  pageZoom: 1,
  outerRingDistance: 1.02,
};

let visualSettings = loadVisualSettings();

const colorByType = {
  center: "#f1ead8",
  group: "#8d6bff",
  project: "#8d6bff",
  topic: "#7bdc5b",
  chat: "#4fa2ff",
  overview: "#f1ead8",
  wiki: "#e0b72f",
  curated: "#9aa3ad",
  trouble: "#f05d4f",
  artifact: "#f59b2f",
  "artifact-bucket": "#f59b2f",
};

const sizeByType = {
  center: 24,
  group: 15,
  project: 11,
  topic: 13,
  chat: 10,
  overview: 10,
  wiki: 8,
  curated: 9,
  trouble: 9,
  artifact: 7,
  "artifact-bucket": 10,
};

const sectionTypes = {
  "Related Projects": ["project"],
  "Recent Chats": ["chat"],
  "Project Overviews": ["overview"],
  "Known Fixes": ["trouble"],
  Artifacts: ["artifact", "artifact-bucket"],
  "Source Documents": ["wiki", "curated", "overview"],
};

const viewTitles = {
  map: { eyebrow: "Knowledge map", title: "Explore connections" },
  timeline: { eyebrow: "Timeline", title: "By date modified" },
  notes: { eyebrow: "Library", title: "All notes" },
  attachments: { eyebrow: "References", title: "Sources and artifacts" },
  dataview: { eyebrow: "Table", title: "Browse the index" },
};

let width = 0;
let height = 0;
let pixelRatio = 1;
let selectedId = "brain";
let focusId = null;
let search = "";
let transform = { x: 0, y: 0, scale: 1 };
let dragging = null;
let panning = false;
let lastPointer = null;
let pointerStart = null;
let pointerMoved = false;
let hoveredNodeId = null;
let pendingFit = false;
let framesLeft = 180;
let longPressTimer = null;
let longPressClearTimer = null;
let longPressNodeId = null;
let longPressPeeked = false;
const touchPointers = new Map();
let pinchGesture = null;
let viewHistory = [];
let browserHistoryDepth = 0;
let activeView = "map";
let screenFilter = "all";
const longPressPeekDelayMs = 550;
const longPressPeekHoldMs = 1800;

function loadLibrary(source) {
  data = BrainLibrary.build(source);
  nodes = data.nodes.map((node, index) => ({
    ...node, x: 0, y: 0, vx: 0, vy: 0, r: getNodeRadius(node), index,
    searchText: [node.label, node.type, node.group, ...Object.values(node.meta)].join(" ").toLowerCase()
  }));
  nodeById = new Map(nodes.map(node => [node.id, node]));
  edges = data.edges.map(edge => ({
    ...edge, sourceNode: nodeById.get(edge.source), targetNode: nodeById.get(edge.target)
  }));
  closeDocument();
  documentBody.replaceChildren();
  documentTitle.textContent = documentPath.textContent = documentSummary.textContent = documentActions.textContent = "";
  contentView.replaceChildren();
  hoveredNodeId = null;
  canvas.title = "";
  selectedId = "brain";
  focusId = null;
  viewHistory = [];
  browserHistoryDepth = 0;
  search = searchInput.value = "";
  typeInputs.forEach(input => { input.checked = true; });
  sourceName.textContent = source.name;
  statusLine.textContent = source.files.length + (source.files.length === 1 ? " note" : " notes") +
    (data.demo ? " · fictional example" : data.installed ? " · saved on this PC" : " · temporary view");
  document.getElementById("download").hidden = onDisk;
  openFolder.hidden = !onDisk;
  restoreLibrary.hidden = source === initialSource;
  restoreLibrary.textContent = initialSource.demo ? "Back to sample" : "Back to saved map";
  renderStats();
  renderFilterCounts();
  renderCategoryIcons();
  renderFocusChips();
  seedLayout();
  setActiveView("map");
  selectNode("brain");
  fitVisible();
}

openFolder.addEventListener("click", () => {
  if (!("webkitdirectory" in folder)) {
    statusLine.textContent = "Folder selection needs a desktop browser such as Firefox, Edge or Chrome.";
    return;
  }
  folder.click();
});
restoreLibrary.addEventListener("click", () => loadLibrary(initialSource));
folder.addEventListener("change", async () => {
  if (!folder.files.length) return;
  openFolder.disabled = restoreLibrary.disabled = true;
  statusLine.textContent = "Reading local Markdown…";
  try {
    loadLibrary(await BrainLibrary.readFiles(folder.files));
  } catch (error) {
    statusLine.textContent = error.message + " Previous map retained.";
  } finally {
    folder.value = "";
    openFolder.disabled = restoreLibrary.disabled = false;
  }
});
syncSettingInputs();
applyPageZoom();
loadLibrary(initialSource);
const initialNodeId = new URLSearchParams(location.search).get("node");
if (nodeById.has(initialNodeId)) setFocus(initialNodeId);
requestAnimationFrame(tick);

window.addEventListener("resize", resize);
initializeBrowserHistoryBridge();
window.addEventListener("popstate", () => {
  if (browserHistoryDepth > 0 || viewHistory.length) {
    restorePreviousView("browser");
  }
});
searchInput.addEventListener("input", () => {
  search = searchInput.value.trim().toLowerCase();
  scheduleFitVisible();
  renderActiveContent();
});
typeInputs.forEach((input) => input.addEventListener("change", () => {
  scheduleFitVisible();
  renderActiveContent();
}));

navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setActiveView(button.dataset.view);
  });
});

document.getElementById("settingsBtn").addEventListener("click", () => {
  settingsPanel.hidden = !settingsPanel.hidden;
});

document.getElementById("closeSettingsBtn").addEventListener("click", () => {
  settingsPanel.hidden = true;
});

settingInputs.forEach((input) => {
  input.addEventListener("input", () => {
    const setting = input.dataset.setting;
    visualSettings[setting] = Number(input.value);
    saveVisualSettings();
    if (setting === "pageZoom") {
      applyPageZoom();
      resize();
    } else {
      applyVisualSettings();
    }
  });
});

document.getElementById("resetVisualBtn").addEventListener("click", () => {
  visualSettings = { ...defaultVisualSettings };
  saveVisualSettings();
  syncSettingInputs();
  applyPageZoom();
  resize();
  applyVisualSettings(true);
});

document.getElementById("resetBtn").addEventListener("click", () => {
  setActiveView("map");
  focusId = null;
  search = "";
  searchInput.value = "";
  typeInputs.forEach((input) => (input.checked = true));
  selectedId = "brain";
  viewHistory = [];
  browserHistoryDepth = 0;
  initializeBrowserHistoryBridge();
  transform = { x: 0, y: 0, scale: 1 };
  seedLayout();
  selectNode("brain");
  fitVisible();
});

document.getElementById("fitBtn").addEventListener("click", fitVisible);

function resetEverything() {
  settingsPanel.hidden = true;
  closeDocument();
  visualSettings = { ...defaultVisualSettings };
  saveVisualSettings();
  syncSettingInputs();
  applyPageZoom();
  setActiveView("map");
  focusId = null;
  search = "";
  searchInput.value = "";
  typeInputs.forEach((input) => (input.checked = true));
  selectedId = "brain";
  viewHistory = [];
  browserHistoryDepth = 0;
  initializeBrowserHistoryBridge();
  transform = { x: 0, y: 0, scale: 1 };
  seedLayout();
  selectNode("brain");
  resize();
  fitVisible();
}

document.getElementById("closeDocumentBtn").addEventListener("click", closeDocument);
documentModal.addEventListener("click", (event) => {
  if (event.target === documentModal) closeDocument();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!documentModal.hidden) return closeDocument();
    if (!settingsPanel.hidden) { settingsPanel.hidden = true; return; }
    event.preventDefault();
    resetEverything();
  }
});

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  const touchLike = isTouchLikePointer(event);
  if (touchLike) {
    touchPointers.set(event.pointerId, { x: event.offsetX, y: event.offsetY });
    if (touchPointers.size >= 2) {
      pointerMoved = true;
      dragging = null;
      panning = false;
      clearLongPressPeekState({ clearLabel: true });
      startPinchGesture();
      canvas.setPointerCapture(event.pointerId);
      return;
    }
  }
  const point = screenToWorld(event.offsetX, event.offsetY);
  const hit = hitTest(point.x, point.y);
  lastPointer = { x: event.offsetX, y: event.offsetY };
  clearLongPressClearTimer();
  if (hit) {
    dragging = hit;
    pointerMoved = false;
    if (touchLike) {
      event.preventDefault();
      clearLongPressPeekState({ clearLabel: true });
      startLongPressPeek(hit.id);
    } else {
      setFocus(hit.id, { autoFit: false });
    }
  } else {
    clearLongPressPeekState({ clearLabel: true });
    panning = true;
  }
  pointerStart = { x: event.offsetX, y: event.offsetY };
  canvas.setPointerCapture(event.pointerId);
});

document.addEventListener("pointerdown", handleBackMouseButton, true);
document.addEventListener("auxclick", handleBackMouseButton, true);

canvas.addEventListener("contextmenu", (event) => {
  if (event.brainMapBackHandled) return;
  if (longPressPeeked) {
    event.brainMapBackHandled = true;
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  event.brainMapBackHandled = true;
  event.preventDefault();
  event.stopPropagation();
  goBackView();
});

[mapArea, details].forEach((element) => {
  element.addEventListener("contextmenu", (event) => {
    if (event.brainMapBackHandled) return;
    if (!isBackNavigationTarget(event.target)) return;
    const inDetails = Boolean(event.target.closest(".details"));
    if (!inDetails && event.target.closest("button") && !event.target.closest(".section-link, [data-back-view]")) return;
    event.brainMapBackHandled = true;
    event.preventDefault();
    goBackView();
  });
});

document.addEventListener("contextmenu", (event) => {
  if (event.brainMapBackHandled) return;
  if (!isBackNavigationTarget(event.target)) return;
  const inDetails = Boolean(event.target.closest(".details"));
  const inMapArea = Boolean(event.target.closest(".map-area"));
  if (event.target.closest("button") && !inDetails && !event.target.closest(".section-link, [data-back-view]")) return;
  if (!inMapArea && !inDetails) return;
  event.brainMapBackHandled = true;
  event.preventDefault();
  goBackView();
}, true);

function handleBackMouseButton(event) {
  if (event.brainMapBackHandled || ![3, 4].includes(event.button)) return;
  if (!isBackNavigationTarget(event.target)) return;
  event.brainMapBackHandled = true;
  event.preventDefault();
  event.stopPropagation();
  goBackView();
}

function isBackNavigationTarget(target) {
  if (!target.closest(".map-area, .details")) return false;
  if (target.closest("input, a, .document-modal, .settings-panel")) return false;
  return true;
}

canvas.addEventListener("pointermove", (event) => {
  if (isTouchLikePointer(event) && touchPointers.has(event.pointerId)) {
    touchPointers.set(event.pointerId, { x: event.offsetX, y: event.offsetY });
    if (pinchGesture) {
      updatePinchGesture();
      return;
    }
  }
  if (pointerStart && Math.hypot(event.offsetX - pointerStart.x, event.offsetY - pointerStart.y) > 4) {
    pointerMoved = true;
    cancelLongPressTimer();
    if (longPressPeeked) clearLongPressPeekState({ clearLabel: true });
  }
  if (dragging) {
    const point = screenToWorld(event.offsetX, event.offsetY);
    dragging.x = point.x;
    dragging.y = point.y;
    dragging.vx = 0;
    dragging.vy = 0;
    return;
  }
  if (panning && lastPointer) {
    transform.x += event.offsetX - lastPointer.x;
    transform.y += event.offsetY - lastPointer.y;
    lastPointer = { x: event.offsetX, y: event.offsetY };
    return;
  }
  const point = screenToWorld(event.offsetX, event.offsetY);
  const hit = hitTest(point.x, point.y);
  const nextHoveredId = hit?.id || null;
  if (hoveredNodeId !== nextHoveredId) {
    hoveredNodeId = nextHoveredId;
    canvas.title = hit?.label || "";
    canvas.style.cursor = hit ? "pointer" : "";
    render();
  }
});

canvas.addEventListener("pointerup", (event) => {
  framesLeft = 100;
  const touchLike = isTouchLikePointer(event);
  const wasPinching = Boolean(touchLike && pinchGesture);
  const releasedNode = dragging;
  const wasLongPressPeek = Boolean(longPressPeeked && releasedNode?.id === longPressNodeId);
  const wasTouchTap = Boolean(touchLike && releasedNode && !pointerMoved && !wasLongPressPeek && !wasPinching);
  const wasClick = Boolean(releasedNode && !pointerMoved);
  if (touchLike) {
    touchPointers.delete(event.pointerId);
    if (touchPointers.size < 2) pinchGesture = null;
  }
  cancelLongPressTimer();
  dragging = null;
  panning = false;
  lastPointer = null;
  pointerStart = null;
  pointerMoved = false;
  if (wasTouchTap) {
    setFocus(releasedNode.id);
    clearLongPressPeekState({ clearLabel: true });
  } else if (wasLongPressPeek) {
    scheduleLongPressPeekClear();
  } else if (wasClick) {
    scheduleFitVisible();
    clearLongPressPeekState();
  } else {
    clearLongPressPeekState({ clearLabel: true });
  }
  canvas.releasePointerCapture(event.pointerId);
});

canvas.addEventListener("pointercancel", (event) => {
  if (isTouchLikePointer(event)) {
    touchPointers.delete(event.pointerId);
    if (touchPointers.size < 2) pinchGesture = null;
  }
  dragging = null;
  panning = false;
  lastPointer = null;
  pointerStart = null;
  pointerMoved = false;
  clearLongPressPeekState({ clearLabel: true });
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
});

canvas.addEventListener("pointerleave", () => {
  clearLongPressPeekState({ clearLabel: true });
  hoveredNodeId = null;
  canvas.title = "";
  canvas.style.cursor = "";
  render();
});

function isTouchLikePointer(event) {
  return event.pointerType === "touch" || event.pointerType === "pen";
}

function startPinchGesture() {
  const points = [...touchPointers.values()];
  if (points.length < 2) return;
  const midpoint = getTouchMidpoint(points[0], points[1]);
  pinchGesture = {
    distance: getTouchDistance(points[0], points[1]),
    scale: transform.scale,
    focalPoint: screenToWorld(midpoint.x, midpoint.y),
  };
}

function updatePinchGesture() {
  const points = [...touchPointers.values()];
  if (!pinchGesture || points.length < 2 || pinchGesture.distance === 0) return;
  const midpoint = getTouchMidpoint(points[0], points[1]);
  const distance = getTouchDistance(points[0], points[1]);
  const scale = clamp(pinchGesture.scale * (distance / pinchGesture.distance), 0.22, 5);
  transform.scale = scale;
  transform.x = midpoint.x - pinchGesture.focalPoint.x * scale;
  transform.y = midpoint.y - pinchGesture.focalPoint.y * scale;
}

function getTouchMidpoint(first, second) {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

function getTouchDistance(first, second) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

function startLongPressPeek(id) {
  longPressNodeId = id;
  longPressPeeked = false;
  cancelLongPressTimer();
  longPressTimer = window.setTimeout(() => {
    if (pointerMoved || !dragging || dragging.id !== id) return;
    const node = nodeById.get(id);
    if (!node) return;
    longPressPeeked = true;
    hoveredNodeId = id;
    canvas.title = node.label;
    canvas.style.cursor = "pointer";
    render();
  }, longPressPeekDelayMs);
}

function cancelLongPressTimer() {
  if (!longPressTimer) return;
  window.clearTimeout(longPressTimer);
  longPressTimer = null;
}

function clearLongPressClearTimer() {
  if (!longPressClearTimer) return;
  window.clearTimeout(longPressClearTimer);
  longPressClearTimer = null;
}

function clearLongPressPeekState(options = {}) {
  const labelId = longPressNodeId;
  cancelLongPressTimer();
  clearLongPressClearTimer();
  if (options.clearLabel && labelId && hoveredNodeId === labelId) {
    hoveredNodeId = null;
    canvas.title = "";
    canvas.style.cursor = "";
    render();
  }
  longPressNodeId = null;
  longPressPeeked = false;
}

function scheduleLongPressPeekClear() {
  const labelId = longPressNodeId;
  if (!labelId) return;
  clearLongPressClearTimer();
  longPressClearTimer = window.setTimeout(() => {
    if (hoveredNodeId === labelId) {
      hoveredNodeId = null;
      canvas.title = "";
      canvas.style.cursor = "";
      render();
    }
    if (longPressNodeId === labelId) {
      longPressNodeId = null;
      longPressPeeked = false;
    }
    longPressClearTimer = null;
  }, longPressPeekHoldMs);
}

canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  const before = screenToWorld(event.offsetX, event.offsetY);
  const direction = event.deltaY > 0 ? 0.9 : 1.1;
  transform.scale = clamp(transform.scale * direction, 0.22, 5);
  const after = worldToScreen(before.x, before.y);
  transform.x += event.offsetX - after.x;
  transform.y += event.offsetY - after.y;
  render();
}, { passive: false });

function loadVisualSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) || "{}");
    return normalizeVisualSettings({ ...defaultVisualSettings, ...saved });
  } catch {
    return { ...defaultVisualSettings };
  }
}

function normalizeVisualSettings(settings) {
  return {
    ...settings,
    pageZoom: clamp(Number(settings.pageZoom || settings.mapScale) || defaultVisualSettings.pageZoom, 0.25, 4),
  };
}

function saveVisualSettings() {
  try { localStorage.setItem(settingsKey, JSON.stringify(visualSettings)); } catch { /* Storage is optional. */ }
}

function syncSettingInputs() {
  visualSettings = normalizeVisualSettings(visualSettings);
  for (const input of settingInputs) {
    input.value = visualSettings[input.dataset.setting];
  }
  updatePageZoomLabel();
}

function applyVisualSettings(refit = false) {
  for (const node of nodes) node.r = getNodeRadius(node);
  seedLayout();
  if (refit) fitVisible();
  render();
}

function applyPageZoom() {
  document.documentElement.style.setProperty("--page-zoom", visualSettings.pageZoom);
  updatePageZoomLabel();
}

function updatePageZoomLabel() {
  if (!pageZoomValue) return;
  pageZoomValue.textContent = `${Math.round(visualSettings.pageZoom * 100)}%`;
}

function getNodeRadius(node) {
  const base = sizeByType[node.type] || 8;
  if (isOverviewHub(node)) return 22 * visualSettings.nodeSize;
  const centerBoost = node.type === "center" ? 1 : visualSettings.nodeSize;
  return base * centerBoost;
}

function seedLayout() {
  framesLeft = 180;
  const parentMap = getLayoutParents();
  const childrenByParent = new Map();
  for (const [childId, parentId] of parentMap.entries()) {
    if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
    childrenByParent.get(parentId).push(childId);
  }
  const hubAngles = {
    "group:projects": -2.62,
    "group:topics": -0.82,
    "group:chats": 0.05,
    "group:overviews": 0.62,
    "group:curated-notes": 1.12,
    "group:wiki-pages": 1.72,
    "group:troubleshooting": 2.35,
    "group:artifacts": 3.05,
  };
  const hubs = nodes.filter(isOverviewHub);
  if (hubs.length < 7) hubs.forEach((hub, i) => {
    hubAngles[hub.id] = -Math.PI + i * Math.PI * 2 / hubs.length;
  });
  const hubRadius = 215 * visualSettings.centerSpacing * visualSettings.spread;

  for (const node of nodes) {
    if (node.type === "center") {
      node.x = 0;
      node.y = 0;
    } else if (isOverviewHub(node)) {
      const angle = hubAngles[node.id] ?? typeOffset(node.type);
      node.x = Math.cos(angle) * hubRadius;
      node.y = Math.sin(angle) * hubRadius * 0.72;
    } else {
      node.x = 0;
      node.y = 0;
    }
    node.vx = 0;
    node.vy = 0;
  }

  placeChildren(childrenByParent, "group:projects", 122);
  placeChildren(childrenByParent, "group:topics", 132);
  placeChildren(childrenByParent, "group:chats", 122);
  placeChildren(childrenByParent, "group:overviews", 132);
  placeChildren(childrenByParent, "group:curated-notes", 132);
  placeChildren(childrenByParent, "group:wiki-pages", 142);
  placeChildren(childrenByParent, "group:troubleshooting", 132);
  placeChildren(childrenByParent, "group:artifacts", 122);

  for (const node of nodes) {
    if (node.type === "center" || isOverviewHub(node)) continue;
    if (node.x || node.y) continue;
    const fallbackAngle = typeOffset(node.type) + node.index * 0.37;
    const fallbackRadius = 430 * visualSettings.spread * visualSettings.outerRingDistance;
    node.x = Math.cos(fallbackAngle) * fallbackRadius;
    node.y = Math.sin(fallbackAngle) * fallbackRadius * 0.72;
  }
  for (const node of nodes) { node.homeX = node.x; node.homeY = node.y; }
}

function placeChildren(childrenByParent, parentId, baseRadius) {
  const parent = nodeById.get(parentId);
  const childIds = childrenByParent.get(parentId) || [];
  if (!parent || !childIds.length) return;
  const sorted = childIds
    .map((id) => nodeById.get(id))
    .filter(Boolean)
    .sort((a, b) => typeRank(a.type) - typeRank(b.type) || a.label.localeCompare(b.label));

  sorted.forEach((node, index) => {
    if (node.type === "center" || isOverviewHub(node)) return;
    const total = sorted.length;
    const orbit = getOrbitRadius(node, total <= 6 ? baseRadius * 0.72 : baseRadius, total);
    const angle = Math.atan2(parent.y, parent.x) + (Math.PI * 2 * index) / Math.max(1, total);
    const wobble = ((node.index % 5) - 2) * 8;
    node.x = parent.x + Math.cos(angle) * (orbit + wobble);
    node.y = parent.y + Math.sin(angle) * (orbit * 0.72 + wobble);
    node.vx = 0;
    node.vy = 0;

    if (node.type === "group" && node.id !== parentId) {
      placeChildren(childrenByParent, node.id, 92);
    }
  });
}

function getOrbitRadius(node, baseRadius, total) {
  const crowd = Math.min(110, Math.max(0, total - 8) * 4);
  const outer = ["wiki", "curated", "overview", "trouble", "artifact"].includes(node.type) ? 34 : 0;
  return (baseRadius + crowd + outer) * visualSettings.outerRingDistance;
}

function getLayoutParents() {
  const parents = new Map();
  for (const edge of edges) {
    if (isOverviewHub(edge.sourceNode)) {
      parents.set(edge.target, edge.source);
    } else if (edge.label === "project" && edge.sourceNode.type === "group") {
      parents.set(edge.target, edge.source);
    }
  }
  for (const node of nodes) {
    if (parents.has(node.id) || node.type === "center" || isOverviewHub(node)) continue;
    if (node.type === "topic") parents.set(node.id, "group:topics");
    if (node.type === "chat") parents.set(node.id, "group:chats");
    if (node.type === "overview") parents.set(node.id, "group:overviews");
    if (node.type === "wiki") parents.set(node.id, "group:wiki-pages");
    if (node.type === "curated") parents.set(node.id, "group:curated-notes");
    if (node.type === "trouble") parents.set(node.id, "group:troubleshooting");
    if (node.type === "artifact" || node.type === "artifact-bucket") parents.set(node.id, "group:artifacts");
    if (node.type === "project") parents.set(node.id, "group:projects");
  }
  return parents;
}

function isOverviewHub(node) {
  return node?.type === "group" && node?.group === "overview";
}

function typeOffset(type) {
  return {
    "group:projects": -0.95,
    "group:topics": -0.2,
    "group:chats": 0.35,
    "group:overviews": 0.6,
    "group:curated-notes": 0.95,
    "group:wiki-pages": 1.35,
    "group:troubleshooting": 2.2,
    "group:artifacts": 3.05,
    group: -0.3,
    topic: 0.2,
    project: 0.8,
    chat: 1.5,
    overview: 1.85,
    wiki: 2.2,
    curated: 2.9,
    trouble: 3.6,
    artifact: 4.3,
  }[type] || 0;
}

function tick() {
  if (activeView !== "map") { requestAnimationFrame(tick); return; }
  if (framesLeft <= 0 && !dragging && !panning && !pinchGesture) { requestAnimationFrame(tick); return; }
  framesLeft--;
  const visible = new Set(getVisibleNodes().map((node) => node.id));
  applyForces(visible);
  render();
  requestAnimationFrame(tick);
}

function applyForces(visible) {
  for (const edge of edges) {
    if (!visible.has(edge.source) || !visible.has(edge.target)) continue;
    const a = edge.sourceNode;
    const b = edge.targetNode;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    const desired = getDesiredEdgeLength(edge);
    const force = (distance - desired) * (edge.label === "contains" ? 0.00032 : 0.000048);
    const fx = dx * force;
    const fy = dy * force;
    if (a.type !== "center" && !isOverviewHub(a) && a !== dragging) {
      a.vx += fx;
      a.vy += fy;
    }
    if (b.type !== "center" && !isOverviewHub(b) && b !== dragging) {
      b.vx -= fx;
      b.vy -= fy;
    }
  }

  const visibleNodes = nodes.filter((node) => visible.has(node.id));
  for (let i = 0; i < visibleNodes.length; i++) {
    const a = visibleNodes[i];
    for (let j = i + 1; j < Math.min(visibleNodes.length, i + 100); j++) {
      const b = visibleNodes[j];
      const dx = b.x - a.x || 0.01;
      const dy = b.y - a.y || 0.01;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const overlap = Math.max(0, a.r + b.r + 14 - distance);
      const basePush = a.type === "group" || b.type === "group" ? 115 : 78;
      const force = Math.min(1.6, basePush / (distance * distance) + overlap * 0.06);
      const fx = (dx / distance) * force;
      const fy = (dy / distance) * force;
      if (a.type !== "center" && !isOverviewHub(a) && a !== dragging) {
        a.vx -= fx;
        a.vy -= fy;
      }
      if (b.type !== "center" && !isOverviewHub(b) && b !== dragging) {
        b.vx += fx;
        b.vy += fy;
      }
    }
  }

  for (const node of visibleNodes) {
    if (node.type === "center" || isOverviewHub(node) || node === dragging) continue;
    node.vx += (node.homeX - node.x) * 0.0006;
    node.vy += (node.homeY - node.y) * 0.0006;
    node.vx = clamp(node.vx * 0.7, -2, 2);
    node.vy = clamp(node.vy * 0.7, -2, 2);
    node.x += node.vx;
    node.y += node.vy;
  }
}

function getDesiredEdgeLength(edge) {
  const centerEdge = edge.sourceNode.type === "center" || edge.targetNode.type === "center";
  if (centerEdge) return 230 * visualSettings.centerSpacing;
  if (edge.label === "contains") return 185 * visualSettings.spread;
  if (edge.label === "tagged") return 150 * visualSettings.spread;
  return 210 * visualSettings.spread;
}

function getEnabledTypes() {
  const enabled = new Set(["center", "group", "artifact-bucket"]);
  for (const input of typeInputs) {
    if (input.checked) enabled.add(input.dataset.type);
  }
  return enabled;
}

function getVisibleNodes() {
  const enabled = getEnabledTypes();
  const focusNeighbors = focusId ? getNeighborIds(focusId) : null;
  return nodes.filter((node) => {
    if (!enabled.has(node.type)) return false;
    if (focusNeighbors && !focusNeighbors.has(node.id)) return false;
    if (!search) return true;
    return node.searchText.includes(search);
  });
}

function getNeighborIds(id) {
  const ids = new Set(["brain", id]);
  for (const edge of edges) {
    if (edge.source === id) ids.add(edge.target);
    if (edge.target === id) ids.add(edge.source);
  }
  return ids;
}

function render() {
  if (activeView !== "map") return;
  ctx.clearRect(0, 0, width, height);
  const visibleNodes = getVisibleNodes();
  const visible = new Set(visibleNodes.map((node) => node.id));
  const hoveredNode = hoveredNodeId ? nodeById.get(hoveredNodeId) : null;

  ctx.save();
  ctx.translate(transform.x + width / 2, transform.y + height / 2);
  ctx.scale(transform.scale, transform.scale);

  for (const edge of edges) {
    if (!visible.has(edge.source) || !visible.has(edge.target)) continue;
    drawEdge(edge);
  }

  for (const node of visibleNodes) {
    drawNode(node);
  }

  if (hoveredNode && visible.has(hoveredNode.id) && hoveredNode.id !== selectedId) {
    drawNodeLabel(hoveredNode, { hovered: true });
  }

  ctx.restore();
}

function drawEdge(edge) {
  const a = edge.sourceNode;
  const b = edge.targetNode;
  const selected = selectedId && (edge.source === selectedId || edge.target === selectedId);
  const alpha = selected ? 0.38 + visualSettings.connectionBrightness * 0.32 : 0.05 + visualSettings.connectionBrightness * 0.16;
  const curve = getCurveControl(a, b);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(curve.x, curve.y, b.x, b.y);
  ctx.strokeStyle = selected ? `rgba(155, 193, 111, ${alpha})` : `rgba(241, 234, 216, ${alpha})`;
  ctx.lineWidth = selected ? 1.8 : 0.8;
  ctx.stroke();

  if (selected && transform.scale > 1.15) {
    const mx = (a.x + 2 * curve.x + b.x) / 4;
    const my = (a.y + 2 * curve.y + b.y) / 4;
    ctx.fillStyle = "rgba(241, 234, 216, 0.58)";
    ctx.font = "10px Segoe UI";
    ctx.fillText(edge.label, mx + 5, my - 5);
  }
}

function getCurveControl(a, b) {
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const bend = Math.min(80, Math.max(18, distance * 0.12));
  const direction = ((a.index || 0) + (b.index || 0)) % 2 === 0 ? 1 : -1;
  return {
    x: midX + (-dy / distance) * bend * direction,
    y: midY + (dx / distance) * bend * direction,
  };
}

function drawNode(node) {
  const selected = node.id === selectedId;
  const hovered = node.id === hoveredNodeId;
  const color = getNodeColor(node);
  ctx.beginPath();
  ctx.arc(node.x, node.y, node.r + (selected ? 5 : hovered ? 3 : 0), 0, Math.PI * 2);
  ctx.fillStyle = selected ? `${color}33` : "rgba(13, 17, 16, 0.88)";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? 2.5 : hovered ? 2 : 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(node.x, node.y, Math.max(3, node.r * 0.45), 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  drawCanvasIcon(node);

  if (shouldDrawLabel(node, selected, false)) drawNodeLabel(node, { selected });
}

function shouldDrawLabel(node, selected, hovered) {
  if (selected || hovered || node.type === "center") return true;
  const density = visualSettings.labelDensity;
  if (node.type === "group") return transform.scale > 0.62 || density >= 0.55;
  if (node.type === "topic") return transform.scale > 0.82 && density >= 0.3;
  if (["project", "curated", "trouble", "chat"].includes(node.type)) return transform.scale > 1.08 && density >= 0.7;
  return transform.scale > 1.32 && density >= 0.9;
}

function drawNodeLabel(node, options = {}) {
  const selected = Boolean(options.selected);
  const hovered = Boolean(options.hovered);
  const maxLength = hovered ? 44 : 28;
  const label = node.label.length > maxLength ? `${node.label.slice(0, maxLength - 3)}...` : node.label;
  const fontSize = Math.max(selected || hovered ? 14 : 12, (selected ? 13 : 11) / transform.scale);
  ctx.font = `${selected ? "600 " : ""}${fontSize}px Segoe UI`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const x = node.x;
  const y = node.y - node.r - (hovered ? 16 : 10) / Math.min(1, transform.scale);
  const textWidth = ctx.measureText(label).width;
  if (selected || hovered) {
    const paddingX = 7;
    const paddingY = 4;
    const boxHeight = fontSize + paddingY * 2;
    ctx.fillStyle = hovered ? "rgba(13, 17, 16, 0.95)" : "rgba(13, 17, 16, 0.82)";
    ctx.strokeStyle = hovered ? getNodeColor(node) : "rgba(241, 234, 216, 0.22)";
    ctx.lineWidth = 1 / Math.max(transform.scale, 0.5);
    roundRect(x - textWidth / 2 - paddingX, y - boxHeight / 2, textWidth + paddingX * 2, boxHeight, 6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = "#f1ead8";
  ctx.fillText(label, x, y);
  ctx.textBaseline = "alphabetic";
}

function roundRect(x, y, rectWidth, rectHeight, radius) {
  const r = Math.min(radius, rectWidth / 2, rectHeight / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + rectWidth - r, y);
  ctx.quadraticCurveTo(x + rectWidth, y, x + rectWidth, y + r);
  ctx.lineTo(x + rectWidth, y + rectHeight - r);
  ctx.quadraticCurveTo(x + rectWidth, y + rectHeight, x + rectWidth - r, y + rectHeight);
  ctx.lineTo(x + r, y + rectHeight);
  ctx.quadraticCurveTo(x, y + rectHeight, x, y + rectHeight - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  pixelRatio = window.devicePixelRatio || 1;
  width = rect.width;
  height = rect.height;
  canvas.width = Math.max(1, Math.floor(width * pixelRatio));
  canvas.height = Math.max(1, Math.floor(height * pixelRatio));
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  render();
}

function setActiveView(view) {
  if (!viewTitles[view]) return;
  activeView = view;
  screenFilter = "all";
  navButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  const title = viewTitles[view];
  mapArea.querySelector(".eyebrow").textContent = title.eyebrow;
  mapArea.querySelector(".topbar h2").textContent = title.title;
  settingsPanel.hidden = true;
  canvas.hidden = view !== "map";
  mapArea.querySelector(".hint").hidden = view !== "map";
  contentView.hidden = view === "map";
  mapArea.classList.toggle("content-mode", view !== "map");
  if (view === "map") {
    resize();
    scheduleFitVisible();
  } else {
    renderActiveContent();
  }
}

function renderActiveContent() {
  if (activeView === "map") return;
  const renderers = {
    timeline: renderTimelineScreen,
    notes: renderNotesScreen,
    attachments: renderAttachmentsScreen,
    dataview: renderDataviewScreen,
  };
  contentView.innerHTML = renderers[activeView]?.() || "";
  attachContentHandlers();
}

function getScreenNodes(types = null) {
  const enabled = getEnabledTypes();
  return nodes
    .filter((node) => node.type !== "center" && !isOverviewHub(node))
    .filter((node) => !types || types.includes(node.type))
    .filter((node) => enabled.has(node.type))
    .filter((node) => nodeMatchesScreenFilter(node))
    .filter((node) => nodeMatchesSearch(node))
    .sort((a, b) => getNodeDateValue(b) - getNodeDateValue(a) || a.label.localeCompare(b.label));
}

function nodeMatchesScreenFilter(node) {
  if (screenFilter === "all") return true;
  if (screenFilter === "preview") return hasDocumentPreview(node);
  if (screenFilter === "path") return Boolean(getNodePath(node));
  if (screenFilter === "recent") return getNodeDateValue(node) > 0;
  if (screenFilter === "fixes") return node.type === "trouble";
  if (screenFilter === "notes") return ["wiki", "curated", "overview"].includes(node.type);
  return node.type === screenFilter;
}

function nodeMatchesSearch(node) {
  if (!search) return true;
  return node.searchText.includes(search);
}

function renderTimelineScreen() {
  const items = getScreenNodes(["wiki", "topic", "curated", "overview", "chat", "trouble", "artifact", "artifact-bucket", "project"])
    .filter((node) => getNodeDate(node) || hasDocumentPreview(node));
  const groups = new Map();
  for (const node of items) {
    const date = getNodeDate(node) || "No date";
    const key = date.match(/\d{4}-\d{2}-\d{2}/)?.[0] || date;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(node);
  }
  return `
    ${renderScreenFilters(["all", "project", "chat", "overview", "notes", "fixes", "artifact", "preview"])}
    <div class="screen-grid timeline-grid">
      ${[...groups.entries()].map(([date, groupItems]) => `
        <section class="screen-panel">
          <h3>${escapeHtml(date)} <span>${groupItems.length}</span></h3>
          <div class="timeline-list">
            ${groupItems.map(renderScreenRow).join("")}
          </div>
        </section>
      `).join("") || renderNoResults("No timeline items match the current search and filters.")}
    </div>
  `;
}

function renderNotesScreen() {
  const items = getScreenNodes(["wiki", "topic", "curated", "overview", "chat", "trouble", "project"])
    .filter(hasDocumentPreview);
  return `
    ${renderScreenFilters(["all", "wiki", "topic", "curated", "overview", "chat", "trouble", "project"])}
    <div class="screen-summary">
      <strong>${items.length}</strong>
      <span>notes in this view</span>
    </div>
    <div class="note-grid">
      ${items.map(renderNoteCard).join("") || renderNoResults("No notes match the current search and filters.")}
    </div>
  `;
}

function renderAttachmentsScreen() {
  const artifacts = getScreenNodes(["artifact"]);
  return `<div class="screen-summary"><strong>${artifacts.length}</strong>
    <span>Names cited in note headers. Select a name to find the notes that cite it.</span></div>
    <section class="screen-panel">${artifacts.map(renderScreenRow).join("") ||
      renderNoResults("No matching references. Add sources or artifacts in a Markdown header.")}</section>`;
}

function renderDataviewScreen() {
  const items = getScreenNodes();
  return `
    ${renderScreenFilters(["all", "project", "topic", "chat", "overview", "wiki", "trouble", "artifact", "preview", "path"])}
    <div class="screen-summary">
      <strong>${items.length}</strong>
      <span>visible rows from the graph data</span>
    </div>
    <div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Group</th>
            <th>Date</th>
            <th>Path</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(renderDataRow).join("") || `<tr><td colspan="6">No rows match the current search and filters.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

function renderScreenFilters(keys) {
  return `
    <div class="screen-filterbar" aria-label="Screen filters">
      ${keys.map((key) => `
        <button class="${screenFilter === key ? "active" : ""}" data-screen-filter="${escapeHtml(key)}">
          ${escapeHtml(screenFilterLabel(key))}
        </button>
      `).join("")}
    </div>
  `;
}

function screenFilterLabel(key) {
  return {
    all: "All",
    project: "Projects",
    topic: "Topics",
    chat: "Chats",
    overview: "Overviews",
    wiki: "Wiki",
    curated: "Curated",
    trouble: "Troubleshooting",
    fixes: "Fixes",
    artifact: "References",
    "artifact-bucket": "Buckets",
    notes: "Notes",
    preview: "Has preview",
    path: "Has path",
    recent: "Dated",
  }[key] || labelType(key);
}

function renderNoteCard(node) {
  const summary = node.meta?.summary || node.meta?.documentContent || "";
  return `
    <article class="note-card" style="--node-color: ${escapeHtml(getNodeColor(node))}">
      <header>
        <span class="screen-node-icon">${screenIcon(node)}</span>
        <button data-node-id="${escapeHtml(node.id)}">${escapeHtml(node.label)}</button>
      </header>
      <div class="note-meta">
        <span>${escapeHtml(labelType(node.type))}</span>
        ${getNodeDate(node) ? `<span>${escapeHtml(compactDate(getNodeDate(node)))}</span>` : ""}
      </div>
      <p>${escapeHtml(summary).slice(0, 220)}</p>
      <div class="screen-path">${escapeHtml(getNodePath(node))}</div>
      <footer>
        <button data-doc-id="${escapeHtml(node.id)}">Open in dashboard</button>
        <button data-node-id="${escapeHtml(node.id)}">Inspect</button>
      </footer>
    </article>
  `;
}

function renderScreenRow(node) {
  return `
    <div class="screen-row" style="--node-color: ${escapeHtml(getNodeColor(node))}">
      <span class="screen-node-icon">${screenIcon(node)}</span>
      <button data-node-id="${escapeHtml(node.id)}">${escapeHtml(node.label)}</button>
      <span>${escapeHtml(labelType(node.type))}</span>
      <span>${escapeHtml(compactDate(getNodeDate(node)))}</span>
      ${hasDocumentPreview(node) ? `<button class="row-action" data-doc-id="${escapeHtml(node.id)}">Open</button>` : ""}
    </div>
  `;
}

function renderDataRow(node) {
  return `
    <tr>
      <td><button data-node-id="${escapeHtml(node.id)}">${screenIcon(node)} ${escapeHtml(node.label)}</button></td>
      <td>${escapeHtml(labelType(node.type))}</td>
      <td>${escapeHtml(node.group || "")}</td>
      <td>${escapeHtml(compactDate(getNodeDate(node)))}</td>
      <td>${escapeHtml(getNodePath(node))}</td>
      <td>${hasDocumentPreview(node) ? `<button data-doc-id="${escapeHtml(node.id)}">Open</button>` : ""}</td>
    </tr>
  `;
}

function renderNoResults(message) {
  return `<div class="screen-empty">${escapeHtml(message)}</div>`;
}

function attachContentHandlers() {
  contentView.querySelectorAll("[data-screen-filter]").forEach((item) => {
    item.addEventListener("click", () => {
      screenFilter = item.dataset.screenFilter || "all";
      renderActiveContent();
    });
  });
  contentView.querySelectorAll("[data-node-id]").forEach((item) => {
    item.addEventListener("click", () => {
      const node = nodeById.get(item.dataset.nodeId);
      if (!node) return;
      pushViewHistory();
      focusId = node.id;
      selectNode(node.id);
    });
  });
  contentView.querySelectorAll("[data-doc-id]").forEach((item) => {
    item.addEventListener("click", () => openDocument(item.dataset.docId));
  });
}

function screenIcon(node) {
  return `<span data-legend="${escapeHtml(iconKey(node))}">${nodeIcon(node)}</span>`;
}

function getNodePath(node) {
  return node.meta?.relativePath || node.meta?.path || node.meta?.root || "";
}

function getNodeDate(node) {
  return node.meta?.lastWrite || node.meta?.updated || node.meta?.updatedAt || node.meta?.created || node.meta?.createdAt || "";
}

function getNodeDateValue(node) {
  const value = Date.parse(getNodeDate(node));
  return Number.isNaN(value) ? 0 : value;
}

function hitTest(x, y) {
  const visible = getVisibleNodes();
  for (let i = visible.length - 1; i >= 0; i--) {
    const node = visible[i];
    if (Math.hypot(node.x - x, node.y - y) <= node.r + 8) return node;
  }
  return null;
}

function screenToWorld(x, y) {
  return {
    x: (x - transform.x - width / 2) / transform.scale,
    y: (y - transform.y - height / 2) / transform.scale,
  };
}

function worldToScreen(x, y) {
  return {
    x: x * transform.scale + transform.x + width / 2,
    y: y * transform.scale + transform.y + height / 2,
  };
}

function selectNode(id, options = {}) {
  const node = nodeById.get(id);
  if (!node) return;
  selectedId = id;
  renderDetails(node);
  if (options.autoFit !== false) scheduleFitVisible();
}

function setFocus(id, options = {}) {
  if (!nodeById.has(id)) return;
  pushViewHistory();
  focusId = id;
  selectNode(id, options);
}

function pushViewHistory() {
  const previous = { selectedId, focusId, transform: { ...transform }, detailsHtml: details.innerHTML };
  const last = viewHistory[viewHistory.length - 1];
  if (last && last.selectedId === previous.selectedId && last.focusId === previous.focusId && last.detailsHtml === previous.detailsHtml) return;
  viewHistory.push(previous);
  if (viewHistory.length > 40) viewHistory.shift();
  pushBrowserHistoryState();
}

function goBackView() {
  if (browserHistoryDepth > 0) {
    window.history.back();
    return;
  }
  restorePreviousView("direct");
}

function restorePreviousView(source) {
  if (source === "browser") {
    browserHistoryDepth = Math.max(0, browserHistoryDepth - 1);
  }
  const previous = viewHistory.pop();
  if (!previous) {
    focusId = null;
    selectedId = "brain";
    selectNode("brain");
    return;
  }
  selectedId = previous.selectedId || "brain";
  focusId = previous.focusId || null;
  transform = previous.transform || transform;
  if (previous.detailsHtml) {
    details.innerHTML = previous.detailsHtml;
    attachInspectorHandlers();
    render();
  } else {
    selectNode(selectedId);
  }
}

function initializeBrowserHistoryBridge() {
  try {
    window.history.replaceState({ brainMap: true, depth: 0 }, "", window.location.href);
  } catch {
    browserHistoryDepth = 0;
  }
}

function pushBrowserHistoryState() {
  try {
    browserHistoryDepth += 1;
    window.history.pushState({ brainMap: true, depth: browserHistoryDepth }, "", window.location.href);
  } catch {
    browserHistoryDepth = 0;
  }
}

function renderDetails(node) {
  if (node.id === "brain") {
    renderBrainOverview(node);
    return;
  }
  const connections = getConnections(node).slice(0, 72);
  const metaRows = Object.entries(node.meta || {})
    .filter(([key, value]) => !isHiddenMeta(key) && value !== null && value !== undefined && `${value}`.trim() !== "")
    .map(([key, value]) => renderMeta(key, value))
    .join("");
  const summary = node.meta?.summary ? `<p class="detail-summary">${escapeHtml(node.meta.summary)}</p>` : "";
  const sourceButton = hasDocumentPreview(node) ? `<button class="doc-open-btn" data-doc-id="${escapeHtml(node.id)}">Open in dashboard</button>` : "";
  const nodeColor = getNodeColor(node);
  const path = node.meta?.relativePath || node.meta?.path || node.meta?.root || "";
  const created = node.meta?.created || node.meta?.createdAt || "";
  const updated = node.meta?.updated || node.meta?.updatedAt || node.meta?.lastWrite || "";
  const tags = parseTags(node);

  details.innerHTML = `
    <div class="inspector-hero" style="--node-color: ${escapeHtml(nodeColor)}">
      <div class="inspector-icon">${nodeIcon(node)}</div>
      <div>
        <div class="inspector-title-row">
          <h2 class="detail-title">${escapeHtml(node.label)}</h2>
          <div class="inspector-actions" aria-label="Node actions">
            <button data-back-view title="Back" aria-label="Back">&#8592;</button>
          </div>
        </div>
        <span class="pill">${escapeHtml(labelType(node.type))}</span>
        ${node.group ? `<span class="pill">${escapeHtml(node.group)}</span>` : ""}
        ${path ? `<div class="inspector-path"><span>${escapeHtml(path)}</span><button data-copy="${escapeHtml(path)}" title="Copy path" aria-label="Copy path">&#10697;</button></div>` : ""}
        ${created || updated ? `<div class="inspector-dates">${created ? `Created: ${escapeHtml(compactDate(created))}` : ""}${created && updated ? " &middot; " : ""}${updated ? `Updated: ${escapeHtml(compactDate(updated))}` : ""}</div>` : ""}
        ${summary}
        ${sourceButton}
      </div>
    </div>
    ${renderProjectOverviewCard(node)}
    ${renderInspectorSections(connections)}
    ${tags.length ? renderTags(tags) : ""}
    <section class="detail-section">
      <h3>Details <span class="section-count">${Object.keys(node.meta || {}).filter((key) => !isHiddenMeta(key)).length}</span></h3>
      ${metaRows || `<div class="meta-row"><div class="meta-value">No extra metadata captured yet.</div></div>`}
    </section>
    <section class="detail-section">
      <h3>Connections <span class="section-count">${connections.length}</span></h3>
      ${renderGroupedConnections(connections) || `<div class="meta-value">No visible connections.</div>`}
    </section>
  `;

  attachInspectorHandlers();
}

function renderBrainOverview(node) {
  const overviewConnections = getOverviewConnections();
  const metaRows = Object.entries(node.meta || {})
    .filter(([key, value]) => !isHiddenMeta(key) && value !== null && value !== undefined && `${value}`.trim() !== "")
    .map(([key, value]) => renderMeta(key, value))
    .join("");
  const tags = nodes.filter(n => n.type === "topic").slice(0, 6).map(n => n.label);
  const refreshStatus = renderRefreshStatus();

  details.innerHTML = `
    <div class="inspector-hero plan-default" style="--node-color: ${escapeHtml(colorByType.center)}">
      <div class="inspector-icon">${nodeIcon(node)}</div>
      <div>
        <div class="inspector-title-row">
          <h2 class="detail-title">${escapeHtml(node.label)}</h2>
          <div class="inspector-actions" aria-label="Node actions">
            <button data-back-view title="Back" aria-label="Back">&#8592;</button>
          </div>
        </div>
        <span class="pill">Markdown library</span>
        <span class="pill">Overview</span>
        <div class="inspector-path"><span>${escapeHtml(data.brainRoot)}</span></div>
        <div class="inspector-dates">${data.counts.nodes ?? nodes.length} nodes &middot; ${data.counts.edges ?? edges.length} connections</div>
        <p class="detail-summary">${escapeHtml(node.meta?.summary || "Explore your Markdown notes.")}</p>
      </div>
    </div>
    ${refreshStatus}
    ${renderOverviewSections(overviewConnections)}
    ${tags.length ? renderTags(tags) : ""}
    <section class="detail-section">
      <h3>Details <span class="section-count">${Object.keys(node.meta || {}).filter((key) => !isHiddenMeta(key)).length}</span></h3>
      ${metaRows || `<div class="meta-row"><div class="meta-value">No extra metadata captured yet.</div></div>`}
    </section>
    <section class="detail-section">
      <h3>Connections <span class="section-count">${overviewConnections.length}</span></h3>
      ${renderGroupedConnections(overviewConnections)}
    </section>
  `;
  attachInspectorHandlers();
}

function renderProjectOverviewCard(node) {
  if (!["project", "topic"].includes(node.type)) return "";
  const title = node.type === "topic" ? "Topic Overview" : "Project Overview";
  if (!node.meta?.overviewContent) return "";
  const status = node.meta.overviewStatus || "";
  const updated = node.meta.overviewLastWrite ? compactDate(node.meta.overviewLastWrite) : "";
  const path = node.meta.overviewRelativePath || node.meta.overviewPath || "";
  const docButton = node.meta.overviewNodeId
    ? `<button class="section-link overview-doc-link" data-doc-id="${escapeHtml(node.meta.overviewNodeId)}">Open overview document</button>`
    : "";
  return `
    <section class="detail-section project-overview-card">
      <h3>
        <span>${sectionIcon("Project Overviews")} ${escapeHtml(title)}</span>
        ${updated ? `<span class="section-count">${escapeHtml(updated)}</span>` : ""}
      </h3>
      <div class="overview-card-meta">
        ${status ? `<span class="pill">${escapeHtml(status)}</span>` : ""}
        ${path ? `<span class="overview-path">${escapeHtml(path)}</span>` : ""}
      </div>
      <div class="overview-body">${markdownToHtml(node.meta.overviewContent)}</div>
      ${docButton}
    </section>
  `;
}

function renderRefreshStatus() {
  const note = data.installed ? "Reopen BRAIN Map.exe to refresh or change the saved folder."
    : data.demo ? (onDisk ? "Choose Open a folder to explore your Markdown files in this tab. Reload to return to this sample."
      : "This demo uses sample notes only. Download BRAIN Map to open your own wiki offline.")
    : "This folder is open in this tab only. Select it again to refresh.";
  return `<section class="detail-section refresh-status"><h3>About this map</h3><p>${note}</p></section>`;
}

function renderOverviewSections(connections) {
  const sections = [
    ["Source Documents", nodes.filter(n => ["wiki", "curated"].includes(n.type)).slice(0, 4).map(n => n.id)],
    ["Related Projects", getRecentProjectNodes(4).map((node) => node.id)],
    ["Recent Chats", nodes.filter(n => n.type === "chat").sort((a,b) => getNodeDateValue(b) - getNodeDateValue(a)).slice(0, 4).map(n => n.id)],
    ["Project Overviews", ["group:overviews", ...nodes.filter((node) => node.type === "overview").slice(0, 4).map((node) => node.id)]],
    ["Known Fixes", ["group:troubleshooting", ...nodes.filter((node) => node.type === "trouble").slice(0, 3).map((node) => node.id)]],
    ["Artifacts", ["group:artifacts", ...nodes.filter((node) => node.type === "artifact").slice(0, 3).map((node) => node.id)]],
  ];
  return sections.map(([title, ids]) => {
    const items = ids
      .map((id) => nodeById.get(id))
      .filter(Boolean)
      .map((node) => ({ label: title.includes("Projects") ? "related" : title.includes("Chats") ? "recent" : title.includes("Fixes") ? "fix" : "library", node }));
    if (!items.length) return "";
    return `
      <section class="detail-section">
        <h3><span>${sectionIcon(title)} ${escapeHtml(title)}</span><span><span class="section-count">${items.length}</span> &#8964;</span></h3>
        <div class="detail-list">${items.slice(0, 4).map(renderDetailItem).join("")}</div>
        <button class="section-link" data-expand-section="${escapeHtml(title)}">View all ${escapeHtml(title.toLowerCase())}</button>
      </section>
    `;
  }).join("");
}

function getOverviewConnections() {
  return edges
    .filter((edge) => edge.source === "brain" || edge.target === "brain")
    .map((edge) => {
      const other = edge.source === "brain" ? edge.targetNode : edge.sourceNode;
      return { label: edge.label, node: other };
    });
}

function getRecentProjectNodes(limit = 4) {
  return nodes
    .filter((node) => node.type === "project")
    .sort((a, b) => getNodeDateValue(b) - getNodeDateValue(a) || a.label.localeCompare(b.label))
    .slice(0, limit);
}

function getAllProjectNodes() {
  return nodes
    .filter((node) => node.type === "project")
    .sort((a, b) => a.label.localeCompare(b.label));
}

function attachInspectorHandlers() {
  details.querySelectorAll("[data-node-id]").forEach((item) => {
    item.addEventListener("click", () => {
      setFocus(item.dataset.nodeId);
    });
  });
  details.querySelectorAll("[data-doc-id]").forEach((item) => {
    item.addEventListener("click", () => openDocument(item.dataset.docId));
  });
  details.querySelectorAll("[data-tag]").forEach(item => {
    item.addEventListener("click", () => {
      searchInput.value = item.dataset.tag;
      searchInput.dispatchEvent(new Event("input"));
    });
  });
  details.querySelectorAll("[data-copy]").forEach((item) => {
    item.addEventListener("click", () => copyText(item.dataset.copy));
  });
  details.querySelectorAll("[data-back-view]").forEach((item) => {
    item.addEventListener("click", goBackView);
  });
  details.querySelectorAll("[data-expand-section]").forEach((item) => {
    item.addEventListener("click", () => expandSection(item.dataset.expandSection));
  });
}

function getConnections(node) {
  return edges
    .filter((edge) => edge.source === node.id || edge.target === node.id)
    .map((edge) => {
      const other = edge.source === node.id ? edge.targetNode : edge.sourceNode;
      return { label: edge.label, node: other };
    })
    .sort((a, b) => typeRank(a.node.type) - typeRank(b.node.type) || a.node.label.localeCompare(b.node.label));
}

function renderInspectorSections(connections) {
  return Object.entries(sectionTypes)
    .map(([title, types]) => {
      const allItems = connections.filter((connection) => types.includes(connection.node.type));
      const items = allItems.slice(0, 4);
      if (!items.length) return "";
      return `
        <section class="detail-section">
          <h3><span>${sectionIcon(title)} ${escapeHtml(title)}</span><span><span class="section-count">${allItems.length}</span> &#8964;</span></h3>
          <div class="detail-list">${items.map(renderDetailItem).join("")}</div>
          ${allItems.length > items.length ? `<button class="section-link" data-expand-section="${escapeHtml(title)}">View all ${escapeHtml(title.toLowerCase())}</button>` : ""}
        </section>
      `;
    })
    .join("");
}

function expandSection(title) {
  const node = nodeById.get(selectedId);
  if (!node) return;
  const connections = selectedId === "brain" ? getOverviewSectionItems(title) : getConnections(node);
  const types = sectionTypes[title] || [];
  const allItems = selectedId === "brain"
    ? connections
    : connections.filter((connection) => types.includes(connection.node.type));
  if (!allItems.length) return;
  pushViewHistory();
  details.innerHTML = `
    <div class="section-expanded">
      <div class="inspector-title-row">
        <h2 class="detail-title">${sectionIcon(title)} ${escapeHtml(title)}</h2>
        <div class="inspector-actions" aria-label="Section actions">
          <button data-back-view title="Back" aria-label="Back">&#8592;</button>
        </div>
      </div>
      <div class="inspector-dates">${escapeHtml(node.label)} &middot; ${allItems.length} items</div>
    </div>
    <section class="detail-section expanded-list">
      <h3><span>${sectionIcon(title)} ${escapeHtml(title)}</span><span><span class="section-count">${allItems.length}</span> &#8964;</span></h3>
      <div class="detail-list">${allItems.map(renderDetailItem).join("")}</div>
    </section>
  `;
  attachInspectorHandlers();
}

function getOverviewSectionItems(title) {
  const sections = {
    "Related Projects": getAllProjectNodes().map((node) => node.id),
    "Recent Chats": ["group:chats", ...nodes.filter((node) => node.type === "chat").map((node) => node.id)],
    "Project Overviews": ["group:overviews", ...nodes.filter((node) => node.type === "overview").map((node) => node.id)],
    "Known Fixes": ["group:troubleshooting", ...nodes.filter((node) => node.type === "trouble").map((node) => node.id)],
    Artifacts: ["group:artifacts", ...nodes.filter((node) => node.type === "artifact-bucket" || node.type === "artifact").map((node) => node.id)],
    "Source Documents": ["group:wiki-pages", ...nodes.filter((node) => node.type === "wiki" || node.type === "curated" || node.type === "overview").map((node) => node.id)],
  };
  return (sections[title] || [])
    .map((id) => nodeById.get(id))
    .filter(Boolean)
    .map((node) => ({ label: "view", node }));
}

function renderDetailItem(connection) {
  const node = connection.node;
  const docButton = hasDocumentPreview(node) ? `<button class="item-doc-action" data-doc-id="${escapeHtml(node.id)}" title="Open source" aria-label="Open source">${iconSvg("wiki")}</button>` : "";
  const date = compactDate(node.meta?.lastWrite || node.meta?.updated || node.meta?.created || "");
  return `
    <div class="detail-item">
      <button data-node-id="${escapeHtml(node.id)}">${escapeHtml(node.label)}</button>
      ${docButton || date ? `<span class="item-date">${docButton}${date ? escapeHtml(date) : ""}</span>` : ""}
      <div class="item-meta">${escapeHtml(labelType(node.type))}${connection.label ? ` &middot; ${escapeHtml(connection.label)}` : ""}</div>
    </div>
  `;
}

function renderGroupedConnections(connections) {
  const groups = new Map();
  for (const connection of connections) {
    const type = labelType(connection.node.type);
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type).push(connection);
  }
  return [...groups.entries()].map(([type, items]) => `
    <div class="type-heading">${escapeHtml(type)}</div>
    ${items.slice(0, 16).map(renderConnection).join("")}
  `).join("");
}

function renderMeta(key, value) {
  const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
  const escaped = escapeHtml(`${value}`);
  const isPath = key.toLowerCase().includes("path") || key === "root";
  const valueHtml = isPath ? `<span class="open-path">${escaped}</span>` : escaped;
  return `<div class="meta-row"><div class="meta-label">${escapeHtml(label)}</div><div class="meta-value">${valueHtml}</div></div>`;
}

function renderConnection(connection) {
  return `
    <div class="connection">
      <div class="connection-label">${escapeHtml(connection.label)}</div>
      <button class="connection-name" data-node-id="${escapeHtml(connection.node.id)}">${escapeHtml(connection.node.label)}</button>
    </div>
  `;
}

function openDocument(id) {
  const node = nodeById.get(id);
  if (!node || !hasDocumentPreview(node)) return;
  documentTitle.textContent = node.meta.documentTitle || node.label;
  documentPath.textContent = node.meta.relativePath || node.meta.path || "";
  documentSummary.textContent = "";
  documentBody.innerHTML = markdownToHtml(node.meta.documentContent || "");
  documentBody.scrollTop = 0;
  documentActions.textContent = "Read-only Markdown preview";
  documentModal.hidden = false;
  document.getElementById("closeDocumentBtn").focus();
}

function closeDocument() {
  documentModal.hidden = true;
}

function hasDocumentPreview(node) {
  return typeof node?.meta?.documentContent === "string";
}

function markdownToHtml(markdown) {
  const source = `${markdown}`.replace(/^---[\s\S]*?---\s*/, "");
  const lines = source.split(/\r?\n/);
  const html = [];
  let inList = false;
  let inCode = false;
  let codeLines = [];

  const closeList = () => {
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        codeLines = [];
      } else {
        closeList();
      }
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    if (/^#{1,3}\s+/.test(line)) {
      closeList();
      const level = line.match(/^#+/)[0].length;
      html.push(`<h${level}>${escapeHtml(line.replace(/^#{1,3}\s+/, ""))}</h${level}>`);
    } else if (/^\s*-\s+/.test(line)) {
      if (!inList) {
        html.push("<ul>");
        inList = true;
      }
      html.push(`<li>${escapeHtml(line.replace(/^\s*-\s+/, ""))}</li>`);
    } else if (line.trim()) {
      closeList();
      html.push(`<p>${escapeHtml(line)}</p>`);
    } else {
      closeList();
    }
  }
  closeList();
  if (inCode) html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  return html.join("");
}

function labelType(type) {
  return {
    center: "BRAIN",
    group: "Group",
    project: "Project",
    topic: "Topic",
    chat: "Chat",
    overview: "Project overview",
    wiki: "Source document",
    curated: "Curated note",
    trouble: "Known fix",
    artifact: "Reference",
    "artifact-bucket": "Artifact bucket",
  }[type] || type;
}

function isHiddenMeta(key) {
  return [
    "documentContent",
    "documentTitle",
    "overviewContent",
    "overviewTitle",
    "overviewNodeId",
    "overviewPath",
    "overviewRelativePath",
    "overviewLastWrite",
    "overviewSummary",
    "overviewStatus",
  ].includes(key);
}

function typeRank(type) {
  const rank = ["center", "group", "topic", "project", "overview", "curated", "wiki", "chat", "trouble", "artifact-bucket", "artifact"].indexOf(type);
  return rank === -1 ? 99 : rank;
}

function fitVisible() {
  const visible = getVisibleNodes();
  if (!visible.length) return;
  const minX = Math.min(...visible.map((n) => n.x));
  const maxX = Math.max(...visible.map((n) => n.x));
  const minY = Math.min(...visible.map((n) => n.y));
  const maxY = Math.max(...visible.map((n) => n.y));
  const graphWidth = Math.max(100, maxX - minX + 180);
  const graphHeight = Math.max(100, maxY - minY + 130);
  transform.scale = clamp(Math.min(width / graphWidth, (height - 125) / graphHeight), 0.18, 1.45);
  transform.x = -((minX + maxX) / 2) * transform.scale;
  transform.y = -((minY + maxY) / 2) * transform.scale;
  render();
}

function scheduleFitVisible() {
  if (activeView !== "map") return;
  if (pendingFit) return;
  pendingFit = true;
  requestAnimationFrame(() => {
    pendingFit = false;
    fitVisible();
  });
}

function renderStats() {
  const items = [
    ["Nodes", data.counts.nodes],
    ["Connections", data.counts.edges],
  ];
  stats.innerHTML = items.map(([label, value]) => `
    <div class="stat-card"><strong>${value ?? 0}</strong><span>${label}</span></div>
  `).join("");
}

function renderFilterCounts() {
  document.querySelectorAll("[data-count]").forEach(item => {
    const count = nodes.filter(node => node.type === item.dataset.count).length;
    item.textContent = count;
    item.closest("label").hidden = !count;
  });
}

function renderCategoryIcons() {
  document.querySelectorAll("[data-legend]").forEach((item) => {
    item.innerHTML = iconSvg(item.dataset.legend);
  });
}

function renderFocusChips() {
  if (!focusChips) return;
  const degree = new Map();
  for (const edge of edges) for (const id of [edge.source, edge.target]) {
    degree.set(id, (degree.get(id) || 0) + 1);
  }
  const chosen = nodes.filter(node => node.type === "topic")
    .sort((a, b) => degree.get(b.id) - degree.get(a.id) || a.label.localeCompare(b.label)).slice(0, 12);
  focusChips.parentElement.hidden = !chosen.length;
  focusChips.innerHTML = chosen.map((node) => `
    <button class="chip focus-chip" data-focus="${escapeHtml(node.id)}" data-focus-type="${escapeHtml(node.type)}" style="--focus-color: ${escapeHtml(getNodeColor(node))}" title="${escapeHtml(labelType(node.type))}: ${escapeHtml(node.label)}">${escapeHtml(node.label)}</button>
  `).join("");
  focusChips.querySelectorAll("[data-focus]").forEach((button) => {
    button.addEventListener("click", () => {
      setFocus(button.dataset.focus);
    });
  });
}

function getNodeColor(node) {
  if (node?.id === "group:projects") return colorByType.project;
  if (node?.id === "group:topics") return colorByType.topic;
  if (node?.id === "group:chats") return colorByType.chat;
  if (node?.id === "group:overviews") return colorByType.overview;
  if (node?.id === "group:wiki-pages") return colorByType.wiki;
  if (node?.id === "group:curated-notes") return colorByType.curated;
  if (node?.id === "group:troubleshooting") return colorByType.trouble;
  if (node?.id === "group:artifacts") return colorByType.artifact;
  return colorByType[node?.type] || "#f1ead8";
}

function nodeIcon(node) {
  if (node?.type === "center") return '<img alt="" width="43" height="43" src="assets/brain-map-icon.svg?v=1.0.0">';
  return iconSvg(iconKey(node));
}

function sectionIcon(title) {
  return {
    "Related Projects": `<span class="section-icon" data-legend="project">${iconSvg("project")}</span>`,
    "Recent Chats": `<span class="section-icon" data-legend="chat">${iconSvg("chat")}</span>`,
    "Project Overviews": `<span class="section-icon" data-legend="overview">${iconSvg("overview")}</span>`,
    "Known Fixes": `<span class="section-icon" data-legend="trouble">${iconSvg("trouble")}</span>`,
    Artifacts: `<span class="section-icon" data-legend="artifact">${iconSvg("artifact")}</span>`,
    "Source Documents": `<span class="section-icon" data-legend="wiki">${iconSvg("wiki")}</span>`,
  }[title] || "";
}

function iconKey(node) {
  const key = node?.id || node?.type || node;
  return {
    "group:projects": "project",
    "group:topics": "topic",
    "group:chats": "chat",
    "group:overviews": "overview",
    "group:wiki-pages": "wiki",
    "group:curated-notes": "curated",
    "group:troubleshooting": "trouble",
    "group:artifacts": "artifact",
    center: "B",
    group: "project",
    project: "project",
    topic: "topic",
    chat: "chat",
    overview: "overview",
    wiki: "wiki",
    curated: "curated",
    trouble: "trouble",
    artifact: "artifact",
    "artifact-bucket": "artifact",
  }[key] || key;
}

function iconSvg(key) {
  const name = iconKey(key);
  const common = 'viewBox="0 0 24 24" aria-hidden="true" focusable="false"';
  const icons = {
    project: `<svg ${common}><path d="M3.5 7.5h6l1.7 2h9.3v8.6a2.4 2.4 0 0 1-2.4 2.4H5.9a2.4 2.4 0 0 1-2.4-2.4V7.5Z" fill="currentColor" opacity=".92"/><path d="M3.5 7.5V5.9c0-1.3 1.1-2.4 2.4-2.4h4.2l1.7 2h6.3c1.3 0 2.4 1.1 2.4 2.4v1.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
    topic: `<svg ${common}><path d="M12 3.2 20.8 12 12 20.8 3.2 12 12 3.2Z" fill="currentColor" opacity=".92"/><circle cx="12" cy="12" r="2.2" fill="#07100f" opacity=".85"/></svg>`,
    chat: `<svg ${common}><path d="M5.5 5.6h13a2.8 2.8 0 0 1 2.8 2.8v5.3a2.8 2.8 0 0 1-2.8 2.8h-5.1l-4.7 3v-3H5.5a2.8 2.8 0 0 1-2.8-2.8V8.4a2.8 2.8 0 0 1 2.8-2.8Z" fill="currentColor"/><path d="M7.4 10.6h9.2M7.4 13.2h6.4" stroke="#07100f" stroke-width="1.5" stroke-linecap="round" opacity=".8"/></svg>`,
    overview: `<svg ${common}><path d="M5.5 3.8h13v16.4h-13V3.8Z" fill="currentColor" opacity=".92"/><path d="M8.2 7.3h7.6M8.2 10.2h7.6M8.2 13.1h5.8" fill="none" stroke="#07100f" stroke-width="1.45" stroke-linecap="round" opacity=".82"/><path d="m15.6 16.2 1.2 2.4 1.2-2.4 2.4-1.2-2.4-1.2-1.2-2.4-1.2 2.4-2.4 1.2 2.4 1.2Z" fill="#7bdc5b" stroke="#07100f" stroke-width="1.1" stroke-linejoin="round"/></svg>`,
    wiki: `<svg ${common}><path d="M6 3.5h8.4l4.6 4.6v12.4H6V3.5Z" fill="currentColor" opacity=".92"/><path d="M14.2 3.8v4.6h4.5M8.6 12h7M8.6 15h7M8.6 18h4.4" fill="none" stroke="#07100f" stroke-width="1.4" stroke-linecap="round" opacity=".78"/></svg>`,
    curated: `<svg ${common}><path d="M8.2 12.9 6.8 14.3a4.1 4.1 0 0 0 5.8 5.8l2.4-2.4a4.1 4.1 0 0 0 0-5.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M15.8 11.1 17.2 9.7a4.1 4.1 0 0 0-5.8-5.8L9 6.3a4.1 4.1 0 0 0 0 5.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`,
    trouble: `<svg ${common}><path d="m5.2 18.8 6.9-6.9M13.6 5.3l1.8 1.8M4.5 5.2l14.3 14.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="m14.8 4 5.2 5.2-2.6 2.6-5.2-5.2L14.8 4Z" fill="currentColor" opacity=".9"/></svg>`,
    artifact: `<svg ${common}><path d="M12 2.8 20.2 7v10L12 21.2 3.8 17V7L12 2.8Z" fill="currentColor" opacity=".92"/><path d="m3.9 7 8.1 4.2L20.1 7M12 11.2v9.5M7.8 4.9l8.2 4.3" fill="none" stroke="#07100f" stroke-width="1.4" stroke-linejoin="round" opacity=".76"/></svg>`,
  };
  return icons[name] || `<svg ${common}><circle cx="12" cy="12" r="8" fill="currentColor"/></svg>`;
}

function drawCanvasIcon(node) {
  if (node.r < 9) return;
  const name = iconKey(node);
  const s = Math.max(0.58, node.r / 15);
  ctx.save();
  ctx.translate(node.x, node.y);
  ctx.scale(s, s);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.fillStyle = "#07100f";
  ctx.strokeStyle = "#07100f";
  ctx.lineWidth = 1.9;
  if (name === "B") {
    ctx.font = "700 12px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("B", 0, 0.5);
  } else if (name === "project") {
    ctx.fillRect(-6, -3.5, 12, 7.5);
    ctx.fillRect(-6, -6, 5.5, 3);
  } else if (name === "topic") {
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 7);
    ctx.lineTo(-7, 0);
    ctx.closePath();
    ctx.fill();
  } else if (name === "chat") {
    ctx.beginPath();
    ctx.roundRect(-7, -5, 14, 9, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2, 4);
    ctx.lineTo(-5, 7);
    ctx.lineTo(-4, 3);
    ctx.fill();
  } else if (name === "overview") {
    ctx.fillRect(-5, -7, 10, 14);
    ctx.clearRect(-2.8, -3.8, 5.6, 1);
    ctx.clearRect(-2.8, -1.2, 5.6, 1);
    ctx.beginPath();
    ctx.moveTo(3, 3);
    ctx.lineTo(4.2, 5.2);
    ctx.lineTo(6.4, 6.2);
    ctx.lineTo(4.2, 7.2);
    ctx.lineTo(3, 9.2);
    ctx.lineTo(1.8, 7.2);
    ctx.lineTo(-0.4, 6.2);
    ctx.lineTo(1.8, 5.2);
    ctx.closePath();
    ctx.fill();
  } else if (name === "wiki") {
    ctx.fillRect(-5, -7, 10, 14);
    ctx.clearRect(0, -7, 5, 5);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, -2);
    ctx.lineTo(0, -2);
    ctx.closePath();
    ctx.fill();
  } else if (name === "curated") {
    ctx.beginPath();
    ctx.ellipse(-3, 0, 4.5, 2.8, -0.65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(3, 0, 4.5, 2.8, -0.65, 0, Math.PI * 2);
    ctx.stroke();
  } else if (name === "trouble") {
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(6, 6);
    ctx.moveTo(6, -6);
    ctx.lineTo(-6, 6);
    ctx.stroke();
  } else if (name === "artifact") {
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(6, -3.5);
    ctx.lineTo(6, 4);
    ctx.lineTo(0, 7);
    ctx.lineTo(-6, 4);
    ctx.lineTo(-6, -3.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function compactDate(value) {
  const text = `${value || ""}`.trim();
  if (!text) return "";
  const match = text.match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0].slice(5) : text.slice(0, 12);
}

function parseTags(node) {
  const raw = node.meta?.tags || "";
  return `${raw}`
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 8);
}

function renderTags(tags) {
  return `
    <section class="tag-strip">
      <span>Tags</span>
      ${tags.map((tag) => `<button data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join("")}
    </section>
  `;
}

function copyText(value) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(value).catch(() => {});
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function escapeHtml(value) {
  return `${value}`
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

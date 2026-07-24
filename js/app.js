// ============================================================
// Marvel Multiverse Timeline
// Renders every movie as a "station" on a colored transit line,
// one per franchise, with merge connectors where universes
// actually cross over (Homecoming, Deadpool & Wolverine, ...).
// ============================================================

const LANE_HEIGHT = 160;
const TOP_PAD = 46;
const BOTTOM_PAD = 40;
const LEFT_PAD = 70;
const RIGHT_PAD = 90;
const NODE_R = 7.25;
const MILESTONE_R = 11;
const NODE_GAP = 104;
const DESKTOP_MIN_WIDTH = 1024;
const { yearFraction, movieYearValue, routeMatches, formatMoney, INFINITY_STONES } = window.MCUUtils;

// ============================================================
// TMDB Configuration
// ============================================================

// w185 for the small hover thumbnail (it only ever renders at ~170px wide —
// no reason to ship a w500 image for that), w500 for the bigger detail-panel image.
const TMDB_THUMB_BASE = "https://image.tmdb.org/t/p/w185";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w500";
const JOURNEY_STORAGE_KEY = "mcuverse:journey:v1";
const JOURNEY_STATUSES = new Set(["watched", "watching", "planned"]);
const DOOMSDAY_RELEASE = new Date("2026-12-18T00:00:00");

const state = {
  data: null,
  sortMode: "story", // "story" | "release"
  zoom: window.innerWidth >= DESKTOP_MIN_WIDTH ? .55 : .5,
  hiddenLines: new Set(),
  query: "",
  crossoverOnly: false,
  route: "",
  mobileFitApplied: false,
  modeNoteDismissed: false,
  crossoverPath: null,
  journey: {},
  selectedUniverse: "",
  infinityStone: null,
};

const els = {};
let renderGeneration = 0;
let doomsdayCountdownTimer = 0;
let doomsdayDrag = null;
let suppressDoomsdayClick = false;
let gestureStartZoom = 1;
const touchPoints = new Map();
let touchGesture = null;
let suppressTimelineClickUntil = 0;

document.addEventListener("DOMContentLoaded", init);

async function init() {
  els.scrollArea = document.getElementById("scroll-area");
  els.timelineWrapper = document.querySelector(".timeline-wrapper");
  els.timelineStage = document.getElementById("timeline-stage");
  els.timelineContent = document.getElementById("timeline-content");
  els.canvas = document.getElementById("canvas");
  els.svg = document.getElementById("connectors");
  els.searchInput = document.getElementById("search-input");
  els.modeNote = document.getElementById("mode-note");
  els.modeNoteClose = document.getElementById("mode-note-close");
  els.overlay = document.getElementById("overlay");
  els.detailPanel = document.getElementById("detail-panel");
  els.detailContent = document.getElementById("detail-content");
  els.detailClose = document.getElementById("detail-close");
  els.posterPreview = document.getElementById("poster-preview");
  els.posterPreviewImg = document.getElementById("poster-preview-img");
  els.posterPreviewTitle = document.getElementById("poster-preview-title");
  els.posterPreviewYear = document.getElementById("poster-preview-year");
  els.posterPreviewRuntime = document.getElementById("poster-preview-runtime");
  els.posterPreviewRating = document.getElementById("poster-preview-rating");
  els.posterPreviewBoxOffice = document.getElementById("poster-preview-box-office");
  els.posterPreviewMetricLabel = document.getElementById("poster-preview-metric-label");
  els.stationTooltip = document.getElementById("station-tooltip");
  els.lastUpdated = document.getElementById("last-updated");
  els.resultCount = document.getElementById("result-count");
  els.crossoverPathBar = document.getElementById("crossover-path-bar");
  els.crossoverPathSummary = document.getElementById("crossover-path-summary");
  els.crossoverPathClear = document.getElementById("crossover-path-clear");
  els.infinityLaunch = document.getElementById("infinity-launch");
  els.infinityPanel = document.getElementById("infinity-panel");
  els.infinityPanelClose = document.getElementById("infinity-panel-close");
  els.infinityStoneList = document.getElementById("infinity-stone-list");
  els.stonePathBar = document.getElementById("stone-path-bar");
  els.stonePathGem = document.getElementById("stone-path-gem");
  els.stonePathSummary = document.getElementById("stone-path-summary");
  els.stonePathClear = document.getElementById("stone-path-clear");
  els.routeFilter = document.getElementById("route-filter");
  els.universePicker = document.getElementById("universe-picker");
  els.universePickerTrigger = document.getElementById("universe-picker-trigger");
  els.universePickerValue = document.getElementById("universe-picker-value");
  els.universePickerRing = document.getElementById("universe-picker-ring");
  els.universePickerMenu = document.getElementById("universe-picker-menu");
  els.journeyLaunch = document.getElementById("journey-launch");
  els.journeyLaunchProgress = document.getElementById("journey-launch-progress");
  els.journeyDialog = document.getElementById("journey-dialog");
  els.journeyClose = document.getElementById("journey-close");
  els.journeyDashboard = document.getElementById("journey-dashboard");
  els.journeyShare = document.getElementById("journey-share");
  els.journeyExport = document.getElementById("journey-export");
  els.journeyImport = document.getElementById("journey-import");
  els.journeyImportFile = document.getElementById("journey-import-file");
  els.journeyClear = document.getElementById("journey-clear");
  els.zoomIn = document.getElementById("zoom-in");
  els.zoomOut = document.getElementById("zoom-out");
  els.zoomReset = document.getElementById("zoom-reset");
  els.zoomFit = document.getElementById("zoom-fit");
  els.doomsdayCountdown = document.getElementById("doomsday-countdown");
  els.doomsdayCountdownOpen = document.getElementById("doomsday-countdown-open");
  els.doomsdayCountdownClose = document.getElementById("doomsday-countdown-close");
  els.doomsdayDays = document.getElementById("doomsday-days");
  els.doomsdayHours = document.getElementById("doomsday-hours");
  els.doomsdayMinutes = document.getElementById("doomsday-minutes");
  els.doomsdaySeconds = document.getElementById("doomsday-seconds");

  try {
    const response = await fetch("data/movies.json");
    if (!response.ok) throw new Error(`Movie data returned ${response.status}`);
    state.data = await response.json();

    hydrateStateFromUrl();
    loadJourney();
    if (els.lastUpdated) els.lastUpdated.textContent = state.data.meta.lastUpdated;
    buildUniversePicker();
    buildInfinityPanel();
    updateJourneySummary();
    bindEvents();
    // The countdown intentionally returns on every page visit. Dismissal and
    // drag position last only until the page is reloaded.
    resetDoomsdayPositionForViewport();
    startDoomsdayCountdown();
    // Let the browser paint the app shell before building the timeline.
    requestAnimationFrame(render);
  } catch (error) {
    console.error("Unable to initialize MCUverse:", error);
    els.canvas.innerHTML = `
      <div class="app-state app-state--error" role="alert">
        <strong>The timeline could not be loaded.</strong>
        <span>Check your connection, then refresh the page.</span>
      </div>`;
  }
}

function updateDoomsdayCountdown() {
  const remaining = Math.max(0, DOOMSDAY_RELEASE.getTime() - Date.now());
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  els.doomsdayDays.textContent = String(days).padStart(3, "0");
  els.doomsdayHours.textContent = String(hours).padStart(2, "0");
  els.doomsdayMinutes.textContent = String(minutes).padStart(2, "0");
  els.doomsdaySeconds.textContent = String(seconds).padStart(2, "0");

  if (!remaining) {
    els.doomsdayCountdown.classList.add("is-released");
    els.doomsdayCountdownOpen.setAttribute("aria-label", "Avengers: Doomsday is now in theaters. Open details.");
  }
}

function startDoomsdayCountdown() {
  updateDoomsdayCountdown();
  doomsdayCountdownTimer = window.setInterval(updateDoomsdayCountdown, 1000);
}

function clampDoomsdayPosition(left, top) {
  const margin = 8;
  const width = els.doomsdayCountdown.offsetWidth;
  const height = els.doomsdayCountdown.offsetHeight;
  return {
    left: Math.min(Math.max(margin, left), Math.max(margin, window.innerWidth - width - margin)),
    top: Math.min(Math.max(margin, top), Math.max(margin, window.innerHeight - height - margin)),
  };
}

function placeDoomsdayCountdown(left, top) {
  const position = clampDoomsdayPosition(left, top);
  els.doomsdayCountdown.style.right = "auto";
  els.doomsdayCountdown.style.left = `${position.left}px`;
  els.doomsdayCountdown.style.top = `${position.top}px`;
  return position;
}

function resetDoomsdayPositionForViewport() {
  if (window.innerWidth < 640) {
    els.doomsdayCountdown.style.removeProperty("left");
    els.doomsdayCountdown.style.removeProperty("right");
    els.doomsdayCountdown.style.removeProperty("top");
  }
}

function handleDoomsdayDragStart(event) {
  if (
    window.innerWidth < 640 ||
    event.pointerType === "touch" ||
    event.button !== 0 ||
    event.target.closest(".doomsday-countdown__close")
  ) return;
  const rect = els.doomsdayCountdown.getBoundingClientRect();
  placeDoomsdayCountdown(rect.left, rect.top);
  els.doomsdayCountdown.classList.add("is-dragging");
  els.doomsdayCountdown.setPointerCapture(event.pointerId);
  doomsdayDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    left: rect.left,
    top: rect.top,
    moved: false,
  };
}

function handleDoomsdayDragMove(event) {
  if (!doomsdayDrag || event.pointerId !== doomsdayDrag.pointerId) return;
  const deltaX = event.clientX - doomsdayDrag.startX;
  const deltaY = event.clientY - doomsdayDrag.startY;
  if (!doomsdayDrag.moved && Math.hypot(deltaX, deltaY) < 5) return;
  doomsdayDrag.moved = true;
  event.preventDefault();
  placeDoomsdayCountdown(doomsdayDrag.left + deltaX, doomsdayDrag.top + deltaY);
}

function handleDoomsdayDragEnd(event) {
  if (!doomsdayDrag || event.pointerId !== doomsdayDrag.pointerId) return;
  suppressDoomsdayClick = doomsdayDrag.moved;
  if (els.doomsdayCountdown.hasPointerCapture(event.pointerId)) {
    els.doomsdayCountdown.releasePointerCapture(event.pointerId);
  }
  const rect = els.doomsdayCountdown.getBoundingClientRect();
  els.doomsdayCountdown.classList.remove("is-dragging");
  placeDoomsdayCountdown(rect.left, rect.top);
  doomsdayDrag = null;
}

function lineById(id) {
  return state.data.lines.find((l) => l.id === id);
}

function movieById(id) {
  return state.data.movies.find((m) => m.id === id);
}

function laneOrder() {
  return [...state.data.lines]
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
    .map((line) => line.id);
}

function isCrossover(movie) {
  if (movie.joinsFrom?.length) return true;
  return (state.data.crossoverTeases || []).some(
    (tease) => tease.from === movie.id || tease.to === movie.id
  );
}

function crossoverPathFor(sourceId) {
  const adjacency = new Map();
  const edgeKeys = new Set();
  const addEdge = (from, to) => {
    if (!movieById(from) || !movieById(to)) return;
    if (!adjacency.has(from)) adjacency.set(from, new Set());
    if (!adjacency.has(to)) adjacency.set(to, new Set());
    adjacency.get(from).add(to);
    adjacency.get(to).add(from);
    edgeKeys.add(`${from}|${to}`);
    edgeKeys.add(`${to}|${from}`);
  };

  (state.data.crossoverTeases || []).forEach(({ from, to }) => addEdge(from, to));
  (state.data.timelineConnections || []).forEach(({ from, to }) => addEdge(from, to));
  state.data.movies.forEach((movie) => {
    (movie.joinsFrom || []).forEach((fromLine) => {
      state.data.movies
        .filter((candidate) => candidate.line === fromLine)
        .forEach((candidate) => addEdge(candidate.id, movie.id));
    });
  });

  const ids = new Set([sourceId]);
  const queue = [sourceId];
  while (queue.length) {
    const current = queue.shift();
    (adjacency.get(current) || []).forEach((connectedId) => {
      if (ids.has(connectedId)) return;
      ids.add(connectedId);
      queue.push(connectedId);
    });
  }

  const characterRoutes = ["spider-man", "wolverine", "deadpool", "avengers"];
  const activeRoutes = characterRoutes.filter((route) =>
    [...ids].some((id) => routeMatches(movieById(id), route))
  );
  state.data.movies.forEach((movie) => {
    if (activeRoutes.some((route) => routeMatches(movie, route))) ids.add(movie.id);
  });

  return {
    sourceId,
    ids,
    edgeKeys,
    lines: new Set([...ids].map((id) => movieById(id)?.line).filter(Boolean)),
    routes: activeRoutes,
  };
}

function activateCrossoverPath(movieId) {
  const path = crossoverPathFor(movieId);
  if (path.ids.size < 2) {
    openDetail(movieId);
    return;
  }
  if (state.crossoverPath?.sourceId === movieId) {
    openDetail(movieId);
    return;
  }
  state.infinityStone = null;
  closeInfinityPanel();
  state.crossoverPath = { sourceId: movieId };
  hideStationPreview();
  render();
}

function clearCrossoverPath() {
  if (!state.crossoverPath) return;
  state.crossoverPath = null;
  render();
}

function buildInfinityPanel() {
  els.infinityStoneList.innerHTML = "";
  Object.entries(INFINITY_STONES).forEach(([stoneId, stone]) => {
    const mappedCount = stone.movieIds.filter((id) => movieById(id)).length;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "infinity-stone-option";
    button.dataset.stone = stoneId;
    button.style.setProperty("--stone-color", stone.color);
    button.setAttribute("aria-pressed", String(state.infinityStone === stoneId));
    button.setAttribute("aria-label", `${stone.name}, ${stone.artifact}, ${mappedCount} mapped appearances. ${stone.description}`);
    button.innerHTML = `
      <span class="infinity-stone-option__gem" aria-hidden="true"></span>
      <span><strong>${stone.name}</strong><small>${stone.artifact} · ${mappedCount} appearances</small></span>
    `;
    button.addEventListener("click", () => selectInfinityStone(stoneId));
    els.infinityStoneList.appendChild(button);
  });
}

function openInfinityPanel() {
  window.clearTimeout(closeInfinityPanel.timer);
  els.infinityPanel.hidden = false;
  els.infinityLaunch.setAttribute("aria-expanded", "true");
  buildInfinityPanel();
  // Force the hidden state to commit before adding the transition class. Some
  // mobile production browsers otherwise combine both states into one paint.
  void els.infinityPanel.offsetWidth;
  requestAnimationFrame(() => {
    els.infinityPanel.classList.add("is-open");
    els.infinityPanel.querySelector(".infinity-stone-option")?.focus({ preventScroll: true });
  });
}

function closeInfinityPanel() {
  els.infinityPanel.classList.remove("is-open");
  els.infinityLaunch.setAttribute("aria-expanded", "false");
  window.clearTimeout(closeInfinityPanel.timer);
  closeInfinityPanel.timer = window.setTimeout(() => {
    if (!els.infinityPanel.classList.contains("is-open")) els.infinityPanel.hidden = true;
  }, 260);
}

function selectInfinityStone(stoneId) {
  if (!INFINITY_STONES[stoneId]) return;
  state.crossoverPath = null;
  state.infinityStone = stoneId;
  closeInfinityPanel();
  render();
}

function clearInfinityStone() {
  if (!state.infinityStone) return;
  state.infinityStone = null;
  buildInfinityPanel();
  render();
}

function connectedTimelineLines() {
  const connected = new Set(["mcu"]);
  state.data.movies.forEach((entry) => {
    (entry.joinsFrom || []).forEach((lineId) => connected.add(lineId));
  });
  [...(state.data.crossoverTeases || []), ...(state.data.timelineConnections || [])].forEach((connection) => {
    const from = movieById(connection.from);
    const to = movieById(connection.to);
    if (from) connected.add(from.line);
    if (to) connected.add(to.line);
  });
  return connected;
}

function matchesQuery(movie) {
  if (!state.query) return true;
  const line = lineById(movie.line);
  return [
    movie.title,
    movie.releaseDate?.slice(0, 4),
    movie.director,
    movie.saga,
    movie.phase,
    movie.status,
    movie.type,
    movie.creator,
    line?.name,
    line?.studio,
  ].filter(Boolean).join(" ").toLowerCase().includes(state.query);
}

function isMilestone(m) {
  return !!(m.joinsFrom && m.joinsFrom.length) || /Avengers/.test(m.title) || m.id === "spider-man-no-way-home";
}

function formatDate(dateStr) {
  if (!dateStr) return "TBA";
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

// ------------------------------------------------------------
// Personal journey + universe filter
// ------------------------------------------------------------

function loadJourney() {
  try {
    const stored = JSON.parse(localStorage.getItem(JOURNEY_STORAGE_KEY) || "{}");
    state.journey = Object.fromEntries(
      Object.entries(stored).filter(([id, status]) => movieById(id) && JOURNEY_STATUSES.has(status))
    );
  } catch {
    state.journey = {};
  }
}

function saveJourney() {
  try {
    localStorage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify(state.journey));
  } catch {
    console.warn("MCUverse could not save journey progress in this browser.");
  }
}

function journeyEligible(movies = state.data.movies) {
  return movies.filter((movie) => movie.status === "released");
}

function journeyStats(movies = state.data.movies) {
  const eligible = journeyEligible(movies);
  const watched = eligible.filter((movie) => state.journey[movie.id] === "watched").length;
  const watching = movies.filter((movie) => state.journey[movie.id] === "watching").length;
  const planned = movies.filter((movie) => state.journey[movie.id] === "planned").length;
  const percent = eligible.length ? Math.round((watched / eligible.length) * 100) : 0;
  return { total: eligible.length, watched, watching, planned, percent };
}

function selectedUniverseId() {
  const visible = state.data.lines.filter((line) => !state.hiddenLines.has(line.id));
  return visible.length === 1 ? visible[0].id : "";
}

function selectUniverse(lineId) {
  state.selectedUniverse = lineId;
  state.hiddenLines = lineId
    ? new Set(state.data.lines.map((line) => line.id).filter((id) => id !== lineId))
    : new Set();
  closeUniversePicker();
  buildUniversePicker();
  syncUrl();
  render();
}

function ringMarkup(percent, small = false) {
  return `<span class="progress-ring${small ? " progress-ring--small" : ""}" style="--progress:${percent * 3.6}deg" aria-label="${percent}% watched"><span>${small ? "" : `${percent}%`}</span></span>`;
}

function buildUniversePicker() {
  const selectedId = selectedUniverseId();
  state.selectedUniverse = selectedId;
  const allStats = journeyStats();
  els.universePickerValue.textContent = selectedId ? lineById(selectedId).name : "All universes";
  els.universePickerRing.style.setProperty("--progress", `${allStats.percent * 3.6}deg`);
  els.universePickerRing.setAttribute("aria-label", `${allStats.percent}% watched overall`);
  els.universePickerMenu.innerHTML = "";

  const choices = [
    { id: "", name: "All universes", color: "#9b9cae", movies: state.data.movies },
    ...state.data.lines.map((line) => ({
      id: line.id,
      name: line.name,
      color: line.color,
      movies: state.data.movies.filter((movie) => movie.line === line.id),
    })),
  ];

  choices.forEach((choice) => {
    const stats = journeyStats(choice.movies);
    const option = document.createElement("button");
    option.type = "button";
    option.className = "universe-picker__option";
    option.dataset.value = choice.id;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(choice.id === selectedId));
    option.innerHTML = `
      ${ringMarkup(stats.percent)}
      <span class="universe-picker__option-copy">
        <strong>${choice.name}</strong>
        <small>${stats.watched} of ${stats.total} watched</small>
      </span>
      <i style="background:${choice.color}" aria-hidden="true"></i>
    `;
    option.addEventListener("click", () => selectUniverse(choice.id));
    els.universePickerMenu.appendChild(option);
  });
}

function toggleUniversePicker() {
  const willOpen = els.universePickerMenu.hidden;
  els.universePickerMenu.hidden = !willOpen;
  els.universePickerTrigger.setAttribute("aria-expanded", String(willOpen));
}

function closeUniversePicker() {
  els.universePickerMenu.hidden = true;
  els.universePickerTrigger.setAttribute("aria-expanded", "false");
}

function setJourneyStatus(movieId, status) {
  if (status && JOURNEY_STATUSES.has(status)) state.journey[movieId] = status;
  else delete state.journey[movieId];
  saveJourney();
  updateJourneySummary();
  buildUniversePicker();
  updateJourneyNodeVisuals();
  updateDetailJourneyControls(movieId);
  if (els.journeyDialog.open) renderJourneyDashboard();
}

function updateJourneySummary() {
  const stats = journeyStats();
  els.journeyLaunchProgress.textContent = `${stats.percent}%`;
  els.journeyLaunch.style.setProperty("--journey-progress", `${stats.percent * 3.6}deg`);
  els.journeyLaunch.setAttribute(
    "aria-label",
    `Open My Marvel Journey. ${stats.watched} of ${stats.total} released titles watched.`
  );
}

function updateJourneyNodeVisuals() {
  document.querySelectorAll(".movie-node").forEach((node) => {
    const status = state.journey[node.dataset.id] || "";
    node.dataset.journey = status;
    node.classList.toggle("is-watched", status === "watched");
    node.classList.toggle("is-watching", status === "watching");
    node.classList.toggle("is-planned", status === "planned");
    const movie = movieById(node.dataset.id);
    if (movie) {
      node.setAttribute(
        "aria-label",
        `${movie.title}, ${movie.type === "series" ? "television series" : "movie"}, ${movie.releaseDate ? movie.releaseDate.slice(0, 4) : "TBA"}${status ? `, marked ${status}` : ""}`
      );
    }
  });
  document.querySelectorAll(".journey-node-badge").forEach((badge) => {
    const status = state.journey[badge.dataset.id];
    badge.hidden = !status;
    badge.className = `journey-node-badge${status ? ` is-${status}` : ""}`;
    badge.textContent = status === "watched" ? "✓" : status === "watching" ? "▶" : status === "planned" ? "+" : "";
  });
}

function updateDetailJourneyControls(movieId) {
  document.querySelectorAll(".journey-status-btn").forEach((button) => {
    const active = state.journey[movieId] === button.dataset.status;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const clearButton = document.getElementById("journey-status-clear");
  if (clearButton) clearButton.disabled = !state.journey[movieId];
}

function groupedJourneyStats(keyFn) {
  const groups = new Map();
  state.data.movies.forEach((movie) => {
    const key = keyFn(movie);
    if (!key) return;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(movie);
  });
  return [...groups].map(([name, movies]) => ({ name, ...journeyStats(movies) }));
}

function renderJourneyDashboard() {
  const overall = journeyStats();
  const universeStats = state.data.lines.map((line) => ({
    name: line.name,
    color: line.color,
    ...journeyStats(state.data.movies.filter((movie) => movie.line === line.id)),
  }));
  const sagaStats = groupedJourneyStats((movie) => movie.saga || "Other stories")
    .sort((a, b) => b.total - a.total);

  const progressRows = (items) => items.map((item) => `
    <div class="journey-progress-row">
      ${ringMarkup(item.percent)}
      <div>
        <strong>${item.name}</strong>
        <span>${item.watched}/${item.total} watched</span>
      </div>
      <div class="journey-progress-track"><i style="width:${item.percent}%;${item.color ? `background:${item.color}` : ""}"></i></div>
    </div>
  `).join("");

  els.journeyDashboard.innerHTML = `
    <section class="journey-overview">
      ${ringMarkup(overall.percent)}
      <div><strong>${overall.percent}% complete</strong><span>${overall.watched} of ${overall.total} released titles watched</span></div>
      <div class="journey-count"><strong>${overall.watching}</strong><span>Watching</span></div>
      <div class="journey-count"><strong>${overall.planned}</strong><span>Planned</span></div>
    </section>
    <div class="journey-dashboard-grid">
      <section><h3>Universes</h3>${progressRows(universeStats)}</section>
      <section><h3>Sagas</h3>${progressRows(sagaStats)}</section>
    </div>
  `;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportJourney() {
  const backup = {
    app: "MCUverse",
    version: 1,
    exportedAt: new Date().toISOString(),
    journey: state.journey,
  };
  downloadBlob(
    new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
    "mcuverse-journey.json"
  );
}

async function importJourney(event) {
  const [file] = event.target.files || [];
  event.target.value = "";
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const incoming = parsed.journey || parsed;
    state.journey = Object.fromEntries(
      Object.entries(incoming).filter(([id, status]) => movieById(id) && JOURNEY_STATUSES.has(status))
    );
    saveJourney();
    updateJourneySummary();
    buildUniversePicker();
    updateJourneyNodeVisuals();
    renderJourneyDashboard();
  } catch {
    window.alert("That file is not a valid MCUverse journey backup.");
  }
}

function roundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, width, height, radius);
  } else {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }
  ctx.fill();
}

function createJourneyCardBlob() {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  const overall = journeyStats();
  const topUniverses = state.data.lines
    .map((line) => ({
      name: line.name,
      color: line.color,
      ...journeyStats(state.data.movies.filter((movie) => movie.line === line.id)),
    }))
    .sort((a, b) => b.percent - a.percent || b.watched - a.watched)
    .slice(0, 5);

  const background = ctx.createLinearGradient(0, 0, 1200, 630);
  background.addColorStop(0, "#090a12");
  background.addColorStop(.48, "#17101c");
  background.addColorStop(1, "#0a1020");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1200, 630);

  const glow = ctx.createRadialGradient(910, 70, 0, 910, 70, 470);
  glow.addColorStop(0, "rgba(224,49,59,.28)");
  glow.addColorStop(1, "rgba(224,49,59,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1200, 630);

  ctx.fillStyle = "#e0313b";
  ctx.fillRect(64, 64, 8, 76);
  ctx.fillStyle = "#f2f1ec";
  ctx.font = "700 54px Inter, Arial, sans-serif";
  ctx.fillText("MY MARVEL JOURNEY", 98, 112);
  ctx.fillStyle = "#9b9cae";
  ctx.font = "500 21px Inter, Arial, sans-serif";
  ctx.fillText("MCUverse · progress stored privately on my device", 100, 147);

  ctx.strokeStyle = "#e0313b";
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(250, 345, 122, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * overall.percent / 100);
  ctx.stroke();
  ctx.strokeStyle = "#2a2c3c";
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(250, 345, 122, -Math.PI / 2 + Math.PI * 2 * overall.percent / 100, Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = "#f2f1ec";
  ctx.textAlign = "center";
  ctx.font = "700 66px Inter, Arial, sans-serif";
  ctx.fillText(`${overall.percent}%`, 250, 365);
  ctx.fillStyle = "#9b9cae";
  ctx.font = "500 18px Inter, Arial, sans-serif";
  ctx.fillText(`${overall.watched} / ${overall.total} WATCHED`, 250, 405);
  ctx.textAlign = "left";

  ctx.fillStyle = "rgba(20,21,31,.86)";
  roundedRect(ctx, 440, 195, 690, 342, 26);
  ctx.fillStyle = "#f2f1ec";
  ctx.font = "700 23px Inter, Arial, sans-serif";
  ctx.fillText("UNIVERSE PROGRESS", 480, 242);
  topUniverses.forEach((item, index) => {
    const y = 292 + index * 48;
    ctx.fillStyle = "#f2f1ec";
    ctx.font = "600 17px Inter, Arial, sans-serif";
    ctx.fillText(item.name, 480, y);
    ctx.fillStyle = "#666980";
    roundedRect(ctx, 760, y - 15, 290, 10, 5);
    ctx.fillStyle = item.color;
    roundedRect(ctx, 760, y - 15, Math.max(4, 290 * item.percent / 100), 10, 5);
    ctx.fillStyle = "#9b9cae";
    ctx.font = "600 15px Inter, Arial, sans-serif";
    ctx.fillText(`${item.percent}%`, 1070, y);
  });

  ctx.fillStyle = "#666980";
  ctx.font = "500 17px Inter, Arial, sans-serif";
  ctx.fillText(`${overall.watching} watching  ·  ${overall.planned} planned`, 66, 586);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

async function shareJourneyCard() {
  const originalText = els.journeyShare.textContent;
  els.journeyShare.disabled = true;
  els.journeyShare.textContent = "Creating card…";
  try {
    const blob = await createJourneyCardBlob();
    const file = new File([blob], "my-marvel-journey.png", { type: "image/png" });
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      await navigator.share({
        title: "My Marvel Journey",
        text: `I have watched ${journeyStats().percent}% of the MCUverse timeline.`,
        files: [file],
      });
    } else {
      downloadBlob(blob, file.name);
      els.journeyShare.textContent = "Card downloaded";
      window.setTimeout(() => { els.journeyShare.textContent = originalText; }, 1600);
      return;
    }
  } catch (error) {
    if (error?.name !== "AbortError") console.error("Unable to share journey card:", error);
  } finally {
    els.journeyShare.disabled = false;
    if (els.journeyShare.textContent === "Creating card…") els.journeyShare.textContent = originalText;
  }
}

// ------------------------------------------------------------
// Events
// ------------------------------------------------------------

function bindEvents() {
  els.doomsdayCountdown.addEventListener("pointerdown", handleDoomsdayDragStart);
  els.doomsdayCountdown.addEventListener("pointermove", handleDoomsdayDragMove);
  els.doomsdayCountdown.addEventListener("pointerup", handleDoomsdayDragEnd);
  els.doomsdayCountdown.addEventListener("pointercancel", handleDoomsdayDragEnd);
  els.doomsdayCountdownOpen.addEventListener("click", (event) => {
    if (suppressDoomsdayClick) {
      suppressDoomsdayClick = false;
      event.preventDefault();
      return;
    }
    openDetail("avengers-doomsday");
  });
  els.doomsdayCountdownClose.addEventListener("click", () => {
    els.doomsdayCountdown.hidden = true;
    window.clearInterval(doomsdayCountdownTimer);
  });
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".sort-btn").forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");
      state.sortMode = btn.dataset.sort;
      els.modeNote.hidden = state.sortMode !== "story" || state.modeNoteDismissed;
      syncUrl();
      render();
    });
  });

  let debounce;
  els.searchInput.addEventListener("input", (e) => {
    clearTimeout(debounce);
    const val = e.target.value;
    debounce = setTimeout(() => {
      state.query = val.trim().toLowerCase();
      syncUrl();
      render();
    }, 120);
  });

  els.detailClose.addEventListener("click", closeDetail);
  els.crossoverPathClear.addEventListener("click", clearCrossoverPath);
  els.infinityLaunch.addEventListener("click", () => {
    if (els.infinityPanel.hidden) openInfinityPanel();
    else closeInfinityPanel();
  });
  els.infinityPanelClose.addEventListener("click", closeInfinityPanel);
  els.stonePathClear.addEventListener("click", clearInfinityStone);
  els.modeNoteClose.addEventListener("click", dismissModeNote);
  els.overlay.addEventListener("click", closeDetail);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (els.detailPanel.classList.contains("is-open")) closeDetail();
    else if (!els.infinityPanel.hidden) closeInfinityPanel();
    else if (state.crossoverPath) clearCrossoverPath();
    else clearInfinityStone();
  });

  let resizeDebounce;
  let wasMobile = window.innerWidth < 640;
  window.addEventListener("resize", () => {
    clearTimeout(resizeDebounce);
    resizeDebounce = setTimeout(() => {
      const isMobile = window.innerWidth < 640;
      if (isMobile !== wasMobile) state.mobileFitApplied = false;
      wasMobile = isMobile;
      if (isMobile) {
        resetDoomsdayPositionForViewport();
      } else if (!els.doomsdayCountdown.hidden && els.doomsdayCountdown.style.left) {
        placeDoomsdayCountdown(
          Number.parseFloat(els.doomsdayCountdown.style.left),
          Number.parseFloat(els.doomsdayCountdown.style.top)
        );
      }
      render();
    }, 200);
  });
  window.addEventListener("orientationchange", () => {
    state.mobileFitApplied = false;
    window.setTimeout(() => {
      resetDoomsdayPositionForViewport();
      render();
    }, 180);
  });

  els.routeFilter.addEventListener("change", () => {
    state.route = els.routeFilter.value;
    syncUrl();
    render();
  });
  els.universePickerTrigger.addEventListener("click", toggleUniversePicker);
  document.addEventListener("click", (event) => {
    if (!els.universePicker.contains(event.target)) closeUniversePicker();
  });
  els.journeyLaunch.addEventListener("click", () => {
    renderJourneyDashboard();
    els.journeyDialog.showModal();
  });
  els.journeyClose.addEventListener("click", () => els.journeyDialog.close());
  els.journeyDialog.addEventListener("click", (event) => {
    if (event.target === els.journeyDialog) els.journeyDialog.close();
  });
  els.journeyShare.addEventListener("click", shareJourneyCard);
  els.journeyExport.addEventListener("click", exportJourney);
  els.journeyImport.addEventListener("click", () => els.journeyImportFile.click());
  els.journeyImportFile.addEventListener("change", importJourney);
  els.journeyClear.addEventListener("click", () => {
    if (!window.confirm("Clear every Watched, Watching, and Planned status on this device?")) return;
    state.journey = {};
    saveJourney();
    updateJourneySummary();
    buildUniversePicker();
    updateJourneyNodeVisuals();
    renderJourneyDashboard();
  });

  els.zoomIn.addEventListener("click", () => setZoom(state.zoom < .2 ? state.zoom * 1.5 : state.zoom + .1));
  els.zoomOut.addEventListener("click", () => setZoom(state.zoom <= .2 ? state.zoom / 1.5 : state.zoom - .1));
  els.zoomReset.addEventListener("click", () => setZoom(1));
  els.zoomFit.addEventListener("click", fitTimeline);
  els.scrollArea.addEventListener("wheel", handleZoomWheel, { passive: false });
  if (!window.PointerEvent) {
    els.scrollArea.addEventListener("gesturestart", (event) => {
      event.preventDefault();
      gestureStartZoom = state.zoom;
    }, { passive: false });
    els.scrollArea.addEventListener("gesturechange", (event) => {
      event.preventDefault();
      setZoom(gestureStartZoom * event.scale, event.clientX, event.clientY);
    }, { passive: false });
  }
  els.scrollArea.addEventListener("pointerdown", handleTouchStart);
  els.scrollArea.addEventListener("pointermove", handleTouchMove, { passive: false });
  els.scrollArea.addEventListener("pointerup", handleTouchEnd);
  els.scrollArea.addEventListener("pointercancel", handleTouchEnd);
  els.scrollArea.addEventListener("click", (event) => {
    if (performance.now() >= suppressTimelineClickUntil) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

function clampZoom(value) {
  return Math.max(.02, Math.min(1.6, value));
}

function updateTimelineScale() {
  const width = Number(els.timelineContent.dataset.width) || 0;
  const height = Number(els.timelineContent.dataset.height) || 0;
  els.timelineContent.style.transform = `scale(${state.zoom})`;
  els.timelineStage.style.width = `${width * state.zoom}px`;
  els.timelineStage.style.height = `${height * state.zoom}px`;
  els.zoomReset.textContent = `${Math.round(state.zoom * 100)}%`;
  els.zoomIn.disabled = state.zoom >= 1.6;
  els.zoomOut.disabled = state.zoom <= .02;
}

function setZoom(value, clientX = null, clientY = null) {
  const nextZoom = clampZoom(Math.round(value * 1000) / 1000);
  if (nextZoom === state.zoom) return;

  const rect = els.scrollArea.getBoundingClientRect();
  const anchorX = clientX === null ? rect.width / 2 : clientX - rect.left;
  const anchorY = clientY === null ? rect.height / 2 : clientY - rect.top;
  const contentX = (els.scrollArea.scrollLeft + anchorX) / state.zoom;
  const contentY = (els.scrollArea.scrollTop + anchorY) / state.zoom;
  state.zoom = nextZoom;
  updateTimelineScale();
  els.scrollArea.scrollLeft = Math.max(0, contentX * state.zoom - anchorX);
  els.scrollArea.scrollTop = Math.max(0, contentY * state.zoom - anchorY);
}

function handleZoomWheel(event) {
  if (!event.ctrlKey) return;
  event.preventDefault();
  const sensitivity = event.deltaMode === 0 ? .004 : .04;
  setZoom(state.zoom * Math.exp(-event.deltaY * sensitivity), event.clientX, event.clientY);
}

function touchDistance() {
  const [a, b] = [...touchPoints.values()];
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
}

function touchCenter() {
  const points = [...touchPoints.values()];
  if (points.length < 2) return points[0] || { x: 0, y: 0 };
  return { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
}

function resetTouchGesture() {
  const center = touchCenter();
  touchGesture = {
    x: center.x,
    y: center.y,
    scrollLeft: els.scrollArea.scrollLeft,
    scrollTop: els.scrollArea.scrollTop,
    distance: touchDistance(),
    zoom: state.zoom,
    moved: false,
    mode: touchPoints.size >= 2 ? "pinch" : "pending"
  };
}

function handleTouchStart(event) {
  if (event.pointerType !== "touch") return;
  touchPoints.set(event.pointerId, { x: event.clientX, y: event.clientY });
  resetTouchGesture();
  els.scrollArea.classList.add("is-touching");
}

function handleTouchMove(event) {
  if (event.pointerType !== "touch" || !touchPoints.has(event.pointerId)) return;
  touchPoints.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (!touchGesture) resetTouchGesture();

  if (touchPoints.size >= 2) {
    event.preventDefault();
    if (!els.scrollArea.hasPointerCapture(event.pointerId)) {
      els.scrollArea.setPointerCapture(event.pointerId);
    }
    touchGesture.moved = true;
    touchGesture.mode = "pinch";
    const center = touchCenter();
    const ratio = touchGesture.distance ? touchDistance() / touchGesture.distance : 1;
    setZoom(touchGesture.zoom * ratio, center.x, center.y);
    return;
  }

  const point = touchCenter();
  const deltaX = point.x - touchGesture.x;
  const deltaY = point.y - touchGesture.y;
  if (touchGesture.mode === "pending" && Math.hypot(deltaX, deltaY) < 7) return;
  event.preventDefault();
  if (!els.scrollArea.hasPointerCapture(event.pointerId)) {
    els.scrollArea.setPointerCapture(event.pointerId);
  }
  touchGesture.mode = "pan";
  touchGesture.moved = true;
  els.scrollArea.scrollLeft = touchGesture.scrollLeft - deltaX;
  els.scrollArea.scrollTop = touchGesture.scrollTop - deltaY;
}

function handleTouchEnd(event) {
  if (event.pointerType !== "touch") return;
  const moved = touchGesture?.moved;
  if (els.scrollArea.hasPointerCapture(event.pointerId)) {
    els.scrollArea.releasePointerCapture(event.pointerId);
  }
  touchPoints.delete(event.pointerId);
  if (moved) suppressTimelineClickUntil = performance.now() + 350;
  if (touchPoints.size) {
    resetTouchGesture();
  } else {
    touchGesture = null;
    els.scrollArea.classList.remove("is-touching");
  }
}

function fitTimeline() {
  if (window.matchMedia("(max-width: 639px)").matches) {
    setZoom(.5);
    els.scrollArea.scrollTo({ left: 0, top: 0, behavior: "smooth" });
    return;
  }

  const width = Number(els.timelineContent.dataset.width) || 1;
  const height = Number(els.timelineContent.dataset.height) || 1;
  const availableWidth = Math.max(1, els.scrollArea.clientWidth - 32);
  const scrollRect = els.scrollArea.getBoundingClientRect();
  const availableHeight = Math.max(220, window.innerHeight - scrollRect.top - 28);
  setZoom(Math.min(1, availableWidth / width, availableHeight / height));
  els.scrollArea.scrollTo({ left: 0, behavior: "smooth" });
}

function dismissModeNote() {
  if (state.modeNoteDismissed || els.modeNote.classList.contains("is-snapping")) return;
  state.modeNoteDismissed = true;

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    els.modeNote.hidden = true;
    document.body.classList.add("mode-note-dismissed");
    return;
  }

  const colors = ["#f5f5f7", "#a7a7b7", "#e0313b", "#f0b429"];
  const particleCount = window.innerWidth < 640 ? 32 : 48;
  for (let index = 0; index < particleCount; index += 1) {
    const particle = document.createElement("i");
    particle.className = "mode-note__particle";
    particle.style.setProperty("--particle-x", `${18 + Math.random() * 78}%`);
    particle.style.setProperty("--particle-y", `${8 + Math.random() * 84}%`);
    particle.style.setProperty("--particle-dx", `${30 + Math.random() * 110}px`);
    particle.style.setProperty("--particle-dy", `${-55 + Math.random() * 110}px`);
    particle.style.setProperty("--particle-delay", `${Math.random() * 280}ms`);
    particle.style.setProperty("--particle-size", `${2 + Math.random() * 5}px`);
    particle.style.setProperty("--particle-color", colors[index % colors.length]);
    els.modeNote.appendChild(particle);
  }

  els.modeNote.classList.add("is-snapping");
  window.setTimeout(() => {
    els.modeNote.hidden = true;
    document.body.classList.add("mode-note-dismissed");
    els.modeNote.classList.remove("is-snapping");
    els.modeNote.querySelectorAll(".mode-note__particle").forEach((particle) => particle.remove());
  }, 1250);
}

function hydrateStateFromUrl() {
  const params = new URLSearchParams(location.search);
  if (params.get("mode") === "release") state.sortMode = "release";
  state.query = (params.get("query") || "").toLowerCase();
  state.crossoverOnly = params.get("crossovers") === "1";
  state.route = params.get("route") || "";
  const visibleLines = params.get("lines");
  if (visibleLines) {
    const visible = new Set(visibleLines.split(","));
    state.hiddenLines = new Set(state.data.lines.map((line) => line.id).filter((id) => !visible.has(id)));
  }
  els.searchInput.value = state.query;
  els.routeFilter.value = state.route;
  document.querySelectorAll(".sort-btn").forEach((button) => {
    const active = button.dataset.sort === state.sortMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  els.modeNote.hidden = state.sortMode !== "story" || state.modeNoteDismissed;
}

function syncUrl() {
  const params = new URLSearchParams();
  if (state.sortMode !== "story") params.set("mode", state.sortMode);
  if (state.query) params.set("query", state.query);
  if (state.crossoverOnly) params.set("crossovers", "1");
  if (state.route) params.set("route", state.route);
  const visible = state.data.lines.map((line) => line.id).filter((id) => !state.hiddenLines.has(id));
  if (visible.length !== state.data.lines.length) params.set("lines", visible.join(","));
  const next = `${location.pathname}${params.size ? `?${params}` : ""}`;
  history.replaceState(null, "", next);
}

// ------------------------------------------------------------
// Render
// ------------------------------------------------------------

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

async function render() {
  const generation = ++renderGeneration;
  const mode = state.sortMode;
  const activePath = state.crossoverPath
    ? crossoverPathFor(state.crossoverPath.sourceId)
    : null;
  const activeStone = state.infinityStone ? INFINITY_STONES[state.infinityStone] : null;
  const activeStoneIds = new Set(
    (activeStone?.movieIds || []).filter((id) => movieById(id))
  );
  const activeStoneLines = new Set(
    [...activeStoneIds].map((id) => movieById(id).line)
  );
  els.canvas.classList.toggle("is-path-mode", !!activePath);
  els.canvas.classList.toggle("is-stone-mode", !!activeStone);
  els.crossoverPathBar.hidden = !activePath;
  els.stonePathBar.hidden = !activeStone;
  els.infinityLaunch.classList.toggle("is-active", !!activeStone);
  if (activeStone) {
    els.stonePathBar.style.setProperty("--stone-color", activeStone.color);
    els.stonePathGem.style.setProperty("--stone-color", activeStone.color);
    els.stonePathSummary.innerHTML = `<strong>${activeStone.name}</strong> · ${activeStone.artifact} · ${activeStoneIds.size} mapped appearances`;
    els.infinityLaunch.style.setProperty("--active-stone", activeStone.color);
  }
  if (activePath) {
    const source = movieById(activePath.sourceId);
    const routeText = activePath.routes.length
      ? ` · ${activePath.routes.map((route) => route.replace("-", " ")).join(" + ")} route`
      : "";
    els.crossoverPathSummary.innerHTML = `<strong>${source.title}</strong> · ${activePath.ids.size} connected titles${routeText} · click again for details`;
  }
  const mobile = window.innerWidth < 640;
  const order = laneOrder();
  els.timelineWrapper?.setAttribute("aria-busy", "true");

  const timelineMovies = state.data.movies.filter(
    (m) => movieYearValue(m, mode) !== null &&
      (!state.crossoverOnly || isCrossover(m)) &&
      routeMatches(m, state.route)
  );

  if (!timelineMovies.length) {
    els.resultCount.textContent = "0 titles";
    els.canvas.innerHTML = '<div class="app-state"><strong>No titles match these filters.</strong><span>Select a universe or clear the crossover filter.</span></div>';
    els.timelineWrapper?.setAttribute("aria-busy", "false");
    return;
  }

  const visibleCount = timelineMovies.filter((movie) => !state.hiddenLines.has(movie.line)).length;
  els.resultCount.textContent = `${visibleCount} ${visibleCount === 1 ? "title" : "titles"}`;

  const values = timelineMovies.map((m) => movieYearValue(m, mode));
  const minYear = Math.floor(Math.min(...values));
  const maxYear = Math.ceil(Math.max(...values));
  const range = Math.max(1, maxYear - minYear);

  // Story chronology spans many decades, but most MCU releases occupy a much
  // shorter period. A wider scale keeps those dense modern labels readable.
  const pxPerYear = range <= 32 ? 150 : Math.max(54, 6800 / range);

  const xFor = (val) => LEFT_PAD + (val - minYear) * pxPerYear;
  // group + sort movies per lane
  const byLane = {};
  order.forEach((id) => (byLane[id] = []));
  timelineMovies.forEach((m) => {
    if (!byLane[m.line]) return;
    byLane[m.line].push(m);
  });
  Object.values(byLane).forEach((arr) => arr.sort((a, b) => movieYearValue(a, mode) - movieYearValue(b, mode)));

  const nodeX = {};
  let furthestNodeX = 0;
  const connectedLines = connectedTimelineLines();
  const mainlineStartX = byLane.mcu.length
    ? xFor(movieYearValue(byLane.mcu[0], mode))
    : LEFT_PAD;
  const xMenStartX = byLane.xmen.length
    ? xFor(movieYearValue(byLane.xmen[0], mode))
    : mainlineStartX;
  // Connected routes retain their chronological entry point. Independent
  // realities share the MCU's starting axis so the map has a clean left edge.
  Object.entries(byLane).forEach(([lineId, entries]) => {
    if (!entries.length) return;
    const alignsWithXMen = lineId === "spiderSony" || lineId === "sonyVillains";
    const laneStartX = alignsWithXMen
      ? xMenStartX
      : connectedLines.has(lineId)
        ? xFor(movieYearValue(entries[0], mode))
        : mainlineStartX;
    entries.forEach((entry, index) => {
      const spacedX = laneStartX + index * NODE_GAP;
      nodeX[entry.id] = spacedX;
      furthestNodeX = Math.max(furthestNodeX, spacedX);
    });
  });

  const totalWidth = Math.max(xFor(maxYear), furthestNodeX) + RIGHT_PAD;
  const totalHeight = TOP_PAD + order.length * LANE_HEIGHT + BOTTOM_PAD;
  const laneY = (laneId) => TOP_PAD + order.indexOf(laneId) * LANE_HEIGHT + LANE_HEIGHT / 2;

  // -------- canvas sizing --------
  els.canvas.style.width = totalWidth + "px";
  els.canvas.style.height = totalHeight + "px";
  els.svg.setAttribute("width", totalWidth);
  els.svg.setAttribute("height", totalHeight);
  els.svg.setAttribute("viewBox", `0 0 ${totalWidth} ${totalHeight}`);
  els.timelineContent.dataset.width = String(totalWidth);
  els.timelineContent.dataset.height = String(totalHeight);
  els.timelineContent.style.width = `${totalWidth}px`;
  els.timelineContent.style.height = `${totalHeight}px`;
  updateTimelineScale();

  // clear previous nodes/tracks/labels (keep svg element itself)
  Array.from(els.canvas.children).forEach((child) => {
    if (child !== els.svg) child.remove();
  });
  els.svg.innerHTML = "";

  const nodePositions = {}; // id -> {x,y,lineColor}

  // Give sizing and ruler changes a frame to paint before creating nodes.
  await nextPaint();
  if (generation !== renderGeneration) return;

  order.forEach((laneId) => {
    const line = lineById(laneId);
    const movies = byLane[laneId];
    const hidden = state.hiddenLines.has(laneId);
    const y = laneY(laneId);
    const labelSlots = Array(2).fill(-Infinity);

    if (movies.length && !hidden) {
      const track = document.createElement("div");
      track.className = "lane-track";
      track.dataset.line = laneId;
      if (activePath) {
        track.classList.toggle("is-path-active", activePath.lines.has(laneId));
        track.classList.toggle("is-path-dimmed", !activePath.lines.has(laneId));
      }
      if (activeStone) {
        track.classList.toggle("is-stone-active", activeStoneLines.has(laneId));
        track.classList.toggle("is-stone-dimmed", !activeStoneLines.has(laneId));
        if (activeStoneLines.has(laneId)) track.style.setProperty("--stone-color", activeStone.color);
      }
      const x1 = nodeX[movies[0].id];
      const x2 = nodeX[movies[movies.length - 1].id];
      track.style.left = x1 + "px";
      track.style.top = y - 1.5 + "px";
      track.style.width = Math.max(2, x2 - x1) + "px";
      track.style.background = line.color;
      if (laneId === "mcu") track.style.height = "5px";
      els.canvas.appendChild(track);

      const label = document.createElement("div");
      label.className = "lane-label";
      if (activePath) {
        label.classList.toggle("is-path-active", activePath.lines.has(laneId));
        label.classList.toggle("is-path-dimmed", !activePath.lines.has(laneId));
      }
      if (activeStone) {
        label.classList.toggle("is-stone-active", activeStoneLines.has(laneId));
        label.classList.toggle("is-stone-dimmed", !activeStoneLines.has(laneId));
        if (activeStoneLines.has(laneId)) label.style.setProperty("--stone-color", activeStone.color);
      }
      label.style.left = Math.max(4, x1 - 6) + "px";
      label.style.top = y - LANE_HEIGHT / 2 + 6 + "px";
      label.style.color = line.color;
      label.style.borderColor = line.color + "55";
      label.textContent = line.name;
      els.canvas.appendChild(label);
    }

    movies.forEach((m) => {
      const x = nodeX[m.id];
      nodePositions[m.id] = { x, y, color: line.color };
      if (hidden) return;

      const milestone = isMilestone(m);
      const r = milestone ? MILESTONE_R : NODE_R;
      const matched = state.query && matchesQuery(m);
      const dimmed = state.query && !matched;

      const node = document.createElement("button");
      node.className = "movie-node";
      if (milestone) node.classList.add("is-milestone");
      if (m.status === "upcoming") node.classList.add("is-upcoming");
      if (isCrossover(m)) node.classList.add("is-crossover");
      if (/Avengers/.test(m.title)) node.classList.add("is-event");
      if (m.type === "series") node.classList.add("is-series");
      if (dimmed) node.classList.add("is-dimmed");
      if (matched) node.classList.add("is-matched");
      const journeyStatus = state.journey[m.id];
      if (journeyStatus) {
        node.classList.add(`is-${journeyStatus}`);
        node.dataset.journey = journeyStatus;
      }
      if (activePath) {
        node.classList.toggle("is-path-active", activePath.ids.has(m.id));
        node.classList.toggle("is-path-source", activePath.sourceId === m.id);
        node.classList.toggle("is-path-dimmed", !activePath.ids.has(m.id));
      }
      if (activeStone) {
        node.classList.toggle("is-stone-active", activeStoneIds.has(m.id));
        node.classList.toggle("is-stone-dimmed", !activeStoneIds.has(m.id));
        if (activeStoneIds.has(m.id)) node.style.setProperty("--stone-color", activeStone.color);
      }
      node.style.left = x + "px";
      node.style.top = y + "px";
      node.style.width = r * 2 + "px";
      node.style.height = r * 2 + "px";
      node.style.background = line.color;
      node.style.setProperty("--node-color", line.color);
      node.dataset.id = m.id;
      node.dataset.line = m.line;
      node.dataset.title = m.title;
      node.setAttribute(
        "aria-label",
        `${m.title}, ${m.type === "series" ? "television series" : "movie"}, ${m.releaseDate ? m.releaseDate.slice(0, 4) : "TBA"}${journeyStatus ? `, marked ${journeyStatus}` : ""}`
      );
      node.addEventListener("mouseenter", (e) => showStationPreview(m, e.currentTarget));
      node.addEventListener("mouseleave", hideStationPreview);
      // keyboard users tabbing through nodes get the same preview
      node.addEventListener("focus", (e) => showStationPreview(m, e.currentTarget));
      node.addEventListener("blur", hideStationPreview);

      node.addEventListener("click", () => activateCrossoverPath(m.id));
      els.canvas.appendChild(node);

      const journeyBadge = document.createElement("span");
      journeyBadge.className = `journey-node-badge${journeyStatus ? ` is-${journeyStatus}` : ""}`;
      journeyBadge.dataset.id = m.id;
      journeyBadge.style.left = `${x + r + 3}px`;
      journeyBadge.style.top = `${y - r - 9}px`;
      journeyBadge.textContent = journeyStatus === "watched" ? "✓" : journeyStatus === "watching" ? "▶" : journeyStatus === "planned" ? "+" : "";
      journeyBadge.hidden = !journeyStatus;
      els.canvas.appendChild(journeyBadge);

      const lbl = document.createElement("div");
      lbl.className = "node-label";
      lbl.dataset.id = m.id;
      if (activePath) {
        lbl.classList.toggle("is-path-active", activePath.ids.has(m.id));
        lbl.classList.toggle("is-path-dimmed", !activePath.ids.has(m.id));
      }
      if (activeStone) {
        lbl.classList.toggle("is-stone-active", activeStoneIds.has(m.id));
        lbl.classList.toggle("is-stone-dimmed", !activeStoneIds.has(m.id));
        if (activeStoneIds.has(m.id)) lbl.style.setProperty("--stone-color", activeStone.color);
      }
      const maxLabelWidth = milestone ? 175 : 148;
      const estimatedWidth = Math.min(maxLabelWidth, Math.max(58, m.title.length * 5.8 + 14));
      const labelLeft = x - estimatedWidth / 2;
      let labelTier = labelSlots.findIndex((rightEdge) => labelLeft > rightEdge + 12);
      if (labelTier < 0) {
        labelTier = labelSlots.indexOf(Math.min(...labelSlots));
      }
      labelSlots[labelTier] = x + estimatedWidth / 2;

      const labelAbove = labelTier % 2 === 0;
      const verticalTier = Math.floor(labelTier / 2);
      const labelOffset = r + 13 + verticalTier * 44;
      lbl.classList.add(labelAbove ? "node-label--above" : "node-label--below");
      lbl.dataset.tier = String(labelTier);
      if (milestone) lbl.classList.add("is-milestone-label");
      if (dimmed) lbl.classList.add("is-dimmed");
      lbl.style.left = x + "px";
      lbl.style.top = labelAbove ? y - labelOffset + "px" : y + labelOffset + "px";
      lbl.style.setProperty("--label-color", line.color);
      lbl.textContent = m.title;
      els.canvas.appendChild(lbl);
    });
  });

  // -------- merge connectors --------
  // Connectors are decorative and can wait until the nodes are visible.
  await nextPaint();
  if (generation !== renderGeneration) return;
  const svgNS = "http://www.w3.org/2000/svg";
  timelineMovies.forEach((m) => {
    if (!m.joinsFrom || state.hiddenLines.has(m.line)) return;
    const target = nodePositions[m.id];
    if (!target) return;
    m.joinsFrom.forEach((fromLine) => {
      if (state.hiddenLines.has(fromLine)) return;
      const sourceMovies = byLane[fromLine];
      if (!sourceMovies || !sourceMovies.length) return;
      const sourceMovie = sourceMovies[sourceMovies.length - 1];
      const source = nodePositions[sourceMovie.id];
      if (!source) return;
      const sourceLine = lineById(fromLine);
      drawConnector(svgNS, source, target, source.color, false, `${sourceLine.name} merges into ${lineById(m.line).name}`, sourceMovie.id, m.id);
    });
  });

  (state.data.crossoverTeases || []).forEach((tease) => {
    const from = movieById(tease.from);
    const to = movieById(tease.to);
    if (!from || !to || state.hiddenLines.has(from.line) || state.hiddenLines.has(to.line)) return;
    const source = nodePositions[tease.from];
    const target = nodePositions[tease.to];
    if (!source || !target) return;
    const dashed = tease.dashed !== false;
    drawConnector(svgNS, source, target, dashed ? "#ffffff" : lineById(from.line).color, dashed, tease.label, tease.from, tease.to);
  });

  (state.data.timelineConnections || []).forEach((connection) => {
    const from = movieById(connection.from);
    const to = movieById(connection.to);
    if (!from || !to || state.hiddenLines.has(from.line) || state.hiddenLines.has(to.line)) return;
    const source = nodePositions[connection.from];
    const target = nodePositions[connection.to];
    if (!source || !target) return;
    drawConnector(svgNS, source, target, lineById(from.line).color, false, connection.label, connection.from, connection.to);
  });

  function drawConnector(ns, a, b, color, dashed, label, sourceId, targetId) {
    const dx = (b.x - a.x) * 0.5;
    const group = document.createElementNS(ns, "g");
    group.setAttribute("class", "connector-route");
    group.dataset.from = sourceId;
    group.dataset.to = targetId;
    if (activePath) {
      const connected = activePath.edgeKeys.has(`${sourceId}|${targetId}`);
      group.classList.toggle("is-path-active", connected);
      group.classList.toggle("is-path-dimmed", !connected);
    }
    if (activeStone) {
      const connected = activeStoneIds.has(sourceId) && activeStoneIds.has(targetId);
      group.classList.toggle("is-stone-active", connected);
      group.classList.toggle("is-stone-dimmed", !connected);
      if (connected) group.style.setProperty("--stone-color", activeStone.color);
    }
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    group.setAttribute("aria-label", `${label}. Open destination movie.`);
    const hitArea = document.createElementNS(ns, "path");
    hitArea.setAttribute("d", `M ${a.x},${a.y} C ${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`);
    hitArea.setAttribute("class", "connector-hit-area");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", `M ${a.x},${a.y} C ${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`);
    path.setAttribute("class", "connector-path");
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", dashed ? "1.6" : "2.4");
    path.setAttribute("fill", "none");
    path.setAttribute("opacity", dashed ? "0.55" : "0.8");
    if (dashed) path.setAttribute("stroke-dasharray", "4 5");
    const text = document.createElementNS(ns, "text");
    text.setAttribute("class", "connector-label");
    text.setAttribute("x", String((a.x + b.x) / 2));
    text.setAttribute("y", String((a.y + b.y) / 2 - 10));
    text.textContent = label;
    group.append(hitArea, path, text);
    group.addEventListener("click", () => openDetail(targetId));
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openDetail(targetId);
      }
    });
    els.svg.appendChild(group);
  }

  // auto-scroll to first search match
  if (state.query) {
    const match = timelineMovies.find(matchesQuery);
    if (match && nodePositions[match.id] && typeof els.scrollArea.scrollTo === "function") {
      const targetX = nodePositions[match.id].x * state.zoom - els.scrollArea.clientWidth / 2;
      els.scrollArea.scrollTo({ left: Math.max(0, targetX), behavior: "smooth" });
    }
  }
  if (mobile && !state.mobileFitApplied) {
    state.mobileFitApplied = true;
    requestAnimationFrame(fitTimeline);
  }
  els.timelineWrapper?.setAttribute("aria-busy", "false");
}

// ============================================================
// Poster Preview
// ============================================================

function showPoster(movie, nodeEl) {
  if (!movie || !movie.poster) {
    hidePoster();
    return;
  }

  // Position from the node's real on-screen box (#poster-preview is
  // `position: fixed`, so these are viewport coordinates) — this stays
  // correct regardless of how far the timeline has been scrolled.
  const rect = nodeEl.getBoundingClientRect();
  els.posterPreviewImg.src = TMDB_THUMB_BASE + movie.poster;
  els.posterPreviewImg.alt = `${movie.title} poster`;
  els.posterPreviewTitle.textContent = movie.title;
  els.posterPreviewYear.textContent = movie.releaseDate?.slice(0, 4) || "TBA";
  els.posterPreviewRuntime.textContent = movie.runtimeMinutes ? `${movie.runtimeMinutes} min` : "Runtime TBA";
  els.posterPreviewRating.textContent = movie.rating || "Not rated";
  if (movie.type === "series") {
    els.posterPreviewMetricLabel.textContent = "Series";
    els.posterPreviewBoxOffice.textContent = `S${movie.seasonNumber || 1} · ${movie.episodes || "—"} eps`;
  } else {
    els.posterPreviewMetricLabel.textContent = "Worldwide";
    els.posterPreviewBoxOffice.textContent = formatMoney(movie.worldwideBoxOffice);
  }
  els.posterPreview.style.left = `${rect.left + rect.width / 2}px`;
  els.posterPreview.style.top = `${rect.top - 12}px`;
  els.posterPreview.classList.add("show");
}

function hidePoster() {
  els.posterPreview.classList.remove("show");
}

function showStationPreview(movie, nodeEl) {
  const rect = nodeEl.getBoundingClientRect();
  els.stationTooltip.innerHTML = `<strong>${movie.title}</strong><span>${movie.releaseDate?.slice(0, 4) || "TBA"} · ${movie.type === "series" ? "Series" : "Movie"} · ${lineById(movie.line).name}</span>`;
  els.stationTooltip.style.left = `${rect.left + rect.width / 2}px`;
  els.stationTooltip.style.top = `${rect.bottom + 12}px`;
  els.stationTooltip.classList.add("show");
  showPoster(movie, nodeEl);
}

function hideStationPreview() {
  els.stationTooltip.classList.remove("show");
  hidePoster();
}

// ------------------------------------------------------------
// Detail panel
// ------------------------------------------------------------
function openDetail(id) {
  const m = movieById(id);
  if (!m) return;
  const line = lineById(m.line);
  state.lastFocusedEl = document.activeElement;

  const metaRows = [];
  metaRows.push(["Studio", line.studio]);
  metaRows.push([m.type === "series" ? "Premiered" : "Release", formatDate(m.releaseDate)]);
  if (typeof m.inUniverseYear === "number") {
    metaRows.push(["Story set in", m.inUniverseYear + " (in-universe)"]);
  }
  metaRows.push([m.type === "series" ? "Created by" : "Director", m.creator || m.director || "TBA"]);
  metaRows.push([m.type === "series" ? "Episode runtime" : "Runtime", m.runtimeMinutes ? m.runtimeMinutes + " min" : "—"]);
  if (m.type === "series") {
    metaRows.push(["Season", String(m.seasonNumber || 1)]);
    metaRows.push(["Episodes this season", m.episodes ? String(m.episodes) : "—"]);
  }
  metaRows.push(["Rating", m.rating || "—"]);
  if (m.saga) metaRows.push(["Saga", m.saga]);
  if (m.phase) metaRows.push(["Phase", m.phase]);
  metaRows.push(["Status", `<span class="status-pill status-${m.status}">${m.status}</span>`]);
  if (m.joinsFrom && m.joinsFrom.length) {
    const names = m.joinsFrom.map((id) => lineById(id).name).join(", ");
    metaRows.push(["Interchange", `${names} merges into the MCU here`]);
  }

  const posterHtml = m.poster
    ? `<img class="detail-poster" id="detail-poster-img" src="${TMDB_POSTER_BASE}${m.poster}" alt="${m.title} poster">`
    : posterPlaceholderHtml(m, line);
  const boxOfficeLabel = formatMoney(m.worldwideBoxOffice);
  const billionClub = m.worldwideBoxOffice >= 1_000_000_000
    ? '<span class="billion-badge">$1B Club</span>'
    : "";

  els.detailContent.innerHTML = `
    ${posterHtml}
    <div class="detail-line-badge" style="color:${line.color};background:${line.color}1a;border:1px solid ${line.color}55;">
      <span class="dot" style="width:8px;height:8px;border-radius:50%;background:${line.color};display:inline-block;"></span>
      ${line.name}
    </div>
    <h2 class="detail-title" id="detail-heading">${m.title}</h2>
    <section class="detail-journey" aria-labelledby="detail-journey-heading">
      <div>
        <span>My Marvel Journey</span>
        <strong id="detail-journey-heading">Set viewing status</strong>
      </div>
      <div class="journey-status-controls">
        <button class="journey-status-btn" type="button" data-status="watched" aria-pressed="false">✓ Watched</button>
        <button class="journey-status-btn" type="button" data-status="watching" aria-pressed="false">▶ Watching</button>
        <button class="journey-status-btn" type="button" data-status="planned" aria-pressed="false">＋ Planned</button>
        <button class="journey-status-clear" id="journey-status-clear" type="button">Clear</button>
      </div>
    </section>
    ${m.type === "series" ? "" : `
      <section class="box-office-card" aria-label="Worldwide box office">
        <span>Worldwide box office</span>
        <strong>${boxOfficeLabel}</strong>
        ${billionClub}
      </section>
    `}
    <dl class="detail-meta">
      ${metaRows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}
    </dl>
    <p class="detail-synopsis">${m.synopsis}</p>
    <div class="detail-navigation" aria-label="Browse titles">
      <button type="button" id="detail-previous">← Previous</button>
      <button type="button" id="detail-next">Next →</button>
    </div>
  `;

  // if the real poster 404s (path stale, image pulled, etc), swap in the
  // placeholder rather than leaving a broken-image icon
  const posterImgEl = document.getElementById("detail-poster-img");
  if (posterImgEl) {
    posterImgEl.addEventListener(
      "error",
      () => {
        posterImgEl.outerHTML = posterPlaceholderHtml(m, line);
      },
      { once: true }
    );
  }

  const browsable = state.data.movies
    .filter((movie) => movie.releaseDate && !state.hiddenLines.has(movie.line))
    .sort((a, b) => movieYearValue(a, state.sortMode) - movieYearValue(b, state.sortMode));
  const currentIndex = browsable.findIndex((movie) => movie.id === id);
  const previous = browsable[currentIndex - 1];
  const next = browsable[currentIndex + 1];
  const previousButton = document.getElementById("detail-previous");
  const nextButton = document.getElementById("detail-next");
  previousButton.disabled = !previous;
  nextButton.disabled = !next;
  if (previous) {
    previousButton.title = previous.title;
    previousButton.addEventListener("click", () => openDetail(previous.id));
  }
  if (next) {
    nextButton.title = next.title;
    nextButton.addEventListener("click", () => openDetail(next.id));
  }
  document.querySelectorAll(".journey-status-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const nextStatus = state.journey[m.id] === button.dataset.status ? null : button.dataset.status;
      setJourneyStatus(m.id, nextStatus);
    });
  });
  document.getElementById("journey-status-clear").addEventListener("click", () => setJourneyStatus(m.id, null));
  updateDetailJourneyControls(m.id);

  els.overlay.classList.add("is-visible");
  els.detailPanel.classList.add("is-open");
  els.detailPanel.setAttribute("aria-hidden", "false");
  document.body.classList.add("detail-open");
  els.detailClose.focus();
}

function posterPlaceholderHtml(m, line) {
  return `<div class="detail-poster detail-poster--placeholder" style="background:linear-gradient(160deg, ${line.color}33, ${line.color}0d);">
    <span style="color:${line.color}">${m.title.charAt(0)}</span>
  </div>`;
}

function closeDetail() {
  els.overlay.classList.remove("is-visible");
  els.detailPanel.classList.remove("is-open");
  els.detailPanel.setAttribute("aria-hidden", "true");
  document.body.classList.remove("detail-open");
  if (state.lastFocusedEl && document.body.contains(state.lastFocusedEl)) {
    state.lastFocusedEl.focus();
  }
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Tab" || !els.detailPanel?.classList.contains("is-open")) return;
  const focusable = [...els.detailPanel.querySelectorAll("button:not(:disabled), a[href], input, select, [tabindex]:not([tabindex='-1'])")];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

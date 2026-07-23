// ============================================================
// Marvel Multiverse Timeline
// Renders every movie as a "station" on a colored transit line,
// one per franchise, with merge connectors where universes
// actually cross over (Homecoming, Deadpool & Wolverine, ...).
// ============================================================

const LANE_HEIGHT = 196;
const TOP_PAD = 46;
const BOTTOM_PAD = 40;
const LEFT_PAD = 70;
const RIGHT_PAD = 90;
const NODE_R = 7.25;
const MILESTONE_R = 11;
const { yearFraction, movieYearValue, routeMatches, formatMoney } = window.MCUUtils;

// ============================================================
// TMDB Configuration
// ============================================================

// w185 for the small hover thumbnail (it only ever renders at ~170px wide —
// no reason to ship a w500 image for that), w500 for the bigger detail-panel image.
const TMDB_THUMB_BASE = "https://image.tmdb.org/t/p/w185";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w500";

const state = {
  data: null,
  sortMode: "release", // "release" | "story"
  hiddenLines: new Set(),
  query: "",
  crossoverOnly: false,
  route: "",
};

const els = {};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  els.scrollArea = document.getElementById("scroll-area");
  els.ruler = document.getElementById("ruler");
  els.canvas = document.getElementById("canvas");
  els.svg = document.getElementById("connectors");
  els.legend = document.getElementById("legend");
  els.mobileTimeline = document.getElementById("mobile-timeline");
  els.searchInput = document.getElementById("search-input");
  els.modeNote = document.getElementById("mode-note");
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
  els.stationTooltip = document.getElementById("station-tooltip");
  els.lastUpdated = document.getElementById("last-updated");
  els.resultCount = document.getElementById("result-count");
  els.yearInput = document.getElementById("year-input");
  els.crossoverFilter = document.getElementById("crossover-filter");
  els.routeFilter = document.getElementById("route-filter");

  try {
    const response = await fetch("data/movies.json");
    if (!response.ok) throw new Error(`Movie data returned ${response.status}`);
    state.data = await response.json();

    hydrateStateFromUrl();
    els.lastUpdated.textContent = state.data.meta.lastUpdated;
    buildLegend();
    bindEvents();
    render();
  } catch (error) {
    console.error("Unable to initialize MCUverse:", error);
    els.canvas.innerHTML = `
      <div class="app-state app-state--error" role="alert">
        <strong>The timeline could not be loaded.</strong>
        <span>Check your connection, then refresh the page.</span>
      </div>`;
  }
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
// Legend
// ------------------------------------------------------------

function buildLegend() {
  els.legend.innerHTML = "";
  state.data.lines.forEach((line) => {
    const count = state.data.movies.filter((m) => m.line === line.id).length;
    const chip = document.createElement("button");
    chip.className = "legend-chip";
    chip.dataset.line = line.id;
    const enabled = !state.hiddenLines.has(line.id);
    chip.classList.toggle("is-off", !enabled);
    chip.setAttribute("aria-pressed", String(enabled));
    chip.innerHTML = `<span class="dot" style="background:${line.color}"></span>${line.name} <span class="count">${count}</span>`;
    chip.addEventListener("click", () => {
      if (state.hiddenLines.has(line.id)) {
        state.hiddenLines.delete(line.id);
        chip.classList.remove("is-off");
        chip.setAttribute("aria-pressed", "true");
      } else {
        state.hiddenLines.add(line.id);
        chip.classList.add("is-off");
        chip.setAttribute("aria-pressed", "false");
      }
      syncUrl();
      render();
    });
    els.legend.appendChild(chip);
  });
}

// ------------------------------------------------------------
// Events
// ------------------------------------------------------------

function bindEvents() {
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".sort-btn").forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");
      state.sortMode = btn.dataset.sort;
      els.modeNote.hidden = state.sortMode !== "story";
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
  els.overlay.addEventListener("click", closeDetail);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDetail();
  });

  let resizeDebounce;
  window.addEventListener("resize", () => {
    clearTimeout(resizeDebounce);
    resizeDebounce = setTimeout(render, 200);
  });

  document.getElementById("previous-decade").addEventListener("click", () => scrollByYears(-10));
  document.getElementById("next-decade").addEventListener("click", () => scrollByYears(10));
  document.getElementById("jump-year").addEventListener("click", jumpToInputYear);
  els.yearInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") jumpToInputYear();
  });
  els.crossoverFilter.addEventListener("click", () => {
    state.crossoverOnly = !state.crossoverOnly;
    els.crossoverFilter.setAttribute("aria-pressed", String(state.crossoverOnly));
    els.crossoverFilter.classList.toggle("is-active", state.crossoverOnly);
    syncUrl();
    render();
  });
  document.getElementById("show-all-lines").addEventListener("click", () => setAllLines(true));
  document.getElementById("hide-all-lines").addEventListener("click", () => setAllLines(false));
  els.routeFilter.addEventListener("change", () => {
    state.route = els.routeFilter.value;
    syncUrl();
    render();
  });
}

function setAllLines(visible) {
  state.hiddenLines = visible ? new Set() : new Set(state.data.lines.map((line) => line.id));
  document.querySelectorAll(".legend-chip").forEach((chip) => {
    const enabled = !state.hiddenLines.has(chip.dataset.line);
    chip.classList.toggle("is-off", !enabled);
    chip.setAttribute("aria-pressed", String(enabled));
  });
  syncUrl();
  render();
}

function hydrateStateFromUrl() {
  const params = new URLSearchParams(location.search);
  if (params.get("mode") === "story") state.sortMode = "story";
  state.query = (params.get("query") || "").toLowerCase();
  state.crossoverOnly = params.get("crossovers") === "1";
  state.route = params.get("route") || "";
  const visibleLines = params.get("lines");
  if (visibleLines) {
    const visible = new Set(visibleLines.split(","));
    state.hiddenLines = new Set(state.data.lines.map((line) => line.id).filter((id) => !visible.has(id)));
  }
  els.searchInput.value = state.query;
  els.crossoverFilter.setAttribute("aria-pressed", String(state.crossoverOnly));
  els.crossoverFilter.classList.toggle("is-active", state.crossoverOnly);
  els.routeFilter.value = state.route;
  document.querySelectorAll(".sort-btn").forEach((button) => {
    const active = button.dataset.sort === state.sortMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  els.modeNote.hidden = state.sortMode !== "story";
}

function syncUrl() {
  const params = new URLSearchParams();
  if (state.sortMode !== "release") params.set("mode", state.sortMode);
  if (state.query) params.set("query", state.query);
  if (state.crossoverOnly) params.set("crossovers", "1");
  if (state.route) params.set("route", state.route);
  const visible = state.data.lines.map((line) => line.id).filter((id) => !state.hiddenLines.has(id));
  if (visible.length !== state.data.lines.length) params.set("lines", visible.join(","));
  const next = `${location.pathname}${params.size ? `?${params}` : ""}`;
  history.replaceState(null, "", next);
}

function jumpToInputYear() {
  const year = Number(els.yearInput.value);
  if (Number.isFinite(year)) scrollToYear(year);
}

function scrollToYear(year) {
  const marker = els.ruler.querySelector(`[data-year="${year}"]`);
  if (marker) {
    els.scrollArea.scrollTo({ left: Math.max(0, marker.offsetLeft - els.scrollArea.clientWidth / 2), behavior: "smooth" });
    return;
  }
  const min = Number(els.canvas.dataset.minYear);
  const pxPerYear = Number(els.canvas.dataset.pxPerYear);
  if (Number.isFinite(min) && Number.isFinite(pxPerYear)) {
    const left = LEFT_PAD + (year - min) * pxPerYear - els.scrollArea.clientWidth / 2;
    els.scrollArea.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }
}

function scrollByYears(years) {
  const pxPerYear = Number(els.canvas.dataset.pxPerYear) || 100;
  els.scrollArea.scrollBy({ left: years * pxPerYear, behavior: "smooth" });
}

// ------------------------------------------------------------
// Render
// ------------------------------------------------------------

function render() {
  const mode = state.sortMode;
  const mobile = window.innerWidth < 640;
  const order = laneOrder();

  const timelineMovies = state.data.movies.filter(
    (m) => movieYearValue(m, mode) !== null &&
      (!state.crossoverOnly || isCrossover(m)) &&
      routeMatches(m, state.route)
  );

  if (!timelineMovies.length) {
    els.resultCount.textContent = "0 movies";
    els.canvas.innerHTML = '<div class="app-state"><strong>No movies match these filters.</strong><span>Select a universe or clear the crossover filter.</span></div>';
    els.mobileTimeline.innerHTML = "";
    return;
  }

  const values = timelineMovies.map((m) => movieYearValue(m, mode));
  const minYear = Math.floor(Math.min(...values));
  const maxYear = Math.ceil(Math.max(...values));
  const range = Math.max(1, maxYear - minYear);

  let pxPerYear = range <= 32 ? (mobile ? 80 : 130) : Math.max(mobile ? 26 : 42, 4200 / range);

  const xFor = (val) => LEFT_PAD + (val - minYear) * pxPerYear;
  const totalWidth = xFor(maxYear) + RIGHT_PAD;
  const totalHeight = TOP_PAD + order.length * LANE_HEIGHT + BOTTOM_PAD;

  // group + sort movies per lane
  const byLane = {};
  order.forEach((id) => (byLane[id] = []));
  timelineMovies.forEach((m) => {
    if (!byLane[m.line]) return;
    byLane[m.line].push(m);
  });
  Object.values(byLane).forEach((arr) => arr.sort((a, b) => movieYearValue(a, mode) - movieYearValue(b, mode)));

  const laneY = (laneId) => TOP_PAD + order.indexOf(laneId) * LANE_HEIGHT + LANE_HEIGHT / 2;

  // -------- ruler --------
  els.ruler.innerHTML = "";
  els.ruler.style.width = totalWidth + "px";
  const yearStep = range <= 15 ? 1 : range <= 40 ? 5 : 10;
  const firstTick = Math.floor(minYear / yearStep) * yearStep;
  for (let y = firstTick; y <= maxYear + yearStep; y += yearStep) {
    const x = xFor(y);
    if (x < 0 || x > totalWidth) continue;
    const tick = document.createElement("div");
    tick.className = "year-tick";
    tick.dataset.year = y;
    tick.style.left = x + "px";
    els.ruler.appendChild(tick);
    const label = document.createElement("div");
    label.className = "year-label";
    label.style.left = x + "px";
    label.textContent = y;
    els.ruler.appendChild(label);
  }

  // -------- canvas sizing --------
  els.canvas.style.width = totalWidth + "px";
  els.canvas.style.height = totalHeight + "px";
  els.canvas.dataset.minYear = minYear;
  els.canvas.dataset.pxPerYear = pxPerYear;
  els.svg.setAttribute("width", totalWidth);
  els.svg.setAttribute("height", totalHeight);
  els.svg.setAttribute("viewBox", `0 0 ${totalWidth} ${totalHeight}`);

  // clear previous nodes/tracks/labels (keep svg element itself)
  Array.from(els.canvas.children).forEach((child) => {
    if (child !== els.svg) child.remove();
  });
  els.svg.innerHTML = "";

  const nodePositions = {}; // id -> {x,y,lineColor}

  order.forEach((laneId) => {
    const line = lineById(laneId);
    const movies = byLane[laneId];
    const hidden = state.hiddenLines.has(laneId);
    const y = laneY(laneId);

    if (movies.length && !hidden) {
      const track = document.createElement("div");
      track.className = "lane-track";
      const x1 = xFor(movieYearValue(movies[0], mode));
      const x2 = xFor(movieYearValue(movies[movies.length - 1], mode));
      track.style.left = x1 + "px";
      track.style.top = y - 1.5 + "px";
      track.style.width = Math.max(2, x2 - x1) + "px";
      track.style.background = line.color;
      if (laneId === "mcu") track.style.height = "5px";
      els.canvas.appendChild(track);

      const label = document.createElement("div");
      label.className = "lane-label";
      label.style.left = Math.max(4, x1 - 6) + "px";
      label.style.top = y - LANE_HEIGHT / 2 + 6 + "px";
      label.style.color = line.color;
      label.style.borderColor = line.color + "55";
      label.textContent = line.name;
      els.canvas.appendChild(label);
    }

    movies.forEach((m, movieIndex) => {
      const x = xFor(movieYearValue(m, mode));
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
      if (dimmed) node.classList.add("is-dimmed");
      if (matched) node.classList.add("is-matched");
      node.style.left = x + "px";
      node.style.top = y + "px";
      node.style.width = r * 2 + "px";
      node.style.height = r * 2 + "px";
      node.style.background = line.color;
      node.style.setProperty("--node-color", line.color);
      node.dataset.id = m.id;
      node.dataset.line = m.line;
      node.dataset.title = m.title;
      node.setAttribute("aria-label", `${m.title}, ${m.releaseDate ? m.releaseDate.slice(0, 4) : "TBA"}`);
      node.addEventListener("mouseenter", (e) => showStationPreview(m, e.currentTarget));
      node.addEventListener("mouseleave", hideStationPreview);
      // keyboard users tabbing through nodes get the same preview
      node.addEventListener("focus", (e) => showStationPreview(m, e.currentTarget));
      node.addEventListener("blur", hideStationPreview);

      node.addEventListener("click", () => openDetail(m.id));
      els.canvas.appendChild(node);

      const lbl = document.createElement("div");
      lbl.className = "node-label";
      const labelAbove = movieIndex % 2 === 1;
      const labelTier = Math.floor(movieIndex / 2) % 2;
      const labelOffset = r + 10 + labelTier * 39;
      lbl.classList.add(labelAbove ? "node-label--above" : "node-label--below");
      lbl.classList.add(`node-label--tier-${labelTier}`);
      if (milestone) lbl.classList.add("is-milestone-label");
      if (dimmed) lbl.classList.add("is-dimmed");
      lbl.style.left = x + "px";
      lbl.style.top = labelAbove ? y - labelOffset + "px" : y + labelOffset + "px";
      lbl.style.setProperty("--label-color", line.color);
      lbl.textContent = m.title;
      els.canvas.appendChild(lbl);
    });
  });

  const visibleCount = timelineMovies.filter((movie) => !state.hiddenLines.has(movie.line)).length;
  els.resultCount.textContent = `${visibleCount} ${visibleCount === 1 ? "movie" : "movies"}`;
  renderMobileTimeline(timelineMovies);

  // -------- merge connectors --------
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
      drawConnector(svgNS, source, target, source.color, false, `${sourceLine.name} merges into ${lineById(m.line).name}`, m.id);
    });
  });

  (state.data.crossoverTeases || []).forEach((tease) => {
    const from = movieById(tease.from);
    const to = movieById(tease.to);
    if (!from || !to || state.hiddenLines.has(from.line) || state.hiddenLines.has(to.line)) return;
    const source = nodePositions[tease.from];
    const target = nodePositions[tease.to];
    if (!source || !target) return;
    drawConnector(svgNS, source, target, "#ffffff", true, tease.label, tease.to);
  });

  function drawConnector(ns, a, b, color, dashed, label, targetId) {
    const dx = (b.x - a.x) * 0.5;
    const group = document.createElementNS(ns, "g");
    group.setAttribute("class", "connector-route");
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
      const targetX = nodePositions[match.id].x - els.scrollArea.clientWidth / 2;
      els.scrollArea.scrollTo({ left: Math.max(0, targetX), behavior: "smooth" });
    }
  }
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
  els.posterPreviewBoxOffice.textContent = formatMoney(movie.worldwideBoxOffice);
  els.posterPreview.style.left = `${rect.left + rect.width / 2}px`;
  els.posterPreview.style.top = `${rect.top - 12}px`;
  els.posterPreview.classList.add("show");
}

function hidePoster() {
  els.posterPreview.classList.remove("show");
}

function showStationPreview(movie, nodeEl) {
  const rect = nodeEl.getBoundingClientRect();
  els.stationTooltip.innerHTML = `<strong>${movie.title}</strong><span>${movie.releaseDate?.slice(0, 4) || "TBA"} · ${lineById(movie.line).name}</span>`;
  els.stationTooltip.style.left = `${rect.left + rect.width / 2}px`;
  els.stationTooltip.style.top = `${rect.bottom + 12}px`;
  els.stationTooltip.classList.add("show");
  showPoster(movie, nodeEl);
}

function hideStationPreview() {
  els.stationTooltip.classList.remove("show");
  hidePoster();
}

function renderMobileTimeline(movies) {
  const visible = movies
    .filter((movie) => !state.hiddenLines.has(movie.line))
    .sort((a, b) => movieYearValue(a, state.sortMode) - movieYearValue(b, state.sortMode));

  if (!visible.length) {
    els.mobileTimeline.innerHTML = '<div class="app-state"><strong>No visible movies.</strong><span>Turn on at least one universe.</span></div>';
    return;
  }

  let currentYear = null;
  els.mobileTimeline.innerHTML = visible.map((movie) => {
    const year = Math.floor(movieYearValue(movie, state.sortMode));
    const yearHeading = year !== currentYear
      ? `<h3 class="mobile-year">${year}</h3>`
      : "";
    currentYear = year;
    const line = lineById(movie.line);
    return `${yearHeading}
      <button class="mobile-movie" type="button" data-id="${movie.id}" style="--station-color:${line.color}">
        <span class="mobile-station" aria-hidden="true"></span>
        <span><strong>${movie.title}</strong><small>${line.name}${movie.status === "upcoming" ? " · Upcoming" : ""}</small></span>
      </button>`;
  }).join("");

  els.mobileTimeline.querySelectorAll(".mobile-movie").forEach((button) => {
    button.addEventListener("click", () => openDetail(button.dataset.id));
  });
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
  metaRows.push(["Release", formatDate(m.releaseDate)]);
  if (typeof m.inUniverseYear === "number") {
    metaRows.push(["Story set in", m.inUniverseYear + " (in-universe)"]);
  }
  metaRows.push(["Director", m.director || "TBA"]);
  metaRows.push(["Runtime", m.runtimeMinutes ? m.runtimeMinutes + " min" : "—"]);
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
    <section class="box-office-card" aria-label="Worldwide box office">
      <span>Worldwide box office</span>
      <strong>${boxOfficeLabel}</strong>
      ${billionClub}
    </section>
    <dl class="detail-meta">
      ${metaRows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}
    </dl>
    <p class="detail-synopsis">${m.synopsis}</p>
    <div class="detail-navigation" aria-label="Browse movies">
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

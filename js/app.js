// ============================================================
// Marvel Multiverse Timeline
// Renders every movie as a "station" on a colored transit line,
// one per franchise, with merge connectors where universes
// actually cross over (Homecoming, Deadpool & Wolverine, ...).
// ============================================================

const LANE_ORDER = ["classic", "spiderVerse", "xmen", "mcu", "spiderSony", "sonyVillains"];
const LANE_HEIGHT = 108;
const TOP_PAD = 46;
const BOTTOM_PAD = 40;
const LEFT_PAD = 70;
const RIGHT_PAD = 90;
const NODE_R = 6.5;
const MILESTONE_R = 10;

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
};

const els = {};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  els.scrollArea = document.getElementById("scroll-area");
  els.ruler = document.getElementById("ruler");
  els.canvas = document.getElementById("canvas");
  els.svg = document.getElementById("connectors");
  els.legend = document.getElementById("legend");
  els.shelvedList = document.getElementById("shelved-list");
  els.searchInput = document.getElementById("search-input");
  els.modeNote = document.getElementById("mode-note");
  els.overlay = document.getElementById("overlay");
  els.detailPanel = document.getElementById("detail-panel");
  els.detailContent = document.getElementById("detail-content");
  els.detailClose = document.getElementById("detail-close");
  els.posterPreview = document.getElementById("poster-preview");
  els.posterPreviewImg = document.getElementById("poster-preview-img");
  els.lastUpdated = document.getElementById("last-updated");

  const response = await fetch("data/movies.json");
  state.data = await response.json();

  els.lastUpdated.textContent = state.data.meta.lastUpdated;
  buildLegend();
  bindEvents();
  render();
}

// ------------------------------------------------------------
// Time helpers
// ------------------------------------------------------------

function yearFraction(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  const year = d.getFullYear();
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  return year + (d.getTime() - start) / (end - start);
}

function movieYearValue(movie, mode) {
  if (mode === "story" && typeof movie.inUniverseYear === "number") {
    return movie.inUniverseYear + 0.5; // center within the year
  }
  return yearFraction(movie.releaseDate);
}

function lineById(id) {
  return state.data.lines.find((l) => l.id === id);
}

function movieById(id) {
  return state.data.movies.find((m) => m.id === id);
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
    chip.innerHTML = `<span class="dot" style="background:${line.color}"></span>${line.name} <span class="count">${count}</span>`;
    chip.addEventListener("click", () => {
      if (state.hiddenLines.has(line.id)) {
        state.hiddenLines.delete(line.id);
        chip.classList.remove("is-off");
      } else {
        state.hiddenLines.add(line.id);
        chip.classList.add("is-off");
      }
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
      render();
    });
  });

  let debounce;
  els.searchInput.addEventListener("input", (e) => {
    clearTimeout(debounce);
    const val = e.target.value;
    debounce = setTimeout(() => {
      state.query = val.trim().toLowerCase();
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
}

// ------------------------------------------------------------
// Render
// ------------------------------------------------------------

function render() {
  const mode = state.sortMode;
  const mobile = window.innerWidth < 640;

  const timelineMovies = state.data.movies.filter((m) => movieYearValue(m, mode) !== null);
  const shelvedMovies = state.data.movies.filter((m) => movieYearValue(m, mode) === null);

  const values = timelineMovies.map((m) => movieYearValue(m, mode));
  const minYear = Math.floor(Math.min(...values));
  const maxYear = Math.ceil(Math.max(...values));
  const range = Math.max(1, maxYear - minYear);

  let pxPerYear = range <= 32 ? (mobile ? 80 : 130) : Math.max(mobile ? 26 : 42, 4200 / range);

  const xFor = (val) => LEFT_PAD + (val - minYear) * pxPerYear;
  const totalWidth = xFor(maxYear) + RIGHT_PAD;
  const totalHeight = TOP_PAD + LANE_ORDER.length * LANE_HEIGHT + BOTTOM_PAD;

  // group + sort movies per lane
  const byLane = {};
  LANE_ORDER.forEach((id) => (byLane[id] = []));
  timelineMovies.forEach((m) => {
    if (!byLane[m.line]) return;
    byLane[m.line].push(m);
  });
  Object.values(byLane).forEach((arr) => arr.sort((a, b) => movieYearValue(a, mode) - movieYearValue(b, mode)));

  const laneY = (laneId) => TOP_PAD + LANE_ORDER.indexOf(laneId) * LANE_HEIGHT + LANE_HEIGHT / 2;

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
  els.svg.setAttribute("width", totalWidth);
  els.svg.setAttribute("height", totalHeight);
  els.svg.setAttribute("viewBox", `0 0 ${totalWidth} ${totalHeight}`);

  // clear previous nodes/tracks/labels (keep svg element itself)
  Array.from(els.canvas.children).forEach((child) => {
    if (child !== els.svg) child.remove();
  });
  els.svg.innerHTML = "";

  const nodePositions = {}; // id -> {x,y,lineColor}

  LANE_ORDER.forEach((laneId) => {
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

    movies.forEach((m) => {
      const x = xFor(movieYearValue(m, mode));
      nodePositions[m.id] = { x, y, color: line.color };
      if (hidden) return;

      const milestone = isMilestone(m);
      const r = milestone ? MILESTONE_R : NODE_R;
      const matched = state.query && m.title.toLowerCase().includes(state.query);
      const dimmed = state.query && !matched;

      const node = document.createElement("button");
      node.className = "movie-node";
      if (milestone) node.classList.add("is-milestone");
      if (m.status === "upcoming") node.classList.add("is-upcoming");
      if (dimmed) node.classList.add("is-dimmed");
      if (matched) node.classList.add("is-matched");
      node.style.left = x + "px";
      node.style.top = y + "px";
      node.style.width = r * 2 + "px";
      node.style.height = r * 2 + "px";
      node.style.background = m.status === "upcoming" ? "transparent" : line.color;
      node.style.borderColor = m.status === "upcoming" ? line.color : "var(--bg)";
      node.dataset.id = m.id;
      node.dataset.title = m.title;
      node.setAttribute("aria-label", `${m.title}, ${m.releaseDate ? m.releaseDate.slice(0, 4) : "TBA"}`);
      node.addEventListener("mouseenter", (e) => showPoster(m, e.currentTarget));
      node.addEventListener("mouseleave", hidePoster);
      // keyboard users tabbing through nodes get the same preview
      node.addEventListener("focus", (e) => showPoster(m, e.currentTarget));
      node.addEventListener("blur", hidePoster);

      node.addEventListener("click", () => openDetail(m.id));
      els.canvas.appendChild(node);

      if (milestone) {
        const lbl = document.createElement("div");
        lbl.className = "node-label";
        if (dimmed) lbl.classList.add("is-dimmed");
        lbl.style.left = x + "px";
        lbl.style.top = y + r + 8 + "px";
        lbl.textContent = m.title;
        els.canvas.appendChild(lbl);
      }
    });
  });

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
      drawConnector(svgNS, source, target, source.color, false);
    });
  });

  (state.data.crossoverTeases || []).forEach((tease) => {
    const from = movieById(tease.from);
    const to = movieById(tease.to);
    if (!from || !to || state.hiddenLines.has(from.line) || state.hiddenLines.has(to.line)) return;
    const source = nodePositions[tease.from];
    const target = nodePositions[tease.to];
    if (!source || !target) return;
    drawConnector(svgNS, source, target, "#ffffff", true);
  });

  function drawConnector(ns, a, b, color, dashed) {
    const dx = (b.x - a.x) * 0.5;
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", `M ${a.x},${a.y} C ${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`);
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", dashed ? "1.6" : "2.4");
    path.setAttribute("fill", "none");
    path.setAttribute("opacity", dashed ? "0.55" : "0.8");
    if (dashed) path.setAttribute("stroke-dasharray", "4 5");
    els.svg.appendChild(path);
  }

  // -------- shelved rail --------
  els.shelvedList.innerHTML = "";
  if (!shelvedMovies.length) {
    els.shelvedList.innerHTML = '<p style="color:var(--text-faint);font-size:12px;">Nothing shelved right now.</p>';
  }
  shelvedMovies.forEach((m) => {
    const line = lineById(m.line);
    const card = document.createElement("div");
    card.className = "shelved-card";
    card.style.borderColor = line.color + "66";
    card.innerHTML = `<div class="sc-title">${m.title}</div><div class="sc-status">${m.status}</div>`;
    card.addEventListener("click", () => openDetail(m.id));
    els.shelvedList.appendChild(card);
  });

  // auto-scroll to first search match
  if (state.query) {
    const match = timelineMovies.find((m) => m.title.toLowerCase().includes(state.query));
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
  els.posterPreview.style.left = `${rect.left + rect.width / 2}px`;
  els.posterPreview.style.top = `${rect.top - 12}px`;
  els.posterPreview.classList.add("show");
}

function hidePoster() {
  els.posterPreview.classList.remove("show");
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

  els.detailContent.innerHTML = `
    ${posterHtml}
    <div class="detail-line-badge" style="color:${line.color};background:${line.color}1a;border:1px solid ${line.color}55;">
      <span class="dot" style="width:8px;height:8px;border-radius:50%;background:${line.color};display:inline-block;"></span>
      ${line.name}
    </div>
    <h2 class="detail-title">${m.title}</h2>
    <dl class="detail-meta">
      ${metaRows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}
    </dl>
    <p class="detail-synopsis">${m.synopsis}</p>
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

  els.overlay.classList.add("is-visible");
  els.detailPanel.classList.add("is-open");
  els.detailPanel.setAttribute("aria-hidden", "false");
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
  if (state.lastFocusedEl && document.body.contains(state.lastFocusedEl)) {
    state.lastFocusedEl.focus();
  }
}

const fs = require("node:fs");
const path = require("node:path");

const dataPath = path.join(__dirname, "../data/movies.json");
const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
const errors = [];
const requiredMovieFields = ["id", "title", "line", "status", "synopsis"];
const allowedStatuses = new Set(["released", "upcoming", "shelved"]);
const lineIds = new Set(data.lines.map((line) => line.id));
const lineOrders = new Set();
const movieIds = new Set();

for (const line of data.lines) {
  if (!Number.isFinite(line.order)) errors.push(`${line.id}: missing numeric lane order`);
  if (lineOrders.has(line.order)) errors.push(`${line.id}: duplicate lane order ${line.order}`);
  lineOrders.add(line.order);
}

for (const movie of data.movies) {
  for (const field of requiredMovieFields) {
    if (!movie[field]) errors.push(`${movie.id || "unknown movie"}: missing ${field}`);
  }
  if (movieIds.has(movie.id)) errors.push(`${movie.id}: duplicate id`);
  movieIds.add(movie.id);
  if (!lineIds.has(movie.line)) errors.push(`${movie.id}: unknown line "${movie.line}"`);
  if (!allowedStatuses.has(movie.status)) errors.push(`${movie.id}: invalid status "${movie.status}"`);
  if (movie.type && movie.type !== "series") errors.push(`${movie.id}: invalid type "${movie.type}"`);
  if (movie.type === "series") {
    if (!Number.isFinite(movie.seasons) || movie.seasons < 1) errors.push(`${movie.id}: invalid season count`);
    if (movie.episodes !== null && (!Number.isFinite(movie.episodes) || movie.episodes < 1)) {
      errors.push(`${movie.id}: invalid episode count`);
    }
  }
  if (!Object.hasOwn(movie, "worldwideBoxOffice")) {
    errors.push(`${movie.id}: missing worldwideBoxOffice`);
  } else if (movie.worldwideBoxOffice !== null &&
    (!Number.isFinite(movie.worldwideBoxOffice) || movie.worldwideBoxOffice <= 0)) {
    errors.push(`${movie.id}: invalid worldwideBoxOffice`);
  }
  if (movie.releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(movie.releaseDate)) {
    errors.push(`${movie.id}: invalid release date`);
  }
  for (const source of movie.joinsFrom || []) {
    if (!lineIds.has(source)) errors.push(`${movie.id}: unknown joinsFrom line "${source}"`);
  }
}

for (const tease of data.crossoverTeases || []) {
  if (!movieIds.has(tease.from)) errors.push(`crossover tease: unknown source "${tease.from}"`);
  if (!movieIds.has(tease.to)) errors.push(`crossover tease: unknown target "${tease.to}"`);
}

for (const connection of data.timelineConnections || []) {
  if (!movieIds.has(connection.from)) errors.push(`timeline connection: unknown source "${connection.from}"`);
  if (!movieIds.has(connection.to)) errors.push(`timeline connection: unknown target "${connection.to}"`);
  const source = data.movies.find((entry) => entry.id === connection.from);
  const target = data.movies.find((entry) => entry.id === connection.to);
  if (connection.kind === "sacred-timeline" && source?.type !== "series") {
    errors.push(`Sacred Timeline connection must originate from a television season: "${connection.from}"`);
  }
  if (connection.kind === "sacred-timeline" && target?.line !== "mcu") {
    errors.push(`Sacred Timeline connection must target the MCU Mainline: "${connection.to}"`);
  }
}

const noWayHomeSources = new Set(
  (data.crossoverTeases || [])
    .filter((connection) => connection.to === "spider-man-no-way-home" && connection.dashed === false)
    .map((connection) => connection.from)
);
for (const source of ["spider-man-3", "the-amazing-spider-man-2"]) {
  if (!noWayHomeSources.has(source)) {
    errors.push(`Spider-Man: No Way Home missing crossover connection from "${source}"`);
  }
}

const homecoming = data.movies.find((movie) => movie.id === "spider-man-homecoming");
if (homecoming?.joinsFrom?.includes("spiderSony")) {
  errors.push("Spider-Man: Homecoming must not merge the legacy Sony Spider-Man timeline into the MCU");
}

const seriesCount = new Set(
  data.movies.filter((entry) => entry.type === "series").map((entry) => entry.tmdbId)
).size;
const seasonCount = data.movies.filter((entry) => entry.type === "series").length;
for (const requiredLine of ["marvelTv", "disneyPlus"]) {
  if (!lineIds.has(requiredLine)) errors.push(`missing television line "${requiredLine}"`);
}
if (seriesCount < 31) errors.push(`expected at least 31 television series, found ${seriesCount}`);

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(`Validated ${data.movies.length - seasonCount} movies and ${seasonCount} seasons from ${seriesCount} series across ${data.lines.length} universe lines.`);

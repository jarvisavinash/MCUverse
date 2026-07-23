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

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(`Validated ${data.movies.length} movies across ${data.lines.length} universe lines.`);

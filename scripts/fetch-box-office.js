const fs = require("node:fs");
const path = require("node:path");
const axios = require("axios");
require("dotenv").config();

const moviesPath = path.join(__dirname, "../data/movies.json");
const data = JSON.parse(fs.readFileSync(moviesPath, "utf8"));
const token = process.env.TMDB_TOKEN;

if (!token) {
  console.error("Missing TMDB_TOKEN in .env.");
  process.exit(1);
}

const headers = { Authorization: `Bearer ${token}` };

function normalizeTitle(title) {
  return title
    .toLowerCase()
    .replace(/[:\-–—'’.,]/g, "")
    .replace(/&/g, "and")
    .replace(/\s+/g, "")
    .trim();
}

async function findMovie(movie) {
  if (!movie.releaseDate) return null;
  const year = movie.releaseDate.slice(0, 4);
  const response = await axios.get("https://api.themoviedb.org/3/search/movie", {
    headers,
    params: { query: movie.title, year },
  });
  let results = response.data.results || [];
  if (!results.length) {
    const fallback = await axios.get("https://api.themoviedb.org/3/search/movie", {
      headers,
      params: { query: movie.title },
    });
    results = fallback.data.results || [];
  }
  const wanted = normalizeTitle(movie.title);
  return results.find((result) => {
    const resultYear = (result.release_date || "").slice(0, 4);
    return normalizeTitle(result.title || "") === wanted && resultYear === year;
  }) || results.find((result) => normalizeTitle(result.title || "") === wanted) || null;
}

async function fetchRevenue(movie) {
  const match = await findMovie(movie);
  if (!match) return { tmdbId: null, revenue: null };
  const response = await axios.get(`https://api.themoviedb.org/3/movie/${match.id}`, { headers });
  const revenue = Number(response.data.revenue);
  return {
    tmdbId: match.id,
    revenue: Number.isFinite(revenue) && revenue > 0 ? revenue : null,
  };
}

(async () => {
  let found = 0;
  let unavailable = 0;

  for (const movie of data.movies) {
    if (movie.type === "series" || !movie.releaseDate || movie.status === "upcoming") {
      movie.worldwideBoxOffice = null;
      unavailable++;
      continue;
    }
    const previousRevenue = movie.worldwideBoxOffice;
    try {
      const result = await fetchRevenue(movie);
      if (result.tmdbId) movie.tmdbId = result.tmdbId;
      movie.worldwideBoxOffice = result.revenue || previousRevenue || null;
      if (movie.worldwideBoxOffice) found++;
      else unavailable++;
      console.log(`${movie.worldwideBoxOffice ? "✔" : "○"} ${movie.title}`);
    } catch (error) {
      movie.worldwideBoxOffice = previousRevenue || null;
      if (movie.worldwideBoxOffice) found++;
      else unavailable++;
      console.log(`! ${movie.title}: ${error.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }

  data.meta.boxOfficeSource = "TMDB revenue with The Numbers fallback";
  data.meta.boxOfficeLastUpdated = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(moviesPath, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Worldwide box office found: ${found}; unavailable/upcoming: ${unavailable}.`);
})();

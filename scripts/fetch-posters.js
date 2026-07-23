const fs = require("fs");
const path = require("path");
const axios = require("axios");
require("dotenv").config();

const MOVIES_FILE = path.join(__dirname, "../data/movies.json");
const IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

// Re-fetch everything, even entries that already have a poster:
//   node scripts/fetch-posters.js --force
const FORCE = process.argv.includes("--force");

const json = JSON.parse(fs.readFileSync(MOVIES_FILE, "utf8"));

let movies;
if (Array.isArray(json)) {
  movies = json;
} else if (Array.isArray(json.movies)) {
  movies = json.movies;
} else if (Array.isArray(json.data)) {
  movies = json.data;
} else {
  throw new Error("Couldn't find movie array inside movies.json");
}

if (!process.env.TMDB_TOKEN) {
  console.error(
    "Missing TMDB_TOKEN. Copy .env.example to .env and add your free TMDB API Read Access Token:\n" +
      "https://www.themoviedb.org/settings/api"
  );
  process.exit(1);
}

function normalizeTitle(title) {
  return title
    .toLowerCase()
    .replace(/[:\-–—']/g, "")
    .replace(/&/g, "and")
    .replace(/\s+/g, "")
    .trim();
}

// TMDB's /search/movie and /search/tv both return `poster_path` in the
// same shape, so one function covers movies and any future TV entries.
async function searchTmdb({ title, year, isSeries }) {
  const endpoint = isSeries ? "tv" : "movie";
  const yearParam = isSeries ? "first_air_date_year" : "year";

  async function attempt(withYear) {
    const params = { query: title };
    if (withYear && year) params[yearParam] = year;
    const res = await axios.get(`https://api.themoviedb.org/3/search/${endpoint}`, {
      params,
      headers: { Authorization: `Bearer ${process.env.TMDB_TOKEN}` },
    });
    return res.data.results;
  }

  try {
    let results = await attempt(true);
    // Year-filtered search sometimes comes up empty if TMDB's date is off
    // by a year (festival vs. wide release, etc) — fall back once, unfiltered.
if (!results.length && year) {
  results = await attempt(false);
}

if (!results.length) {
  return null;
}

const wantedTitle = normalizeTitle(title);

// 1. Exact title + exact year
let match = results.find((movie) => {
  const tmdbTitle = normalizeTitle(movie.title || movie.name || "");
  const tmdbYear = (movie.release_date || movie.first_air_date || "").slice(0, 4);

  return tmdbTitle === wantedTitle && tmdbYear === year;
});

if (match) {
  return match.poster_path;
}

// 2. Exact title only
match = results.find((movie) => {
  const tmdbTitle = normalizeTitle(movie.title || movie.name || "");
  return tmdbTitle === wantedTitle;
});

if (match) {
  return match.poster_path;
}

// 3. Same release year
match = results.find((movie) => {
  const tmdbYear = (movie.release_date || movie.first_air_date || "").slice(0, 4);
  return tmdbYear === year;
});

if (match) {
  return match.poster_path;
}

// 4. Fallback
return results[0].poster_path;
  } catch (err) {
    console.log("  ! request failed:", title, "-", err.message);
    return null;
  }
}

(async () => {
  let matched = 0,
    skippedExisting = 0,
    skippedUndated = 0,
    notFound = 0;

  for (const movie of movies) {
    if (movie.poster && !FORCE) {
      skippedExisting++;
      continue;
    }

    // No confirmed release date (shelved / TBA projects like an
    // announced-but-undated reboot) — don't guess. Searching without a year
    // is exactly what caused wrong matches before (e.g. an unreleased "Blade"
    // grabbing the 1998 film's poster).
    if (!movie.releaseDate) {
      movie.poster = "";
      skippedUndated++;
      console.log("○ skipped (no release date):", movie.title);
      continue;
    }

    const year = movie.releaseDate.slice(0, 4);
    const isSeries = movie.type === "series";
    const previousPoster = movie.poster || "";

    console.log("Searching:", movie.title, `(${year})`);
    const poster = await searchTmdb({ title: movie.title, year, isSeries });

    if (poster) {
      movie.poster = poster;
      matched++;
      console.log("  ✔ matched");
    } else if (previousPoster) {
      // --force re-search came up empty; keep the poster that already
      // worked rather than blanking a good entry over a flaky lookup.
      notFound++;
      console.log("  ✘ no match this time — keeping existing poster");
    } else {
      movie.poster = "";
      notFound++;
      console.log("  ✘ no match found");
    }

    await new Promise((r) => setTimeout(r, 250));
  }

  fs.writeFileSync(MOVIES_FILE, JSON.stringify(json, null, 2) + "\n");

  console.log("\nDone.");
  console.log(`  matched:            ${matched}`);
  console.log(`  skipped (had one):  ${skippedExisting}`);
  console.log(`  skipped (no date):  ${skippedUndated}`);
  console.log(`  not found:          ${notFound}`);
  if (skippedExisting && !FORCE) {
    console.log("\nRun with --force to re-fetch everything, including entries that already have a poster.");
  }
})();

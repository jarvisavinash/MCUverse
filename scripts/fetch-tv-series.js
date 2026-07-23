const fs = require("node:fs");
const path = require("node:path");
const axios = require("axios");
require("dotenv").config();

const dataPath = path.join(__dirname, "../data/movies.json");
const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
const token = process.env.TMDB_TOKEN;

if (!token) {
  console.error("Missing TMDB_TOKEN in .env.");
  process.exit(1);
}

const headers = { Authorization: `Bearer ${token}` };
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

// Curated Marvel television. Search is followed by a details request so
// dates, posters, creators, season counts, and episode counts stay reproducible.
const seriesSeeds = [
  ["Agents of S.H.I.E.L.D.", "marvelTv"],
  ["Agent Carter", "marvelTv"],
  ["Daredevil", "marvelTv", 2015],
  ["Jessica Jones", "marvelTv"],
  ["Luke Cage", "marvelTv"],
  ["Iron Fist", "marvelTv"],
  ["The Defenders", "marvelTv", 2017],
  ["Inhumans", "marvelTv", 2017],
  ["The Punisher", "marvelTv", 2017],
  ["Runaways", "marvelTv", 2017],
  ["Cloak & Dagger", "marvelTv"],
  ["Helstrom", "marvelTv"],
  ["WandaVision", "disneyPlus"],
  ["The Falcon and the Winter Soldier", "disneyPlus"],
  ["Loki", "disneyPlus", 2021],
  ["What If...?", "disneyPlus", 2021],
  ["Hawkeye", "disneyPlus", 2021],
  ["Moon Knight", "disneyPlus"],
  ["Ms. Marvel", "disneyPlus"],
  ["I Am Groot", "disneyPlus"],
  ["She-Hulk: Attorney at Law", "disneyPlus"],
  ["Secret Invasion", "disneyPlus"],
  ["Echo", "disneyPlus", 2024],
  ["X-Men '97", "disneyPlus"],
  ["Agatha All Along", "disneyPlus"],
  ["Your Friendly Neighborhood Spider-Man", "disneyPlus"],
  ["Daredevil: Born Again", "disneyPlus"],
  ["Ironheart", "disneyPlus"],
  ["Eyes of Wakanda", "disneyPlus"],
  ["Marvel Zombies", "disneyPlus"],
  ["Wonder Man", "disneyPlus"]
];

// Story placement is only overridden where release order is materially wrong
// or Marvel's official chronology places a season beside a specific film.
const storyYears = {
  "Agent Carter": [1946, 1947],
  "I Am Groot": [2014.55, 2014.6],
  "Daredevil": [2015.1, 2016.1, 2017.5],
  "Jessica Jones": [2015.2, 2017.2, 2018.2],
  "Luke Cage": [2016.2, 2017.1],
  "Iron Fist": [2016.3, 2017.3],
  "The Defenders": [2016.4],
  "The Punisher": [2016.8, 2017.7],
  "Eyes of Wakanda": [1941.5]
};

// Only direct story handoffs or explicit character/event links are connected
// to a film on the Sacred Timeline. Being MCU-branded alone is not enough.
const sacredTimelineTargets = {
  "Agent Carter": { 1: "captain-america-the-first-avenger" },
  "Agents of S.H.I.E.L.D.": { 1: "the-avengers" },
  "Daredevil": { 3: "spider-man-no-way-home" },
  "I Am Groot": { 1: "guardians-of-the-galaxy-vol-2" },
  "WandaVision": { 1: "doctor-strange-in-the-multiverse-of-madness" },
  "The Falcon and the Winter Soldier": { 1: "avengers-endgame" },
  "Loki": { 1: "avengers-endgame" },
  "Hawkeye": { 1: "avengers-endgame" },
  "Ms. Marvel": { 1: "the-marvels" },
  "She-Hulk: Attorney at Law": { 1: "the-incredible-hulk" },
  "Secret Invasion": { 1: "the-marvels" },
  "Ironheart": { 1: "black-panther-wakanda-forever" },
  "Eyes of Wakanda": { 1: "black-panther" }
};

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalize(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function certification(details) {
  const us = details.content_ratings?.results?.find((entry) => entry.iso_3166_1 === "US");
  return us?.rating || "TV";
}

async function findSeries(title, preferredYear) {
  const response = await axios.get("https://api.themoviedb.org/3/search/tv", {
    headers,
    params: {
      query: title,
      ...(preferredYear ? { first_air_date_year: preferredYear } : {})
    }
  });
  const results = response.data.results || [];
  const wanted = normalize(title);
  return results.find((result) => normalize(result.name || "") === wanted) || results[0] || null;
}

async function fetchSeries(seed) {
  const [requestedTitle, line, preferredYear] = seed;
  const match = await findSeries(requestedTitle, preferredYear);
  if (!match) throw new Error(`No TMDB match for ${requestedTitle}`);

  const response = await axios.get(`https://api.themoviedb.org/3/tv/${match.id}`, {
    headers,
    params: { append_to_response: "content_ratings" }
  });
  const details = response.data;
  const today = new Date().toISOString().slice(0, 10);
  const creators = (details.created_by || []).map((creator) => creator.name);
  const runtime = (details.episode_run_time || []).find((minutes) => minutes > 0) || null;
  const seasons = (details.seasons || []).filter((season) => season.season_number > 0);

  return seasons.map((season) => {
    const seasonNumber = season.season_number;
    const releaseDate = season.air_date || (seasonNumber === 1 ? details.first_air_date : null);
    const storyYear = storyYears[requestedTitle]?.[seasonNumber - 1];
    return {
      id: `series-${slugify(requestedTitle)}-season-${seasonNumber}`,
      title: `${details.name || requestedTitle} — Season ${seasonNumber}`,
      seriesTitle: details.name || requestedTitle,
      type: "series",
      line,
      saga: line === "disneyPlus" ? "Multiverse Saga" : "Marvel Television",
      seasonNumber,
      releaseDate,
      ...(Number.isFinite(storyYear) ? { inUniverseYear: storyYear } : {}),
      creator: creators.join(", ") || "Marvel Television",
      director: creators.join(", ") || "Marvel Television",
      runtimeMinutes: runtime,
      seasons: details.number_of_seasons || seasons.length,
      episodes: season.episode_count || null,
      rating: certification(details),
      status: !releaseDate || releaseDate > today ? "upcoming" : "released",
      synopsis: season.overview || details.overview || `${requestedTitle} expands Marvel's television universe.`,
      poster: season.poster_path || details.poster_path || "",
      worldwideBoxOffice: null,
      tmdbId: details.id
    };
  });
}

(async () => {
  const fetched = [];
  for (const seed of seriesSeeds) {
    try {
      const seasons = await fetchSeries(seed);
      fetched.push(...seasons);
      console.log(`✔ ${seasons[0]?.title || seed[0]} (${seasons.length} season${seasons.length === 1 ? "" : "s"})`);
    } catch (error) {
      console.error(`✘ ${seed[0]}: ${error.message}`);
    }
    await delay(140);
  }

  if (!fetched.length || new Set(fetched.map((entry) => entry.tmdbId)).size !== seriesSeeds.length) {
    throw new Error("One or more curated series failed; data file was not changed.");
  }

  data.movies = [
    ...data.movies.filter((entry) => entry.type !== "series"),
    ...fetched
  ];
  data.timelineConnections = fetched.flatMap((entry) => {
    const requestedTitle = seriesSeeds.find((seed) => slugify(seed[0]) === entry.id.replace(/^series-/, "").replace(/-season-\d+$/, ""))?.[0];
    const target = requestedTitle && sacredTimelineTargets[requestedTitle]?.[entry.seasonNumber];
    if (!target) return [];
    return [{
      from: entry.id,
      to: target,
      label: `${entry.title} Season ${entry.seasonNumber} connects to the Sacred Timeline`,
      kind: "sacred-timeline"
    }];
  });
  data.meta.lastUpdated = new Date().toISOString().slice(0, 10);
  data.meta.tvSource = "TMDB TV API";
  data.meta.tvLastUpdated = data.meta.lastUpdated;
  fs.writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Added ${fetched.length} television seasons and ${data.timelineConnections.length} Sacred Timeline connections.`);
})();

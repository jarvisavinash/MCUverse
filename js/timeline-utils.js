(function exposeTimelineUtils(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MCUUtils = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createTimelineUtils() {
  const INFINITY_STONES = {
    space: {
      name: "Space Stone",
      artifact: "The Tesseract",
      color: "#2e86ff",
      description: "Follow the Tesseract from Project Rebirth to Thanos and the Time Heist.",
      movieIds: [
        "captain-america-the-first-avenger",
        "captain-marvel",
        "the-avengers",
        "avengers-infinity-war",
        "avengers-endgame",
        "series-loki-season-1",
      ],
    },
    mind: {
      name: "Mind Stone",
      artifact: "Loki's Scepter",
      color: "#ffd84a",
      description: "Trace the stone inside Loki's scepter, Ultron, Vision, and Wanda's memories.",
      movieIds: [
        "the-avengers",
        "captain-america-the-winter-soldier",
        "avengers-age-of-ultron",
        "captain-america-civil-war",
        "avengers-infinity-war",
        "avengers-endgame",
        "series-wandavision-season-1",
      ],
    },
    reality: {
      name: "Reality Stone",
      artifact: "The Aether",
      color: "#e0313b",
      description: "Track the Aether from the Dark Elves to Knowhere and the Time Heist.",
      movieIds: [
        "thor-the-dark-world",
        "avengers-infinity-war",
        "avengers-endgame",
      ],
    },
    power: {
      name: "Power Stone",
      artifact: "The Orb",
      color: "#9b5cff",
      description: "Follow the Orb from Morag to Xandar, Thanos, and the final battle.",
      movieIds: [
        "guardians-of-the-galaxy",
        "avengers-infinity-war",
        "avengers-endgame",
      ],
    },
    time: {
      name: "Time Stone",
      artifact: "The Eye of Agamotto",
      color: "#24d66f",
      description: "Trace the Eye of Agamotto through Dormammu, Titan, and the restored universe.",
      movieIds: [
        "doctor-strange",
        "avengers-infinity-war",
        "avengers-endgame",
      ],
    },
    soul: {
      name: "Soul Stone",
      artifact: "Vormir",
      color: "#ff9f32",
      description: "Follow the hidden stone from Vormir through the Snap and the Time Heist.",
      movieIds: [
        "avengers-infinity-war",
        "avengers-endgame",
      ],
    },
  };

  function yearFraction(dateStr) {
    if (!dateStr) return null;
    const date = new Date(`${dateStr}T00:00:00`);
    const year = date.getFullYear();
    const start = new Date(year, 0, 1).getTime();
    const end = new Date(year + 1, 0, 1).getTime();
    return year + (date.getTime() - start) / (end - start);
  }

  function movieYearValue(movie, mode) {
    if (mode === "story" && typeof movie.inUniverseYear === "number") {
      return Number.isInteger(movie.inUniverseYear)
        ? movie.inUniverseYear + 0.5
        : movie.inUniverseYear;
    }
    return yearFraction(movie.releaseDate);
  }

  function routeMatches(movie, route) {
    if (!route) return true;
    const timelineLines = {
      "marvel-television": "marvelTv",
      "marvel-on-disney-plus": "disneyPlus",
    };
    if (timelineLines[route]) return movie.line === timelineLines[route];

    const text = `${movie.id} ${movie.title} ${movie.synopsis || ""}`.toLowerCase();
    const terms = {
      "spider-man": ["spider-man", "spider man", "peter parker", "miles morales"],
      wolverine: ["wolverine", "logan"],
      deadpool: ["deadpool", "wade wilson"],
      avengers: ["avengers", "infinity war", "endgame", "doomsday", "secret wars"],
    };
    return (terms[route] || [route]).some((term) => text.includes(term));
  }

  function formatMoney(value) {
    if (!Number.isFinite(value) || value <= 0) return "NA";
    if (value >= 1_000_000_000) {
      return `$${(value / 1_000_000_000).toFixed(value >= 10_000_000_000 ? 1 : 2).replace(/\.?0+$/, "")}B`;
    }
    if (value >= 1_000_000) {
      return `$${(value / 1_000_000).toFixed(value >= 100_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
    }
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(value);
  }

  return { yearFraction, movieYearValue, routeMatches, formatMoney, INFINITY_STONES };
});

const test = require("node:test");
const assert = require("node:assert/strict");
const { yearFraction, movieYearValue, routeMatches, formatMoney, INFINITY_STONES } = require("../js/timeline-utils");
const timelineData = require("../data/movies.json");

test("story mode uses an explicit in-universe year", () => {
  const movie = { releaseDate: "2011-07-22", inUniverseYear: 1942 };
  assert.equal(movieYearValue(movie, "story"), 1942.5);
  assert.ok(movieYearValue(movie, "release") > 2011);
});

test("story mode preserves fractional season placement", () => {
  assert.equal(movieYearValue({ releaseDate: "2022-01-01", inUniverseYear: 2014.55 }, "story"), 2014.55);
});

test("undated movies remain outside the timeline", () => {
  assert.equal(movieYearValue({ releaseDate: null }, "release"), null);
});

test("release dates retain their order within a year", () => {
  assert.ok(yearFraction("2026-01-01") < yearFraction("2026-12-31"));
});

test("character routes match titles and synopsis aliases", () => {
  assert.equal(routeMatches({ id: "logan", title: "Logan", synopsis: "" }, "wolverine"), true);
  assert.equal(routeMatches({ id: "iron-man", title: "Iron Man", synopsis: "" }, "wolverine"), false);
  assert.equal(routeMatches({ id: "spider-verse", title: "Into the Spider-Verse", synopsis: "Miles Morales begins his journey." }, "spider-man"), true);
});

test("studio routes match their respective television timeline", () => {
  assert.equal(routeMatches({ line: "marvelTv" }, "marvel-television"), true);
  assert.equal(routeMatches({ line: "disneyPlus" }, "marvel-television"), false);
  assert.equal(routeMatches({ line: "disneyPlus" }, "marvel-on-disney-plus"), true);
  assert.equal(routeMatches({ line: "mcu" }, "marvel-on-disney-plus"), false);
});

test("every Infinity Stone appearance maps to an existing title", () => {
  const movieIds = new Set(timelineData.movies.map((movie) => movie.id));
  assert.deepEqual(Object.keys(INFINITY_STONES), ["space", "mind", "reality", "power", "time", "soul"]);
  Object.values(INFINITY_STONES).forEach((stone) => {
    assert.ok(stone.movieIds.length >= 2);
    stone.movieIds.forEach((id) => assert.ok(movieIds.has(id), `${stone.name} references missing title ${id}`));
  });
});

test("worldwide box office values use compact dollar formatting", () => {
  assert.equal(formatMoney(2_799_439_100), "$2.8B");
  assert.equal(formatMoney(584_877_827), "$585M");
  assert.equal(formatMoney(null), "NA");
  assert.equal(formatMoney(0), "NA");
});

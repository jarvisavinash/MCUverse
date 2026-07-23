# Marvel Multiverse Timeline

An interactive timeline of Marvel movies and television — including Marvel Television and Disney+ series — drawn as a **transit map**. Each franchise or television family is a colored line, each title is a station, and confirmed multiverse crossovers visually connect their timelines.

No build step, no framework, no backend. It's plain HTML/CSS/JS and one JSON file, so it deploys to GitHub Pages as-is.

## Features

- **Metro-map timeline** — eight movie and television lines, positioned chronologically and horizontally scrollable.
- **Merge connectors** — curved lines show exactly where the X-Men universe and Sony's Spider-Man universe fold into the MCU, plus a dashed line for the Venom/No Way Home post-credits tease.
- **Two timeline modes** — *Release order* (when it came out) vs. *Story chronology* (when it's set — Captain America: The First Avenger jumps to 1942, X-Men: First Class to 1962, etc).
- **Filters** — toggle any line on/off via the legend chips.
- **Search** — filters and auto-scrolls to matching titles.
- **Detail panel** — click any station for movie or series metadata, including creators, seasons, episodes, runtime, rating, and synopsis.
- **Quick routes and advanced search** — trace major characters or events and search by title, year, director, saga, phase, universe, or studio.
- **Shareable views** — chronology, line filters, crossover mode, routes, and search are stored in the URL.
- **One responsive map** — phones retain the complete desktop transit map with automatic fit, one-finger panning, and two-finger zoom.
- **Map-style zoom** — pinch on a trackpad or use the fixed zoom controls to inspect, reset, or fit the complete timeline.
- **Accessible details** — keyboard-friendly routes, focus-managed movie details, and previous/next navigation.

## File structure

```
MCUverse/
├── index.html          # page structure
├── css/style.css        # all styling (dark "transit map" theme)
├── js/app.js             # rendering + interaction logic
├── js/timeline-utils.js  # reusable chronology and route helpers
├── data/movies.json     # ⭐ all movie and series data lives here
├── tests/               # data validation and timeline behavior tests
└── README.md
```

## Running it locally

Browsers block `fetch()` on files opened directly from disk (`file://`), so serve the folder with any static server:

```bash
cd MCUverse
python3 -m http.server 8000
# then open http://localhost:8000
```

or, with Node installed:

```bash
npx serve .
```

## Deploying to GitHub Pages

1. Create a new GitHub repo and push this folder:
   ```bash
   cd MCUverse
   git init
   git add .
   git commit -m "Initial commit: Marvel multiverse timeline"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. On GitHub, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`, branch `main`, folder `/ (root)`.
4. Save. GitHub will give you a URL like `https://<your-username>.github.io/<your-repo>/` within a minute or two.

No other configuration is needed — there's no build step to wire up.

## Editing the data

Everything renders from `data/movies.json`. To add a movie, add an object to the `movies` array:

```json
{
  "id": "some-unique-kebab-case-id",
  "title": "Movie Title",
  "line": "mcu",
  "releaseDate": "2028-05-05",
  "director": "Director Name",
  "runtimeMinutes": 130,
  "rating": "PG-13",
  "status": "released",
  "synopsis": "One or two sentences."
}
```

Field notes:

| Field | Notes |
|---|---|
| `line` | Must match one of the `id`s in the top-level `lines` array (`mcu`, `xmen`, `spiderSony`, `spiderVerse`, `sonyVillains`, `classic`). |
| `releaseDate` | `YYYY-MM-DD`. Set to `null` for shelved/undated projects; undated entries stay out of the timeline. |
| `status` | `"released"`, `"upcoming"`, or `"shelved"`. Upcoming films render as hollow/dashed stations. |
| `inUniverseYear` | Optional. Only set this for films whose story is set well before/after their release (period pieces, flashbacks). It drives the "Story chronology" view. |
| `joinsFrom` | Optional array of line `id`s. Add this to a movie to draw a merge connector from that line's last entry into this one (this is how Homecoming and Deadpool & Wolverine work — copy that pattern for future crossovers). |
| `phase` / `saga` | Optional, mostly used for MCU entries. |
| `worldwideBoxOffice` | Worldwide theatrical gross in raw USD (for example `584877827`). Use `null` only for upcoming or undated projects. |

Television entries use `"type": "series"` plus `seriesTitle`, `seasonNumber`, `creator`, and `episodes`. Each season is a separate station. Run `npm run fetch-tv-series` to refresh the curated season dataset from TMDB and rebuild its Sacred Timeline connections.

Run `npm test` for behavior checks and `npm run validate` to verify movie data and JavaScript syntax.

## A note on accuracy

Release dates for anything beyond *Avengers: Doomsday* / *Spider-Man: Brand New Day* (and the shelved-*Blade* status) reflect the most recent public reporting as of **July 22, 2026**, but Marvel's release calendar changes constantly — double-check before treating any upcoming date as final.

## Disclaimer

This is an unofficial, fan-made reference project for personal/educational use. Marvel, the MCU, X-Men, and Spider-Man are trademarks of Marvel Studios, The Walt Disney Company, 20th Century Studios, and Sony Pictures. This project is not affiliated with, endorsed by, or sponsored by any of them, and contains no copyrighted images, artwork, or text reproduced from any source — all descriptions are original summaries.

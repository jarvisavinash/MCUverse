const fs = require("fs");
const path = require("path");
const axios = require("axios");
require("dotenv").config();

const MOVIES_FILE = path.join(__dirname, "../data/movies.json");
const IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

const json = JSON.parse(fs.readFileSync(MOVIES_FILE, "utf8"));

// Automatically detect where the movie array is
let movies;

if (Array.isArray(json)) {
    movies = json;
} else if (Array.isArray(json.movies)) {
    movies = json.movies;
} else if (Array.isArray(json.data)) {
    movies = json.data;
} else {
    throw new Error(
        "Couldn't find movie array inside movies.json"
    );
}

async function searchMovie(title, year) {

    try {

        const response = await axios.get(
            "https://api.themoviedb.org/3/search/movie",
            {
                params: {
                    query: title,
                    year
                },
                headers: {
                    Authorization: `Bearer ${process.env.TMDB_TOKEN}`
                }
            }
        );

        if (!response.data.results.length)
            return null;

        return response.data.results[0].poster_path;

    } catch (err) {

        console.log("Failed:", title);

        return null;

    }

}

(async () => {

    for (const movie of movies) {

        console.log("Searching:", movie.title);

        const poster = await searchMovie(
            movie.title,
            movie.releaseYear || movie.year || ""
        );

        if (poster) {

            movie.poster = poster;

            console.log("✔", movie.title);

        } else {

            movie.poster = "";

            console.log("✘", movie.title);

        }

        await new Promise(r => setTimeout(r, 250));

    }

    fs.writeFileSync(
        MOVIES_FILE,
        JSON.stringify(json, null, 2)
    );

    console.log("Done!");

})();
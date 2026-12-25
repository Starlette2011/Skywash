# Skywash

A watercolor air quality forecast that helps you find a cleaner hour to go outside. Built for GenHacks (Healthcare & Environmental).

## Run it
    python3 -m http.server 8765
Open http://localhost:8765. It starts on labelled sample data; search a city for a live forecast.

## Test
    node --test tests/*.test.js
    npm i playwright && npx playwright install chromium
    node tools/e2e.js      # with the server running
    node tools/record.js   # re-records the demo; needs ffmpeg

## Files
| File | What it does |
|---|---|
| logic.js | AQI bands, window finder, parsing, diary, calendar |
| puff.js | Intent classifier, replies, cloud drawing |
| paint.js | Watercolor canvas |
| app.js | Sky, planner, compare, diary, Puff window |
| features.js | Five days, routine, WHO check, purifier, family card, display options |
| sw.js | Offline cache |

## Publish
Put these files in a public GitHub repository and turn on GitHub Pages for a live link. No keys or server needed. Open-Meteo's free service is for non-commercial use.

## Credits and disclosure
Data: [Open-Meteo](https://open-meteo.com/), CAMS ENSEMBLE. Fonts: see `fonts/OFL-*.txt`. Generated with Claude (Anthropic). Not medical advice.

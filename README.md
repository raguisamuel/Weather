# Weather

A simple weather app for Alexandria, Egypt (and any other city you add), built for phones.

**Live app:** https://raguisamuel.github.io/Weather/

## Where the data comes from

Every number in the app comes from two sources, and nothing else:

- [Google Maps Platform Weather API](https://developers.google.com/maps/documentation/weather) — current conditions, 24 hours, 7 days
- [AccuWeather API](https://developer.accuweather.com/) — current conditions, 12 hours, 5 days

The app shows the average of the two where both have a value, lists each source's own temperature under "Right now", and says when one source is missing or out of date. If both are missing, it says so instead of guessing. Advice lines such as "Take an umbrella until 8 AM" are worked out from the rain chances the sources send.

## How it works

```
GitHub Action (every 30 min)            GitHub Pages (the app)
  scripts/fetch-weather.mjs  ──writes──▶  data/<city>.json  ──read by──▶  index.html + app.js
  uses the secret API keys                 no keys here
```

The API keys stay in GitHub Secrets and are only used by the Action. Google asks that its Weather API key is never put in a web page, so the page itself never sees a key.

## Setup (one time)

1. **Google key** — in [Google Cloud Console](https://console.cloud.google.com/), create a project, turn on **Weather API**, and create an API key. Restrict the key to the Weather API.
2. **AccuWeather key** — sign up at [developer.accuweather.com](https://developer.accuweather.com/), create an app on a Core Weather plan, and copy its key.
3. In this repo go to **Settings → Secrets and variables → Actions → New repository secret** and add:
   - `GOOGLE_WEATHER_KEY`
   - `ACCUWEATHER_KEY`
4. Go to **Actions → Update weather data → Run workflow** to fetch the first data.
5. **Settings → Pages**: Source = *Deploy from a branch*, Branch = `main`, folder `/ (root)`.

## Adding a city

Add a line to `cities.json` with an `id` (lowercase, no spaces), a `name`, and its `lat` / `lon`:

```json
{ "id": "cairo", "name": "Cairo, Egypt", "lat": 30.0444, "lon": 31.2357 }
```

The Action runs again on its own when `cities.json` changes. The first city in the list is the default.

## API usage

Each run makes 3 Google calls and 3 AccuWeather calls per city (plus one AccuWeather location lookup the first time). At every 30 minutes that is about 144 AccuWeather calls per city per day, so keep an eye on your AccuWeather plan's limit if you add cities. To run less often, change the `cron` line in `.github/workflows/update-weather.yml`.

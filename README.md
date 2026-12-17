# Weather

A simple weather app for Alexandria, Egypt, and any other city, built for phones.

**Live app:** https://raguisamuel.github.io/Weather/

## Where the data comes from

All weather data comes live from [Open-Meteo](https://open-meteo.com/), which serves forecasts from national weather services (such as ECMWF, DWD and NOAA). It is free for non-commercial use and needs no API key or account. Data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The app shows only what Open-Meteo sends. If it can't reach Open-Meteo, it says so instead of showing a guess. Advice lines such as "Take an umbrella until 8 AM" are worked out from the hourly rain chances.

## What it shows

- **Right now:** temperature, conditions, feels-like and wind. The header color follows the temperature, from blues when it's cold to reds when it's very hot, with faint drawings of the current weather.
- **Today:** morning, afternoon, evening and night, each with temperature, an icon and the chance of rain.
- **This week:** 7 days with low and high temperatures and the chance of rain.
- **Change location:** search any city in the world, or use your phone's location. Alexandria is the default, and your choice is saved on your phone.

## Files

- `index.html` — the page
- `style.css` — the look
- `app.js` — fetches the forecast from Open-Meteo and draws it

There is nothing to set up: GitHub Pages serves these files as they are.

// Fetches live weather for every city in cities.json from exactly two sources:
// Google Maps Platform Weather API and AccuWeather. Nothing is estimated or
// filled in here: a value the source did not send is stored as null.
//
// Keys come from environment variables (GitHub Actions secrets):
//   GOOGLE_WEATHER_KEY, ACCUWEATHER_KEY
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const GOOGLE_KEY = process.env.GOOGLE_WEATHER_KEY || '';
const ACCU_KEY = process.env.ACCUWEATHER_KEY || '';
const ROOT = new URL('..', import.meta.url);
const DATA_DIR = new URL('data/', ROOT);

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

// ---------- Google ----------
const G = 'https://weather.googleapis.com/v1';
const gq = (c, extra = '') =>
  `key=${encodeURIComponent(GOOGLE_KEY)}&location.latitude=${c.lat}&location.longitude=${c.lon}${extra}`;

async function google(c) {
  if (!GOOGLE_KEY) return { ok: false, error: 'GOOGLE_WEATHER_KEY is not set' };
  try {
    const [cur, hrs, days] = await Promise.all([
      getJson(`${G}/currentConditions:lookup?${gq(c)}`),
      getJson(`${G}/forecast/hours:lookup?${gq(c, '&hours=24&pageSize=24')}`),
      getJson(`${G}/forecast/days:lookup?${gq(c, '&days=7&pageSize=7')}`)
    ]);
    return {
      ok: true,
      current: {
        time: cur.currentTime ?? null,
        temp: num(cur.temperature?.degrees),
        feelsLike: num(cur.feelsLikeTemperature?.degrees),
        type: cur.weatherCondition?.type ?? null,
        text: cur.weatherCondition?.description?.text ?? null,
        isDay: cur.isDaytime ?? null,
        rainChance: num(cur.precipitation?.probability?.percent),
        humidity: num(cur.relativeHumidity),
        wind: num(cur.wind?.speed?.value),
        gust: num(cur.wind?.gust?.value)
      },
      hours: (hrs.forecastHours || []).map((h) => ({
        start: h.interval?.startTime ?? null,
        localHour: num(h.displayDateTime?.hours),
        temp: num(h.temperature?.degrees),
        type: h.weatherCondition?.type ?? null,
        text: h.weatherCondition?.description?.text ?? null,
        isDay: h.isDaytime ?? null,
        rainChance: num(h.precipitation?.probability?.percent),
        gust: num(h.wind?.gust?.value)
      })),
      days: (days.forecastDays || []).map((d) => {
        const dd = d.displayDate || {};
        const date = dd.year ? `${dd.year}-${String(dd.month).padStart(2, '0')}-${String(dd.day).padStart(2, '0')}` : null;
        const dayP = num(d.daytimeForecast?.precipitation?.probability?.percent);
        const nightP = num(d.nighttimeForecast?.precipitation?.probability?.percent);
        return {
          date,
          min: num(d.minTemperature?.degrees),
          max: num(d.maxTemperature?.degrees),
          type: d.daytimeForecast?.weatherCondition?.type ?? null,
          text: d.daytimeForecast?.weatherCondition?.description?.text ?? null,
          rainChance: dayP === null && nightP === null ? null : Math.max(dayP ?? 0, nightP ?? 0)
        };
      }),
      timeZone: hrs.timeZone?.id ?? days.timeZone?.id ?? null
    };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}

// ---------- AccuWeather ----------
const A = 'https://dataservice.accuweather.com';

async function accuGet(path) {
  // Documented auth is "Authorization: Bearer <key>"; older keys use ?apikey=.
  try {
    return await getJson(`${A}${path}`, { Authorization: `Bearer ${ACCU_KEY}` });
  } catch (e) {
    if (!/HTTP 401|HTTP 403/.test(String(e.message))) throw e;
    const sep = path.includes('?') ? '&' : '?';
    return getJson(`${A}${path}${sep}apikey=${encodeURIComponent(ACCU_KEY)}`);
  }
}

async function accuweather(c, cache) {
  if (!ACCU_KEY) return { ok: false, error: 'ACCUWEATHER_KEY is not set' };
  try {
    let key = c.accuKey || cache[c.id];
    if (!key) {
      const loc = await accuGet(`/locations/v1/cities/geoposition/search?q=${c.lat},${c.lon}`);
      key = loc?.Key;
      if (!key) throw new Error('No AccuWeather location found for these coordinates');
      cache[c.id] = key;
    }
    const [cur, hrs, days] = await Promise.all([
      accuGet(`/currentconditions/v1/${key}?details=true`),
      accuGet(`/forecasts/v1/hourly/12hour/${key}?metric=true&details=true`),
      accuGet(`/forecasts/v1/daily/5day/${key}?metric=true&details=true`)
    ]);
    const c0 = Array.isArray(cur) ? cur[0] || {} : {};
    return {
      ok: true,
      locationKey: key,
      current: {
        time: c0.LocalObservationDateTime ?? null,
        temp: num(c0.Temperature?.Metric?.Value),
        feelsLike: num(c0.RealFeelTemperature?.Metric?.Value),
        icon: num(c0.WeatherIcon),
        text: c0.WeatherText ?? null,
        isDay: c0.IsDayTime ?? null,
        humidity: num(c0.RelativeHumidity),
        wind: num(c0.Wind?.Speed?.Metric?.Value),
        gust: num(c0.WindGust?.Speed?.Metric?.Value)
      },
      hours: (Array.isArray(hrs) ? hrs : []).map((h) => ({
        start: h.DateTime ?? null,
        localHour: h.DateTime ? Number(h.DateTime.slice(11, 13)) : null,
        temp: num(h.Temperature?.Value),
        icon: num(h.WeatherIcon),
        text: h.IconPhrase ?? null,
        isDay: h.IsDaylight ?? null,
        rainChance: num(h.PrecipitationProbability),
        gust: num(h.WindGust?.Speed?.Value)
      })),
      days: (days?.DailyForecasts || []).map((d) => ({
        date: d.Date ? d.Date.slice(0, 10) : null,
        min: num(d.Temperature?.Minimum?.Value),
        max: num(d.Temperature?.Maximum?.Value),
        icon: num(d.Day?.Icon),
        text: d.Day?.IconPhrase ?? null,
        rainChance: d.Day?.PrecipitationProbability == null && d.Night?.PrecipitationProbability == null
          ? null
          : Math.max(d.Day?.PrecipitationProbability ?? 0, d.Night?.PrecipitationProbability ?? 0)
      }))
    };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}

// ---------- main ----------
if (!GOOGLE_KEY && !ACCU_KEY) {
  console.log('No API keys yet. Add GOOGLE_WEATHER_KEY and ACCUWEATHER_KEY in Settings → Secrets and variables → Actions.');
  process.exit(0);
}
const cities = JSON.parse(await readFile(new URL('cities.json', ROOT), 'utf8'));
await mkdir(DATA_DIR, { recursive: true });
let cache = {};
try { cache = JSON.parse(await readFile(new URL('accu-keys.json', DATA_DIR), 'utf8')); } catch {}

let anyOk = false;
for (const c of cities) {
  const now = new Date().toISOString();
  let prev = {};
  try { prev = JSON.parse(await readFile(new URL(`${c.id}.json`, DATA_DIR), 'utf8')); } catch {}
  let [g, a] = await Promise.all([google(c), accuweather(c, cache)]);
  anyOk = anyOk || g.ok || a.ok;
  console.log(`${c.name}: Google ${g.ok ? 'ok' : 'FAILED (' + g.error + ')'} · AccuWeather ${a.ok ? 'ok' : 'FAILED (' + a.error + ')'}`);
  // A failed source keeps its last real data, marked stale with its own time,
  // so the app can say how old it is instead of showing nothing or guessing.
  const keep = (fresh, old) => fresh.ok ? { ...fresh, fetchedAt: now }
    : old?.ok ? { ...old, stale: true, lastError: fresh.error } : fresh;
  g = keep(g, prev.google);
  a = keep(a, prev.accuweather);
  const out = { city: { id: c.id, name: c.name, lat: c.lat, lon: c.lon }, fetchedAt: now, google: g, accuweather: a };
  await writeFile(new URL(`${c.id}.json`, DATA_DIR), JSON.stringify(out, null, 2) + '\n');
}
await writeFile(new URL('accu-keys.json', DATA_DIR), JSON.stringify(cache, null, 2) + '\n');
if (!anyOk) { console.error('Both sources failed for every city.'); process.exitCode = 1; }

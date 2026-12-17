// Weather app. Every number on screen comes live from Open-Meteo
// (https://open-meteo.com), which serves forecasts from national weather
// services. Nothing is estimated here: if a value is missing, the app shows
// nothing for it rather than a guess.
(() => {
  'use strict';

  const API = 'https://api.open-meteo.com/v1/forecast';
  const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
  const DEFAULT = { name: 'Alexandria, Egypt', lat: 31.2001, lon: 29.9187 };
  const STORE = 'weather.place';
  const RECENT = 'weather.recent';
  const REFRESH_MIN = 15;
  const $ = (id) => document.getElementById(id);

  // ---------- helpers ----------
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const avg = (xs) => { const v = xs.filter((x) => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const deg = (x) => (x === null ? '–' : `${Math.round(x)}°`);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hourLabel = (h) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);
  const localHour = (t) => Number(String(t).slice(11, 13));
  const clock = (t) => { const h = localHour(t), m = String(t).slice(14, 16); return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; };
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  // ---------- WMO weather codes → words and 5 icon kinds ----------
  const WMO = {
    0: ['Clear sky', 'sun'], 1: ['Mainly clear', 'sun'], 2: ['Partly cloudy', 'partly'], 3: ['Overcast', 'cloud'],
    45: ['Fog', 'cloud'], 48: ['Rime fog', 'cloud'],
    51: ['Light drizzle', 'light'], 53: ['Drizzle', 'light'], 55: ['Heavy drizzle', 'light'],
    56: ['Freezing drizzle', 'light'], 57: ['Freezing drizzle', 'light'],
    61: ['Light rain', 'light'], 63: ['Rain', 'showers'], 65: ['Heavy rain', 'showers'],
    66: ['Freezing rain', 'showers'], 67: ['Freezing rain', 'showers'],
    71: ['Light snow', 'showers'], 73: ['Snow', 'showers'], 75: ['Heavy snow', 'showers'], 77: ['Snow grains', 'showers'],
    80: ['Light showers', 'light'], 81: ['Showers', 'showers'], 82: ['Heavy showers', 'showers'],
    85: ['Snow showers', 'showers'], 86: ['Snow showers', 'showers'],
    95: ['Thunderstorm', 'showers'], 96: ['Thunderstorm, hail', 'showers'], 97: ['Heavy thunderstorm', 'showers'], 99: ['Thunderstorm, hail', 'showers']
  };
  const RANK = { sun: 0, partly: 1, cloud: 2, light: 3, showers: 4 };
  const word = (c) => (WMO[c] ? WMO[c][0] : null);
  // At night a clear sky shows a moon instead of a sun.
  const kind = (c, isDay = 1) => {
    const k = WMO[c] ? WMO[c][1] : null;
    if (isDay === 0 && k === 'sun') return 'moon';
    if (isDay === 0 && k === 'partly') return 'moonPartly';
    return k;
  };
  const rainChip = (p) => p === null ? '' : p >= 50 ? '<span class="chip likely">Rain likely</span>'
    : p >= 20 ? '<span class="chip maybe">Maybe rain</span>' : '<span class="chip dry">Dry</span>';

  // ---------- temperature → colors ----------
  const SCALE = [
    [35, '#A3271F', '#FBE7E2'], [30, '#B4461F', '#FCECE3'], [25, '#A85A14', '#FBF1E3'],
    [19, '#0E6E73', '#F6F0E6'], [14, '#1D6684', '#EDF3F4'], [7, '#2A5C9C', '#EAF0F8'], [-99, '#273F86', '#E6ECF8']
  ];
  function applyTheme(t) {
    const [, hero, bg] = t === null ? SCALE[3] : SCALE.find((row) => t >= row[0]);
    document.documentElement.style.setProperty('--hero', hero);
    document.documentElement.style.setProperty('--bg', bg);
    document.querySelector('meta[name="theme-color"]').setAttribute('content', hero);
  }

  // ---------- icons & background art ----------
  const CLOUD_FRONT = '<path d="M17 41h20a8 8 0 0 0 0-16 11 11 0 0 0-21 3.5A6.3 6.3 0 0 0 17 41z" fill="#FFF" stroke="#8A97A6" stroke-width="2"/>';
  const ICON = {
    sun: '<svg viewBox="0 0 48 48" role="img" aria-label="Clear"><g stroke="#E8A020" stroke-width="3" stroke-linecap="round"><path d="M24 4v5M24 39v5M4 24h5M39 24h5M9.9 9.9l3.5 3.5M34.6 34.6l3.5 3.5M9.9 38.1l3.5-3.5M34.6 13.4l3.5-3.5"/></g><circle cx="24" cy="24" r="9" fill="#F5B83D"/></svg>',
    moon: '<svg viewBox="0 0 48 48" role="img" aria-label="Clear night"><path d="M30 8a16 16 0 1 0 10 26A13 13 0 0 1 30 8z" fill="#8E9CC9"/></svg>',
    partly: `<svg viewBox="0 0 48 48" role="img" aria-label="Partly cloudy"><g stroke="#E8A020" stroke-width="2.5" stroke-linecap="round"><path d="M18 3v4M5 16h4M8.8 6.8l2.8 2.8M27.2 6.8l-2.8 2.8"/></g><circle cx="18" cy="17" r="8" fill="#F5B83D"/>${CLOUD_FRONT}</svg>`,
    moonPartly: `<svg viewBox="0 0 48 48" role="img" aria-label="Partly cloudy night"><path d="M20 4a12 12 0 1 0 9 19A10 10 0 0 1 20 4z" fill="#8E9CC9"/>${CLOUD_FRONT}</svg>`,
    cloud: '<svg viewBox="0 0 48 48" role="img" aria-label="Cloudy"><path d="M20 26h16a6.5 6.5 0 0 0 0-13 9 9 0 0 0-17 2.5A5.3 5.3 0 0 0 20 26z" fill="#B8C3CF"/><path d="M12 40h22a8 8 0 0 0 0-16 11 11 0 0 0-21 3.5A6.3 6.3 0 0 0 12 40z" fill="#8A97A6"/></svg>',
    light: '<svg viewBox="0 0 48 48" role="img" aria-label="Light rain"><path d="M13 29h22a7.5 7.5 0 0 0 0-15 10.5 10.5 0 0 0-20 3.3A5.9 5.9 0 0 0 13 29z" fill="#8A97A6"/><g stroke="#2F7FD0" stroke-width="2.5" stroke-linecap="round"><path d="M17 35l-1.5 3M25 35l-1.5 3M33 35l-1.5 3"/></g></svg>',
    showers: '<svg viewBox="0 0 48 48" role="img" aria-label="Showers"><path d="M12 25h24a7.5 7.5 0 0 0 0-15 10.5 10.5 0 0 0-20 3.3A5.9 5.9 0 0 0 12 25z" fill="#5E6C7B"/><g stroke="#1F5FAD" stroke-width="3" stroke-linecap="round"><path d="M14 30l-3 7M21 30l-4 10M28 30l-3 7M35 30l-4 10M17.5 42l-1 2.5M31.5 42l-1 2.5"/></g></svg>'
  };
  function art(k) {
    const sun = '<g class="wx-spin"><g stroke-width="7" stroke-linecap="round"><path d="M318 -10v28M318 122v28M238 70h28M370 70h28M261 13l20 20M355 107l20 20M261 127l20-20M355 33l20-20"/></g><circle cx="318" cy="70" r="42" stroke="none"/></g>';
    const moon = '<path stroke="none" d="M330 20a55 55 0 1 0 40 90A45 45 0 0 1 330 20z"/>';
    const cloud = '<g class="wx-drift" stroke="none"><path d="M230 120h120a34 34 0 0 0 0-68 48 48 0 0 0-92 12 28 28 0 0 0-28 56z"/><path opacity=".6" d="M70 190h90a26 26 0 0 0 0-52 36 36 0 0 0-70 9 21.5 21.5 0 0 0-20 43z"/></g>';
    const light = '<g class="wx-fall" stroke-width="4" stroke-linecap="round" fill="none"><path d="M250 140l-8 20M290 150l-8 20M330 140l-8 20M270 185l-8 20M310 195l-8 20M350 180l-8 20M120 215l-8 20M160 225l-8 20"/></g>';
    const heavy = '<g class="wx-fall" stroke-width="5" stroke-linecap="round" fill="none"><path d="M235 135l-14 34M265 140l-14 34M295 135l-14 34M325 140l-14 34M355 135l-14 34M250 190l-14 34M280 195l-14 34M310 190l-14 34M340 195l-14 34M100 205l-14 34M130 210l-14 34M160 205l-14 34M190 210l-14 34"/></g>';
    const parts = { sun: [sun], moon: [moon], partly: [sun, cloud], moonPartly: [moon, cloud], cloud: [cloud], light: [cloud, light], showers: [cloud, heavy] }[k] || [];
    return `<svg viewBox="0 0 390 320" preserveAspectRatio="xMaxYMin slice" fill="#fff" stroke="#fff">${parts.join('')}</svg>`;
  }

  // ---------- read the Open-Meteo answer ----------
  function parse(d) {
    const c = d.current || {}, h = d.hourly || {}, dl = d.daily || {};
    const hours = (h.time || []).map((t, i) => ({
      t, hour: localHour(t),
      temp: num(h.temperature_2m?.[i]),
      rain: num(h.precipitation_probability?.[i]),
      code: num(h.weather_code?.[i]),
      isDay: num(h.is_day?.[i]),
      gust: num(h.wind_gusts_10m?.[i])
    }));
    const days = (dl.time || []).map((t, i) => ({
      date: t,
      min: num(dl.temperature_2m_min?.[i]),
      max: num(dl.temperature_2m_max?.[i]),
      rain: num(dl.precipitation_probability_max?.[i]),
      code: num(dl.weather_code?.[i])
    }));
    return {
      time: c.time || null,
      temp: num(c.temperature_2m),
      feels: num(c.apparent_temperature),
      code: num(c.weather_code),
      isDay: num(c.is_day),
      wind: num(c.wind_speed_10m),
      gust: num(c.wind_gusts_10m),
      hours, days
    };
  }

  // ---------- today in four parts ----------
  const PART = (h) => (h >= 6 && h < 12 ? 'Morning' : h >= 12 && h < 17 ? 'Afternoon' : h >= 17 && h < 21 ? 'Evening' : 'Night');
  function dayParts(hours) {
    const out = [];
    for (const h of hours) {
      const name = PART(h.hour);
      let p = out[out.length - 1];
      if (!p || p.name !== name) { if (out.length === 4) break; p = { name, hrs: [] }; out.push(p); }
      p.hrs.push(h);
    }
    return out.map((p) => {
      const count = {};
      p.hrs.forEach((h) => { const k = WMO[h.code]?.[1]; if (k) count[k] = (count[k] || 0) + 1; });
      const common = Object.keys(count).sort((x, y) => count[y] - count[x] || RANK[y] - RANK[x])[0] || null;
      const night = p.name === 'Night' || p.hrs.every((h) => h.isDay === 0);
      const k = common === 'sun' && night ? 'moon' : common === 'partly' && night ? 'moonPartly' : common;
      const label = common ? { sun: night ? 'Clear' : 'Sunny', partly: 'Partly cloudy', cloud: 'Cloudy', light: 'Light rain', showers: 'Rain' }[common] : '';
      const rains = p.hrs.map((h) => h.rain).filter((x) => x !== null);
      const first = p.hrs[0].hour, last = (p.hrs[p.hrs.length - 1].hour + 1) % 24;
      return { name: p.name, range: `${hourLabel(first)} – ${hourLabel(last)}`, temp: avg(p.hrs.map((h) => h.temp)), rain: rains.length ? Math.max(...rains) : null, kind: k, label };
    });
  }

  // ---------- one line of advice, worked out from the numbers ----------
  function advice(w) {
    const next = w.hours.slice(0, 12).filter((h) => h.rain !== null);
    const wet = (h) => h.rain >= 40;
    if (next.length && wet(next[0])) {
      const dry = next.find((h) => !wet(h));
      return dry ? `Take an umbrella until ${hourLabel(dry.hour)}.` : 'Rain likely for the next 12 hours. Take an umbrella.';
    }
    const later = next.find(wet);
    if (later) return `Rain likely from ${hourLabel(later.hour)}. Take an umbrella.`;
    if (w.temp !== null && w.temp >= 33) return 'Very hot. Stay in the shade and drink water.';
    if (w.temp !== null && w.temp <= 10) return 'Cold. Wear a warm jacket.';
    const gust = Math.max(w.gust ?? 0, ...w.hours.slice(0, 12).map((h) => h.gust ?? 0));
    if (gust >= 45) return `Windy. Gusts up to ${Math.round(gust)} km/h.`;
    if (next.length) return 'No rain expected in the next 12 hours.';
    return null;
  }

  // ---------- render ----------
  function showNotice(text) { $('notice').textContent = text; $('notice').hidden = false; }
  function clearScreen() { $('now').hidden = true; $('todaySec').hidden = true; $('weekSec').hidden = true; $('art').innerHTML = ''; }

  function render(w) {
    $('notice').hidden = true;
    applyTheme(w.temp);
    const k = kind(w.code, w.isDay);
    $('art').innerHTML = k ? art(k) : '';
    $('updated').textContent = w.time ? `Updated ${clock(w.time)} local time · Open-Meteo` : 'Open-Meteo';
    $('nowTemp').textContent = deg(w.temp);
    $('nowText').textContent = word(w.code) || '';
    $('nowIcon').innerHTML = k ? ICON[k] : '';
    $('nowIcon').hidden = !k;
    const extra = [w.feels !== null && `Feels like ${deg(w.feels)}`, w.wind !== null && `Wind ${Math.round(w.wind)} km/h`].filter(Boolean);
    $('nowSources').textContent = extra.join(' · ');
    const adv = advice(w);
    $('advice').hidden = !adv; $('advice').textContent = adv || '';
    $('now').hidden = false;

    const parts = dayParts(w.hours);
    $('todaySec').hidden = !parts.length;
    $('parts').innerHTML = parts.map((p) => `
      <div class="part">
        <div class="name">${p.name}</div>
        <div class="hours">${p.range}</div>
        <div class="row"><div class="t">${deg(p.temp)}</div>${p.kind ? ICON[p.kind] : ''}</div>
        <div class="label">${esc(p.label)}</div>
        ${rainChip(p.rain)}
      </div>`).join('');

    $('weekSec').hidden = !w.days.length;
    $('week').innerHTML = w.days.map((d, i) => {
      const name = i === 0 ? 'Today' : new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
      const k2 = kind(d.code, 1);
      return `<div class="day">${k2 ? ICON[k2] : '<span style="width:32px"></span>'}
        <div class="d"><b>${name}</b><span>${esc(word(d.code) || '')}</span></div>
        <div class="r"><span>${deg(d.min)}</span> to <strong>${deg(d.max)}</strong></div>
        <div class="c">${rainChip(d.rain)}</div></div>`;
    }).join('');
  }

  // ---------- fetch ----------
  let place = load(STORE, DEFAULT);
  let busy = false;

  async function refresh() {
    if (busy) return;
    busy = true;
    $('cityName').textContent = place.name;
    $('updated').textContent = 'Loading…';
    const q = new URLSearchParams({
      latitude: place.lat, longitude: place.lon, timezone: 'auto',
      current: 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m',
      hourly: 'temperature_2m,precipitation_probability,weather_code,is_day,wind_gusts_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      forecast_hours: 24, forecast_days: 7
    });
    try {
      const res = await fetch(`${API}?${q}`);
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.reason || `HTTP ${res.status}`);
      render(parse(data));
    } catch (e) {
      applyTheme(null); clearScreen();
      $('updated').textContent = 'No weather data right now';
      showNotice(`Couldn't get the forecast from Open-Meteo (${String(e.message).replace(/\.$/, '')}). Check your internet connection and tap reload.`);
    } finally { busy = false; }
  }

  // ---------- change location ----------
  const recent = () => load(RECENT, [DEFAULT]);
  function remember(p) {
    const list = [p, ...recent().filter((r) => r.name !== p.name)].slice(0, 6);
    if (!list.some((r) => r.name === DEFAULT.name)) list.push(DEFAULT);
    save(RECENT, list);
  }
  function choose(p) {
    place = p; save(STORE, p); remember(p);
    $('cityDlg').close();
    refresh();
  }
  const check = '<svg role="img" aria-label="Selected" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
  let shown = [];
  function list(items, title) {
    shown = items;
    $('listTitle').textContent = title;
    $('cityList').innerHTML = items.length
      ? items.map((p, i) => `<li><button type="button" data-i="${i}"><span>${esc(p.name)}${p.sub ? `<small>${esc(p.sub)}</small>` : ''}</span>${p.name === place.name ? check : ''}</button></li>`).join('')
      : '<li class="hint" style="padding:12px 0">No places found. Try another spelling.</li>';
  }
  let timer = null, seq = 0;
  function search(text) {
    clearTimeout(timer);
    const s = text.trim();
    if (s.length < 2) { list(recent(), 'Saved places'); return; }
    timer = setTimeout(async () => {
      const my = ++seq;
      try {
        const res = await fetch(`${GEO}?${new URLSearchParams({ name: s, count: 8, language: 'en', format: 'json' })}`);
        const data = await res.json();
        if (my !== seq) return;
        list((data.results || []).map((r) => ({
          name: [r.name, r.country].filter(Boolean).join(', '),
          sub: r.admin1 && r.admin1 !== r.name ? r.admin1 : '',
          lat: r.latitude, lon: r.longitude
        })), 'Search results');
      } catch { if (my === seq) list([], 'Search results'); }
    }, 300);
  }

  function init() {
    $('cityBtn').addEventListener('click', () => { $('cityQuery').value = ''; list(recent(), 'Saved places'); $('cityDlg').showModal(); });
    $('cityQuery').addEventListener('input', (e) => search(e.target.value));
    $('cityList').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (b) { const p = shown[Number(b.dataset.i)]; choose({ name: p.name, lat: p.lat, lon: p.lon }); }
    });
    $('refreshBtn').addEventListener('click', refresh);
    $('locateBtn').addEventListener('click', () => {
      const btn = $('locateBtn');
      if (!navigator.geolocation) { btn.lastChild.textContent = ' Location isn\'t available on this device'; return; }
      btn.lastChild.textContent = ' Finding you…';
      navigator.geolocation.getCurrentPosition(
        (pos) => { btn.lastChild.textContent = ' Use my location'; choose({ name: 'My location', lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4) }); },
        () => { btn.lastChild.textContent = ' Location permission was not given'; },
        { timeout: 15000, maximumAge: 600000 }
      );
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_MIN * 60000);
    refresh();
  }

  init();
})();

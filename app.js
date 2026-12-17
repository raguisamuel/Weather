// Weather app front end. Every number shown comes from data/<city>.json, which
// the GitHub Action fills from Google Weather and AccuWeather. If a value is
// missing from both sources, the app shows nothing for it rather than a guess.
(() => {
  'use strict';

  const REPO = { owner: 'raguisamuel', name: 'Weather', branch: 'main' };
  const RAW = `https://raw.githubusercontent.com/${REPO.owner}/${REPO.name}/${REPO.branch}/`;
  const STORE = 'weather.city';
  const STALE_MIN = 120;
  const $ = (id) => document.getElementById(id);

  // ---------- helpers ----------
  const avg = (xs) => { const v = xs.filter((x) => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const r0 = (x) => (x === null ? null : Math.round(x));
  const deg = (x) => (x === null ? '–' : `${Math.round(x)}°`);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hourLabel = (h) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);
  const minsAgo = (iso) => (iso ? Math.round((Date.now() - new Date(iso).getTime()) / 60000) : null);
  const ago = (m) => (m === null ? 'unknown' : m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`);

  // ---------- conditions → 5 icon kinds ----------
  const RANK = { sun: 0, partly: 1, cloud: 2, light: 3, showers: 4 };
  const LABEL = { sun: 'Clear', partly: 'Partly cloudy', cloud: 'Cloudy', light: 'Light rain', showers: 'Showers' };
  function kindFromGoogle(type) {
    if (!type) return null;
    const t = type.toUpperCase();
    if (/THUNDER|STORM|HEAVY|HAIL|SNOW|SLEET|ICE/.test(t)) return 'showers';
    if (/RAIN|SHOWER|DRIZZLE/.test(t)) return /LIGHT|DRIZZLE|CHANCE|SCATTERED/.test(t) ? 'light' : 'showers';
    if (/PARTLY/.test(t)) return 'partly';
    if (/CLEAR|SUNNY/.test(t)) return 'sun';
    return 'cloud';
  }
  function kindFromAccu(icon) {
    if (typeof icon !== 'number') return null;
    if ([1, 2, 30, 33, 34].includes(icon)) return 'sun';
    if ([3, 4, 5, 35, 36, 37].includes(icon)) return 'partly';
    if ([13, 14, 39, 40].includes(icon)) return 'light';
    if ([12, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 29, 41, 42, 43, 44].includes(icon)) return 'showers';
    return 'cloud';
  }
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
  const ICON = {
    sun: '<svg viewBox="0 0 48 48" role="img" aria-label="Clear"><g stroke="#E8A020" stroke-width="3" stroke-linecap="round"><path d="M24 4v5M24 39v5M4 24h5M39 24h5M9.9 9.9l3.5 3.5M34.6 34.6l3.5 3.5M9.9 38.1l3.5-3.5M34.6 13.4l3.5-3.5"/></g><circle cx="24" cy="24" r="9" fill="#F5B83D"/></svg>',
    partly: '<svg viewBox="0 0 48 48" role="img" aria-label="Partly cloudy"><g stroke="#E8A020" stroke-width="2.5" stroke-linecap="round"><path d="M18 3v4M5 16h4M8.8 6.8l2.8 2.8M27.2 6.8l-2.8 2.8"/></g><circle cx="18" cy="17" r="8" fill="#F5B83D"/><path d="M17 41h20a8 8 0 0 0 0-16 11 11 0 0 0-21 3.5A6.3 6.3 0 0 0 17 41z" fill="#FFF" stroke="#8A97A6" stroke-width="2"/></svg>',
    cloud: '<svg viewBox="0 0 48 48" role="img" aria-label="Cloudy"><path d="M20 26h16a6.5 6.5 0 0 0 0-13 9 9 0 0 0-17 2.5A5.3 5.3 0 0 0 20 26z" fill="#B8C3CF"/><path d="M12 40h22a8 8 0 0 0 0-16 11 11 0 0 0-21 3.5A6.3 6.3 0 0 0 12 40z" fill="#8A97A6"/></svg>',
    light: '<svg viewBox="0 0 48 48" role="img" aria-label="Light rain"><path d="M13 29h22a7.5 7.5 0 0 0 0-15 10.5 10.5 0 0 0-20 3.3A5.9 5.9 0 0 0 13 29z" fill="#8A97A6"/><g stroke="#2F7FD0" stroke-width="2.5" stroke-linecap="round"><path d="M17 35l-1.5 3M25 35l-1.5 3M33 35l-1.5 3"/></g></svg>',
    showers: '<svg viewBox="0 0 48 48" role="img" aria-label="Showers"><path d="M12 25h24a7.5 7.5 0 0 0 0-15 10.5 10.5 0 0 0-20 3.3A5.9 5.9 0 0 0 12 25z" fill="#5E6C7B"/><g stroke="#1F5FAD" stroke-width="3" stroke-linecap="round"><path d="M14 30l-3 7M21 30l-4 10M28 30l-3 7M35 30l-4 10M17.5 42l-1 2.5M31.5 42l-1 2.5"/></g></svg>'
  };
  function art(kind) {
    const sun = '<g class="wx-spin"><g stroke-width="7" stroke-linecap="round"><path d="M318 -10v28M318 122v28M238 70h28M370 70h28M261 13l20 20M355 107l20 20M261 127l20-20M355 33l20-20"/></g><circle cx="318" cy="70" r="42" stroke="none"/></g>';
    const cloud = '<g class="wx-drift" stroke="none"><path d="M230 120h120a34 34 0 0 0 0-68 48 48 0 0 0-92 12 28 28 0 0 0-28 56z"/><path opacity=".6" d="M70 190h90a26 26 0 0 0 0-52 36 36 0 0 0-70 9 21.5 21.5 0 0 0-20 43z"/></g>';
    const light = '<g class="wx-fall" stroke-width="4" stroke-linecap="round" fill="none"><path d="M250 140l-8 20M290 150l-8 20M330 140l-8 20M270 185l-8 20M310 195l-8 20M350 180l-8 20M120 215l-8 20M160 225l-8 20"/></g>';
    const heavy = '<g class="wx-fall" stroke-width="5" stroke-linecap="round" fill="none"><path d="M235 135l-14 34M265 140l-14 34M295 135l-14 34M325 140l-14 34M355 135l-14 34M250 190l-14 34M280 195l-14 34M310 190l-14 34M340 195l-14 34M100 205l-14 34M130 210l-14 34M160 205l-14 34M190 210l-14 34"/></g>';
    const parts = { sun: [sun], partly: [sun, cloud], cloud: [cloud], light: [cloud, light], showers: [cloud, heavy] }[kind] || [];
    return `<svg viewBox="0 0 390 320" preserveAspectRatio="xMaxYMin slice" fill="#fff" stroke="#fff">${parts.join('')}</svg>`;
  }

  // ---------- merge the two sources ----------
  function merge(data) {
    const g = data.google?.ok ? data.google : null;
    const a = data.accuweather?.ok ? data.accuweather : null;

    const current = {
      gTemp: g?.current?.temp ?? null,
      aTemp: a?.current?.temp ?? null,
      temp: avg([g?.current?.temp, a?.current?.temp]),
      kind: kindFromGoogle(g?.current?.type) || kindFromAccu(a?.current?.icon),
      text: g?.current?.text || a?.current?.text || null,
      gust: avg([g?.current?.gust, a?.current?.gust])
    };

    // Hours keyed by their start time (rounded to the hour).
    const hourKey = (iso) => { const d = new Date(iso); d.setMinutes(0, 0, 0); return d.getTime(); };
    const hours = new Map();
    for (const [src, list, kindOf] of [['g', g?.hours, (h) => kindFromGoogle(h.type)], ['a', a?.hours, (h) => kindFromAccu(h.icon)]]) {
      for (const h of list || []) {
        if (!h.start) continue;
        const k = hourKey(h.start);
        if (k < Date.now() - 3600e3) continue;
        const e = hours.get(k) || { t: k, localHour: h.localHour, temps: [], rains: [], kinds: {}, gusts: [] };
        e.temps.push(h.temp); e.rains.push(h.rainChance); e.gusts.push(h.gust);
        e.kinds[src] = kindOf(h);
        if (e.localHour === null || e.localHour === undefined) e.localHour = h.localHour;
        hours.set(k, e);
      }
    }
    const hourList = [...hours.values()].sort((x, y) => x.t - y.t).map((e) => ({
      t: e.t, localHour: e.localHour, temp: avg(e.temps), rain: r0(avg(e.rains)), gust: avg(e.gusts), kind: e.kinds.g || e.kinds.a || null
    }));

    // Days keyed by local date.
    const days = new Map();
    for (const [src, list, kindOf] of [['g', g?.days, (d) => kindFromGoogle(d.type)], ['a', a?.days, (d) => kindFromAccu(d.icon)]]) {
      for (const d of list || []) {
        if (!d.date) continue;
        const e = days.get(d.date) || { date: d.date, mins: [], maxs: [], rains: [], kinds: {}, srcs: [] };
        e.mins.push(d.min); e.maxs.push(d.max); e.rains.push(d.rainChance); e.kinds[src] = kindOf(d); e.srcs.push(src);
        days.set(d.date, e);
      }
    }
    const dayList = [...days.values()].sort((x, y) => x.date.localeCompare(y.date)).slice(0, 7).map((e) => ({
      date: e.date, min: avg(e.mins), max: avg(e.maxs), rain: r0(avg(e.rains)), kind: e.kinds.g || e.kinds.a || null, srcs: e.srcs
    }));

    return { g, a, current, hours: hourList, days: dayList };
  }

  // ---------- today in four parts ----------
  const PART = (h) => (h >= 6 && h < 12 ? 'Morning' : h >= 12 && h < 17 ? 'Afternoon' : h >= 17 && h < 21 ? 'Evening' : 'Night');
  function dayParts(hours) {
    const out = [];
    for (const h of hours.slice(0, 24)) {
      if (typeof h.localHour !== 'number') continue;
      const name = PART(h.localHour);
      let p = out[out.length - 1];
      if (!p || p.name !== name) { if (out.length === 4) break; p = { name, hrs: [] }; out.push(p); }
      p.hrs.push(h);
    }
    return out.map((p) => {
      const kinds = p.hrs.map((h) => h.kind).filter(Boolean);
      const count = {}; kinds.forEach((k) => { count[k] = (count[k] || 0) + 1; });
      const common = Object.keys(count).sort((x, y) => count[y] - count[x] || RANK[y] - RANK[x])[0] || null;
      const rains = p.hrs.map((h) => h.rain).filter((x) => typeof x === 'number');
      const first = p.hrs[0].localHour, last = (p.hrs[p.hrs.length - 1].localHour + 1) % 24;
      return { name: p.name, range: `${hourLabel(first)} – ${hourLabel(last)}`, temp: avg(p.hrs.map((h) => h.temp)), rain: rains.length ? Math.max(...rains) : null, kind: common };
    });
  }

  // ---------- one line of advice, worked out from the numbers ----------
  function advice(m) {
    const next = m.hours.slice(0, 12).filter((h) => typeof h.rain === 'number');
    const t = m.current.temp;
    if (next.length) {
      const wet = (h) => h.rain >= 40;
      if (wet(next[0])) {
        const dry = next.find((h) => !wet(h));
        return dry ? `Take an umbrella until ${hourLabel(dry.localHour)}.` : 'Rain likely for the next 12 hours. Take an umbrella.';
      }
      const later = next.find(wet);
      if (later) return `Rain likely from ${hourLabel(later.localHour)}. Take an umbrella.`;
    }
    if (t !== null && t >= 33) return 'Very hot. Stay in the shade and drink water.';
    if (t !== null && t <= 10) return 'Cold. Wear a warm jacket.';
    const gust = Math.max(...m.hours.slice(0, 12).map((h) => h.gust ?? 0), m.current.gust ?? 0);
    if (gust >= 45) return `Windy. Gusts up to ${Math.round(gust)} km/h.`;
    if (next.length) return 'No rain expected in the next 12 hours.';
    return null;
  }

  // ---------- render ----------
  function render(data) {
    const m = merge(data);
    const notice = [];
    if (!m.g && !m.a) {
      applyTheme(null);
      $('now').hidden = true; $('todaySec').hidden = true; $('weekSec').hidden = true;
      $('updated').textContent = 'No weather data yet';
      showNotice(`Neither source has sent data for this city yet. ${esc(data.google?.error || '')} ${esc(data.accuweather?.error || '')}`.trim());
      return;
    }
    const gAge = m.g ? minsAgo(m.g.fetchedAt) : null;
    const aAge = m.a ? minsAgo(m.a.fetchedAt) : null;
    const newest = Math.min(...[gAge, aAge].filter((x) => x !== null));
    $('updated').textContent = `Updated ${ago(newest)} · ${[m.g && 'Google', m.a && 'AccuWeather'].filter(Boolean).join(' + ')}`;
    if (!m.g) notice.push(`Google Weather isn't available right now${data.google?.error ? ` (${esc(data.google.error)})` : ''}. Showing AccuWeather only.`);
    if (!m.a) notice.push(`AccuWeather isn't available right now${data.accuweather?.error ? ` (${esc(data.accuweather.error)})` : ''}. Showing Google only.`);
    if (m.g?.stale) notice.push(`Google data is from ${ago(gAge)} because the last update failed.`);
    if (m.a?.stale) notice.push(`AccuWeather data is from ${ago(aAge)} because the last update failed.`);
    if (newest > STALE_MIN) notice.push(`This data is ${ago(newest)} old. The update job may have stopped; check the Actions tab on GitHub.`);
    notice.length ? showNotice(notice.join('<br>')) : ($('notice').hidden = true);

    // Right now
    const c = m.current;
    applyTheme(c.temp);
    $('art').innerHTML = c.kind ? art(c.kind) : '';
    $('nowTemp').textContent = deg(c.temp);
    $('nowText').textContent = c.text || (c.kind ? LABEL[c.kind] : '');
    $('nowIcon').innerHTML = c.kind ? ICON[c.kind] : '';
    $('nowIcon').hidden = !c.kind;
    const srcs = [c.gTemp !== null && `Google ${deg(c.gTemp)}`, c.aTemp !== null && `AccuWeather ${deg(c.aTemp)}`].filter(Boolean);
    $('nowSources').textContent = srcs.join(' · ');
    const adv = advice(m);
    $('advice').hidden = !adv; $('advice').textContent = adv || '';
    $('now').hidden = false;

    // Today
    const parts = dayParts(m.hours);
    $('todaySec').hidden = !parts.length;
    $('parts').innerHTML = parts.map((p) => `
      <div class="part">
        <div class="name">${p.name}</div>
        <div class="hours">${p.range}</div>
        <div class="row"><div class="t">${deg(p.temp)}</div>${p.kind ? ICON[p.kind] : ''}</div>
        <div class="label">${p.kind ? LABEL[p.kind] : ''}</div>
        ${rainChip(p.rain)}
      </div>`).join('');

    // Week
    const today = m.days[0]?.date;
    $('weekSec').hidden = !m.days.length;
    $('week').innerHTML = m.days.map((d) => {
      const name = d.date === today ? 'Today' : new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
      return `<div class="day">${d.kind ? ICON[d.kind] : '<span style="width:32px"></span>'}
        <div class="d"><b>${name}</b><span>${d.kind ? LABEL[d.kind] : ''}</span></div>
        <div class="r"><span>${deg(d.min)}</span> to <strong>${deg(d.max)}</strong></div>
        <div class="c">${rainChip(d.rain)}</div></div>`;
    }).join('');
    const googleOnly = m.days.filter((d) => d.srcs.length === 1 && d.srcs[0] === 'g').length;
    $('weekNote').textContent = googleOnly && m.a ? `AccuWeather's free plan covers 5 days, so the last ${googleOnly === 1 ? 'day comes' : googleOnly + ' days come'} from Google only.` : '';
  }

  function showNotice(html) { $('notice').innerHTML = html; $('notice').hidden = false; }

  // ---------- data loading ----------
  let cities = [];
  let cityId = null;

  async function getJSON(path) {
    const bust = `?t=${Math.floor(Date.now() / 60000)}`;
    for (const base of [RAW, './']) {
      try {
        const res = await fetch(base + path + bust, { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch {}
    }
    return null;
  }

  async function load() {
    $('updated').textContent = 'Loading…';
    const city = cities.find((c) => c.id === cityId) || cities[0];
    if (!city) { showNotice('No cities are listed in cities.json.'); return; }
    $('cityName').textContent = city.name;
    const data = await getJSON(`data/${city.id}.json`);
    if (!data) {
      applyTheme(null);
      $('now').hidden = true; $('todaySec').hidden = true; $('weekSec').hidden = true;
      $('updated').textContent = 'No weather data yet';
      showNotice('The update job hasn\'t saved data for this city yet. Add the two API keys in the repo\'s Settings → Secrets, then run the "Update weather data" action.');
      return;
    }
    render(data);
  }

  // ---------- city picker ----------
  function listCities(q = '') {
    const s = q.trim().toLowerCase();
    $('cityList').innerHTML = cities.filter((c) => !s || c.name.toLowerCase().includes(s)).map((c) => `
      <li><button type="button" data-id="${esc(c.id)}">${esc(c.name)}${c.id === cityId ? '<svg role="img" aria-label="Selected" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>' : ''}</button></li>`).join('')
      || '<li class="hint" style="padding:12px 0">No saved city matches. Add it to cities.json in the repo.</li>';
  }
  function pick(id) {
    cityId = id;
    try { localStorage.setItem(STORE, id); } catch {}
    $('cityDlg').close();
    load();
  }

  async function init() {
    cities = (await getJSON('cities.json')) || [];
    try { cityId = localStorage.getItem(STORE); } catch {}
    if (!cities.some((c) => c.id === cityId)) cityId = cities[0]?.id ?? null;

    $('cityBtn').addEventListener('click', () => { $('cityQuery').value = ''; listCities(); $('cityDlg').showModal(); });
    $('cityQuery').addEventListener('input', (e) => listCities(e.target.value));
    $('cityList').addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) pick(b.dataset.id); });
    $('refreshBtn').addEventListener('click', load);
    $('locateBtn').addEventListener('click', () => {
      if (!navigator.geolocation) { $('locateBtn').textContent = 'Location isn\'t available on this device'; return; }
      navigator.geolocation.getCurrentPosition((pos) => {
        const { latitude: la, longitude: lo } = pos.coords;
        const near = cities.map((c) => ({ c, d: (c.lat - la) ** 2 + ((c.lon - lo) * Math.cos(la * Math.PI / 180)) ** 2 })).sort((x, y) => x.d - y.d)[0];
        if (near) pick(near.c.id);
      }, () => { $('locateBtn').textContent = 'Location permission was not given'; });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    load();
  }

  init();
})();

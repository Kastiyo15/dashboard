((app) => {
'use strict';

/* ================= weather ================= */
function wxInfo(code, isDay = 1) {
  if (code === 0 || code === 1) return [code === 0 ? 'Clear' : 'Mostly clear', isDay ? 'sun' : 'moon'];
  if (code === 2) return ['Partly cloudy', isDay ? 'cloud-sun' : 'cloud'];
  if (code === 3) return ['Overcast', 'cloud'];
  if (code === 45 || code === 48) return ['Fog', 'cloud-fog'];
  if (code >= 51 && code <= 57) return ['Drizzle', 'cloud-rain'];
  if (code >= 61 && code <= 67) return [code >= 65 ? 'Heavy rain' : 'Rain', 'cloud-rain'];
  if (code >= 71 && code <= 77) return ['Snow', 'cloud-snow'];
  if (code >= 80 && code <= 82) return ['Showers', 'cloud-rain'];
  if (code === 85 || code === 86) return ['Snow showers', 'cloud-snow'];
  if (code >= 95) return ['Thunderstorm', 'cloud-bolt'];
  return ['Unknown', 'cloud'];
}
const locKey = l => l.lat + ',' + l.lon;
const readWx = () => { try { return JSON.parse(localStorage.getItem(app.helpers.WXKEY)); } catch (e) { return null; } };
const writeWx = c => { try { localStorage.setItem(app.helpers.WXKEY, JSON.stringify(c)); } catch (e) {} };
const WX_FRESH_MS = 15 * app.helpers.MINUTE;
let lastWxTime = null, wxState = '', wxRequest = 0;
function forecastDate(data, now = new Date()) {
  // Open-Meteo returns the forecast's own timezone, not necessarily the device's.
  const ymd = (timeZone) => {
    const parts = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).formatToParts(now);
    const get = type => parts.find(p => p.type === type).value;
    return get('year') + '-' + get('month') + '-' + get('day');
  };
  try { return ymd(data.timezone || undefined); } catch (e) { return ymd(undefined); }
}
function validWeather(data) {
  if (!data || !data.current || !data.daily) return false;
  const c = data.current, d = data.daily;
  const numeric = v => typeof v === 'number' && Number.isFinite(v);
  if (!['temperature_2m', 'apparent_temperature', 'weather_code', 'wind_speed_10m', 'is_day'].every(k => numeric(c[k]))) return false;
  if (!Array.isArray(d.time) || !d.time.length || d.time.length > 7 || !d.time.every(v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)))) return false;
  return ['temperature_2m_max', 'temperature_2m_min', 'weather_code'].every(k => Array.isArray(d[k]) && d[k].length === d.time.length && d[k].every(numeric));
}
function renderWeather(cache, status = '') {
  const { current: c, daily: d } = cache.data;
  const today = forecastDate(cache.data);
  const [txt, ic] = wxInfo(c.weather_code, c.is_day);
  const nb = app.helpers.$('#wxNowBody'); nb.replaceChildren();
  const row = app.helpers.el('div', 'wx-row'), ico = app.helpers.el('span', 'wx-ico'); ico.append(app.icons.iconEl(ic));
  row.append(ico, app.helpers.el('span', 'temp', Math.round(c.temperature_2m) + '°'));
  nb.append(row, app.helpers.el('div', 'cond', txt),
    app.helpers.el('div', 'wx-extra', 'Feels like ' + Math.round(c.apparent_temperature) + '°, wind ' + Math.round(c.wind_speed_10m) + ' km/h'));
  if (status || Date.now() - cache.t >= WX_FRESH_MS) {
    nb.append(app.widgets.statusElement('wx-status', {kind:'warn', text:(status || 'Cached forecast') + ' · Last fetched ' + app.helpers.stamp(cache.t)}));
  }
  const fc = app.helpers.$('#forecast'); fc.replaceChildren();
  d.time.forEach((iso, i) => {
    if (iso < today) return; // never label yesterday's cached forecast "Today"
    const [y, m, dd] = iso.split('-').map(Number);
    const isToday = iso === today;
    const name = isToday ? 'Today' : new Date(y, m - 1, dd).toLocaleDateString('en-GB', { weekday: 'short' });
    const [, dicon] = wxInfo(d.weather_code[i]);
    const box = app.helpers.el('div', 'daybox' + (isToday ? ' today' : '') + (dicon === 'sun' || dicon === 'cloud-sun' ? ' sunny' : ''));
    const pp = d.precipitation_probability_max && d.precipitation_probability_max[i];
    const dv = app.helpers.el('div', 'dv'), tmp = app.helpers.el('span', 'tmp');
    tmp.append(app.helpers.el('b', null, Math.round(d.temperature_2m_max[i]) + '°'), app.helpers.el('i', null, ' / '), app.helpers.el('span', null, Math.round(d.temperature_2m_min[i]) + '°'));
    dv.append(app.icons.iconEl(dicon), tmp);
    box.append(app.helpers.el('span', 'dn', name), dv, app.helpers.el('span', 'rain', Number.isFinite(pp) && pp >= 10 ? pp + '%' : '\u00a0'));
    fc.append(box);
  });
  if (!fc.childElementCount) fc.append(app.widgets.statusElement('wx-msg', {text:'No upcoming days in the cached forecast.', announce:false}));
  lastWxTime = new Date(cache.t); wxState = status || (Date.now() - cache.t >= WX_FRESH_MS ? 'Cached forecast' : ''); updateFooter();
}
function wxMessage(text, retry) {
  lastWxTime = null; wxState = text;
  const nb = app.helpers.$('#wxNowBody'), fc = app.helpers.$('#forecast'); nb.replaceChildren(); fc.replaceChildren();
  nb.append(app.widgets.statusElement('wx-msg', {text, retry: retry ? () => loadWeather(true) : null}));
  fc.append(app.widgets.statusElement('wx-msg', {text, announce:false})); updateFooter();
}
function updateFooter() {
  const bits = ['Weather by Open-Meteo'];
  if (lastWxTime) bits[0] += ', last fetched ' + app.helpers.stamp(lastWxTime.getTime()) + (wxState ? ' (' + wxState + ')' : '');
  if (app.sync.sync && app.sync.sync.gistId && app.sync.syncStatus.text) bits.push(app.sync.syncStatus.text.replace(/\.$/, ''));
  if (!app.store.storageOk) bits.push(app.store.storageIssue || 'Changes cannot be saved in this browser mode');
  app.helpers.$('#footerNote').textContent = bits.join('. ') + '.';
}
async function loadWeather(force) {
  const loc = app.store.state.location, key = locKey(loc), request = ++wxRequest;
  let cache = readWx();
  const have = cache && cache.key === key && app.helpers.validTime(cache.t) && validWeather(cache.data);
  const offline = navigator.onLine === false;
  const fresh = have && Date.now() - cache.t < WX_FRESH_MS && cache.data.daily.time.includes(forecastDate(cache.data));
  if (have) {
    renderWeather(cache, offline ? 'Offline · Last known weather' : fresh && !force ? '' : 'Refreshing cached forecast…');
    if (offline || (!force && fresh)) return;
  } else if (offline) { wxMessage('Offline. No cached forecast for this location.', true); return; }
  else wxMessage('Loading forecast…');
  try {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&timezone=auto&forecast_days=7&wind_speed_unit=kmh';
    const data = await app.helpers.fetchJson(url, { cache: 'no-store' });
    if (!validWeather(data)) throw new Error('Unexpected response');
    if (request !== wxRequest || key !== locKey(app.store.state.location)) return;
    cache = { key, t: Date.now(), data }; writeWx(cache); renderWeather(cache, navigator.onLine === false ? 'Offline · Last known weather' : '');
  } catch (e) {
    if (request !== wxRequest || key !== locKey(app.store.state.location)) return;
    if (have) renderWeather(cache, navigator.onLine === false ? 'Offline · Last known weather' : 'Refresh failed · Last known weather');
    else wxMessage('Could not load the forecast. Check your connection.', true);
  }
}
function applyLocation() {
  app.helpers.$('#locName').textContent = app.store.state.location.name;
  app.helpers.$('#clockWhere').textContent = app.store.state.location.name;
  app.helpers.$('#sLoc').textContent = app.store.state.location.name;
}

// Module API: shared functions and state only.
app.weather = {
  applyLocation,
  loadWeather,
  updateFooter
};
})(globalThis.__myspaceModules);

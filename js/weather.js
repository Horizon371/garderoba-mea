// Vremea din România prin Open-Meteo (gratuit, fără cheie API).
const CACHE_KEY = 'gm_weather_cache';
const TTL = 60 * 60 * 1000; // 1 oră

export const DEFAULT_CITY = { name: 'București', admin: 'București', lat: 44.4323, lon: 26.1063 };

export function describe(code) {
  if (code === 0) return { text: 'Senin', em: '☀️' };
  if (code <= 2) return { text: 'Parțial noros', em: '⛅' };
  if (code === 3) return { text: 'Înnorat', em: '☁️' };
  if (code === 45 || code === 48) return { text: 'Ceață', em: '🌫️' };
  if (code >= 51 && code <= 57) return { text: 'Burniță', em: '🌦️' };
  if (code >= 61 && code <= 67) return { text: 'Ploaie', em: '🌧️' };
  if (code >= 71 && code <= 77) return { text: 'Ninsoare', em: '🌨️' };
  if (code >= 80 && code <= 82) return { text: 'Averse', em: '🌧️' };
  if (code === 85 || code === 86) return { text: 'Averse de ninsoare', em: '🌨️' };
  if (code >= 95) return { text: 'Furtună', em: '⛈️' };
  return { text: '—', em: '🌡️' };
}

export const isRainy = (d) => d && ((d.code >= 51 && d.code <= 67) || (d.code >= 80 && d.code <= 82) || d.code >= 95 || d.precip >= 55);
export const isSnowy = (d) => d && ((d.code >= 71 && d.code <= 77) || d.code === 85 || d.code === 86);

export async function getForecast(city, { force = false } = {}) {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (!force && cached && cached.lat === city.lat && cached.lon === city.lon && Date.now() - cached.t < TTL) {
      return cached.days;
    }
  } catch { /* ignoră cache stricat */ }

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: city.lat, longitude: city.lon,
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,wind_speed_10m_max',
    timezone: 'Europe/Bucharest', forecast_days: '7',
  });
  const res = await fetch(url);
  if (!res.ok) throw new Error('Nu am putut încărca vremea (' + res.status + ')');
  const j = await res.json();
  const d = j.daily;
  const days = d.time.map((date, i) => ({
    date,
    code: d.weather_code[i],
    tmax: Math.round(d.temperature_2m_max[i]),
    tmin: Math.round(d.temperature_2m_min[i]),
    feelMax: Math.round(d.apparent_temperature_max[i]),
    feelMin: Math.round(d.apparent_temperature_min[i]),
    precip: d.precipitation_probability_max[i] ?? 0,
    wind: Math.round(d.wind_speed_10m_max[i] ?? 0),
  }));
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ lat: city.lat, lon: city.lon, t: Date.now(), days })); } catch { /* plin */ }
  return days;
}

export async function searchCity(q) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name: q, count: '10', language: 'ro', countryCode: 'RO', format: 'json' });
  const res = await fetch(url);
  if (!res.ok) throw new Error('Căutarea a eșuat');
  const j = await res.json();
  return (j.results || []).map((r) => ({ name: r.name, admin: r.admin1 || '', lat: r.latitude, lon: r.longitude }));
}

export async function reverseCity(lat, lon) {
  // Open-Meteo nu are reverse geocoding; căutăm cel mai apropiat oraș din listă după nume nu e posibil,
  // așa că salvăm coordonatele cu o etichetă generică.
  return { name: 'Locația mea', admin: `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon };
}

export function summary(d) {
  if (!d) return 'vreme necunoscută';
  const w = describe(d.code);
  return `${w.text}, ${d.tmin}°…${d.tmax}°C (resimțit ${d.feelMin}°…${d.feelMax}°), precipitații ${d.precip}%, vânt ${d.wind} km/h`;
}

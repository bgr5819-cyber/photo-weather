// Tides from Open-Meteo's sea level model at the nearest coast. Heights are metres above or below average sea level.
const TIDES = {t0: 0, h: [], ev: []};                 // ev: [unix seconds, metres, is high]
async function loadTides() {
  const d = await (await fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${LAT}&longitude=${LON}&hourly=sea_level_height_msl&timeformat=unixtime&timezone=${encodeURIComponent(TZ)}&forecast_days=9`)).json();
  const h = d.hourly?.sea_level_height_msl || [], far = Math.hypot(d.latitude - LAT, (d.longitude - LON) * cos(LAT)) * 111;
  if (!h.some(v => v != null) || far > 30) return;    // inland
  const ev = [];
  for (let i = 1; i < h.length - 1; i++) {            // fit a curve through each turning point
    const [a, b, c] = [h[i - 1], h[i], h[i + 1]]; if (a == null || b == null || c == null) continue;
    const high = b > a && b >= c; if (!high && !(b < a && b <= c)) continue;
    const k = (a - c) / (2 * (a - 2 * b + c)); ev.push([d.hourly.time[i] + k * 3600, b - (a - c) * k / 4, high]);
  }
  Object.assign(TIDES, {t0: d.hourly.time[0], h, ev});
}
function tideAt(t) {
  const x = (t - TIDES.t0) / 3600, i = Math.floor(x), u = x - i, h = TIDES.h; if (i < 0 || h[i] == null || h[i + 1] == null) return null;
  const a = h[i - 1] ?? h[i], b = h[i], c = h[i + 1], d = h[i + 2] ?? c;
  return b + u / 2 * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
}

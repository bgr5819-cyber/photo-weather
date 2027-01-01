// Sun, moon and galactic-core positions. t is unix seconds; angles in degrees.
const PLACE = typeof Places === "undefined" ? require("./places.js").now : Places.now;
const LAT = PLACE.lat, LON = PLACE.lon, TZ = PLACE.tz;
const R = Math.PI / 180, sin = x => Math.sin(x * R), cos = x => Math.cos(x * R), mod = x => ((x % 360) + 360) % 360;
const days = t => t / 86400 - 10957.5;              // days since J2000
function toHorizon(ra, dec, t) {
  const H = mod(280.46061837 + 360.98564736629 * days(t) + LON) - ra;
  const alt = Math.asin(sin(LAT) * sin(dec) + cos(LAT) * cos(dec) * cos(H)) / R;
  const az = mod(Math.atan2(-cos(dec) * sin(H), sin(dec) * cos(LAT) - cos(dec) * cos(H) * sin(LAT)) / R);
  return {alt, az};
}
function ecl(lon, lat, d) {
  const e = 23.4393 - 3.563e-7 * d;
  return [mod(Math.atan2(sin(lon) * cos(e) - Math.tan(lat * R) * sin(e), cos(lon)) / R),
    Math.asin(sin(lat) * cos(e) + cos(lat) * sin(e) * sin(lon)) / R];
}
function sunLon(d) { const g = 357.529 + 0.98560028 * d; return mod(280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g)); }
function sun(t) { const d = days(t); return toHorizon(...ecl(sunLon(d), 0, d), t); }
function moonEcl(d) {
  const L = 218.3164 + 13.17639648 * d, D = 297.8502 + 12.19074912 * d, M = 357.5291 + 0.98560028 * d,
    m = 134.9634 + 13.06499295 * d, F = 93.2721 + 13.22935024 * d;
  return [mod(L + 6.289 * sin(m) + 1.274 * sin(2 * D - m) + 0.658 * sin(2 * D) + 0.214 * sin(2 * m) - 0.185 * sin(M) - 0.114 * sin(2 * F)
      + 0.059 * sin(2 * D - 2 * m) + 0.057 * sin(2 * D - M - m) + 0.053 * sin(2 * D + m) + 0.046 * sin(2 * D - M) - 0.041 * sin(M - m) - 0.035 * sin(D) - 0.03 * sin(M + m)),
    5.128 * sin(F) + 0.281 * sin(m + F) + 0.278 * sin(m - F) + 0.173 * sin(2 * D - F) + 0.055 * sin(2 * D - m + F) + 0.046 * sin(2 * D - m - F) + 0.033 * sin(2 * D + F)];
}
// Altitude is as seen from the ground, about 1 degree lower than from Earth's centre
function moon(t) { const d = days(t), [l, b] = moonEcl(d), h = toHorizon(...ecl(l, b, d), t); return {alt: h.alt - 0.95 * cos(h.alt), az: h.az}; }
function moonPhase(t) {
  const d = days(t), [l, b] = moonEcl(d), e = mod(l - sunLon(d));
  return {e, lit: (1 - cos(b) * cos(e)) / 2, name: ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"][Math.round(e / 45) % 8]};
}
function core(t) { return toHorizon(266.84, -29.02, t); }
// Times when f(t).alt crosses level h between a and b
function crossings(f, h, a, b) {
  const out = []; let p = f(a).alt - h;
  for (let t = a + 300; t <= b; t += 300) {
    const q = f(t).alt - h;
    if ((p < 0) !== (q < 0)) out.push({t: t - 300 + 300 * p / (p - q), up: q > p});
    p = q;
  }
  return out;
}
const pf = new Intl.DateTimeFormat("en-CA", {timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"});
function parts(t) { const o = {}; for (const p of pf.formatToParts(t * 1000)) o[p.type] = p.value; return o; }
function ymd(t) { const p = parts(t); return `${p.year}-${p.month}-${p.day}`; }
function localToUnix(s, h = 0) {                     // "YYYY-MM-DD" plus hour, on the clock at the chosen place
  const want = Date.parse(s + "T00:00:00Z") / 1000 + h * 3600; let t = want - 36000;
  for (let i = 0; i < 2; i++) { const p = parts(t); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 1000; }
  return t;
}
function addDays(s, n) { return new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); }
// Sunset to next sunrise for a date, with darkness, moon and core
function night(date) {
  const a = localToUnix(date, 12), b = localToUnix(addDays(date, 1), 12);
  const one = (f, h, up) => crossings(f, h, a, b).find(c => c.up === up)?.t;
  const set = one(sun, -0.833, false), rise = one(sun, -0.833, true), dark = one(sun, -18, false), dawn = one(sun, -18, true);
  let best = null, start = null, end = null;
  if (dark && dawn) for (let t = dark; t <= dawn; t += 300) {
    const c = core(t); if (c.alt < 10) continue;
    if (moon(t).alt < -0.83) { start ??= t; end = t; }
    if (!best || c.alt > best.alt) best = {t, ...c};
  }
  return {set, rise, dark, dawn, best, start, end, moon: crossings(moon, -0.83, a, b), core: crossings(core, 0, a, b), phase: moonPhase((a + b) / 2)};
}
if (typeof module !== "undefined") module.exports = {sun, moon, core, night, moonPhase, localToUnix, ymd, addDays};

{
const $ = i => document.getElementById(i);
const MODELS = [["ecmwf_ifs025", "European"], ["gfs_seamless", "American"], ["icon_seamless", "German"]];
const VARS = "cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,temperature_2m,dew_point_2m,weather_code,visibility,cape";
const URL_ = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=${VARS}&models=${MODELS.map(m => m[0])}&timeformat=unixtime&timezone=${encodeURIComponent(TZ)}&forecast_days=9`;
const LAYERS = [["high", "High"], ["mid", "Mid"], ["low", "Low"]], HOURS = 36;
const today = ymd(Date.now() / 1000);
let fc = null, date = today, model = MODELS[0][0], sel = null;
const fmt = o => { const f = new Intl.DateTimeFormat("en-AU", {timeZone: TZ, ...o}); return t => t == null ? "none" : f.format(t * 1000).replace(/\u202f/g, " "); };
const clock = fmt({hour: "numeric", minute: "2-digit"}), hr = fmt({hour: "numeric"}), dayName = fmt({weekday: "short", day: "numeric", month: "short"});
const compass = d => ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"][Math.round(d / 22.5) % 16];
const save = (k, v) => { try { localStorage.setItem(k, v); } catch {} }, load = k => { try { return localStorage.getItem(k); } catch { return null; } };

function get(v, t, m = model) {
  if (!fc) return null;
  const i = Math.round((t - fc.time[0]) / 3600);
  return i < 0 ? null : fc[`${v}_${m}`]?.[i] ?? null;
}
const num = (v, u = "", d = 0) => v == null ? "no data" : v.toFixed(d) + u;
function fog(t) {                                     // 0 none, 1 possible, 2 likely
  const codes = MODELS.filter(([m]) => [45, 48].includes(get("weather_code", t, m))).length;
  const T = get("temperature_2m", t), D = get("dew_point_2m", t), w = get("wind_speed_10m", t);
  const damp = T != null && D != null && w != null && T - D < 1 && w < 10;
  return codes >= 2 || (codes && damp) ? 2 : codes || damp ? 1 : 0;
}
function agreement(v) {
  const x = v.filter(a => a != null); if (x.length < 2) return "";
  const s = Math.max(...x) - Math.min(...x); return s <= 25 ? "agree" : s <= 50 ? "differ" : "split";
}

function lightCard(name, t) {
  const rows = LAYERS.map(([k, n]) => { const v = MODELS.map(([m]) => get("cloud_cover_" + k, t, m)); return `<tr><th scope="row">${n}</th>${v.map(x => `<td>${x == null ? "–" : x + "%"}</td>`).join("")}<td>${agreement(v)}</td></tr>`; }).join("");
  const p = sun(t);
  if (LAYERS.every(([k]) => MODELS.every(([m]) => get("cloud_cover_" + k, t, m) == null))) return `<div class="card"><h3>${name}, ${clock(t)}</h3><div class="mute">${dayName(t)}, sun at ${Math.round(p.az)}° ${compass(p.az)}</div></div>`;
  return `<div class="card"><h3>${name}, ${clock(t)}</h3><div class="mute">${dayName(t)}, sun at ${Math.round(p.az)}° ${compass(p.az)}</div><table><tr><th>Cloud</th>${MODELS.map(m => `<th>${m[1]}</th>`).join("")}<th>Models</th></tr>${rows}</table></div>`;
}

function draw() {
  const t0 = localToUnix(date), n = night(date), W = Math.max($("scroll").clientWidth, HOURS * 27), cw = W / HOURS;
  const X = t => (t - t0) / 3600 * cw, T = i => t0 + i * 3600;
  const wx = Array.from({length: HOURS}, (_, i) => get("temperature_2m", T(i))).some(v => v != null);
  let y = 0, s = "", lab = "";
  const row = (h, name, sub = "", gap = 12) => { const top = y; lab += `<div style="top:${top}px">${name}${sub ? `<small>${sub}</small>` : ""}</div>`; y += h + gap; return top; };
  const text = (x, yy, v, c = "", a = "middle") => `<text x="${x}" y="${yy}" text-anchor="${a}" class="${c}">${v}</text>`;
  const curve = (f, col, w = 2) => { let d = "", on = false; for (let i = 0; i <= HOURS * 4; i++) { const q = t0 + i * 900, v = f(q); if (v == null) { on = false; continue; } d += (on ? "L" : "M") + X(q).toFixed(1) + " " + v.toFixed(1); on = true; } return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round"/>`; };
  const hourly = (v, sc) => q => { const i = Math.floor((q - t0) / 3600), a = get(v, T(i)), b = get(v, T(i + 1)), k = (q - T(i)) / 3600; return a == null ? null : k === 0 ? sc(a) : b == null ? null : sc(a + (b - a) * k); };

  let r = row(38, "Hour", "", 6);
  for (let i = 0; i < HOURS; i++) if (i % 3 === 0) s += text(X(T(i)) + 2, r + 32, i % 24 === 0 ? dayName(T(i)).split(",")[0] : hr(T(i)).replace(" ", ""), i % 24 === 0 ? "hi" : "", "start");
  r = row(18, "Light");
  for (let i = 0; i < HOURS * 4; i++) { const a = sun(t0 + i * 900 + 450).alt; s += `<rect x="${X(t0 + i * 900)}" y="${r}" width="${cw / 4 + .5}" height="18" fill="${a > 6 ? "#9ccfda" : a > -0.8 ? "#ffb38a" : a > -6 ? "#e0705c" : a > -12 ? "#6c5470" : a > -18 ? "#2f3f5a" : "#071317"}"/>`; }
  if (wx) for (const [k, name] of LAYERS) {
    r = row(75, name + " cloud", "", 8) + 18;
    MODELS.forEach(([m, mn], j) => { for (let i = 0; i < HOURS; i++) { const v = get("cloud_cover_" + k, T(i), m); if (v == null) continue; s += `<rect x="${X(T(i)) + .5}" y="${r + j * 19}" width="${cw - 1}" height="18" fill="${{low: "#e08014", mid: "#e8559a", high: "#1fa3dc"}[k]}" fill-opacity="${v < 10 ? .06 : .2 + v / 100 * .8}"/>`; if (v >= 10) s += `<text x="${X(T(i)) + cw / 2}" y="${r + j * 19 + 14}" text-anchor="middle" style="fill:${v >= 60 ? "#071317" : "#ecf3f0"};font-weight:600">${v}</text>`; } });
    lab += MODELS.map((m, j) => `<div style="top:${r + 1 + j * 19}px;color:var(--mute)">${m[1]}</div>`).join("");
  }
  if (wx) { r = row(44, "Rain", "mm per hour"); const mx = Math.max(4, ...Array.from({length: HOURS}, (_, i) => get("precipitation", T(i)) || 0));
    s += `<line x1="0" x2="${W}" y1="${r + 44}" y2="${r + 44}" stroke="var(--line)"/>`;
    for (let i = 0; i < HOURS; i++) { const v = get("precipitation", T(i)) || 0; if (v > 0) { const h = Math.max(2, v / mx * 30); s += `<rect x="${X(T(i)) + 3}" y="${r + 44 - h}" width="${cw - 6}" height="${h}" rx="2" fill="var(--tide)"/>`; if (v >= .5) s += text(X(T(i)) + cw / 2, r + 40 - h, v.toFixed(1), "hi"); } } }
  if (wx) { r = row(92, "Wind", "km/h, line<br>gusts dashed<br>arrows show<br>where it blows"); const mx = Math.max(60, ...Array.from({length: HOURS}, (_, i) => get("wind_gusts_10m", T(i)) || 0)), sc = v => r + 92 - v / mx * 66;
    for (const g of [0, 30, 60]) s += `<line x1="0" x2="${W}" y1="${sc(g)}" y2="${sc(g)}" stroke="var(--line)"/>` + (g ? text(2, sc(g) - 3, g, "", "start") : "");
    s += curve(hourly("wind_speed_10m", sc), "var(--ink)") + curve(hourly("wind_gusts_10m", sc), "var(--mute)").replace("<path", '<path stroke-dasharray="4 4"');
    for (let i = 0; i < HOURS; i += 2) { const d = get("wind_direction_10m", T(i)); if (d != null) s += `<path d="M0 -7L4 6L0 3L-4 6Z" fill="var(--ink)" transform="translate(${X(T(i)) + 7} ${r + 9}) rotate(${d + 180})"/>`; } }
  if (wx) { r = row(58, "Temperature", "°C"); const v = Array.from({length: HOURS}, (_, i) => get("temperature_2m", T(i))).filter(x => x != null), lo = Math.min(...v) - 1, hi = Math.max(...v) + 1;
    if (v.length) { const sc = a => r + 56 - (a - lo) / (hi - lo) * 38; s += curve(hourly("temperature_2m", sc), "var(--sun)"); for (let i = 1; i < HOURS; i += 4) { const a = get("temperature_2m", T(i)); if (a != null) s += text(X(T(i)), sc(a) - 6, Math.round(a) + "°", "hi"); } } }
  if (wx) r = row(20, "Fog risk");
  if (wx) for (let i = 0; i < HOURS; i++) { const f = fc && get("temperature_2m", T(i)) != null ? fog(T(i)) : -1; if (f >= 0) s += `<rect x="${X(T(i)) + .5}" y="${r + (f === 2 ? 0 : f ? 9 : 16)}" width="${cw - 1}" height="${f === 2 ? 20 : f ? 11 : 4}" fill="var(--ink)" fill-opacity="${f === 2 ? .95 : f ? .6 : .15}"/>`; }
  if (TIDES.ev.length) { r = row(84, "Tide", "metres from average sea level"); const hs = TIDES.ev.map(e => e[1]), lo = Math.min(...hs), hi = Math.max(...hs), sc = v => r + 66 - (v - lo) / (hi - lo) * 46;
    if (hs.length) { s += curve(q => { const v = tideAt(q); return v == null ? null : sc(v); }, "var(--tide)");
      for (const [t, h, high] of TIDES.ev) if (t >= t0 && t < T(HOURS)) { const x = Math.min(W - 34, Math.max(34, X(t))); s += text(x, high ? sc(h) - 6 : sc(h) + 15, `${clock(t).replace(" ", "")} ${h.toFixed(1)}`, "hi"); } } }
  r = row(92, "Milky Way core and moon", "height above horizon");
  { const sc = a => a < 0 ? null : r + 92 - a / 90 * 88;
    s += `<line x1="0" x2="${W}" y1="${r + 92}" y2="${r + 92}" stroke="var(--line)"/><line x1="0" x2="${W}" y1="${r + 48}" y2="${r + 48}" stroke="var(--line)"/>` + text(2, r + 45, "45°", "", "start");
    if (n.dark && n.dawn) s += `<rect x="${X(n.dark)}" y="${r}" width="${X(n.dawn) - X(n.dark)}" height="92" fill="#071317"/>` + text(X(n.dark) + 5, r + 14, "fully dark", "", "start");
    s += curve(t => sc(moon(t).alt), "var(--moon)") + curve(t => sc(core(t).alt), "var(--core)", 3);
    for (const [f, name] of [[core, "Core"], [moon, "Moon"]]) { let b = t0; for (let t = t0 + 7200; t < T(HOURS) - 7200; t += 900) if (f(t).alt > f(b).alt) b = t; if (f(b).alt > 0) s += text(X(b), Math.max(r + 28, sc(f(b).alt) + 18), name, "hi"); } }
  if (Aurora.A.kp.some(k => k.t + 10800 > t0 && k.t < T(HOURS))) { r = row(40, "Aurora", "Kp index");
    for (const k of Aurora.A.kp) { const a = Math.max(t0, k.t), b = Math.min(T(HOURS), k.t + 10800); if (b <= a) continue; const h = 2 + k.kp / 9 * 24; s += `<rect x="${X(a) + 1}" y="${r + 40 - h}" width="${X(b) - X(a) - 2}" height="${h}" fill="${k.kp >= Aurora.NEED ? "#5fd39a" : "var(--mute)"}" fill-opacity="${k.kp >= Aurora.NEED ? 1 : .5}"/>` + text((X(a) + X(b)) / 2, r + 36 - h, k.kp.toFixed(1), "hi"); } }
  const now = Date.now() / 1000;
  if (now > t0 && now < T(HOURS)) s += `<line x1="${X(now)}" x2="${X(now)}" y1="38" y2="${y}" stroke="var(--sun)" stroke-width="2"/>` + text(X(now) + 4, 14, "Now", "hi", "start");
  s += `<rect id="cur" y="38" width="${cw}" height="${y - 38}" fill="none" stroke="var(--ink)" stroke-width="1.5" rx="3"/>`;
  $("chart").setAttribute("width", W); $("chart").setAttribute("height", y); $("chart").innerHTML = s;
  $("labels").innerHTML = lab; $("labels").style.height = y + "px";
  $("chart").dataset.cw = cw;

  $("light").innerHTML = [["Sunrise", crossings(sun, -0.833, t0, t0 + 43200).find(c => c.up)?.t], ["Sunset", n.set], ["Next sunrise", n.rise]].map(a => a[1] ? lightCard(...a) : "").join("");
  const mv = n.moon.map(c => `${c.up ? "Rises" : "Sets"} ${clock(c.t)}`).join(", ") || "No rise or set";
  $("night").innerHTML = `<div class="card"><h3>Milky Way core</h3>${n.best ? `<dl><dt>Highest</dt><dd>${Math.round(n.best.alt)}° at ${clock(n.best.t)}</dd><dt>Look towards</dt><dd>${Math.round(n.best.az)}° ${compass(n.best.az)}</dd><dt>Dark, no moon</dt><dd>${n.start ? clock(n.start) + " to " + clock(n.end) : "No moonless time"}</dd></dl>` : `<p>Not visible on this night. The core doesn't get 10° above the horizon while the sky is fully dark. Pick a later date above to plan ahead.</p>`}</div>
  <div class="card"><h3>Darkness</h3><dl><dt>Sunset</dt><dd>${clock(n.set)}</dd><dt>Fully dark from</dt><dd>${clock(n.dark)}</dd><dt>Until</dt><dd>${clock(n.dawn)}</dd><dt>Sunrise</dt><dd>${clock(n.rise)}</dd></dl></div>
  <div class="card"><h3>Moon</h3><dl><dt>Phase</dt><dd>${n.phase.name}</dd><dt>Lit</dt><dd>${Math.round(n.phase.lit * 100)}%</dd><dt>Noon to noon</dt><dd>${mv}</dd></dl></div>`;
  aurora(n); times(); milky(n);
  $("tlh").textContent = `Hour by hour from ${dayName(t0)}`;
  pick(sel ?? (date === today ? Math.floor((now - t0) / 3600) : n.best && date > addDays(today, 7) ? Math.floor((n.best.t - t0) / 3600) : 12));
}

let mwDay = "";
function milky(n) {                                   // opens at the best core time that date, or now if it's today
  if (mwDay === date) return; mwDay = date;
  const a = localToUnix(date), z = localToUnix(addDays(date, 1)), now = Date.now() / 1000; let best = null;
  for (let t = a; t < z; t += 600) if (sun(t).alt < -18 && core(t).alt > 10 && (!best || core(t).alt > core(best).alt)) best = t;
  $("mwh").textContent = `Milky Way across ${dayName(a)}`;
  SkyView.setDay(a, z, best ?? (now > a && now < z ? now : a), {hr, clock, day: dayName, compass, lit: n.phase.lit});
}
const span = (a, b) => a && b ? `${clock(a)} to ${clock(b)}` : a || b ? clock(a || b) : "none";
function sunTimes(d) {                                // every light change from midnight to midnight
  const a = localToUnix(d), z = localToUnix(addDays(d, 1)), at = (h, up) => crossings(sun, h, a, z).find(c => c.up === up)?.t;
  let noon = a; for (let t = a; t < z; t += 60) if (sun(t).alt > sun(noon).alt) noon = t;
  return {a, z, at, noon, rise: at(-0.833, true), set: at(-0.833, false), moon: crossings(moon, -0.83, a, z)};
}
function times() {
  const s = sunTimes(date), {at} = s, dir = (f, t) => { const p = f(t); return `${Math.round(p.az)}° ${compass(p.az)}`; };
  const li = (c, n, sub, v) => `<li><i style="background:${c}"></i><span>${n}<small>${sub}</small></span><b>${v}</b></li>`;
  const C = ["#5a6f94", "#7d8fc4", "#5b8def", "#ffb347", "#ff8a6b"];
  const ph = moonPhase(s.a + 72000), mr = s.moon.find(c => c.up), ms = s.moon.find(c => !c.up);
  let full = null, dark = null;
  for (let i = 1, p = moonPhase(s.a).e; i < 24 * 31; i++) { const t = s.a + i * 3600, e = moonPhase(t).e; if (!full && p < 180 && e >= 180) full = t - 3600 * (e - 180) / (e - p); if (!dark && p > 300 && e < 60) dark = t - 3600 * e / (e + 360 - p); p = e; }
  $("sunh").textContent = `Sun and moon, ${dayName(s.a)}`;
  $("times").innerHTML = `<div class="card"><h3>Morning</h3><ul>${li(C[0], "Astronomical twilight", "First light, stars start to fade", span(at(-18, true), at(-12, true)))}${li(C[1], "Nautical twilight", "Horizon becomes visible", span(at(-12, true), at(-6, true)))}${li(C[2], "Blue hour", "Sun 6° to 4° below the horizon", span(at(-6, true), at(-4, true)))}${li(C[3], "Golden hour", "Sun 4° below to 6° above", span(at(-4, true), at(6, true)))}${li(C[4], "Sunrise", s.rise ? dir(sun, s.rise) : "", clock(s.rise))}</ul></div>
  <div class="card"><h3>Evening</h3><ul>${li(C[3], "Golden hour", "Sun 6° above to 4° below", span(at(6, false), at(-4, false)))}${li(C[4], "Sunset", s.set ? dir(sun, s.set) : "", clock(s.set))}${li(C[2], "Blue hour", "Sun 4° to 6° below the horizon", span(at(-4, false), at(-6, false)))}${li(C[1], "Nautical twilight", "Horizon fades", span(at(-6, false), at(-12, false)))}${li(C[0], "Astronomical twilight", "Fully dark when this ends", span(at(-12, false), at(-18, false)))}</ul></div>
  <div class="card"><h3>Moon and midday</h3><ul>${li("var(--moon)", "Moonrise", mr ? dir(moon, mr.t) : "Doesn't rise on this date", mr ? clock(mr.t) : "none")}${li("var(--moon)", "Moonset", ms ? dir(moon, ms.t) : "Doesn't set on this date", ms ? clock(ms.t) : "none")}${li("var(--moon)", ph.name, "At 8 pm", Math.round(ph.lit * 100) + "% lit")}${li("#fff", "Next full moon", "", full ? dayName(full) : "–")}${li("#071317", "Next new moon", "Darkest nights", dark ? dayName(dark) : "–")}${li("#9ccfda", "Sun at its highest", Math.round(sun(s.noon).alt) + "° above the horizon", clock(s.noon))}</ul></div>`;
  $("fort").innerHTML = `<tr>${["Date", "Sunrise", "Sunset", "Evening golden hour", "Fully dark", "Moonrise", "Moonset", "Moon lit"].map(x => `<th scope="col">${x}</th>`).join("")}</tr>` + Array.from({length: 14}, (_, i) => { const d = addDays(date, i), a = localToUnix(d), z = localToUnix(addDays(d, 1)), cs = crossings(sun, -0.833, a, z), e = h => crossings(sun, h, a + 43200, z)[0]?.t, m = crossings(moon, -0.83, a, z), f = c => c ? clock(c.t) : "–"; return `<tr><th scope="row">${dayName(a)}</th>${[f(cs.find(c => c.up)), f(cs.find(c => !c.up)), span(e(6), e(-4)), clock(e(-18)), f(m.find(c => c.up)), f(m.find(c => !c.up)), Math.round(moonPhase(a + 72000).lit * 100) + "%"].map(x => `<td>${x}</td>`).join("")}</tr>`; }).join("");
}
function tab(k) {
  if (!document.getElementById(k + "-s")) k = "map";
  for (const b of $("tabs").children) { const on = b.dataset.t === k; b.setAttribute("aria-selected", on); $(b.dataset.t + "-s").hidden = !on; }
  save("tab", k); if (k === "map") SkyMap.resize(); if (k === "stars") SkyView.show(); else SkyView.stop(); if (k === "hours") { draw(); $("scroll").scrollLeft = sel * $("chart").dataset.cw - 80; }
}
function aurora(n) {
  const {A} = Aurora, a = n.dark ?? n.set, b = n.dawn ?? n.rise, k = Aurora.best(a, b), sg = v => (v > 0 ? "+" : "") + v;
  if (!A.ok) { $("aurora").innerHTML = `<div class="card"><p>Aurora data hasn't loaded.</p></div>`; return; }
  const ahead = A.kp.filter(x => x.t + 10800 > Date.now() / 1000).slice(0, 24), dark = x => sun(x.t + 5400).alt < -12;
  $("aurora").innerHTML = `<div class="card"><h3>Night of ${dayName(n.set)}</h3><dl><dt>Rating</dt><dd>${Aurora.rate(k?.kp)}</dd>${k ? `<dt>Peak Kp in the dark</dt><dd>${k.kp.toFixed(1)}, ${clock(Math.max(a, k.t))} to ${clock(Math.min(b, k.t + 10800))}</dd>` : ""}<dt>Moon</dt><dd>${Math.round(n.phase.lit * 100)}% lit</dd><dt>Look towards</dt><dd>South, low on the horizon</dd></dl>${k ? "" : `<p class="mute">Kp forecasts reach about three days ahead.</p>`}</div>
  <div class="card"><h3>Right now</h3><dl><dt>Kp</dt><dd>${A.now == null ? "no data" : A.now.toFixed(1)}</dd><dt>Bz</dt><dd>${A.bz == null ? "no data" : sg(A.bz) + " nT, " + (A.bz <= -5 ? "helping" : A.bz < 0 ? "slightly helping" : "not helping")}</dd><dt>Solar wind</dt><dd>${A.speed == null ? "no data" : A.speed + " km/s"}</dd><dt>Aurora to the south</dt><dd>${A.oval == null ? "no data" : A.oval + "% at best"}</dd></dl></div>
  <div class="card wide"><h3>Kp forecast</h3><span class="mute">Green bars are dark hours here. ${Aurora.NEED > 9 ? "This place is too far north for aurora, apart from the rarest storms." : `From this far south, a camera starts to have a chance at about Kp ${Math.max(2, Aurora.NEED).toFixed(0)}.`}</span><div class="scroll" style="overflow-x:auto"><div class="kp" style="min-width:${ahead.length * 38}px">${ahead.map(x => `<div class="${dark(x) ? "n" : ""}">${x.kp.toFixed(1)}<i style="height:${4 + x.kp / 9 * 44}px"></i>${hr(x.t).replace(" ", "")}<br><span class="mute">${dayName(x.t).slice(0, 3)}</span></div>`).join("")}</div></div></div>`;
}

function pick(i) {
  sel = Math.max(0, Math.min(HOURS - 1, i));
  const t = localToUnix(date) + sel * 3600, c = core(t), m = moon(t), td = tideAt(t);
  SkyMap.setHour(sel, t, model);
  $("cur").setAttribute("x", sel * $("chart").dataset.cw);
  const three = k => MODELS.map(([id]) => { const v = get("cloud_cover_" + k, t, id); return v == null ? "–" : v + "%"; }).join(" / ");
  const wd = get("wind_direction_10m", t), vis = get("visibility", t, "gfs_seamless"), has = get("temperature_2m", t) != null;
  const items = [["High cloud", three("high")], ["Mid cloud", three("mid")], ["Low cloud", three("low")], ["Wind", num(get("wind_speed_10m", t), " km/h") + (wd == null ? "" : " from " + compass(wd))], ["Gusts", num(get("wind_gusts_10m", t), " km/h")], ["Rain", num(get("precipitation", t), " mm", 1)], ["Temperature", num(get("temperature_2m", t), "°C")], ["Dew point", num(get("dew_point_2m", t), "°C")], ["Fog risk", has ? ["low", "possible", "likely"][fog(t)] : "no data"], ["Visibility (American)", vis == null ? "no data" : vis > 24000 ? "24 km or more" : (vis / 1000).toFixed(1) + " km"], ["Storm energy (CAPE)", num(get("cape", t), " J/kg")], ["Tide", td == null ? "no data" : (td > 0 ? "+" : "") + td.toFixed(1) + " m"], ["Core", c.alt > 0 ? `${Math.round(c.alt)}° high, ${compass(c.az)}` : "below horizon"], ["Moon", m.alt > 0 ? `${Math.round(m.alt)}° high, ${compass(m.az)}` : "below horizon"]];
  const kp = Aurora.at(t); if (kp != null) items.push(["Aurora", `Kp ${kp.toFixed(1)}`]);
  $("read").innerHTML = `<b>${dayName(t)}, ${hr(t)}</b>${has ? `<span class="mute" style="grid-column:1/-1">Cloud figures are European / American / German.</span>` : ""}` + items.filter(([, v]) => has || !/^(no data|– \/ – \/ –)$/.test(v)).filter(([a]) => a !== "Tide" || TIDES.ev.length).map(([a, b]) => `<span><span class="mute">${a}</span> ${b}</span>`).join("");
}

function setDate(d) {
  if (!/^\d{4}-\d\d-\d\d$/.test(d)) return;
  try { sessionStorage.setItem("date", d); } catch {}
  date = d; sel = null; $("date").value = d;
  $("days").innerHTML = Array.from({length: 7}, (_, i) => { const k = addDays(today, i); return `<button data-d="${k}" aria-pressed="${k === d}">${i ? dayName(localToUnix(k, 12)) : "Today"}</button>`; }).join("");
  const late = d > addDays(today, 7);
  if (fc) $("msg").textContent = late ? "Weather forecasts only reach about a week ahead, so this date shows the night sky only." : "";
  draw();
  $("scroll").scrollLeft = sel * $("chart").dataset.cw - 80;
}
const stamp = at => $("sub").textContent = `${PLACE.state ? PLACE.state + ". " : ""}Times are local to this place. Forecast loaded ${dayName(at)}, ${clock(at)}.`;
async function refresh() {
  $("refresh").disabled = true;
  try {
    const r = await fetch(URL_); if (!r.ok) throw new Error("status " + r.status);
    fc = (await r.json()).hourly; const at = Date.now() / 1000; save("fc", JSON.stringify({at, fc, k: LAT + "," + LON})); stamp(at); $("blocked").hidden = true; setDate(date);
  } catch (e) {
    $("blocked").hidden = !!fc;
    const online = /^https?:$/.test(location.protocol) && window.top === window;   // the real website, so the cause is the connection
    if (online) $("blocked").firstElementChild.innerHTML = "<b>Can't load live weather</b><p>Check your internet connection, then press Refresh.</p>";
    else $("blockmore").textContent = "If you're already in Safari or Chrome, check your internet connection and press Refresh.";
    $("msg").textContent = fc ? "Couldn't reach the forecast service, so this is the last forecast saved on this device." : "Live data hasn't loaded.";
  }
  $("refresh").disabled = false;
}
$("model").innerHTML = MODELS.map(m => `<option value="${m[0]}">${m[1]} model</option>`).join("");
$("model").onchange = e => { model = e.target.value; save("model", model); draw(); };
{ const m = load("model"); if (MODELS.some(x => x[0] === m)) $("model").value = model = m; }
$("days").onclick = e => { const b = e.target.closest("button"); if (b) setDate(b.dataset.d); };
$("date").onchange = e => setDate(e.target.value);
const all = () => { refresh(); SkyMap.loadLive(); Aurora.load().then(draw); loadTides().then(draw).catch(() => {}); };
$("refresh").onclick = all;
Places.init(); SkyMap.init(); SkyView.init(); $("tabs").onclick = e => { const b = e.target.closest("button"); if (b) tab(b.dataset.t); }; SkyMap.onHour = pick;
const at = e => Math.floor((e.clientX - $("chart").getBoundingClientRect().left) / $("chart").dataset.cw);
$("chart").onclick = e => pick(at(e));
$("chart").onpointermove = e => { if (e.pointerType === "mouse") pick(at(e)); };
$("scroll").onkeydown = e => { const k = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (k) { e.preventDefault(); pick(sel + k); } };
try { const c = JSON.parse(load("fc")); if (c?.fc && c.k === LAT + "," + LON) { fc = c.fc; stamp(c.at); } } catch {}
let lastW = innerWidth; addEventListener("resize", () => { if (innerWidth !== lastW) { lastW = innerWidth; draw(); SkyView.show(); } });
let loaded = Date.now();
document.addEventListener("visibilitychange", () => {   // reopened from the Home Screen
  if (document.hidden) return;
  if (ymd(Date.now() / 1000) !== today) return location.reload();
  if (Date.now() - loaded > 15 * 6e4) { loaded = Date.now(); all(); }
});
if (document.querySelector('link[rel=manifest]') && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
{ let d = today; try { const k = sessionStorage.getItem("date"); if (k > today) d = k; } catch {} setDate(d); } tab(load("tab") || "map"); all();
}

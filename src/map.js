// Satellite map with five views. Cloud, rain and wind are forecasts by hour; radar runs from two hours ago into the rain forecast; satellite covers the past two hours.
const SkyMap = (() => {
  const $ = i => document.getElementById(i), LA = 13, LO = 15, N = LAT + 2, S = LAT - 2, W = LON - 3.85, E = LON + 3.85, PX = 300, AHEAD = 12;
  const lats = Array.from({length: LA}, (_, i) => +(N - i / 3).toFixed(2)), lons = Array.from({length: LO}, (_, i) => +(W + i * .55).toFixed(2));
  const LAY = [["cloud_cover_low", "Low cloud", [224, 128, 20]], ["cloud_cover_mid", "Mid cloud", [232, 85, 154]], ["cloud_cover_high", "High cloud", [31, 163, 220]], ["precipitation", "Rain", [40, 120, 255]], ["wind_speed_10m", "Average wind", [255, 120, 90]], ["wind_gusts_10m", "Gusts", [255, 120, 90]]];
  const VIEWS = {cloud: ["cloud_cover_low", "cloud_cover_mid", "cloud_cover_high"], rain: ["precipitation"], wind: ["wind_speed_10m", "wind_gusts_10m"], radar: [], satellite: []};
  const CSTEP = [[10, .3], [30, .5], [50, .68], [70, .82], [90, .95]];           // cloud %, opacity
  const RSTEP = [[.1, [150, 214, 255]], [.5, [60, 155, 255]], [2, [30, 80, 225]], [5, [255, 210, 60]], [10, [255, 85, 50]]];   // mm per hour
  const on = {cloud_cover_low: true, cloud_cover_mid: true, cloud_cover_high: true, precipitation: true, wind_speed_10m: true, wind_gusts_10m: false};
  let only = "all", minis = null, visible = true, withRadar = false, arrows = null, arrowKey = "";
  const fcMode = () => VIEWS[mode].length > 0;
  const grids = {}, over = {};
  let hour = 0, map, mode = "cloud", t = 0, model = "", frames = [], host = "", fi = 0, radar = [], sat = null, latest = {}, timer = null, fails = 0;
  const mercY = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360));

  function init() {
    map = L.map("map", {scrollWheelZoom: false, minZoom: 7, maxZoom: 15}).setView([LAT, LON], 8);
    map.attributionControl.setPrefix(false);
    map.createPane("live").style.zIndex = 250; map.createPane("rad").style.zIndex = 260; map.createPane("names").style.zIndex = 450; map.getPane("names").style.pointerEvents = "none";
    const base = "https://server.arcgisonline.com/ArcGIS/rest/services/";
    const b = L.tileLayer(base + "World_Imagery/MapServer/tile/{z}/{y}/{x}", {attribution: "Imagery: Esri and partners"}).addTo(map);
    b.on("tileerror", () => { if (++fails === 4) $("mapmsg").textContent = "Map pictures are being blocked in this window. Open the page in Safari or Chrome."; }).on("tileload", () => { fails = -1e9; $("mapmsg").textContent === "" || ($("mapmsg").textContent = ""); });
    L.tileLayer(base + "Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {pane: "names"}).addTo(map);
    L.circleMarker([LAT, LON], {radius: 7, color: "#10252b", weight: 2, fillColor: "#ff8a6b", fillOpacity: 1}).bindTooltip(document.createTextNode(PLACE.name).textContent.replace(/[&<>]/g, ""), {permanent: true, direction: "right", offset: [8, 0]}).addTo(map);
    map.on("click", e => {                            // tap anywhere to save that spot
      const f = document.createElement("form"); f.className = "pin"; f.innerHTML = '<label for="pinname">Name this spot</label><input id="pinname" maxlength="40" autocomplete="off"><button>Save and use</button><span role="status"></span>';
      f.onsubmit = async v => { v.preventDefault(); f.lastChild.textContent = "Checking…"; if (!await Places.spot(e.latlng.lat, e.latlng.lng, f.querySelector("input").value.trim())) f.lastChild.textContent = document.getElementById("psay").textContent; };
      L.popup({autoPanPaddingTopLeft: [60, 70], autoPanPaddingBottomRight: [20, 20]}).setLatLng(e.latlng).setContent(f).openOn(map);
    });
    $("mode").onclick = e => { const b = e.target.closest("button"); if (!b) return; mode = b.dataset.m; stop(); if (mode === "radar") fi = 0; else if (mode === "satellite") fi = Math.max(0, frames.length - 1); ui(); show(); if (mode === "radar" && !matchMedia("(prefers-reduced-motion:reduce)").matches) play(); };
    $("layers").onclick = e => { const b = e.target.closest("button"); if (!b) return; const k = b.dataset.k;
      if (mode === "wind") { on.wind_speed_10m = k === "wind_speed_10m"; on.wind_gusts_10m = !on.wind_speed_10m; }
      else if (mode === "cloud") only = k; else if (k === "vis" || k === "ir") visible = k === "vis"; else if (k === "wr") withRadar = !withRadar; else on[k] = !on[k];
      ui(); show(); };
    $("time").oninput = e => { stop(); step(+e.target.value); };
    $("play").onclick = () => timer ? stop() : play();
    ui();
  }
  function stop() { clearInterval(timer); timer = null; $("play").textContent = "Play"; }
  function play() {                                   // loops, resting on "now" and on the last picture
    stop(); $("play").textContent = "Pause"; let hold = 0;
    timer = setInterval(() => { if ($("map-s").hidden || hold-- > 0) return; const x = $("time"), v = +x.value >= +x.max ? 0 : +x.value + 1; step(v); hold = v === +x.max || mode === "radar" && v === frames.length - 1 ? 2 : 0; }, 550);
  }
  let onHour = () => {};
  function step(v) { $("time").value = v; if (fcMode()) onHour(v); else { fi = v; show(); } }
  function ui() {
    for (const b of $("mode").children) b.setAttribute("aria-pressed", b.dataset.m === mode);
    const L_ = mode === "satellite" ? [["vis", "Visible, daytime", "", visible], ["ir", "Infrared, day and night", "", !visible], ["wr", "Add radar", "", withRadar]]
      : mode === "cloud" ? [["all", "All three", "", only === "all"], ...LAY.slice(0, 3).map(([k, n, c]) => [k, n, `rgb(${c})`, only === k])]
      : mode === "wind" ? LAY.slice(4).map(([k, n]) => [k, n, "", on[k]]) : [];
    $("layers").innerHTML = L_.map(([k, n, c, p]) => `<button data-k="${k}" aria-pressed="${p}">${c ? `<i style="background:${c}"></i>` : ""}${n}</button>`).join("");
    $("time").max = fcMode() ? 35 : mode === "radar" && frames.length ? frames.length + AHEAD - 1 : Math.max(0, frames.length - 1);
    const all = mode === "cloud" && only === "all"; $("minis").hidden = !all; $("bigmap").hidden = all; $("map").classList.toggle("dim", mode !== "satellite");
    if (all) mini(); else map?.invalidateSize();
    const key = (c, n) => `<span><i style="background:${c}"></i>${n}</span>`, shades = c => CSTEP.map(([v, o], i) => key(`rgba(${c},${o})`, i < 4 ? `${v} to ${CSTEP[i + 1][0]}%` : "over 90%")).join("");
    $("key").innerHTML = mode === "cloud" ? all ? "" : "Sky covered: " + shades(LAY.find(l => l[0] === only)[2])
      : mode === "rain" || mode === "radar" ? (mode === "radar" ? "Forecast hours, mm: " : "Rain, mm per hour: ") + RSTEP.map(([v, c], i) => key(`rgb(${c})`, i < 4 ? `${v} to ${RSTEP[i + 1][0]}` : "over 10")).join("") : "";
    $("ticks").innerHTML = mode === "radar" ? `<span style="width:${(frames.length - 1) / (frames.length + AHEAD - 1) * 100}%">2 hours ago</span><span>Now, then forecast</span><span>+${AHEAD} hours</span>` : fcMode() ? "<span>Midnight</span><span>Midday</span><span>Midnight</span><span>Midday</span>" : "<span>2 hours ago</span><span>Latest</span>";
    $("time").value = fcMode() ? hour : fi;
  }
  function mini() {                                   // low, mid and high side by side, moving together
    if (minis) { minis.forEach(m => m.map.invalidateSize()); return; }
    const base = "https://server.arcgisonline.com/ArcGIS/rest/services/"; let busy = false;
    minis = LAY.slice(0, 3).map(([k, n, c]) => {
      const m = L.map("mini-" + k, {scrollWheelZoom: false, zoomControl: false, attributionControl: false, minZoom: 6, maxZoom: 13}).setView([LAT, LON], 7);
      m.createPane("names").style.zIndex = 450; m.getPane("names").style.pointerEvents = "none";
      L.tileLayer(base + "World_Imagery/MapServer/tile/{z}/{y}/{x}").addTo(m); L.tileLayer(base + "Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {pane: "names"}).addTo(m);
      L.circleMarker([LAT, LON], {radius: 6, color: "#10252b", weight: 2, fillColor: "#fff", fillOpacity: 1}).addTo(m);
      return {k, c, map: m, over: null};
    });
    minis.forEach(a => a.map.on("move", () => { if (busy) return; busy = true; minis.forEach(b => b !== a && b.map.setView(a.map.getCenter(), a.map.getZoom(), {animate: false})); busy = false; }));
  }
  function near(g, k, i) {                            // value at the grid point at the chosen place
    return g.d[Math.round((N - LAT) * 3) * LO + Math.round((LON - W) / .55)][k][i];
  }
  async function grid(m) {
    const have = grids[m]; if (have && (have.wait || Date.now() - have.at < 36e5)) return;
    grids[m] = {wait: true, at: 0};
    try {
      const q = lats.flatMap(a => lons.map(o => [a, o]));
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${q.map(x => x[0])}&longitude=${q.map(x => x[1])}&hourly=${LAY.map(l => l[0])},wind_direction_10m&models=${m}&timeformat=unixtime&timezone=${encodeURIComponent(TZ)}&forecast_days=8`);
      if (!r.ok) throw new Error(r.status);
      const d = await r.json(); grids[m] = {at: Date.now(), t0: d[0].hourly.time[0], d: d.map(x => x.hourly)};
    } catch { delete grids[m]; $("cap").textContent = "Couldn't load the forecast cloud map. Press Refresh to try again."; return; }
    show();
  }
  function paint(g, k, i, rgb) {                      // smooth the grid into a picture
    const c = document.createElement("canvas"); c.width = c.height = PX; const x = c.getContext("2d"), im = x.createImageData(PX, PX), top = mercY(N), bot = mercY(S);
    for (let py = 0; py < PX; py++) {
      const la = (Math.atan(Math.exp(top + (bot - top) * (py + .5) / PX)) * 360 / Math.PI) - 90, fy = (N - la) * 3, y0 = Math.min(LA - 2, Math.max(0, Math.floor(fy))), v = fy - y0;
      for (let px = 0; px < PX; px++) {
        const fx = (px + .5) / PX * (LO - 1), x0 = Math.min(LO - 2, Math.floor(fx)), u = fx - x0, at = (a, b) => g.d[a * LO + b][k][i] ?? 0;
        const val = (at(y0, x0) * (1 - u) + at(y0, x0 + 1) * u) * (1 - v) + (at(y0 + 1, x0) * (1 - u) + at(y0 + 1, x0 + 1) * u) * v;
        const o = (py * PX + px) * 4, edge = Math.min(1, Math.min(px, py, PX - 1 - px, PX - 1 - py) / 20); let c3 = rgb, al = 0;
        if (k === "precipitation") { for (const [m, c] of RSTEP) if (val >= m) { c3 = c; al = .82; } } else if (k.startsWith("wind")) al = Math.min(.82, val / 106); else for (const [m, q] of CSTEP) if (val >= m) al = q;
        im.data[o] = c3[0]; im.data[o + 1] = c3[1]; im.data[o + 2] = c3[2]; im.data[o + 3] = 255 * al * edge;
      }
    }
    x.putImageData(im, 0, 0); return c.toDataURL();
  }
  function show() {
    if (!map) return;
    const fcast = fcMode(), g0 = grids[model], all = mode === "cloud" && only === "all";
    const fh = mode === "radar" && frames.length && fi >= frames.length ? (Math.floor(frames.at(-1).time / 3600) + 1 + fi - frames.length) * 3600 : 0;   // a forecast hour after the radar ends
    if (minis && all) for (const m of minis) { const i = g0?.d ? Math.round((t - g0.t0) / 3600) : -1, v = i >= 0 ? near(g0, m.k, i) : null; $("now-" + m.k).textContent = v == null ? "" : v + "% at " + PLACE.name;
      if (v == null) { m.over?.remove(); m.over = null; continue; } const url = paint(g0, m.k, i, m.c); m.over ? m.over.setUrl(url) : m.over = L.imageOverlay(url, [[S, W], [N, E]], {interactive: false}).addTo(m.map); }
    for (const [k, , rgb] of LAY) {
      const g = grids[model], i = g?.d ? Math.round(((fh || t) - g.t0) / 3600) : -1, ok = !all && (fh ? k === "precipitation" : VIEWS[mode].includes(k) && (mode === "cloud" ? only === k : on[k])) && i >= 0 && g.d[0][k][i] != null;
      if (!ok) { over[k]?.remove(); continue; }
      const url = paint(g, k, i, rgb);
      over[k] ? over[k].setUrl(url) : over[k] = L.imageOverlay(url, [[S, W], [N, E]], {interactive: false});
      if (!map.hasLayer(over[k])) over[k].addTo(map);
    }
    wind();
    radar.forEach((l, j) => { const want = mode === "radar" || mode === "satellite" && withRadar; if (want && !map.hasLayer(l)) l.addTo(map); if (!want) l.remove(); l.setOpacity(want && j === fi ? .8 : 0); });
    const nm = {ecmwf_ifs025: "European", gfs_seamless: "American", icon_seamless: "German"}[model], when = new Intl.DateTimeFormat("en-AU", {timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit"});
    if (fh && !g0) grid(model);
    const stampAt = fh || (fcast ? t : mode === "radar" ? frames[fi]?.time : 0), tag = fh ? "Forecast" : mode === "radar" ? "Radar" : fcast ? "Forecast" : "";
    $("stamp").hidden = !stampAt; if (stampAt) $("stamp").innerHTML = `<b>${when.format(stampAt * 1000)}</b> ${tag}`; $("stamp").className = fh ? "fc" : "";
    if (fcast) {
      sat?.remove(); sat = null;
      const g = grids[model];
      if (!g) grid(model);
      const i = g?.d ? Math.round((t - g.t0) / 3600) : 0;
      $("cap").textContent = !g?.d ? "Loading the forecast cloud map…" : g.d[0].cloud_cover_low[i] == null ? "No forecast this far ahead. Choose a day within the next week." : `${when.format(t * 1000)}, ${nm} model. ${{cloud: "Stronger colour means more of the sky is covered at that height.", rain: "Forecast rain for the hour. Deeper blue is heavier. For rain falling now, use Radar.", wind: `Numbers are ${on.wind_gusts_10m ? "gusts" : "average speed"} in km/h. Arrows point where the wind is blowing to.`}[mode]}`;
    } else {
      if (fh) { sat?.remove(); sat = null; $("cap").textContent = `${when.format(fh * 1000)}: forecast rain from the ${nm} model, not radar.`; return; }
      const f = frames[fi]; if (!f) { $("cap").textContent = "Loading live satellite and radar…"; return; }
      const satOn = mode === "satellite", day = visible, top = day ? latest.vis : latest.ir, st = Math.min(f.time, top || 0), iso = new Date(st * 1000).toISOString().slice(0, 19) + "Z";
      const name = day ? "Himawari_AHI_Band3_Red_Visible_1km" : "Himawari_AHI_Band13_Clean_Infrared", lv = day ? 7 : 6;
      const url = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${name}/default/${iso}/GoogleMapsCompatible_Level${lv}/{z}/{y}/{x}.png`;
      if (!top || !satOn) { sat?.remove(); sat = null; }
      else if (sat?._url !== url) { const old = sat; sat = L.tileLayer(url, {pane: "live", maxNativeZoom: lv, opacity: day ? .8 : .6, className: day ? "screen" : "", attribution: "Himawari-9: NASA GIBS"}).addTo(map); sat.once("load", () => old?.remove()); setTimeout(() => old?.remove(), 1500); }
      const w = u => when.format(u * 1000), rad = mode === "radar" || withRadar ? `Radar at ${w(f.time)}. ` : "";
      $("cap").textContent = (satOn ? !top ? "Satellite pictures aren't available right now. " : `Satellite at ${w(st)}. ${!day ? "Coloured areas are the coldest, highest cloud tops. " : sun(st).alt < 5 ? "It's dark, so choose Infrared to see cloud. " : ""}` : "") + rad + (mode === "radar" ? "After now, the map switches to forecast rain." : "The slider covers the past two hours.");
    }
  }
  function wind() {                                   // arrows with speeds on every second grid point
    const g = grids[model], i = g?.d ? Math.round((t - g.t0) / 3600) : -1, k = on.wind_gusts_10m ? "wind_gusts_10m" : "wind_speed_10m";
    const key = mode === "wind" && g?.d && g.d[0][k]?.[i] != null ? `${model}${i}${k}${g.at}` : "";
    if (key === arrowKey) return; arrowKey = key; arrows?.remove(); arrows = null; if (!key) return;
    arrows = L.layerGroup();
    for (let a = 0; a < LA; a += 2) for (let o = 0; o < LO; o += 2) { const h = g.d[a * LO + o], v = h[k][i], d = h.wind_direction_10m[i]; if (v == null || d == null) continue;
      L.marker([lats[a], lons[o]], {interactive: false, keyboard: false, icon: L.divIcon({className: "wind", iconSize: [40, 40], html: `<svg width="22" height="22" viewBox="-11 -11 22 22"><path d="M0 -10L6 8L0 4L-6 8Z" transform="rotate(${d + 180})"/></svg>${Math.round(v)}`})}).addTo(arrows); }
    arrows.addTo(map);
  }
  async function loadLive() {
    try {
      const d = await (await fetch("https://api.rainviewer.com/public/weather-maps.json")).json();
      radar.forEach(l => l.remove()); host = d.host; frames = d.radar.past; fi = frames.length - 1;
      radar = frames.map(f => L.tileLayer(`${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, {pane: "rad", maxNativeZoom: 7, opacity: 0, attribution: 'Radar: <a href="https://www.rainviewer.com/">RainViewer</a>'}));
      const t10 = Math.floor(Date.now() / 6e5) * 600, ok = u => new Promise(r => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = u; });
      const tiles = (z, r) => { const n = 2 ** z, x = Math.floor((LON + 180) / 360 * n), y = Math.floor((1 - mercY(LAT) / Math.PI) / 2 * n), o = []; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) o.push(`${z}/${y + a}/${x + b}`); return o; };
      const newest = async (name, lv, tiles) => {       // the newest picture NASA has published for this band
        for (let k = 2; k < 13; k++) { const s = t10 - k * 600; if ((await Promise.all(tiles.map(tile => ok(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${name}/default/${new Date(s * 1000).toISOString().slice(0, 19)}Z/GoogleMapsCompatible_Level${lv}/${tile}.png`)))).every(Boolean)) return s; }
        return 0;
      };
      const [ir, vis] = await Promise.all([newest("Himawari_AHI_Band13_Clean_Infrared", 6, tiles(6, 0)), newest("Himawari_AHI_Band3_Red_Visible_1km", 7, tiles(7, 1))]);
      latest = {ir, vis};
    } catch { if (!fcMode()) $("cap").textContent = "Couldn't load live radar. Press Refresh to try again."; return; }
    ui(); show();
  }
  return {init, loadLive, setHour(i, unix, m) { hour = i; t = unix; model = m; if (fcMode()) { $("time").value = i; show(); } }, set onHour(f) { onHour = f; }, resize() { map?.invalidateSize(); if (minis && !$("minis").hidden) minis.forEach(m => m.map.invalidateSize()); }};
})();

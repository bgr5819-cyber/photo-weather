// The Milky Way over 24 hours, as two half-domes: facing east and facing west.
// Horizon is the flat edge, straight up is the top. The band is drawn from its real position, not photographed.
const SkyView = (() => {
  const $ = i => document.getElementById(i), D = Math.PI / 180;
  const STARS = [["Sirius", 101.29, -16.72, 3], ["Canopus", 95.99, -52.70, 3], ["", 219.90, -60.83, 2.6], ["Pointers", 210.96, -60.37, 2.3], ["Antares", 247.35, -26.43, 2.4], ["Vega", 279.23, 38.78, 2.6], ["Altair", 297.70, 8.87, 2.3], ["Fomalhaut", 344.41, -29.62, 2.2], ["Achernar", 24.43, -57.24, 2.5], ["Rigel", 78.63, -8.20, 2.6], ["Betelgeuse", 88.79, 7.41, 2.5], ["Procyon", 114.83, 5.22, 2.4], ["Spica", 201.30, -11.16, 2.3], ["Arcturus", 213.92, 19.18, 2.7], ["Aldebaran", 68.98, 16.51, 2.3], ["Regulus", 152.09, 11.97, 2], ["", 263.40, -37.10, 2], ["", 276.04, -34.38, 1.9],
    ["", 186.65, -63.10, 2.4], ["", 191.93, -59.69, 2.3], ["Southern Cross", 187.79, -57.11, 2.1], ["", 183.79, -58.75, 1.8]];
  const CROSS = [[18, 20], [19, 21]], CLOUDS = [["LMC", 80.9, -69.8, 5], ["SMC", 13.2, -72.8, 3]];
  const gal = (l, b) => { const x = 122.932 - l; return [mod(192.859 + Math.atan2(cos(b) * sin(x), sin(b) * cos(27.128) - cos(b) * sin(27.128) * cos(x)) / R), Math.asin(sin(b) * sin(27.128) + cos(b) * cos(27.128) * cos(x)) / R]; };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const BAND = [];                                   // [ra, dec, size in degrees, brightness, warm]
  for (let l = -180; l < 180; l += 2.5) {
    const near = Math.exp(-((l / 42) ** 2)), bulge = Math.exp(-((l / 11) ** 2)), wide = 4 + 5 * near + 5 * bulge;
    for (let k = -3; k <= 3; k++) {
      const b = k / 3 * wide + (rnd() - .5) * 2, fall = Math.exp(-((k / 2) ** 2)), rift = l > -15 && l < 75 && Math.abs(b - 1.5) < 1.8 ? .12 : 1;
      BAND.push([...gal(l + (rnd() - .5) * 2, b), 4 + 3 * near + 2 * bulge, (.16 + .4 * near + .5 * bulge) * fall * rift * (.7 + .6 * rnd()), near]);
    }
  }
  const DUST = Array.from({length: 1500}, () => { const l = (rnd() + rnd() - 1) * 180, b = (rnd() + rnd() + rnd() - 1.5) * 16; return [...gal(l, b), .5 + rnd() * .7, .3 + rnd() * .5]; });
  const FIELD = Array.from({length: 350}, () => [rnd() * 360, Math.asin(rnd() * 2 - 1) / R, .5 + rnd() * .8, .25 + rnd() * .5]);
  const spr = c => { const s = document.createElement("canvas"); s.width = s.height = 64; const x = s.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(.5, `rgba(${c},.35)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return s; };
  const COOL = spr("190,205,235"), WARM = spr("255,226,180");
  let a = 0, t = 0, end = 0, raf = null, info = {};

  const mix = (p, q, k) => p.map((v, i) => Math.round(v + (q[i] - v) * k));
  function skyCol(alt) {                              // [top, horizon] by sun height
    const S = [[-18, [4, 9, 16], [12, 22, 32]], [-12, [9, 18, 36], [32, 48, 70]], [-6, [24, 48, 88], [150, 104, 100]], [0, [62, 110, 152], [236, 168, 130]], [8, [84, 146, 190], [176, 208, 220]]];
    if (alt <= -18) return S[0].slice(1); for (let i = 1; i < S.length; i++) if (alt < S[i][0]) { const k = (alt - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); return [mix(S[i - 1][1], S[i][1], k), mix(S[i - 1][2], S[i][2], k)]; } return S[4].slice(1);
  }
  function view(id, face) {
    const c = $(id), W = c.clientWidth; if (!W) return; const dpr = Math.min(2, devicePixelRatio || 1), rad = W / 2 - 4, top = 22, H = rad + top + 44;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = H + "px"; }
    const x = c.getContext("2d"), cx = W / 2, cy = top + rad; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const P = h => { const d = (h.az - face) * D, ca = Math.cos(h.alt * D), z = ca * Math.cos(d); if (z < -.12) return null; const k = rad / (1 + z); return [cx + k * ca * Math.sin(d), cy - k * Math.sin(h.alt * D), z]; };
    const at = (ra, dec) => { const h = toHorizon(ra, dec, t); return h.alt < -8 ? null : P(h); };
    const s = sun(t), m = moon(t), dark = Math.max(0, Math.min(1, (-6 - s.alt) / 12)), wash = m.alt > 0 ? 1 - .55 * info.lit : 1, mw = Math.max(.2, dark * wash);
    const boxes = [], text = (v, px, py, col = "#ecf3f0", al = "center", must = true) => { x.font = '13px "Instrument Sans",system-ui,sans-serif'; x.textAlign = al; const w = x.measureText(v).width, lo = al === "center" ? w / 2 : 0; px = Math.max(lo + 2, Math.min(W - 2 - (w - lo), px)); const q = [px - lo - 3, py - 13, px - lo + w + 3, py + 4]; if (!must && boxes.some(b => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1])) return; boxes.push(q); x.lineWidth = 3; x.strokeStyle = "rgba(6,14,20,.75)"; x.strokeText(v, px, py); x.fillStyle = col; x.fillText(v, px, py); };
    x.save(); x.beginPath(); x.arc(cx, cy, rad, Math.PI, 0); x.closePath(); x.clip();
    const [u, h] = skyCol(s.alt), g = x.createLinearGradient(0, top, 0, cy); g.addColorStop(0, `rgb(${u})`); g.addColorStop(.6, `rgb(${mix(u, h, .25)})`); g.addColorStop(1, `rgb(${h})`); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = "lighter";
    for (const [ra, dec, size, br, warm] of BAND) { const p = at(ra, dec); if (!p) continue; const r = size * D * rad * 1.5 / (1 + Math.max(0, p[2])); x.globalAlpha = Math.min(1, br * mw * (s.alt > -6 ? .3 : .15)); x.drawImage(warm > .45 ? WARM : COOL, p[0] - r, p[1] - r, 2 * r, 2 * r); }
    for (const [, ra, dec, size] of CLOUDS) { const p = at(ra, dec); if (p) { const r = size * D * rad / (1 + Math.max(0, p[2])); x.globalAlpha = .4 * mw; x.drawImage(COOL, p[0] - r, p[1] - r, 2 * r, 2 * r); } }
    x.globalCompositeOperation = "source-over"; x.fillStyle = "#fff";
    if (dark > 0) for (const L of [DUST, FIELD]) for (const [ra, dec, r, al] of L) { const p = at(ra, dec); if (p) { x.globalAlpha = al * dark * wash; x.fillRect(p[0] - r / 2, p[1] - r / 2, r, r); } }
    const sp = STARS.map(q => at(q[1], q[2])), sa = Math.max(.15, dark); x.globalAlpha = sa * .7; x.strokeStyle = "#9fb4ff"; x.lineWidth = 1;
    for (const [i, j] of CROSS) if (sp[i] && sp[j]) { x.beginPath(); x.moveTo(sp[i][0], sp[i][1]); x.lineTo(sp[j][0], sp[j][1]); x.stroke(); }
    x.globalAlpha = sa; STARS.forEach((q, i) => { if (sp[i]) { x.beginPath(); x.arc(sp[i][0], sp[i][1], q[3], 0, 7); x.fill(); } });
    x.globalAlpha = 1;
    x.strokeStyle = "rgba(240,192,74,.75)"; x.setLineDash([3, 5]); x.lineWidth = 1.5; x.beginPath(); let pen = false;   // the core's path for the day
    for (let q = a; q <= end; q += 600) { const k = core(q), p = k.alt >= 0 && P(k); if (!p || p[2] < 0) { pen = false; continue; } pen ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); pen = true; } x.stroke(); x.setLineDash([]);
    x.restore();
    const inDome = p => p && p[2] >= 0 && p[1] < cy - 2;
    const k = core(t), kp = k.alt > 0 && P(k); if (inDome(kp)) { x.strokeStyle = "#f0c04a"; x.lineWidth = 2.5; x.beginPath(); x.arc(kp[0], kp[1], 13, 0, 7); x.stroke(); text("Core", kp[0], kp[1] + 30, "#f0c04a"); }
    const mp = m.alt > 0 && P(m); if (inDome(mp)) { x.fillStyle = "#e6ebff"; x.beginPath(); x.arc(mp[0], mp[1], 7, 0, 7); x.fill(); text(`Moon, ${Math.round(info.lit * 100)}% lit`, mp[0], mp[1] + 23); }
    const su = s.alt > -.8 && P(s); if (inDome(su)) { x.fillStyle = "#fff1c2"; x.beginPath(); x.arc(su[0], su[1], 10, 0, 7); x.fill(); text("Sun", su[0], su[1] + 26); }
    x.fillStyle = "#0b1a1f"; x.beginPath(); x.moveTo(4, cy); for (let i = 0; i <= 60; i++) x.lineTo(4 + i / 60 * rad * 2, cy - 3 - 3 * Math.sin(i * .37 + face) - 2 * Math.sin(i * .9)); x.lineTo(W - 4, cy + 8); x.lineTo(4, cy + 8); x.fill();
    const N = {90: ["North", "NE", "East", "SE", "South"], 270: ["South", "SW", "West", "NW", "North"]}[face];
    N.forEach((n, i) => { const p = P({az: face - 90 + i * 45, alt: 0}); text(n, p[0], cy + 28, i === 2 ? "#ecf3f0" : "#a5bcbb"); });
    text("Straight up", cx, 14, "#a5bcbb");
    for (let q = a; q < end; q += 7200) { const k = core(q), p = k.alt > 4 && P(k); if (inDome(p)) { x.fillStyle = "#f0c04a"; x.beginPath(); x.arc(p[0], p[1], 3, 0, 7); x.fill(); text(info.hr(q).replace(" ", ""), p[0], p[1] - 8, "#f3d58a", "center", false); } }
    if (dark > .3) STARS.forEach((q, i) => { if (q[0] && inDome(sp[i])) text(q[0], sp[i][0] + 7, sp[i][1] + 14, "#a5bcbb", "left", false); });
    if (dark > .3) for (const q of CLOUDS) { const p = at(q[1], q[2]); if (inDome(p)) text(q[0], p[0], p[1] + 4, "#a5bcbb", "center", false); }
  }
  function show() {
    view("mw-e", 90); view("mw-w", 270);
    const s = sun(t).alt, k = core(t), m = moon(t);
    $("mw-when").textContent = `${info.day(t)}, ${info.clock(t)}`;
    const sky = s > -.83 ? "Daylight, so the Milky Way can't be seen. It's drawn faintly to show where it is." : s > -12 ? "Twilight, too bright for the Milky Way." : s > -18 ? "Nearly dark. The brightest parts start to show." : m.alt > 0 && info.lit > .25 ? "Fully dark, but moonlight will wash out faint detail." : "Fully dark.";
    $("mw-say").textContent = `${sky} ${k.alt > 0 ? `The core is ${Math.round(k.alt)}° high, ${info.compass(k.az)}, in the ${k.az < 180 ? "east" : "west"} view.` : "The core is below the horizon."}`;
    $("mw-t").value = Math.round((t - a) / 300); $("mw-t").setAttribute("aria-valuetext", info.clock(t));
  }
  function stop() { cancelAnimationFrame(raf); raf = null; $("mw-play").textContent = "Play the day"; }
  function init() {
    $("mw-t").oninput = e => { stop(); t = a + e.target.value * 300; show(); };
    $("mw-play").onclick = () => {
      if (raf) return stop(); $("mw-play").textContent = "Pause"; let last = 0; if (t >= end - 600) t = a;
      const go = n => { if (!last || n - last > 40) { if (last) t += Math.min(200, n - last) * 3.6; last = n; if (t >= end - 300) { t = end - 300; show(); return stop(); } show(); } raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go);
    };
  }
  function setDay(start, stopAt, first, f) {
    stop(); a = start; end = stopAt; info = f; t = Math.max(a, Math.min(end - 300, first)); $("mw-t").max = Math.round((end - a) / 300) - 1;
    const C = v => v > 6 ? "#9ccfda" : v > -.8 ? "#ffb38a" : v > -6 ? "#e0705c" : v > -12 ? "#6c5470" : v > -18 ? "#2f3f5a" : "#071317";
    $("mw-strip").style.background = `linear-gradient(90deg,${Array.from({length: 96}, (_, i) => { const c = C(sun(a + (i + .5) * (end - a) / 96).alt); return `${c} ${i / .96}% ${(i + 1) / .96}%`; }).join(",")})`;
    show();
  }
  return {init, setDay, show, stop, _: {gal, STARS}};
})();

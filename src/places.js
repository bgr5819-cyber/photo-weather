// Saved spots. The chosen one sets the position and time zone for the whole page; changing it reloads the page.
const Places = (() => {
  const HOME = {name: "Fish Creek", state: "Victoria", lat: -38.692, lon: 146.083, tz: "Australia/Melbourne"};
  let s = {list: [HOME], cur: 0};
  try { const v = JSON.parse(localStorage.getItem("places")); if (v?.list?.length && v.list.every(p => isFinite(p.lat) && isFinite(p.lon) && p.tz)) s = {list: v.list, cur: v.list[v.cur] ? v.cur : 0}; } catch {}
  const now = s.list[s.cur], store = () => { try { localStorage.setItem("places", JSON.stringify(s)); return true; } catch { return false; } };
  const go = () => { if (store()) location.reload(); else document.getElementById("psay").textContent = "This window won't let the app save places. Open it in Safari or Chrome."; };
  function use(p) {                                   // add if new, then switch to it
    let i = s.list.findIndex(q => Math.abs(q.lat - p.lat) < .005 && Math.abs(q.lon - p.lon) < .005);
    if (i < 0) i = s.list.push(p) - 1; s.cur = i; go();
  }
  async function spot(lat, lon, name) {               // a map tap or the phone's position: look up its time zone first
    const say = document.getElementById("psay"); say.textContent = "Checking that spot…";
    try {
      const d = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=temperature_2m&forecast_days=1&timezone=auto`)).json();
      if (!/^Australia\//.test(d.timezone || "")) { say.textContent = "That spot isn't on land in Australia. Try a little closer to shore."; return false; }
      use({name: name || `${Math.abs(lat).toFixed(2)}° S, ${lon.toFixed(2)}° E`, state: "", lat: +lat.toFixed(4), lon: +lon.toFixed(4), tz: d.timezone}); return true;
    } catch { say.textContent = "Couldn't look up that spot. Check your connection and try again."; return false; }
  }
  function init() {
    const $ = i => document.getElementById(i), el = (t, txt, f) => { const e = document.createElement(t); e.textContent = txt; if (f) e.onclick = f; return e; };
    $("place").textContent = now.name;
    s.list.forEach((p, i) => { const b = el("button", p.name, () => { if (i !== s.cur) { s.cur = i; go(); } }); b.setAttribute("aria-pressed", i === s.cur); $("spots").append(b); });
    $("change").onclick = () => { const o = $("placebox").hidden; $("placebox").hidden = !o; $("change").setAttribute("aria-expanded", o); if (o) $("q").focus(); };
    $("find").onsubmit = async e => {
      e.preventDefault(); const q = $("q").value.trim(); if (q.length < 2) return; $("psay").textContent = "Searching…"; $("hits").replaceChildren();
      try {
        const r = (await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&countryCode=AU&language=en`)).json()).results || [];
        $("psay").textContent = r.length ? "" : "No match in Australia. Try the nearest town, or tap the spot on the map.";
        for (const h of r) { const b = el("button", h.name, () => use({name: h.name, state: h.admin1 || "", lat: h.latitude, lon: h.longitude, tz: h.timezone})); b.append(el("small", [h.admin2, h.admin1].filter(Boolean).join(", "))); $("hits").append(b); }
      } catch { $("psay").textContent = "Couldn't search. Check your connection and try again."; }
    };
    $("here").onclick = () => {
      if (!navigator.geolocation) { $("psay").textContent = "This window can't read your location."; return; }
      $("psay").textContent = "Finding you…";
      navigator.geolocation.getCurrentPosition(g => spot(g.coords.latitude, g.coords.longitude, "My spot, " + new Date().toLocaleDateString("en-AU", {day: "numeric", month: "short"})), () => { $("psay").textContent = "Couldn't get your location. Allow location for this page in your phone's settings, or search instead."; }, {timeout: 15000});
    };
    $("rename").value = now.name; $("keep").onsubmit = e => { e.preventDefault(); const v = $("rename").value.trim(); if (v) { now.name = v; go(); } };
    $("forget").hidden = s.list.length < 2; $("forget").onclick = () => { s.list.splice(s.cur, 1); s.cur = 0; go(); };
  }
  return {now, init, spot};
})();
if (typeof module !== "undefined") module.exports = Places;

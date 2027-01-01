// Aurora australis from NOAA's Space Weather Prediction Center.
const Aurora = (() => {
  const A = {kp: [], now: null, bz: null, speed: null, oval: null, ok: false}, base = "https://services.swpc.noaa.gov/";
  const j = u => fetch(base + u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  async function load() {
    const [k, n, m, s, o] = await Promise.allSettled([j("products/noaa-planetary-k-index-forecast.json"), j("json/planetary_k_index_1m.json"), j("products/summary/solar-wind-mag-field.json"), j("products/summary/solar-wind-speed.json"), j("json/ovation_aurora_latest.json")]);
    if (k.value) A.kp = k.value.map(x => ({t: Date.parse(x.time_tag + "Z") / 1000, kp: +x.kp, seen: x.observed === "observed"}));
    A.now = n.value?.at(-1)?.estimated_kp ?? null; A.bz = m.value?.[0]?.bz_gsm ?? null; A.speed = s.value?.[0]?.proton_speed ?? null;
    // strongest aurora south of the chosen place within roughly 1,100 km, where high aurora can still clear the horizon
    if (o.value) A.oval = Math.max(...o.value.coordinates.filter(([lo, la]) => Math.abs(lo - LON) <= 10 && la <= LAT - 1.3 && la >= LAT - 10.3).map(c => c[2]));
    A.ok = [k, n, m, s].some(x => x.status === "fulfilled");
    return A;
  }
  const SHIFT = Math.round((-LAT - 38.7) / 2.2 * 10) / 10, NEED = 5 - SHIFT;   // the further south you are, the weaker the aurora can be
  const at = t => A.kp.find(x => t >= x.t && t < x.t + 10800)?.kp ?? null;
  const rate = k => k == null ? "No forecast" : NEED > 9 ? "Too far north" : (k += SHIFT) >= 7 ? "Strong chance" : k >= 6 ? "Good chance" : k >= 5 ? "Worth watching" : k >= 4 ? "Slim chance" : "Unlikely";
  function best(a, b) { let r = null; for (const x of A.kp) if (x.t + 10800 > a && x.t < b && (!r || x.kp > r.kp)) r = x; return r; }
  return {load, at, rate, best, A, NEED};
})();

/* Pure logic: no DOM, no network. Shared by the app and the tests. */
(function (root) {
  "use strict";

  // US AQI categories (US EPA).
  const BANDS = [
    { max: 50,  key: "good",      name: "Good",                           color: "#3b8fc4" },
    { max: 100, key: "moderate",  name: "Moderate",                       color: "#6f9e6a" },
    { max: 150, key: "usg",       name: "Unhealthy for sensitive groups", color: "#d9a441" },
    { max: 200, key: "unhealthy", name: "Unhealthy",                      color: "#c8617a" },
    { max: 300, key: "very",      name: "Very unhealthy",                 color: "#7d55a0" },
    { max: Infinity, key: "hazard", name: "Hazardous",                    color: "#6b3540" }
  ];
  const band = aqi => BANDS.find(b => aqi <= b.max);

  // Highest AQI at which Skywash still calls outdoor exercise comfortable.
  const LIMITS = { general: 100, sensitive: 75, asthma: 50 };

  function advice(aqi, profile) {
    const limit = LIMITS[profile] || LIMITS.general;
    if (aqi > 200) return { level: "stay", text: "Stay indoors with windows closed if you can." };
    if (aqi > 150) return { level: "stay", text: "Move exercise indoors." };
    if (aqi > limit) return { level: "ease", text: "Keep it short and easy, and stop if you notice symptoms." };
    if (aqi > 50) return { level: "go", text: "Fine for most plans. Notice how you feel." };
    return { level: "go", text: "A good time to be outside." };
  }

  const hourOf = iso => Number(iso.slice(11, 13));

  /* Lowest-average run of `duration` consecutive hours, starting at or after
     `from`, with every hour inside the daily range [earliest, latest). */
  function bestWindow(hours, { duration = 1, from = 0, horizon = 24, earliest = 7, latest = 21, ok = null } = {}) {
    let best = null;
    const end = Math.min(hours.length, from + horizon);
    for (let i = from; i + duration <= end; i++) {
      const slice = hours.slice(i, i + duration);
      const fits = slice.every(h => {
        const t = hourOf(h.time);
        return h.aqi != null && t >= earliest && t < latest && (!ok || ok(h));
      });
      if (!fits) continue;
      const mean = slice.reduce((s, h) => s + h.aqi, 0) / duration;
      const peak = Math.max(...slice.map(h => h.aqi));
      if (!best || mean < best.mean) best = { start: i, duration, mean: Math.round(mean), peak };
    }
    return best;
  }

  const POLLUTANTS = {
    pm2_5: { name: "Fine particles (PM2.5)", index: "us_aqi_pm2_5", from: "smoke, exhaust and burning" },
    pm10: { name: "Coarse particles (PM10)", index: "us_aqi_pm10", from: "dust, roads and construction" },
    ozone: { name: "Ozone", index: "us_aqi_ozone", from: "sunlight acting on traffic and industry fumes" },
    nitrogen_dioxide: { name: "Nitrogen dioxide", index: "us_aqi_nitrogen_dioxide", from: "vehicle engines and fuel burning" }
  };

  function mainPollutant(h) {
    let top = null;
    for (const key of Object.keys(POLLUTANTS)) {
      const v = h.parts && h.parts[key];
      if (v != null && (!top || v.aqi > top.aqi)) top = { key, aqi: v.aqi };
    }
    return top ? top.key : null;
  }

  /* Open-Meteo response -> [{time, aqi, parts}] */
  function parseForecast(json) {
    const h = json && json.hourly;
    if (!h || !Array.isArray(h.time)) throw new Error("Forecast response had no hourly data.");
    return h.time.map((time, i) => {
      const parts = {};
      for (const [key, p] of Object.entries(POLLUTANTS)) {
        const aqi = h[p.index] && h[p.index][i];
        if (aqi != null) parts[key] = { aqi, amount: h[key] ? h[key][i] : null };
      }
      return { time, aqi: h.us_aqi[i], parts };
    }).filter(x => x.aqi != null);
  }

  /* Made-up but plausible data so the app can be tried offline. Always labelled. */
  function sampleForecast(startDate) {
    const out = [];
    for (let i = 0; i < 120; i++) {
      const hh = i % 24;
      const rush = 38 * Math.exp(-((hh - 8) ** 2) / 5) + 46 * Math.exp(-((hh - 18) ** 2) / 8);
      const smoke = 95 * Math.exp(-((i - 34) ** 2) / 40);
      const pm = Math.round(28 + rush + smoke + 50 * Math.exp(-((i - 82) ** 2) / 60));
      const o3 = Math.round(18 + 45 * Math.exp(-((hh - 15) ** 2) / 14));
      const d = new Date(Date.parse(startDate + "T00:00:00Z") + i * 3600000);
      out.push({
        time: d.toISOString().slice(0, 16),
        aqi: Math.max(pm, o3),
        wx: { feels: Math.round(4 + 9 * Math.exp(-((hh - 14) ** 2) / 30)), uv: +(5 * Math.exp(-((hh - 13) ** 2) / 8)).toFixed(1), rain: i >= 55 && i < 62 ? 80 : 10 },
        parts: {
          pm2_5: { aqi: pm, amount: +(pm * 0.28).toFixed(1) },
          pm10: { aqi: Math.round(pm * 0.55), amount: +(pm * 0.4).toFixed(1) },
          ozone: { aqi: o3, amount: Math.round(o3 * 1.9) },
          nitrogen_dioxide: { aqi: Math.round(rush * 0.6 + 8), amount: Math.round(rush * 0.8 + 12) }
        }
      });
    }
    return out;
  }

  /* Compare symptom scores on higher-AQI days with other days. Stays silent
     until there are enough of both, and never claims a cause. */
  function diaryInsight(entries) {
    const high = entries.filter(e => e.aqi > 50), low = entries.filter(e => e.aqi <= 50);
    if (entries.length < 7 || high.length < 3 || low.length < 3) {
      return { ready: false, text: "Log at least 7 days, including 3 with air above 50 and 3 at 50 or below, to compare them." };
    }
    const avg = a => a.reduce((s, e) => s + e.score, 0) / a.length;
    const diff = avg(high) - avg(low);
    const dir = diff > 0.5 ? "higher" : diff < -0.5 ? "lower" : "about the same";
    return {
      ready: true, diff,
      text: `Your symptom score averaged ${avg(high).toFixed(1)} on days above 50 and ${avg(low).toFixed(1)} on other days (${dir}). This is a pattern in a small log, not proof of a cause.`
    };
  }

  function toICS(hour, duration, place) {
    const stamp = s => s.replace(/[-:]/g, "") + "00";
    const end = new Date(Date.parse(hour.time + ":00Z") + duration * 3600000).toISOString().slice(0, 16);
    const clean = String(place).replace(/[\r\n]+/g, " ").replace(/([,;\\])/g, "\\$1");
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Skywash//EN", "BEGIN:VEVENT",
      `UID:${stamp(hour.time)}@skywash`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
      `DTSTART:${stamp(hour.time)}`, `DTEND:${stamp(end)}`,
      `SUMMARY:Time outside (cleaner air) in ${clean}`,
      "DESCRIPTION:Picked by Skywash from a forecast. Check again before you head out.",
      "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  }

  /* ---------- weather ---------- */
  function mergeWeather(hours, json) {
    const w = json && json.hourly;
    if (!w || !Array.isArray(w.time)) return hours;
    const at = new Map(w.time.map((t, i) => [t, i]));
    return hours.map(h => {
      const i = at.get(h.time);
      if (i === undefined) return h;
      return { ...h, wx: { feels: w.apparent_temperature?.[i] ?? null, uv: w.uv_index?.[i] ?? null, rain: w.precipitation_probability?.[i] ?? null } };
    });
  }
  // Comfort filters. An hour with no weather data is never ruled out.
  function comfortable({ temp, sun, rain } = {}) {
    return h => {
      const w = h.wx || {};
      if (temp && w.feels != null && (w.feels >= 32 || w.feels <= -15)) return false;
      if (sun && w.uv != null && w.uv >= 6) return false;
      if (rain && w.rain != null && w.rain >= 50) return false;
      return true;
    };
  }

  /* ---------- days ---------- */
  const addDays = (date, n) => new Date(Date.parse(date + "T00:00Z") + n * 86400000).toISOString().slice(0, 10);

  // Daytime (7 am to 9 pm) summary for each day still ahead.
  function daySummaries(hours, from = 0) {
    const days = new Map();
    hours.forEach((h, i) => {
      const t = hourOf(h.time);
      if (i < from || t < 7 || t >= 21) return;
      const key = h.time.slice(0, 10);
      if (!days.has(key)) days.set(key, []);
      days.get(key).push({ ...h, index: i });
    });
    return [...days].slice(0, 5).map(([date, list]) => {
      const best = list.reduce((a, b) => b.aqi < a.aqi ? b : a);
      return { date, mean: Math.round(list.reduce((s, h) => s + h.aqi, 0) / list.length), peak: Math.max(...list.map(h => h.aqi)), best: best.index, bestAqi: best.aqi };
    });
  }

  /* ---------- routine ---------- */
  // Rates an activity at its usual hour and looks up to `reach` hours either side.
  function checkRoutine(hours, item, date, from = 0, reach = 3) {
    const meanAt = i => {
      const s = hours.slice(i, i + item.length);
      if (i < from || s.length < item.length || hourOf(s[0].time) < 6 || s.some(h => !h.time.startsWith(date))) return null;
      return Math.round(s.reduce((a, h) => a + h.aqi, 0) / s.length);
    };
    const start = hours.findIndex(h => h.time.startsWith(date) && hourOf(h.time) === item.hour);
    const usual = start < 0 ? null : meanAt(start);
    if (usual == null) return null;
    let swap = null;
    for (let d = -reach; d <= reach; d++) {
      const m = meanAt(start + d);
      // Only suggest a move that is clearly better, not forecast noise.
      const t = hours[start + d] ? hourOf(hours[start + d].time) : -1;
      // Suggestions stay inside waking hours: start 7 am or later, finish by 9 pm.
      if (t < 7 || t + item.length > 21) continue;
      if (m != null && usual - m >= 15 && (!swap || m < swap.mean)) swap = { index: start + d, mean: m, lower: Math.round((usual - m) / usual * 100) };
    }
    return { index: start, usual, swap };
  }

  /* ---------- WHO 2021 short-term guideline levels, in µg/m³ ---------- */
  const WHO = [
    { key: "pm2_5", limit: 15, hours: 24 }, { key: "pm10", limit: 45, hours: 24 },
    { key: "nitrogen_dioxide", limit: 25, hours: 24 }, { key: "ozone", limit: 100, hours: 8 }
  ];
  function whoCheck(hours, from = 0) {
    const next = hours.slice(from, from + 24);
    return WHO.map(g => {
      const v = next.map(h => h.parts?.[g.key]?.amount).filter(x => x != null);
      if (v.length < 24) return null;
      let worst = 0;
      for (let i = 0; i + g.hours <= v.length; i++) worst = Math.max(worst, v.slice(i, i + g.hours).reduce((a, b) => a + b, 0) / g.hours);
      return { ...g, value: +worst.toFixed(1), ratio: +(worst / g.limit).toFixed(2) };
    }).filter(Boolean);
  }

  /* ---------- indoor air ---------- */
  // Rule of thumb for smoke: CADR (cubic feet per minute) of at least 2/3 of floor area (sq ft).
  function purifier(length, width, unit, cadr) {
    const sqft = length * width * (unit === "m" ? 10.7639 : 1);
    if (!(sqft > 0) || !(cadr > 0)) return null;
    const need = Math.ceil(sqft * 2 / 3 - 1e-9);
    return { need, enough: cadr >= need, count: Math.ceil(need / cadr) };
  }

  /* ---------- what to do today ---------- */
  function actions(aqi, pollutant) {
    const you = aqi <= 50 ? ["Open windows and air out your home.", "Good day to walk or bike a short trip."]
      : aqi <= 100 ? ["Keep any reliever medicine with you if you have asthma.", "Choose quieter streets over busy roads."]
      : ["Keep windows closed while levels are high.", "Move hard exercise indoors.", "Check on a neighbour or relative with lung or heart trouble."];
    const air = {
      ozone: ["Refuel after dusk.", "Skip gas-powered yard tools today."],
      pm2_5: ["Don't burn wood or yard waste.", "Avoid idling your engine."],
      pm10: ["Sweep damp so dust stays down.", "Drive slowly on unpaved roads."],
      nitrogen_dioxide: ["Share a ride or take transit.", "Avoid idling, especially near schools."]
    }[pollutant] || ["Walk, bike or take transit when you can."];
    return { you, air };
  }

  const api = { mergeWeather, comfortable, addDays, daySummaries, checkRoutine, WHO, whoCheck, purifier, actions, BANDS, band, LIMITS, advice, bestWindow, POLLUTANTS, mainPollutant, parseForecast, sampleForecast, diaryInsight, toICS, hourOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Sky = api;
})(this);

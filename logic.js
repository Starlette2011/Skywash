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
    if (aqi > 150) return { level: "stay", text: "Move exercise indoors today." };
    if (aqi > limit) return { level: "ease", text: "Keep it short and easy, and stop if you notice symptoms." };
    if (aqi > 50) return { level: "go", text: "Fine for most plans. Notice how you feel." };
    return { level: "go", text: "A good time to be outside." };
  }

  const hourOf = iso => Number(iso.slice(11, 13));

  /* Lowest-average run of `duration` consecutive hours, starting at or after
     `from`, with every hour inside the daily range [earliest, latest). */
  function bestWindow(hours, { duration = 1, from = 0, horizon = 24, earliest = 7, latest = 21 } = {}) {
    let best = null;
    const end = Math.min(hours.length, from + horizon);
    for (let i = from; i + duration <= end; i++) {
      const slice = hours.slice(i, i + duration);
      const fits = slice.every(h => {
        const t = hourOf(h.time);
        return h.aqi != null && t >= earliest && t < latest;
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
    for (let i = 0; i < 72; i++) {
      const hh = i % 24;
      const rush = 38 * Math.exp(-((hh - 8) ** 2) / 5) + 46 * Math.exp(-((hh - 18) ** 2) / 8);
      const smoke = 95 * Math.exp(-((i - 34) ** 2) / 40);
      const pm = Math.round(28 + rush + smoke);
      const o3 = Math.round(18 + 45 * Math.exp(-((hh - 15) ** 2) / 14));
      const d = new Date(Date.parse(startDate + "T00:00:00Z") + i * 3600000);
      out.push({
        time: d.toISOString().slice(0, 16),
        aqi: Math.max(pm, o3),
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

  const api = { BANDS, band, LIMITS, advice, bestWindow, POLLUTANTS, mainPollutant, parseForecast, sampleForecast, diaryInsight, toICS, hourOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Sky = api;
})(this);

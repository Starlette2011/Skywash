(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("skywash." + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("skywash." + k, JSON.stringify(v)); } catch { /* private mode */ } }
  };
  const state = { hours: [], now: 0, sel: 0, place: "Sample City", isSample: true, profile: store.get("profile", "general"), win: null };

  const dark = () => document.documentElement.dataset.theme === "dark";
  const clock = iso => { const h = Sky.hourOf(iso); return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`; };
  const day = iso => new Date(iso.slice(0, 10) + "T12:00Z").toLocaleDateString("en", { weekday: "long", timeZone: "UTC" });

  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    $("theme").textContent = t === "dark" ? "Light mode" : "Dark mode";
  }
  setTheme(store.get("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  $("theme").onclick = () => { const t = dark() ? "light" : "dark"; store.set("theme", t); setTheme(t); render(); };

  /* ---------- data ---------- */
  async function getJSON(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("The forecast service answered with error " + res.status + ".");
    return res.json();
  }
  async function geocode(name) {
    const j = await getJSON("https://geocoding-api.open-meteo.com/v1/search?count=1&name=" + encodeURIComponent(name));
    if (!j.results || !j.results.length) throw new Error(`No city found for “${name}”. Check the spelling.`);
    const r = j.results[0];
    return { lat: r.latitude, lon: r.longitude, name: [r.name, r.country_code].filter(Boolean).join(", ") };
  }
  async function forecast(lat, lon) {
    const vars = ["us_aqi", ...Object.entries(Sky.POLLUTANTS).flatMap(([k, p]) => [k, p.index])].join(",");
    const j = await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=${vars}&forecast_days=5&timezone=auto`);
    let hours = Sky.parseForecast(j);
    // Weather is a bonus: if it fails, air quality still works.
    try {
      hours = Sky.mergeWeather(hours, await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=apparent_temperature,uv_index,precipitation_probability&forecast_days=5&timezone=auto`));
    } catch { /* no weather */ }
    return { hours, offset: j.utc_offset_seconds || 0 };
  }
  // Index of the current hour in the city's own clock.
  function nowIndex(hours, offset) {
    const local = new Date(Date.now() + offset * 1000).toISOString().slice(0, 13);
    const i = hours.findIndex(h => h.time.slice(0, 13) >= local);
    return i < 0 ? hours.length - 1 : i;
  }
  function use(data) {
    Object.assign(state, data);
    state.sel = state.now;
    const slider = $("time");
    slider.min = state.now;
    slider.max = Math.min(state.hours.length - 1, state.now + 119);
    slider.value = state.now;
    render();
    document.dispatchEvent(new CustomEvent("sky:data"));
  }
  async function load(where) {
    $("status").textContent = "Fetching the forecast…";
    try {
      const loc = await where();
      const { hours, offset } = await forecast(loc.lat, loc.lon);
      if (!hours.length) throw new Error("There is no forecast for that place.");
      const saved = { hours, offset, place: loc.name, savedAt: Date.now() };
      store.set("last", saved);
      use({ hours, place: loc.name, isSample: false, now: nowIndex(hours, offset) });
      $("status").textContent = "Live forecast for " + loc.name + ".";
    } catch (e) {
      const why = e instanceof TypeError ? "Couldn't reach the forecast service. Check your connection." : e.message;
      $("status").textContent = `${why} Still showing ${state.isSample ? "sample data" : state.place}.`;
    }
  }
  function loadSample() {
    const d = new Date(), today = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    use({ hours: Sky.sampleForecast(today), place: "Sample City", isSample: true, now: 7 });
    $("status").textContent = "Showing sample data, not real readings. Search a city for a live forecast.";
  }
  $("search").onsubmit = e => { e.preventDefault(); load(() => geocode($("city").value.trim())); };
  $("locate").onclick = () => {
    if (!navigator.geolocation) { $("status").textContent = "This browser can't share a location. Search a city instead."; return; }
    navigator.geolocation.getCurrentPosition(
      p => load(async () => ({ lat: p.coords.latitude.toFixed(2), lon: p.coords.longitude.toFixed(2), name: "your area" })),
      () => { $("status").textContent = "Location wasn't shared. Search a city instead."; });
  };

  /* ---------- render ---------- */
  let painted = "";
  function render() {
    if (!state.hours.length) return;
    const h = state.hours[state.sel], b = Sky.band(h.aqi), a = Sky.advice(h.aqi, state.profile);
    $("when").textContent = `${state.place}, ${day(h.time)} at ${clock(h.time)}${state.isSample ? " (sample data)" : ""}`;
    $("aqi").textContent = h.aqi;
    $("bandname").textContent = b.name;
    $("advice").textContent = a.text;
    const key = [Math.round(h.aqi / 4), Sky.hourOf(h.time), dark(), $("sky").clientWidth, $("sky").clientHeight].join();
    if (key !== painted) { painted = key; Paint.paintSky($("sky"), h.aqi, dark(), 11, Sky.hourOf(h.time), true); }
    $("sky").setAttribute("aria-label", `Watercolor sky for air quality ${h.aqi}, ${b.name}`);
    $("time").setAttribute("aria-valuetext", `${day(h.time)} ${clock(h.time)}, ${h.aqi}, ${b.name}`);
    drawStrip();
    drawParts(h);
    const w = h.wx;
    $("wx").textContent = w && w.feels != null ? `Feels like ${Math.round(w.feels)} °C. UV ${w.uv ?? "–"}. Rain ${w.rain ?? "–"}%.` : "";
    drawWindow();
    $("puff-face").innerHTML = Puff.cloudSVG(h.aqi <= 50 ? "happy" : h.aqi <= 100 ? "calm" : h.aqi <= 150 ? "worried" : "alert");
  }
  function drawStrip() {
    const c = $("strip"), w = c.clientWidth, H = 56, ctx = c.getContext("2d");
    c.width = w; c.height = H;
    const list = state.hours.slice(+$("time").min, +$("time").max + 1);
    const step = w / list.length, top = Math.max(150, ...list.map(x => x.aqi));
    list.forEach((x, i) => {
      const bh = Math.max(5, x.aqi / top * H);
      ctx.fillStyle = Sky.band(x.aqi).color;
      ctx.globalAlpha = i + +$("time").min === state.sel ? 1 : 0.5;
      ctx.fillRect(i * step + 1, H - bh, step - 2, bh);
    });
  }
  function drawParts(h) {
    $("parts").replaceChildren(...Object.entries(h.parts).map(([k, v]) => {
      const li = document.createElement("li");
      li.textContent = `${Sky.POLLUTANTS[k].name}: index ${v.aqi}${v.amount != null ? `, ${v.amount} µg/m³` : ""}`;
      const m = document.createElement("div"); m.className = "meter";
      const fill = document.createElement("i");
      fill.style.width = Math.min(100, v.aqi / 2) + "%"; fill.style.background = Sky.band(v.aqi).color;
      m.append(fill); li.append(m); return li;
    }));
  }
  function drawWindow() {
    const opts = { from: state.now, duration: +$("duration").value, earliest: +$("earliest").value, latest: +$("latest").value,
      ok: Sky.comfortable({ temp: $("c-temp").checked, sun: $("c-sun").checked, rain: $("c-rain").checked }) };
    const w = state.win = Sky.bestWindow(state.hours, opts);
    $("ics").disabled = !w;
    if (!w) { $("window").textContent = "No window fits those hours. Widen the range or shorten the outing."; return; }
    const s = state.hours[w.start];
    const end = new Date(Date.parse(s.time + "Z") + w.duration * 3600000).toISOString().slice(0, 16);
    const over = w.peak > Sky.LIMITS[state.profile];
    $("window").textContent = `${over ? "Least bad" : "Best"} window: ${day(s.time)}, ${clock(s.time)} to ${clock(end)}, average AQI ${w.mean}.` +
      (over ? ` It peaks at ${w.peak}, above your comfort level. Consider staying in.` : "");
  }

  for (let h = 0; h <= 24; h++) {
    const label = h === 24 ? "midnight" : clock(`2000-01-01T${String(h).padStart(2, "0")}:00`);
    if (h < 24) $("earliest").add(new Option(label, h));
    if (h > 0) $("latest").add(new Option(label, h));
  }
  $("earliest").value = 7; $("latest").value = 21;
  ["duration", "earliest", "latest", "c-temp", "c-sun", "c-rain"].forEach(id => $(id).onchange = drawWindow);
  document.querySelectorAll("[name=profile]").forEach(r => {
    r.checked = r.value === state.profile;
    r.onchange = () => { state.profile = r.value; store.set("profile", r.value); render(); document.dispatchEvent(new CustomEvent("sky:data")); };
  });
  $("time").oninput = e => { state.sel = +e.target.value; render(); };

  let timer = null;
  function stop() { clearInterval(timer); timer = null; $("play").textContent = "Play five days"; }
  $("play").onclick = () => {
    if (timer) return stop();
    if (state.sel >= +$("time").max) state.sel = state.now;
    $("play").textContent = "Pause";
    timer = setInterval(() => {
      if (state.sel >= +$("time").max) return stop();
      $("time").value = ++state.sel; render();
    }, 280);
  };
  $("time").addEventListener("pointerdown", stop);

  /* ---------- downloads ---------- */
  function download(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $("ics").onclick = () => state.win && download("time-outside.ics", new Blob([Sky.toICS(state.hours[state.win.start], state.win.duration, state.place)], { type: "text/calendar" }));
  $("postcard").onclick = async () => {
    await Promise.all([document.fonts.load("450 68px Fraunces"), document.fonts.load("500 32px Nunito")]);
    const h = state.hours[state.sel], c = document.createElement("canvas");
    c.width = 1200; c.height = 800;
    Paint.paintSky(c, h.aqi, false, 11, Sky.hourOf(h.time));
    const ctx = c.getContext("2d");
    ctx.setTransform(c.width / 1200, 0, 0, c.height / 800, 0, 0);
    ctx.fillStyle = "rgba(255,253,247,.9)"; ctx.fillRect(40, 560, 1120, 185);
    ctx.fillStyle = "#1e2a44";
    ctx.font = "450 68px Fraunces, Georgia, serif"; ctx.fillText(state.place, 70, 640);
    ctx.font = "500 32px Nunito, sans-serif";
    ctx.fillText(`${day(h.time)}, ${clock(h.time)}. US AQI ${h.aqi}, ${Sky.band(h.aqi).name.toLowerCase()}.${state.isSample ? " Sample data." : ""}`, 70, 700);
    c.toBlob(b => download("skywash-postcard.png", b));
  };

  /* ---------- compare ---------- */
  $("other").onsubmit = async e => {
    e.preventDefault();
    const out = $("compare-out");
    out.textContent = "Comparing…";
    try {
      const loc = await geocode($("city2").value.trim());
      const { hours, offset } = await forecast(loc.lat, loc.lon);
      const there = hours[nowIndex(hours, offset)], here = state.hours[state.now];
      const d = there.aqi - here.aqi;
      out.textContent = `${loc.name} is at ${there.aqi} (${Sky.band(there.aqi).name.toLowerCase()}) right now. ${state.place} is at ${here.aqi}${state.isSample ? " in the sample data" : ""}. ` +
        (Math.abs(d) < 10 ? "They're about the same." : `The air is cleaner in ${d < 0 ? loc.name : state.place}.`);
    } catch (err) {
      out.textContent = err instanceof TypeError ? "Couldn't reach the forecast service. Comparing needs a connection." : err.message;
    }
  };

  /* ---------- diary ---------- */
  function drawDiary() {
    const list = store.get("diary", []);
    $("insight").textContent = Sky.diaryInsight(list.filter(e => !e.sample)).text;
    $("entries").replaceChildren(...list.slice(-7).reverse().map(e => {
      const li = document.createElement("li");
      li.textContent = `${e.date}: symptoms ${e.score} of 5, AQI ${e.aqi} in ${e.place}${e.sample ? " (sample, not compared)" : ""}`;
      return li;
    }));
  }
  $("log").onsubmit = e => {
    e.preventDefault();
    const d = new Date();
    const date = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const list = store.get("diary", []).filter(x => x.date !== date);
    list.push({ date, score: +$("score").value, aqi: state.hours[state.now].aqi, place: state.place, sample: state.isSample });
    store.set("diary", list); drawDiary();
  };
  $("clear").onclick = () => { if (confirm("Delete every diary entry in this browser?")) { store.set("diary", []); drawDiary(); } };
  $("export").onclick = () => {
    // Quote every cell and defuse spreadsheet formulas in place names.
    const cell = v => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const rows = [["date", "symptoms", "aqi", "place", "sample"], ...store.get("diary", []).map(x => [x.date, x.score, x.aqi, x.place, !!x.sample])];
    download("breathing-diary.csv", new Blob([rows.map(r => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
  };

  /* ---------- Puff ---------- */
  function bubble(text, me) {
    const p = document.createElement("p");
    p.textContent = text; if (me) p.className = "me";
    $("chat").append(p); $("chat").scrollTop = $("chat").scrollHeight;
  }
  function ask(text) {
    bubble(text, true);
    // Puff talks about the current hour, not the slider position.
    const r = Puff.reply(text, { ...state, planNote: store.get("plan", "") });
    bubble(r.text);
    if ($("speak").checked && window.speechSynthesis) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(r.text)); }
  }
  function toggle(open) {
    $("puff").hidden = !open;
    $("puff-open").setAttribute("aria-expanded", open);
    if (open) { if (!$("chat").children.length) bubble("Hi, I'm Puff. Ask me about the air."); $("q").focus(); }
    else { window.speechSynthesis?.cancel(); $("puff-open").focus(); }
  }
  $("puff-open").onclick = () => toggle($("puff").hidden);
  $("puff-close").onclick = () => toggle(false);
  $("puff").onkeydown = e => { if (e.key === "Escape") toggle(false); };
  $("ask").onsubmit = e => { e.preventDefault(); const q = $("q").value.trim(); if (q) ask(q); $("q").value = ""; };
  document.querySelectorAll(".chips button").forEach(b => b.onclick = () => ask(b.textContent));

  window.App = {
    state, store, download, clock, day, load, geocode,
    goTo(i) { stop(); state.sel = i; $("time").value = i; render(); }
  };

  /* ---------- start ---------- */
  let resizeTimer;
  addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); });
  loadSample();
  const last = store.get("last", null);
  if (last && last.hours?.length && Date.parse(last.hours.at(-1).time) > Date.now()) {
    use({ hours: last.hours, place: last.place, isSample: false, now: nowIndex(last.hours, last.offset) });
    $("status").textContent = `Showing the forecast saved ${new Date(last.savedAt).toLocaleString()}. Search again to refresh.`;
  }
  drawDiary();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();

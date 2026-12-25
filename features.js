/* Everything below the hero that builds on the loaded forecast. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const { state, store, clock, day, download } = window.App;
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const mood = aqi => aqi <= 50 ? "happy" : aqi <= 100 ? "calm" : aqi <= 150 ? "worried" : "alert";
  const localDate = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const today = () => state.hours[state.now].time.slice(0, 10);

  function drawDays() {
    const days = Sky.daySummaries(state.hours, state.now);
    $("days").replaceChildren(...days.map(d => {
      const btn = el("button", null, "day"), art = el("canvas");
      btn.type = "button";
      btn.append(art, el("strong", d.date === today() ? "Today" : day(d.date)), el("span", `${d.mean}`, "num"),
        el("span", Sky.band(d.mean).name), el("span", `Cleanest ${clock(state.hours[d.best].time)}, peak ${d.peak}`, "small"));
      btn.onclick = () => { App.goTo(d.best); $("top").scrollIntoView(); };
      return btn;
    }));
    [...$("days").children].forEach((b, i) => Paint.paintSky(b.firstChild, days[i].mean, document.documentElement.dataset.theme === "dark", 21 + i, 13));
  }

  function drawActions() {
    const next = state.hours.slice(state.now, state.now + 12);
    const worst = next.reduce((a, b) => b.aqi > a.aqi ? b : a);
    const list = Sky.actions(worst.aqi, Sky.mainPollutant(worst));
    let done = store.get("done", {});
    if (done.date !== localDate()) done = { date: localDate(), items: [] };
    for (const [id, items] of [["do-you", list.you], ["do-air", list.air]]) {
      $(id).replaceChildren(...items.map(text => {
        const li = el("li"), label = el("label"), box = el("input");
        box.type = "checkbox"; box.checked = done.items.includes(text);
        box.onchange = () => { done.items = done.items.filter(x => x !== text).concat(box.checked ? [text] : []); store.set("done", done); };
        label.append(box, " " + text); li.append(label); return li;
      }));
    }
  }

  function drawWho() {
    const rows = Sky.whoCheck(state.hours, state.now);
    $("who").replaceChildren(...(rows.length ? rows.map(g => {
      const li = el("li", `${Sky.POLLUTANTS[g.key].name}: ${g.value} µg/m³ over ${g.hours} hours, ${Math.round(g.ratio * 100)}% of the ${g.limit} guideline`);
      const meter = el("div", null, "meter who"), fill = el("i");
      fill.style.width = Math.min(100, g.ratio * 50) + "%";
      fill.style.background = g.ratio > 1 ? "#c8617a" : "#3b8fc4";
      meter.append(fill); li.append(meter); return li;
    }) : [el("li", "This forecast doesn't include enough hours of pollutant amounts to compare.")]));
  }

  /* ---------- routine ---------- */
  function drawRoutine() {
    const items = store.get("routine", []);
    if (!items.length) return $("items").replaceChildren(el("li", "Nothing here yet. Add an activity or show an example."));
    $("items").replaceChildren(...items.map((item, n) => {
      const li = el("li"), head = el("div", null, "row between"), remove = el("button", "Remove", "quiet");
      remove.type = "button"; remove.setAttribute("aria-label", "Remove " + item.name);
      remove.onclick = () => { store.set("routine", items.filter((_, i) => i !== n)); drawRoutine(); };
      head.append(el("strong", `${item.name}, ${clock(`2000-01-01T${String(item.hour).padStart(2, "0")}:00`)}`), remove);
      li.append(head);
      [["Today", today()], ["Tomorrow", Sky.addDays(today(), 1)]].forEach(([label, date]) => {
        const r = Sky.checkRoutine(state.hours, item, date, state.now);
        const row = el("p", null, "slot");
        if (!r) { row.textContent = `${label}: already passed or outside the forecast.`; li.append(row); return; }
        const dot = el("i"); dot.style.background = Sky.band(r.usual).color;
        row.append(dot, `${label}: AQI ${r.usual}. ${Sky.advice(r.usual, state.profile).text}`);
        if (r.swap) {
          const s = state.hours[r.swap.index], add = el("button", `Add ${clock(s.time)} to calendar`, "quiet");
          add.type = "button";
          add.onclick = () => download("routine.ics", new Blob([Sky.toICS(s, item.length, state.place)], { type: "text/calendar" }));
          row.append(el("em", ` Try ${clock(s.time)}: AQI ${r.swap.mean}, ${r.swap.lower}% lower. `), add);
        }
        li.append(row);
      });
      return li;
    }));
  }
  for (let h = 6; h <= 21; h++) $("r-hour").add(new Option(clock(`2000-01-01T${String(h).padStart(2, "0")}:00`), h));
  $("r-hour").value = 8;
  $("add").onsubmit = e => {
    e.preventDefault();
    const name = $("r-name").value.trim(); if (!name) return;
    store.set("routine", store.get("routine", []).concat({ name, hour: +$("r-hour").value, length: +$("r-length").value }).slice(-8));
    $("r-name").value = ""; drawRoutine();
  };
  $("example").onclick = () => {
    const have = store.get("routine", []);
    const extra = [{ name: "Walk to school", hour: 8, length: 1 }, { name: "Soccer practice", hour: 18, length: 2 }].filter(x => !have.some(y => y.name === x.name));
    store.set("routine", have.concat(extra)); drawRoutine();
  };

  /* ---------- purifier ---------- */
  $("room").onsubmit = e => {
    e.preventDefault();
    const r = Sky.purifier(+$("p-l").value, +$("p-w").value, $("p-u").value, +$("p-c").value);
    $("p-out").textContent = !r ? "Enter the room size and CADR as numbers above zero."
      : r.enough ? `Yes. This room needs about ${r.need} cfm.` : `Not on its own. This room needs about ${r.need} cfm, so ${r.count} purifiers like this one.`;
  };

  /* ---------- family card ---------- */
  function drawKid() {
    const date = state.hours.slice(state.now).find(h => Sky.hourOf(h.time) < 18)?.time.slice(0, 10) || today();
    const head = el("h3", `Can we play outside? ${day(date)}, ${state.place}${state.isSample ? " (sample data)" : ""}`);
    const grid = el("div", null, "kid-grid");
    [["Morning", 7, 11], ["Lunch", 11, 14], ["Afternoon", 14, 18], ["Evening", 18, 21]].forEach(([name, a, b]) => {
      const list = state.hours.filter(h => h.time.startsWith(date) && Sky.hourOf(h.time) >= a && Sky.hourOf(h.time) < b);
      if (!list.length) return;
      const worst = Math.max(...list.map(h => h.aqi)), level = Sky.advice(worst, state.profile).level;
      const box = el("div", null, "kid-box"), face = el("div");
      face.innerHTML = Puff.cloudSVG(mood(worst)); // fixed markup from puff.js
      box.style.borderTopColor = Sky.band(worst).color;
      box.append(el("strong", name), face, el("span", { go: "Yes, play", ease: "Go gently", stay: "Play inside" }[level], "big-word"), el("span", `AQI up to ${worst}`, "small"));
      grid.append(box);
    });
    $("kid").replaceChildren(head, grid);
  }
  $("print").onclick = () => window.print();

  /* ---------- places, sharing, speech ---------- */
  function drawPlaces() {
    $("places").replaceChildren(...store.get("places", []).map(name => {
      const b = el("button", name, "quiet chip"); b.type = "button";
      b.onclick = () => App.load(() => App.geocode(name.split(",")[0]).then(loc => ({ ...loc, name })));
      return b;
    }));
  }
  const say = text => { $("status").textContent = text; };
  $("save-place").onclick = () => {
    if (state.isSample || state.place === "your area") return say("Search for a city first, then save it.");
    store.set("places", [state.place, ...store.get("places", []).filter(x => x !== state.place)].slice(0, 4)); drawPlaces(); say(`Saved ${state.place}.`);
  };
  const summary = () => {
    const h = state.hours[state.sel];
    return `${state.place}, ${day(h.time)} ${clock(h.time)}: US AQI ${h.aqi} (${Sky.band(h.aqi).name.toLowerCase()}). ${Sky.advice(h.aqi, state.profile).text}${state.isSample ? " Sample data, not a real reading." : " Forecast from Open-Meteo."}`;
  };
  $("share").onclick = async () => {
    try { await navigator.clipboard.writeText(summary()); say("Summary copied."); }
    catch { say(summary()); }
  };
  $("listen").onclick = () => {
    if (!window.speechSynthesis) return say("This browser can't read aloud.");
    speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(summary()));
  };

  /* ---------- diary extras ---------- */
  function drawChart() {
    const c = $("chart"), list = store.get("diary", []).filter(e => !e.sample);
    c.hidden = !list.length; if (!list.length) return;
    const w = c.clientWidth, h = 180, x = c.getContext("2d"), top = Math.max(150, ...list.map(e => e.aqi));
    c.width = w; c.height = h;
    x.strokeStyle = x.fillStyle = getComputedStyle(document.body).color;
    x.beginPath(); x.moveTo(30, 8); x.lineTo(30, h - 24); x.lineTo(w - 4, h - 24); x.stroke();
    x.font = "13px Nunito, sans-serif";
    x.fillText("5", 12, 18); x.fillText("0", 12, h - 24); x.fillText("AQI 0", 30, h - 6); x.fillText(String(top), w - 30, h - 6);
    list.forEach(e => { x.fillStyle = Sky.band(e.aqi).color; x.beginPath(); x.arc(36 + e.aqi / top * (w - 48), h - 26 - e.score / 5 * (h - 42), 7, 0, 7); x.fill(); });
  }
  $("log").addEventListener("submit", drawChart);
  $("clear").addEventListener("click", drawChart);
  $("plan-note").value = store.get("plan", "");
  $("plan-note").oninput = e => store.set("plan", e.target.value);

  /* ---------- display options ---------- */
  const opts = store.get("display", {});
  for (const key of ["large", "contrast", "still"]) {
    const box = $("o-" + key);
    box.checked = !!opts[key];
    document.documentElement.classList.toggle(key, !!opts[key]);
    box.onchange = () => { opts[key] = box.checked; store.set("display", opts); document.documentElement.classList.toggle(key, box.checked); drift(); dispatchEvent(new Event("resize")); };
  }

  /* ---------- drifting specks: more of them when fine particles are higher ---------- */
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, visible = true;
  const specks = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3, v: 0.2 + Math.random() }));
  function drift() {
    cancelAnimationFrame(frame);
    const c = $("motes"), x = c.getContext("2d");
    c.width = c.clientWidth; c.height = c.clientHeight;
    if (calm.matches || opts.still || !visible) return;
    const step = () => {
      const h = state.hours[state.sel], pm = h.parts.pm2_5?.aqi ?? h.aqi;
      x.clearRect(0, 0, c.width, c.height);
      x.fillStyle = Sky.band(h.aqi).color; x.globalAlpha = 0.45;
      for (const s of specks.slice(0, Math.min(110, Math.round(pm / 1.6)))) {
        s.x = (s.x + s.v * 0.0004) % 1; s.y = (s.y + Math.sin(s.x * 20) * 0.0002 + 1) % 1;
        x.beginPath(); x.arc(s.x * c.width, s.y * c.height, s.r, 0, 7); x.fill();
      }
      frame = requestAnimationFrame(step);
    };
    step();
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; drift(); }).observe($("motes"));
  calm.addEventListener("change", drift);

  function all() { drawDays(); drawActions(); drawWho(); drawRoutine(); drawKid(); drawPlaces(); drawChart(); }
  document.addEventListener("sky:data", all);
  $("theme").addEventListener("click", () => { drawDays(); drawChart(); });
  let timer;
  addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { all(); drift(); }, 200); });
  all(); drift();

  // A link such as ?city=Toronto opens straight on that place.
  const city = new URLSearchParams(location.search).get("city");
  if (city) App.load(() => App.geocode(city.slice(0, 60)));
})();

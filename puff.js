/* Puff: an on-device chatbot. A small naive Bayes classifier picks what you
   are asking about, and the reply is filled in from the forecast on screen.
   No language model and no server, so it cannot invent readings. */
(function (root) {
  "use strict";
  const Sky = typeof module !== "undefined" && module.exports ? require("./logic.js") : root.Sky;

  const EXAMPLES = {
    now: ["how is the air right now", "what is the air quality", "is it bad out", "current aqi", "how does the sky look today"],
    best: ["when should i go outside", "best time to run", "when is the air cleanest", "when can i walk my dog", "what time should i exercise", "good time for a bike ride"],
    exercise: ["can i run now", "is it safe to exercise", "can i play soccer", "should i go jogging", "is it ok to bike to school"],
    why: ["why is the air bad", "what is causing this", "what pollutant is it", "what is pm2.5", "what is ozone"],
    tomorrow: ["what about tomorrow", "how will the air be tomorrow", "forecast for tomorrow"],
    mask: ["do i need a mask", "should i wear an n95", "does a mask help"],
    indoors: ["how do i keep indoor air clean", "should i open the window", "do air purifiers help", "what can i do inside"],
    scale: ["what does aqi mean", "explain the colors", "what is the scale", "what do the numbers mean"],
    week: ["what about this week", "which day is best", "five day outlook", "this weekend", "best day for a picnic"],
    weather: ["is it too hot", "how cold is it", "what about the sun", "uv index", "will it rain", "do i need sunscreen"],
    purifier: ["what size air purifier do i need", "is my purifier big enough", "cadr", "hepa filter for my room"],
    guideline: ["who guideline", "how does this compare to health guidelines", "is this above the safe limit"],
    hello: ["hello", "hi puff", "hey there", "who are you", "what can you do"],
    thanks: ["thanks", "thank you", "that helps", "cool"]
  };

  // Filler words carry no topic, so they never decide an answer on their own.
  const STOP = new Set("a an the is it to of in on at be do my me we can could should would will does did and or for i s t".split(" "));
  const tokens = s => (s.toLowerCase().match(/[a-z0-9.]+/g) || []).map(w => w.replace(/\.+$/, "").replace(/(ing|s)$/, "")).filter(w => w && !STOP.has(w));
  const model = {}, vocab = new Set();
  for (const [intent, list] of Object.entries(EXAMPLES)) {
    const count = {}; let total = 0;
    list.forEach(s => tokens(s).forEach(t => { count[t] = (count[t] || 0) + 1; total++; vocab.add(t); }));
    model[intent] = { count, total };
  }

  function classify(text) {
    const known = tokens(text).filter(t => vocab.has(t));
    if (!known.length) return null;
    const scored = Object.entries(model).map(([intent, m]) => ({
      intent,
      score: known.reduce((s, t) => s + Math.log(((m.count[t] || 0) + 0.2) / (m.total + 0.2 * vocab.size)), 0)
    })).sort((a, b) => b.score - a.score);
    return scored[0].intent;
  }

  // Checked before anything else: these need a person, not a forecast.
  const EMERGENCY = /(can(?:'|’)?t|cannot|can not|hard to|struggl\w*|trouble) *(to )?breath|blue (lips|face|fingernails)|chest (pain|is tight|tightness)|(inhaler|puffer) (is not|isn'?t|not) (help|work)|passing out|passed out/i;

  const clock = iso => { const h = Sky.hourOf(iso); return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`; };
  const dayWord = (iso, nowIso) => iso.slice(0, 10) === nowIso.slice(0, 10) ? "today" : "tomorrow";

  /* ctx = { hours, now, profile, place, isSample } */
  function reply(text, ctx) {
    if (EMERGENCY.test(text)) {
      return { intent: "emergency", mood: "alert", text: "Trouble breathing can be an emergency. Call 911 or your local emergency number now, or ask someone near you to. Use your reliever inhaler as your action plan says. Don't wait for the air to improve." + (ctx.planNote ? ` Your saved note: ${ctx.planNote}` : "") };
    }
    const intent = classify(text);
    const { hours, now, profile } = ctx;
    if (!hours || !hours.length) return { intent, mood: "calm", text: "I don't have a forecast yet. Pick a city first." };
    const h = hours[now], b = Sky.band(h.aqi), a = Sky.advice(h.aqi, profile);
    const tag = ctx.isSample ? " (This is sample data, not a real reading.)" : "";
    const say = (t, mood) => ({ intent, mood: mood || (h.aqi <= 50 ? "happy" : h.aqi <= 100 ? "calm" : "worried"), text: t });

    if (intent === "now") return say(`In ${ctx.place} the US AQI is ${h.aqi}: ${b.name.toLowerCase()}. ${a.text}${tag}`);
    if (intent === "exercise") return say(`${a.level === "go" ? "Yes" : a.level === "ease" ? "Take it gently" : "Better not outdoors"}. The AQI is ${h.aqi}. ${a.text}${tag}`);
    if (intent === "best") {
      const w = Sky.bestWindow(hours, { from: now, duration: 1 });
      if (!w) return say("I can't find a daytime hour in the next 24. Try the planner with a wider range.");
      const s = hours[w.start];
      const warn = w.mean > Sky.LIMITS[profile] ? " Even that is above your comfort level, so consider staying in." : "";
      return say(`The cleanest daytime hour is ${clock(s.time)} ${dayWord(s.time, h.time)}, with an AQI near ${w.mean}.${warn}${tag}`);
    }
    if (intent === "why") {
      const k = Sky.mainPollutant(h);
      if (!k) return say("This forecast doesn't break the number down by pollutant.");
      const p = Sky.POLLUTANTS[k];
      return say(`The biggest share right now is ${p.name}, which usually comes from ${p.from}.${tag}`);
    }
    if (intent === "tomorrow") {
      const date = new Date(Date.parse(h.time.slice(0, 10) + "T00:00Z") + 86400000).toISOString().slice(0, 10);
      const day = hours.filter(x => x.time.startsWith(date) && Sky.hourOf(x.time) >= 7 && Sky.hourOf(x.time) < 21);
      if (!day.length) return say("I don't have tomorrow's forecast yet.");
      const v = day.map(x => x.aqi), lo = Math.min(...v), hi = Math.max(...v);
      return say(`Tomorrow between 7 am and 9 pm the AQI runs from ${lo} to ${hi}. The worst of it is ${Sky.band(hi).name.toLowerCase()}.${tag}`, hi > 100 ? "worried" : "calm");
    }
    if (intent === "week") {
      const days = Sky.daySummaries(hours, now);
      if (!days.length) return say("I don't have daytime hours ahead in this forecast.");
      const top = days.reduce((a, b) => b.mean < a.mean ? b : a);
      const name = new Date(top.date + "T12:00Z").toLocaleDateString("en", { weekday: "long", timeZone: "UTC" });
      return say(`${name} looks cleanest, with a daytime average AQI of ${top.mean}. Later days are less certain.${tag}`);
    }
    if (intent === "weather") {
      const w = h.wx;
      if (!w || w.feels == null) return say("I don't have weather for this place right now, only air quality.");
      return say(`It feels like ${Math.round(w.feels)} °C, UV index ${w.uv ?? "unknown"}, chance of rain ${w.rain ?? "unknown"}%.${w.uv >= 3 ? " Sun protection is a good idea." : ""}${tag}`);
    }
    if (intent === "purifier") return say("For smoke, look for a clean air delivery rate (CADR) of at least two thirds of the room's floor area in square feet. Try the room check in the Indoors section.");
    if (intent === "guideline") {
      const over = Sky.whoCheck(hours, now).filter(g => g.ratio > 1);
      return say((over.length ? `Over the next 24 hours, ${over.map(g => `${Sky.POLLUTANTS[g.key].name} reaches ${g.ratio} times`).join(" and ")} the WHO short-term guideline.` : "No pollutant I can check is above its WHO short-term guideline in the next 24 hours.") + tag);
    }
    if (intent === "mask") return say("A well-fitted N95 or similar respirator filters particles such as smoke. It does not filter ozone or other gases. Ask a clinician if you have a heart or lung condition.");
    if (intent === "indoors") return say("When outdoor air is poor, close windows, run a HEPA purifier if you have one, and avoid smoke, candles and frying. Never run a gas generator or grill indoors.");
    if (intent === "scale") return say("US AQI: 0 to 50 is good, 51 to 100 moderate, 101 to 150 unhealthy for sensitive groups, 151 to 200 unhealthy, 201 to 300 very unhealthy, and above 300 hazardous.");
    if (intent === "hello") return say("Hi, I'm Puff. Ask me how the air is, when to go out, why it looks that way, or what about tomorrow.", "happy");
    if (intent === "thanks") return say("You're welcome. Breathe easy.", "happy");
    return say("I only know about air and time outside. Try “when should I go for a walk?” or “why is it hazy?”. For health symptoms, talk to a doctor or nurse.", "calm");
  }

  /* The cloud itself, as SVG with a wet-paint edge. */
  function cloudSVG(mood) {
    const tint = { happy: "#8cc4e6", calm: "#a9c7b0", worried: "#e6bd6e", alert: "#d98a9d" }[mood] || "#8cc4e6";
    const mouth = { happy: "M50 62q10 11 20 0", calm: "M52 65h16", worried: "M51 68q9 -8 18 0", alert: "M54 66a6 6 0 1 0 12 0a6 6 0 1 0 -12 0" }[mood] || "M50 62q10 11 20 0";
    const shape = "M28 82C8 82 6 55 26 52C22 30 50 20 61 36C72 22 101 30 95 52C116 52 116 82 92 82C80 94 40 94 28 82Z";
    return `<svg viewBox="0 0 120 110" aria-hidden="true">
      <filter id="wet" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence baseFrequency=".055" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter>
      <g filter="url(#wet)"><path d="${shape}" fill="${tint}" opacity=".55"/><path d="${shape}" fill="${tint}" opacity=".55" transform="translate(5 5) scale(.92)"/><path d="${shape}" fill="none" stroke="${tint}" stroke-width="2.5"/></g>
      <ellipse cx="36" cy="66" rx="7" ry="4" fill="#e78ca0" opacity=".6"/><ellipse cx="84" cy="66" rx="7" ry="4" fill="#e78ca0" opacity=".6"/>
      <g class="eyes" fill="#1e2a44"><circle cx="46" cy="55" r="4"/><circle cx="74" cy="55" r="4"/></g>
      <path d="${mouth}" fill="none" stroke="#1e2a44" stroke-width="3" stroke-linecap="round"/></svg>`;
  }

  const api = { classify, reply, cloudSVG };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Puff = api;
})(this);

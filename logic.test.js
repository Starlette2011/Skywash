const test = require("node:test"), assert = require("node:assert");
const Sky = require("../logic.js"), Puff = require("../puff.js");
const hours = Sky.sampleForecast("2026-12-24");
const ctx = { hours, now: 7, profile: "general", place: "Sample City", isSample: true };

test("AQI category boundaries", () => {
  assert.deepStrictEqual([0, 50, 51, 100, 101, 151, 201, 301].map(v => Sky.band(v).key),
    ["good", "good", "moderate", "moderate", "usg", "unhealthy", "very", "hazard"]);
});
test("sensitive profiles get stricter advice", () => {
  assert.strictEqual(Sky.advice(80, "general").level, "go");
  assert.strictEqual(Sky.advice(80, "asthma").level, "ease");
});
test("best window respects daytime range and is the minimum", () => {
  const w = Sky.bestWindow(hours, { from: 7, duration: 2 });
  for (let i = 7; i <= 29; i++) {
    const s = hours.slice(i, i + 2);
    if (s.every(h => Sky.hourOf(h.time) >= 7 && Sky.hourOf(h.time) < 21))
      assert.ok(w.mean <= Math.round((s[0].aqi + s[1].aqi) / 2));
  }
  assert.strictEqual(Sky.bestWindow(hours, { earliest: 10, latest: 11, duration: 2 }), null);
});
test("parses an Open-Meteo shaped response and skips gaps", () => {
  const out = Sky.parseForecast({ hourly: { time: ["2026-12-24T00:00", "2026-12-24T01:00"], us_aqi: [42, null], us_aqi_pm2_5: [42, null], pm2_5: [10, null] } });
  assert.strictEqual(out.length, 1);
  assert.strictEqual(Sky.mainPollutant(out[0]), "pm2_5");
});
test("diary stays quiet without enough data", () => {
  assert.strictEqual(Sky.diaryInsight([{ aqi: 90, score: 3 }]).ready, false);
  const many = [20, 30, 40, 45, 80, 90, 120].map(aqi => ({ aqi, score: aqi > 50 ? 3 : 1 }));
  assert.match(Sky.diaryInsight(many).text, /higher.*not proof/);
});
test("calendar file has the right span", () => {
  const ics = Sky.toICS({ time: "2026-12-24T23:00" }, 2, "Toronto, CA");
  assert.match(ics, /DTSTART:20261224T230000/);
  assert.match(ics, /DTEND:20261225T010000/);
  assert.match(ics, /Toronto\\, CA/);
});
test("Puff understands everyday questions", () => {
  const cases = { "How's the air?": "now", "When should I go out?": "best", "Why is it like this?": "why", "can I go jogging": "exercise", "what about tomorrow?": "tomorrow", "do I need a mask": "mask", "should I open my window": "indoors" };
  for (const [q, want] of Object.entries(cases)) assert.strictEqual(Puff.classify(q), want, q);
});
test("Puff escalates breathing trouble and labels sample data", () => {
  for (const q of ["I can't breathe", "my inhaler isn't working", "it's hard to breathe", "his lips... blue lips"]) assert.strictEqual(Puff.reply(q, ctx).intent, "emergency", q);
  assert.match(Puff.reply("how is the air", ctx).text, /sample data/);
  assert.match(Puff.reply("who won the game", ctx).text, /only know about air|Hi, I'm Puff/);
});

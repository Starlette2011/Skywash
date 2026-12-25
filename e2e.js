// End-to-end check with the forecast service simulated, so it runs offline.
const { chromium } = require("playwright");
const assert = require("assert");
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true });
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const time = Array.from({ length: 72 }, (_, i) => new Date(+start + i * 3600000).toISOString().slice(0, 16));
  const hourly = { time, us_aqi: time.map(() => 42), us_aqi_pm2_5: time.map(() => 42), pm2_5: time.map(() => 9) };
  const json = body => ({ status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify(body) });
  await ctx.route("https://geocoding-api.open-meteo.com/**", r => r.fulfill(json(r.request().url().includes("Nowhere") ? {} : { results: [{ name: "Testville", country_code: "CA", latitude: 1, longitude: 2 }] })));
  await ctx.route("https://air-quality-api.open-meteo.com/**", r => r.fulfill(json({ utc_offset_seconds: 0, hourly })));
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto("http://localhost:8765/");
  const search = async name => { await p.fill("#city", name); await p.click("#search button"); await p.waitForTimeout(400); };
  await search("Testville");
  assert.strictEqual(await p.textContent("#aqi"), "42");
  assert.match(await p.textContent("#status"), /Live forecast for Testville, CA/);
  await search("Nowhere");
  assert.match(await p.textContent("#status"), /No city found/);
  await p.fill("#city2", "Testville"); await p.click("#other button"); await p.waitForTimeout(400);
  assert.match(await p.textContent("#compare-out"), /about the same/);
  for (const [sel, name] of [["#ics", "time-outside.ics"], ["#postcard", "skywash-postcard.png"], ["#export", "breathing-diary.csv"]]) {
    const [d] = await Promise.all([p.waitForEvent("download"), p.click(sel)]);
    assert.strictEqual(d.suggestedFilename(), name);
    if (sel === "#postcard") await d.saveAs("/tmp/postcard.png");
  }
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(800);
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(800);
  assert.match(await p.textContent("#status"), /saved/);
  assert.strictEqual(await p.textContent("#aqi"), "42");
  assert.deepStrictEqual(errs, []);
  console.log("end-to-end: all checks passed"); await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });

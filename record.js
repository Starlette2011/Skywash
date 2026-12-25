// Records the captioned demo from the running app.
// Usage: python3 -m http.server 8765 &  then  node tools/record.js
const { chromium } = require("playwright");
const fs = require("fs"), { execFileSync } = require("child_process");
(async () => {
  const size = { width: 1280, height: 720 };
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: size, colorScheme: "light", recordVideo: { dir: "video-raw", size }, acceptDownloads: true });
  const t0 = Date.now();
  const p = await ctx.newPage();
  await p.goto("http://localhost:8765/");
  await p.evaluate(async () => {
    await document.fonts.ready;
    const c = document.createElement("div"); c.id = "cap";
    c.style.cssText = "position:fixed;left:50%;top:8px;transform:translateX(-50%);width:max-content;max-width:820px;text-align:center;background:#101729;color:#fff;font:700 23px/1.35 Nunito,sans-serif;padding:8px 18px;border-radius:10px;z-index:99";
    const m = document.createElement("div");
    m.style.cssText = "position:fixed;width:20px;height:20px;border-radius:50%;background:rgba(200,97,122,.8);border:2px solid #fff;pointer-events:none;z-index:100;left:-40px";
    document.body.append(c, m);
    addEventListener("mousemove", e => { m.style.left = e.clientX - 10 + "px"; m.style.top = e.clientY - 10 + "px"; });
  });
  const cues = []; const start = (Date.now() - t0) / 1000;
  const wait = ms => p.waitForTimeout(ms);
  const point = async sel => { const box = await p.locator(sel).first().boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 }); };
  const click = async sel => { await point(sel); await p.locator(sel).first().click(); };
  const go = id => p.evaluate(i => document.querySelector(i).scrollIntoView({ behavior: "smooth" }), id);
  const slide = async offset => { await p.evaluate(o => { const s = document.getElementById("time"); s.value = +s.min + o; s.dispatchEvent(new Event("input")); }, offset); };
  async function scene(seconds, text, action) {
    const from = Date.now();
    cues.push({ at: (from - t0) / 1000 - start, seconds, text });
    await p.evaluate(t => document.getElementById("cap").textContent = t, text);
    if (action) await action();
    await wait(Math.max(0, seconds * 1000 - (Date.now() - from)));
  }
  await scene(8, "For someone with asthma, when you go outside can matter.");
  await scene(9, "Skywash paints the next two days of air quality as a watercolor sky.");
  await scene(9, "This recording uses sample data, labelled on screen. City search loads live forecasts.", () => point("#city"));
  await scene(13, "Drag through time. As smoke arrives, the sky turns from blue to ochre and rose.", async () => {
    await point("#time"); for (let i = 0; i <= 27; i++) { await slide(i); await wait(330); } });
  await scene(7, "The number, the category and the advice all update together.", () => point("#aqi"));
  await scene(10, "Choose who is going out. Asthma sets a stricter comfort limit.", async () => {
    await go("#plan"); await wait(1500); await click("[value=asthma]"); });
  await scene(11, "The planner finds the cleanest window inside your own hours.", async () => {
    await point("#duration"); await p.selectOption("#duration", "2"); await wait(2500); await point("#window"); });
  await scene(8, "Add that window to your calendar, and see which pollutant leads.", async () => {
    await click("#ics"); await wait(2000); await point("#parts"); });
  await scene(10, "Meet Puff. It runs on your device and answers from the forecast on screen.", async () => {
    await click("#puff-open"); await wait(1200); await click("text=When should I go out?"); });
  await scene(8, "Ask why the air looks the way it does.", () => click("text=Why is it like this?"));
  await scene(9, "If you describe trouble breathing, Puff tells you to get emergency help.", async () => {
    await point("#q"); await p.locator("#q").pressSequentially("I can't breathe", { delay: 90 }); await p.keyboard.press("Enter"); });
  await scene(8, "A private breathing diary stays in your browser and exports as CSV.", async () => {
    await click("#puff-close"); await go("#diary"); await wait(1500); await p.selectOption("#score", "2"); await click("#log button"); });
  await scene(7, "Dark mode, keyboard support and reduced motion are built in.", async () => {
    await go("#top"); await wait(1500); await click("#theme"); });
  await scene(6, "Skywash: find a cleaner hour to go outside.", async () => { await click("#play"); });
  const total = cues.at(-1).at + cues.at(-1).seconds;
  const video = p.video(); await ctx.close(); const raw = await video.path(); await b.close();
  const stamp = s => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",");
  fs.writeFileSync("demo-captions.srt", cues.map((c, i) => `${i + 1}\n${stamp(c.at)} --> ${stamp(c.at + c.seconds)}\n${c.text}\n`).join("\n"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(start), "-i", raw, "-t", String(total), "-r", "30", "-c:v", "libx264", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "skywash-demo.mp4"]);
  fs.rmSync("video-raw", { recursive: true });
  console.log("seconds:", total.toFixed(1));
})();

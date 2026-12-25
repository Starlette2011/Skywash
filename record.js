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
    c.style.cssText = "position:fixed;left:50%;top:8px;transform:translateX(-50%);width:max-content;max-width:820px;text-align:center;background:#101729;color:#fff;font:700 23px/1.35 Nunito,sans-serif;padding:8px 18px;border-radius:10px;z-index:99;pointer-events:none";
    const m = document.createElement("div");
    m.style.cssText = "position:fixed;width:20px;height:20px;border-radius:50%;background:rgba(200,97,122,.8);border:2px solid #fff;pointer-events:none;z-index:100;left:-40px";
    document.body.append(c, m);
    addEventListener("mousemove", e => { m.style.left = e.clientX - 10 + "px"; m.style.top = e.clientY - 10 + "px"; });
  });
  const cues = []; const start = (Date.now() - t0) / 1000;
  const wait = ms => p.waitForTimeout(ms);
  const point = async sel => { const box = await p.locator(sel).first().boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 }); };
  const click = async sel => { await point(sel); await p.locator(sel).first().click({ force: true }); };
  const go = id => p.evaluate(i => document.querySelector(i).scrollIntoView({ behavior: "smooth" }), id);
  const slide = async offset => { await p.evaluate(o => { const s = document.getElementById("time"); s.value = +s.min + o; s.dispatchEvent(new Event("input")); }, offset); };
  async function scene(seconds, text, action) {
    const from = Date.now();
    cues.push({ at: (from - t0) / 1000 - start, seconds, text });
    await p.evaluate(t => document.getElementById("cap").textContent = t, text);
    if (action) await action();
    await wait(Math.max(0, seconds * 1000 - (Date.now() - from)));
  }
  await scene(7, "For someone with asthma, when you go outside can matter.");
  await scene(8, "Skywash paints five days of air quality as a watercolor landscape. This is sample data.");
  await scene(11, "Drag through time. As smoke arrives, the sky turns and the far hills fade.", async () => {
    await point("#time"); for (let i = 0; i <= 27; i++) { await slide(i); await wait(270); } });
  await scene(9, "See the days ahead, with a to-do list for you and for everyone's air.", async () => {
    await go("#week"); await wait(2200); await point("#days .day:nth-child(2)"); await wait(1500); await go("#do-you"); });
  await scene(6, "The next 24 hours are compared with WHO guideline levels.", () => go("#who"));
  await scene(9, "The planner finds your cleanest window, and can avoid heat, sun or rain.", async () => {
    await go("#plan"); await wait(1500); await click("[value=asthma]"); await click("#c-rain"); await point("#window"); });
  await scene(11, "Add your routine. Skywash suggests clearly cleaner times nearby.", async () => {
    await go("#routine"); await wait(1500); await click("#example"); await wait(1500); await point("#items .slot"); });
  await scene(9, "Check whether an air purifier is big enough for your room.", async () => {
    await go("#indoors"); await wait(1200);
    for (const [id, v] of [["#p-l", "5"], ["#p-w", "4"], ["#p-c", "70"]]) await p.fill(id, v);
    await click("#room button"); });
  await scene(8, "A printable picture card helps children read the day.", () => go("#card"));
  await scene(9, "Meet Puff. It runs on your device and answers from the forecast.", async () => {
    await click("#puff-open"); await wait(900); await click("text=Which day is best?"); });
  await scene(9, "Describe trouble breathing and Puff tells you to get emergency help.", async () => {
    await point("#q"); await p.locator("#q").pressSequentially("I can't breathe", { delay: 80 }); await p.keyboard.press("Enter"); });
  await scene(8, "A private diary stays in your browser, with room for your action plan.", async () => {
    await click("#puff-close"); await go("#diary"); await wait(1400); await p.selectOption("#score", "2"); await click("#log button"); });
  await scene(9, "Dark mode, larger text, high contrast and a still sky are built in.", async () => {
    await go("#top"); await wait(1300); await click("#theme"); await wait(1500); await click("#display summary"); await wait(900); await click("#o-large"); await wait(1800); await click("#o-large"); await click("#display summary"); });
  await scene(8, "It works offline with your last forecast. Find a cleaner hour with Skywash.", () => click("#play"));
  const total = cues.at(-1).at + cues.at(-1).seconds;
  const video = p.video(); await ctx.close(); const raw = await video.path(); await b.close();
  const stamp = s => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",");
  fs.writeFileSync("demo-captions.srt", cues.map((c, i) => `${i + 1}\n${stamp(c.at)} --> ${stamp(c.at + c.seconds)}\n${c.text}\n`).join("\n"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(start), "-i", raw, "-t", String(total), "-r", "30", "-c:v", "libx264", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "skywash-demo.mp4"]);
  fs.rmSync("video-raw", { recursive: true });
  console.log("seconds:", total.toFixed(1));
})();

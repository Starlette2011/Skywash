const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [name, w, h, scheme] of [["light", 1280, 800, "light"], ["dark", 1280, 800, "dark"], ["phone", 390, 844, "light"]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: scheme, reducedMotion: "reduce" });
    p.on("console", m => m.type() === "error" && errs.push(m.text())); p.on("pageerror", e => errs.push(e.message));
    await p.goto("http://localhost:8765/"); await p.waitForTimeout(900);
    await p.screenshot({ path: `/tmp/${name}.png` });
    if (name === "light") { await p.click("#puff-open"); await p.click("text=When should I go out?"); await p.screenshot({ path: "/tmp/chat.png" }); await p.click("#puff-close"); await p.screenshot({ path: "/tmp/full.png", fullPage: true }); }
    if (name === "phone") console.log("overflow px:", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  }
  console.log("errors:", errs); await b.close();
})();

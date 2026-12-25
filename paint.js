/* Watercolor by layering many faint, jittered polygons. Seeded, so the same
   reading always paints the same sky. */
(function (root) {
  "use strict";
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function deform(pts, r, spread, depth) {
    if (!depth) return pts;
    const out = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      out.push(p, [(p[0] + q[0]) / 2 + (r() - 0.5) * len * spread, (p[1] + q[1]) / 2 + (r() - 0.5) * len * spread]);
    });
    return deform(out, r, spread, depth - 1);
  }
  function blot(ctx, x, y, rad, color, r, strength) {
    const base = [];
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      base.push([x + Math.cos(a) * rad * 1.35, y + Math.sin(a) * rad * 0.8]);
    }
    const shape = deform(base, r, 0.55, 3);
    ctx.fillStyle = color;
    for (let k = 0; k < 14; k++) {
      ctx.globalAlpha = strength;
      ctx.beginPath();
      deform(shape, r, 0.7, 2).forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function paintSky(canvas, aqi, dark, seed) {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    const scale = Math.min(root.devicePixelRatio || 1, 1.5);
    canvas.width = w * scale; canvas.height = h * scale;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = dark ? "#141b2e" : "#f4f7f9";
    ctx.fillRect(0, 0, w, h);
    const r = rng(seed || 11);
    const main = root.Sky.band(aqi).color;
    // More, larger blooms of the band color as the air gets dirtier.
    const dirt = Math.min(aqi / 200, 1);
    const strength = dark ? 0.024 : 0.028;
    for (let i = 0; i < 7; i++) blot(ctx, r() * w, r() * h * 0.75, Math.min(w, h) * (0.2 + r() * 0.2), i % 2 ? "#3b8fc4" : "#7fb7dd", r, strength * (1 - dirt * 0.75));
    for (let i = 0; i < 4 + Math.round(dirt * 8); i++) blot(ctx, w * (0.35 + r() * 0.75), r() * h, Math.min(w, h) * (0.12 + r() * (0.12 + dirt * 0.18)), main, r, strength);
    // Paper grain.
    for (let i = 0; i < w * h / 90; i++) {
      ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,.07)" : "rgba(30,42,68,.05)";
      ctx.fillRect(r() * w, r() * h, 1.4, 1.4);
    }
  }
  root.Paint = { paintSky };
})(this);

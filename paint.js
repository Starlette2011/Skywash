/* A watercolor landscape built from layered, jittered, translucent shapes.
   The sky takes the color of the air, and far hills fade as it gets dirtier.
   Seeded, so the same reading always paints the same picture. */
(function (root) {
  "use strict";
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function deform(pts, r, spread, depth) {
    if (!depth) return pts;
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      out.push(p, [(p[0] + q[0]) / 2 + (r() - 0.5) * len * spread, (p[1] + q[1]) / 2 + (r() - 0.5) * len * spread]);
    }
    return deform(out, r, spread, depth - 1);
  }
  const trace = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };

  // One wash: several faint passes of the same ragged shape, then a darker wet edge.
  function wash(ctx, base, color, r, { alpha = 0.1, passes = 7, spread = 0.22, edge = 0 } = {}) {
    const shape = deform(base, r, spread, 3);
    ctx.fillStyle = ctx.strokeStyle = color;
    for (let k = 0; k < passes; k++) { ctx.globalAlpha = alpha; trace(ctx, deform(shape, r, spread * 1.4, 2)); ctx.fill(); }
    if (edge) { ctx.globalAlpha = edge; ctx.lineWidth = 1.2; trace(ctx, shape); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  const ellipse = (x, y, rx, ry) => Array.from({ length: 10 }, (_, i) => [x + Math.cos(i / 10 * 6.283) * rx, y + Math.sin(i / 10 * 6.283) * ry]);
  // Rolling ridge line: two slow waves with a little jitter.
  function ridge(w, h, y, height, r, bumps) {
    const pts = [[-60, h + 40], [-60, y]], p1 = r() * 6.3, p2 = r() * 6.3, n = 28;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const v = 0.55 * (1 + Math.sin(u * bumps * 2.4 + p1)) / 2 + 0.45 * (1 + Math.sin(u * bumps * 1.3 + p2)) / 2;
      pts.push([w * u, y - height * (0.15 + v * v * 1.1) + (r() - 0.5) * height * 0.09]);
    }
    pts.push([w + 60, y], [w + 60, h + 40]);
    return pts;
  }

  function mix(a, b, t) {
    const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
  }

  function scene(ctx, w, h, aqi, dark, seed, hour) {
    const r = rng(seed), band = root.Sky.band(aqi).color;
    const dirt = Math.min(Math.max((aqi - 35) / 140, 0), 1);
    const night = hour < 6 || hour >= 19, golden = (hour >= 6 && hour < 9) || (hour >= 16 && hour < 19);
    const paper = dark ? "#121a30" : "#f8f5ee";
    ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);

    // Sky: graded color, then loose blooms.
    const top = mix(dark ? "#27406e" : night ? "#8493c4" : "#8fc3e6", band, dirt * 0.85);
    const low = mix(dark ? "#1d2a4a" : golden ? "#f6cdb4" : night ? "#cfd0e8" : "#dcefee", band, dirt * 0.45);
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.8);
    g.addColorStop(0, top); g.addColorStop(0.75, low); g.addColorStop(1, paper);
    ctx.globalAlpha = dark ? 0.85 : 0.72; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
    const unit = Math.min(w, h);
    for (let i = 0; i < 8; i++) wash(ctx, ellipse(r() * w, r() * h * 0.5, unit * (0.18 + r() * 0.3), unit * (0.07 + r() * 0.12)), i % 3 ? top : low, r, { alpha: 0.045, spread: 0.5, edge: 0.05 });
    // Clouds left as pale paper.
    for (let i = 0; i < 5; i++) {
      const cx = r() * w, cy = h * (0.08 + r() * 0.35);
      for (let j = 0; j < 3; j++) wash(ctx, ellipse(cx + j * unit * 0.07, cy - (j === 1 ? unit * 0.03 : 0), unit * 0.1, unit * 0.045), dark ? "#8fa3cf" : "#ffffff", r, { alpha: dark ? 0.014 : 0.07, spread: 0.4 });
    }
    if (dark || night) {
      ctx.fillStyle = "#fff8df";
      for (let i = 0; i < 90; i++) { ctx.globalAlpha = 0.25 + r() * 0.6; ctx.beginPath(); ctx.arc(r() * w, r() * h * 0.45, r() * (dark ? 1.6 : 1), 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    // Sun or moon travels left to right with the hour.
    const t = night ? ((hour + 24 - 19) % 24) / 11 : (hour - 6) / 13;
    const sx = w * (0.5 + 0.12 * t), sy = h * (0.27 - 0.17 * Math.sin(Math.PI * t)), sr = unit * 0.055;
    const glow = night ? "#f4efd2" : mix("#f5c261", "#d96a55", dirt);
    wash(ctx, ellipse(sx, sy, sr * 2, sr * 2), glow, r, { alpha: 0.028, spread: 0.3 });
    wash(ctx, ellipse(sx, sy, sr, sr), glow, r, { alpha: night ? 0.11 : 0.15, spread: 0.1, edge: 0.3 });

    // Hills, far to near. Haze eats the far ones first.
    const haze = mix(low, band, 0.35);
    const layers = [
      { y: 0.66, tall: 0.18, color: "#7f9fc4", bumps: 6, fade: 0.9 },
      { y: 0.73, tall: 0.13, color: "#6b9a9a", bumps: 8, fade: 0.65 },
      { y: 0.8, tall: 0.09, color: "#789f6c", bumps: 5, fade: 0.3 }
    ];
    layers.forEach(l => {
      let color = mix(l.color, haze, dirt * l.fade);
      if (dark) color = mix(color, "#0f1730", 0.55);
      wash(ctx, ridge(w, h, h * l.y, h * l.tall, r, l.bumps), color, r, { alpha: 0.13 * (1 - dirt * l.fade * 0.55), passes: 8, spread: 0.09, edge: 0.28 * (1 - dirt * l.fade) });
      wash(ctx, ellipse(r() * w, h * (l.y + 0.02), w * 0.45, h * 0.025), dark ? "#1d2a4a" : paper, r, { alpha: 0.07, spread: 0.3 });
    });
    // Meadow, trees and a few flowers.
    const grass = mix(dark ? "#1f3a3a" : "#9dbb78", band, dirt * 0.25);
    wash(ctx, ridge(w, h, h * 0.865, h * 0.035, r, 4), grass, r, { alpha: 0.15, passes: 8, spread: 0.08, edge: 0.2 });
    const leaf = dark ? "#16302f" : mix("#4f7f5f", band, dirt * 0.3);
    [0.035, 0.075, 0.105, 0.88, 0.925, 0.96].forEach((fx, i) => {
      const x = w * fx, y = h * (0.84 + r() * 0.05), s = unit * (0.028 + r() * 0.024);
      ctx.strokeStyle = dark ? "#0f1c25" : "#6d5a4a"; ctx.globalAlpha = 0.6; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + s * 2.2); ctx.lineTo(x, y); ctx.stroke(); ctx.globalAlpha = 1;
      wash(ctx, ellipse(x, y, s * 0.8, s * 1.25), i % 2 ? leaf : mix(leaf, "#8fae6a", 0.4), r, { alpha: 0.11, spread: 0.35, edge: 0.25 });
    });
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = ["#e58fa4", "#f3c35c", "#fffdf6"][i % 3]; ctx.globalAlpha = dark ? 0.35 : 0.85;
      ctx.beginPath(); ctx.arc(r() * w, h * (0.875 + r() * 0.115), 1.2 + r() * 2.4, 0, 7); ctx.fill();
    }
    // Birds only when the air is good and it is light.
    if (aqi <= 50 && !night) {
      ctx.strokeStyle = dark ? "#cdd8f2" : "#40557d"; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const x = w * (0.45 + i * 0.035), y = h * (0.2 + (i % 2) * 0.035), s = unit * 0.014;
        ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s * 0.4, y - s, x, y); ctx.quadraticCurveTo(x + s * 0.4, y - s, x + s, y); ctx.stroke();
      }
    }
    // Paper tooth.
    ctx.globalAlpha = 1;
    for (let i = 0; i < w * h / 70; i++) {
      ctx.fillStyle = r() > 0.5 ? (dark ? "rgba(255,255,255,.035)" : "rgba(255,255,255,.16)") : "rgba(30,42,68,.06)";
      ctx.fillRect(r() * w, r() * h, 1.3, 1.3);
    }
  }

  const cache = new Map(), running = new WeakMap();
  function paintSky(canvas, aqi, dark, seed, hour = 13, fade = false) {
    const onPage = canvas.clientWidth > 0;
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    const scale = Math.min(root.devicePixelRatio || 1, 1.5);
    const key = [w, h, Math.round(aqi / 4), dark, seed, hour].join();
    let art = cache.get(key);
    if (!art) {
      art = document.createElement("canvas");
      art.width = w * scale; art.height = h * scale;
      const c = art.getContext("2d"); c.scale(scale, scale);
      scene(c, w, h, aqi, dark, seed, hour);
      cache.set(key, art);
      if (cache.size > 40) cache.delete(cache.keys().next().value);
    }
    const ctx = canvas.getContext("2d");
    cancelAnimationFrame(running.get(canvas));
    const still = !onPage || root.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fade || still || canvas.width !== art.width || canvas.height !== art.height) {
      canvas.width = art.width; canvas.height = art.height;
      ctx.drawImage(art, 0, 0);
      return;
    }
    let step = 0;
    const blend = () => {
      ctx.globalAlpha = ++step >= 9 ? 1 : 0.28; ctx.drawImage(art, 0, 0); ctx.globalAlpha = 1;
      if (step < 9) running.set(canvas, requestAnimationFrame(blend));
    };
    blend();
  }
  root.Paint = { paintSky };
})(this);

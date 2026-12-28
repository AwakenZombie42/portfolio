/* The cave behind the page: rock that scrolls at different speeds, drifting embers, water at the bottom,
   and crystals that light up when the cursor, the dragon or its fire comes near. */
(function () {
  "use strict";

  const canvas = document.getElementById("cave");
  const ctx = canvas && canvas.getContext("2d");
  if (!ctx) return;

  // RGB triples of the palette in css/style.css
  const LIGHT = "180,150,207", DARK = "56,24,84", DEEP = "21,9,32";
  const rgba = (c, a) => `rgba(${c},${a})`;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;

  let W, H, small, walls = [], ceiling, floor, maxScroll = 1;
  let scroll = 0, last = 0, moving = true;
  const sparks = [], pointer = { x: -9999, y: -9999, glow: 0, on: false };
  let crystals = [];

  /* ---------- Cave scenery, painted once per resize ---------- */

  // Seeded so the cave looks the same on every visit
  function random(seed) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }
  function layer(w, h, paint) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w); c.height = Math.ceil(h);
    paint(c.getContext("2d"), c.width, c.height);
    return c;
  }

  // Rock on both sides. The profile repeats every H pixels, so it can scroll for ever.
  function wall(seed, reach, fill, edge) {
    return layer(W, H, (g, w, h) => {
      const rnd = random(seed), steps = 26;
      for (const side of [0, 1]) {
        const xs = Array.from({ length: steps }, () => w * reach * (0.35 + rnd() * 0.65));
        xs.push(xs[0]);
        const X = (x) => (side ? w - x : x);
        const grad = g.createLinearGradient(X(0), 0, X(w * reach), 0);
        grad.addColorStop(0, fill); grad.addColorStop(0.7, fill); grad.addColorStop(1, edge);
        g.fillStyle = grad;
        g.beginPath(); g.moveTo(X(-2), 0);
        xs.forEach((x, i) => g.lineTo(X(x), (i / steps) * h));
        g.lineTo(X(-2), h); g.fill();
        // Facets that catch the light
        for (let i = 0; i < steps; i++) {
          const y = (i / steps) * h, y2 = ((i + 1) / steps) * h;
          g.fillStyle = rgba(LIGHT, 0.02 + rnd() * 0.06);
          g.beginPath(); g.moveTo(X(xs[i]), y); g.lineTo(X(xs[i + 1]), y2);
          g.lineTo(X(xs[i] * (0.3 + rnd() * 0.4)), (y + y2) / 2); g.fill();
        }
      }
    });
  }

  function spikes(g, w, h, seed, count, up, color, tall) {
    const rnd = random(seed);
    for (let i = 0; i < count; i++) {
      const x = ((i + rnd()) / count) * w, half = w / count * (0.35 + rnd() * 0.6);
      const len = h * tall * (0.3 + rnd() * 0.7), base = up ? h : 0, tip = up ? h - len : len;
      const mid = lerp(base, tip, 0.35);
      const grad = g.createLinearGradient(x - half, 0, x + half, 0);
      grad.addColorStop(0, color); grad.addColorStop(0.45, rgba(DARK, 1)); grad.addColorStop(1, color);
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(x - half, base);
      g.quadraticCurveTo(x - half * 0.25, mid, x, tip);
      g.quadraticCurveTo(x + half * 0.3, mid, x + half, base); g.fill();
    }
  }

  function build() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = canvas.clientWidth; H = canvas.clientHeight; small = W < 820;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = small ? 0.75 : 1;
    walls = [
      { speed: 0.12, img: wall(11, 0.3 * r, "rgb(66,31,99)", "rgb(84,42,124)") },
      { speed: 0.3, img: wall(29, 0.19 * r, "rgb(42,18,65)", "rgb(62,28,94)") },
      { speed: 0.65, img: wall(47, 0.07 * r, "rgb(21,9,32)", "rgb(38,16,58)") }
    ];
    ceiling = layer(W, H * 0.5, (g, w, h) => {
      spikes(g, w, h, 5, small ? 9 : 19, false, "rgb(48,21,74)", 0.72);
      spikes(g, w, h, 8, small ? 7 : 14, false, "rgb(21,9,32)", 0.42);
    });
    floor = layer(W, H * 0.3, (g, w, h) => {
      spikes(g, w, h, 21, small ? 8 : 17, true, "rgb(21,9,32)", 0.75);
    });
    // Crystals sit on the middle rock layer: [side, height on the tile, size, lean]
    const rnd = random(83), count = small ? 6 : 9;
    crystals = Array.from({ length: count }, (_, i) => {
      const side = i % 2, size = (small ? 34 : 62) * (0.7 + rnd() * 0.6), seed = 100 + i * 37;
      return { x: (side ? 1 - 0.085 * r : 0.085 * r) * W + (side ? 1 : -1) * rnd() * W * 0.03, y: ((i + 0.3 + rnd() * 0.4) / count) * H, size,
        off: crystal(seed, size, side, false), lit: crystal(seed, size, side, true), hot: 0, level: 0 };
    });
    measure();
  }

  // A cluster of shards growing out of the wall
  function crystal(seed, size, side, lit) {
    return layer(size * 3, size * 3, (g, w) => {
      const rnd = random(seed), c = w / 2; g.translate(c, c); if (side) g.scale(-1, 1);
      if (lit) {
        const halo = g.createRadialGradient(size * 0.3, 0, 0, size * 0.3, 0, size * 1.1);
        halo.addColorStop(0, "rgba(190,110,255,.55)"); halo.addColorStop(1, "rgba(146,62,220,0)");
        g.fillStyle = halo; g.fillRect(-c, -c, w, w);
      }
      for (let i = 0; i < 6; i++) {
        const a = -0.95 + (i / 5) * 1.9 + (rnd() - 0.5) * 0.2, l = size * (0.55 + rnd() * 0.65), t = size * (0.07 + rnd() * 0.07);
        g.save(); g.rotate(a);
        [[-1, lit ? "#a854f5" : "#4d2875"], [1, lit ? "#e9cfff" : "#6b4296"]].forEach(([d, color]) => {
          g.fillStyle = color; g.beginPath(); g.moveTo(-size * 0.2, 0); g.lineTo(-size * 0.1, t * d); g.lineTo(l * 0.78, t * d); g.lineTo(l, 0); g.fill();
        });
        g.restore();
      }
    });
  }

  function measure() {
    maxScroll = Math.max(1, document.documentElement.scrollHeight - H);
  }

  /* ---------- Embers ---------- */

  const ember = layer(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(190,105,255,0.9)"); r.addColorStop(0.35, "rgba(190,105,255,0.35)"); r.addColorStop(1, "rgba(190,105,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });

  function drawEmbers(dt) {
    if (Math.random() < 5 * dt) sparks.push({ x: Math.random() * W, y: H + 10, v: 30 + Math.random() * 50, life: 1, r: 2 + Math.random() * 4 });
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (let i = sparks.length; i--;) {
      const p = sparks[i];
      p.life -= 0.1 * dt; p.y -= p.v * dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = p.life * 0.6;
      ctx.drawImage(ember, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    ctx.restore();
  }

  function drawCrystals(dt) {
    const d = window.dragonAt, layerY = scroll * walls[1].speed;
    for (const c of crystals) {
      const y = (((c.y - layerY) % H) + H) % H;
      const near = (p, reach) => (p ? Math.max(0, 1 - Math.hypot(p.x - c.x, p.y - y) / reach) : 0);
      c.hot = Math.max(0, c.hot - dt * 0.35);
      if (c.wait > 0 && (c.wait -= dt) <= 0) c.hot = 1;
      const want = Math.min(1, near(pointer, 300) * 1.4 * pointer.glow + near(d, 340) * 1.3 + c.hot);
      c.level += (want - c.level) * Math.min(1, dt * 7 || 1);
      const half = c.size * 1.5;
      for (const shift of [0, -H, H]) { // the tile repeats, so a crystal on the seam shows twice
        const top = y + shift; if (top < -half || top > H + half) continue;
        ctx.drawImage(c.off, c.x - half, top - half);
        if (c.level > 0.01) {
          ctx.globalAlpha = c.level; ctx.drawImage(c.lit, c.x - half, top - half);
          if (c.hot > 0.01) { ctx.globalCompositeOperation = "color"; ctx.globalAlpha = Math.min(1, c.hot * 1.2); ctx.drawImage(fireGlow, c.x - half, top - half, half * 2, half * 2); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = c.hot * 0.25; ctx.drawImage(fireGlow, c.x - half, top - half, half * 2, half * 2); ctx.globalCompositeOperation = "source-over"; }
          ctx.globalAlpha = 1;
        }
      }
    }
  }
  const fireGlow = layer(128, 128, (g) => {
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    f.addColorStop(0, "rgba(196,110,255,.9)"); f.addColorStop(0.4, "rgba(196,110,255,.3)"); f.addColorStop(1, "rgba(196,110,255,0)");
    g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  });

  /* ---------- Frame ---------- */

  const glow = { x: 0, y: 0 }; // the light in the cave travels with the dragon
  function tile(l) {
    const y = -((scroll * l.speed) % H);
    ctx.drawImage(l.img, 0, y); ctx.drawImage(l.img, 0, y + H);
  }

  function draw(dt) {
    const d = window.dragonAt || { x: W / 2, y: H * 0.42 };
    glow.x += (d.x - glow.x) * Math.min(1, dt * 2 || 1); glow.y += (d.y - glow.y) * Math.min(1, dt * 2 || 1);
    const x = W / 2 + (glow.x - W / 2) * 0.7, y = H * 0.42 + (glow.y - H * 0.42) * 0.7, reach = Math.max(W, H) * 0.55, depth = scroll / maxScroll;
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `rgb(${[lerp(88, 40, depth), lerp(44, 17, depth), lerp(130, 62, depth)]})`);
    sky.addColorStop(1, `rgb(${[lerp(38, 58, depth), lerp(16, 26, depth), lerp(59, 90, depth)]})`);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    const mist = ctx.createRadialGradient(x, y, 0, x, y, reach);
    mist.addColorStop(0, rgba(LIGHT, 0.55)); mist.addColorStop(0.35, rgba("150,104,196", 0.36));
    mist.addColorStop(0.7, rgba("110,60,160", 0.13)); mist.addColorStop(1, rgba("110,60,160", 0));
    tile(walls[0]);
    ctx.fillStyle = mist; ctx.fillRect(0, 0, W, H);
    tile(walls[1]);
    drawCrystals(dt);
    pointer.glow += ((pointer.on ? 1 : 0) - pointer.glow) * Math.min(1, dt * 5);
    if (pointer.glow > 0.01) { // torch at the cursor
      const t = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 260);
      t.addColorStop(0, `rgba(205,160,255,${0.26 * pointer.glow})`); t.addColorStop(1, "rgba(146,62,220,0)");
      ctx.fillStyle = t; ctx.fillRect(pointer.x - 260, pointer.y - 260, 520, 520);
    }
    if (scroll * 0.6 < H * 0.5) ctx.drawImage(ceiling, 0, -scroll * 0.6);

    drawEmbers(dt);

    // Water at the bottom of the cave mirrors everything above it
    const left = maxScroll - scroll, water = H * 0.15 - left * 0.5;
    if (water > 0) {
      const top = H - water, d = canvas.width / W;
      ctx.save(); ctx.beginPath(); ctx.rect(0, top, W, water); ctx.clip();
      ctx.translate(0, top * 2); ctx.scale(1, -1);
      ctx.drawImage(canvas, 0, (top - water * 2) * d, canvas.width, water * 2 * d, 0, top - water * 2, W, water * 2);
      ctx.restore();
      const g = ctx.createLinearGradient(0, top, 0, H);
      g.addColorStop(0, rgba(LIGHT, 0.3)); g.addColorStop(0.08, rgba(DARK, 0.45)); g.addColorStop(1, rgba(DEEP, 0.9));
      ctx.fillStyle = g; ctx.fillRect(0, top, W, water);
      ctx.drawImage(floor, 0, H - floor.height * clamp(water / (H * 0.15), 0, 1) * 0.6);
    }
    tile(walls[2]);
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000 || 0, 0.05);
    last = now;
    if (moving) {
      scroll += (window.scrollY - scroll) * Math.min(1, dt * 5);
      draw(dt);
      requestAnimationFrame(frame);
    }
  }

  // Paused: the cave holds still and only the page scrolls past it
  function still() { sparks.length = 0; scroll = window.scrollY; draw(0); }

  window.cave = {
    ignite(x, y) { // fire spreads to nearby crystals, the closest first
      crystals.forEach((c) => { c.wait = 0.35 + Math.hypot(c.x - x, ((c.y - scroll * walls[1].speed) % H + H) % H - y) / 900; });
    },
    setMoving(on) {
      if (on === moving && last) return;
      moving = on;
      if (on) { last = performance.now(); requestAnimationFrame(frame); } else { last = 1; still(); }
    }
  };

  let lastW = 0, lastH = 0;
  function resize() {
    // Phones change the height when the address bar hides; that is not worth a rebuild
    if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 120) return;
    lastW = window.innerWidth; lastH = window.innerHeight;
    build();
    if (!moving) still();
  }
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { pointer.x = e.clientX; pointer.y = e.clientY; pointer.on = true; } }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.on = false; });
  new ResizeObserver(() => { if (W) measure(); }).observe(document.body);

  resize();
  scroll = window.scrollY;
})();

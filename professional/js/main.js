const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { sin, cos, min, max, abs, floor, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const rnd = (n) => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - floor(s); };

$('#copy').addEventListener('click', async ({ currentTarget: b }) => {
  try { await navigator.clipboard.writeText(b.dataset.email); $('#status').textContent = 'Address copied.'; }
  catch { $('#status').textContent = 'Your browser blocked copying. Select the address above instead.'; }
});
$('#pdf').addEventListener('click', () => print());

// The trip: city, mountains, beach, dusk, space. Scrolling moves the story; the car drives by itself.
// The land is one stack of lines, like lap telemetry, that bends into each place in turn.
const PAPER = ['#eceeea', '#cbdedd', '#f2ab6b', '#6d3f63', '#0c0f24'], INK = ['#4d585a', '#2f5a5d', '#8a3a35', '#f0a07c', '#8794dc'];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const blend = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], t)))})`; };
const SPEED = 330; // near-layer pixels per second at full size

const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

async function start() {
  const [body, wheel] = await Promise.all(['images/m4.webp', 'images/wheel.webp'].map(picture));
  const back = $('#world'), front = $('#strip'), g = back.getContext('2d', { alpha: false }), f = front.getContext('2d', { alpha: false });
  const sheets = [...$$('.sheet'), $('#offclock')], gaps = $$('.open-road'), hero = $('#top .actions'), contact = $('#contact');
  let W, H, S, ratio, story = 0, open = 1, road = 0, moving = !calm, last = 0, frame = 0;

  // Off the clock has no sheet, so measure its text without the empty space around it
  const inner = (e) => e.id ? { top: e.firstElementChild.getBoundingClientRect().top, bottom: e.lastElementChild.getBoundingClientRect().bottom } : e.getBoundingClientRect();
  // How far through the story we are (0 to 3), and how much of the scene is uncovered (0 to 1)
  function read() {
    story = gaps.reduce((sum, e) => sum + ease((H * .6 - e.getBoundingClientRect().top) / (e.offsetHeight * .8)), 0);
    open = ease(sheets.reduce((o, e) => { const r = inner(e); return min(o, max((r.top - H + S) / (H * .5), (H - r.bottom) / (H * .5))); }, 1));
    const text = hero.getBoundingClientRect().bottom; if (text > 0) open = min(open, ease((H * .72 - text) / (H * .12))); // no room for a big car on small screens
    document.documentElement.classList.toggle('night', story > 2.5);
  }
  function resize() {
    W = back.clientWidth; H = back.clientHeight; S = front.clientHeight; ratio = min(devicePixelRatio || 1, 1.75);
    for (const [c, h] of [[back, H], [front, S]]) { c.width = W * ratio; c.height = Math.round(h * ratio); }
    read(); draw();
  }

  // Height of line j (0 far, 1 near) at u, in each place
  const land = [
    (u, j, l) => { const w = 34 + j * 46, c = floor(u / w + l * .37), r = rnd(c + l * 57); return r < .24 ? 0 : (r * r * 150 + 26) * (1.15 - j * .6) * (u / w + l * .37 - c > .86 ? 0 : 1); },
    (u, j, l) => { const q = u * (.0026 + j * .0022) + l * .73, tent = (v) => abs((v % 1 + 1) % 1 - .5) * 2; return (tent(q) * .74 + tent(q * 3.1 + .2) * .19 + tent(q * 9.3) * .05) * (225 * (1 - j) ** 1.5 + 16) * (.7 + rnd(l + 4) * .4); },
    (u, j, l) => (1 - abs(sin(u * (.021 - j * .011) + l * 2.1))) ** 2 * (4 + j * 15),
    () => 0,
  ];

  function draw() {
    const k = min(2, floor(story)), t = story - k, wide = W > 900;
    const len = mix(wide ? 178 : 140, wide ? min(W * .42, 600, H * .66) : W * .74, open), s = mix(.3, min(wide ? 1 : .74, H / 860), open), cx = W * mix(.5, wide ? .6 : .5, open);
    const launch = ease((story - 2) * 1.25), G = H - mix(24, H * (wide ? .11 : .13), open), E = G + launch * launch * H * .5;
    const near = (x) => ease(t * 1.6 - .6 * (1 - clamp(x / W))); // a new place arrives from the right
    const tone = (c) => k < 2 ? blend(c[k], c[k + 1], t) : t < .5 ? blend(c[2], c[3], t * 2) : blend(c[3], c[4], t * 2 - 1), paper = tone(PAPER), ink = tone(INK);
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.globalAlpha = 1; g.fillStyle = paper; g.fillRect(0, 0, W, H); g.strokeStyle = ink; g.lineJoin = 'round'; g.lineCap = 'butt';

    // sun: a ring over the city, cut into lines as it sets at the beach
    const set = clamp(story - 1), r0 = min(W, H) * mix(.085, .17, set) * mix(.45, 1, open), sx = W * mix(.86, wide ? .3 : .5, ease(set)), sy = mix(mix(G - H * (wide ? .42 : .235), H * .2, clamp(story)), G - 60 * s - r0 * .5, set) + (E - G);
    if (story < 2.9 && (wide || open > .3)) hatched(sx, sy, r0, set > .02 ? '#fff0c9' : ink, set);

    if (launch > 0) { // stars, a ringed planet and a moon
      g.fillStyle = '#fff';
      for (let i = 0; i < 150; i++) { const r = rnd(i + 900), x = ((rnd(i) * W * 1.1 - road * .012 * (1 + r)) % (W + 10) + W + 10) % (W + 10), z = r > .93 ? 2.6 : r > .6 ? 1.7 : 1.1; g.globalAlpha = launch * (.25 + r * .7); g.fillRect(x, rnd(i + 300) * H, z, z); }
      g.globalAlpha = 1;
      const r = min(W, H) * mix(.07, wide ? .13 : .08, open), px = W * .84, py = mix(-r * 3, H * (wide ? .3 : .075), launch) + (wide ? 0 : min(0, contact.getBoundingClientRect().top)), // on phones it scrolls away before Off the clock
        ring = (a, b) => { g.strokeStyle = '#ffc45e'; g.lineWidth = 1.5; for (const z of [1.5, 1.66, 1.82]) { g.beginPath(); g.ellipse(px, py, r * z, r * z * .24, -.3, a, b); g.stroke(); } };
      ring(PI, 2 * PI); g.fillStyle = paper; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); hatched(px, py, r, '#ffc45e', 1); ring(0, PI);
      if (wide) hatched(W * .1, mix(-60, H * .62, launch), r * .28, '#c9d0f5', 0);
    }

    // the land
    const lines = wide ? 15 : 12, step = s < .5 ? 3 : 4, R = max(W, 900) * 1.5, curve = launch * mix(.25, 1, open);
    for (let l = 0; l < lines; l++) {
      const j = l / (lines - 1), base = E - (6 + 74 * (1 - j) ** 1.25) * s - launch * launch * H * mix(.5, .43, open) + launch * (l * 9 * s + mix(6, 14, open)), pace = .05 + j * j * .75;
      let before = 0; g.beginPath(); g.moveTo(-4, H + 4);
      for (let x = -4; x <= W + step; x += step) {
        const u = (x - cx) / s + road * pace + l * 211, n = near(x); let y = 0;
        if (n < 1) y += land[k](u, j, l) * (1 - n); if (n > 0) y += land[k + 1](u, j, l) * n;
        const top = base + (R - Math.sqrt(R * R - (x - W * .45) ** 2)) * curve;
        if (k === 0 && n < .4 && abs(y - before) > 8) g.lineTo(x, top - before * s); // walls stand straight
        g.lineTo(x, top - y * s); before = y;
      }
      g.lineTo(W + 8, H + 4); g.fillStyle = paper; g.fill(); g.strokeStyle = ink; g.globalAlpha = .4 + j * .6; g.lineWidth = mix(1, 1.7, j * open); g.stroke(); g.globalAlpha = 1;
    }

    // the road
    if (launch < 1) {
      g.globalAlpha = 1 - launch; g.fillStyle = paper; g.fillRect(0, E - 3 * s, W, H); g.fillStyle = blend('#17191a', '#2a1420', clamp(story - 1)); g.fillRect(0, E - 1.5, W, 3);
      const gap = 150 * s, y = E + (H - G) * .5; for (let x = cx % gap - gap - (road * s) % gap; x < W; x += gap) g.fillRect(x, y, gap * .46, max(1.5, 3 * s)); g.globalAlpha = 1;
    }

    // the car
    const h = len * 300 / 1040, w = len * .1385, air = launch * mix(4, H * .035, open), bob = moving ? sin(road * .021) * .0016 * len * (1 - launch) + sin(road * .004) * launch * 4 * open : 0;
    g.save(); g.translate(cx, G + h * .0333 - air); g.rotate(-sin(launch * PI) * .16 - launch * .05);
    // speed lines trail behind it, longer once it leaves the road
    g.fillStyle = blend('#c98a14', '#ffc45e', clamp(story - 1.5));
    for (let i = 0; i < 6; i++) { const q = (road * .0011 * (1 + rnd(i) * .6) + rnd(i + 9)) % 1, z = len * mix(.16, .5, launch) * (.5 + rnd(i + 3)); g.globalAlpha = sin(q * PI) * .9; g.fillRect(-len * (.52 + q * mix(.35, .7, launch)) - z, -h * (.16 + i * .115), z, max(1, len * .0035)); }
    g.globalAlpha = 1;
    const dusk = clamp(story - 1.3);
    if (dusk > 0) { g.strokeStyle = '#ffe7ad'; g.lineWidth = max(1, len * .0028); for (let i = -2; i < 3; i++) { g.globalAlpha = dusk * .75; g.beginPath(); g.moveTo(len * .455, -h * .44); g.lineTo(len * .455 + len * .5, -h * .4 + i * h * .13); g.stroke(); } g.globalAlpha = 1; }
    g.drawImage(body, -len / 2, -h + bob, len, h);
    for (const p of [.7944, .245]) { g.save(); g.translate((p - .5) * len, -h * .2533); g.rotate(road * mix(.3, 1, open) / (len * .066) % (2 * PI)); g.drawImage(wheel, -w / 2, -w / 2, w, w); g.restore(); }
    g.restore();

    // the strip shows the bottom of the same picture in front of the page
    f.drawImage(back, 0, back.height - front.height, front.width, front.height, 0, 0, front.width, front.height);

    // a circle drawn with horizontal lines that grow thinner towards the top
    function hatched(x, y, r, c, fill) {
      g.strokeStyle = g.fillStyle = c; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); if (!fill) return;
      g.globalAlpha = fill; const n = 13; for (let i = 1; i < n; i++) { const q = i / n * 2 - 1, a = Math.sqrt(1 - q * q) * r; g.fillRect(x - a, y + q * r, a * 2, max(1, r * .012 + r * .075 * (1 - i / n))); } g.globalAlpha = 1;
    }
  }

  function step(t) { frame = 0; road += moving ? SPEED * min((t - last) / 1000, .05) : 0; last = t; draw(); if (moving) ask(); }
  const ask = () => { if (!frame && !document.hidden) frame = requestAnimationFrame(step); };
  addEventListener('scroll', () => { read(); ask(); }, { passive: true }); addEventListener('resize', resize); document.addEventListener('visibilitychange', ask);
  new ResizeObserver(() => { read(); ask(); }).observe($('main'));
  $('#pause').hidden = calm;
  $('#pause').addEventListener('click', ({ currentTarget: b }) => { moving = !moving; b.textContent = moving ? 'Pause' : 'Drive'; b.setAttribute('aria-label', moving ? 'Pause the moving scene' : 'Start the moving scene'); last = performance.now(); ask(); });
  document.documentElement.classList.add('live'); resize(); ask();
}
start().catch((e) => { document.documentElement.classList.remove('live', 'night'); console.info('The scene is off:', e.message); });

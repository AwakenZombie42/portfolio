const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const root = document.documentElement, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const METRES = .11; // road metres per pixel scrolled
const TOP = 47;     // 169 km/h
const SKILLS = ['Java', 'Python', 'JavaScript', 'C#', 'C++', 'SQL', 'ABAP Cloud', 'React', 'Node.js', 'Firebase', 'OpenCV', 'ML Kit', 'Power BI', 'Git'];
const PAINTS = { // paint, page accent, text on the accent
  black: ['#0a0a0c', '#e0a22e', '#17191a'], green: ['#04301f', '#0c6b4a', '#ffffff'],
  red: ['#7d0a08', '#b3201c', '#ffffff'], blue: ['#0a2b6e', '#1d50a8', '#ffffff'],
};

let toastTimer;
function toast(text, ms = 1600) {
  const t = $('#toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

$('#copy').addEventListener('click', async ({ currentTarget: b }) => {
  try { await navigator.clipboard.writeText(b.dataset.email); $('#status').textContent = 'Address copied.'; }
  catch { $('#status').textContent = 'Your browser blocked copying. Select the address above instead.'; }
});
$('#pdf').addEventListener('click', () => print());

// Engine note: a rough low tone whose pitch follows the revs
function makeEngine() {
  const ctx = new AudioContext(), out = ctx.createGain(), low = ctx.createBiquadFilter(), shape = ctx.createWaveShaper();
  shape.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3.2)); low.type = 'lowpass'; out.gain.value = 0;
  const tones = [['sawtooth', 1, .5], ['square', .5, .4], ['triangle', 2.01, .25]].map(([type, ratio, level]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = level; o.connect(g).connect(shape); o.start(); return [o, ratio];
  });
  shape.connect(low).connect(out).connect(ctx.destination);
  return {
    set(revs, load, on) {
      const f = 24 + revs * 92, t = ctx.currentTime;
      tones.forEach(([o, r]) => o.frequency.setTargetAtTime(f * r, t, .04));
      low.frequency.setTargetAtTime(170 + revs * 900 + load * 500, t, .06); out.gain.setTargetAtTime(on ? .05 + load * .05 : 0, t, .08);
    },
    chirp() { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(990, t + .07); g.gain.setValueAtTime(.07, t); g.gain.exponentialRampToValueAtTime(.0001, t + .28); o.connect(g).connect(ctx.destination); o.start(); o.stop(t + .3); },
    resume: () => ctx.resume(), pause: () => ctx.suspend(),
  };
}

async function start() {
  const sections = $$('main section'), stops = sections.filter((s) => s.dataset.sign);
  let tops = [], end = 1, riding = false, running = false, engine, y = 0, v = 0, began = 0, best = 0, passed = 0, lane = 0;
  const world = await (await import('./ride.js?v=2')).createRide($('#road'), {
    signs: stops.map((s) => ({ name: s.dataset.sign })), skills: SKILLS, calm,
    onSkill(name, n) {
      $('#count').textContent = n; if (running) engine.chirp();
      toast(n === SKILLS.length ? `${name}. That's all ${n} skills.` : name);
    },
  });

  const keys = { gas: false, brake: false, left: false, right: false };

  // Each section owns a stretch of road; the camera glides to the next one just before it arrives
  function onScroll() {
    if (!riding) y = scrollY;
    const line = y + innerHeight * .62; let i = 0; while (i < tops.length - 1 && line >= tops[i + 1]) i++;
    const next = Math.min(i + 1, tops.length - 1), gap = innerHeight * .55;
    world.stage(sections[i].dataset.shot, sections[next].dataset.shot, next === i ? 0 : clamp((line - tops[next] + gap) / gap, 0, 1));
    world.set({ s: y * METRES });
  }
  function measure() {
    tops = sections.map((s) => s.getBoundingClientRect().top + scrollY); end = Math.max(1, root.scrollHeight - innerHeight);
    world.layout(stops.map((s) => (s.offsetTop - innerHeight * .25) * METRES + 16), end * METRES); world.resize(); onScroll();
  }
  new ResizeObserver(measure).observe($('main')); addEventListener('resize', measure);
  addEventListener('scroll', onScroll, { passive: true });

  // Dashboard
  const gearOf = (kmh) => kmh < 1 ? 0 : kmh < 32 ? 1 : kmh < 58 ? 2 : kmh < 86 ? 3 : kmh < 114 ? 4 : kmh < 142 ? 5 : 6, from = [0, 0, 24, 46, 70, 96, 122], to = [1, 34, 60, 88, 116, 144, 178];
  world.onframe = (at) => {
    const kmh = Math.min(169, Math.abs(at.v) * 3.6), g = gearOf(kmh), revs = g ? clamp((kmh - from[g]) / (to[g] - from[g]), 0, 1) * .8 + .18 : running ? .1 : 0;
    $('#speed').textContent = Math.round(kmh); $('#gear').textContent = g || 'N'; $('#revs').style.transform = `scaleX(${revs})`;
    if (running) engine.set(revs, keys.gas ? 1 : Math.min(1, kmh / 90) * .4, true);
  };
  $('#total').textContent = SKILLS.length;
  $('#sound').addEventListener('click', ({ currentTarget: b }) => {
    engine ??= makeEngine(); running = !running;
    if (running) { engine.resume(); engine.set(.1, 0, true); world.ping(); } else { engine.set(0, 0, false); setTimeout(() => running || engine.pause(), 400); }
    b.textContent = running ? 'Stop engine' : 'Start engine'; b.setAttribute('aria-pressed', running); world.set({ lamp: running ? 1 : 0 });
  });
  addEventListener('visibilitychange', () => { if (!engine) return; if (document.hidden) engine.pause(); else if (running) engine.resume(); });

  // Paint changes the page accent as well
  function paint(name) {
    const [color, accent, on] = PAINTS[name]; root.style.setProperty('--accent', accent); root.style.setProperty('--on-accent', on); world.paint(color, accent);
  }
  $('#paint').addEventListener('change', (e) => { paint(e.target.value); world.ping(); });

  // Turn the bike by dragging the scene; click the map to send a pulse through it
  const road = $('#road'); let drag = null, moved = 0;
  road.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; moved = 0; road.setPointerCapture(e.pointerId); });
  road.addEventListener('pointermove', (e) => {
    if (!drag || riding) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved = Math.max(moved, Math.hypot(dx, dy));
    world.set({ yaw: -dx * .008, tip: clamp(dy * .006, -.6, 2) });
  });
  const drop = () => { if (drag && moved < 5) world.ping(); drag = null; if (!riding) setTimeout(() => drag || world.set({ yaw: 0, tip: 0 }), 900); };
  road.addEventListener('pointerup', drop); road.addEventListener('pointercancel', drop);
  if (!touch && !calm) addEventListener('pointermove', (e) => { if (!riding && !drag) world.set({ lane: scrollY < 40 ? 0 : (e.clientX / innerWidth * 2 - 1) * 2 }); }, { passive: true });

  // Ride mode
  const MAP = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  let last = 0;
  function tick(t) {
    if (!riding) return; const dt = Math.min((t - last) / 1000, .05); last = t;
    if (keys.gas) v += (11.5 * (1 - (v / TOP) ** 2)) * dt; else v -= (1.4 + v * .05) * dt;
    if (keys.brake) v -= 19 * dt; v = clamp(v, 0, TOP); best = Math.max(best, v); if (v > 0 && !began) began = t;
    lane = clamp(lane + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * dt * (2.2 + v * .12), -3, 3);
    y = clamp(y + v / METRES * dt, 0, end); scrollTo({ top: y, behavior: 'instant' }); onScroll(); world.set({ lane });
    const i = stops.findLastIndex((s) => y > s.offsetTop - innerHeight * .4);
    if (i > passed) toast(touch ? stops[i].dataset.sign : `${stops[i].dataset.sign}. Press Enter to stop and read.`, 2400);
    passed = i;
    if (y >= end - 1) { const s = Math.round((t - began) / 1000), n = $('#count').textContent; setRiding(false); toast(`Ride finished in ${s} s. Top speed ${Math.round(best * 3.6)} km/h, ${n} of ${SKILLS.length} skills.`, 7000); return; }
    requestAnimationFrame(tick);
  }
  function setRiding(on, stop) {
    if (on === riding) return; riding = on; root.classList.toggle('riding', on); const b = $('#ride');
    b.textContent = on ? touch ? 'Stop' : 'Stop and read' : 'Ride it'; b.setAttribute('aria-pressed', on); $('#pads').hidden = !(on && touch);
    for (const k in keys) keys[k] = false;
    if (on) {
      if (scrollY >= end - 40) scrollTo({ top: 0, behavior: 'instant' });
      if (scrollY < 40) { world.again(); $('#count').textContent = 0; }
      y = scrollY; v = 0; best = 0; began = 0; lane = 0; passed = stops.findLastIndex((s) => y > s.offsetTop - innerHeight * .4); last = performance.now();
      world.set({ ride: 1, yaw: 0, tip: 0, lane: 0 }); requestAnimationFrame(tick);
      toast(touch ? 'Hold Gas and steer through the rings.' : 'Hold W or the up arrow. Steer with A and D through the rings.', 4200);
    } else {
      world.set({ ride: 0, lane: 0 }); $('#toast').classList.remove('on');
      if (stop && passed >= 0) stops[passed].scrollIntoView({ behavior: 'instant' });
    }
  }
  $('#ride').addEventListener('click', () => { setRiding(!riding, true); if (riding) $('#ride').blur(); });
  addEventListener('keydown', (e) => {
    if (!riding) return;
    if (MAP[e.code]) { keys[MAP[e.code]] = true; e.preventDefault(); }
    else if (e.code === 'Escape' || e.code === 'Enter' && document.activeElement === document.body) { e.preventDefault(); setRiding(false, true); }
    else if (e.code === 'Space') e.preventDefault();
  });
  addEventListener('keyup', (e) => { if (MAP[e.code]) keys[MAP[e.code]] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  addEventListener('wheel', (e) => { if (riding) e.preventDefault(); }, { passive: false });
  for (const b of $$('#pads button')) {
    const set = (on) => (e) => { e.preventDefault(); keys[b.dataset.key] = on; };
    b.addEventListener('pointerdown', set(true)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, set(false)); b.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  measure(); paint($('#paint :checked').value); world.jump(scrollY * METRES);
  $('#dash').hidden = $('#paint').hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => { document.body.classList.add('live'); world.ping(); }));
  road.addEventListener('webglcontextlost', () => { setRiding(false); document.body.classList.remove('live'); $('#dash').hidden = $('#paint').hidden = true; });
}
start().catch((e) => console.info('The road is off:', e.message));

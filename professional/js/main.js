const $ = (s) => document.querySelector(s);
const stage = $('.stage'), controls = $('#controls'), dials = [...controls.querySelectorAll('input')];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// What each slider reads, as a camera would show it
const reads = {
  exposure: (v) => 'f/' + ['16', '11', '8', '5.6', '4', '2.8', '2', '1.4'][Math.round(v * 7)],
  warmth: (v) => Math.round((2800 + v * 4400) / 100) * 100 + ' K',
  focus: (v) => ['0.3 m', '0.5 m', '0.7 m', '1 m', '1.5 m', '3 m', '5 m', '10 m', 'Infinity'][Math.round(v * 8)],
};
let lens;
function read(input) {
  const v = input.value / 100, dial = input.closest('.dial'), text = reads[input.name](v);
  dial.style.setProperty('--at', input.value + '%');
  dial.querySelector('.value').textContent = text;
  input.setAttribute('aria-valuetext', text);
  lens?.set({ [input.name]: v });
  // The studio light behind the lens follows the sliders too
  const { exposure, warmth } = Object.fromEntries(dials.map((d) => [d.name, d.value / 100]));
  const tint = warmth < .5 ? [150, 195, 255] : [255, 196, 110], much = Math.abs(warmth - .5) * 1.1;
  $('.hero').style.setProperty('--glow', `rgb(${tint.map((c) => Math.round(255 + (c - 255) * much)).join(' ')} / ${.25 + exposure * 1.08})`);
}

// The still picture shows first and stays if the browser cannot draw 3D
async function start() {
  try {
    const [{ createLens }] = await Promise.all([import('./lens.js?v=1'), document.fonts.load('600 50px Archivo')]);
    const canvas = $('#lens');
    lens = createLens(canvas, !still);
    canvas.addEventListener('lens-lost', () => { stage.classList.remove('ready'); controls.hidden = true; });
  } catch (e) { return console.info('The 3D lens is off:', e.message); }
  controls.hidden = false;
  dials.forEach((d) => { read(d); d.addEventListener('input', () => read(d)); });
  $('#reset').addEventListener('click', () => dials.forEach((d) => { d.value = d.defaultValue; read(d); }));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    stage.classList.add('ready');
    // One blink of the aperture shows that the lens is live
    if (!still) { lens.set({ exposure: 0 }); setTimeout(() => dials.forEach(read), 450); }
  }));
  if (!still && matchMedia('(hover: hover)').matches) {
    $('.hero').addEventListener('pointermove', (e) => lens.set({ turn: e.clientX / innerWidth * 2 - 1, tip: e.clientY / innerHeight * 2 - 1 }));
    $('.hero').addEventListener('pointerleave', () => lens.set({ turn: 0, tip: 0 }));
  }
}
start();

$('#copy').addEventListener('click', async ({ currentTarget: b }) => {
  try { await navigator.clipboard.writeText(b.dataset.email); $('#status').textContent = 'Address copied.'; }
  catch { $('#status').textContent = 'Your browser blocked copying. Select the address above instead.'; }
});
$('#pdf').addEventListener('click', () => print());

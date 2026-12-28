/* The 3D dragon. Run "npm run build" after a change; the page loads the built file js/dragon.js.
   It really flies: the head steers toward a target (the cursor, a click, or its own route) and the
   body follows the exact path the head took. */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CustomBlending,
  DirectionalLight, DoubleSide, DynamicDrawUsage, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OneFactor, PMREMGenerator, PerspectiveCamera, PointLight, Points, RepeatWrapping, Scene, ShaderMaterial,
  SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer, ACESFilmicToneMapping, AddEquation
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const canvas = document.getElementById("dragon");
let renderer = null;
try {
  renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
} catch { canvas.remove(); document.querySelector(".hint")?.remove(); /* no WebGL: the cave stays, without a dragon */ }
if (renderer) start();

function start() {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const v3 = (x, y, z) => new Vector3(x, y, z);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new Scene(), camera = new PerspectiveCamera(34, 1, 0.1, 60);
  camera.position.z = 11;

  /* ---------- Light ---------- */

  // Soft boxes around the dragon, only seen as reflections on the scales
  const room = new Scene();
  room.background = new Color("#12101d");
  [["#dcebec", 8, 0, 6, 3, 5, 1.6], ["#6f8fa8", 6, -7, 0, 1, 1.2, 5], ["#8a4fd0", 6, 7, -1, -1, 1.2, 5], ["#5a3a86", 3, 0, -6, 2, 6, 1]]
    .forEach(([c, power, x, y, z, w, h]) => {
      const m = new Mesh(new SphereGeometry(1, 12, 8), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(power) }));
      m.position.set(x, y, z); m.scale.set(w, h, 1); room.add(m);
    });
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.03).texture;
  scene.environmentIntensity = 0.55;
  scene.add(new HemisphereLight("#a9bdc6", "#150c24", 0.6));
  const key = new DirectionalLight("#eaf3f0", 2.7); key.position.set(-3, 6, 5); scene.add(key);
  const rim = new DirectionalLight("#9a63e6", 2.6); rim.position.set(4, 2, -5); scene.add(rim);
  const torch = new PointLight("#d9b8ff", 0, 6, 1.6); scene.add(torch);      // follows the cursor
  const flame = new PointLight("#9a4dff", 5, 5, 1.6); scene.add(flame);      // burns in the mouth

  /* ---------- Textures, painted here ---------- */

  function paint(w, h, draw, srgb) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = SRGBColorSpace;
    return t;
  }
  // Overlapping scales; bright = raised, dark = the gap between two scales. No two are alike.
  const scales = paint(512, 512, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    const n = 8, s = w / n, wear = Array.from({ length: n * n * 2 }, () => [rnd(), rnd(), rnd()]);
    for (let row = n * 2 + 1; row >= -2; row--) for (let col = -1; col <= n; col++) {
      const [a, b, c] = wear[((row + n * 2) % (n * 2)) * n + (col + n) % n]; // same scale on both sides of the seam
      const x = row * s / 2 + (a - .5) * s * .22, y = (col + (row & 1 ? 0.5 : 0) + 0.5) * s + (b - .5) * s * .2, r = s * (.52 + c * .16), top = 150 + a * 105;
      const f = g.createRadialGradient(x - r * 0.2, y, 0, x, y, r), grey = (k) => `rgb(${[0, 0, 0].fill(top * k | 0)})`;
      f.addColorStop(0, grey(1)); f.addColorStop(0.55, grey(.72)); f.addColorStop(0.88, grey(.4)); f.addColorStop(1, "#000");
      g.fillStyle = f; g.beginPath(); g.ellipse(x, y, r * 1.1, r * 0.8, 0, 0, 7); g.fill();
    }
  });
  // Wing plan (x is outward, -z is toward the tail)
  const P = (x, back) => v3(x, 0, -back);
  const shoulder = P(0, 0), elbow = P(.62, .24), wrist = P(1.25, -.34), root = P(.05, 1.7);
  const tips = [P(3.15, .5), P(2.95, 1.35), P(2.4, 1.95), P(1.72, 2.2), P(1.02, 2.08)], LAST = tips.length - 1;
  const finger = (i, t) => { // bows forward, the tip trails
    const a = v3().lerpVectors(wrist, tips[i], t), d = v3().subVectors(tips[i], wrist);
    return a.addScaledVector(v3(-d.z, 0, d.x).normalize(), .15 * Math.sin(Math.PI * t));
  };
  const arch = (u) => 4 * u * (1 - u), WING = 3.3;
  const arm = (u) => u < .5 ? v3().lerpVectors(wrist, elbow, u * 2) : v3().lerpVectors(elbow, shoulder, u * 2 - 1);
  // A point of the skin: panel f, u across the panel, v from the arm to the edge
  function panel(f, u, v) {
    const e = v * (1 - .13 * arch(u));
    if (f < LAST) { const p = finger(f, e).lerp(finger(f + 1, e), u); p.y = -.13 * arch(u) * v; return p; }
    const p = finger(LAST, e).lerp(v3().lerpVectors(shoulder, root, e), u);
    p.addScaledVector(arm(u).sub(v3().lerpVectors(wrist, shoulder, u)), 1 - v); p.y = -.16 * arch(u) * v; return p;
  }
  // Wing skin: a pale web at the arm, plum light between the strands, black torn edges
  const skin = paint(2048, 2048, (g, w, h) => {
    const at = (f, u, v) => { const p = panel(f, u, v); return [p.x / WING * w, (.5 - p.z) / WING * h]; };
    const shape = (pts) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); };
    const tone = (stops, v) => { let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++; const [a, c] = stops[i], [b, d] = stops[i + 1]; return "#" + new Color(c).lerp(new Color(d), clamp((v - a) / (b - a), 0, 1)).getHexString(); };
    const web = [[0, "#4c5a62"], [.2, "#363c4b"], [.5, "#262536"], [.8, "#13101c"], [1, "#07060b"]];
    const light = [[0, "#5b5c6b"], [.18, "#6b4d6b"], [.45, "#71367f"], [.7, "#4a2062"], [.9, "#1d0f2b"], [1, "#0b0711"]];
    g.fillStyle = "#1d1729"; g.fillRect(0, 0, w, h);
    for (let f = 0; f <= LAST; f++) for (let j = 24; j--;) {
      const v = j / 24, up = [], down = [];
      for (let i = 0; i <= 12; i++) { up.push(at(f, i / 12, v)); down.unshift(at(f, i / 12, v + .06)); }
      g.fillStyle = tone(web, v); shape([...up, ...down]); g.fill();
    }
    g.filter = "blur(5px)";
    for (let f = 0; f <= LAST; f++) for (let v = .06; v < .95;) { // light shining through long cells
      const long = .2 + rnd() * .12, n = Math.round(3 + v * (f === LAST ? 7 : 3));
      for (let k = 0; k < n; k++) {
        const gap = .03 + rnd() * .1, a = (k + gap) / n, b = (k + 1 - gap) / n, m = (a + b) / 2, v0 = v + (rnd() - .5) * .2, v1 = v0 + long * (.8 + rnd() * .5);
        const mid = (v0 + v1) / 2, [x0, y0] = at(f, m, Math.max(0, v0)), [x1, y1] = at(f, m, Math.min(1, v1));
        g.globalAlpha = .4 + rnd() * .45; g.fillStyle = tone(light, mid + (rnd() - .5) * .16);
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(...at(f, a - .3 / n, mid), x1, y1); g.quadraticCurveTo(...at(f, b + .3 / n, mid), x0, y0); g.fill();
      }
      v += long * .5;
    }
    g.filter = "none"; g.lineCap = "round";
    for (let f = 0; f <= LAST; f++) for (let k = 0; k < 16; k++) { // strands growing out of the arm
      let u = rnd(), v = 0, drift = 0; const end = .3 + rnd() * .6;
      while (v < end) {
        const [x, y] = at(f, u, v), n = v + .025; drift = drift * .8 + (rnd() - .5) * .02; u = clamp(u + drift, 0, 1);
        g.globalAlpha = .42 * (1 - v / end); g.strokeStyle = "#93a5a5"; g.lineWidth = 1 + 5 * (1 - v / end); g.beginPath(); g.moveTo(x, y); g.lineTo(...at(f, u, n)); g.stroke(); v = n;
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "destination-out"; // tear the edge into strips
    for (let f = 0; f <= LAST; f++) {
      const rip = [at(f, -.02, 1.08)];
      for (let u = 0, deep = false; u < 1; u += .012 + rnd() * .035, deep = !deep) rip.push(at(f, u, 1 - (deep ? .05 + rnd() * rnd() * .3 : rnd() * .035) * Math.min(1, arch(u) * 3)));
      rip.push(at(f, 1, 1), at(f, 1.02, 1.08), at(f, .5, 1.3)); shape(rip); g.fill();
      for (let k = 0; k < 4; k++) { const [x, y] = at(f, .15 + rnd() * .7, .66 + rnd() * .18); g.beginPath(); g.ellipse(x, y, 4 + rnd() * 9, 8 + rnd() * 20, rnd() * 3, 0, 7); g.fill(); }
    }
  }, true);
  const soft = paint(64, 64, (g) => {
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, "#fff"); f.addColorStop(0.25, "rgba(255,255,255,.55)"); f.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  });

  /* ---------- Materials ---------- */

  const time = { value: 0 }, heat = { value: 1 };
  // Every shape carries its own shading (see taper and loft), so the materials only set the hue
  const hide = new MeshStandardMaterial({ color: "#343949", vertexColors: true, roughness: 0.5, metalness: 0.25, bumpMap: scales, bumpScale: 3 });
  const skull = new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.2, bumpMap: scales, bumpScale: 3 });
  const bone = new MeshStandardMaterial({ color: "#d8dcd6", vertexColors: true, roughness: 0.35 });
  const horn = new MeshStandardMaterial({ color: "#8b9d9b", vertexColors: true, roughness: 0.42, metalness: 0.15 });
  const claw = new MeshStandardMaterial({ color: "#6d7484", vertexColors: true, roughness: 0.25, metalness: 0.3 });
  const glowing = new MeshBasicMaterial({ color: "#b04dff" });

  const bodySkin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, map: scales, bumpMap: scales, bumpScale: 3.5 });
  bodySkin.onBeforeCompile = (s) => { // fire showing through torn gaps along the neck, and a ghostly tail end
    s.uniforms.uTime = time; s.uniforms.uHeat = heat;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float along; varying float vAlong;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlong = along;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uTime, uHeat; varying float vAlong;")
      .replace("#include <map_fragment>", "float scaleH = texture2D(map, vMapUv).r; diffuseColor.rgb *= 0.3 + 0.95 * scaleH;")
      .replace("#include <emissivemap_fragment>", `
        float up = sin(vMapUv.y * 1.5708), rib = sin(vAlong * 175.0 + sin(vMapUv.y * 9.0 + vAlong * 130.0) * 0.8 + sin(vAlong * 61.0) * 1.6 + up * 1.4) - 0.35 * sin(vAlong * 97.0 + vMapUv.y * 5.0);
        float tear = smoothstep(0.35, 1.05, rib + 0.35 - scaleH * 0.5) * smoothstep(0.7, 0.1, abs(up + 0.08)) * smoothstep(0.32, 0.2, vAlong);
        float seam = smoothstep(0.3, 0.02, scaleH) * smoothstep(0.42, 0.1, vAlong) * smoothstep(0.75, 0.1, up);
        float pulse = 0.65 + 0.35 * sin(uTime * 2.6 + vAlong * 30.0);
        totalEmissiveRadiance += vec3(0.36, 0.07, 1.0) * (tear * 2.4 + seam * 0.9) * pulse * uHeat;
        totalEmissiveRadiance += vec3(0.62, 0.55, 0.85) * smoothstep(0.84, 0.98, vAlong) * 0.55;`);
  };

  // The wing is modelled flat and bent in the shader, so a flap costs nothing on the processor
  const wingPose = { phi: { value: 0.3 }, bend: { value: 0.1 }, fold: { value: 1 } };
  function bendable(m) {
    m.onBeforeCompile = (s) => {
      s.uniforms.uPhi = wingPose.phi; s.uniforms.uBend = wingPose.bend; s.uniforms.uFold = wingPose.fold;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uPhi, uBend, uFold;")
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
          { float a = uPhi + uBend * position.x; objectNormal.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * objectNormal.xy; }`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          { float x = transformed.x * uFold, k = abs(uBend) < 0.002 ? 0.002 : uBend, a = uPhi + k * x, t = transformed.y;
            transformed.z -= (1.0 - uFold) * transformed.x * 0.9;
            transformed.x = (sin(a) - sin(uPhi)) / k - t * sin(a);
            transformed.y = (cos(uPhi) - cos(a)) / k + t * cos(a); }`);
    };
    return m;
  }
  const wingSkin = bendable(new MeshStandardMaterial({ map: skin, emissiveMap: skin, emissive: "#b58cff", emissiveIntensity: 0.3, roughness: 0.85, metalness: 0, side: DoubleSide, transparent: true, alphaTest: .12 }));
  const wingBone = bendable(new MeshStandardMaterial({ color: "#596870", vertexColors: true, roughness: 0.5, metalness: 0.15, bumpMap: scales, bumpScale: 3 }));
  const wingClaw = bendable(new MeshStandardMaterial({ color: "#5a6070", vertexColors: true, roughness: 0.25, metalness: 0.3 }));

  /* ---------- Shapes ---------- */

  function geometry(pos, uv, index, col) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
    if (col) g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
    g.setIndex(index); g.computeVertexNormals();
    return g;
  }
  const grid = (rows, cols, out = [], base = 0) => {
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = base + i * (cols + 1) + j, b = a + cols + 1;
      out.push(a, b, a + 1, b, b + 1, a + 1);
    }
    return out;
  };
  // Tube that changes thickness along a curve: horns, legs, claws, wing bones. It gets darker toward the tip
  function taper(points, radii, segs = 14, sides = 9, tip = .3) {
    const curve = new CatmullRomCurve3(points), pos = [], uv = [], col = [], ref = v3(0.13, 1, 0.21);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = curve.getPoint(t), d = curve.getTangent(t);
      const a = v3().crossVectors(ref, d).normalize(), b = v3().crossVectors(d, a);
      const k = t * (radii.length - 1), n = Math.min(Math.floor(k), radii.length - 2), r = lerp(radii[n], radii[n + 1], k - n);
      for (let j = 0; j <= sides; j++) {
        const q = j / sides * Math.PI * 2, c = Math.cos(q) * r, s = Math.sin(q) * r;
        pos.push(p.x + a.x * c + b.x * s, p.y + a.y * c + b.y * s, p.z + a.z * c + b.z * s);
        uv.push(t * 1.5, j / sides); const shade = lerp(1, tip, t * t); col.push(shade, shade, shade);
      }
    }
    return geometry(pos, uv, grid(segs, sides).reverse(), col);
  }
  // Skin stretched over rings [z, half width, height above, depth below, lift], pale on top
  function loft(rings, top, low, sides = 20) {
    const pos = [], uv = [], col = [], c1 = new Color(top), c2 = new Color(low), mix = new Color();
    rings.forEach(([z, w, up, down, lift = 0], i) => {
      for (let j = 0; j <= sides; j++) {
        const q = j / sides * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
        pos.push(Math.sign(c) * Math.pow(Math.abs(c), 0.85) * w, (s > 0 ? s * up : s * down) + lift, z);
        uv.push(z * 2.2, j / sides * 1.5); mix.copy(c2).lerp(c1, smooth(.4, 1.05, s)); col.push(mix.r, mix.g, mix.b);
      }
    });
    return geometry(pos, uv, grid(rings.length - 1, sides).reverse(), col);
  }

  /* ---------- Head (forward is +z, up is +y) ---------- */

  const dragon = new Group(); scene.add(dragon);
  const head = new Group(), jaw = new Group(); head.matrixAutoUpdate = false; dragon.add(head);
  const add = (parent, g, m) => { const x = new Mesh(g, m); x.frustumCulled = false; parent.add(x); return x; };
  const both = (fn) => [1, -1].forEach(fn);

  // A hooked beak over a deep jaw that hooks up to meet it
  add(head, loft([[-.26, .1, .1, .1], [-.12, .15, .125, .1], [.02, .182, .145, .07], [.14, .172, .145, .045], [.26, .122, .115, .03], [.4, .09, .092, .03], [.56, .076, .084, .03],
    [.68, .069, .09, .03], [.78, .052, .078, .035], [.86, .036, .05, .05, -.012], [.92, .02, .034, .05, -.055], [.95, .003, .01, .03, -.14]], "#8fa19e", "#1d2130"), skull);
  add(jaw, loft([[-.08, .1, .03, .07], [.06, .13, .02, .1], [.22, .105, .012, .088], [.42, .07, .01, .07], [.58, .053, .012, .064], [.68, .043, .02, .06], [.76, .03, .03, .045, .028],
    [.82, .015, .025, .03, .085], [.845, .002, .005, .01, .15]], "#2a2f3f", "#1a1d2b"), skull);
  jaw.position.set(0, -.06, 0); head.add(jaw);
  const throat = add(head, loft([[.02, .1, .02, .05], [.3, .075, .015, .05], [.6, .05, .01, .03]], "#fff", "#fff"), glowing);
  throat.position.y = -.035;
  add(jaw, taper([v3(0, .02, .1), v3(0, .05, .34), v3(.01, .035, .54), v3(.05, .1, .7)], [.045, .042, .03, .003], 14, 8), glowing); // tongue
  // Spikes swept back from the skull like a mane: [x, y, z where it starts, then x, y, z where it ends, thickness]
  const crest = [[.03, .13, .02, .05, .36, -.5, .034], [.07, .13, .0, .17, .42, -.72, .042], [.11, .11, -.02, .3, .34, -.78, .042], [.14, .08, -.04, .4, .22, -.7, .038],
    [.15, .04, -.05, .46, .1, -.58, .036], [.15, .0, -.07, .46, -.03, -.46, .032], [.14, -.03, -.08, .4, -.14, -.36, .028], [.1, .13, .1, .17, .26, -.22, .026], [.05, .14, .16, .07, .24, -.12, .02]];
  const beard = [[.12, -.03, .02, .3, -.12, -.32, .032], [.12, -.06, .06, .26, -.21, -.24, .03], [.09, -.09, .1, .17, -.27, -.14, .026], [.06, -.085, .26, .1, -.2, .08, .02], [.045, -.07, .42, .07, -.16, .28, .015]];
  both((m) => {
    const p = (x, y, z) => v3(x * m, y, z);
    const spike = ([x, y, z, a, b, c, r]) => taper([p(x, y, z), p(lerp(x, a, .55), lerp(y, b, .4), lerp(z, c, .5)), p(a, b, c)], [r, r * .8, .002], 12, 6);
    crest.forEach((k, i) => add(head, spike(k), i < 5 || i > 6 ? horn : claw));
    beard.forEach((k) => add(jaw, spike(k), claw));
    add(head, taper([p(.045, .115, .36), p(.11, .165, .22), p(.18, .165, .06), p(.26, .2, -.16)], [.012, .036, .032, .003], 14, 9, .8), horn); // brow
    add(head, taper([p(.034, .06, .72), p(.044, .083, .7), p(.045, .1, .6)], [.012, .02, .003]), horn);                                   // nostril
    for (let i = 0; i < 9; i++) { // uneven needle teeth
      const z = .2 + i * .069, x = lerp(.108, .046, i / 8), l = [.07, .11, .06, .13, .07, .1, .06, .12, .08][i];
      add(head, taper([p(x, -.01, z), p(x * 1.06, -.01 - l * .55, z + .012), p(x, -.01 - l, z - .014)], [.013, .009, .001], 5, 6, .8), bone);
      if (i < 8) add(jaw, taper([p(x * .86, 0, z), p(x * .94, l * .45, z), p(x * .88, l * .8, z - .012)], [.011, .008, .001], 5, 6, .8), bone);
    }
    const eye = add(head, new SphereGeometry(.03, 14, 10), new MeshBasicMaterial({ color: "#f0d8ff" }));
    eye.position.set(.138 * m, .095, .2); eye.scale.set(.6, .5, 1.5);
    const glow = new Sprite(new SpriteMaterial({ map: soft, color: "#a44dff", blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: .9 }));
    glow.position.set(.17 * m, .1, .21); glow.scale.setScalar(.3); head.add(glow);
  });

  /* ---------- Body ---------- */

  const RINGS = 110, SIDES = 22, LENGTH = 6.9;
  const girth = (s) => s < .2 ? lerp(.112, .135, smooth(0, .2, s)) : s < .34 ? lerp(.135, .27, smooth(.2, .34, s)) : s < .54 ? lerp(.27, .17, smooth(.36, .54, s)) : .165 * Math.pow(1 - (s - .54) / .46, 1.25) + .006;
  const bodyGeo = new BufferGeometry();
  {
    const n = (RINGS + 1) * (SIDES + 1), col = [], uv = [], along = [], c = new Color();
    const back = new Color("#84968f"), side = new Color("#232839"), belly = new Color("#251735"), ghost = new Color("#e6e0f5");
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) {
      const s = i / RINGS, up = Math.sin(j / SIDES * Math.PI * 2);
      c.copy(side).lerp(back, smooth(.55, 1.05, up)).lerp(belly, smooth(-.2, -.9, up)).lerp(ghost, smooth(.84, .97, s)).multiplyScalar(1 + .22 * Math.sin(s * 71 + up * 3) * Math.sin(s * 29 + j * 1.3) + rnd() * .3);
      col.push(c.r, c.g, c.b); uv.push(s * 13, j / SIDES * 4); along.push(s);
    }
    bodyGeo.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage));
    bodyGeo.setAttribute("normal", new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage));
    bodyGeo.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
    bodyGeo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
    bodyGeo.setAttribute("along", new BufferAttribute(new Float32Array(along), 1));
    bodyGeo.setIndex(grid(RINGS, SIDES));
  }
  bodySkin.side = DoubleSide;
  add(dragon, bodyGeo, bodySkin);

  // Spikes: a mane down the neck, a ridge along the back, long dark ones over the hips, barbs on the tail
  const spikes = []; // [place along the body, angle around it, length, colour]
  const PALE = "#ffffff", DARK = "#4a6a70";
  for (let s = .015; s < .3; s += .0125) for (const a of [-.62, 0, .62]) spikes.push([s + rnd() * .008, a + (rnd() - .5) * .25, (a ? .2 : .29) * (.75 + rnd() * .5), PALE]);
  for (let s = .3; s < .44; s += .013) spikes.push([s, (rnd() - .5) * .15, .2 + rnd() * .08, PALE]);
  for (let s = .44; s < .6; s += .0125) for (const a of [-.7, -.25, .25, .7]) spikes.push([s + rnd() * .01, a + (rnd() - .5) * .2, .28 + rnd() * .24, DARK]);
  for (let s = .6; s < .95; s += .014) for (const a of [-1.35, 0, 1.35]) spikes.push([s + rnd() * .008, a, (.2 - (s - .6) * .36) * (.7 + rnd() * .6), PALE]);
  const spineGeo = taper([v3(0, -.05, .06), v3(0, .3, -.2), v3(0, .52, -.9)], [.12, .085, .004], 7, 5); spineGeo.scale(.6, 1, 1);
  const spines = new InstancedMesh(spineGeo, horn, spikes.length); spines.frustumCulled = false; dragon.add(spines);
  spikes.forEach(([, , , c], i) => spines.setColorAt(i, new Color(c)));

  /* ---------- Wings ---------- */

  function wingGeometry() {
    const pos = [], uv = [], idx = [], U = 10, V = 16;
    const patch = (fn) => {
      const base = pos.length / 3;
      for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const p = fn(i / U, j / V); pos.push(p.x, p.y, p.z); uv.push(p.x / WING, 1 - (.5 - p.z) / WING); }
      grid(U, V, idx, base);
    };
    for (let f = 0; f <= LAST; f++) patch((u, v) => panel(f, u, v));
    patch((u, v) => v3().lerpVectors(shoulder, wrist, u).addScaledVector(v3(0, 0, -1), .12 * arch(u)).lerp(arm(1 - u), v)); // skin in front of the elbow
    return geometry(pos, uv, idx);
  }
  const wingParts = [[wingGeometry(), wingSkin], [taper([shoulder, P(.34, .17), elbow], [.17, .125, .09], 14, 10, .8), wingBone], [taper([elbow, P(.92, -.1), wrist], [.09, .07, .07], 14, 10, 1.2), wingBone],
    [taper([wrist, P(1.38, -.52), P(1.3, -.72), P(1.16, -.76)], [.055, .045, .025, .002], 12, 8), wingBone]]; // hook at the wrist
  tips.forEach((_, i) => {
    wingParts.push([taper([0, .25, .5, .75, 1].map((t) => finger(i, t)), [.05, .034, .025, .018, .01], 20, 7, .12), wingBone]);
    const end = finger(i, 1), dir = end.clone().sub(finger(i, .94)).normalize(), hook = v3(-dir.z, 0, dir.x);
    wingParts.push([taper([end.clone().addScaledVector(dir, -.03), end.clone().addScaledVector(dir, .1), end.clone().addScaledVector(dir, .2).addScaledVector(hook, -.06)], [.014, .012, .001], 6, 6), wingClaw]);
  });
  const wings = [1, -1].map((side) => {
    const g = new Group(); g.matrixAutoUpdate = false; g.userData.side = side;
    wingParts.forEach(([geo, mat]) => add(g, geo, mat)); dragon.add(g); return g;
  });

  /* ---------- Legs ---------- */

  // The dragon is mostly seen from above, so the legs spread out to the side and the claws reach forward (+z).
  // A hind knee bends forward, a front elbow bends back.
  function legGroup(size, hind) {
    const g = new Group(); g.matrixAutoUpdate = false;
    const [knee, ankle, foot] = hind ? [v3(.31, -.02, .17), v3(.4, -.12, -.1), v3(.44, -.17, .06)] : [v3(.3, -.03, -.13), v3(.4, -.12, .12), v3(.42, -.17, .24)];
    add(g, taper([v3(0, 0, 0), v3(knee.x * .55, .03, knee.z * .4), knee], [.13, .125, .07].map((r) => r * size)), hide);
    add(g, taper([knee, v3().lerpVectors(knee, ankle, .5), ankle, foot], [.07, .06, .038, .044].map((r) => r * size)), hide);
    [[knee, .2], [v3().lerpVectors(knee, ankle, .4), .13], [v3(knee.x * .6, .04, knee.z * .5), .13]].forEach(([q, l]) => // spikes off the joint
      add(g, taper([q, q.clone().add(v3(l * .35, l * .45, -l * .4)), q.clone().add(v3(l * .5, l * .5, -l))], [.035, .022, .001], 7, 6), horn));
    [[-.1, .13], [-.035, .19], [.04, .19], [.11, .13]].forEach(([x, z]) => {
      const mid = foot.clone().add(v3(x * .6, .015, z * .55)), end = foot.clone().add(v3(x, -.02, z));
      add(g, taper([foot, mid, end], [.034, .026, .021], 6, 7), hide);
      add(g, taper([end, end.clone().add(v3(x * .25, .02, .08)), end.clone().add(v3(x * .3, -.05, .17))], [.024, .017, .001], 8, 6), claw);
    });
    return g;
  }
  const legs = [[.27, 1, 1.05], [.27, -1, 1.05], [.55, 1, 1.15], [.55, -1, 1.15]].map(([s, side, size]) => {
    const g = legGroup(size, s > .4); g.userData = { s, side, size }; dragon.add(g); return g;
  });

  // Join the shapes that share a material: far fewer draw calls
  function fuse(group) {
    const kinds = new Map();
    [...group.children].forEach((x) => { if (x.isMesh && x.geometry.attributes.color) kinds.set(x.material, [...kinds.get(x.material) || [], x]); });
    kinds.forEach((list, material) => { group.remove(...list); add(group, mergeGeometries(list.map((x) => x.geometry)), material); });
  }
  [head, jaw, ...wings, ...legs].forEach(fuse);

  /* ---------- Fire ---------- */

  const SPARKS = 420, sparks = [];
  const fireGeo = new BufferGeometry();
  const fPos = new BufferAttribute(new Float32Array(SPARKS * 3), 3), fCol = new BufferAttribute(new Float32Array(SPARKS * 4), 4);
  fireGeo.setAttribute("position", fPos); fireGeo.setAttribute("tint", fCol);
  const fireMat = new ShaderMaterial({
    uniforms: { uScale: { value: 1 } }, transparent: true, depthWrite: false,
    // Adds light to the page behind it and never darkens it
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    vertexShader: "attribute vec4 tint; varying vec3 c; uniform float uScale; void main() { c = tint.rgb; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = tint.a * uScale / -p.z; gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying vec3 c; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.8); gl_FragColor = vec4(c * a, 0.0); }"
  });
  const fire = new Points(fireGeo, fireMat); fire.frustumCulled = false; scene.add(fire);
  const GREEN = [[.42, .85, .3], [.07, .62, .16], [.01, .22, .07]], PURPLE = [[.9, .6, 1], [.55, .18, .95], [.2, .05, .4]];

  /* ---------- Flight ---------- */

  let W = 1, H = 1, viewW = 1, viewH = 1, S = 1, wide = true;
  let running = true, last = 0, loop = 0, slow = 0, sharp = 1.5, blaze = 0, beat = 0, lastScroll = window.scrollY, rush = 0;
  const pos = v3(), dir = v3(1, .1, 0), goal = v3(), aim = v3();
  let bank = 0, trail = [], still = false;
  const pointer = { x: 0, y: 0, at: -1e9, on: false }, call = { x: 0, y: 0, until: 0 };

  const toWorld = (px, py, z = 0) => { const k = (camera.position.z - z) / camera.position.z; return v3((px / W - .5) * viewW * k, (.5 - py / H) * viewH * k, z); };

  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; wide = W >= 820;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, sharp)); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    viewH = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360); viewW = viewH * camera.aspect;
    S = clamp(viewW / 12.5, .4, .92);
    fireMat.uniforms.uScale.value = H * renderer.getPixelRatio() * 1.6 * S;
  }

  function reset() {
    pos.set(-viewW * .56, viewH * .12, -.6); dir.set(1, .15, .1).normalize(); trail = [];
    for (let i = 0; i < 140; i++) trail.push({ x: pos.x - i * .06, y: pos.y - i * .012, z: pos.z - i * .006, bank: 0 });
  }

  function chooseGoal(now) {
    const t = time.value;
    if (now < call.until) { goal.copy(toWorld(call.x, call.y, .3)); return; }
    if (pointer.on && now - pointer.at < 2600) { // circle the cursor instead of sitting on it
      goal.copy(toWorld(pointer.x, pointer.y, .2));
      goal.x += Math.cos(t * 1.7) * 1.25 * S; goal.y += Math.sin(t * 1.7) * .95 * S; return;
    }
    // Its own route: wide loops over the whole screen, sometimes close to the viewer, sometimes far away
    goal.set(Math.sin(t * .53) * viewW * .42, Math.sin(t * .81 + 1.1) * viewH * .33, Math.sin(t * .37) * 2 - .9);
  }

  const tmp = v3(), axis = v3();
  function steer(dt, now) {
    chooseGoal(now);
    aim.subVectors(goal, pos); const far = aim.length(); aim.normalize();
    const angle = Math.acos(clamp(dir.dot(aim), -1, 1)), turn = Math.min(angle, (1.9 + rush * 2) * dt);
    axis.crossVectors(dir, aim);
    if (axis.lengthSq() < 1e-6) axis.set(0, 0, 1);
    axis.normalize(); dir.applyAxisAngle(axis, turn); dir.z = clamp(dir.z, -.5, .5); dir.normalize();
    bank = lerp(bank, clamp(axis.z * (turn / dt) * .42, -.8, .8), 1 - Math.exp(-dt * 3));
    const speed = Math.min((1.9 + far * .5 + rush * 5) * S, 8 * S);
    pos.addScaledVector(dir, speed * dt);
    trail.unshift({ x: pos.x, y: pos.y, z: pos.z, bank });
    // Wings beat faster when it climbs or hurries, and glide in between
    const effort = clamp(.45 + dir.y * .5 + (speed / S - 2) * .16, .12, 1.15);
    beat += dt * (3.6 + effort * 3.6);
    const power = lerp(.2, 1, clamp(effort + .35 * Math.sin(time.value * .6), 0, 1));
    wingPose.phi.value = .2 + .62 * power * Math.sin(beat); wingPose.bend.value = -.08 + .36 * power * Math.sin(beat - 1.15);
    wingPose.fold.value = lerp(wingPose.fold.value, dir.y < -.55 ? .66 : 1, 1 - Math.exp(-dt * 3));
  }

  // Joints at equal distances along the path the head took
  const joints = Array.from({ length: RINGS + 1 }, () => ({ p: v3(), f: v3(), x: v3(), y: v3(), bank: 0 }));
  const REF = v3(), upright = (f, lean) => REF.set(0, .15 + lean * (1 - Math.abs(f.y)), .8); // seen from the side in level flight, from above in a climb
  const basis = new Matrix4(), scaleM = new Matrix4();
  function layBody() {
    const step = LENGTH * S / RINGS; let k = 0, done = 0;
    for (let i = 0; i <= RINGS; i++) {
      const want = i * step; let seg = 0;
      while (k < trail.length - 1) {
        const a = trail[k], b = trail[k + 1]; seg = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (done + seg >= want) break; done += seg; k++;
      }
      const a = trail[k], b = trail[Math.min(k + 1, trail.length - 1)], q = seg ? clamp((want - done) / seg, 0, 1) : 0;
      joints[i].p.set(lerp(a.x, b.x, q), lerp(a.y, b.y, q), lerp(a.z, b.z, q)); joints[i].bank = lerp(a.bank, b.bank, q);
    }
    if (trail.length > k + 40) trail.length = k + 40;
    const frames = () => joints.forEach((o, i) => {
      o.f.subVectors(joints[Math.max(i - 1, 0)].p, joints[Math.min(i + 1, RINGS)].p).normalize();
      o.x.crossVectors(upright(o.f, .85), o.f).normalize().applyAxisAngle(o.f, -o.bank); o.y.crossVectors(o.f, o.x);
    });
    frames();
    // The tail snakes and the body rises and falls with the wingbeat
    joints.forEach((o, i) => {
      const s = i / RINGS;
      o.p.addScaledVector(o.x, Math.sin(time.value * 2.6 - s * 11) * .17 * S * s * s + Math.sin(time.value * 2.1 - s * 9) * .025 * S);
      o.p.addScaledVector(o.y, -Math.sin(beat - s * 2.5) * .06 * S);
    });
    frames();

    const vp = bodyGeo.attributes.position.array, vn = bodyGeo.attributes.normal.array; let n = 0;
    joints.forEach((o, i) => {
      const s = i / RINGS, r = girth(s) * S, w = r * .95, h = r * 1.06;
      for (let j = 0; j <= SIDES; j++, n += 3) {
        const q = j / SIDES * Math.PI * 2, c = Math.cos(q), u = Math.sin(q), ridge = u > .9 ? 1.1 : 1;
        vp[n] = o.p.x + o.x.x * c * w + o.y.x * u * h * ridge; vp[n + 1] = o.p.y + o.x.y * c * w + o.y.y * u * h * ridge; vp[n + 2] = o.p.z + o.x.z * c * w + o.y.z * u * h * ridge;
        vn[n] = o.x.x * c + o.y.x * u; vn[n + 1] = o.x.y * c + o.y.y * u; vn[n + 2] = o.x.z * c + o.y.z * u;
      }
    });
    bodyGeo.attributes.position.needsUpdate = bodyGeo.attributes.normal.needsUpdate = true;
  }

  function place(matrix, o, offX, offY, offZ, sx, sy = Math.abs(sx), sz = sy) {
    tmp.copy(o.p).addScaledVector(o.x, offX).addScaledVector(o.y, offY).addScaledVector(o.f, offZ);
    matrix.makeBasis(o.x, o.y, o.f).setPosition(tmp).multiply(scaleM.makeScale(sx, sy, sz));
  }

  const mouth = v3(), look = v3(), turned = { x: v3(), y: v3() };
  function dress() {
    const at = (s) => joints[Math.round(s * RINGS)];
    // The head looks a little ahead of the body, toward the goal
    const o = joints[1], h = { p: o.p.clone(), f: look.copy(o.f).lerp(aim, .28).normalize().clone(), x: v3(), y: v3() };
    h.x.crossVectors(upright(h.f, 1.9), h.f).normalize().applyAxisAngle(h.f, -bank * .6); h.y.crossVectors(h.f, h.x);
    place(head.matrix, h, 0, .01 * S, .16 * S, S * 1.1);
    jaw.rotation.x = .34 + .08 * Math.sin(time.value * 1.4) + Math.min(blaze, 1) * .35;
    mouth.copy(h.p).addScaledVector(h.f, .9 * S).addScaledVector(h.y, -.1 * S);
    flame.position.copy(mouth);
    wings.forEach((g) => { const j = at(.335); place(g.matrix, j, g.userData.side * .13 * S, .13 * S, 0, g.userData.side * S * .98, S * .98); });
    legs.forEach((g) => {
      const { s, side, size } = g.userData, j = at(s), swing = Math.sin(beat - s * 5) * .02 * S;
      place(g.matrix, j, side * girth(s) * .55 * S, -girth(s) * .25 * S + swing, 0, side * S * size, S * size);
    });
    spikes.forEach(([s, a, size], i) => {
      const j = at(s), sin = Math.sin(a), cos = Math.cos(a);
      turned.p = j.p; turned.f = j.f; turned.y.copy(j.y).multiplyScalar(cos).addScaledVector(j.x, sin); turned.x.copy(j.x).multiplyScalar(cos).addScaledVector(j.y, -sin);
      place(basis, turned, 0, girth(s) * .97 * S, 0, size * S * 1.25); spines.setMatrixAt(i, basis);
    });
    spines.instanceMatrix.needsUpdate = true;
    [head, ...wings, ...legs].forEach((g) => { g.matrixWorldNeedsUpdate = true; });
    const p = tmp.copy(joints[Math.round(.3 * RINGS)].p).project(camera); // tells the cave where to glow
    window.dragonAt = { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H };
  }

  function burn(dt) {
    const hot = blaze > .02, count = hot ? Math.ceil(300 * dt) : Math.random() < 16 * dt ? 1 : 0;
    const f = tmp.copy(look);
    for (let i = 0; i < count && sparks.length < SPARKS; i++) {
      const sp = (hot ? 4.6 + Math.random() * 2.6 : .7) * S, sway = hot ? .75 : .5, r = () => (Math.random() - .5) * sway * S;
      sparks.push({ x: mouth.x, y: mouth.y, z: mouth.z, vx: f.x * sp + r(), vy: f.y * sp + r(), vz: f.z * sp + r(), age: 0, life: hot ? .55 + Math.random() * .5 : 1.2, size: hot ? .5 : .22, hot });
    }
    if (Math.random() < 26 * dt && sparks.length < SPARKS) { // violet smoke curling off the neck
      const j = joints[Math.floor(Math.random() * RINGS * .22)].p, r = () => (Math.random() - .5) * .3 * S;
      sparks.push({ x: j.x + r(), y: j.y + r(), z: j.z + r(), vx: r(), vy: .2 * S, vz: r(), age: 0, life: 1.3 + Math.random(), size: .42, hot: false });
    }
    for (let i = sparks.length; i--;) {
      const p = sparks[i]; p.age += dt / p.life;
      if (p.age >= 1) { sparks.splice(i, 1); continue; }
      const drag = 1 - 1.3 * dt; p.vx *= drag; p.vy = p.vy * drag + .9 * S * dt; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    for (let i = 0; i < SPARKS; i++) {
      const p = sparks[i];
      if (!p) { fCol.setXYZW(i, 0, 0, 0, 0); continue; }
      const ramp = p.hot ? GREEN : PURPLE, k = p.age * 2, a = ramp[Math.min(Math.floor(k), 1)], b = ramp[Math.min(Math.floor(k), 1) + 1], q = k % 1;
      const fade = (1 - p.age) * (p.hot ? .34 : .4);
      fPos.setXYZ(i, p.x, p.y, p.z);
      fCol.setXYZW(i, lerp(a[0], b[0], q) * fade, lerp(a[1], b[1], q) * fade, lerp(a[2], b[2], q) * fade, p.size * (.45 + p.age * 1.5));
    }
    fPos.needsUpdate = fCol.needsUpdate = true;
    flame.color.set(hot ? "#44f26e" : "#9a4dff"); flame.intensity = hot ? 26 * S : (4 + Math.sin(time.value * 9)) * S;
    heat.value = 1 + Math.min(blaze, 1) * 1.6;
  }

  function step(dt, now) {
    time.value += dt; blaze = Math.max(0, blaze - dt); rush = Math.max(0, rush - dt * 1.6);
    // Scrolling moves the page past the dragon; it gets carried along, then hurries back
    const moved = clamp(window.scrollY - lastScroll, -160, 160); lastScroll = window.scrollY;
    if (moved && !still) {
      const lift = moved / H * viewH * .55; pos.y += lift; for (const p of trail) p.y += lift;
      const out = clamp(pos.y, -viewH * .95, viewH * .95) - pos.y; if (out) { pos.y += out; for (const p of trail) p.y += out; }
      rush = Math.min(1, rush + Math.abs(moved) / 260);
    }
    steer(dt, now); layBody(); dress(); burn(dt);
    const lit = pointer.on && now - pointer.at < 6000;
    torch.intensity = lerp(torch.intensity, lit ? 6 : 0, 1 - Math.exp(-dt * 4));
    if (lit) torch.position.copy(toWorld(pointer.x, pointer.y, 1.6));
  }

  function frame(now) {
    if (!running) return;
    const gap = now - last, dt = clamp(gap / 1000, .001, .05); last = now;
    slow = gap > 26 && gap < 200 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 60 && sharp > .6) { sharp = Math.max(.6, Math.min(sharp, window.devicePixelRatio) - .3); slow = 0; resize(); } // slow graphics chip: draw fewer pixels
    step(dt, now); renderer.render(scene, camera);
    loop = requestAnimationFrame(frame);
  }

  function freeze() { // paused: fly unseen to a good pose, then hold it
    still = true; reset(); time.value = 0; blaze = rush = 0; pointer.at = -1e9; sparks.length = 0; call.until = 0;
    for (let i = 0; i < 330; i++) step(1 / 60, 0);
    sparks.length = 0; burn(0.0001); renderer.render(scene, camera); still = false;
  }

  function shout(x, y) {
    if (!running) return;
    const now = performance.now(); Object.assign(call, { x, y, until: now + 1300 }); blaze = 1.15; rush = Math.max(rush, .55);
    if (window.cave) window.cave.ignite(x, y);
  }

  window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") Object.assign(pointer, { x: e.clientX, y: e.clientY, at: performance.now(), on: true }); }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.on = false; });
  document.addEventListener("click", (e) => { if (!e.target.closest("a, button, summary") && !String(getSelection())) shout(e.clientX, e.clientY); });
  let lw = 0, lh = 0;
  const onResize = () => {
    if (window.innerWidth === lw && Math.abs(window.innerHeight - lh) < 120) return;
    lw = window.innerWidth; lh = window.innerHeight; resize(); if (!running) freeze();
  };
  window.addEventListener("resize", onResize);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); running = false; canvas.remove(); });

  onResize(); reset();
  window.dragon = {
    setMoving(on) {
      if (on && running && last) return;
      running = on; cancelAnimationFrame(loop);
      if (on) { last = performance.now(); lastScroll = window.scrollY; loop = requestAnimationFrame(frame); } else freeze();
    },
    shout
  };
}

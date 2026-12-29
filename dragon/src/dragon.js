/* The 3D dragon. Run "npm run build" after a change; the page loads the built file js/dragon.js.
   It really flies: the head steers toward a target (the cursor, a click, or its own route) and the
   trunk follows the path it took, while the neck cranes to look around, within limits. The tail is a chain of bones that follows through, with joint limits.
   The skin is stretched over those bones every frame. */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CustomBlending,
  DirectionalLight, DoubleSide, DynamicDrawUsage, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OneFactor, PMREMGenerator, PerspectiveCamera, PointLight, Points, Quaternion, RepeatWrapping, Scene, ShaderMaterial,
  SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer, ACESFilmicToneMapping, AddEquation
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const canvas = document.getElementById("dragon");
let renderer = null;
try {
  renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
} catch { canvas.remove(); document.querySelector(".hint")?.remove(); /* no WebGL: the cave stays, without a dragon */ }
if (renderer) window.addEventListener("load", () => requestAnimationFrame(() => setTimeout(start))); // show the page first, painting the dragon takes a moment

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
  camera.position.z = 11; camera.updateMatrixWorld();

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
  // Overlapping shards; bright = raised, dark = the gap between two. No two are alike.
  const scales = paint(512, 512, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    const n = 8, s = w / n, wear = Array.from({ length: n * n * 2 }, () => [rnd(), rnd(), rnd()]);
    for (let row = n * 2 + 1; row >= -2; row--) for (let col = -1; col <= n; col++) {
      const [a, b, c] = wear[((row + n * 2) % (n * 2)) * n + (col + n) % n]; // same scale on both sides of the seam
      const x = row * s / 2 + (a - .5) * s * .22, y = (col + (row & 1 ? 0.5 : 0) + 0.5) * s + (b - .5) * s * .2, r = s * (.46 + c * .16), top = 130 + a * 125;
      const f = g.createRadialGradient(x - r * 0.2, y, 0, x, y, r), grey = (k) => `rgb(${[0, 0, 0].fill(top * k | 0)})`;
      f.addColorStop(0, grey(1)); f.addColorStop(0.55, grey(.72)); f.addColorStop(0.88, grey(.4)); f.addColorStop(1, "#000");
      g.fillStyle = f; g.beginPath(); g.moveTo(x - r * 2.1, y); g.quadraticCurveTo(x - r * .2, y - r * 1.5, x + r * 1.7, y + (b - .5) * r); g.quadraticCurveTo(x - r * .2, y + r * 1.5, x - r * 2.1, y); g.fill();
      g.strokeStyle = `rgba(255,255,255,${.12 + c * .25})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - r * 1.2, y); g.lineTo(x + r * 1.3, y + (b - .5) * r * .8); g.stroke(); // keel
    }
  });
  // Long grooves for horns and claws
  const grain = paint(256, 128, (g, w, h) => {
    g.fillStyle = "#ccc"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.globalAlpha = .15 + rnd() * .4; g.fillStyle = rnd() < .6 ? "#222" : "#fff"; g.fillRect(-9, rnd() * h, w + 18, .6 + rnd() * 2.2); }
  });
  // Wing plan (x is outward, -z is toward the tail)
  const P = (x, back) => v3(x, 0, -back);
  const shoulder = P(0, 0), elbow = P(.8, .36), wrist = P(1.25, -.34), root = P(.05, 1.7);
  const tips = [P(3.15, .62), P(2.72, 1.62), P(1.9, 2.2), P(1.0, 2.12)], LAST = tips.length - 1;
  const finger = (i, t) => { // bows forward, the tip trails
    const a = v3().lerpVectors(wrist, tips[i], t), d = v3().subVectors(tips[i], wrist);
    return a.addScaledVector(v3(-d.z, 0, d.x).normalize(), .15 * Math.sin(Math.PI * t));
  };
  const arch = (u) => 4 * u * (1 - u), WING = 3.3;
  const arm = (u) => v3().lerpVectors(wrist, elbow, u).lerp(v3().lerpVectors(elbow, shoulder, u), u); // one sweeping curve, no sharp elbow
  // A point of the skin: panel f, u across the panel, v from the arm to the edge
  function panel(f, u, v) {
    const e = v * (1 - .2 * arch(u));
    if (f < LAST) { const p = finger(f, e).lerp(finger(f + 1, e), u); p.y = -.13 * arch(u) * v; return p; }
    const p = finger(LAST, e).lerp(v3().lerpVectors(shoulder, root, e), u);
    p.addScaledVector(arm(u).sub(v3().lerpVectors(wrist, shoulder, u)), 1 - v); p.y = -.16 * arch(u) * v; return p;
  }
  // Wing skin: a pale web at the arm, plum light between the strands, black torn edges
  const skin = paint(2048, 2048, (g, w, h) => {
    const at = (f, u, v) => { const p = panel(f, u, v); return [p.x / WING * w, (.5 - p.z) / WING * h]; };
    const shape = (pts) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); };
    const tone = (stops, v) => { let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++; const [a, c] = stops[i], [b, d] = stops[i + 1]; return "#" + new Color(c).lerp(new Color(d), clamp((v - a) / (b - a), 0, 1)).getHexString(); };
    const web = [[0, "#a3b6b8"], [.12, "#74868d"], [.28, "#3a3e50"], [.5, "#1d1a2b"], [.8, "#0d0b14"], [1, "#050408"]];
    const light = [[0, "#8a9a9f"], [.18, "#5d5a6e"], [.45, "#4d3160"], [.72, "#38224c"], [.9, "#201130"], [1, "#0b0711"]];
    const hot = [[0, "#8f9c9f"], [.12, "#8c8590"], [.26, "#a07787"], [.45, "#a0609a"], [.7, "#743f86"], [.88, "#33204a"], [1, "#0d0814"]];
    g.fillStyle = "#1d1729"; g.fillRect(0, 0, w, h);
    for (let f = 0; f <= LAST; f++) for (let j = 24; j--;) {
      const v = j / 24, up = [], down = [];
      for (let i = 0; i <= 12; i++) { up.push(at(f, i / 12, v)); down.unshift(at(f, i / 12, v + .06)); }
      g.fillStyle = tone(web, v); shape([...up, ...down]); g.fill();
    }
    const cells = (f) => f === LAST ? 8 : 5;
    for (const [fat, fade, soft] of [[1.0, .9, 5], [.62, .75, 12]]) { // light shining through long leaf-shaped cells
      const sheet = document.createElement("canvas"), c = sheet.getContext("2d"); sheet.width = w; sheet.height = h;
      for (let f = 0; f <= LAST; f++) for (let k = 0, n = cells(f); k < n; k++) for (let v = .05 + rnd() * .12; v < .97;) {
        const long = .15 + rnd() * .2, mid = v + long / 2, u = (k + .5 + (rnd() - .5) * .3) / n, half = .5 / n * fat * (.75 + rnd() * .35);
        c.globalAlpha = fade * (.6 + rnd() * .4); c.fillStyle = tone(fat < 1 ? hot : light, mid + (rnd() - .5) * .12);
        const a = at(f, u, v), b = at(f, u + (rnd() - .5) * .03, Math.min(1, v + long));
        c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...at(f, u - half * 2, mid), ...b); c.quadraticCurveTo(...at(f, u + half * 2, mid), ...a); c.fill();
        v += long * (.8 + rnd() * .15);
      }
      g.globalAlpha = 1; g.filter = `blur(${soft}px)`; g.drawImage(sheet, 0, 0); g.filter = "none"; // blurred once, not per cell
    }
    g.lineCap = "round";
    const tendon = (f, u, v, end, wide, forks) => { // pale strands fanning out of the arm, thinning as they fork
      const from = v; let drift = 0;
      while (v < end) {
        const q = (v - from) / (end - from), [x, y] = at(f, u, v); drift = drift * .85 + (rnd() - .5) * .012; u = clamp(u + drift, 0, 1); v += .02;
        g.globalAlpha = .8 * (1 - q) * (1 - v * .6); g.strokeStyle = "#b4c9ca"; g.lineWidth = .6 + wide * (1 - q); g.beginPath(); g.moveTo(x, y); g.lineTo(...at(f, u, v)); g.stroke();
        if (forks && rnd() < .1) { tendon(f, clamp(u + (rnd() - .5) * .04, 0, 1), v, Math.min(1, v + .16 + rnd() * .2), wide * (1 - q) * .7, forks - 1); drift += (rnd() - .5) * .03; }
      }
    };
    for (let f = 0; f <= LAST; f++) for (let k = 0, n = cells(f) * 3; k <= n; k++) tendon(f, clamp((k + (rnd() - .5) * .8) / n, 0, 1), 0, .2 + rnd() * rnd() * .65, f === LAST ? 20 : 12, 3);
    g.globalAlpha = 1; g.globalCompositeOperation = "destination-out"; // tear the edge into strips
    for (let f = 0; f <= LAST; f++) {
      const rip = [at(f, -.02, 1.08)];
      for (let u = 0, k = 0; u < 1; k++) { // a gap, then a thin strip hanging down
        const strip = k % 3 === 2; rip.push(at(f, u, 1 - (strip ? rnd() * .05 : .09 + rnd() * .025) * Math.min(1, arch(u) * 4)));
        u += k % 3 ? .004 + rnd() * .006 : .02 + rnd() * .075;
      }
      rip.push(at(f, 1, 1), at(f, 1.02, 1.08), at(f, .5, 1.3)); shape(rip); g.fill();
      for (let k = 0; k < 2; k++) { const [x, y] = at(f, .25 + rnd() * .5, .8 + rnd() * .08); g.beginPath(); g.ellipse(x, y, 3 + rnd() * 7, 6 + rnd() * 16, rnd() * 3, 0, 7); g.fill(); }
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
  // Painted light: pale and rimmed on top, sinking to violet black underneath; worn, uneven skin
  function lit(s, worn = true, sink = 3) {
    if (worn) s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "float scaleH = texture2D(map, vMapUv).r, wear = texture2D(map, vMapUv * vec2(0.19, 0.33) + 0.37).r; diffuseColor.rgb *= (0.58 + 0.52 * scaleH) * (0.55 + 0.7 * wear);");
    s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float top = smoothstep(-0.55, 0.85, normal.y), edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);
        diffuseColor.rgb *= ${worn ? "mix(vec3(0.16, 0.13, 0.26), vec3(1.9, 2.0, 1.95), pow(top, " + sink.toFixed(1) + "))" : "mix(0.6, 1.0, top)"};
        totalEmissiveRadiance += (vec3(0.26, 0.4, 0.42) * smoothstep(0.0, 0.9, normal.y) + vec3(0.12, 0.04, 0.26) * smoothstep(0.1, -0.8, normal.y)) * edge * ${worn ? "(0.35 + 0.65 * scaleH)" : "0.0"}; }`);
  }
  const aged = (m, sink) => { m.onBeforeCompile = (s) => lit(s, true, sink); m.customProgramCacheKey = () => "aged" + sink; return m; };
  const hide = aged(new MeshStandardMaterial({ color: "#2f3446", vertexColors: true, roughness: 0.5, metalness: 0.15, map: scales, bumpMap: scales, bumpScale: 2.4 }));
  const skull = aged(new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.15, map: scales, bumpMap: scales, bumpScale: 2.4 }), 1.4);
  const horn = aged(new MeshStandardMaterial({ color: "#8d9f9d", vertexColors: true, roughness: 0.42, metalness: 0.1, map: grain, bumpMap: grain, bumpScale: .8 }), 2);
  const claw = aged(new MeshStandardMaterial({ color: "#363d4d", vertexColors: true, roughness: 0.3, metalness: 0.2, map: grain, bumpMap: grain, bumpScale: 1.5 }));
  const glowing = new MeshBasicMaterial({ color: "#9034ee" }), maw = new MeshBasicMaterial({ vertexColors: true });

  const bodySkin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, map: scales, bumpMap: scales, bumpScale: 1.7 });
  bodySkin.onBeforeCompile = (s) => { // fire showing through torn gaps along the neck, and a ghostly tail end
    lit(s); s.uniforms.uTime = time; s.uniforms.uHeat = heat;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float along; varying float vAlong;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlong = along;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uTime, uHeat; varying float vAlong;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float up = sin(vMapUv.y * 1.5708), rib = sin(vAlong * 175.0 + sin(vMapUv.y * 9.0 + vAlong * 130.0) * 0.8 + sin(vAlong * 61.0) * 1.6 + up * 1.4) - 0.35 * sin(vAlong * 97.0 + vMapUv.y * 5.0);
        float tear = smoothstep(0.35, 1.05, rib + 0.35 - scaleH * 0.5) * smoothstep(0.7, 0.1, abs(up + 0.08)) * smoothstep(0.27, 0.13, vAlong);
        float seam = smoothstep(0.3, 0.02, scaleH) * smoothstep(0.36, 0.1, vAlong) * smoothstep(0.75, 0.1, up);
        float pulse = 0.65 + 0.35 * sin(uTime * 2.6 + vAlong * 30.0);
        totalEmissiveRadiance += vec3(0.36, 0.07, 1.0) * (tear * 2.4 + seam * 0.9) * pulse * uHeat;
        totalEmissiveRadiance += vec3(0.62, 0.55, 0.85) * smoothstep(0.84, 0.98, vAlong) * 0.55;`);
  };

  // The wing is modelled flat and bent in the shader, so a flap costs nothing on the processor
  const SEAM = 9, CHORD = 2.8; // points along the flank where the wing skin is sewn to the body
  const poses = [0, 1].map(() => ({ phi: { value: 0.3 }, bend: { value: 0.1 }, fold: { value: 1 }, seam: { value: Array.from({ length: SEAM }, () => new Vector3()) }, lift: { value: new Array(SEAM).fill(0) } })); // lift: how far the spine has bent up or down behind the shoulder
  function bendable(m, wingPose) {
    const worn = !m.transparent; m.customProgramCacheKey = () => "bent" + worn;
    m.onBeforeCompile = (s) => {
      lit(s, worn);
      s.uniforms.uPhi = wingPose.phi; s.uniforms.uBend = wingPose.bend; s.uniforms.uFold = wingPose.fold; s.uniforms.uSeam = wingPose.seam; s.uniforms.uLift = wingPose.lift;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uPhi, uBend, uFold; uniform vec3 uSeam[" + SEAM + "]; uniform float uLift[" + SEAM + "]; attribute vec2 sewn;")
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
          { float a = uPhi + uBend * position.x; objectNormal.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * objectNormal.xy; }`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          { float x = transformed.x * uFold, k = abs(uBend) < 0.002 ? 0.002 : uBend, a = uPhi + k * x, t = transformed.y;
            float reach = transformed.x, b = clamp(-(transformed.z -= (1.0 - uFold) * reach * 0.9) / ${CHORD.toFixed(1)}, 0.0, 0.999) * float(${SEAM - 1}); int m = int(b);
            float lift = mix(uLift[m], uLift[m + 1], fract(b)) * mix(1.0, 0.45, smoothstep(1.0, 3.0, reach)); // the wing flexes with the spine
            transformed.x = (sin(a) - sin(uPhi)) / k - t * sin(a);
            transformed.y = (cos(uPhi) - cos(a)) / k + t * cos(a) + lift;
            float q = clamp(sewn.y, 0.0, 0.999) * float(${SEAM - 1}); int i = int(q);
            transformed = mix(transformed, mix(uSeam[i], uSeam[i + 1], fract(q)), sewn.x); }`);
    };
    return m;
  }
  const wingSkin = (pose) => bendable(new MeshStandardMaterial({ map: skin, emissiveMap: skin, color: "#a79fb4", emissive: "#b7a0d8", emissiveIntensity: 0.34, bumpMap: skin, bumpScale: 3, roughness: 0.9, metalness: 0, side: DoubleSide, transparent: true, alphaTest: .12 }), pose);
  const wingBone = (pose) => bendable(new MeshStandardMaterial({ color: "#74888c", vertexColors: true, roughness: 0.6, metalness: 0.05, map: scales, bumpMap: scales, bumpScale: 1.8 }), pose);
  const wingRay = (pose) => bendable(new MeshStandardMaterial({ color: "#4b475e", vertexColors: true, roughness: 0.7, metalness: 0, map: grain }), pose);
  const wingClaw = (pose) => bendable(new MeshStandardMaterial({ color: "#3c4252", vertexColors: true, roughness: 0.25, metalness: 0.2, map: grain }), pose);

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
  function taper(points, radii, segs = 14, sides = 9, tip = .3, flat = 1) {
    const curve = new CatmullRomCurve3(points), pos = [], uv = [], col = [], a = v3().crossVectors(v3(0.13, 1, 0.21), curve.getTangent(0));
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = curve.getPoint(t), d = curve.getTangent(t);
      a.addScaledVector(d, -a.dot(d)).normalize(); const b = v3().crossVectors(d, a); // carried along, so it never twists
      const k = t * (radii.length - 1), n = Math.min(Math.floor(k), radii.length - 2), r = lerp(radii[n], radii[n + 1], k - n);
      for (let j = 0; j <= sides; j++) {
        const q = j / sides * Math.PI * 2, c = Math.cos(q) * r * flat, s = Math.sin(q) * r;
        pos.push(p.x + a.x * c + b.x * s, p.y + a.y * c + b.y * s, p.z + a.z * c + b.z * s);
        uv.push(t * 2, j / sides * 2); const shade = lerp(1, tip, t * t); col.push(shade, shade, shade);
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
        uv.push(z * 2.2, j / sides * 1.5); mix.copy(c2).lerp(c1, smooth(.1, 1, s)); col.push(mix.r, mix.g, mix.b);
      }
    });
    return geometry(pos, uv, grid(rings.length - 1, sides).reverse(), col);
  }

  /* ---------- Head (forward is +z, up is +y) ---------- */

  const dragon = new Group(); scene.add(dragon);
  const head = new Group(), jaw = new Group(); head.matrixAutoUpdate = false; dragon.add(head);
  const add = (parent, g, m) => { const x = new Mesh(g, m); x.frustumCulled = false; parent.add(x); return x; };
  const both = (fn) => [1, -1].forEach(fn);

  // A deep wedge of a skull with a hooked beak, over a heavy jaw that hooks up in front and down at the chin
  add(head, loft([[-.4, .01, .02, .02, .12], [-.36, .07, .09, .08, .125], [-.26, .13, .17, .13, .14], [-.12, .17, .23, .17, .15], [.03, .2, .245, .17, .15], [.18, .195, .215, .155, .15], [.33, .165, .165, .14, .145], [.46, .132, .125, .135, .145], [.6, .108, .1, .13, .145],
    [.72, .094, .098, .125, .14], [.82, .074, .075, .12, .13], [.9, .05, .05, .125, .11], [.96, .028, .035, .12, .065], [1, .011, .025, .11, .0], [1.015, .002, .01, .07, -.08]], "#b3c4bf", "#8496a0", 24), skull);
  add(jaw, loft([[-.26, .01, .01, .03, -.03], [-.2, .08, .02, .1], [-.1, .13, .03, .16], [.06, .155, .03, .22], [.22, .135, .02, .235], [.4, .105, .015, .195], [.56, .08, .015, .155], [.7, .062, .02, .13],
    [.8, .05, .03, .125, .005], [.88, .035, .035, .15, .035], [.93, .02, .03, .15, .09], [.965, .008, .025, .1, .15], [.975, .002, .01, .03, .2]], "#5b6874", "#3c4553", 24), skull);
  add(jaw, taper([v3(0, -.04, .56), v3(0, -.1, .78), v3(0, -.19, .86), v3(0, -.33, .79)], [.05, .062, .04, .001], 12, 8), claw); // chin spur
  jaw.position.set(0, -.02, 0); head.add(jaw);
  const gullet = new Sprite(new SpriteMaterial({ map: soft, color: "#8a2dff", blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: .6 })); gullet.position.set(0, -.12, .45); gullet.scale.setScalar(.8); head.add(gullet);
  add(head, loft([[.02, .13, .03, .1], [.2, .15, .03, .05], [.45, .112, .03, .012], [.7, .078, .03, .012], [.86, .045, .03, .012]], "#5a18a8", "#a238f5"), maw); // the fire lights the whole mouth
  add(jaw, loft([[.02, .12, .1, .03], [.2, .115, .06, .03], [.45, .085, .035, .03], [.72, .05, .035, .03], [.86, .025, .06, .03]], "#a238f5", "#5a18a8"), maw);
  add(jaw, taper([v3(0, .06, .12), v3(0, .16, .3), v3(.01, .17, .52), v3(.02, .15, .68), v3(.04, .1, .84)], [.075, .05, .036, .022, .003], 20, 9, .75, 1.3), new MeshBasicMaterial({ color: "#bb5cf5", vertexColors: true })); // tongue
  // Blades swept back from the skull and the jaw: [x, y, z where it starts, then x, y, z where it ends, thickness, sag]
  const crest = [[.09, .32, -.08, .2, .8, -.64, .06, .05], [.14, .25, -.08, .31, .55, -.68, .055, .05], [.15, .13, -.02, .4, .44, -.95, .085, .08], [.13, .3, -.1, .25, .52, -.42, .035, .03], [.16, .07, -.02, .37, .2, -.72, .055, .04], [.15, .2, -.06, .36, .36, -.62, .04, .04],
    [.055, .33, .27, .12, .8, .0, .036, .03], [.08, .33, .14, .15, .62, -.06, .032, .02], [.03, .37, .0, .05, .66, -.3, .035, .03], [.17, .27, .1, .24, .4, -.16, .026, .01], [.12, .3, .24, .17, .42, .06, .018, .01]];
  const ruff = [[.14, -.06, .06, .34, -.3, -.84, .075, .05], [.14, -.12, .1, .3, -.44, -.6, .07, .04], [.15, -.04, .12, .27, -.13, -.36, .055, .02], [.14, -.1, .2, .25, -.26, -.24, .05, .02], [.13, -.02, .0, .37, -.17, -.66, .055, .04],
    [.1, -.18, .12, .2, -.5, -.06, .05, .02], [.08, -.2, .22, .15, -.64, .1, .042, .02], [.06, -.18, .34, .1, -.55, .24, .034, .01], [.05, -.16, .5, .07, -.32, .42, .02, .01], [.04, -.14, .62, .05, -.25, .56, .014, 0]];
  both((m) => {
    const p = (x, y, z) => v3(x * m, y, z);
    const blade = ([x, y, z, a, b, c, r, sag]) => taper([p(x * .8, lerp(y, b, -.12), lerp(z, c, -.18)), p(lerp(x, a, .3), lerp(y, b, .22) - sag * .8, lerp(z, c, .25)), p(lerp(x, a, .7), lerp(y, b, .58) - sag, lerp(z, c, .62)), p(a, b, c)], [r * .9, r * 1.25, r * 1.05, r * .55, .002], 18, 8, .75, .42);
    crest.forEach((k) => add(head, blade(k), horn));
    ruff.forEach((k) => add(jaw, blade(k), claw));
    add(head, taper([p(.05, .235, .76), p(.095, .235, .58), p(.145, .24, .43), p(.175, .285, .24), p(.2, .39, .0)], [.006, .024, .034, .032, .003], 20, 9, 1), horn);  // brow over the eye
    add(head, taper([p(.06, .1, .74), p(.105, .09, .55), p(.15, .09, .32), p(.18, .12, .04), p(.2, .17, -.2)], [.004, .022, .036, .045, .01], 18, 9, .9), hide); // cheekbone
    add(head, taper([p(.05, .215, .86), p(.08, .235, .78), p(.095, .21, .68)], [.008, .02, .006], 10, 7, .9), horn); // nostril rim
    for (let i = 0; i < 11; i++) { // dark needle teeth in front of the glow
      const z = .27 + i * .058, x = lerp(.17, .052, i / 10), l = [.08, .17, .1, .07, .11, .15, .07, .12, .08, .1, .06][i];
      add(head, taper([p(x * .9, .07, z - .01), p(x, .0, z + .006), p(x * 1.02, -l * .55, z + .012), p(x * .96, -l, z - .024)], [.02, .014 + l * .06, .008 + l * .05, .001], 9, 8, 1.4), claw);
      if (i < 9) add(jaw, taper([p(x * .7, -.03, z), p(x * .76, .02, z), p(x * .76, l * .4 + .02, z + .004), p(x * .72, l * .65 + .03, z - .014)], [.008, .02, .011, .001], 8, 7, 1.4), claw);
    }
    const eye = add(head, new SphereGeometry(.036, 14, 10), new MeshBasicMaterial({ color: "#f0d8ff" }));
    eye.position.set(.135 * m, .185, .43); eye.scale.set(.6, .5, 1.6); eye.rotation.x = .2;
    const glow = new Sprite(new SpriteMaterial({ map: soft, color: "#a44dff", blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: .85 }));
    glow.position.set(.18 * m, .185, .44); glow.scale.setScalar(.3); head.add(glow);
    const nose = add(head, new SphereGeometry(.022, 10, 8), glowing); nose.position.set(.082 * m, .175, .765); nose.scale.set(.5, .6, 1.6);
  });

  /* ---------- Body ---------- */

  const RINGS = 110, SIDES = 22, LENGTH = 7.6;
  // Half thickness along the body: strong neck, deep flight chest, tucked waist, hips, long tail
  const PROFILE = [[0, .165], [.06, .185], [.18, .225], [.3, .365], [.36, .355], [.46, .245], [.53, .265], [.6, .19], [.75, .115], [.88, .045], [1, .004]];
  const girth = (s) => { let i = 0; while (i < PROFILE.length - 2 && s > PROFILE[i + 1][0]) i++; const [a, p] = PROFILE[i], [b, q] = PROFILE[i + 1]; return lerp(p, q, smooth(a, b, s)); };
  const keel = (s) => .24 * smooth(.2, .32, s) * smooth(.48, .36, s); // breastbone that carries the wing muscles
  const SHOULDER = .305, HIP = .53; // wing and front leg share one shoulder: two stacked shoulder blades
  const bodyGeo = new BufferGeometry();
  {
    const n = (RINGS + 1) * (SIDES + 1), col = [], uv = [], along = [], c = new Color();
    const back = new Color("#9fb3ad"), side = new Color("#272c3c"), belly = new Color("#251735"), ghost = new Color("#e6e0f5");
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) {
      const s = i / RINGS, up = Math.sin(j / SIDES * Math.PI * 2);
      c.copy(side).lerp(back, smooth(.62, 1.02, up)).lerp(belly, smooth(-.2, -.9, up)).lerp(ghost, smooth(.84, .97, s)).multiplyScalar(1 + .22 * Math.sin(s * 71 + up * 3) * Math.sin(s * 29 + j * 1.3) + rnd() * .3);
      col.push(c.r, c.g, c.b); uv.push(s * 12, j / SIDES * 4); along.push(s);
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
    const pos = [], uv = [], idx = [], sewn = [], U = 10, V = 16;
    const patch = (fn, sew = () => 0) => {
      const base = pos.length / 3;
      for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const p = fn(i / U, j / V); pos.push(p.x, p.y, p.z); uv.push(p.x / WING, 1 - (.5 - p.z) / WING); sewn.push(sew(i / U, j / V), j / V); }
      grid(U, V, idx, base);
    };
    for (let f = 0; f <= LAST; f++) patch((u, v) => panel(f, u, v), f === LAST ? (u, v) => smooth(.1, .95, u) * smooth(0, .25, v) : undefined);
    patch((u, v) => v3().lerpVectors(shoulder, wrist, u).addScaledVector(v3(0, 0, -1), .12 * arch(u)).lerp(arm(1 - u), v)); // skin in front of the elbow
    const g = geometry(pos, uv, idx); g.setAttribute("sewn", new BufferAttribute(new Float32Array(sewn), 2)); return g;
  }
  const wingParts = [[wingGeometry(), wingSkin], [taper([P(-.14, -.04), arm(.8), arm(.6), arm(.4), arm(.2), wrist], [.12, .2, .175, .135, .115, .098, .09, .085], 28, 12, 1), wingBone],
    [taper([wrist, P(1.17, -.54), P(1.27, -.74), P(1.44, -.78)], [.085, .07, .04, .002], 14, 9), wingBone]]; // hook at the wrist, curling away from the body
  tips.forEach((_, i) => {
    wingParts.push([taper([0, .25, .5, .75, 1].map((t) => finger(i, t)), [.06, .034, .024, .02, .022], 20, 7, .2), wingRay]);
    const end = finger(i, 1), dir = end.clone().sub(finger(i, .94)).normalize(), hook = v3(-dir.z, 0, dir.x);
    const on = (d, h) => end.clone().addScaledVector(dir, d).addScaledVector(hook, h), k = i ? 1 : .8;
    wingParts.push([taper([on(-.06, 0), on(.12 * k, .025), on(.3 * k, -.02), on(.42 * k, -.16)], [.024, .036, .024, .001], 12, 8, .7), wingClaw]); // long black talon
  });
  const wings = [1, -1].map((side, n) => {
    const own = new Map([wingSkin, wingBone, wingRay, wingClaw].map((make) => [make, make(poses[n])]));
    const g = new Group(); g.matrixAutoUpdate = false; g.userData = { side, pose: poses[n] };
    wingParts.forEach(([geo, make]) => add(g, geo, own.get(make))); dragon.add(g); return g;
  });

  /* ---------- Legs ---------- */

  // Upper limb, lower limb, foot. A front elbow bends back; a hind knee bends forward and its heel sits high, as in a cat. Claws reach forward (+z).
  function legGroup(size, hind) {
    const g = new Group(), shin = new Group(); g.matrixAutoUpdate = shin.matrixAutoUpdate = false; g.add(shin);
    const [knee, ankle, foot] = hind ? [v3(.24, -.3, .24), v3(.31, -.54, -.12), v3(.35, -.64, .08)] : [v3(.3, -.23, -.2), v3(.42, -.42, .16), v3(.44, -.47, .29)];
    const [upper, lower, wrist] = hind ? [[.1, .21, .2, .13, .095], [.095, .11, .075, .055], [.055, .05, .06]] : [[.1, .18, .16, .115, .09], [.09, .112, .085, .06], [.06, .058, .062]];
    const limb = (on, a, b, bulge, radii) => add(on, taper([a, v3().lerpVectors(a, b, .5).add(bulge), b], radii.map((r) => r * size), 16, 12, .8), hide);
    limb(g, v3(-.06, .03, 0), knee, v3(0, .03, 0), upper); limb(shin, knee, ankle, v3(.02, 0, hind ? -.03 : .02), lower); limb(shin, ankle, foot, v3(0, .01, 0), wrist);
    [[knee, .22], [v3().lerpVectors(knee, ankle, .35), .15], [v3().lerpVectors(knee, ankle, .65), .1]].forEach(([q, l]) => // spikes off the joint
      add(shin, taper([q, q.clone().add(v3(l * .35, l * .3, -l * .5)), q.clone().add(v3(l * .45, l * .3, -l * 1.1))], [.045, .028, .001], 8, 6), horn));
    [[-.13, .15], [-.045, .23], [.05, .23], [.14, .15], [-.07, -.1]].forEach(([x, z]) => { // four toes and one behind
      const mid = foot.clone().add(v3(x * .6, .03, z * .5)), end = foot.clone().add(v3(x, -.02, z)), d = Math.sign(z);
      add(shin, taper([foot, mid, end], [.045, .036, .028], 7, 8, .8), hide);
      add(shin, taper([end, end.clone().add(v3(x * .25, .025, .09 * d)), end.clone().add(v3(x * .3, -.07, .17 * d))], [.031, .021, .001], 8, 6), claw);
    });
    g.userData = { shin, knee }; return g;
  }
  const legs = [[SHOULDER - .02, 1, 1.15], [SHOULDER - .02, -1, 1.15], [HIP, 1, 1.12], [HIP, -1, 1.12]].map(([s, side, size]) => {
    const g = legGroup(size, s > .4); Object.assign(g.userData, { s, side, size }); dragon.add(g); return g;
  });

  // Join the shapes that share a material: far fewer draw calls
  function fuse(group) {
    const kinds = new Map();
    [...group.children].forEach((x) => { if (x.isMesh && x.geometry.attributes.color) kinds.set(x.material, [...kinds.get(x.material) || [], x]); });
    kinds.forEach((list, material) => { group.remove(...list); add(group, mergeGeometries(list.map((x) => x.geometry)), material); });
  }
  [head, jaw, ...wings, ...legs, ...legs.map((g) => g.userData.shin)].forEach(fuse);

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
  const FIRE = [[.95, .7, 1], [.55, .16, 1], [.18, .03, .42]], SMOKE = [[.7, .3, 1], [.42, .1, .85], [.14, .03, .32]];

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

  const gaze = v3(); let roll = 0, wring = 0; // where the head points, its tilt against the neck, and the roll along the neck
  function reset() {
    pos.set(-viewW * .56, viewH * .12, -.6); dir.set(1, .15, .1).normalize(); trail = []; spin.set(0, 0, 0); gaze.copy(dir); bank = roll = wring = 0; fresh = true; lap = .6;
    for (let i = 0; i < 160; i++) trail.push({ x: pos.x - i * .06, y: pos.y - i * .012, z: pos.z - i * .006, bank: 0 });
  }

  let lap = .6;
  function chooseGoal(now) {
    const t = time.value;
    if (now < call.until) { goal.copy(toWorld(call.x, call.y, .3)); return; }
    if (pointer.on && now - pointer.at < 2600) { // circle the cursor instead of sitting on it
      goal.copy(toWorld(pointer.x, pointer.y, .2));
      goal.x += Math.cos(t * .9) * 1.25 * S; goal.y += Math.sin(t * .9) * .95 * S; return;
    }
    // Its own route: a figure eight across the screen, sometimes close, sometimes far away. The goal stays a fixed stretch ahead of the nose
    const route = () => { const a = Math.sin(lap), b = Math.sin(lap * 2); goal.set((wide ? a * .34 : b * .2) * viewW, (wide ? b * .18 : a * .3) * viewH, Math.sin(t * .37) * 1.6 - .9); };
    route(); for (let i = 0; i < 200 && goal.distanceTo(pos) < 2.4 * S; i++) { lap += .02; route(); }
  }

  const tmp = v3(), axis = v3(), spin = v3(), BEND = 2.2;
  function steer(dt, now) {
    chooseGoal(now);
    aim.subVectors(goal, pos); const far = aim.length(); aim.normalize();
    for (const [k, size] of [["x", viewW], ["y", viewH]]) aim[k] -= Math.sign(pos[k]) * 2 * smooth(.34, .5, Math.abs(pos[k]) / size); // turns are wide, so it starts them before the edge
    aim.normalize();
    const speed = Math.min((1.9 + far * .5 + rush * 5) * S, 8 * S);
    const angle = Math.acos(clamp(dir.dot(aim), -1, 1)), rate = Math.min(angle * 3, speed / (BEND * S)); // never tighter than the spine can bend
    axis.crossVectors(dir, aim);
    if (axis.lengthSq() < 1e-6) axis.set(0, 0, 1);
    spin.lerp(axis.normalize().multiplyScalar(rate), 1 - Math.exp(-dt * 5));
    const turn = spin.length(); if (turn > 1e-5) dir.applyAxisAngle(axis.copy(spin).divideScalar(turn), turn * dt);
    dir.z = clamp(dir.z, -.5, .5); dir.normalize();
    bank = lerp(bank, clamp(spin.z * .42, -.8, .8), 1 - Math.exp(-dt * 3));
    pos.addScaledVector(dir, speed * dt);
    trail.unshift({ x: pos.x, y: pos.y, z: pos.z, bank });
    // Wings beat faster when it climbs or hurries, and glide in between
    const effort = clamp(.45 + dir.y * .5 + (speed / S - 2) * .16, .12, 1.15);
    beat += dt * (3.6 + effort * 3.6);
    const power = lerp(.2, 1, clamp(effort + .35 * Math.sin(time.value * .6), 0, 1));
    // Wings stop above the legs on the way down, and the one inside a turn tucks in
    poses.forEach((pose, n) => {
      pose.phi.value = .42 + .42 * power * Math.sin(beat); pose.bend.value = -.05 + .3 * power * Math.sin(beat - 1.15);
      const inner = Math.max(0, (n ? 1 : -1) * bank); pose.fold.value = lerp(pose.fold.value, dir.y < -.55 ? .66 : 1 - .25 * inner, 1 - Math.exp(-dt * 3));
    });
  }

  // Joints at equal distances along the path the head took
  const joints = Array.from({ length: RINGS + 1 }, () => ({ p: v3(), f: v3(), x: v3(), y: v3(), bank: 0 }));
  const REF = v3(), upright = (f, lean, face = .8) => REF.set(0, .15 + lean * (1 - Math.abs(f.y)), face); // seen from the side in level flight, from above in a climb
  const basis = new Matrix4(), scaleM = new Matrix4(), twistM = new Matrix4();
  const hip = Math.round(HIP * RINGS), TAIL = 16, tail = Array.from({ length: TAIL + 1 }, () => ({ p: v3(), d: v3() }));
  const back = v3(), rest = v3(), d = v3(), side = v3(), up = v3(), twist = new Quaternion(); let fresh = true;
  // Tail bones: each one follows the bone before it a moment later, and no further than its joint allows. No springs, so it never trembles
  function swingTail(dt) {
    const o = joints[hip], long = LENGTH * S * (1 - HIP) / TAIL;
    back.subVectors(o.p, joints[hip - 14].p).normalize(); side.copy(o.x); up.copy(o.y); tail[0].p.copy(o.p);
    for (let i = 1; i <= TAIL; i++) {
      const b = tail[i], from = tail[i - 1].p, k = i / TAIL;
      rest.copy(back).applyAxisAngle(side, .3 * smooth(.66, .85, k)); // at rest it trails straight, with a curled tip; only turns swing it
      d.copy(fresh ? rest : b.d).lerp(rest, 1 - Math.exp(-dt * lerp(26, 12, k))).normalize();
      const bend = d.angleTo(rest), most = lerp(.07, .26, k);
      if (bend > most) d.lerpVectors(rest, d, most / bend).normalize();
      b.d.copy(d); b.p.copy(from).addScaledVector(d, long);
      twist.setFromUnitVectors(back, d); side.applyQuaternion(twist); up.applyQuaternion(twist); back.copy(d);
    }
    fresh = false;
    back.copy(tail[0].p).multiplyScalar(2).sub(tail[1].p);
    for (let i = hip + 1; i <= RINGS; i++) { // a smooth curve through the bones
      const q = (i - hip) / (RINGS - hip) * TAIL, n = Math.min(Math.floor(q), TAIL - 1), u = q - n, a = n ? tail[n - 1].p : back, b = tail[n].p, c = tail[n + 1].p, e = n + 2 <= TAIL ? tail[n + 2].p : c;
      const bow = (k) => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * u * u * u);
      joints[i].p.set(bow("x"), bow("y"), bow("z"));
    }
  }
  // Which way is up: the chest turns level at a limited speed and the other joints carry its direction along,
  // so no joint can flip over against the next one, however steep the climb
  const chest = Math.round(SHOULDER * RINGS), level = { f: v3(), x: v3() };
  function carry(o, from) {
    twist.setFromUnitVectors(from.f, o.f); o.x.copy(from.x).applyQuaternion(twist).applyAxisAngle(o.f, (from.bank || 0) - (o.bank || 0));
    o.x.addScaledVector(o.f, -o.x.dot(o.f)).normalize(); o.y.crossVectors(o.f, o.x);
  }
  // Angle about f from side vector x to level. It fades out when f points the same way as "up", where level has no meaning
  const tilt = (f, x) => { side.crossVectors(REF.normalize(), f); const clear = side.length(); return Math.atan2(tmp.crossVectors(x, side).dot(f), x.dot(side)) * smooth(.05, .35, clear); };
  function frames(dt) {
    joints.forEach((o, i) => o.f.subVectors(joints[Math.max(i - 1, 0)].p, joints[Math.min(i + 1, RINGS)].p).normalize());
    const o = joints[chest]; upright(o.f, .85);
    if (fresh) level.x.crossVectors(REF, o.f).normalize(); else level.x.applyQuaternion(twist.setFromUnitVectors(level.f, o.f));
    level.x.applyAxisAngle(o.f, clamp(tilt(o.f, level.x) * (1 - Math.exp(-dt * 10)), -5 * dt, 5 * dt)); level.f.copy(o.f);
    o.x.copy(level.x).applyAxisAngle(o.f, -o.bank); o.y.crossVectors(o.f, o.x);
    for (let i = chest - 1; i >= 0; i--) carry(joints[i], joints[i + 1]);
    for (let i = chest + 1; i <= hip; i++) carry(joints[i], joints[i - 1]);
  }
  // The whole neck cranes toward what the dragon looks at, a little at every joint, and never past what a neck can do
  const NECK = Math.round(.27 * RINGS), REACH = 1.15, watch = v3(), crane = v3();
  function bendNeck(dt) {
    const f = joints[1].f, t = time.value, away = joints[NECK].f.angleTo(aim);
    watch.copy(joints[NECK].f).lerp(aim, away > .01 ? Math.min(1, REACH / away) : 0); // stays inside a cone in front of the chest
    watch.addScaledVector(joints[NECK].y, .13 * Math.sin(t * .9)).addScaledVector(joints[NECK].x, .16 * Math.sin(t * .63)).normalize(); // looks around a little
    const bend = f.angleTo(watch); axis.crossVectors(f, watch);
    if (axis.lengthSq() > 1e-8) axis.normalize().multiplyScalar(Math.min(bend, .85)); else axis.set(0, 0, 0);
    if (fresh) crane.copy(axis); else crane.lerp(axis, 1 - Math.exp(-dt * 3.5));
    const most = crane.length(); if (most < 1e-4) return;
    axis.copy(crane).divideScalar(most); back.copy(joints[NECK].p);
    for (let i = NECK - 1; i >= 0; i--) {
      d.subVectors(joints[i].p, back); back.copy(joints[i].p); // the bone as it was, turned a bit more than the one before it
      joints[i].p.copy(joints[i + 1].p).add(d.applyAxisAngle(axis, most * smooth(NECK, 3, i)));
    }
  }
  function rollNeck(dt) { // in a loop the neck rolls the head upright before the chest gets there, shared over all its joints
    const o = joints[1]; upright(o.f, .85);
    wring += clamp((clamp(tilt(o.f, o.x), -1.3, 1.3) - wring) * (1 - Math.exp(-dt * 5)), -3 * dt, 3 * dt);
    for (let i = 0; i < NECK; i++) { const o = joints[i]; o.x.applyAxisAngle(o.f, wring * smooth(NECK, 3, i)); o.y.crossVectors(o.f, o.x); }
  }
  function layBody(dt) {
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
    frames(dt);
    // The trunk rises and falls with the wingbeat, and the neck arches
    joints.forEach((o, i) => {
      const s = i / RINGS;
      o.p.addScaledVector(o.y, (-Math.sin(beat - s * 2.5) * .06 * smooth(.4, .28, s) + (s < .3 ? .4 * Math.sin(Math.PI * s / .3) ** 2 : 0)) * S);
    });
    frames(0); bendNeck(dt); frames(0); rollNeck(dt); swingTail(dt);
    for (let i = hip; i <= RINGS; i++) { // carry the hip's direction down the tail so it never twists
      const o = joints[i], a = joints[i - 1]; o.f.subVectors(a.p, joints[Math.min(i + 1, RINGS)].p).normalize();
      if (i > hip) { twist.setFromUnitVectors(a.f, o.f); o.x.copy(a.x).applyQuaternion(twist); o.x.addScaledVector(o.f, -o.x.dot(o.f)).normalize(); o.y.crossVectors(o.f, o.x); }
    }

    const vp = bodyGeo.attributes.position.array, vn = bodyGeo.attributes.normal.array; let n = 0;
    joints.forEach((o, i) => {
      const s = i / RINGS, r = girth(s) * S, w = r * .95, h = r * 1.06, deep = keel(s);
      for (let j = 0; j <= SIDES; j++, n += 3) {
        const q = j / SIDES * Math.PI * 2, c = Math.cos(q), u = Math.sin(q), ridge = u > .9 ? 1.1 : u < 0 ? 1 - u * deep : 1;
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
  function dress(dt) {
    const at = (s) => joints[Math.round(s * RINGS)];
    // The skull finishes the look on its own joint: a small nod or turn, and a small tilt to stay level. It cannot spin
    const o = joints[1], bend = o.f.angleTo(watch), h = { p: o.p.clone(), f: look, x: v3(), y: v3() };
    gaze.lerp(tmp.copy(o.f).lerp(watch, bend > .01 ? Math.min(1, .35 / bend) : 0), 1 - Math.exp(-dt * 6)).normalize();
    const nod = o.f.angleTo(gaze); if (nod > .4) gaze.lerpVectors(o.f, tmp.copy(gaze), .4 / nod).normalize();
    look.copy(gaze); carry(h, { f: o.f, x: o.x }); upright(h.f, 1.9, .35);
    roll = lerp(roll, clamp(tilt(h.f, h.x), -.45, .45), 1 - Math.exp(-dt * 3)); h.x.applyAxisAngle(h.f, roll); h.y.crossVectors(h.f, h.x);
    place(head.matrix, h, 0, -.13 * S, .14 * S, S * 1.22);
    jaw.rotation.x = .46 + .08 * Math.sin(time.value * 1.4) + Math.min(blaze, 1) * .35;
    mouth.copy(h.p).addScaledVector(h.f, 1.02 * S).addScaledVector(h.y, -.3 * S);
    flame.position.copy(mouth);
    wings.forEach((g) => { place(g.matrix, at(SHOULDER + .012), g.userData.side * girth(SHOULDER) * .62 * S, girth(SHOULDER) * .52 * S, 0, g.userData.side * S * 1.2, S * 1.2); });
    wings.forEach((g) => { // sew the inner edge to the flank, wherever the trunk bends
      twistM.copy(g.matrix).invert();
      g.userData.pose.seam.value.forEach((q, i) => { const k = i / (SEAM - 1), s = SHOULDER + .012 + k * 1.7 * 1.2 / LENGTH, j = at(s); q.copy(j.p).addScaledVector(j.x, g.userData.side * girth(s) * lerp(.62, .84, k) * S).addScaledVector(j.y, girth(s) * lerp(.52, .4, k) * S).applyMatrix4(twistM); });
      const lift = g.userData.pose.lift.value; // bend the wing along the spine, with room above the hips for the legs and spikes
      lift.forEach((_, i) => { const k = i / (SEAM - 1) * CHORD; lift[i] = clamp(tmp.copy(at(SHOULDER + .012 + k * 1.2 / LENGTH).p).applyMatrix4(twistM).y + girth(SHOULDER) * .52 / 1.2, -1, 1) + .2 * smooth(.4, 1.2, k) + .16 * smooth(1.4, 2.2, k); });
    });
    legs.forEach((g) => {
      const { s, side, size } = g.userData, j = at(s), swing = Math.sin(beat - s * 5) * .02 * S;
      place(g.matrix, j, side * girth(s) * (s === HIP ? .4 : .55) * S, -girth(s) * .55 * S + swing, 0, side * S * size, S * size);
      const { shin, knee } = g.userData; // hip and knee swing after the wingbeat
      g.matrix.multiply(basis.makeRotationX(.09 * Math.sin(beat - s * 5 - .5)));
      shin.matrix.makeRotationX(.15 * Math.sin(beat - s * 5 - 1.4)).setPosition(knee).multiply(basis.makeTranslation(-knee.x, -knee.y, -knee.z));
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
    if (Math.random() < 55 * dt && sparks.length < SPARKS) { // violet smoke curling off the neck
      const j = joints[Math.floor(Math.random() * RINGS * .22)].p, r = () => (Math.random() - .5) * .3 * S;
      sparks.push({ x: j.x + r(), y: j.y + r(), z: j.z + r(), vx: r(), vy: .2 * S, vz: r(), age: 0, life: .9 + Math.random(), size: .2 + Math.random() * .34, hot: false });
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
      const ramp = p.hot ? FIRE : SMOKE, k = p.age * 2, a = ramp[Math.min(Math.floor(k), 1)], b = ramp[Math.min(Math.floor(k), 1) + 1], q = k % 1;
      const fade = (1 - p.age) * (p.hot ? .24 : .4);
      fPos.setXYZ(i, p.x, p.y, p.z);
      fCol.setXYZW(i, lerp(a[0], b[0], q) * fade, lerp(a[1], b[1], q) * fade, lerp(a[2], b[2], q) * fade, p.size * (.45 + p.age * 1.5));
    }
    fPos.needsUpdate = fCol.needsUpdate = true;
    flame.color.set(hot ? "#b04dff" : "#9a4dff"); flame.intensity = hot ? 26 * S : (4 + Math.sin(time.value * 9)) * S;
    heat.value = 1 + Math.min(blaze, 1) * 1.6;
  }

  function step(dt, now) {
    time.value += dt; blaze = Math.max(0, blaze - dt); rush = Math.max(0, rush - dt * 1.6);
    // Scrolling moves the page past the dragon; it gets carried along, then hurries back
    const moved = clamp(window.scrollY - lastScroll, -160, 160); lastScroll = window.scrollY;
    if (moved && !still) {
      const shift = (y) => { pos.y += y; for (const p of trail) p.y += y; }; shift(moved / H * viewH * .55);
      const out = clamp(pos.y, -viewH * .95, viewH * .95) - pos.y; if (out) shift(out);
      rush = Math.min(1, rush + Math.abs(moved) / 260);
    }
    steer(dt, now); layBody(dt); dress(dt); burn(dt);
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
  const on = document.documentElement.dataset.motion !== "off"; // main.js has set this by now
  window.dragon.setMoving(on);
  if (!on && window.cave) window.cave.setMoving(false); // light the still cave where the dragon stands
}

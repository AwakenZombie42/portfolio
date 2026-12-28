// The road, the map around it and the bike. main.js tells it how far along the page you are.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const { sin, cos, min, max, abs, PI } = Math;
const mix = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const SKY = '#eef0ef', ROAD = 3.8;

// The road runs along x and winds in z. The shaders use the same formula.
const bend = (x) => 22 * sin(x * .011) + 9 * sin(x * .029 + 1.3);
const slope = (x) => .242 * cos(x * .011) + .261 * cos(x * .029 + 1.3);
const curve = (x) => -.00266 * sin(x * .011) - .00757 * sin(x * .029 + 1.3);
const GLSL = `
  float bend(float x) { return 22. * sin(x * .011) + 9. * sin(x * .029 + 1.3); }
  float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float land(vec2 p) { float d = abs(p.y - bend(p.x));
    return smoothstep(6., 85., d) * (noise(p * .021) * 26. + noise(p * .055 + 7.) * 8. + noise(p * .13) * 1.6) - .06; }
  uniform vec3 uSky; uniform vec3 uEye;
  vec3 haze(vec3 c, vec3 p) { return mix(c, uSky, smoothstep(45., 190., distance(p, uEye))); }`;

// Camera positions around the bike: forward, up, right. The page moves from one to the next.
const SHOTS = {
  start: [[2.75, .95, 3.0], [0, .55, 0]],
  work: [[.3, .7, 5.2], [-.12, .55, 0]],
  projects: [[-4.4, 1.75, 1.5], [2.5, .7, 0]],
  services: [[-3.2, .6, 2.9], [-.1, .52, 0]],
  certifications: [[-.62, 1.5, .02], [1.5, .72, 0]],
  experience: [[-9, 8.5, 9], [5, 0, 0]],
  offclock: [[3.3, .42, 1.15], [0, .6, 0]],
  contact: [[2.5, 1.25, 3.3], [0, .55, 0]],
  ride: [[-4.7, 1.95, 0], [5, .8, 0]],
};

export async function createRide(canvas, { signs, skills, calm, onSkill }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene(); renderer.setClearColor(SKY);
  const camera = new THREE.PerspectiveCamera(34, 1, .04, 260);

  // Reflections: a bright overcast sky with two long soft boxes
  const studio = new THREE.Scene(); studio.background = new THREE.Color('#8d9290');
  const box = (power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff').multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  };
  box(7, 12, 3, 0, 7, 1.5); box(4.5, 9, 1.4, 1, 2.6, 8); box(4.5, 9, 1.4, 1, 2.6, -8); box(4, 3, 3, 9, 3, 0); box(.25, 30, 30, 0, -6, 0);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(studio, .02).texture; pmrem.dispose();
  const sun = new THREE.DirectionalLight('#fffaf0', 2.6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.blurSamples = 14; sun.shadow.bias = -.0004;
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: .5, far: 9 });
  scene.add(sun, sun.target);

  // Map
  const shared = { uSky: { value: new THREE.Color(SKY).convertLinearToSRGB() }, uEye: { value: new THREE.Vector3() }, uAccent: { value: new THREE.Color() },
    uBike: { value: new THREE.Vector3() }, uPulse: { value: new THREE.Vector4(0, 0, 999, 0) } };
  const ground = new THREE.PlaneGeometry(440, 400, 220, 200); ground.rotateX(-PI / 2);
  const map = new THREE.Mesh(ground, new THREE.ShaderMaterial({ uniforms: shared,
    vertexShader: `${GLSL} varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); p.y = land(p.xz); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `${GLSL} varying vec3 vP; uniform vec3 uAccent, uBike; uniform vec4 uPulse;
      float line(float h, float step, float w) { float k = h / step, d = abs(fract(k - .5) - .5) / max(fwidth(k), 1e-5); return 1. - smoothstep(w - .5, w + .7, d); }
      void main() {
        vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (n.y < 0.) n = -n;
        float light = dot(n, normalize(vec3(-.4, .8, .45)));
        vec3 c = mix(vec3(.80, .815, .81), vec3(.925, .933, .928), smoothstep(.35, .95, light));
        float far = smoothstep(150., 60., distance(vP, uEye)), on = step(.02, vP.y);
        float ink = max(line(vP.y, 1.2, .5) * .5 * far, line(vP.y, 6., .9)) * on;
        float near = smoothstep(34., 6., distance(vP.xz, uBike.xz));
        float ring = distance(vP.xz, uPulse.xy) - uPulse.z; near = max(near, smoothstep(-16., 0., ring) * smoothstep(2., 0., ring) * uPulse.w);
        c = mix(c, mix(vec3(.52, .54, .535), uAccent, near), ink * mix(.75, 1., near));
        gl_FragColor = vec4(haze(c, vP), 1.); }` }));
  map.frustumCulled = false; scene.add(map);

  // Road
  const strip = new THREE.PlaneGeometry(1, 2, 420, 1);
  const road = new THREE.Mesh(strip, new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide,
    vertexShader: `${GLSL} varying vec3 vP; varying float vU; void main() { float x = modelMatrix[3].x + position.x * 420.; vU = position.y * ${ROAD.toFixed(1)};
      float k = .242 * cos(x * .011) + .261 * cos(x * .029 + 1.3); vec2 q = vec2(-k, 1.) / sqrt(1. + k * k);
      vP = vec3(x + q.x * vU, 0., bend(x) + q.y * vU); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragmentShader: `${GLSL} varying vec3 vP; varying float vU; void main() {
      float grain = noise(vP.xz * 46.) * .5 + noise(vP.xz * 3.) * .5, fade = smoothstep(60., 8., distance(vP, uEye));
      vec3 c = vec3(.335, .345, .345) + (grain - .5) * .07 * fade;
      float aa = fwidth(vU), edge = smoothstep(.07 + aa, .07, abs(abs(vU) - 3.45)), dash = smoothstep(.06 + aa, .06, abs(vU)) * step(fract(vP.x / 9.), .42);
      c = mix(c, vec3(.95), max(edge, dash) * .92); gl_FragColor = vec4(haze(c, vP), 1.); }` }));
  road.frustumCulled = false; scene.add(road);

  // Marker posts give a sense of speed
  const POSTS = 46, posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, .85, .1), new THREE.MeshStandardMaterial({ color: '#fbfbfa', roughness: .6 }), POSTS);
  const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(.104, .16, .104), new THREE.MeshStandardMaterial({ color: '#17191a', roughness: .5 }), POSTS);
  posts.frustumCulled = caps.frustumCulled = false; scene.add(posts, caps);
  scene.fog = new THREE.Fog(SKY, 45, 190);

  await document.fonts.load('800 60px Overpass');
  const label = (text, w, h, size, ink, paper) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = paper; g.beginPath(); g.roundRect(0, 0, w, h, h * .12); g.fill();
    if (h > 200) { g.strokeStyle = ink; g.lineWidth = 8; g.beginPath(); g.roundRect(16, 16, w - 32, h - 32, h * .08); g.stroke(); }
    g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'center'; let s = size;
    do g.font = `800 ${s--}px Overpass, sans-serif`; while (g.measureText(text).width > w * .84);
    g.fillText(text, w / 2, h * .55);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const place = (o, x, side) => { const a = Math.atan(slope(x)); o.position.set(x - sin(a) * side, 0, bend(x) + cos(a) * side); o.rotation.y = -a; };

  // Road signs, one for each part of the page
  const steel = new THREE.MeshStandardMaterial({ color: '#8d9291', metalness: .8, roughness: .45 }), dark = new THREE.MeshStandardMaterial({ color: '#17191a', roughness: .6 });
  const signObjects = signs.map(({ name }) => {
    const g = new THREE.Group(), board = new THREE.Mesh(new THREE.BoxGeometry(.08, 1.5, 4.8), [dark, new THREE.MeshStandardMaterial({ map: label(name, 1024, 320, 170, '#ffffff', '#17191a'), roughness: .55 }), dark, dark, dark, dark]);
    board.position.y = 3.1; g.add(board);
    for (const z of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.8, 12), steel); p.position.set(.1, 1.9, z); g.add(p); }
    scene.add(g); return g;
  });
  // Skills to ride through
  const gold = new THREE.MeshStandardMaterial({ metalness: .9, roughness: .25 }), hoop = new THREE.TorusGeometry(.8, .055, 14, 64); hoop.rotateY(PI / 2);
  const tokens = skills.map((name, i) => {
    const g = new THREE.Group(), ring = new THREE.Mesh(hoop, gold), tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(name, 512, 128, 84, '#17191a', '#ffffff'), transparent: true }));
    ring.position.y = 1.0; tag.position.y = 2.2; tag.scale.set(1.7, .425, 1); g.add(ring, tag); scene.add(g);
    return { g, tag, name, side: [-1.7, 1.5, 0, 2, -2.1][i % 5], got: false, pop: 0 };
  });

  // Bike
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene: model } = await loader.loadAsync('models/bike.glb?v=2');
  const bike = new THREE.Group(), body = new THREE.Group(); bike.add(body); scene.add(bike);
  body.add(model); model.position.x = -.69;
  const materials = {};
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; materials[o.material.name] = o.material; } });
  for (const [n, m] of Object.entries(materials)) {
    if (n === 'Clear lens') { m.transparent = true; m.opacity = .15; }
    if (/black|rubber|leather|plastic|hose|paint/i.test(n) && !/Paint/.test(n)) m.color.lerp(new THREE.Color('#2a2c2d'), .22);
  }
  const paints = [materials['Paint matte'], materials['Paint gloss']].filter(Boolean), tail = materials['Tail light'], lamp = materials['Light guide'];
  if (tail) tail.emissive.set('#ff1a0a'); if (lamp) lamp.emissive.set('#fff6df');
  const pivot = (name, x, y, z = 0) => {
    const o = model.getObjectByName(name), p = new THREE.Group(); p.position.set(x, y, z); o.parent.add(p); p.add(o); o.position.sub(p.position); return p;
  };
  const front = pivot('wheelF', 1.377, .293), rear = pivot('wheelR', 0, .306), stand = pivot('stand', .62, .3, -.1), needle = pivot('needle', 1.134, .989, -.026);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: .42 })); floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);
  const blob = document.createElement('canvas'); blob.width = blob.height = 128; { const g = blob.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .75), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false })); contact.rotation.x = -PI / 2; contact.position.y = .012; bike.add(contact);

  // s is metres along the road, y is the camera stage from the page
  const at = { s: 0, v: 0, lane: 0, lean: 0, yaw: 0, tip: 0, ride: 0, from: 'start', to: 'start', mix: 0, roll: 0, brake: 0, shiftX: 0, shiftY: 0 };
  const want = { s: 0, lane: 0, yaw: 0, tip: 0, ride: 0, lamp: 0 };
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  let w = 1, h = 1, wide = true, frame = 0, last = 0, fresh = true, trip = 0, pulse = 0;

  const shot = (name, k, out) => out.fromArray(SHOTS[name][k]);
  function pose(dt) {
    const x = at.s, a = Math.atan(slope(x)), c = cos(a), n = sin(a);
    const wx = x - n * at.lane, wz = bend(x) + c * at.lane;
    const parked = smooth(1.2, 0, x) * smooth(.6, 0, abs(at.v));
    bike.position.set(wx, 0, wz); bike.rotation.set(0, -a - at.steer * .5, 0);
    body.rotation.x = at.lean; stand.rotation.z = mix(-1.5, 0, parked);
    front.rotation.z = -trip / .293; rear.rotation.z = -trip / .306;
    needle.quaternion.setFromAxisAngle(a3.set(-.6, .8, 0), -min(abs(at.v) * 3.6, 180) / 180 * 3.9);
    if (tail) tail.emissiveIntensity = .4 + at.brake * 5; if (lamp) lamp.emissiveIntensity = want.lamp * 2.2;
    floor.position.set(wx, .008, wz); sun.target.position.set(wx, .4, wz); sun.position.set(wx - 1.6, 4.6, wz + 1.9); sun.target.updateMatrixWorld();

    // camera
    const put = (k, out) => { shot(at.from, k, a3).lerp(shot(at.to, k, b3), at.mix); return out.copy(a3).lerp(shot('ride', k, b3), at.ride); };
    put(0, eye); put(1, aim);
    if (!wide) eye.sub(aim).multiplyScalar(mix(1.34, 1.1, at.ride)).add(aim);
    eye.applyAxisAngle(UP, at.yaw); eye.y = max(.18, eye.y + at.tip);
    const turn = (v) => { const f = v.x, r = v.z; v.x = wx + f * c - r * n; v.z = wz + f * n + r * c; };
    turn(eye); turn(aim);
    camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(aim); camera.rotateZ(-at.lean * .22 * at.ride);
    camera.fov = mix(wide ? 34 : 40, 56, at.ride) + min(abs(at.v) * .16, 9);
    const sx = mix(wide ? -.2 : 0, 0, at.ride), sy = mix(wide ? 0 : .2, wide ? .04 : .08, at.ride);
    camera.setViewOffset(w, h, sx * w, sy * h, w, h);

    shared.uEye.value.copy(eye); shared.uBike.value.set(wx, 0, wz);
    map.position.set(Math.round(x / 2) * 2 + 60, 0, Math.round(wz / 2) * 2); road.position.x = Math.round(x) + 90;
    const first = Math.floor(x / 14) - 3;
    for (let i = 0; i < POSTS; i++) {
      const px = (first + (i >> 1)) * 14, side = i % 2 ? 4.7 : -4.7, sl = Math.atan(slope(px));
      const up = side > 0 && abs(px - x) < 12 ? at.ride : 1; // posts next to the camera stay down until you ride
      M.makeTranslation(px - sin(sl) * side, .42 - (1 - up) * 1.2, bend(px) + cos(sl) * side); posts.setMatrixAt(i, M); M.elements[13] += .28; caps.setMatrixAt(i, M);
    }
    posts.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
    for (const t of tokens) {
      const show = abs(t.x - x) < 14 ? at.ride : 1; // rings near the bike would block the view while you read
      t.g.visible = t.pop < 1 && show > .01; const k = (1 + t.pop * 1.4) * max(show, .01); t.g.scale.setScalar(k); t.tag.material.opacity = 1 - t.pop;
    }
    if (pulse > 0) shared.uPulse.value.set(shared.uPulse.value.x, shared.uPulse.value.y, (1 - pulse) * 120, pulse);
    else shared.uPulse.value.w = 0;
  }

  function step(t) {
    frame = 0; const dt = min((t - last) / 1000, .05) || .016; last = t;
    const before = at.s, ease = (k, r) => { at[k] += (want[k] - at[k]) * (1 - Math.exp(-dt * r)); };
    if (calm || fresh) at.s = want.s; else ease('s', want.ride ? 14 : 5);
    const v = fresh || calm && !want.ride ? 0 : (at.s - before) / dt; trip += at.s - before;
    const slowing = (abs(at.v) - abs(v)) / dt; at.brake = mix(at.brake, slowing > 6 && abs(v) > .5 ? 1 : 0, 1 - Math.exp(-dt * 9));
    at.v = mix(at.v, v, 1 - Math.exp(-dt * 10)); if (abs(at.v) < .02) at.v = 0;
    const lane0 = at.lane; ease('lane', 4.5); ease('yaw', 7); ease('tip', 7); at.ride += clamp(want.ride - at.ride, -dt * 1.6, dt * 1.6);
    const push = (at.lane - lane0) / dt, sp = min(abs(at.v), 47); at.steer = calm ? 0 : clamp(push / max(sp, 6), -.35, .35);
    const lean = calm ? 0 : clamp(Math.atan(sp * sp * curve(at.s) / 9.81) * .8 + push * .085 * min(1, sp / 6), -.75, .75);
    at.lean += (lean - at.lean) * (1 - Math.exp(-dt * 6));
    let popping = false;
    for (const k of tokens) {
      if (want.ride && !k.got && before < k.x && at.s >= k.x && at.s - before < 25 && abs(at.lane - k.side) < 1.05) { k.got = true; onSkill(k.name, tokens.filter((q) => q.got).length); }
      if (k.got && k.pop < 1) { k.pop = min(1, k.pop + dt * 2.6); popping = true; }
    }
    if (pulse > 0) pulse = max(0, pulse - dt * .55);
    pose(dt); renderer.render(scene, camera);
    const busy = popping || pulse > 0 || abs(at.s - want.s) > .002 || abs(at.v) > .02 || abs(at.lane - want.lane) > .002 || abs(at.yaw - want.yaw) > .001 || abs(at.tip - want.tip) > .001 || at.ride !== want.ride || abs(at.lean) > .002 && at.v === 0 || at.brake > .02;
    fresh = false; api.onframe?.(at); if (busy || want.ride) ask();
  }
  const ask = () => { if (!frame && !document.hidden) { if (performance.now() - last > 120) last = performance.now() - 16; frame = requestAnimationFrame(step); } };
  document.addEventListener('visibilitychange', ask);

  const api = {
    set(values) { Object.assign(want, values); ask(); },
    stage(from, to, k) { at.from = from; at.to = to; at.mix = smooth(0, 1, k); ask(); },
    layout(places, length) { signObjects.forEach((g, i) => place(g, places[i], 7.2)); tokens.forEach((t, i) => { t.x = 26 + (length - 60) * (i / tokens.length); place(t.g, t.x, t.side); }); ask(); },
    paint(color, accent) { paints.forEach((m) => m.color.set(color)); gold.color.set(accent); shared.uAccent.value.set(accent).convertLinearToSRGB(); ask(); },
    ping() { if (calm) return; pulse = 1; shared.uPulse.value.set(bike.position.x, bike.position.z, 0, 1); ask(); },
    again() { tokens.forEach((t) => { t.got = false; t.pop = 0; }); ask(); },
    jump(s) { want.s = s; fresh = true; ask(); },
    resize() {
      w = canvas.clientWidth; h = canvas.clientHeight; wide = w > 900; renderer.setPixelRatio(min(devicePixelRatio, 1.75)); renderer.setSize(w, h, false);
      camera.aspect = w / h; pose(0); renderer.render(scene, camera); ask();
    },
    at,
  };
  at.steer = 0;
  return api;
}

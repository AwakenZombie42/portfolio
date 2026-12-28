// The camera lens in the hero. It draws only while something is changing.
import * as THREE from 'three';

const { PI, sin, cos, min, max } = Math;
const mix = THREE.MathUtils.lerp;
const AMBER = '#f2a53d', BLADES = 9, WIDE = .43;

export function createLens(canvas, moving) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, .1, 40);

  // Photo studio: soft boxes that only show up as reflections
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#3b4745');
  const box = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  };
  box('#ffffff', 9, 5, 2.2, -2, 6, 3);
  box('#ffffff', 6, 1.1, 5, -6, 1.5, 3);
  box('#e6f4f1', 4, 1.6, 5, 6, 1, 1.5);
  box('#ffffff', 5, 2.4, 1.6, 2.4, 3.4, 7);
  box('#cfe6e2', 1.2, 14, 14, 0, -6, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, .015).texture;
  pmrem.dispose();

  const key = new THREE.DirectionalLight('#ffffff', 2.4);
  key.position.set(-3.2, 5.5, 3.6); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 9; key.shadow.blurSamples = 20; key.shadow.bias = -.0002;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 14 });
  scene.add(key);

  const metal = (color, roughness, metalness = .85, more) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...more });
  const black = metal('#39423f', .46, .7, { clearcoat: .35, clearcoatRoughness: .45 });
  const rubber = metal('#262d2b', .66, .1);
  const matt = metal('#080b0b', .85, .1, { side: THREE.DoubleSide, envMapIntensity: .5 });
  const steel = metal('#c9d2d0', .26, 1);

  const lens = new THREE.Group(), focusRing = new THREE.Group(), nose = new THREE.Group();
  scene.add(lens); lens.add(focusRing, nose);
  const put = (parent, geometry, material, shadow = true) => {
    const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m;
  };
  // [radius, position along the lens]; each corner is cut so that it catches light
  const turned = (points, material, parent = lens) => {
    const cut = [];
    points.forEach((p, i) => {
      if (!i || i === points.length - 1) return cut.push(new THREE.Vector2(...p));
      for (const q of [points[i - 1], points[i + 1]]) {
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = min(.018, d / 3) / d;
        cut.push(new THREE.Vector2(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k));
      }
    });
    const g = new THREE.LatheGeometry(cut, 160).toNonIndexed(); g.rotateX(PI / 2); g.computeVertexNormals();
    // smooth around the axis, crisp along it
    const n = g.attributes.normal, p = g.attributes.position;
    for (let t = 0; t < p.count; t += 3) {
      let r = 0, z = 0;
      for (let j = t; j < t + 3; j++) { const l = Math.hypot(p.getX(j), p.getY(j)) || 1; r += (n.getX(j) * p.getX(j) + n.getY(j) * p.getY(j)) / l; z += n.getZ(j); }
      const l = Math.hypot(r, z) || 1;
      for (let j = t; j < t + 3; j++) { const q = Math.hypot(p.getX(j), p.getY(j)) || 1; n.setXYZ(j, p.getX(j) / q * r / l, p.getY(j) / q * r / l, z / l); }
    }
    return put(parent, g, material);
  };
  const gear = (radius, teeth, depth, z0, z1, material, parent) => {
    const shape = new THREE.Shape();
    for (let i = 0; i < teeth; i++) for (const [at, r] of [[0, radius - depth], [.18, radius], [.62, radius], [.8, radius - depth]]) {
      const a = (i + at) / teeth * 2 * PI; shape[i || at ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r);
    }
    shape.holes.push(new THREE.Path().absarc(0, 0, radius - .12, 0, 2 * PI));
    const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0 - .024, bevelSize: .01, bevelThickness: .012, bevelSegments: 2, curveSegments: 90 });
    g.translate(0, 0, z0 + .012); return put(parent, g, material);
  };
  const print = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const FONT = '600 %px Archivo, sans-serif';

  // Body
  turned([[.6, -1.36], [.76, -1.36], [.76, -1.18], [.86, -1.18]], steel);
  turned([[.7, -1.2], [.88, -1.2], [.9, -1.02], [1, -.86], [1, -.6], [.97, -.6], [.97, -.54], [1, -.54], [1, -.46], [.9, -.46]], black);
  turned([[.9, .52], [1, .52], [1, .6], [.95, .6]], black);
  turned([[.9, .488], [1.012, .488], [1.012, .52], [.9, .52]], metal(AMBER, .3, .9));
  // Focus ring, with its distance scale
  turned([[.9, -.45], [1.0, -.45], [1.0, .06], [.9, .06]], black, focusRing);
  gear(1.06, 84, .035, .06, .48, rubber, focusRing);
  const scale = print(2048, 134, (c, w, h) => {
    c.fillStyle = '#e9efee'; c.textAlign = 'center'; c.textBaseline = 'middle';
    ['0.3', '0.5', '0.7', '1', '1.5', '3', '5', '10', '\u221e'].forEach((t, i) => {
      for (const turn of [0, w / 2]) {
        const x = turn + 70 + i * 108;
        c.font = FONT.replace('%', t === '\u221e' ? 74 : 50); c.fillText(t, x, 46); c.fillRect(x - 2, 92, 4, 24);
      }
    });
  });
  const band = new THREE.CylinderGeometry(1.002, 1.002, .4, 160, 1, true); band.rotateX(PI / 2);
  const bandMesh = put(focusRing, band, new THREE.MeshStandardMaterial({ map: scale, transparent: true, roughness: .6 }), false); bandMesh.position.z = -.22;
  // The mark that the scale is read against
  const mark = put(lens, new THREE.BoxGeometry(.022, .012, .07), new THREE.MeshStandardMaterial({ color: AMBER, roughness: .4 }), false);
  mark.position.set(0, 1.002, -.5);

  // Front barrel: slides out when it focuses close
  turned([[.86, .3], [.93, .3], [.93, 1.0], [.9, 1.03], [.86, 1.03], [.845, .985]], black, nose);
  const face = new THREE.RingGeometry(.615, .85, 160, 1);
  for (let i = 0, p = face.attributes.position; i < p.count; i++) p.setZ(i, mix(.9, .985, (Math.hypot(p.getX(i), p.getY(i)) - .615) / .235));
  face.computeVertexNormals();
  put(nose, face, metal('#ffffff', .55, .3, { map: print(2048, 2048, (c, w) => {
    c.fillStyle = '#101514'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); c.fillStyle = '#e9efee'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = FONT.replace('%', 92);
    const text = 'ZAID SHAIKH    COMPUTER ENGINEERING    THANE, INDIA    ', R = w / 2 * .86;
    const total = c.measureText(text).width, k = 2 * PI / total;
    let at = 0; c.save(); c.rotate(-1.15);
    for (const ch of text) { const cw = c.measureText(ch).width; c.save(); c.rotate((at + cw / 2) * k); c.fillText(ch, 0, -R); c.restore(); at += cw; }
    c.restore();
  }) }));
  // Stepped baffles inside, so that the glass has depth behind it
  turned([[.86, .93], [.615, .9], [.605, .8], [.58, .8], [.58, .7], [.555, .7], [.555, .6], [.53, .6], [.53, .5], [.85, .5]], matt, nose);

  // Iris: blades overlap like the real ones, each tilted over the next
  const iris = new THREE.Group(), blades = []; lens.add(iris); iris.position.z = .4;
  const leaf = new THREE.Shape(); leaf.moveTo(0, -.5); leaf.quadraticCurveTo(.05, 0, 0, .5); leaf.lineTo(.4, .42); leaf.quadraticCurveTo(.5, 0, .4, -.42);
  const leafGeometry = new THREE.ShapeGeometry(leaf, 24), leafMetal = metal('#4a5553', .38, .9, { side: THREE.DoubleSide });
  for (let i = 0; i < BLADES; i++) {
    const arm = new THREE.Group(); arm.rotation.z = i / BLADES * 2 * PI; iris.add(arm);
    const b = new THREE.Mesh(leafGeometry, leafMetal); b.rotation.x = .035; arm.add(b); blades.push(b);
  }
  // What the light looks like through the back of the lens
  const through = new THREE.MeshBasicMaterial({ map: print(256, 256, (c, w) => {
    const g = c.createRadialGradient(w * .5, w * .44, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, '#fff'); g.addColorStop(.38, '#d5ebe7'); g.addColorStop(.7, '#4b9a8f'); g.addColorStop(1, '#0a2a26'); c.fillStyle = g; c.fillRect(0, 0, w, w);
  }) });
  put(lens, new THREE.CircleGeometry(.62, 64), through, false).position.z = .2;

  // Glass is added on top of what is behind it: only its reflections and coating show
  const glass = (r, bulge, z, tint, film, power, parent) => {
    const R = (r * r + bulge * bulge) / (2 * Math.abs(bulge)), g = new THREE.SphereGeometry(R, 96, 48, 0, 2 * PI, 0, Math.asin(r / R));
    g.rotateX(PI / 2); g.translate(0, 0, -R + Math.abs(bulge)); if (bulge < 0) g.scale(1, 1, -1);
    const m = new THREE.MeshPhysicalMaterial({ color: '#000', roughness: .02, metalness: 0, ior: 1.7, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: film, iridescenceThicknessMaximum: film, specularColor: tint, envMapIntensity: power, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    put(parent, g, m, false).position.z = z;
  };
  glass(.615, .15, .86, '#bff5e6', 330, .5, nose);
  glass(.55, .1, .68, '#ffc98a', 420, .45, nose);
  glass(.52, .07, .47, '#9fe9ff', 260, .4, nose);

  const floor = put(scene, new THREE.PlaneGeometry(5.6, 5.6), new THREE.ShadowMaterial({ color: '#05231f', opacity: .34 }));
  floor.rotation.x = -PI / 2; floor.position.y = -1.065; floor.castShadow = false;
  // Dark line where the lens touches the table
  const touch = put(scene, new THREE.PlaneGeometry(1.5, 3.3), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: print(128, 128, (c, w) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(5,35,31,.62)'); g.addColorStop(.4, 'rgba(5,35,31,.25)'); g.addColorStop(1, 'rgba(5,35,31,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w);
  }) }), false);

  // exposure, warmth and focus run from 0 to 1; turn follows the pointer from -1 to 1
  const goal = { exposure: .7, warmth: .5, focus: .5, turn: 0, tip: 0 }, now = { ...goal };
  const cool = new THREE.Color('#a9ccff'), plain = new THREE.Color('#fffdf8'), warm = new THREE.Color('#ffbe73'), light = new THREE.Color();
  function pose() {
    const hole = mix(.035, WIDE, now.exposure ** 1.5);
    iris.rotation.z = (1 - now.exposure) * 1.1;
    for (const b of blades) b.position.x = hole;
    light.copy(now.warmth < .5 ? cool : plain).lerp(now.warmth < .5 ? plain : warm, now.warmth < .5 ? now.warmth * 2 : now.warmth * 2 - 1);
    key.color.copy(light); through.color.copy(light).multiplyScalar(mix(.7, 1.6, now.exposure));
    renderer.toneMappingExposure = mix(.55, 1.35, now.exposure);
    focusRing.rotation.z = mix(-1.25, 1.25, now.focus);
    nose.position.z = mix(.3, 0, now.focus);
    lens.rotation.y = touch.rotation.y = -.56 + now.turn * .13; 
    touch.rotation.order = 'YXZ'; touch.rotation.x = -PI / 2; touch.position.y = -1.06;
    camera.position.set(0, 1.15 + now.tip * .16, 8.4); camera.lookAt(-.12, -.06, 0);
  }

  let frame = 0, last = 0, w = 0, h = 0, seen = true;
  function draw(t) {
    frame = 0;
    const dt = min((t - last) / 1000, .05); last = t;
    let busy = false;
    for (const k in goal) {
      const d = goal[k] - now[k];
      if (Math.abs(d) < .0004 || !moving) now[k] = goal[k]; else { now[k] += d * (1 - Math.exp(-dt * (k === 'turn' || k === 'tip' ? 3.2 : 5))); busy = true; }
    }
    pose(); renderer.render(scene, camera);
    if (busy) ask();
  }
  function ask() { if (!frame && seen && w) { if (performance.now() - last > 100) last = performance.now(); frame = requestAnimationFrame(draw); } }
  new ResizeObserver(([e]) => {
    w = e.contentRect.width; h = e.contentRect.height; if (!w || !h) return;
    renderer.setPixelRatio(min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = 24 * max(1, 1.18 / camera.aspect); camera.updateProjectionMatrix(); 
    pose(); renderer.render(scene, camera); ask();
  }).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; ask(); }).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => canvas.dispatchEvent(new Event('lens-lost')));
  return { set(values) { Object.assign(goal, values); ask(); } };
}

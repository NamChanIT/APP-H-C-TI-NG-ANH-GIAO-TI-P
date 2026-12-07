import { speechShape } from './speech-shape.js';

// Hair style and iris colour per character. Skin, hair and shirt colours come from the catalog.
const looks = {
  emma: { hair: 'long', iris: '#5b3a26' },
  alex: { hair: 'spiky', iris: '#3b2a20' },
  sophia: { hair: 'bun', iris: '#2e2a36' },
  james: { hair: 'side', iris: '#3d5f80' },
  olivia: { hair: 'bob', iris: '#4f6b3c' }
};

// Builds the animated character inside container and returns a cleanup function.
export function mountScene(THREE, container, character, stateRef, speechMotion, onLost) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  const lost = event => {
    event.preventDefault();
    onLost();
  };
  canvas.addEventListener('webglcontextlost', lost);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(character.background), 1.5));
  const key = new THREE.DirectionalLight(0xfff1e2, 2.4);
  key.position.set(2.5, 3.5, 4);
  const rim = new THREE.DirectionalLight(0xb9c8ff, 1.8);
  rim.position.set(-3, 2.5, -3);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6);
  fill.position.set(-3, 1, 3);
  scene.add(key, rim, fill);

  const look = looks[character.id] || looks.emma;
  const material = (color, roughness = 0.62, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
  const skin = material(character.skin, 0.58);
  const hair = material(character.hair, 0.72);
  const shirt = material(character.shirt, 0.8);
  const lips = material(new THREE.Color(character.skin).lerp(new THREE.Color('#b0475a'), 0.55), 0.45);
  const dark = material('#3a1418', 0.9);
  const white = material('#f7f4f0', 0.35);
  const iris = material(look.iris, 0.3);
  const pupil = material('#120d10', 0.2);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const blushMaterial = new THREE.MeshBasicMaterial({ color: 0xff8f8f, transparent: true, opacity: 0.28, depthWrite: false });

  const mesh = (geometry, mat, [x = 0, y = 0, z = 0] = [], [sx = 1, sy = 1, sz = 1] = [], [rx = 0, ry = 0, rz = 0] = []) => {
    const item = new THREE.Mesh(geometry, mat);
    item.position.set(x, y, z);
    item.scale.set(sx, sy, sz);
    item.rotation.set(rx, ry, rz);
    return item;
  };
  const sphere = (radius, detail = 32) => new THREE.SphereGeometry(radius, detail, Math.round(detail * 0.75));
  const capsule = (radius, length) => new THREE.CapsuleGeometry(radius, length, 8, 20);

  const root = new THREE.Group();
  scene.add(root);
  const body = new THREE.Group();
  root.add(body);
  // Tapered chest with rounded shoulders, leaving the neck visible.
  body.add(mesh(new THREE.CylinderGeometry(0.66, 0.74, 1.2, 32), shirt, [0, 0.1, -0.05], [1, 1, 0.55]));
  body.add(mesh(capsule(0.24, 1.0), shirt, [0, 0.86, -0.05], [1, 1, 0.95], [0, 0, Math.PI / 2]));
  body.add(mesh(sphere(0.66, 40), shirt, [0, 0.78, -0.05], [1, 0.5, 0.55]));
  body.add(mesh(new THREE.TorusGeometry(0.2, 0.05, 12, 32), material(new THREE.Color(character.shirt).multiplyScalar(0.82), 0.8),
    [0, 1.08, -0.02], [1, 1, 0.9], [Math.PI / 2 - 0.15, 0, 0]));
  body.add(mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.55, 24), skin, [0, 1.2, -0.02]));

  // The head turns around the top of the neck.
  const head = new THREE.Group();
  head.position.y = 1.3;
  root.add(head);
  head.add(mesh(sphere(0.62, 48), skin, [0, 0.55, 0], [0.92, 1.05, 0.95]));
  head.add(mesh(sphere(0.5, 40), skin, [0, 0.33, 0.06], [0.84, 0.74, 0.86]));
  for (const side of [-1, 1]) head.add(mesh(sphere(0.13), skin, [side * 0.56, 0.53, 0], [0.5, 1, 0.8]));
  head.add(mesh(sphere(0.075), skin, [0, 0.46, 0.6], [0.9, 1, 1.1]));

  const eyes = [];
  const gazes = [];
  const brows = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.2, 0.6, 0.54);
    eye.add(mesh(sphere(0.085), white, [0, 0, 0], [1.1, 1, 0.7]));
    const gaze = new THREE.Group();
    gaze.add(mesh(sphere(0.05), iris, [0, 0, 0.05], [1, 1, 0.45]));
    gaze.add(mesh(sphere(0.026), pupil, [0, 0, 0.064], [1, 1, 0.4]));
    gaze.add(mesh(sphere(0.011, 12), shine, [0.017, 0.02, 0.074]));
    eye.add(gaze);
    // Upper eyelid: a skin-coloured shell that rotates down over the eye to blink.
    const lid = mesh(new THREE.SphereGeometry(0.091, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), skin, [0, 0, 0], [1.1, 1, 0.74]);
    lid.add(mesh(new THREE.TorusGeometry(0.091, 0.007, 6, 28, Math.PI), pupil, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
    eye.add(lid);
    head.add(eye);
    eyes.push(lid);
    gazes.push(gaze);
    const brow = mesh(capsule(0.022, 0.14), hair, [side * 0.21, 0.76, 0.54], [1, 1, 1], [0, 0, Math.PI / 2 + side * 0.12]);
    head.add(brow);
    brows.push(brow);
    head.add(mesh(sphere(0.085, 20), blushMaterial, [side * 0.33, 0.43, 0.47], [1, 0.6, 0.25], [0, side * 0.55, 0]));
  }

  const mouth = new THREE.Group();
  mouth.position.set(0, 0.29, 0.55);
  mouth.rotation.x = -0.12;
  const inner = mesh(sphere(0.095, 24), dark, [0, 0, 0], [1, 0.1, 0.35]);
  const lip = mesh(new THREE.TorusGeometry(0.095, 0.022, 10, 36), lips, [0, 0, 0.015]);
  const teeth = mesh(sphere(0.07, 20), white, [0, 0.03, 0.01], [1, 0.28, 0.3]);
  mouth.add(inner, teeth, lip);
  head.add(mouth);

  addHair(look.hair, head, hair, mesh, sphere, capsule, THREE);

  function frameCamera() {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Keep head and shoulders in view, moving back on narrow stages.
    const distance = 5.1 * Math.max(1, 0.9 / camera.aspect);
    camera.position.set(0, 1.95, distance);
    camera.lookAt(0, 1.68, 0);
    camera.updateProjectionMatrix();
  }
  frameCamera();
  const resize = new ResizeObserver(frameCamera);
  resize.observe(container);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame;
  let last = 0;
  let opening = 0;
  let rounded = 0;
  let pitch = 0;
  let yaw = 0;
  let roll = 0;
  let gazeX = 0;
  let gazeY = 0;
  let brow = 0;
  let previousState;
  let stateSince = 0;
  let nextBlink = performance.now() + 1900;
  let blinkSince = null;

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - last < 22) return;
    const step = Math.min(80, now - last);
    last = now;
    const stage = stateRef.current;
    if (stage !== previousState) {
      previousState = stage;
      stateSince = now;
    }

    const shape = speechShape(speechMotion?.current, now);
    const blend = 1 - Math.exp(-step / (shape.opening < opening ? 36 : 48));
    opening += (shape.opening - opening) * blend;
    rounded += (Number(shape.rounded) - rounded) * blend;
    const width = 1 - rounded * 0.3;
    inner.scale.set(width, 0.1 + opening * 0.75, 0.35);
    lip.scale.set(width, 0.14 + opening * 0.7, 1);
    teeth.visible = opening > 0.2;

    const seconds = now / 1000;
    const listening = stage === 'listening' || stage === 'hearing';
    const speaking = stage === 'speaking';
    const thinking = stage === 'thinking';
    const ease = amount => 1 - Math.exp(-step / amount);

    let closure = 0;
    if (document.visibilityState === 'visible' && now >= nextBlink && blinkSince === null) blinkSince = now;
    if (blinkSince !== null) {
      const age = now - blinkSince;
      closure = age <= 84 ? Math.sin(age / 84 * Math.PI / 2) : Math.cos(Math.min(1, (age - 84) / 109) * Math.PI / 2);
      if (age >= 193) {
        blinkSince = null;
        nextBlink = now + 2500 + Math.random() * 3100;
      }
    }
    // Open, the lid tilts back to cover the top third; closed, it swings down over the front.
    const lidAngle = -0.62 + closure * 2.3 + (thinking ? 0.12 : 0);
    for (const lid of eyes) lid.rotation.x = lidAngle;

    if (reduced.matches) {
      head.rotation.set(0, 0, 0);
      body.scale.set(1, 1, 1);
    } else {
      const activity = speaking ? 1 : listening ? 0.8 : 0.3;
      const settle = Math.min(1, (now - stateSince) / 720);
      const nod = stage === 'hearing' ? Math.sin(Math.PI * settle) * 0.09 : 0;
      const targetPitch = nod + (thinking ? -0.07 : listening ? 0.04 : 0) + Math.sin(seconds * 1.15) * activity * 0.03;
      const targetYaw = (thinking ? -0.16 : listening ? 0.06 : 0) + Math.sin(seconds * 0.83) * activity * 0.09;
      const targetRoll = (listening ? 0.05 : thinking ? -0.04 : 0) + Math.sin(seconds * 0.71) * activity * 0.025;
      pitch += (targetPitch - pitch) * ease(110);
      yaw += (targetYaw - yaw) * ease(130);
      roll += (targetRoll - roll) * ease(130);
      head.rotation.set(pitch, yaw, roll);
      const breath = Math.sin(seconds * 1.6);
      body.scale.set(1 + breath * 0.006, 1 + breath * 0.012, 1);
      root.position.y = breath * 0.008;
    }

    // Look up and aside while thinking, otherwise at the learner with small glances while speaking.
    const glance = speaking ? Math.sin(seconds * 0.9) * 0.012 : 0;
    gazeX += ((thinking ? -0.022 : glance) - gazeX) * ease(90);
    gazeY += ((thinking ? 0.026 : 0) - gazeY) * ease(90);
    for (const gaze of gazes) gaze.position.set(gazeX, gazeY, 0);
    brow += ((listening ? 0.022 : thinking ? 0.012 : 0) - brow) * ease(140);
    brows[0].position.y = 0.76 + brow;
    brows[1].position.y = 0.76 + brow + (thinking ? 0.015 : 0);

    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    canvas.removeEventListener('webglcontextlost', lost);
    scene.traverse(item => {
      item.geometry?.dispose();
      item.material?.dispose();
    });
    renderer.dispose();
    canvas.remove();
  };
}

function addHair(style, head, hair, mesh, sphere, capsule, THREE) {
  // A cap over the crown, tilted back so the forehead shows.
  const cap = new THREE.SphereGeometry(0.67, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56);
  head.add(mesh(cap, hair, [0, 0.55, -0.03], [0.93, 1.05, 0.97], [-0.42, 0, 0]));
  if (style === 'long') {
    head.add(mesh(capsule(0.5, 0.9), hair, [0, 0.12, -0.27], [1.15, 1, 0.5]));
    for (const side of [-1, 1]) head.add(mesh(capsule(0.13, 0.62), hair, [side * 0.53, 0.25, 0.1], [1, 1, 0.8], [0, 0, side * 0.08]));
    head.add(mesh(sphere(0.3), hair, [-0.12, 0.9, 0.36], [1.45, 0.34, 0.62], [0.55, 0, 0.3]));
  } else if (style === 'bob') {
    head.add(mesh(sphere(0.62, 40), hair, [0, 0.45, -0.18], [1.06, 0.92, 0.82]));
    for (const side of [-1, 1]) head.add(mesh(capsule(0.16, 0.34), hair, [side * 0.55, 0.36, 0.04], [1, 1, 0.85]));
    head.add(mesh(sphere(0.32), hair, [0, 0.9, 0.36], [1.5, 0.3, 0.62], [0.55, 0, 0]));
  } else if (style === 'bun') {
    head.add(mesh(sphere(0.21), hair, [0, 1.2, -0.18]));
    head.add(mesh(sphere(0.6, 40), hair, [0, 0.62, -0.12], [0.96, 0.9, 0.85]));
    for (const side of [-1, 1]) head.add(mesh(capsule(0.06, 0.3), hair, [side * 0.5, 0.52, 0.22], [1, 1, 0.8], [0, 0, side * 0.12]));
  } else if (style === 'spiky') {
    const spike = new THREE.ConeGeometry(0.13, 0.36, 12);
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      head.add(mesh(spike, hair, [Math.cos(angle) * 0.28, 1.08, Math.sin(angle) * 0.28 - 0.04], [1, 1, 1],
        [Math.sin(angle) * 0.55, 0, -Math.cos(angle) * 0.55]));
    }
    head.add(mesh(spike, hair, [0, 1.2, 0]));
    head.add(mesh(sphere(0.28), hair, [0.04, 0.9, 0.38], [1.55, 0.3, 0.55], [0.6, 0, -0.05]));
  } else {
    head.add(mesh(sphere(0.3), hair, [0.14, 0.92, 0.35], [1.45, 0.36, 0.62], [0.55, 0, -0.3]));
    head.add(mesh(sphere(0.6, 40), hair, [0, 0.6, -0.1], [0.97, 0.92, 0.88]));
  }
}

// Haupteinstiegspunkt: 3D-Szene, Beleuchtung, responsive Kamera, Raycasting & Echtzeit-Simulation
import THREE, { OrbitControls } from './src/three.js';
import { createStore } from './src/state.js';
import { solveCircuit } from './src/physics.js';
import { createCircuitModel } from './src/circuitModel.js';
import { createLabelSystem } from './src/labels.js';
import { createUI } from './src/ui.js';

const stageEl = document.getElementById('stage');
const canvas = document.getElementById('webgl');
const labelOverlay = document.getElementById('label-overlay');

function getViewportSize() {
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(stageEl?.clientWidth || (vv ? vv.width : window.innerWidth)));
  const h = Math.max(1, Math.round(stageEl?.clientHeight || (vv ? vv.height : window.innerHeight)));
  return { w, h };
}

function syncViewportInsets() {
  if (!window.visualViewport) return;
  const vv = window.visualViewport;
  const obscuredBottom = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
  document.documentElement.style.setProperty('--vv-bottom', `${Math.round(obscuredBottom)}px`);
}
syncViewportInsets();

// Responsive Standard-Perspektive: Schaltbrett auf Desktop UND Mobil-Hochformat exakt mittig!
function computeDefaultView(w, h) {
  const aspect = w / h;
  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(36 * 0.5));
  if (aspect < 1.0) {
    // Mobil / Hochformat: gesamtes Schaltbrett inkl. Netzgerät & rechter Leitung sauber im Bild
    const dist = THREE.MathUtils.clamp(5.75 / (halfFovTan * aspect), 15.5, 40.0);
    return {
      pos: new THREE.Vector3(0.0, dist * 0.78, dist * 0.62),
      target: new THREE.Vector3(0.0, 0.1, 0.05),
    };
  }
  // Desktop / Tablet Querformat
  const dist = THREE.MathUtils.clamp(6.4 / (halfFovTan * aspect), 11.8, 16.5);
  return {
    pos: new THREE.Vector3(0.0, dist * 0.64, dist * 0.76),
    target: new THREE.Vector3(0.0, 0.18, 0.1),
  };
}

// --- 1. Renderer ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
const initSize = getViewportSize();
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(initSize.w, initSize.h);
if (THREE.sRGBEncoding !== undefined) {
  renderer.outputEncoding = THREE.sRGBEncoding;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;

// --- 2. Szene & Kamera ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, initSize.w / initSize.h, 0.1, 140);
let defaultView = computeDefaultView(initSize.w, initSize.h);
camera.position.copy(defaultView.pos);

const controls = new OrbitControls(camera, canvas);
controls.target.copy(defaultView.target);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.enableZoom = true;
controls.zoomSpeed = 1.35;
controls.minDistance = 2.8;
controls.maxDistance = 48.0;
controls.maxPolarAngle = Math.PI * 0.48; // Bleibt sauber über dem Experimentierbrett
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.update();

// --- 3. Ausgewogene Studio-Beleuchtung ---
const hemiLight = new THREE.HemisphereLight(0xdcebff, 0x1a2230, 0.62);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.05);
keyLight.position.set(5.5, 9.5, 6.5);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x8bc8ff, 0.52);
fillLight.position.set(-7.5, 5.5, -5.0);
scene.add(fillLight);

// --- 4. Module instanziieren ---
const store = createStore();
const circuit = createCircuitModel();
scene.add(circuit.root);

const labels = createLabelSystem(labelOverlay, store);

let cameraResetAnim = null;
function resetCamera() {
  const { w, h } = getViewportSize();
  defaultView = computeDefaultView(w, h);
  cameraResetAnim = {
    t: 0,
    startPos: camera.position.clone(),
    startTarget: controls.target.clone(),
    endPos: defaultView.pos.clone(),
    endTarget: defaultView.target.clone(),
  };
}

const ui = createUI(store, { onResetCamera: resetCamera });

let currentSim = solveCircuit(store.state);
store.subscribe((state) => {
  currentSim = solveCircuit(state);
  ui.sync(state, currentSim);
});
ui.sync(store.state, currentSim);

// --- 5. Zuverlässiges Raycasting auf 3D-Schalter & 3D-Glühlampen ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();

function raycastInteractiveAtClient(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(circuit.getInteractiveMeshes(), false);
  return hits.length > 0 ? hits[0].object.userData.target : null;
}

let pointerDown = null;

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  cameraResetAnim = null;
  pointerDown = { x: e.clientX, y: e.clientY, time: performance.now() };
});

canvas.addEventListener('pointermove', (e) => {
  const target = raycastInteractiveAtClient(e.clientX, e.clientY);
  store.setHoveredTarget(target);
  canvas.style.cursor = target ? 'pointer' : 'grab';
});

canvas.addEventListener('pointerleave', () => {
  store.setHoveredTarget(null);
});

canvas.addEventListener('pointerup', (e) => {
  if (!pointerDown || e.button !== 0) return;
  const dist = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
  const dt = performance.now() - pointerDown.time;
  pointerDown = null;
  if (dist > 8 || dt > 500) return;

  const target = raycastInteractiveAtClient(e.clientX, e.clientY);
  if (!target) return;

  if (target.type === 'switch') {
    store.toggleSwitch();
  } else if (target.type === 'lamp') {
    store.toggleLampInstalled(target.index);
  }
});

// --- 6. Resize & Orientierungswechsel ---
let lastIsPortrait = initSize.w < initSize.h;
function handleResize() {
  syncViewportInsets();
  const { w, h } = getViewportSize();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);

  const isPortrait = w < h;
  defaultView = computeDefaultView(w, h);
  if (isPortrait !== lastIsPortrait) {
    lastIsPortrait = isPortrait;
    camera.position.copy(defaultView.pos);
    controls.target.copy(defaultView.target);
    controls.update();
  }
}
window.addEventListener('resize', handleResize);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', handleResize);
  window.visualViewport.addEventListener('scroll', syncViewportInsets);
}

// --- 7. Animationsschleife ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  if (cameraResetAnim) {
    cameraResetAnim.t = Math.min(1, cameraResetAnim.t + dt * 2.6);
    const ease = 1 - Math.pow(1 - cameraResetAnim.t, 3);
    camera.position.lerpVectors(cameraResetAnim.startPos, cameraResetAnim.endPos, ease);
    controls.target.lerpVectors(cameraResetAnim.startTarget, cameraResetAnim.endTarget, ease);
    if (cameraResetAnim.t >= 1) cameraResetAnim = null;
  }

  controls.update();

  currentSim = solveCircuit(store.state);
  circuit.update(store.state, currentSim, elapsed, dt);

  const { w, h } = getViewportSize();
  labels.update(camera, w, h, store.state, currentSim, circuit.getLabelAnchors());

  renderer.render(scene, camera);
}

animate();

// Test- und Diagnoseschnittstelle
window.__stromkreis = {
  store,
  circuit,
  camera,
  controls,
  getSim: () => currentSim,
  raycastInteractiveAtClient,
  projectWorldToClient(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  },
};

// Haupteinstiegspunkt: Taktiles Stromkreis-Labor (Baukasten + MNA-Physik + DIN-Schaltplan)
import { createStore } from './src/state.js';
import { solveBoard } from './src/solver.js';
import { createBoardRenderer } from './src/renderer.js';
import { attachBoardInteraction } from './src/interaction.js';
import { createUI } from './src/ui.js';

const stageEl = document.getElementById('stage');
const canvas = document.getElementById('board-canvas');
const topWrap = document.querySelector('.top-wrap');
const bottomDock = document.querySelector('.bottom-dock');

const store = createStore();
const renderer = createBoardRenderer(canvas);
const ui = createUI(store);

attachBoardInteraction(canvas, renderer, store);

function syncViewportInsets() {
  if (!window.visualViewport) return;
  const vv = window.visualViewport;
  const obscuredBottom = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
  document.documentElement.style.setProperty('--vv-bottom', `${Math.round(obscuredBottom)}px`);
}

function handleResize() {
  syncViewportInsets();
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(stageEl?.clientWidth || (vv ? vv.width : window.innerWidth)));
  const h = Math.max(1, Math.round(stageEl?.clientHeight || (vv ? vv.height : window.innerHeight)));
  const topInset = (topWrap?.getBoundingClientRect().bottom || 64) + 12;
  const dockRect = bottomDock?.getBoundingClientRect();
  const bottomInset = dockRect ? Math.max(120, h - dockRect.top + 12) : 140;
  renderer.resize(w, h, store.state.board.cols, store.state.board.rows, topInset, bottomInset);
}

let currentSim = solveBoard(store.state.board, store.state.voltage);

store.subscribe((state) => {
  currentSim = solveBoard(state.board, state.voltage);
  ui.sync(state, currentSim);
});

ui.sync(store.state, currentSim);
handleResize();

window.addEventListener('resize', handleResize);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', handleResize);
  window.visualViewport.addEventListener('scroll', syncViewportInsets);
}

// 60-FPS-Animationsschleife (Elektronenfluss, gedämpfte Zeiger, sanftes Schalten & Glühen)
let lastTime = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  renderer.render(store.state, currentSim, dt);
}
requestAnimationFrame(frame);

// Test- & Diagnoseschnittstelle
window.__stromkreis = {
  store,
  renderer,
  getSim: () => currentSim,
  cellCenterClient(c, r) {
    const pt = renderer.cellCenter(c, r);
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + pt.x, y: rect.top + pt.y };
  },
};

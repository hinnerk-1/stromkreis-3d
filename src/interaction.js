// Intuitiver Maus- & Touch-Baukasten-Controller (Kabel ziehen, Bauteile stecken, Testen)
import { DELTA, OPPOSITE, getCellPorts } from './solver.js';

export function attachBoardInteraction(canvas, renderer, store) {
  let isDragging = false;
  let lastCell = null;
  let didMove = false;

  function stepWireTo(target) {
    if (!lastCell) {
      lastCell = target;
      return;
    }
    let { c, r } = lastCell;
    // Auch bei schnellem Ziehen / diagonalem Wischen lückenlos Schritt für Schritt verbinden!
    let guard = 0;
    while ((c !== target.c || r !== target.r) && guard++ < 16) {
      let nc = c;
      let nr = r;
      if (Math.abs(target.c - c) >= Math.abs(target.r - r)) {
        nc += Math.sign(target.c - c);
      } else {
        nr += Math.sign(target.r - r);
      }
      store.connectCellsWithWire(c, r, nc, nr);
      c = nc;
      r = nr;
      didMove = true;
    }
    lastCell = { c, r };
  }

  function autoWireSingleTap(c, r) {
    const board = store.state.board;
    let connectedAny = false;
    for (const [d, [dc, dr]] of Object.entries(DELTA)) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= board.cols || nr < 0 || nr >= board.rows) continue;
      const nb = board.cells[nr][nc];
      if (!nb) continue;
      if (nb.type === 'wire' || getCellPorts(nb).includes(OPPOSITE[d])) {
        store.connectCellsWithWire(c, r, nc, nr);
        connectedAny = true;
      }
    }
    // Falls ringsum frei: waagerechtes Startstück anlegen, damit man sofort sieht, dass ein Kabel da liegt
    if (!connectedAny && !board.cells[r][c]) {
      board.cells[r][c] = { type: 'wire', ports: { N: false, E: true, S: false, W: true } };
      store.state.preset = 'custom';
      store.setHoveredCell({ c, r });
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const cellPos = renderer.clientToCell(e.clientX, e.clientY);
    if (!cellPos) {
      store.setSelectedCell(null);
      return;
    }

    canvas.setPointerCapture?.(e.pointerId);
    const tool = store.state.tool;
    isDragging = true;
    didMove = false;
    lastCell = cellPos;

    if (tool === 'interact') {
      store.interactWithCell(cellPos.c, cellPos.r);
      isDragging = false;
    } else if (tool === 'erase') {
      store.eraseCell(cellPos.c, cellPos.r);
    } else if (tool === 'wire') {
      // Ziehen startet ab diesem Feld
    } else {
      // Bauteil setzen (lamp / switch / resistor / ammeter)
      store.placeComponent(cellPos.c, cellPos.r, tool);
      isDragging = false;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const cellPos = renderer.clientToCell(e.clientX, e.clientY);
    store.setHoveredCell(cellPos);

    if (!cellPos) {
      canvas.style.cursor = 'default';
      return;
    }

    const tool = store.state.tool;
    if (tool === 'interact') {
      const cell = store.state.board.cells[cellPos.r][cellPos.c];
      canvas.style.cursor = cell && cell.type !== 'wire' ? 'pointer' : 'default';
    } else if (tool === 'erase') {
      canvas.style.cursor = 'crosshair';
    } else {
      canvas.style.cursor = 'cell';
    }

    if (!isDragging) return;
    if (tool === 'wire') {
      stepWireTo(cellPos);
    } else if (tool === 'erase') {
      store.eraseCell(cellPos.c, cellPos.r);
    }
  });

  function endDrag() {
    if (isDragging && store.state.tool === 'wire' && !didMove && lastCell) {
      autoWireSingleTap(lastCell.c, lastCell.r);
    }
    isDragging = false;
    lastCell = null;
    didMove = false;
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => {
    store.setHoveredCell(null);
  });
}

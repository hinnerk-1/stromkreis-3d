// Start-Vorlagen auf dem 7x5-Steckbrett (alle sofort frei umbaubar!)
import { DIRS, DELTA, OPPOSITE, getCellPorts } from './solver.js';

export const BOARD_COLS = 7;
export const BOARD_ROWS = 5;

export function createEmptyCells() {
  return Array.from({ length: BOARD_ROWS }, () => Array.from({ length: BOARD_COLS }, () => null));
}

// Hilfsfunktion: verbindet eine Kette von Zellen (c, r) sauber mit Draht-Kacheln
function layWirePath(cells, coords) {
  for (let i = 0; i < coords.length - 1; i++) {
    const [c1, r1] = coords[i];
    const [c2, r2] = coords[i + 1];
    const dc = c2 - c1;
    const dr = r2 - r1;
    let d1 = null;
    if (dc === 1 && dr === 0) d1 = 'E';
    else if (dc === -1 && dr === 0) d1 = 'W';
    else if (dc === 0 && dr === 1) d1 = 'S';
    else if (dc === 0 && dr === -1) d1 = 'N';
    if (!d1) continue;
    const d2 = OPPOSITE[d1];

    if (!cells[r1][c1]) {
      cells[r1][c1] = { type: 'wire', ports: { N: false, E: false, S: false, W: false } };
    }
    if (cells[r1][c1].type === 'wire') {
      cells[r1][c1].ports[d1] = true;
    }

    if (!cells[r2][c2]) {
      cells[r2][c2] = { type: 'wire', ports: { N: false, E: false, S: false, W: false } };
    }
    if (cells[r2][c2].type === 'wire') {
      cells[r2][c2].ports[d2] = true;
    }
  }
}

export function buildPresetBoard(presetId) {
  const cells = createEmptyCells();

  // Spannungsquelle links mittig (c=1, r=2), vertikal: N = + (oben), S = - (unten)
  cells[2][1] = { type: 'source', orient: 'v' };

  if (presetId === 'empty') {
    // Freies Steckbrett: nur Spannungsquelle mit kurzen Start-Anschlüssen
    return { cols: BOARD_COLS, rows: BOARD_ROWS, cells };
  }

  if (presetId === 'simple') {
    // Einfacher Stromkreis mit Quelle, Schalter unten, 1 Lampe oben, Amperemeter rechts
    cells[1][3] = { type: 'lamp', orient: 'h', resistance: 15, installed: true };
    cells[2][5] = { type: 'ammeter', orient: 'v' };
    cells[3][3] = { type: 'switch', orient: 'h', closed: true };
    layWirePath(cells, [
      [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1],
      [5, 2], [5, 3], [4, 3], [3, 3], [2, 3], [1, 3], [1, 2],
    ]);
    return { cols: BOARD_COLS, rows: BOARD_ROWS, cells };
  }

  if (presetId === 'series') {
    // Reihenschaltung: 2 Lampen hintereinander oben, Amperemeter rechts, Schalter unten
    cells[1][2] = { type: 'lamp', orient: 'h', resistance: 15, installed: true };
    cells[1][4] = { type: 'lamp', orient: 'h', resistance: 15, installed: true };
    cells[2][5] = { type: 'ammeter', orient: 'v' };
    cells[3][3] = { type: 'switch', orient: 'h', closed: true };
    layWirePath(cells, [
      [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1],
      [5, 2], [5, 3], [4, 3], [3, 3], [2, 3], [1, 3], [1, 2],
    ]);
    return { cols: BOARD_COLS, rows: BOARD_ROWS, cells };
  }

  if (presetId === 'parallel') {
    // Parallelschaltung: Quelle links, Haupt-Amperemeter oben links, 2 parallele Lampenzweige rechts + Schalter unten
    cells[1][2] = { type: 'ammeter', orient: 'h' };
    cells[2][3] = { type: 'lamp', orient: 'v', resistance: 15, installed: true };
    cells[2][5] = { type: 'lamp', orient: 'v', resistance: 15, installed: true };
    cells[3][2] = { type: 'switch', orient: 'h', closed: true };

    // Obere (+)-Schiene & Zweig 1 & Zweig 2
    layWirePath(cells, [[1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [5, 3], [4, 3], [3, 3], [2, 3], [1, 3], [1, 2]]);
    layWirePath(cells, [[3, 1], [3, 2], [3, 3]]);
    return { cols: BOARD_COLS, rows: BOARD_ROWS, cells };
  }

  if (presetId === 'mixed') {
    // Gemischte Schaltung: 1 Hauptlampe in Reihe zu 2 parallelen Lampen (super für Jg. 8!)
    cells[1][2] = { type: 'lamp', orient: 'h', resistance: 15, installed: true };
    cells[2][4] = { type: 'lamp', orient: 'v', resistance: 15, installed: true };
    cells[2][6] = { type: 'lamp', orient: 'v', resistance: 15, installed: true };
    cells[3][2] = { type: 'switch', orient: 'h', closed: true };

    layWirePath(cells, [[1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [5, 3], [4, 3], [3, 3], [2, 3], [1, 3], [1, 2]]);
    layWirePath(cells, [[4, 1], [4, 2], [4, 3]]);
    return { cols: BOARD_COLS, rows: BOARD_ROWS, cells };
  }

  return buildPresetBoard('parallel');
}

// Berechnet smarte Standard-Orientierung ('h' oder 'v') für ein neues 2-Pol-Bauteil auf Feld (c, r)
export function guessOrientation(board, c, r) {
  const hasPort = (dc, dr, needDir) => {
    const nc = c + dc;
    const nr = r + dr;
    if (nc < 0 || nc >= board.cols || nr < 0 || nr >= board.rows) return false;
    const nb = board.cells[nr][nc];
    return nb ? getCellPorts(nb).includes(needDir) : false;
  };
  const hScore = (hasPort(-1, 0, 'E') ? 1 : 0) + (hasPort(1, 0, 'W') ? 1 : 0);
  const vScore = (hasPort(0, -1, 'S') ? 1 : 0) + (hasPort(0, 1, 'N') ? 1 : 0);
  return vScore > hScore ? 'v' : 'h';
}

// Verbindet benachbarte Draht-Kacheln automatisch mit den Ports eines neu gesetzten Bauteils
export function autoConnectNeighbors(board, c, r) {
  const cell = board.cells[r][c];
  if (!cell) return;
  const ports = getCellPorts(cell);
  for (const d of ports) {
    const [dc, dr] = DELTA[d];
    const nc = c + dc;
    const nr = r + dr;
    if (nc < 0 || nc >= board.cols || nr < 0 || nr >= board.rows) continue;
    const nb = board.cells[nr][nc];
    if (nb && nb.type === 'wire') {
      nb.ports[OPPOSITE[d]] = true;
    }
  }
}

// Räumt verwaiste Draht-Ports auf, nachdem eine Kachel gelöscht wurde
export function pruneDisconnectedWires(board) {
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      const cell = board.cells[r][c];
      if (!cell || cell.type !== 'wire') continue;
      let count = 0;
      for (const d of DIRS) {
        if (!cell.ports[d]) continue;
        const [dc, dr] = DELTA[d];
        const nc = c + dc;
        const nr = r + dr;
        const nb = nc >= 0 && nc < board.cols && nr >= 0 && nr < board.rows ? board.cells[nr][nc] : null;
        if (!nb || !getCellPorts(nb).includes(OPPOSITE[d])) {
          cell.ports[d] = false;
        } else {
          count++;
        }
      }
      if (count === 0) {
        board.cells[r][c] = null;
      }
    }
  }
}

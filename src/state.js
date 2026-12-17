// Zentraler reaktiver Zustand für den interaktiven Stromkreis-Baukasten (Sek I Physik)
import {
  buildPresetBoard,
  guessOrientation,
  autoConnectNeighbors,
  pruneDisconnectedWires,
} from './presets.js';
import { OPPOSITE } from './solver.js';

export const RESISTOR_VALUES = [15, 30, 60];

export function createStore() {
  const state = {
    preset: 'parallel',
    board: buildPresetBoard('parallel'),
    voltage: 6.0, // 0 .. 12 V

    // Aktives Werkzeug im Baukasten-Dock:
    // 'interact' | 'wire' | 'lamp' | 'switch' | 'resistor' | 'ammeter' | 'erase'
    tool: 'interact',

    // Didaktische Ansichtsebenen
    showElectrons: true,
    showPotential: false,
    schematicMode: false, // false = Taktiles Hardware-Labor, true = DIN-Schaltplan!
    showValues: true,     // Kompakte Messwert-Badges an Lampen/Quelle

    // Interaktion & Info
    hoveredCell: null,    // { c, r } | null
    selectedCell: null,   // { c, r } | null -> zeigt großes Info-Fenster
  };

  const listeners = new Set();

  function notify(reason = 'update') {
    for (const fn of listeners) {
      fn(state, reason);
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function loadPreset(presetId) {
    state.preset = presetId;
    state.board = buildPresetBoard(presetId);
    state.selectedCell = null;
    // Bei "Leer" direkt auf das Kabel-Werkzeug schalten, sonst auf Bedienen/Testen
    state.tool = presetId === 'empty' ? 'wire' : 'interact';
    notify('preset');
  }

  function setTool(tool) {
    state.tool = tool;
    notify('tool');
  }

  function setVoltage(v) {
    state.voltage = Math.max(0, Math.min(12, Math.round(v * 2) / 2));
    notify('voltage');
  }

  function toggleFlag(key) {
    if (key in state && typeof state[key] === 'boolean') {
      state[key] = !state[key];
      notify(key);
    }
  }

  function setHoveredCell(cellPos) {
    const prev = state.hoveredCell;
    if ((prev?.c ?? -1) === (cellPos?.c ?? -1) && (prev?.r ?? -1) === (cellPos?.r ?? -1)) return;
    state.hoveredCell = cellPos;
    notify('hover');
  }

  function setSelectedCell(cellPos) {
    if (
      cellPos &&
      state.selectedCell &&
      state.selectedCell.c === cellPos.c &&
      state.selectedCell.r === cellPos.r
    ) {
      state.selectedCell = null;
    } else {
      state.selectedCell = cellPos;
    }
    notify('selection');
  }

  // Bauteil setzen oder bestehendes Bauteil desselben Typs um 90° drehen
  function placeComponent(c, r, type) {
    const { cols, rows, cells } = state.board;
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const existing = cells[r][c];

    // Spannungsquelle nicht überschreiben, sondern drehen (h <-> v)
    if (existing && existing.type === 'source') {
      existing.orient = existing.orient === 'v' ? 'h' : 'v';
      pruneDisconnectedWires(state.board);
      autoConnectNeighbors(state.board, c, r);
      state.preset = 'custom';
      notify('board');
      return;
    }

    // Gleicher Typ auf demselben Feld -> 90° drehen!
    if (existing && existing.type === type) {
      existing.orient = existing.orient === 'h' ? 'v' : 'h';
      pruneDisconnectedWires(state.board);
      autoConnectNeighbors(state.board, c, r);
      state.preset = 'custom';
      notify('board');
      return;
    }

    const orient = guessOrientation(state.board, c, r);
    if (type === 'lamp') {
      cells[r][c] = { type: 'lamp', orient, resistance: 15, installed: true };
    } else if (type === 'switch') {
      cells[r][c] = { type: 'switch', orient, closed: true };
    } else if (type === 'resistor') {
      cells[r][c] = { type: 'resistor', orient, resistance: 30 };
    } else if (type === 'ammeter') {
      cells[r][c] = { type: 'ammeter', orient };
    }

    pruneDisconnectedWires(state.board);
    autoConnectNeighbors(state.board, c, r);
    state.preset = 'custom';
    notify('board');
  }

  // Zwei benachbarte Zellen beim Kabel-Ziehen sauber miteinander verbinden
  function connectCellsWithWire(c1, r1, c2, r2) {
    const { cols, rows, cells } = state.board;
    if (c1 < 0 || c1 >= cols || r1 < 0 || r1 >= rows) return;
    if (c2 < 0 || c2 >= cols || r2 < 0 || r2 >= rows) return;
    const dc = c2 - c1;
    const dr = r2 - r1;
    let d1 = null;
    if (dc === 1 && dr === 0) d1 = 'E';
    else if (dc === -1 && dr === 0) d1 = 'W';
    else if (dc === 0 && dr === 1) d1 = 'S';
    else if (dc === 0 && dr === -1) d1 = 'N';
    if (!d1) return;
    const d2 = OPPOSITE[d1];

    // Wenn Zelle 1 leer ist, Kabel anlegen
    if (!cells[r1][c1]) {
      cells[r1][c1] = { type: 'wire', ports: { N: false, E: false, S: false, W: false } };
    }
    if (cells[r1][c1].type === 'wire') {
      cells[r1][c1].ports[d1] = true;
    }

    // Wenn Zelle 2 leer ist, Kabel anlegen
    if (!cells[r2][c2]) {
      cells[r2][c2] = { type: 'wire', ports: { N: false, E: false, S: false, W: false } };
    }
    if (cells[r2][c2].type === 'wire') {
      cells[r2][c2].ports[d2] = true;
    }

    state.preset = 'custom';
    notify('board');
  }

  // Kachel löschen (Quelle bleibt geschützt, kann aber mit Klick gedreht werden)
  function eraseCell(c, r) {
    const { cols, rows, cells } = state.board;
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const existing = cells[r][c];
    if (!existing || existing.type === 'source') return;
    cells[r][c] = null;
    pruneDisconnectedWires(state.board);
    if (state.selectedCell && state.selectedCell.c === c && state.selectedCell.r === r) {
      state.selectedCell = null;
    }
    state.preset = 'custom';
    notify('board');
  }

  // Direkte Interaktion im Bedien-Modus ('interact'):
  // - Schalter -> auf/zu
  // - Lampe -> herausdrehen / einschrauben
  // - Widerstand -> Wert durchschalten (15 / 30 / 60 Ohm)
  // - Quelle / Amperemeter / Leitung -> Info-Karte mit Live-Messwerten
  function interactWithCell(c, r) {
    const cell = state.board.cells[r]?.[c];
    if (!cell) {
      state.selectedCell = null;
      notify('selection');
      return;
    }
    if (cell.type === 'switch') {
      cell.closed = !cell.closed;
      state.selectedCell = { c, r };
      notify('board');
      return;
    }
    if (cell.type === 'lamp') {
      cell.installed = cell.installed === false ? true : false;
      state.selectedCell = { c, r };
      notify('board');
      return;
    }
    if (cell.type === 'resistor') {
      const idx = RESISTOR_VALUES.indexOf(cell.resistance || 30);
      cell.resistance = RESISTOR_VALUES[(idx + 1) % RESISTOR_VALUES.length];
      state.selectedCell = { c, r };
      notify('board');
      return;
    }
    setSelectedCell({ c, r });
  }

  return {
    state,
    subscribe,
    loadPreset,
    setTool,
    setVoltage,
    toggleFlag,
    setHoveredCell,
    setSelectedCell,
    placeComponent,
    connectCellsWithWire,
    eraseCell,
    interactWithCell,
  };
}

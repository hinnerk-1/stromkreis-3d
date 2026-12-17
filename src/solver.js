// Allgemeiner Gleichstrom-Netzwerklöser (Knotenspannungsanalyse / MNA)
// Löst JEDEN frei gebauten Stromkreis auf dem 7x5-Steckbrett (Reihe, Parallel, Gemischt, Kurzschluss)

export const DIRS = ['N', 'E', 'S', 'W'];
export const OPPOSITE = { N: 'S', E: 'W', S: 'N', W: 'E' };
export const DELTA = {
  N: [0, -1],
  E: [1, 0],
  S: [0, 1],
  W: [-1, 0],
};

// Bestimmt, welche Ports eine Kachel nach außen anbietet
export function getCellPorts(cell) {
  if (!cell) return [];
  if (cell.type === 'wire') {
    return DIRS.filter((d) => cell.ports?.[d]);
  }
  if (cell.type === 'source') {
    // Orientierung 'v': N = +, S = -  |  'h': E = +, W = -
    return cell.orient === 'h' ? ['E', 'W'] : ['N', 'S'];
  }
  if (
    cell.type === 'lamp' ||
    cell.type === 'switch' ||
    cell.type === 'resistor' ||
    cell.type === 'ammeter'
  ) {
    return cell.orient === 'v' ? ['N', 'S'] : ['E', 'W'];
  }
  return [];
}

// Gauß-Elimination mit Spalten-Pivotisierung für A * x = b
function solveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) continue;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const piv = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / piv;
      if (Math.abs(factor) < 1e-14) continue;
      for (let k = col; k <= n; k++) {
        M[r][k] -= factor * M[col][k];
      }
    }
  }

  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = Math.abs(M[i][i]) > 1e-12 ? sum / M[i][i] : 0;
  }
  return x;
}

/**
 * Löst das gesamte Steckbrett physikalisch exakt nach Ohm & Kirchhoff.
 * Jeder Kachel-Randkontakt zwischen zwei verbundenen Nachbarn ist ein eigener elektrischer Knoten,
 * und jede Draht-Kachel besitzt einen eigenen Mittelpunktknoten mit 0,01 Ohm je Arm ->
 * dadurch erhalten wir EXAKTE Ströme & Richtungen in jedem einzelnen Zweig & T-Stück!
 */
export function solveBoard(board, voltage) {
  const { cols, rows, cells } = board;
  const nodeIds = new Map();
  let nextNode = 0;

  function getNode(key) {
    if (!nodeIds.has(key)) {
      nodeIds.set(key, nextNode++);
    }
    return nodeIds.get(key);
  }

  // Kanonischer Schlüssel für eine Kante zwischen Zelle (c,r) in Richtung d und Nachbarzelle
  function edgeNodeKey(c, r, d) {
    const [dc, dr] = DELTA[d];
    const nc = c + dc;
    const nr = r + dr;
    // Sortierte Kanten-ID, damit beide Nachbarn denselben Knoten teilen
    if (c < nc || (c === nc && r < nr)) {
      return `e:${c},${r}-${nc},${nr}`;
    }
    return `e:${nc},${nr}-${c},${r}`;
  }

  function cellAt(c, r) {
    if (c < 0 || c >= cols || r < 0 || r >= rows) return null;
    return cells[r][c];
  }

  // Hilfsfunktion: prüft, ob Zelle (c,r) über Richtung d tatsächlich mit Nachbar verbunden ist
  function isPortConnected(c, r, d) {
    const cell = cellAt(c, r);
    if (!cell || !getCellPorts(cell).includes(d)) return false;
    const [dc, dr] = DELTA[d];
    const nb = cellAt(c + dc, r + dr);
    if (!nb) return false;
    return getCellPorts(nb).includes(OPPOSITE[d]);
  }

  // Sammle alle 2-Pol-Zweige (Widerstände, Drähte, Schalter, Lampen, Amperemeter) & Spannungsquelle
  const branches = [];
  let sourceInfo = null;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = cells[r][c];
      if (!cell) continue;
      const ports = getCellPorts(cell);

      if (cell.type === 'wire') {
        const centerNode = getNode(`c:${c},${r}`);
        for (const d of ports) {
          if (!isPortConnected(c, r, d)) continue;
          const edgeNode = getNode(edgeNodeKey(c, r, d));
          branches.push({
            kind: 'wireArm',
            c,
            r,
            dir: d,
            a: centerNode,
            b: edgeNode,
            R: 0.002, // idealisierter Kupfer-Leitungswiderstand (schulbuchgenaue Messwerte!)
          });
        }
      } else if (cell.type === 'source') {
        const pPlus = cell.orient === 'h' ? 'E' : 'N';
        const pMinus = cell.orient === 'h' ? 'W' : 'S';
        const nPlus = getNode(edgeNodeKey(c, r, pPlus));
        const nMinus = getNode(edgeNodeKey(c, r, pMinus));
        sourceInfo = { c, r, pPlus, pMinus, nPlus, nMinus, Rint: 0.015 };
      } else if (cell.type === 'lamp') {
        const [pA, pB] = ports;
        const nA = getNode(edgeNodeKey(c, r, pA));
        const nB = getNode(edgeNodeKey(c, r, pB));
        if (cell.installed !== false) {
          branches.push({
            kind: 'lamp',
            c,
            r,
            pA,
            pB,
            a: nA,
            b: nB,
            R: cell.resistance || 15,
          });
        }
      } else if (cell.type === 'switch') {
        const [pA, pB] = ports;
        const nA = getNode(edgeNodeKey(c, r, pA));
        const nB = getNode(edgeNodeKey(c, r, pB));
        if (cell.closed) {
          branches.push({
            kind: 'switch',
            c,
            r,
            pA,
            pB,
            a: nA,
            b: nB,
            R: 0.002,
          });
        }
      } else if (cell.type === 'resistor') {
        const [pA, pB] = ports;
        const nA = getNode(edgeNodeKey(c, r, pA));
        const nB = getNode(edgeNodeKey(c, r, pB));
        branches.push({
          kind: 'resistor',
          c,
          r,
          pA,
          pB,
          a: nA,
          b: nB,
          R: cell.resistance || 30,
        });
      } else if (cell.type === 'ammeter') {
        const [pA, pB] = ports;
        const nA = getNode(edgeNodeKey(c, r, pA));
        const nB = getNode(edgeNodeKey(c, r, pB));
        branches.push({
          kind: 'ammeter',
          c,
          r,
          pA,
          pB,
          a: nA,
          b: nB,
          R: 0.004,
        });
      }
    }
  }

  const result = {
    voltage,
    totalCurrent: 0,
    totalPower: 0,
    shortCircuit: false,
    litCount: 0,
    lampCount: 0,
    // pro Zelle `${c},${r}` -> Messwerte { voltage, current, power, brightness, potential, armCurrents, armPotentials }
    cellData: new Map(),
  };

  if (!sourceInfo || nextNode === 0) {
    return result;
  }

  // Knoten-Potenziale mit GND = sourceInfo.nMinus (V = 0) berechnen
  const gndNode = sourceInfo.nMinus;
  const idxMap = new Int32Array(nextNode).fill(-1);
  let m = 0;
  for (let i = 0; i < nextNode; i++) {
    if (i !== gndNode) idxMap[i] = m++;
  }

  const G = Array.from({ length: m }, () => new Float64Array(m));
  const rhs = new Float64Array(m);

  function stampConductance(u, v, g) {
    const iu = idxMap[u];
    const iv = idxMap[v];
    if (iu >= 0) G[iu][iu] += g;
    if (iv >= 0) G[iv][iv] += g;
    if (iu >= 0 && iv >= 0) {
      G[iu][iv] -= g;
      G[iv][iu] -= g;
    }
  }

  // Winziger Leckleitwert verhindert singuläre Matrizen bei schwebenden Inseln
  for (let i = 0; i < m; i++) {
    G[i][i] += 1e-8;
  }

  // Spannungsquelle als Norton-Äquivalent (U mit Innenwiderstand Rint)
  const gSrc = 1 / sourceInfo.Rint;
  stampConductance(sourceInfo.nPlus, sourceInfo.nMinus, gSrc);
  const iPlus = idxMap[sourceInfo.nPlus];
  if (iPlus >= 0) rhs[iPlus] += voltage * gSrc;

  for (const br of branches) {
    stampConductance(br.a, br.b, 1 / br.R);
  }

  const Vreduced = m > 0 ? solveLinearSystem(G, rhs) : new Float64Array(0);
  const V = new Float64Array(nextNode);
  for (let i = 0; i < nextNode; i++) {
    V[i] = idxMap[i] >= 0 ? Vreduced[idxMap[i]] : 0;
  }

  // Gesamtstrom aus der Quelle
  const vPlus = V[sourceInfo.nPlus];
  const rawTotalCurrent = Math.max(0, (voltage - vPlus) / sourceInfo.Rint);

  // Kurzschluss-Sicherung: Wenn Strom > 8 A (direkte Brücke ohne Verbraucher), schaltet Sicherung ab!
  const SHORT_THRESHOLD = 8.0;
  const isShort = voltage > 0.2 && rawTotalCurrent > SHORT_THRESHOLD;
  result.shortCircuit = isShort;
  result.totalCurrent = isShort ? 0 : rawTotalCurrent;
  result.totalPower = voltage * result.totalCurrent;

  const powerToBrightness = (watts) => {
    if (watts <= 0.015) return 0;
    return Math.min(1.0, Math.pow(watts / 3.4, 0.5));
  };

  // Daten je Zelle zusammenstellen
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = cells[r][c];
      if (!cell) continue;
      const key = `${c},${r}`;
      const ports = getCellPorts(cell);
      const entry = {
        voltage: 0,
        current: 0,
        signedCurrent: 0,
        power: 0,
        brightness: 0,
        potential: 0,
        armCurrents: { N: 0, E: 0, S: 0, W: 0 },
        armPotentials: { N: 0, E: 0, S: 0, W: 0 },
      };

      if (cell.type === 'source') {
        entry.voltage = voltage;
        entry.current = result.totalCurrent;
        entry.power = result.totalPower;
        entry.potential = voltage;
        entry.armPotentials[sourceInfo.pPlus] = isShort ? 0 : vPlus;
        entry.armPotentials[sourceInfo.pMinus] = 0;
        entry.armCurrents[sourceInfo.pPlus] = result.totalCurrent;
        entry.armCurrents[sourceInfo.pMinus] = -result.totalCurrent;
      } else if (cell.type === 'wire') {
        const cId = nodeIds.get(`c:${c},${r}`);
        entry.potential = isShort || cId === undefined ? 0 : V[cId];
      } else if (cell.type === 'lamp') {
        result.lampCount++;
      }

      // Randpotenziale für alle vorhandenen Ports
      for (const d of ports) {
        const eId = nodeIds.get(edgeNodeKey(c, r, d));
        if (eId !== undefined) {
          entry.armPotentials[d] = isShort ? 0 : V[eId];
        }
      }

      result.cellData.set(key, entry);
    }
  }

  // Zweigströme & Leistungen eintragen
  for (const br of branches) {
    const key = `${br.c},${br.r}`;
    const entry = result.cellData.get(key);
    if (!entry) continue;

    const dV = isShort ? 0 : V[br.a] - V[br.b];
    const I = dV / br.R; // positiv = von a nach b (technische Richtung + -> -)

    if (br.kind === 'wireArm') {
      // a = center, b = edge -> I > 0 bedeutet technischer Strom fließt aus Zentrum zum Rand `dir`
      entry.armCurrents[br.dir] = Math.abs(I) > 1e-4 ? I : 0;
    } else {
      const absI = Math.abs(I) > 1e-4 ? Math.abs(I) : 0;
      const absU = Math.abs(dV) > 1e-4 ? Math.abs(dV) : 0;
      entry.signedCurrent = Math.abs(I) > 1e-4 ? I : 0;
      entry.current = absI;
      entry.voltage = absU;
      entry.power = absU * absI;
      entry.potential = isShort ? 0 : (V[br.a] + V[br.b]) * 0.5;
      // Arm-Ströme für Elektronenfluss durch das Bauteil (aus Zentrum Richtung pB = +I, Richtung pA = -I)
      entry.armCurrents[br.pA] = -entry.signedCurrent;
      entry.armCurrents[br.pB] = entry.signedCurrent;

      if (br.kind === 'lamp') {
        entry.brightness = powerToBrightness(entry.power);
        if (entry.brightness > 0.03) result.litCount++;
      }
    }
  }

  return result;
}

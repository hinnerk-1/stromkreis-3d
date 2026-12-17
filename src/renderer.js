// Hochauflösender Taktiler Labor-Steckbrett-Renderer (Dieter Rams / Phywe-Stil + DIN-Schaltplan-Modus)
// 100 % Offline-First Retina Canvas 2D – extrem scharf, tageslichttauglich & 60 FPS auf iPad/Handy
import { DIRS, DELTA, OPPOSITE, getCellPorts } from './solver.js';

const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// Potenzialfarbe (0 V = Kobaltblau -> mittel = Bernstein-Gold -> max U = Signal-Korallrot)
function potentialColor(potential, maxV) {
  if (maxV <= 0.05) return '#6e7b8c';
  const t = Math.max(0, Math.min(1, potential / maxV));
  let r, g, b;
  if (t < 0.5) {
    const k = t * 2;
    r = Math.round(37 + (238 - 37) * k);
    g = Math.round(116 + (164 - 116) * k);
    b = Math.round(232 + (24 - 232) * k);
  } else {
    const k = (t - 0.5) * 2;
    r = Math.round(238 + (232 - 238) * k);
    g = Math.round(164 + (62 - 164) * k);
    b = Math.round(24 + (54 - 24) * k);
  }
  return `rgb(${r}, ${g}, ${b})`;
}

// DIN-Farbringe für typische Widerstände
function resistorBands(ohms) {
  if (ohms <= 15) return ['#7b4b2a', '#2e9e4f', '#22262e']; // braun-grün-schwarz (15)
  if (ohms <= 30) return ['#eb6b24', '#22262e', '#22262e']; // orange-schwarz-schwarz (30)
  return ['#2874d8', '#22262e', '#22262e'];                 // blau-schwarz-schwarz (60)
}

export function createBoardRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  // Animations-Speicher pro Zelle (weiches Schalten, Zeiger-Dämpfung, Elektronen-Phasen)
  const animState = new Map();

  // Aktuelles Layout-Rechteck des Steckbretts (für präzises Hit-Testing in interaction.js!)
  const layout = {
    width: 1,
    height: 1,
    dpr: 1,
    boardX: 0,
    boardY: 0,
    boardW: 1,
    boardH: 1,
    cellSize: 80,
    gridX: 0,
    gridY: 0,
    cols: 7,
    rows: 5,
  };

  function getAnim(key) {
    if (!animState.has(key)) {
      animState.set(key, {
        switchPos: 1,
        lampLift: 0,
        needleVal: 0,
        armPhase: { N: 0, E: 0, S: 0, W: 0 },
      });
    }
    return animState.get(key);
  }

  function resize(w, h, cols, rows, topInset, bottomInset) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    layout.width = w;
    layout.height = h;
    layout.dpr = dpr;
    layout.cols = cols;
    layout.rows = rows;

    const padX = w < 640 ? 12 : 28;
    const availW = Math.max(220, w - padX * 2);
    const availH = Math.max(200, h - topInset - bottomInset);

    const boardPad = w < 640 ? 12 : 20;
    const cellW = (availW - boardPad * 2) / cols;
    const cellH = (availH - boardPad * 2) / rows;
    const cellSize = Math.floor(Math.max(40, Math.min(cellW, cellH, 124)));

    layout.cellSize = cellSize;
    layout.boardW = cellSize * cols + boardPad * 2;
    layout.boardH = cellSize * rows + boardPad * 2;
    layout.boardX = Math.round((w - layout.boardW) * 0.5);
    layout.boardY = Math.round(topInset + (availH - layout.boardH) * 0.5);
    layout.gridX = layout.boardX + boardPad;
    layout.gridY = layout.boardY + boardPad;
  }

  function clientToCell(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const c = Math.floor((x - layout.gridX) / layout.cellSize);
    const r = Math.floor((y - layout.gridY) / layout.cellSize);
    if (c < 0 || c >= layout.cols || r < 0 || r >= layout.rows) return null;
    return { c, r };
  }

  function cellCenter(c, r) {
    return {
      x: layout.gridX + (c + 0.5) * layout.cellSize,
      y: layout.gridY + (r + 0.5) * layout.cellSize,
    };
  }

  function dirOffset(d, dist) {
    const [dc, dr] = DELTA[d];
    return { dx: dc * dist, dy: dr * dist };
  }

  // --- Zeichenroutinen: Steckbrett-Basis ---
  function drawWorkbench(schematic) {
    const { boardX, boardY, boardW, boardH, gridX, gridY, cellSize, cols, rows } = layout;

    // 1. Weicher mehrschichtiger Objektschatten unter dem Laborbrett
    ctx.save();
    ctx.shadowColor = schematic ? 'rgba(24, 34, 48, 0.12)' : 'rgba(42, 34, 24, 0.18)';
    ctx.shadowBlur = schematic ? 22 : 34;
    ctx.shadowOffsetY = schematic ? 8 : 14;
    roundRect(ctx, boardX, boardY, boardW, boardH, 20);
    ctx.fillStyle = schematic ? '#fcfbf8' : '#faf7f0';
    ctx.fill();
    ctx.restore();

    // Feine gefaste Brett-Kante
    roundRect(ctx, boardX, boardY, boardW, boardH, 20);
    ctx.strokeStyle = schematic ? 'rgba(28, 38, 52, 0.20)' : 'rgba(60, 50, 38, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Innenlinie (gefräste Laborkante)
    if (!schematic) {
      roundRect(ctx, boardX + 6, boardY + 6, boardW - 12, boardH - 12, 15);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 2. Raster-Struktur: Millimeter-Linien im Schaltplan, edle Steckbuchsen im Hardware-Modus
    if (schematic) {
      ctx.strokeStyle = 'rgba(34, 62, 102, 0.08)';
      ctx.lineWidth = 1;
      for (let c = 0; c <= cols; c++) {
        const x = gridX + c * cellSize;
        ctx.beginPath();
        ctx.moveTo(x, gridY);
        ctx.lineTo(x, gridY + rows * cellSize);
        ctx.stroke();
      }
      for (let r = 0; r <= rows; r++) {
        const y = gridY + r * cellSize;
        ctx.beginPath();
        ctx.moveTo(gridX, y);
        ctx.lineTo(gridX + cols * cellSize, y);
        ctx.stroke();
      }
    } else {
      // Feines Phywe-Steckbrett-Lochraster
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const { x, y } = cellCenter(c, r);
          const half = cellSize * 0.44;
          // Zarte Kachel-Markierung
          roundRect(ctx, x - half, y - half, half * 2, half * 2, 10);
          ctx.strokeStyle = 'rgba(54, 46, 36, 0.065)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // 4 dezente Steck-Kontaktringe an den Kantenmitten + Zentrumspunkt
          ctx.fillStyle = 'rgba(72, 64, 52, 0.14)';
          ctx.beginPath();
          ctx.arc(x, y, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // --- Zeichenroutine: Leitungen (Hardware-Kanäle oder DIN-Linien) ---
  function drawWireLayer(board, sim, state, dt) {
    const { cols, rows, cells } = board;
    const S = layout.cellSize;
    const half = S * 0.5;
    const wireW = state.schematicMode ? Math.max(2.6, S * 0.036) : Math.max(8, S * 0.125);
    const maxV = Math.max(sim.voltage, 0.05);

    // 1. Kabel-Schatten (nur im Hardware-Modus)
    if (!state.schematicMode) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(40, 32, 22, 0.14)';
      ctx.lineWidth = wireW + 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = cells[r][c];
          if (!cell) continue;
          const ports = getCellPorts(cell);
          const { x, y } = cellCenter(c, r);
          for (const d of ports) {
            const { dx, dy } = dirOffset(d, half);
            ctx.beginPath();
            ctx.moveTo(x, y + 3);
            ctx.lineTo(x + dx, y + dy + 3);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // 2. Kabel-Körper (farbig nach Spannungspotenzial ODER klarer Laborleiter)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = cells[r][c];
        if (!cell) continue;
        const ports = getCellPorts(cell);
        const data = sim.cellData.get(`${c},${r}`);
        const { x, y } = cellCenter(c, r);

        for (const d of ports) {
          const { dx, dy } = dirOffset(d, half);
          const armPot = data ? data.armPotentials[d] : 0;

          if (state.schematicMode) {
            ctx.strokeStyle = state.showPotential ? potentialColor(armPot, maxV) : '#1d2633';
            ctx.lineWidth = wireW;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + dx, y + dy);
            ctx.stroke();
          } else {
            // Äußerer sauberer Leiter-Mantel
            ctx.strokeStyle = state.showPotential ? potentialColor(armPot, maxV) : '#46586e';
            ctx.lineWidth = wireW;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + dx, y + dy);
            ctx.stroke();

            // Innerer heller Glas-/Kupferkanal für Elektronen
            ctx.strokeStyle = state.showPotential
              ? 'rgba(255, 255, 255, 0.28)'
              : 'rgba(232, 241, 250, 0.72)';
            ctx.lineWidth = Math.max(4, wireW * 0.62);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + dx, y + dy);
            ctx.stroke();
          }
        }

        // Knotenpunkt-Akzent bei T-Verzweigungen / Kreuzungen (3 oder 4 Anschlüsse)
        if (cell.type === 'wire' && ports.length >= 3) {
          const pot = data ? data.potential : 0;
          ctx.beginPath();
          ctx.arc(x, y, state.schematicMode ? 4.5 : Math.max(6, wireW * 0.68), 0, Math.PI * 2);
          ctx.fillStyle = state.schematicMode
            ? state.showPotential
              ? potentialColor(pot, maxV)
              : '#1d2633'
            : '#c79e47';
          ctx.fill();
          if (!state.schematicMode) {
            ctx.strokeStyle = '#8b6923';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();

    // 3. Messing-Steckkontakte genau auf den Kachel-Übergängen (Hardware-Look!)
    if (!state.schematicMode) {
      ctx.save();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = cells[r][c];
          if (!cell) continue;
          const ports = getCellPorts(cell);
          const { x, y } = cellCenter(c, r);
          for (const d of ['E', 'S']) {
            if (!ports.includes(d)) continue;
            const [dc, dr] = DELTA[d];
            const nb = cells[r + dr]?.[c + dc];
            if (!nb || !getCellPorts(nb).includes(OPPOSITE[d])) continue;
            const { dx, dy } = dirOffset(d, half);
            ctx.beginPath();
            ctx.arc(x + dx, y + dy, Math.max(3.2, S * 0.044), 0, Math.PI * 2);
            ctx.fillStyle = '#d4ab52';
            ctx.fill();
            ctx.strokeStyle = 'rgba(84, 62, 18, 0.65)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // 4. Live-Elektronenbewegung (- -> +) mit exakter Zweig-Geschwindigkeit!
    if (state.showElectrons) {
      ctx.save();
      const eRadius = state.schematicMode ? Math.max(3.0, S * 0.036) : Math.max(3.6, S * 0.046);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = cells[r][c];
          if (!cell) continue;
          const key = `${c},${r}`;
          const anim = getAnim(key);
          const data = sim.cellData.get(key);
          const ports = getCellPorts(cell);
          const { x, y } = cellCenter(c, r);

          for (const d of ports) {
            const [dc, dr] = DELTA[d];
            const nb = cells[r + dr]?.[c + dc];
            if (!nb || !getCellPorts(nb).includes(OPPOSITE[d])) continue;

            // Technischer Strom I > 0 fließt aus Zentrum zum Rand `d`.
            // Physikalische Elektronen (- -> +) fließen ENTGEGENGESETZT (-I)!
            const techI = data ? data.armCurrents[d] || 0 : 0;
            const electronVel = -techI * 2.15; // Zellen-Halbwege pro Sekunde
            anim.armPhase[d] = (anim.armPhase[d] + electronVel * dt) % 1;
            if (anim.armPhase[d] < 0) anim.armPhase[d] += 1;

            const { dx, dy } = dirOffset(d, half);
            // 2 Elektronen pro Kachel-Arm -> gleichmäßige Dichte im gesamten Metallleiter!
            const count = cell.type === 'wire' ? 2 : 1;
            for (let k = 0; k < count; k++) {
              const frac = (k + anim.armPhase[d]) / count;
              // Bei Bauteilen nur außerhalb des Gehäuses auf den Anschlussstummeln zeichnen
              if (cell.type !== 'wire' && frac < 0.45) continue;
              const ex = x + dx * frac;
              const ey = y + dy * frac;

              ctx.beginPath();
              ctx.arc(ex, ey, eRadius, 0, Math.PI * 2);
              ctx.fillStyle = Math.abs(techI) > 0.004 ? '#0284c7' : '#64748b';
              ctx.fill();

              // Feiner weißer Glanzpunkt auf dem Elektron
              ctx.beginPath();
              ctx.arc(ex - eRadius * 0.28, ey - eRadius * 0.28, eRadius * 0.34, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
              ctx.fill();
            }
          }
        }
      }
      ctx.restore();
    }
  }

  // --- Zeichenroutinen: Taktile Hardware-Module & DIN-Schaltzeichen ---
  function drawModuleBase(x, y, S, isSelected, isHovered) {
    const pad = S * 0.11;
    const w = S - pad * 2;
    const r = Math.max(8, S * 0.13);

    ctx.save();
    ctx.shadowColor = isSelected ? 'rgba(2, 132, 199, 0.30)' : 'rgba(42, 34, 24, 0.16)';
    ctx.shadowBlur = isSelected ? 16 : 12;
    ctx.shadowOffsetY = 5;
    roundRect(ctx, x - w * 0.5, y - w * 0.5, w, w, r);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    roundRect(ctx, x - w * 0.5, y - w * 0.5, w, w, r);
    ctx.strokeStyle = isSelected
      ? '#0284c7'
      : isHovered
      ? 'rgba(2, 132, 199, 0.65)'
      : 'rgba(54, 46, 36, 0.15)';
    ctx.lineWidth = isSelected ? 2.4 : isHovered ? 2 : 1.2;
    ctx.stroke();

    return w;
  }

  function drawSource(x, y, S, cell, sim, isSelected, isHovered, schematic) {
    const isH = cell.orient === 'h';
    if (schematic) {
      // DIN-Schaltzeichen Gleichspannungsquelle (langer dünner + Strich, kurzer dicker - Strich)
      ctx.save();
      ctx.translate(x, y);
      if (!isH) ctx.rotate(-Math.PI * 0.5);
      // Unterbrechung der Linie
      ctx.fillStyle = '#fcfbf8';
      ctx.fillRect(-S * 0.16, -S * 0.34, S * 0.32, S * 0.68);

      // + Pol (rechts bei horizontal, oben bei vertikal)
      ctx.strokeStyle = '#1d2633';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(S * 0.08, -S * 0.28);
      ctx.lineTo(S * 0.08, S * 0.28);
      ctx.stroke();

      // - Pol (kurz & dick)
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(-S * 0.08, -S * 0.15);
      ctx.lineTo(-S * 0.08, S * 0.15);
      ctx.stroke();

      // + / - Zeichen
      ctx.fillStyle = '#d93832';
      ctx.font = `700 ${Math.round(S * 0.17)}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', S * 0.23, -S * 0.22);
      ctx.fillStyle = '#2574e8';
      ctx.fillText('−', -S * 0.23, -S * 0.22);
      ctx.restore();
      return;
    }

    // Hardware: Edles Dieter-Rams/Braun-Labornetzgerät in Mattschwarz
    const w = S * 0.84;
    const r = Math.max(10, S * 0.14);
    ctx.save();
    ctx.shadowColor = isSelected ? 'rgba(2, 132, 199, 0.35)' : 'rgba(24, 20, 16, 0.26)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, x - w * 0.5, y - w * 0.5, w, w, r);
    ctx.fillStyle = '#232831';
    ctx.fill();
    ctx.restore();

    roundRect(ctx, x - w * 0.5, y - w * 0.5, w, w, r);
    ctx.strokeStyle = sim.shortCircuit
      ? '#ef4444'
      : isSelected
      ? '#38bdf8'
      : isHovered
      ? 'rgba(56, 189, 248, 0.7)'
      : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = sim.shortCircuit || isSelected ? 2.5 : 1.4;
    ctx.stroke();

    // Knackiges kleines OLED-Fenster in der Mitte (skaliert sauber auch auf 390px-Handys!)
    const lcdW = w * 0.80;
    const lcdH = w * 0.44;
    roundRect(ctx, x - lcdW * 0.5, y - lcdH * 0.5, lcdW, lcdH, 5);
    ctx.fillStyle = '#0d1520';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (sim.shortCircuit) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = `700 ${Math.max(7.5, Math.round(S * 0.125))}px ui-monospace, monospace`;
      ctx.fillText('KURZ-', x, y - lcdH * 0.18);
      ctx.fillText('SCHLUSS', x, y + lcdH * 0.22);
    } else {
      ctx.fillStyle = '#6be2ff';
      ctx.font = `700 ${Math.max(8.5, Math.round(S * 0.165))}px ui-monospace, monospace`;
      ctx.fillText(`${fmt(sim.voltage, 1)} V`, x, y - lcdH * 0.18);

      ctx.fillStyle = sim.totalCurrent > 0.005 ? '#5af2b8' : '#7389a3';
      ctx.font = `600 ${Math.max(7.5, Math.round(S * 0.135))}px ui-monospace, monospace`;
      ctx.fillText(`${fmt(sim.totalCurrent, 2)} A`, x, y + lcdH * 0.24);
    }

    // Rote + Buchse & Blaue - Buchse an den Pol-Seiten
    const pPlus = isH ? 'E' : 'N';
    const pMinus = isH ? 'W' : 'S';
    const poleDist = w * 0.39;
    const poleR = Math.max(5.0, S * 0.088);

    const drawPole = (dir, color, sym) => {
      const { dx, dy } = dirOffset(dir, poleDist);
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, poleR, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(poleR * 1.45)}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sym, x + dx, y + dy + 0.5);
    };
    drawPole(pPlus, '#e54038', '+');
    drawPole(pMinus, '#2574e8', '−');
  }

  function drawLamp(x, y, S, cell, data, anim, dt, isSelected, isHovered, schematic) {
    const installed = cell.installed !== false;
    const targetLift = installed ? 0 : 1;
    anim.lampLift += (targetLift - anim.lampLift) * Math.min(1, dt * 12);

    const b = data ? data.brightness : 0;

    if (schematic) {
      // DIN-Schaltzeichen Glühlampe (Kreis mit X)
      const rad = S * 0.24;
      if (b > 0.02) {
        const g = ctx.createRadialGradient(x, y, rad * 0.2, x, y, S * 0.52);
        g.addColorStop(0, `rgba(255, 204, 51, ${0.55 * b})`);
        g.addColorStop(1, 'rgba(255, 204, 51, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, S * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = b > 0.02 ? `rgba(255, 240, 168, ${0.4 + 0.6 * b})` : '#fcfbf8';
      ctx.fill();
      ctx.strokeStyle = installed ? '#1d2633' : '#b45309';
      ctx.lineWidth = 2.4;
      if (!installed) ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      const d = rad * 0.707;
      ctx.beginPath();
      ctx.moveTo(x - d, y - d);
      ctx.lineTo(x + d, y + d);
      ctx.moveTo(x + d, y - d);
      ctx.lineTo(x - d, y + d);
      ctx.stroke();
      return;
    }

    // Hardware: Taktiles Keramik-Modul + leuchtende Glasbirne + Spiral-Glühwendel!
    drawModuleBase(x, y, S, isSelected, isHovered);

    // Messing-Fassungsring in der Mitte
    const sockR = S * 0.24;
    ctx.beginPath();
    ctx.arc(x, y, sockR, 0, Math.PI * 2);
    ctx.fillStyle = '#e7e2d7';
    ctx.fill();
    ctx.strokeStyle = '#c49b44';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Wenn herausgedreht: sichtbare offene Messing-Kontakte im Fassungsboden
    if (anim.lampLift > 0.05) {
      ctx.beginPath();
      ctx.arc(x, y, sockR * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = '#b99038';
      ctx.fill();
    }

    // Warmes Leucht-Halo über dem gesamten Modul, skaliert nach echter Leistung!
    if (b > 0.02) {
      const haloR = S * (0.52 + b * 0.52);
      const halo = ctx.createRadialGradient(x, y, S * 0.04, x, y, haloR);
      halo.addColorStop(0.0, `rgba(255, 250, 210, ${0.88 * b})`);
      halo.addColorStop(0.32, `rgba(255, 200, 62, ${0.52 * b})`);
      halo.addColorStop(0.7, `rgba(255, 148, 28, ${0.18 * b})`);
      halo.addColorStop(1.0, 'rgba(255, 130, 20, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glaskolben (hebt sich bei herausgedrehter Birne sichtbar seitlich hoch + Schatten!)
    const liftPx = anim.lampLift * S * 0.22;
    const bx = x + liftPx * 0.75;
    const by = y - liftPx;
    const bulbR = S * (0.26 + anim.lampLift * 0.03);

    ctx.save();
    ctx.shadowColor = 'rgba(38, 30, 20, 0.22)';
    ctx.shadowBlur = 8 + anim.lampLift * 14;
    ctx.shadowOffsetX = anim.lampLift * 6;
    ctx.shadowOffsetY = 3 + anim.lampLift * 10;

    const glassGrad = ctx.createRadialGradient(
      bx - bulbR * 0.3,
      by - bulbR * 0.3,
      bulbR * 0.08,
      bx,
      by,
      bulbR
    );
    if (b > 0.02) {
      glassGrad.addColorStop(0, `rgba(255, 255, 242, ${0.88 + 0.12 * b})`);
      glassGrad.addColorStop(0.55, `rgba(255, 224, 122, ${0.55 + 0.35 * b})`);
      glassGrad.addColorStop(1, `rgba(240, 174, 52, ${0.35 + 0.35 * b})`);
    } else {
      glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      glassGrad.addColorStop(0.65, 'rgba(218, 228, 238, 0.52)');
      glassGrad.addColorStop(1, 'rgba(176, 190, 206, 0.62)');
    }
    ctx.beginPath();
    ctx.arc(bx, by, bulbR, 0, Math.PI * 2);
    ctx.fillStyle = glassGrad;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(bx, by, bulbR, 0, Math.PI * 2);
    ctx.strokeStyle = b > 0.02 ? 'rgba(232, 160, 32, 0.72)' : 'rgba(92, 108, 128, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Feine Wolfram-Glühwendel im Inneren
    ctx.save();
    ctx.strokeStyle = b > 0.02 ? '#fffef2' : '#6b7582';
    ctx.lineWidth = b > 0.02 ? 2.6 : 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(bx, by, bulbR * 0.42, Math.PI * 0.9, Math.PI * 2.1);
    ctx.stroke();
    ctx.restore();

    // Glas-Glanzpunkt
    ctx.beginPath();
    ctx.ellipse(bx - bulbR * 0.34, by - bulbR * 0.32, bulbR * 0.22, bulbR * 0.12, -0.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fill();
  }

  function drawSwitch(x, y, S, cell, anim, dt, isSelected, isHovered, schematic) {
    const target = cell.closed ? 1 : 0;
    anim.switchPos += (target - anim.switchPos) * Math.min(1, dt * 15);
    const angle = (1 - anim.switchPos) * -0.68; // 0 = geschlossen, -0.68 rad = aufgeklappt
    const isV = cell.orient === 'v';

    if (schematic) {
      ctx.save();
      ctx.translate(x, y);
      if (isV) ctx.rotate(Math.PI * 0.5);
      ctx.fillStyle = '#fcfbf8';
      ctx.fillRect(-S * 0.24, -S * 0.28, S * 0.48, S * 0.56);

      // Zwei Schaltkontakte
      const span = S * 0.22;
      ctx.strokeStyle = '#1d2633';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-span, 0);
      ctx.lineTo(-span + Math.cos(angle) * span * 2, Math.sin(angle) * span * 2);
      ctx.stroke();

      [-span, span].forEach((px) => {
        ctx.beginPath();
        ctx.arc(px, 0, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#fcfbf8';
        ctx.fill();
        ctx.strokeStyle = '#1d2633';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      ctx.restore();
      return;
    }

    // Hardware: Präzisions-Messingschalter mit Dieter-Rams-Orange-Knauf!
    drawModuleBase(x, y, S, isSelected, isHovered);

    ctx.save();
    ctx.translate(x, y);
    if (isV) ctx.rotate(Math.PI * 0.5);

    const span = S * 0.24;
    // Zwei Messing-Kontaktbolzen
    [-span, span].forEach((px) => {
      ctx.beginPath();
      ctx.arc(px, 0, S * 0.068, 0, Math.PI * 2);
      ctx.fillStyle = '#d4aa4c';
      ctx.fill();
      ctx.strokeStyle = '#8b6820';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // Beweglicher Kupfer-Hebel
    ctx.save();
    ctx.translate(-span, 0);
    ctx.rotate(angle);

    ctx.strokeStyle = '#b97a2d';
    ctx.lineWidth = Math.max(5, S * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(span * 2.05, 0);
    ctx.stroke();

    // Taktiler orangeroter Griffknauf (Dieter-Rams-Akzent!)
    ctx.beginPath();
    ctx.arc(span * 2.08, 0, Math.max(6.5, S * 0.095), 0, Math.PI * 2);
    ctx.fillStyle = cell.closed ? '#e85d26' : '#f59e0b';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawResistor(x, y, S, cell, isSelected, isHovered, schematic) {
    const ohms = cell.resistance || 30;
    const isV = cell.orient === 'v';

    if (schematic) {
      ctx.save();
      ctx.translate(x, y);
      if (isV) ctx.rotate(Math.PI * 0.5);
      const rw = S * 0.46;
      const rh = S * 0.20;
      ctx.fillStyle = '#fcfbf8';
      ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
      ctx.strokeStyle = '#1d2633';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-rw * 0.5, -rh * 0.5, rw, rh);

      ctx.fillStyle = '#1d2633';
      ctx.font = `600 ${Math.max(10, Math.round(S * 0.13))}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${ohms}Ω`, 0, -rh * 0.5 - S * 0.12);
      ctx.restore();
      return;
    }

    drawModuleBase(x, y, S, isSelected, isHovered);

    ctx.save();
    ctx.translate(x, y);
    if (isV) ctx.rotate(Math.PI * 0.5);

    const rw = S * 0.52;
    const rh = S * 0.24;
    // Keramik-Körper
    roundRect(ctx, -rw * 0.5, -rh * 0.5, rw, rh, rh * 0.35);
    ctx.fillStyle = '#ecd8b4';
    ctx.fill();
    ctx.strokeStyle = '#b49768';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 3 DIN-Farbringe
    const bands = resistorBands(ohms);
    bands.forEach((col, i) => {
      const bx = -rw * 0.24 + i * rw * 0.17;
      ctx.fillStyle = col;
      ctx.fillRect(bx, -rh * 0.46, rw * 0.085, rh * 0.92);
    });
    // Toleranzring Gold
    ctx.fillStyle = '#d4a63a';
    ctx.fillRect(rw * 0.24, -rh * 0.46, rw * 0.06, rh * 0.92);

    ctx.restore();

    // Kompakter Ohm-Aufdruck unterhalb des Bauteils
    ctx.fillStyle = '#525f70';
    ctx.font = `700 ${Math.max(9.5, Math.round(S * 0.125))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${ohms} Ω`, x, y + S * 0.27);
  }

  function drawAmmeter(x, y, S, data, anim, dt, isSelected, isHovered, schematic) {
    const current = data ? data.current : 0;
    // Sanfte Zeiger-Dämpfung wie bei einem echten Drehspulinstrument!
    anim.needleVal += (current - anim.needleVal) * Math.min(1, dt * 10);

    if (schematic) {
      const rad = S * 0.24;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = '#fcfbf8';
      ctx.fill();
      ctx.strokeStyle = '#1d2633';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = '#1d2633';
      ctx.font = `700 ${Math.round(S * 0.22)}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('A', x, y + 1);
      return;
    }

    // Hardware: Rundes analoges Zeiger-Amperemeter + digitaler Wert!
    drawModuleBase(x, y, S, isSelected, isHovered);

    const dialR = S * 0.32;
    ctx.beginPath();
    ctx.arc(x, y, dialR, 0, Math.PI * 2);
    ctx.fillStyle = '#f8f6f0';
    ctx.fill();
    ctx.strokeStyle = '#394657';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Skalenbogen (-135° bis -45°)
    ctx.strokeStyle = '#9aa6b5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y + dialR * 0.18, dialR * 0.72, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.stroke();

    // Skalenstriche
    for (let i = 0; i <= 4; i++) {
      const a = -Math.PI * 0.82 + (i / 4) * Math.PI * 0.64;
      const cx = x;
      const cy = y + dialR * 0.18;
      ctx.strokeStyle = i === 4 ? '#dc2626' : '#475569';
      ctx.lineWidth = i % 2 === 0 ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * dialR * 0.58, cy + Math.sin(a) * dialR * 0.58);
      ctx.lineTo(cx + Math.cos(a) * dialR * 0.74, cy + Math.sin(a) * dialR * 0.74);
      ctx.stroke();
    }

    // Schwingende rote Messnadel (Skala 0 .. 1.6 A)
    const norm = Math.min(1, anim.needleVal / 1.6);
    const needleAngle = -Math.PI * 0.82 + norm * Math.PI * 0.64;
    const pivotY = y + dialR * 0.18;
    ctx.strokeStyle = '#e53935';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, pivotY);
    ctx.lineTo(x + Math.cos(needleAngle) * dialR * 0.68, pivotY + Math.sin(needleAngle) * dialR * 0.68);
    ctx.stroke();

    // Nadel-Drehpunkt
    ctx.beginPath();
    ctx.arc(x, pivotY, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#232831';
    ctx.fill();

    // Digitaler Live-Stromwert im unteren Skalenfeld
    ctx.fillStyle = '#1e293b';
    ctx.font = `700 ${Math.max(7.2, Math.round(S * 0.115))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(S < 62 ? `${fmt(current, 2)}A` : `${fmt(current, 2)} A`, x, y + dialR * 0.56);
  }

  // Kompakte Messwert-Plakette unter Lampen & Amperemetern (skaliert sauber für Mobil!)
  function drawValuePill(x, y, text) {
    const compact = layout.cellSize < 66;
    ctx.save();
    ctx.font = compact
      ? '600 9px ui-monospace, SFMono-Regular, Menlo, monospace'
      : '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = ctx.measureText(text).width;
    const pw = tw + (compact ? 8 : 12);
    const ph = compact ? 15 : 18;
    roundRect(ctx, x - pw * 0.5, y - ph * 0.5, pw, ph, ph * 0.5);
    ctx.fillStyle = 'rgba(28, 36, 48, 0.88)';
    ctx.fill();
    ctx.fillStyle = '#f5f8fc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  // --- Haupt-Renderfunktion ---
  function render(state, sim, dt) {
    const { width, height, dpr, cols, rows, cellSize } = layout;
    const { cells } = state.board;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    drawWorkbench(state.schematicMode);

    // Hover-Vorschau beim Bauen (zeigt sofort, wo das Bauteil/Kabel landet!)
    if (state.hoveredCell && state.tool !== 'interact') {
      const { c, r } = state.hoveredCell;
      const { x, y } = cellCenter(c, r);
      const half = cellSize * 0.45;
      roundRect(ctx, x - half, y - half, half * 2, half * 2, 12);
      ctx.fillStyle =
        state.tool === 'erase' ? 'rgba(232, 69, 60, 0.14)' : 'rgba(2, 132, 199, 0.12)';
      ctx.fill();
      ctx.strokeStyle =
        state.tool === 'erase' ? 'rgba(232, 69, 60, 0.65)' : 'rgba(2, 132, 199, 0.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Leitungen + Elektronen zeichnen
    drawWireLayer(state.board, sim, state, dt);

    // Alle Bauteile zeichnen
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = cells[r][c];
        if (!cell || cell.type === 'wire') continue;
        const key = `${c},${r}`;
        const anim = getAnim(key);
        const data = sim.cellData.get(key);
        const { x, y } = cellCenter(c, r);
        const isSelected = state.selectedCell?.c === c && state.selectedCell?.r === r;
        const isHovered = state.hoveredCell?.c === c && state.hoveredCell?.r === r;

        if (cell.type === 'source') {
          drawSource(x, y, cellSize, cell, sim, isSelected, isHovered, state.schematicMode);
        } else if (cell.type === 'lamp') {
          drawLamp(x, y, cellSize, cell, data, anim, dt, isSelected, isHovered, state.schematicMode);
        } else if (cell.type === 'switch') {
          drawSwitch(x, y, cellSize, cell, anim, dt, isSelected, isHovered, state.schematicMode);
        } else if (cell.type === 'resistor') {
          drawResistor(x, y, cellSize, cell, isSelected, isHovered, state.schematicMode);
        } else if (cell.type === 'ammeter') {
          drawAmmeter(x, y, cellSize, data, anim, dt, isSelected, isHovered, state.schematicMode);
        }
      }
    }

    // Kompakte Live-Messwerte an Lampen (und im Schaltplan an Quelle & Amperemeter)
    if (state.showValues) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = cells[r][c];
          if (!cell) continue;
          const data = sim.cellData.get(`${c},${r}`);
          const { x, y } = cellCenter(c, r);
          if (cell.type === 'lamp') {
            const compact = cellSize < 66;
            const txt =
              cell.installed === false
                ? 'offen'
                : compact
                ? `${fmt(data?.voltage || 0, 1)}V·${fmt(data?.current || 0, 2)}A`
                : `${fmt(data?.voltage || 0, 1)} V · ${fmt(data?.current || 0, 2)} A`;
            drawValuePill(x, y + cellSize * 0.45, txt);
          } else if (cell.type === 'ammeter' && state.schematicMode) {
            drawValuePill(x, y + cellSize * 0.40, `${fmt(data?.current || 0, 2)} A`);
          } else if (cell.type === 'source' && state.schematicMode) {
            drawValuePill(x, y + cellSize * 0.42, `${fmt(sim.voltage, 1)} V · ${fmt(sim.totalCurrent, 2)} A`);
          }
        }
      }
    }

    ctx.restore();
  }

  return {
    layout,
    resize,
    clientToCell,
    cellCenter,
    render,
  };
}

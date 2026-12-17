// UI-Steuerung für das taktile Stromkreis-Labor (Vorlagen, Werkzeuge, Spannung, Info-Karte)
const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');

function describeCell(cell, data, sim) {
  if (!cell) return null;
  if (cell.type === 'source') {
    return {
      title: 'Spannungsquelle (DC)',
      sub: sim.shortCircuit
        ? 'Kurzschluss! Sicherung ausgelöst'
        : `U = ${fmt(sim.voltage, 1)} V · I_ges = ${fmt(sim.totalCurrent, 2)} A · P = ${fmt(sim.totalPower, 2)} W`,
      body: sim.shortCircuit
        ? 'Plus- und Minuspol sind ohne Verbraucher direkt verbunden. Der extrem hohe Strom hat die elektronische Sicherung ausgelöst – füge eine Lampe oder einen Widerstand ein.'
        : 'Liefert die elektrische Spannung U als Antrieb für die freien Elektronen im Leiterkreis. Tipp: Mit einem Bauteil-Werkzeug auf die Quelle tippen dreht sie um 90°.',
    };
  }
  if (cell.type === 'lamp') {
    const installed = cell.installed !== false;
    return {
      title: 'Glühlampe',
      sub: !installed
        ? 'Herausgedreht · Kontakt unterbrochen'
        : `U = ${fmt(data?.voltage || 0, 1)} V · I = ${fmt(data?.current || 0, 2)} A · R = ${cell.resistance || 15} Ω`,
      body: !installed
        ? 'Die Glühlampe ist aus der Fassung gedreht. In einer Reihenschaltung erlöschen dadurch alle Lampen; in einer Parallelschaltung leuchten die anderen Zweige einfach weiter.'
        : 'Wandelt elektrische Energie in Licht und Wärme um. Klick im Test-Modus schraubt die Birne heraus – so lässt sich Reihe vs. Parallel direkt erforschen.',
    };
  }
  if (cell.type === 'switch') {
    return {
      title: 'Schalter',
      sub: cell.closed ? 'Geschlossen · Stromkreis leitend' : 'Offen · Stromkreis unterbrochen',
      body: cell.closed
        ? 'Der Metallkontakt schließt den Stromkreis. Klicke erneut, um den Schalter zu öffnen.'
        : 'Der Stromkreis ist an dieser Stelle unterbrochen. Die Elektronen bleiben überall im Draht vorhanden, fließen aber nicht mehr gerichtet weiter.',
    };
  }
  if (cell.type === 'resistor') {
    return {
      title: `Widerstand (${cell.resistance || 30} Ω)`,
      sub: `U = ${fmt(data?.voltage || 0, 1)} V · I = ${fmt(data?.current || 0, 2)} A`,
      body: 'Begrenzt die Stromstärke nach dem Ohmschen Gesetz (I = U / R). Ein Klick im Test-Modus schaltet den Widerstand zwischen 15 Ω, 30 Ω und 60 Ω um.',
    };
  }
  if (cell.type === 'ammeter') {
    return {
      title: 'Amperemeter (Strommesser)',
      sub: `Messwert: I = ${fmt(data?.current || 0, 2)} A`,
      body: 'Misst die elektrische Stromstärke direkt in diesem Leitungszweig. Stecke ein Amperemeter in den Hauptzweig und eines in einen Nebenzweig, um die Stromaufteilung zu vergleichen!',
    };
  }
  return null;
}

export function createUI(store) {
  const els = {
    presetBtns: Array.from(document.querySelectorAll('[data-preset]')),
    viewBtns: Array.from(document.querySelectorAll('[data-toggle]')),
    toolBtns: Array.from(document.querySelectorAll('[data-tool]')),
    slider: document.getElementById('voltage-slider'),
    readout: document.getElementById('voltage-readout'),
    statusBanner: document.getElementById('short-banner'),
    toolHint: document.getElementById('tool-hint'),
    infoCard: document.getElementById('hud-info'),
    infoTitle: document.getElementById('info-title'),
    infoSub: document.getElementById('info-sub'),
    infoBody: document.getElementById('info-body'),
    infoRotate: document.getElementById('info-rotate'),
    infoClose: document.getElementById('info-close'),
  };

  els.presetBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.loadPreset(btn.dataset.preset);
    });
  });

  els.viewBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.toggleFlag(btn.dataset.toggle);
    });
  });

  els.toolBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.setTool(btn.dataset.tool);
    });
  });

  if (els.slider) {
    els.slider.addEventListener('input', (e) => {
      store.setVoltage(parseFloat(e.target.value));
    });
  }

  if (els.infoRotate) {
    els.infoRotate.addEventListener('click', (e) => {
      e.stopPropagation();
      const sel = store.state.selectedCell;
      if (!sel) return;
      const cell = store.state.board.cells[sel.r]?.[sel.c];
      if (!cell || cell.type === 'wire') return;
      store.placeComponent(sel.c, sel.r, cell.type);
    });
  }

  if (els.infoClose) {
    els.infoClose.addEventListener('click', (e) => {
      e.stopPropagation();
      store.setSelectedCell(null);
    });
  }

  // Tastaturkürzel
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === '1') store.setTool('interact');
    else if (e.key === '2') store.setTool('wire');
    else if (e.key === '3') store.setTool('lamp');
    else if (e.key === '4') store.setTool('switch');
    else if (e.key === '5') store.setTool('resistor');
    else if (e.key === '6') store.setTool('ammeter');
    else if (e.key === '7' || e.key === 'Backspace') store.setTool('erase');
    else if (e.key === 'Escape') store.setSelectedCell(null);
  });

  const TOOL_HINTS = {
    interact: 'Tippe auf Schalter (umlegen), Lampen (herausdrehen) oder Bauteile (Messwerte)',
    wire: 'Ziehe über das Steckbrett, um Kabel, Ecken & Verzweigungen zu verlegen',
    lamp: 'Tippe auf ein Feld für eine Glühlampe · erneuter Tipp dreht sie um 90°',
    switch: 'Tippe auf ein Feld für einen Schalter · erneuter Tipp dreht ihn um 90°',
    resistor: 'Tippe auf ein Feld für einen Widerstand · erneuter Tipp dreht ihn um 90°',
    ammeter: 'Tippe auf ein Feld für ein Zeiger-Amperemeter · misst live den Zweigstrom',
    erase: 'Tippe oder ziehe über Kabel und Bauteile, um sie zu entfernen',
  };

  function sync(state, sim) {
    els.presetBtns.forEach((btn) => {
      const active = btn.dataset.preset === state.preset;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    els.viewBtns.forEach((btn) => {
      const active = Boolean(state[btn.dataset.toggle]);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    els.toolBtns.forEach((btn) => {
      const active = btn.dataset.tool === state.tool;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    if (els.slider) {
      if (document.activeElement !== els.slider) {
        els.slider.value = state.voltage.toFixed(1);
      }
      els.slider.style.setProperty('--val', `${((state.voltage / 12) * 100).toFixed(1)}%`);
    }

    if (els.readout && sim) {
      const uStr = fmt(sim.voltage, 1);
      const iStr = fmt(sim.totalCurrent, 2);
      els.readout.innerHTML = sim.shortCircuit
        ? `<span class="val-danger">Kurzschluss!</span>`
        : `<span><b>${uStr} V</b></span><span class="sep">·</span><span><b>${iStr} A</b></span>`;
    }

    if (els.statusBanner && sim) {
      els.statusBanner.hidden = !sim.shortCircuit;
    }

    if (els.toolHint) {
      els.toolHint.textContent = TOOL_HINTS[state.tool] || '';
    }

    // Info-Karte
    if (els.infoCard && sim) {
      const sel = state.selectedCell;
      const cell = sel ? state.board.cells[sel.r]?.[sel.c] : null;
      const data = sel ? sim.cellData.get(`${sel.c},${sel.r}`) : null;
      const info = describeCell(cell, data, sim);
      if (info) {
        els.infoTitle.textContent = info.title;
        els.infoSub.textContent = info.sub;
        els.infoBody.textContent = info.body;
        if (els.infoRotate) {
          els.infoRotate.hidden = !cell || cell.type === 'wire';
        }
        els.infoCard.hidden = false;
      } else {
        els.infoCard.hidden = true;
      }
    }
  }

  return { sync };
}

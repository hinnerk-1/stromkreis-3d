// 3D-projizierte Anatomie-/Bauteil-Pins mit Live-Messwerten (U, I, R) im 3-Wege-Modus (Punkte / Alle / Aus)
import THREE from './three.js';

const fmt = (val, digits = 1) => val.toFixed(digits).replace('.', ',');

export function getCircuitInfo(id, state, sim) {
  if (id === 'quelle') {
    const rStr = Number.isFinite(sim.totalResistance) ? `${fmt(sim.totalResistance, 1)} Ω` : '∞ (offen)';
    return {
      title: 'Spannungsquelle (DC)',
      sub: `U = ${fmt(sim.voltage, 1)} V · I = ${fmt(sim.totalCurrent, 2)} A · R_ges = ${rStr}`,
      body:
        'Die Spannungsquelle liefert den elektrischen Antrieb (Spannung U in Volt). Sie stößt die negativ geladenen Elektronen am Minuspol (−) ab und zieht sie am Pluspol (+) an – verbraucht sie aber nicht.',
    };
  }

  if (id === 'schalter') {
    return {
      title: 'Schalter',
      sub: state.switchClosed ? 'Geschlossen · Stromkreis leitend' : 'Offen · Stromkreis unterbrochen',
      body: state.switchClosed
        ? 'Der Kontakt ist geschlossen – die Elektronen können im gesamten Leiterkreis gerichtet fließen. Klick auf den 3D-Schalter öffnet den Stromkreis.'
        : 'Der Stromkreis ist unterbrochen. Wichtig: Die Elektronen bleiben überall im Metalldraht vorhanden, bewegen sich aber nicht mehr gerichtet weiter.',
    };
  }

  if (id === 'knoten') {
    const branchStr = sim.lamps.map((l, idx) => `I${idx + 1} = ${fmt(l.current, 2)} A`).join(' + ');
    return {
      title: 'Verzweigung (Knotenpunkt)',
      sub: `I_ges = ${fmt(sim.totalCurrent, 2)} A = ${branchStr}`,
      body:
        'An einer Verzweigung teilt sich der Elektronenstrom auf die parallelen Zweige auf. Die Gesamtstromstärke im Hauptzweig ist immer genauso groß wie die Summe der Teilstromstärken.',
    };
  }

  if (id && id.startsWith('lampe_')) {
    const idx = parseInt(id.split('_')[1], 10);
    const lamp = sim.lamps[idx];
    if (!lamp) return null;

    const status = !lamp.installed
      ? 'Herausgedreht (Kontakt offen)'
      : lamp.brightness > 0.02
      ? `U = ${fmt(lamp.voltage, 1)} V · I = ${fmt(lamp.current, 2)} A · P = ${fmt(lamp.power, 2)} W`
      : `Aus · 0,0 V · 0,00 A · R = ${lamp.resistance} Ω`;

    let explanation = '';
    if (!lamp.installed) {
      explanation =
        state.circuitType === 'parallel'
          ? 'Diese Lampe ist herausgedreht. Da es eine Parallelschaltung ist, bleiben die übrigen Zweige geschlossen und leuchten unverändert hell weiter.'
          : 'Diese Lampe ist herausgedreht – damit ist die einzige Leitung unterbrochen. In einer Reihenschaltung erlöschen sofort alle Lampen.';
    } else if (state.circuitType === 'series') {
      explanation = `In der Reihenschaltung teilt sich die Gesamtspannung (${fmt(sim.voltage, 1)} V) gleichmäßig auf alle ${sim.lampCount} Lampen auf (je ${fmt(lamp.voltage, 1)} V). Durch jede Lampe fließt derselbe Strom. Klick auf die 3D-Birne dreht sie heraus.`;
    } else if (state.circuitType === 'parallel') {
      explanation = `In der Parallelschaltung liegt an jeder eingeschraubten Lampe die volle Quellenspannung (${fmt(lamp.voltage, 1)} V) an – deshalb leuchten alle Lampen voll hell. Klick auf die 3D-Birne dreht sie heraus.`;
    } else {
      explanation = `Im einfachen Stromkreis liegt die volle Spannung (${fmt(lamp.voltage, 1)} V) an der Glühwendel an. Je größer die Spannung oder je kleiner der Widerstand (${lamp.resistance} Ω), desto stärker fließt der Strom (I = U / R).`;
    }

    return {
      title: `Glühlampe L${idx + 1}`,
      sub: status,
      body: explanation,
    };
  }

  return null;
}

const PIN_DEFS = [
  { id: 'quelle', label: 'Quelle', interactive: false },
  { id: 'schalter', label: 'Schalter', interactive: true },
  { id: 'lampe_0', label: 'L1', interactive: true },
  { id: 'lampe_1', label: 'L2', interactive: true },
  { id: 'lampe_2', label: 'L3', interactive: true },
  { id: 'knoten', label: 'Knoten', interactive: false },
];

export function createLabelSystem(overlayEl, store) {
  const pins = new Map();
  const projVec = new THREE.Vector3();

  for (const def of PIN_DEFS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `circuit-pin${def.interactive ? ' circuit-pin--interactive' : ''}`;
    btn.dataset.id = def.id;
    btn.setAttribute('aria-label', def.label);
    btn.innerHTML = `<span class="circuit-pin__dot"></span><span class="circuit-pin__label">${def.label}</span>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.setSelectedInfo(def.id);
    });
    overlayEl.appendChild(btn);
    pins.set(def.id, { def, el: btn, labelEl: btn.querySelector('.circuit-pin__label') });
  }

  function update(camera, width, height, state, sim, anchors) {
    const mode = state.labelMode; // 'dots' | 'all' | 'off'
    const isDotsOnly = mode === 'dots';

    for (const [id, { el, labelEl }] of pins.entries()) {
      const anchor = anchors[id];
      if (mode === 'off' || !anchor) {
        el.style.display = 'none';
        continue;
      }

      projVec.set(anchor[0], anchor[1], anchor[2]).project(camera);
      const visible = projVec.z >= -1 && projVec.z <= 1;
      const sx = (projVec.x * 0.5 + 0.5) * width;
      const sy = (-projVec.y * 0.5 + 0.5) * height;

      if (!visible || sx < -30 || sx > width + 30 || sy < -30 || sy > height + 30) {
        el.style.display = 'none';
        continue;
      }

      // Dynamischer Kurztext mit Live-Messwert im aufgeklappten Zustand
      if (id === 'quelle') {
        labelEl.textContent = `Quelle · ${fmt(sim.voltage, 1)} V · ${fmt(sim.totalCurrent, 2)} A`;
      } else if (id === 'schalter') {
        labelEl.textContent = state.switchClosed ? 'Schalter · zu' : 'Schalter · offen';
      } else if (id === 'knoten') {
        labelEl.textContent = `Knoten · ${fmt(sim.totalCurrent, 2)} A`;
      } else if (id.startsWith('lampe_')) {
        const idx = parseInt(id.split('_')[1], 10);
        const lamp = sim.lamps[idx];
        if (lamp) {
          labelEl.textContent = lamp.installed
            ? `L${idx + 1} · ${fmt(lamp.voltage, 1)} V · ${fmt(lamp.current, 2)} A`
            : `L${idx + 1} · offen`;
        }
      }

      const isSelected = state.selectedInfoId === id;
      const isHovered =
        (id === 'schalter' && state.hoveredTarget?.type === 'switch') ||
        (id.startsWith('lampe_') &&
          state.hoveredTarget?.type === 'lamp' &&
          `lampe_${state.hoveredTarget.index}` === id);
      const compactDot = isDotsOnly && !isSelected && !isHovered;

      const px = compactDot ? sx : Math.max(14, Math.min(width - 150, sx));
      const py = compactDot ? sy : Math.max(60, Math.min(height - 104, sy - 16));

      el.style.display = 'flex';
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
      el.classList.toggle('is-compact', compactDot);
      el.classList.toggle('is-selected', isSelected);
      el.classList.toggle('is-hovered', isHovered);
    }
  }

  return { update };
}

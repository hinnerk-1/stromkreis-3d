// Minimalistische Stellarium/Sonnenverlauf-Steuerung (<= 15 % Fläche, mobil- & tablet-optimiert)
import { getCircuitInfo } from './labels.js';

const LABEL_MODE_TEXT = {
  dots: 'Punkte',
  all: 'Werte',
  off: 'Aus',
};

const LABEL_MODE_TITLE = {
  dots: 'Messpunkte: Kompakt (Werte bei Hover/Klick) · Klick für alle Live-Werte',
  all: 'Messpunkte: Alle Live-Werte sichtbar · Klick zum Ausblenden',
  off: 'Messpunkte: Aus · Klick für kompakte Punkte',
};

export function createUI(store, { onResetCamera }) {
  const els = {
    typeBtns: Array.from(document.querySelectorAll('[data-circuit]')),
    toolBtns: Array.from(document.querySelectorAll('[data-toggle]')),
    labelsBtn: document.getElementById('btn-labels'),
    labelsBtnText: document.getElementById('btn-labels-text'),
    resetBtn: document.getElementById('btn-reset'),
    slider: document.getElementById('voltage-slider'),
    sliderStatus: document.getElementById('slider-status'),
    lampCountBtn: document.getElementById('btn-lamp-count'),
    resBtn: document.getElementById('btn-resistance'),
    hoverHint: document.getElementById('hover-hint'),
    infoCard: document.getElementById('hud-info'),
    infoTitle: document.getElementById('info-title'),
    infoSub: document.getElementById('info-sub'),
    infoBody: document.getElementById('info-body'),
    infoClose: document.getElementById('info-close'),
  };

  // Schaltungs-Switch: Einfach | Reihe | Parallel
  els.typeBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.setCircuitType(btn.dataset.circuit);
    });
  });

  // Stellarium-Randwerkzeuge
  els.toolBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.toggleFlag(btn.dataset.toggle);
    });
  });

  if (els.labelsBtn) {
    els.labelsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.cycleLabelMode();
    });
  }

  if (els.resetBtn) {
    els.resetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onResetCamera();
    });
  }

  // Sonnenverlauf-Spannungsregler (0 .. 12 V in Echtzeit)
  if (els.slider) {
    els.slider.addEventListener('input', (e) => {
      store.setVoltage(parseFloat(e.target.value));
    });
  }

  // Kompakte Lampenanzahl (2 / 3) & Widerstand (10 / 15 / 30 / 45 Ohm)
  if (els.lampCountBtn) {
    els.lampCountBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.toggleLampCount();
    });
  }

  if (els.resBtn) {
    els.resBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.cycleResistance();
    });
  }

  if (els.infoClose) {
    els.infoClose.addEventListener('click', (e) => {
      e.stopPropagation();
      store.setSelectedInfo(null);
    });
  }

  // Tastaturkürzel
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === ' ') {
      e.preventDefault();
      store.toggleSwitch();
    } else if (e.key === '1') {
      store.setCircuitType('simple');
    } else if (e.key === '2') {
      store.setCircuitType('series');
    } else if (e.key === '3') {
      store.setCircuitType('parallel');
    } else if (e.key === 'r' || e.key === 'R') {
      onResetCamera();
    } else if (e.key === 'Escape') {
      store.setSelectedInfo(null);
    }
  });

  function sync(state, sim) {
    els.typeBtns.forEach((btn) => {
      const active = btn.dataset.circuit === state.circuitType;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    els.toolBtns.forEach((btn) => {
      const active = Boolean(state[btn.dataset.toggle]);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    if (els.labelsBtn) {
      const lm = state.labelMode;
      els.labelsBtn.classList.toggle('is-active', lm !== 'off');
      els.labelsBtn.setAttribute('aria-pressed', String(lm !== 'off'));
      els.labelsBtn.title = LABEL_MODE_TITLE[lm] || '';
      if (els.labelsBtnText) {
        els.labelsBtnText.textContent = LABEL_MODE_TEXT[lm] || 'Punkte';
      }
    }

    if (els.slider) {
      if (document.activeElement !== els.slider) {
        els.slider.value = state.voltage.toFixed(1);
      }
      els.slider.style.setProperty('--val', `${((state.voltage / 12) * 100).toFixed(1)}%`);
    }

    // Lampenanzahl-Chip nur bei Reihe / Parallel einblenden
    if (els.lampCountBtn) {
      const showCount = state.circuitType !== 'simple';
      els.lampCountBtn.hidden = !showCount;
      els.lampCountBtn.textContent = `${state.lampCount} Lampen`;
    }

    if (els.resBtn) {
      els.resBtn.textContent = `R = ${state.lampResistance} Ω`;
    }

    // Kompakte Echtzeit-Telemetrie
    if (els.sliderStatus && sim) {
      const uStr = sim.voltage.toFixed(1).replace('.', ',');
      const iStr = sim.totalCurrent.toFixed(2).replace('.', ',');
      let stateHtml = '';
      if (!state.switchClosed) {
        stateHtml = `<span class="status-warn">Schalter offen</span>`;
      } else if (sim.voltage < 0.05) {
        stateHtml = `<span class="status-muted">Keine Spannung</span>`;
      } else if (sim.litCount === 0) {
        stateHtml = `<span class="status-warn">Kreis unterbrochen</span>`;
      } else {
        const lampWord = sim.litCount === 1 ? 'Lampe leuchtet' : 'Lampen leuchten';
        stateHtml = `<span class="status-ok">${sim.litCount} ${lampWord}</span>`;
      }
      els.sliderStatus.innerHTML =
        `<span class="mono">U = ${uStr} V</span>` +
        `<span class="sep">·</span>` +
        `<span class="mono">I = ${iStr} A</span>` +
        `<span class="sep">·</span>` +
        stateHtml;
    }

    // Hover-Hinweis für direkte 3D-Manipulation (Schalter & Lampen)
    if (els.hoverHint) {
      const t = state.hoveredTarget;
      if (t?.type === 'switch') {
        els.hoverHint.textContent = state.switchClosed
          ? 'Klick auf Schalter → Stromkreis öffnen'
          : 'Klick auf Schalter → Stromkreis schließen';
        els.hoverHint.classList.add('is-visible');
      } else if (t?.type === 'lamp') {
        const installed = state.lampInstalled[t.index];
        els.hoverHint.textContent = installed
          ? `Klick auf Lampe L${t.index + 1} → herausdrehen (unterbrechen)`
          : `Klick auf Lampe L${t.index + 1} → wieder einschrauben`;
        els.hoverHint.classList.add('is-visible');
      } else {
        els.hoverHint.classList.remove('is-visible');
      }
    }

    // Großes, gut lesbares Info-Fenster mit Live-Werten
    if (els.infoCard && sim) {
      const info = state.selectedInfoId ? getCircuitInfo(state.selectedInfoId, state, sim) : null;
      if (info) {
        els.infoTitle.textContent = info.title;
        els.infoSub.textContent = info.sub;
        els.infoBody.textContent = info.body;
        els.infoCard.hidden = false;
      } else {
        els.infoCard.hidden = true;
      }
    }
  }

  return { sync };
}

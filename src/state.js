// Zentraler reaktiver Zustand für den interaktiven 3D-Stromkreis (Sek I, KC Niedersachsen)

export const RESISTANCE_STEPS = [10, 15, 30, 45];

export function createStore() {
  const state = {
    // Schaltungsart: 'simple' | 'series' | 'parallel'
    circuitType: 'series',
    // Anzahl Lampen in Reihe/Parallel (2 oder 3; bei 'simple' automatisch 1)
    lampCount: 2,

    // Kausale elektrische Größen
    voltage: 6.0, // 0 .. 12 V
    lampResistance: 15, // Ohm je Glühlampe

    // Direkt manipulierbare 3D-Bauteile
    switchClosed: true,
    // true = eingeschraubt (Kontakt geschlossen), false = herausgedreht (unterbrochen!)
    lampInstalled: [true, true, true],

    // Didaktische Ebenen (Stellarium-Werkzeuge)
    showElectrons: true,       // Physikalische Elektronenbewegung (- -> +)
    showPotential: false,      // Spannungspotenzial-Farben auf den Leitungen
    showTechDirection: false,  // Technische Stromrichtung (+ -> -) für Jg. 7/8
    labelMode: 'dots',         // 'dots' | 'all' | 'off'

    // Interaktion
    hoveredTarget: null,       // { type: 'switch' } | { type: 'lamp', index } | null
    selectedInfoId: null,      // 'quelle' | 'schalter' | 'lampe_0' | ... | 'knoten'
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

  function setCircuitType(type) {
    if (type !== 'simple' && type !== 'series' && type !== 'parallel') return;
    if (state.circuitType === type) return;
    state.circuitType = type;
    // Beim Wechsel alle Lampen wieder sauber einschrauben, damit der neue Aufbau direkt leuchtet
    state.lampInstalled = [true, true, true];
    state.selectedInfoId = null;
    notify('circuitType');
  }

  function setLampCount(count) {
    const next = count === 3 ? 3 : 2;
    if (state.lampCount === next) return;
    state.lampCount = next;
    state.lampInstalled = [true, true, true];
    notify('lampCount');
  }

  function toggleLampCount() {
    setLampCount(state.lampCount === 2 ? 3 : 2);
  }

  function setVoltage(v) {
    const clamped = Math.max(0, Math.min(12, Math.round(v * 10) / 10));
    state.voltage = clamped;
    notify('voltage');
  }

  function cycleResistance() {
    const idx = RESISTANCE_STEPS.indexOf(state.lampResistance);
    state.lampResistance = RESISTANCE_STEPS[(idx + 1) % RESISTANCE_STEPS.length];
    notify('resistance');
  }

  function toggleSwitch() {
    state.switchClosed = !state.switchClosed;
    notify('switch');
    return state.switchClosed;
  }

  function toggleLampInstalled(index) {
    if (index < 0 || index >= 3) return;
    state.lampInstalled[index] = !state.lampInstalled[index];
    notify('lampInstalled');
    return state.lampInstalled[index];
  }

  function toggleFlag(key) {
    if (key in state && typeof state[key] === 'boolean') {
      state[key] = !state[key];
      notify(key);
    }
  }

  function cycleLabelMode() {
    const order = ['dots', 'all', 'off'];
    state.labelMode = order[(order.indexOf(state.labelMode) + 1) % order.length];
    notify('labelMode');
  }

  function setHoveredTarget(target) {
    const prevKey = state.hoveredTarget ? `${state.hoveredTarget.type}:${state.hoveredTarget.index ?? ''}` : '';
    const nextKey = target ? `${target.type}:${target.index ?? ''}` : '';
    if (prevKey === nextKey) return;
    state.hoveredTarget = target;
    notify('hover');
  }

  function setSelectedInfo(id) {
    state.selectedInfoId = state.selectedInfoId === id ? null : id;
    notify('selection');
  }

  return {
    state,
    subscribe,
    setCircuitType,
    setLampCount,
    toggleLampCount,
    setVoltage,
    cycleResistance,
    toggleSwitch,
    toggleLampInstalled,
    toggleFlag,
    cycleLabelMode,
    setHoveredTarget,
    setSelectedInfo,
  };
}

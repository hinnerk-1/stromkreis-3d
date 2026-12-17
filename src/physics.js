// Exakte Gleichstrom-Physik (Ohmsches Gesetz & Kirchhoffsche Regeln, Sek I Jg. 5-8)

/**
 * Berechnet Ströme, Spannungsabfälle, Leistungen, Helligkeiten & Knotenpotenziale
 * für Einfach-, Reihen- und Parallelschaltung (inkl. offenem Schalter & herausgedrehten Lampen).
 */
export function solveCircuit(state) {
  const U = state.voltage;
  const R = state.lampResistance;
  const n = state.circuitType === 'simple' ? 1 : state.lampCount;
  const installed = state.lampInstalled.slice(0, n);

  // Nennleistung einer typischen Schul-Glühlampe bei 6 V / 15 Ohm = 2.4 W (12 V -> sehr hell!)
  const powerToBrightness = (watts) => {
    if (watts <= 0.001) return 0;
    // Sanfte, wahrnehmungsgerechte Helligkeitskurve (0.2 W = deutliches Glimmen, 2.4 W = hell, >= 5 W = strahlend)
    return Math.min(1.0, Math.pow(watts / 3.4, 0.52));
  };

  const lamps = [];
  let totalCurrent = 0;
  let totalResistance = Infinity;
  let circuitClosed = false;

  // Potenzial-Knoten in Volt (relativ zum Minuspol = 0 V)
  // Werden je nach Schaltung für die Leitungssegmente zugeordnet
  const wirePotentials = {};
  const wireCurrents = {};

  if (state.circuitType === 'simple' || state.circuitType === 'series') {
    const allInstalled = installed.every(Boolean);
    circuitClosed = state.switchClosed && allInstalled && U > 0.001;

    if (circuitClosed) {
      totalResistance = n * R;
      totalCurrent = U / totalResistance;
    }

    // Potenzialverlauf entlang der Kette (+ -> Schalter -> Lampe 0 -> ... -> Lampe n-1 -> -)
    // Wenn der Stromkreis offen ist, liegt vor der Unterbrechung volles U und dahinter 0 V an!
    let firstBreak = -1; // -1 = kein Bruch; 0 = Schalter; 1..n = Lampe (idx = firstBreak - 1)
    if (!state.switchClosed) {
      firstBreak = 0;
    } else {
      const missingIdx = installed.findIndex((ok) => !ok);
      if (missingIdx !== -1) firstBreak = missingIdx + 1;
    }

    wirePotentials.sourceToSwitch = U;
    wireCurrents.sourceToSwitch = totalCurrent;

    // Segment nach dem Schalter bis zur 1. Lampe
    wirePotentials.switchToFirst = firstBreak === 0 ? 0 : U;
    wireCurrents.switchToFirst = totalCurrent;

    for (let i = 0; i < n; i++) {
      const uDrop = circuitClosed ? U / n : 0;
      const iLamp = circuitClosed ? totalCurrent : 0;
      const power = uDrop * iLamp;

      lamps.push({
        index: i,
        installed: installed[i],
        voltage: uDrop,
        current: iLamp,
        resistance: R,
        power,
        brightness: powerToBrightness(power),
      });

      // Potenzial hinter Lampe i
      let potAfter = 0;
      if (circuitClosed) {
        potAfter = U * (1 - (i + 1) / n);
      } else if (firstBreak > i + 1) {
        potAfter = U;
      } else {
        potAfter = 0;
      }
      wirePotentials[`afterLamp_${i}`] = potAfter;
      wireCurrents[`afterLamp_${i}`] = totalCurrent;
    }
  } else {
    // PARALLELSCHALTUNG: Jede installierte Lampe liegt unabhängig an der vollen Spannung U!
    const activeCount = installed.filter(Boolean).length;
    circuitClosed = state.switchClosed && activeCount > 0 && U > 0.001;

    if (circuitClosed) {
      totalResistance = R / activeCount;
      totalCurrent = U / totalResistance;
    }

    wirePotentials.sourceToSwitch = U;
    wireCurrents.sourceToSwitch = totalCurrent;

    const busHighPotential = state.switchClosed ? U : 0;

    for (let i = 0; i < n; i++) {
      const branchClosed = state.switchClosed && installed[i] && U > 0.001;
      const iBranch = branchClosed ? U / R : 0;
      const uBranch = branchClosed ? U : 0;
      const power = uBranch * iBranch;

      lamps.push({
        index: i,
        installed: installed[i],
        voltage: uBranch,
        current: iBranch,
        resistance: R,
        power,
        brightness: powerToBrightness(power),
      });

      // Ströme in den Stromschienen-Abschnitten (Kirchhoffsche Knotenregel!)
      // Nach Knoten i fließt auf der Schiene die Summe der Ströme aller Zweige j >= i
      wireCurrents[`branch_${i}`] = iBranch;
      wirePotentials[`branchTop_${i}`] = busHighPotential;
      wirePotentials[`branchBot_${i}`] = 0;
    }

    // Hauptschienen-Teilströme (ab Knoten i nach rechts fließen alle Ströme von Zweig i..n-1)
    for (let i = 0; i < n; i++) {
      let sumRight = 0;
      for (let j = i; j < n; j++) {
        sumRight += lamps[j].current;
      }
      wireCurrents[`busTop_${i}`] = sumRight;
      wireCurrents[`busBot_${i}`] = sumRight;
      wirePotentials[`busTop_${i}`] = busHighPotential;
      wirePotentials[`busBot_${i}`] = 0;
    }
  }

  const litCount = lamps.filter((l) => l.brightness > 0.02).length;
  const totalPower = U * totalCurrent;

  return {
    circuitType: state.circuitType,
    lampCount: n,
    voltage: U,
    lampResistance: R,
    switchClosed: state.switchClosed,
    circuitClosed,
    totalCurrent,
    totalResistance,
    totalPower,
    litCount,
    lamps,
    wirePotentials,
    wireCurrents,
  };
}

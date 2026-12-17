// 3D-Stromkreis-Modell: Experimentierbrett, Netzgerät, anklickbarer Schalter,
// anklickbare (herausdrehbare) Glühlampen, Leitungen, Live-Elektronen (- -> +) & Potenzialfarben
import THREE from './three.js';
import {
  createBoardTexture,
  createPowerSupplyDisplay,
  createPoleBadgeTexture,
  createGlowSpriteTexture,
} from './textures.js';

// Hilfsfunktion: Erzeugt einen sauberen 3D-Kabelpfad mit abgerundeten Ecken (linealgerade Abschnitte!)
function buildRoundedPath(rawPts, cornerRadius = 0.22) {
  const pts = rawPts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const path = new THREE.CurvePath();
  if (pts.length < 2) return path;
  if (pts.length === 2) {
    path.add(new THREE.LineCurve3(pts[0], pts[1]));
    return path;
  }

  let prevEnd = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) {
    const pPrev = pts[i - 1];
    const pCurr = pts[i];
    const pNext = pts[i + 1];

    const vIn = new THREE.Vector3().subVectors(pCurr, pPrev);
    const vOut = new THREE.Vector3().subVectors(pNext, pCurr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    const r = Math.min(cornerRadius, lenIn * 0.42, lenOut * 0.42);

    const startCorner = pCurr.clone().addScaledVector(vIn.normalize(), -r);
    const endCorner = pCurr.clone().addScaledVector(vOut.normalize(), r);

    if (prevEnd.distanceToSquared(startCorner) > 1e-6) {
      path.add(new THREE.LineCurve3(prevEnd, startCorner));
    }
    path.add(new THREE.QuadraticBezierCurve3(startCorner, pCurr, endCorner));
    prevEnd = endCorner;
  }

  const last = pts[pts.length - 1];
  if (prevEnd.distanceToSquared(last) > 1e-6) {
    path.add(new THREE.LineCurve3(prevEnd, last));
  }
  return path;
}

// Potenzialfarbe (0 V = kühles Tiefblau -> mittel = Gelb/Orange -> max U = warmes Signalrot)
const COL_LOW = new THREE.Color(0x2d8cff);
const COL_MID = new THREE.Color(0xffc940);
const COL_HIGH = new THREE.Color(0xff4c42);
const COL_NEUTRAL_WIRE = new THREE.Color(0x7cb6e6);

function potentialToColor(norm, targetColor) {
  const t = THREE.MathUtils.clamp(norm, 0, 1);
  if (t < 0.5) {
    targetColor.copy(COL_LOW).lerp(COL_MID, t * 2);
  } else {
    targetColor.copy(COL_MID).lerp(COL_HIGH, (t - 0.5) * 2);
  }
  return targetColor;
}

export function createCircuitModel() {
  const root = new THREE.Group();
  root.name = 'Stromkreis3D';

  const glowSpriteTex = createGlowSpriteTexture();

  // --- 1. Solides Experimentierbrett ---
  const boardTex = createBoardTexture();
  const boardGeo = new THREE.BoxGeometry(10.8, 0.26, 6.8);
  const boardMatTop = new THREE.MeshStandardMaterial({
    map: boardTex,
    roughness: 0.62,
    metalness: 0.08,
  });
  const boardMatSide = new THREE.MeshStandardMaterial({
    color: 0x1b293d,
    roughness: 0.55,
    metalness: 0.22,
  });
  const board = new THREE.Mesh(boardGeo, [
    boardMatSide,
    boardMatSide,
    boardMatTop,
    boardMatSide,
    boardMatSide,
    boardMatSide,
  ]);
  board.position.set(0, -0.13, 0);
  root.add(board);

  // --- 2. 3D-Spannungsquelle (Schulnetzgerät links) ---
  const sourceGroup = new THREE.Group();
  sourceGroup.position.set(-3.75, 0, 0);
  root.add(sourceGroup);

  const psuBodyMat = new THREE.MeshStandardMaterial({
    color: 0x26374f,
    roughness: 0.42,
    metalness: 0.35,
  });
  const psuAccentMat = new THREE.MeshStandardMaterial({
    color: 0x3b5375,
    roughness: 0.38,
    metalness: 0.45,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdcb45c,
    roughness: 0.28,
    metalness: 0.82,
  });

  const psuBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 2.35), psuBodyMat);
  psuBody.position.set(0, 0.525, 0);
  psuBody.userData = { infoId: 'quelle' };
  sourceGroup.add(psuBody);

  // Obere Abdeckung mit leichter Schräge
  const psuTopRim = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.08, 2.42), psuAccentMat);
  psuTopRim.position.set(0, 1.05, 0);
  sourceGroup.add(psuTopRim);

  // Digitales Live-Display oben auf der Spannungsquelle (gut lesbar aus Schrägansicht!)
  const psuDisplay = createPowerSupplyDisplay();
  const displayMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.56, 0.98),
    new THREE.MeshBasicMaterial({ map: psuDisplay.texture })
  );
  displayMesh.position.set(-0.04, 1.11, 0);
  displayMesh.rotation.x = -Math.PI * 0.5;
  displayMesh.userData = { infoId: 'quelle' };
  sourceGroup.add(displayMesh);

  // + Pol (rot, vorne rechts) & - Pol (blau, hinten rechts)
  const PLUS_POS = new THREE.Vector3(-2.72, 0.34, 0.68);
  const MINUS_POS = new THREE.Vector3(-2.72, 0.34, -0.68);

  function addPoleTerminal(zLocal, colorHex, symbol) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.18, 20),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.32, metalness: 0.2 })
    );
    collar.rotation.z = -Math.PI * 0.5;
    collar.position.set(0.98, 0.34, zLocal);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 16), brassMat);
    post.rotation.z = -Math.PI * 0.5;
    post.position.set(1.06, 0.34, zLocal);

    const badge = new THREE.Mesh(
      new THREE.CircleGeometry(0.17, 24),
      new THREE.MeshBasicMaterial({ map: createPoleBadgeTexture(symbol, colorHex) })
    );
    badge.position.set(0.68, 1.115, zLocal);
    badge.rotation.x = -Math.PI * 0.5;
    sourceGroup.add(collar, post, badge);
  }
  addPoleTerminal(0.68, '#e84142', '+');
  addPoleTerminal(-0.68, '#2b86f2', '−');

  // --- 3. Interaktiver 3D-Schalter (vorne im Hauptstromkreis) ---
  const SWITCH_X = -0.85;
  const SWITCH_Z = 2.18;
  const SWITCH_LEFT = new THREE.Vector3(SWITCH_X - 0.56, 0.22, SWITCH_Z);
  const SWITCH_RIGHT = new THREE.Vector3(SWITCH_X + 0.56, 0.22, SWITCH_Z);

  const switchGroup = new THREE.Group();
  switchGroup.position.set(SWITCH_X, 0, SWITCH_Z);
  root.add(switchGroup);

  const switchBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1d2b3e,
    roughness: 0.48,
    metalness: 0.25,
  });
  const switchBase = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.20, 0.72), switchBaseMat);
  switchBase.position.y = 0.10;
  switchGroup.add(switchBase);

  // Zwei Messing-Kontaktböcke
  const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.28, 16), brassMat);
  leftPost.position.set(-0.52, 0.26, 0);
  const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.28, 16), brassMat);
  rightPost.position.set(0.52, 0.26, 0);
  // Kontakt-Gabel rechts
  const clipMat = brassMat;
  const clipA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.04), clipMat);
  clipA.position.set(0.52, 0.38, 0.06);
  const clipB = clipA.clone();
  clipB.position.z = -0.06;
  switchGroup.add(leftPost, rightPost, clipA, clipB);

  // Beweglicher Schalthebel (dreht um linken Kontakt!)
  const leverPivot = new THREE.Group();
  leverPivot.position.set(-0.52, 0.36, 0);
  switchGroup.add(leverPivot);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe5a454,
    emissive: 0x1b4f78,
    emissiveIntensity: 0.08,
    roughness: 0.25,
    metalness: 0.85,
  });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.065, 0.07), bladeMat);
  blade.position.set(0.52, 0, 0);
  leverPivot.add(blade);

  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x3ebfff,
    emissive: 0x1470b8,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.15,
  });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.085, 0.42, 20), handleMat);
  handle.rotation.z = -Math.PI * 0.5;
  handle.position.set(1.16, 0.04, 0);
  leverPivot.add(handle);

  // Großzügige unsichtbare Hitbox für zuverlässiges Raycasting (Maus & Touch)
  const switchHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 1.1, 1.05),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  switchHitMesh.position.set(0, 0.48, 0);
  switchHitMesh.userData = { target: { type: 'switch' }, infoId: 'schalter' };
  switchGroup.add(switchHitMesh);

  // --- 4. Pool aus 3 interaktiven 3D-Glühlampen (jeweils anklickbar = herausdrehbar!) ---
  const lampSlots = [];

  function createLampUnit(index) {
    const group = new THREE.Group();
    group.name = `lampe_${index}`;

    // Bakelit-Fassung
    const socketBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.58, 0.22, 28),
      new THREE.MeshStandardMaterial({ color: 0x1a2638, roughness: 0.52, metalness: 0.2 })
    );
    socketBase.position.y = 0.11;
    group.add(socketBase);

    const socketCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.24, 24),
      brassMat
    );
    socketCollar.position.y = 0.28;
    group.add(socketCollar);

    // Zwei seitliche Messing-Klemmen (in lokalem +/-Z, wird je nach Schaltung gedreht!)
    const termA = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.20, 16), brassMat);
    termA.position.set(0, 0.22, 0.48);
    const termB = termA.clone();
    termB.position.set(0, 0.22, -0.48);
    group.add(termA, termB);

    // Beweglicher Birnen-Teil (hebt sich heraus & kippt leicht, wenn herausgedreht!)
    const bulbPivot = new THREE.Group();
    bulbPivot.position.y = 0.34;
    group.add(bulbPivot);

    // Schraubsockel (E10 Gewinde)
    const threadMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.20, 0.26, 20),
      new THREE.MeshStandardMaterial({ color: 0xc9a354, roughness: 0.32, metalness: 0.85 })
    );
    threadMesh.position.y = 0.04;
    bulbPivot.add(threadMesh);

    // Leuchtende 3D-Glühwendel (Torus-Bogen im Inneren)
    const filamentMat = new THREE.MeshStandardMaterial({
      color: 0x5c6470,
      emissive: 0xffb336,
      emissiveIntensity: 0.0,
      roughness: 0.3,
      metalness: 0.5,
    });
    const filament = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.024, 10, 24, Math.PI * 1.15),
      filamentMat
    );
    filament.position.y = 0.44;
    filament.rotation.z = -Math.PI * 0.08;
    bulbPivot.add(filament);

    // Zwei feine Haltedrähte zur Glühwendel
    const wireLeadGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.30, 8);
    const leadMat = new THREE.MeshStandardMaterial({ color: 0x9aa8b8, metalness: 0.8, roughness: 0.3 });
    const lead1 = new THREE.Mesh(wireLeadGeo, leadMat);
    lead1.position.set(-0.11, 0.30, 0);
    const lead2 = new THREE.Mesh(wireLeadGeo, leadMat);
    lead2.position.set(0.11, 0.30, 0);
    bulbPivot.add(lead1, lead2);

    // Glänzender Glaskolben
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdff2ff,
      emissive: 0xffb84d,
      emissiveIntensity: 0.0,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.08,
      depthWrite: false,
    });
    const glassSphere = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 22), glassMat);
    glassSphere.position.y = 0.54;
    glassSphere.renderOrder = 5;
    bulbPivot.add(glassSphere);

    // Dezenter Hover-Highlight-Ring um die Fassung (Affordance: zeigt sofort Klickbarkeit!)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x67d2ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });
    const hoverRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 32), ringMat);
    hoverRing.rotation.x = -Math.PI * 0.5;
    hoverRing.position.y = 0.015;
    group.add(hoverRing);

    // Additiver Licht-Halo-Sprite (skaliert mit realer elektrischer Leistung!)
    const glowMat = new THREE.SpriteMaterial({
      map: glowSpriteTex,
      color: 0xffd27a,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.y = 0.54;
    glowSprite.scale.set(2.4, 2.4, 1);
    glowSprite.renderOrder = 9;
    bulbPivot.add(glowSprite);

    // Warmes lokales Punktlicht (nur aktiv, wenn Lampe glüht)
    const light = new THREE.PointLight(0xffc966, 0, 5.2, 2);
    light.position.y = 0.62;
    bulbPivot.add(light);

    // Großzügige unsichtbare Hitbox
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 1.45, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = 0.72;
    hitMesh.userData = { target: { type: 'lamp', index }, infoId: `lampe_${index}` };
    group.add(hitMesh);

    root.add(group);
    return {
      index,
      group,
      bulbPivot,
      filamentMat,
      glassMat,
      ringMat,
      glowMat,
      glowSprite,
      light,
      hitMesh,
      liftProgress: 0, // 0 = eingeschraubt, 1 = herausgedreht
    };
  }

  for (let i = 0; i < 3; i++) {
    lampSlots.push(createLampUnit(i));
  }

  // --- 5. Dynamische Leitungen, Knotenpunkte, Elektronen-InstancedMesh & Richtungs-Pfeile ---
  const wireGroup = new THREE.Group();
  wireGroup.name = 'leitungen';
  root.add(wireGroup);

  const junctionGroup = new THREE.Group();
  junctionGroup.name = 'knoten';
  root.add(junctionGroup);

  const MAX_ELECTRONS = 240;
  const electronGeo = new THREE.SphereGeometry(0.058, 12, 12);
  const electronMat = new THREE.MeshStandardMaterial({
    color: 0x2ec8ff,
    emissive: 0x008ce6,
    emissiveIntensity: 0.62,
    roughness: 0.22,
    metalness: 0.08,
  });
  const electronInst = new THREE.InstancedMesh(electronGeo, electronMat, MAX_ELECTRONS);
  electronInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  electronInst.renderOrder = 6;
  root.add(electronInst);

  const MAX_ARROWS = 80;
  const arrowGeo = new THREE.ConeGeometry(0.085, 0.24, 12);
  arrowGeo.rotateX(Math.PI * 0.5); // Spitze zeigt nach +Z für lookAt!
  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.92,
  });
  const arrowInst = new THREE.InstancedMesh(arrowGeo, arrowMat, MAX_ARROWS);
  arrowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  arrowInst.renderOrder = 7;
  root.add(arrowInst);

  // Aktive Leitungs-Segmente & Label-Anker
  let segments = [];
  let activeTopologyKey = '';
  let labelAnchors = {};

  function clearGroup(grp) {
    while (grp.children.length > 0) {
      const child = grp.children[0];
      grp.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material && !Array.isArray(child.material)) child.material.dispose();
    }
  }

  function addWireSegment(pts, currentKey, potentialKey) {
    const curve = buildRoundedPath(pts, 0.22);
    const length = curve.getLength();
    const tubularSegments = Math.max(12, Math.round(length * 10));
    const geo = new THREE.TubeGeometry(curve, tubularSegments, 0.056, 10, false);
    const mat = new THREE.MeshStandardMaterial({
      color: COL_NEUTRAL_WIRE.clone(),
      emissive: new THREE.Color(0x0d2642),
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.36,
      roughness: 0.24,
      metalness: 0.22,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    wireGroup.add(mesh);

    segments.push({
      curve,
      length,
      currentKey,
      potentialKey,
      mesh,
      mat,
      electronPhase: Math.random(),
      arrowPhase: Math.random(),
    });
  }

  function addJunctionBall(x, y, z) {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 16, 16),
      brassMat.clone()
    );
    ball.position.set(x, y, z);
    junctionGroup.add(ball);
  }

  /**
   * Baut die exakte 3D-Kabel- & Lampentopologie für 'simple', 'series' (2/3) oder 'parallel' (2/3)
   */
  function rebuildTopology(circuitType, lampCount) {
    const n = circuitType === 'simple' ? 1 : lampCount;
    const key = `${circuitType}_${n}`;
    if (key === activeTopologyKey) return;
    activeTopologyKey = key;

    clearGroup(wireGroup);
    clearGroup(junctionGroup);
    segments = [];

    const Y_WIRE = 0.22;
    const Z_FRONT = SWITCH_Z; // +2.18
    const Z_BACK = -2.18;

    // Alle Lampen zunächst ausblenden
    lampSlots.forEach((slot) => {
      slot.group.visible = false;
    });

    labelAnchors = {
      quelle: [-3.75, 1.24, -1.08],
      schalter: [SWITCH_X, 0.92, SWITCH_Z],
    };

    // Gemeinsames Startsegment: +Pol -> linke Schalterklemme
    addWireSegment(
      [
        [PLUS_POS.x, PLUS_POS.y, PLUS_POS.z],
        [-2.25, Y_WIRE, PLUS_POS.z],
        [-2.25, Y_WIRE, Z_FRONT],
        [SWITCH_LEFT.x, Y_WIRE, Z_FRONT],
      ],
      'sourceToSwitch',
      'sourceToSwitch'
    );

    if (circuitType === 'simple') {
      // 1 Lampe rechts-mittig bei (2.35, 0, 0), Klemmen bei z = +0.48 und -0.48
      const lx = 2.35;
      const slot = lampSlots[0];
      slot.group.visible = true;
      slot.group.position.set(lx, 0, 0);
      slot.group.rotation.y = 0;
      labelAnchors.lampe_0 = [lx, 1.32, 0];

      // Schalter -> Lampe 0 (+ Seite)
      addWireSegment(
        [
          [SWITCH_RIGHT.x, Y_WIRE, Z_FRONT],
          [lx, Y_WIRE, Z_FRONT],
          [lx, Y_WIRE, 0.48],
        ],
        'switchToFirst',
        'switchToFirst'
      );

      // Lampe 0 (- Seite) -> -Pol
      addWireSegment(
        [
          [lx, Y_WIRE, -0.48],
          [lx, Y_WIRE, Z_BACK],
          [-2.25, Y_WIRE, Z_BACK],
          [-2.25, Y_WIRE, MINUS_POS.z],
          [MINUS_POS.x, MINUS_POS.y, MINUS_POS.z],
        ],
        'afterLamp_0',
        'afterLamp_0'
      );
    } else if (circuitType === 'series') {
      // REIHENSCHALTUNG: 2 oder 3 Lampen hintereinander auf der hinteren Schiene (z = -1.85),
      // Klemmen entlang X (rotation.y = PI/2 -> Klemmen bei x ± 0.48)!
      const zRow = -1.85;
      const xs = n === 2 ? [3.05, 0.45] : [3.65, 1.55, -0.55];
      // Ordnung von rechts nach links (entlang technischem Stromfluss + -> Schalter -> rechts rum -> L1 -> L2 -> (-L3) -> -)
      for (let i = 0; i < n; i++) {
        const slot = lampSlots[i];
        slot.group.visible = true;
        slot.group.position.set(xs[i], 0, zRow);
        slot.group.rotation.y = Math.PI * 0.5;
        labelAnchors[`lampe_${i}`] = [xs[i], 1.32, zRow];
      }

      const xRightCorner = n === 2 ? 4.35 : 4.65;
      // Schalter -> rechts rum -> rechte Klemme von Lampe 0
      addWireSegment(
        [
          [SWITCH_RIGHT.x, Y_WIRE, Z_FRONT],
          [xRightCorner, Y_WIRE, Z_FRONT],
          [xRightCorner, Y_WIRE, zRow],
          [xs[0] + 0.48, Y_WIRE, zRow],
        ],
        'switchToFirst',
        'switchToFirst'
      );

      // Verbindungen zwischen den aufeinanderfolgenden Lampen
      for (let i = 0; i < n - 1; i++) {
        addWireSegment(
          [
            [xs[i] - 0.48, Y_WIRE, zRow],
            [xs[i + 1] + 0.48, Y_WIRE, zRow],
          ],
          `afterLamp_${i}`,
          `afterLamp_${i}`
        );
      }

      // Letzte Lampe -> zurück zum -Pol
      addWireSegment(
        [
          [xs[n - 1] - 0.48, Y_WIRE, zRow],
          [-2.25, Y_WIRE, zRow],
          [-2.25, Y_WIRE, MINUS_POS.z],
          [MINUS_POS.x, MINUS_POS.y, MINUS_POS.z],
        ],
        `afterLamp_${n - 1}`,
        `afterLamp_${n - 1}`
      );
    } else {
      // PARALLELSCHALTUNG: Klassische Leiter-Struktur (vordere +Schiene, hintere -Schiene, parallele Zweige!)
      const xs = n === 2 ? [1.15, 3.65] : [0.55, 2.35, 4.15];

      for (let i = 0; i < n; i++) {
        const slot = lampSlots[i];
        slot.group.visible = true;
        slot.group.position.set(xs[i], 0, 0);
        slot.group.rotation.y = 0;
        labelAnchors[`lampe_${i}`] = [xs[i], 1.32, 0];

        // Knotenpunkte auf der vorderen (+)-Schiene und hinteren (-)-Schiene
        if (i < n - 1) {
          addJunctionBall(xs[i], Y_WIRE, Z_FRONT);
          addJunctionBall(xs[i], Y_WIRE, Z_BACK);
        }
      }
      labelAnchors.knoten = [xs[0], 0.65, Z_FRONT];

      // Vordere Stromschiene (+): Schalter -> Knoten 0 -> Knoten 1 -> ...
      let prevX = SWITCH_RIGHT.x;
      for (let i = 0; i < n; i++) {
        addWireSegment(
          [
            [prevX, Y_WIRE, Z_FRONT],
            [xs[i], Y_WIRE, Z_FRONT],
          ],
          `busTop_${i}`,
          `busTop_${i}`
        );
        prevX = xs[i];
      }

      // Parallele Zweige (jeweils von vorne nach hinten durch Lampe i)
      for (let i = 0; i < n; i++) {
        addWireSegment(
          [
            [xs[i], Y_WIRE, Z_FRONT],
            [xs[i], Y_WIRE, 0.48],
          ],
          `branch_${i}`,
          `branchTop_${i}`
        );
        addWireSegment(
          [
            [xs[i], Y_WIRE, -0.48],
            [xs[i], Y_WIRE, Z_BACK],
          ],
          `branch_${i}`,
          `branchBot_${i}`
        );
      }

      // Hintere Stromschiene (-): Knoten n-1 -> ... -> Knoten 0 -> -Pol
      for (let i = n - 1; i > 0; i--) {
        addWireSegment(
          [
            [xs[i], Y_WIRE, Z_BACK],
            [xs[i - 1], Y_WIRE, Z_BACK],
          ],
          `busBot_${i}`,
          `busBot_${i}`
        );
      }
      addWireSegment(
        [
          [xs[0], Y_WIRE, Z_BACK],
          [-2.25, Y_WIRE, Z_BACK],
          [-2.25, Y_WIRE, MINUS_POS.z],
          [MINUS_POS.x, MINUS_POS.y, MINUS_POS.z],
        ],
        'busBot_0',
        'busBot_0'
      );
    }
  }

  // Hilfsobjekte für InstancedMesh-Updates (0 GC pro Frame!)
  const dummy = new THREE.Object3D();
  const ptTmp = new THREE.Vector3();
  const tanTmp = new THREE.Vector3();
  const colorTmp = new THREE.Color();

  let leverAngle = 0;

  /**
   * Aktualisiert 3D-Animationen: Schalterhebel, herausgedrehte Birnen, Helligkeit,
   * Netzgerät-Display, Elektronenfluss (- -> +), Potenzialfarben & Richtungspfeile
   */
  function update(state, sim, elapsed, dt) {
    rebuildTopology(state.circuitType, state.lampCount);

    // 1. Netzgerät-OLED aktualisieren
    psuDisplay.update(sim.voltage, sim.totalCurrent, sim.circuitClosed);

    // 2. Schalterhebel-Animation + Hover-Affordance
    const targetAngle = state.switchClosed ? 0.0 : 0.78;
    leverAngle += (targetAngle - leverAngle) * Math.min(1, dt * 14);
    leverPivot.rotation.z = leverAngle;

    const switchHovered = state.hoveredTarget?.type === 'switch';
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.5);
    handleMat.emissiveIntensity = switchHovered ? 0.95 : 0.28 + 0.14 * pulse;
    bladeMat.emissiveIntensity = switchHovered ? 0.45 : 0.06;

    // 3. Glühlampen (Herausdreh-Animation, Leistung -> Helligkeit, Hover-Ring)
    for (let i = 0; i < sim.lamps.length; i++) {
      const slot = lampSlots[i];
      const info = sim.lamps[i];
      const targetLift = info.installed ? 0.0 : 1.0;
      slot.liftProgress += (targetLift - slot.liftProgress) * Math.min(1, dt * 11);

      slot.bulbPivot.position.y = 0.34 + slot.liftProgress * 0.62;
      slot.bulbPivot.rotation.z = slot.liftProgress * -0.26;

      const b = info.brightness;
      slot.filamentMat.emissiveIntensity = b * 4.8;
      slot.filamentMat.color.setHex(0x5c6470).lerp(new THREE.Color(0xfff4c2), b);
      slot.glassMat.emissiveIntensity = b * 0.75;
      slot.glassMat.opacity = 0.32 + b * 0.24;

      // Halo-Sprite & Punktlicht
      slot.glowMat.opacity = b > 0.01 ? 0.15 + b * 0.80 : 0;
      const haloScale = 1.1 + b * 2.1;
      slot.glowSprite.scale.set(haloScale, haloScale, 1);
      slot.light.intensity = b * 2.1;

      const isHovered = state.hoveredTarget?.type === 'lamp' && state.hoveredTarget.index === i;
      slot.ringMat.opacity = isHovered ? 0.85 : info.installed ? 0.15 + 0.06 * pulse : 0.42;
      slot.ringMat.color.setHex(isHovered ? 0x8be4ff : info.installed ? 0x67d2ff : 0xffb347);
    }

    // 4. Leitungen (Potenzial-Farbmodus vs. Neutral-Glasleiter) & Elektronen / Pfeile
    const uMax = Math.max(sim.voltage, 0.01);
    const electronSpacing = 0.40;
    const arrowSpacing = 1.25;
    let eIdx = 0;
    let aIdx = 0;

    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const segCurrent = sim.wireCurrents[seg.currentKey] || 0;
      const segPot = sim.wirePotentials[seg.potentialKey] ?? 0;

      // Kabelfarbe
      if (state.showPotential && sim.voltage > 0.05) {
        potentialToColor(segPot / uMax, colorTmp);
        seg.mat.color.copy(colorTmp);
        seg.mat.emissive.copy(colorTmp).multiplyScalar(0.32);
        seg.mat.opacity = state.showElectrons ? 0.56 : 0.88;
      } else {
        seg.mat.color.copy(COL_NEUTRAL_WIRE);
        seg.mat.emissive.setHex(segCurrent > 0.005 ? 0x164a78 : 0x0b1d30);
        seg.mat.opacity = state.showElectrons ? 0.34 : 0.62;
      }

      // Elektronenfluss: physikalische Richtung (- -> +, also rückwärts entlang +->- Segment!)
      // Geschwindigkeit streng proportional zur Stromstärke I des Segments!
      const speedUnitsPerSec = segCurrent * 2.15;
      seg.electronPhase = (seg.electronPhase - (speedUnitsPerSec * dt) / electronSpacing) % 1;
      if (seg.electronPhase < 0) seg.electronPhase += 1;

      if (state.showElectrons) {
        const count = Math.max(1, Math.floor(seg.length / electronSpacing));
        for (let k = 0; k < count && eIdx < MAX_ELECTRONS; k++) {
          const u = (k + seg.electronPhase) / count;
          if (u < 0.02 || u > 0.98) continue;
          seg.curve.getPointAt(u, ptTmp);
          dummy.position.copy(ptTmp);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          electronInst.setMatrixAt(eIdx++, dummy.matrix);
        }
      }

      // Technische Stromrichtung (+ -> -, nur wenn Strom fließt & aktiviert!)
      if (state.showTechDirection && segCurrent > 0.005) {
        seg.arrowPhase = (seg.arrowPhase + (speedUnitsPerSec * 0.7 * dt) / arrowSpacing) % 1;
        const count = Math.max(1, Math.floor(seg.length / arrowSpacing));
        for (let k = 0; k < count && aIdx < MAX_ARROWS; k++) {
          const u = (k + seg.arrowPhase) / count;
          if (u < 0.08 || u > 0.92) continue;
          seg.curve.getPointAt(u, ptTmp);
          seg.curve.getTangentAt(u, tanTmp);
          dummy.position.copy(ptTmp);
          dummy.position.y += 0.14; // Schwebt sauber knapp über dem Leiter
          dummy.lookAt(ptTmp.x + tanTmp.x, ptTmp.y + 0.14 + tanTmp.y, ptTmp.z + tanTmp.z);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          arrowInst.setMatrixAt(aIdx++, dummy.matrix);
        }
      }
    }

    electronInst.visible = state.showElectrons;
    electronInst.count = eIdx;
    electronInst.instanceMatrix.needsUpdate = true;

    arrowInst.visible = state.showTechDirection && aIdx > 0;
    arrowInst.count = aIdx;
    arrowInst.instanceMatrix.needsUpdate = true;
  }

  function getInteractiveMeshes() {
    const meshes = [switchHitMesh];
    for (const slot of lampSlots) {
      if (slot.group.visible) meshes.push(slot.hitMesh);
    }
    return meshes;
  }

  function getLabelAnchors() {
    return labelAnchors;
  }

  // Initialen Aufbau direkt anlegen
  rebuildTopology('series', 2);

  return {
    root,
    switchHitMesh,
    lampSlots,
    update,
    getInteractiveMeshes,
    getLabelAnchors,
  };
}

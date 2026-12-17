// Prozedurale PBR- & Display-Texturen für den 3D-Stromkreis (100 % Offline-First)
import THREE from './three.js';

// Experimentierbrett-Textur: dunkles mattes Labor-Schiefer mit dezentem technischem Raster
export function createBoardTexture() {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#182436');
  grad.addColorStop(0.5, '#131d2c');
  grad.addColorStop(1, '#0e1623');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Feines Experimentier-Raster
  ctx.strokeStyle = 'rgba(130, 178, 224, 0.07)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Feiner Außenrahmen
  ctx.strokeStyle = 'rgba(146, 194, 240, 0.18)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.sRGBEncoding !== undefined) {
    tex.encoding = THREE.sRGBEncoding;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Dynamisches digitales Schul-Netzgerät-Display (zeigt live Spannung U & Stromstärke I!)
export function createPowerSupplyDisplay() {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.sRGBEncoding !== undefined) {
    tex.encoding = THREE.sRGBEncoding;
  }
  tex.anisotropy = 4;

  let lastKey = '';

  function update(voltage, current, closed) {
    const key = `${voltage.toFixed(1)}_${current.toFixed(2)}_${closed ? 1 : 0}`;
    if (key === lastKey) return;
    lastKey = key;

    // Tiefdunkles OLED-Panel
    ctx.fillStyle = '#070e18';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(103, 210, 255, 0.35)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Kopfzeile
    ctx.fillStyle = '#7ea6cc';
    ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SPANNUNGSQUELLE (DC)', 28, 48);

    // Status-Punkt rechts oben
    ctx.beginPath();
    ctx.arc(w - 38, 40, 9, 0, Math.PI * 2);
    ctx.fillStyle = closed && voltage > 0.05 ? '#48f0a8' : '#ffb84d';
    ctx.fill();

    // Spannung U groß (Cyan-Weiß)
    const uStr = `${voltage.toFixed(1).replace('.', ',')} V`;
    ctx.fillStyle = '#7be0ff';
    ctx.font = '700 84px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(uStr, w - 34, 152);

    ctx.fillStyle = '#92b4d4';
    ctx.font = '600 32px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('U =', 32, 146);

    // Trennlinie
    ctx.strokeStyle = 'rgba(120, 168, 214, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 184);
    ctx.lineTo(w - 28, 184);
    ctx.stroke();

    // Gesamtstrom I groß (Smaragdgrün wenn Strom fließt, gedimmt bei 0 A)
    const iStr = `${current.toFixed(2).replace('.', ',')} A`;
    ctx.fillStyle = current > 0.005 ? '#58f2b8' : '#637a94';
    ctx.font = '700 76px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(iStr, w - 34, 276);

    ctx.fillStyle = '#92b4d4';
    ctx.font = '600 32px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('I =', 32, 270);

    tex.needsUpdate = true;
  }

  update(6.0, 0.2, true);
  return { texture: tex, update };
}

// Kleines Pol-Etikett (+ oder -) für die Klemmen
export function createPoleBadgeTexture(symbol, bgHex) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fillStyle = bgHex;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 84px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 64, 67);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.sRGBEncoding !== undefined) {
    tex.encoding = THREE.sRGBEncoding;
  }
  tex.needsUpdate = true;
  return tex;
}

// Weicher radialer Licht-Halo für leuchtende Glühlampen (Sprite-Textur, 0 Postprocessing nötig!)
export function createGlowSpriteTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(255, 248, 210, 0.95)');
  g.addColorStop(0.28, 'rgba(255, 206, 96, 0.58)');
  g.addColorStop(0.62, 'rgba(255, 148, 42, 0.18)');
  g.addColorStop(1.0, 'rgba(255, 120, 20, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.sRGBEncoding !== undefined) {
    tex.encoding = THREE.sRGBEncoding;
  }
  tex.needsUpdate = true;
  return tex;
}

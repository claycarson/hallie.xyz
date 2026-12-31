// The player's kid, built from Ordinary Bumblebee's layered 32 px sheets
// (assets/sprites/kids). Each sheet is 4 frames across; each 32 px row is one
// option. A look is a set of row numbers, saved with the game.

const BASE = new URL('../assets/sprites/kids/', import.meta.url);

// Draw order matters: tops cover the waist of the bottoms, hair covers the head.
const LAYERS = [
  { key: 'skin', file: (p, d) => `${p}/Character/Character_${p}_${d}-Sheet.png` },
  { key: 'eyes', file: (p, d) => `${p}/Eyes/Eyes_${p}_${d}-Sheet.png`, noBack: true },
  { key: 'bottom', file: (p, d) => `${p}/Clothing/Clothing_Bottoms_${p}_${d}-Sheet.png` },
  { key: 'shoes', file: (p, d) => `${p}/Clothing/Clothing_Shoes_${p}_${d}-Sheet.png` },
  { key: 'top', file: (p, d) => `${p}/Clothing/Clothing_${p === 'Idle' && d === 'Back' ? 'Top' : 'Tops'}_${p}_${d}-Sheet.png` },
  { key: 'hair', file: (p, d) => `${p}/Hair/Hair_${p}_${d}-Sheet.png` },
];

// Choices offered in the creator, in display order. Colors were sampled from
// the sheets (the main skin and hair pixel of each row).
export const CHOICES = {
  skin: [
    { row: 4, color: '#f6d5b3' }, { row: 1, color: '#efc7a5' }, { row: 2, color: '#e8bf8d' },
    { row: 0, color: '#c98040' }, { row: 3, color: '#ad6c3d' },
  ],
  hairColor: [
    { row: 0, color: '#3e2723' }, { row: 3, color: '#2e2725' }, { row: 1, color: '#a33c1a' },
    { row: 2, color: '#ebcc66' }, { row: 4, color: '#8a8a8a' },
  ],
  hairStyle: [0, 1, 2, 3, 4],
  eyes: [0, 1, 2, 3],
  top: Array.from({ length: 29 }, (_, i) => i),
  bottom: Array.from({ length: 14 }, (_, i) => i),
  shoes: Array.from({ length: 10 }, (_, i) => i),
};

export const DEFAULT_LOOK = { skin: 2, hairStyle: 0, hairColor: 0, eyes: 3, top: 3, bottom: 2, shoes: 0 };

export function randomLook(random = Math.random) {
  const one = (list) => list[Math.floor(random() * list.length)];
  return {
    skin: one(CHOICES.skin).row,
    hairStyle: one(CHOICES.hairStyle),
    hairColor: one(CHOICES.hairColor).row,
    eyes: one(CHOICES.eyes),
    top: one(CHOICES.top),
    bottom: one(CHOICES.bottom),
    shoes: one(CHOICES.shoes),
  };
}

// A saved look from an older or edited save: keep what's valid, fill the rest.
export function checkLook(look) {
  const out = { ...DEFAULT_LOOK };
  if (!look || typeof look !== 'object') return out;
  const ok = {
    skin: CHOICES.skin.map((c) => c.row), hairColor: CHOICES.hairColor.map((c) => c.row),
    hairStyle: CHOICES.hairStyle, eyes: CHOICES.eyes, top: CHOICES.top, bottom: CHOICES.bottom, shoes: CHOICES.shoes,
  };
  for (const key of Object.keys(out)) if (ok[key].includes(look[key])) out[key] = look[key];
  return out;
}

const rowOf = (look, key) => (key === 'hair' ? look.hairStyle * 5 + look.hairColor : look[key]);

const sheets = new Map();
function sheet(path) {
  if (!sheets.has(path)) {
    sheets.set(path, new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`missing sprite ${path}`));
      img.src = new URL(path, BASE).href;
    }));
  }
  return sheets.get(path);
}

// Load every sheet a pose needs (pose: Idle or Walk; dir: Front, Back, Left, Right).
export function loadPose(pose = 'Idle', dir = 'Front') {
  return Promise.all(LAYERS.filter((l) => !(l.noBack && dir === 'Back')).map((l) => sheet(l.file(pose, dir))));
}

// Draw one frame of the kid into a 2D context at (x, y), 32×32 source pixels.
// crop = [sx, sy, size] draws only that square of the frame at (0, 0).
// imgs is what loadPose(pose, dir) resolved to; drawing is synchronous, so an
// animation can paint many kids in one frame.
export function drawKidNow(ctx, look, imgs, { dir = 'Front', frame = 0, x = 0, y = 0, crop = null } = {}) {
  const layers = LAYERS.filter((l) => !(l.noBack && dir === 'Back'));
  ctx.imageSmoothingEnabled = false;
  layers.forEach((layer, i) => {
    const sx = frame * 32;
    const sy = rowOf(look, layer.key) * 32;
    if (crop) {
      const [cx, cy, size] = crop;
      ctx.drawImage(imgs[i], sx + cx, sy + cy, size, size, 0, 0, size, size);
    } else {
      ctx.drawImage(imgs[i], sx, sy, 32, 32, Math.round(x), Math.round(y), 32, 32);
    }
  });
}

export async function drawKid(ctx, look, { pose = 'Idle', dir = 'Front', ...opts } = {}) {
  drawKidNow(ctx, look, await loadPose(pose, dir), { dir, ...opts });
}

// Square crops that zoom a swatch onto the part a choice changes.
export const CROPS = {
  whole: null,
  head: [6, 2, 20],
  top: [8, 15, 16],
  bottom: [8, 18, 16],
  shoes: [10, 23, 12],
};

// A canvas showing the kid, animated through the 4 idle frames if asked.
export function kidCanvas(look, { scale = 4, animate = false, crop = null, label = '' } = {}) {
  const canvas = document.createElement('canvas');
  const size = crop ? crop[2] : 32;
  canvas.width = size;
  canvas.height = size;
  canvas.style.width = `${size * scale}px`;
  canvas.style.height = `${size * scale}px`;
  canvas.className = 'pixel';
  if (label) { canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', label); }
  else canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  let frame = 0;
  const paint = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return drawKid(ctx, canvas.look, { frame, crop });
  };
  canvas.look = look;
  canvas.repaint = (next) => { if (next) canvas.look = next; paint(); };
  paint();
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const timer = setInterval(() => {
      if (!canvas.isConnected) { clearInterval(timer); return; }
      frame = (frame + 1) % 4; paint();
    }, 220);
  }
  return canvas;
}

// Lemonade Stand: screens and UI. The rules live in src/rules.js and the world in
// src/themes/lemonade.js; this file only draws them. Every screen is built
// from DOM nodes (h() below), never from HTML strings, so a player's name can
// never turn into markup.

import * as R from './src/rules.js';
import { lemonade } from './src/themes/lemonade.js';
import { CHOICES, CROPS, checkLook, drawKidNow, kidCanvas, loadPose, randomLook } from './src/kid.js';

const theme = lemonade;
const SAVE_KEY = 'lemonade-stand-save-v4';
const OLD_SAVE_KEY = 'market-day-save-v4';   // the game's early name: read once, then moved
const app = document.getElementById('app');

let state = null;        // the game in progress (rules state), or null
let draft = null;        // the kid being made: { name, look, tab }

// ---------- DOM helpers ----------

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') el.style.cssText = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

const sprite = (path, size, alt = '') => h('img', {
  src: `assets/sprites/${path}.png`, width: size, height: size, alt, class: 'pixel inline-block shrink-0',
  'aria-hidden': alt ? null : 'true',
});

function show(...nodes) {
  app.replaceChildren(...nodes.filter((node) => node instanceof Node));
  window.scrollTo(0, 0);
}

let toastTimer = 0;
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// A yes/no question in the game's own look (a wood frame, a picture, big buttons), in place of the
// browser's plain confirm box. A native <dialog> keeps focus inside and closes on Esc (as "no").
// Resolves true for yes. `sprite` is a sprite path; `cost` shows a coin price under the words.
function ask({ text, sprite, cost, yes = 'Yes', no = 'No' }) {
  return new Promise((resolve) => {
    const done = (answer) => { dialog.close(); dialog.remove(); resolve(answer); };
    const dialog = h('dialog', {
      class: 'ask m-auto w-[min(26rem,calc(100vw-2rem))] bg-transparent p-0',
      'aria-label': text,
      oncancel: (e) => { e.preventDefault(); done(false); },
      onclick: (e) => { if (e.target === dialog) done(false); },   // a tap on the dimmed page is "no"
    }, h('div', { class: 'panel-wood p-3' }, h('div', { class: 'panel flex flex-col items-center gap-3 p-4 text-center text-ink' },
      sprite && pic(sprite, 64),
      h('p', { class: 'text-2xl leading-snug', text }),
      cost != null && h('p', { class: 'text-xl' }, coins(cost, 28)),
      h('div', { class: 'mt-1 grid w-full grid-cols-1 gap-3 min-[400px]:grid-cols-2' },   // stacked on the narrowest phones, yes on top
        h('button', { type: 'button', class: 'btn btn-plain min-h-16 min-w-0 px-2 text-xl', onclick: () => done(false), text: no }),
        h('button', { type: 'button', class: 'btn btn-mint min-h-16 min-w-0 px-2 text-xl max-[399px]:order-first', onclick: () => done(true), text: yes })))));
    document.body.append(dialog);
    dialog.showModal();
  });
}

// Shared pieces of markup.
const card = (props, ...kids) => h('section', { ...props, class: `panel p-3 ${props.class || ''}` }, ...kids);
const primary = 'btn btn-mint min-h-16 px-6 text-2xl';
const secondary = 'btn btn-plain min-h-16 px-5 text-2xl';
const bottomBar = (...kids) => h('div', { class: 'panel-wood fixed -inset-x-2 -bottom-2 z-10 pb-[calc(env(safe-area-inset-bottom)+8px)]' },
  h('div', { class: 'mx-auto flex max-w-xl items-center gap-3 px-4 py-1' }, ...kids));

// ---------- saving ----------

function save() {
  if (!state) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* private mode: play on without saving */ }
}

function loadSave() {
  try {
    if (localStorage.getItem(SAVE_KEY) === null && localStorage.getItem(OLD_SAVE_KEY) !== null) {
      localStorage.setItem(SAVE_KEY, localStorage.getItem(OLD_SAVE_KEY));
      localStorage.removeItem(OLD_SAVE_KEY);
    }
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!saved || saved.theme !== theme.id || !R.PHASES.includes(saved.phase)) return null;   // 'done' = on the last Mall trip
    saved.name = R.cleanName(saved.name) || 'Player';
    saved.look = checkLook(saved.look);
    return R.upgradeSave(theme, saved);
  } catch { return null; }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing to clear */ }
}

// ---------- start screen ----------

function startScreen() {
  const saved = loadSave();
  const fame = saved ? R.fameLevel(theme, saved) : 0;
  const resume = () => { state = saved; view = 'shop'; dayScreen(); };
  show(
    // A wooden sign hangs over the town.
    h('header', { class: 'relative mx-auto mt-2 w-fit' },
      h('span', { class: 'absolute -top-2 left-8 h-4 w-1.5 bg-border-strong' }),
      h('span', { class: 'absolute -top-2 right-8 h-4 w-1.5 bg-border-strong' }),
      h('div', { class: 'panel-wood flex items-center gap-2 px-4 py-3' },
        pic('drawn/lemon', 32),
        h('h1', { class: 'title-px whitespace-nowrap text-3xl leading-none', text: 'Lemonade Stand' }),
        pic('drawn/lemonade', 32))),
    h('div', { class: 'panel mt-4 p-1' }, townBanner(saved)),
    h('p', { class: 'title-px mt-3 text-center text-xl', text: 'Build a lemonade empire!' }),
    saved && card({ class: 'mt-4' },
      h('div', { class: 'flex items-center gap-3' },
        h('span', { class: 'bg-surface-sunken p-1 ring-2 ring-border' }, kidCanvas(saved.look, { scale: 2, crop: CROPS.head, label: saved.name })),
        h('div', { class: 'min-w-0 flex-1' },
          h('p', { class: 'truncate text-2xl', text: theme.standName(saved.name) }),
          h('p', { class: 'mt-1 flex flex-wrap items-center gap-x-3 text-ink-muted' },
            h('span', { text: dayText(saved) }), coins(saved.cash + saved.piggy, 20),
            fame > 0 && h('span', { class: 'inline-flex items-center gap-1' }, pic('drawn/star', 20), String(fame))))),
      stuffShelf(saved, 32, 'mt-3')),
    bottomBar(
      h('button', {
        type: 'button', class: saved ? secondary : `${primary} flex-1`,
        onclick: () => {
          if (!saved) return makeScreen();
          ask({ text: `Start a new game? ${saved.name}'s game will be gone.`, yes: 'New game', no: 'Keep it' }).then((ok) => ok && makeScreen());
        },
      }, saved ? 'New' : 'Play'),
      saved && h('button', { type: 'button', class: `${primary} flex-1`, onclick: resume }, 'Keep playing ›')),
  );
}

// The title screen's town: every place scrolls slowly past behind your stand,
// and customers walk up along the sidewalk. Your kid and your own cart if you
// have a game going, a random kid at a stand if not.
function townBanner(saved) {
  const W = 168, H = 124, GROUND = 118;
  const s = fitScale(W, contentWidth() - 8);
  const canvas = h('canvas', { width: W, height: H, class: 'pixel block', style: `width:${W * s}px;height:${H * s}px`, role: 'img', 'aria-label': 'A lemonade stand in town, with customers walking up' });
  const look = saved?.look ?? randomLook();
  const cart = theme.carts[saved?.cart ?? 2];
  (async () => {
    let assets;
    try {
      assets = await Promise.all([
        Promise.all(theme.places.map((pl) => loadImg(`assets/sprites/places/${pl.sprite}.png`))),
        loadImg(`assets/sprites/drawn/${cart.scene?.sprite ?? cart.sprite}.png`), loadImg('assets/sprites/drawn/coin.png'),
        loadPose('Idle', 'Front'), loadPose('Walk', 'Left'),
      ]);
    } catch { return; }
    const [scenes, cartImg, coinImg, idle, walk] = assets;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const at = standLayout(cart, 52, GROUND, W), STOP_X = at.stopX, SPEED = 0.03, PAUSE = 800, HOLD = 5000, FADE = 900;
    const walkers = [];
    let nextAt = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now();
    const frame = (now) => {
      if (!canvas.isConnected) return;
      const t = still ? 0 : now - t0;
      // Town: the stand stays parked. Each place shows for a while, then fades into the next.
      const view = (i) => { ctx.drawImage(scenes[i % scenes.length], 0, 0); ctx.drawImage(scenes[(i + 1) % scenes.length], 112, 0); };
      const n = Math.floor(t / HOLD), into = t - n * HOLD;
      view(n);
      if (into > HOLD - FADE) { ctx.globalAlpha = (into - (HOLD - FADE)) / FADE; view(n + 1); ctx.globalAlpha = 1; }
      // Sidewalk.
      ctx.fillStyle = '#8f89a3'; ctx.fillRect(0, 96, W, 2);
      ctx.fillStyle = '#b8b3c7'; ctx.fillRect(0, 98, W, H - 98);
      ctx.fillStyle = '#a29db4';
      for (let x = 8; x < W; x += 16) ctx.fillRect(x, 98, 1, H - 98);
      // Your kid behind your cart.
      inClip(ctx, at.clip, () => drawKidNow(ctx, look, idle, { frame: Math.floor(t / 220) % 4, x: at.kidX, y: at.kidY }));
      ctx.drawImage(cartImg, at.cartX, at.cartY);
      // Customers: a new one every so often; about half stop to buy.
      if (!still && t >= nextAt) { walkers.push({ start: t, buys: Math.random() < 0.55, look: randomLook() }); nextAt = t + 1400 + Math.random() * 1400; }
      for (let i = walkers.length - 1; i >= 0; i--) {
        const w = walkers[i], dt = t - w.start;
        const arrive = (W - STOP_X) / SPEED;
        let x = W - dt * SPEED, walking = true;
        if (w.buys) {
          if (dt >= arrive && dt < arrive + PAUSE) { x = STOP_X; walking = false; }
          else if (dt >= arrive + PAUSE) x = STOP_X - (dt - arrive - PAUSE) * SPEED;
        }
        if (x < -32) { walkers.splice(i, 1); continue; }
        drawKidNow(ctx, w.look, walk, { dir: 'Left', frame: walking ? Math.floor(dt / 150) % 4 : 0, x, y: GROUND - 30 });
        if (!walking) ctx.drawImage(coinImg, 0, 0, 32, 32, STOP_X - 6, GROUND - 42 - Math.min(10, (dt - arrive) / 40), 16, 16);
      }
      if (!still) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  })();
  return canvas;
}

// ---------- make your kid ----------

const TABS = [
  { id: 'skin', label: 'Skin', crop: CROPS.head },
  { id: 'hair', label: 'Hair', crop: CROPS.head },
  { id: 'eyes', label: 'Eyes', crop: [11, 9, 10] },
  { id: 'top', label: 'Shirt', crop: CROPS.top },
  { id: 'bottom', label: 'Pants', crop: CROPS.bottom },
  { id: 'shoes', label: 'Shoes', crop: CROPS.shoes },
];

function makeScreen() {
  draft = draft || { name: '', look: randomLook(), tab: 'skin' };
  const preview = kidCanvas(draft.look, { scale: 3, animate: true, label: 'Your kid' });
  const sign = h('p', { class: 'panel absolute inset-x-0 top-2 mx-auto w-fit max-w-[92%] truncate px-2 pt-1 text-base' });
  const paintSign = () => { sign.textContent = draft.name ? theme.standName(draft.name) : theme.title; };
  paintSign();

  const nameHelp = h('p', { id: 'name-help', class: 'mt-2 min-h-6 text-ink-muted', text: 'Up to 12 letters.' });
  const nameInput = h('input', {
    id: 'kid-name', type: 'text', value: draft.name, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false',
    enterkeyhint: 'done', placeholder: 'Type your name', 'aria-describedby': 'name-help',
    class: 'field mt-2 block min-h-14 w-full text-2xl',
    oninput: (event) => {
      const clean = R.cleanName(event.target.value);
      if (clean !== event.target.value.trim()) event.target.value = clean;
      draft.name = clean;
      nameHelp.textContent = 'Up to 12 letters.';
      nameHelp.classList.replace('text-danger', 'text-ink-muted');
      paintSign();
    },
    onkeydown: (event) => { if (event.key === 'Enter') event.target.blur(); },
  });

  const tabRow = h('div', { class: 'grid grid-cols-3 gap-2 sm:grid-cols-6', role: 'tablist', 'aria-label': 'Change your kid' });
  const panel = h('div', { class: 'mt-4', role: 'tabpanel', id: 'kid-panel' });

  const repaint = () => {
    preview.repaint(draft.look);
    tabRow.replaceChildren(...TABS.map((tab) => {
      const on = draft.tab === tab.id;
      return h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(on), 'aria-controls': 'kid-panel',
        class: 'btn btn-plain min-h-20 flex-col gap-1 px-1 text-sm',
        onclick: () => { draft.tab = tab.id; repaint(); },
      }, kidCanvas(draft.look, { scale: Math.max(1, Math.floor(40 / tab.crop[2])), crop: tab.crop }), tab.label);
    }));
    panel.replaceChildren(...optionsFor(draft.tab, (change) => { Object.assign(draft.look, change); repaint(); }));
  };
  repaint();

  show(
    h('div', { class: 'flex items-center justify-between' },
      h('button', { type: 'button', class: 'btn btn-plain min-h-14 px-4 text-lg', onclick: startScreen, text: '‹ Back' }),
      h('h1', { class: 'title-px text-2xl', text: 'Make your kid' }),
      h('span', { class: 'w-20' }),
    ),
    h('div', { class: 'panel relative mx-auto mt-4 w-fit p-0' },
      h('img', { src: 'assets/sprites/places/square.png', alt: '', width: 336, height: 288, class: 'pixel block' }),
      h('div', { class: 'absolute bottom-2 left-1/2 -translate-x-1/2' }, preview),
      sign,
    ),
    card({ class: 'mt-4' },
      h('label', { for: 'kid-name', class: 'text-lg', text: 'Your name' }),
      nameInput, nameHelp,
    ),
    card({ class: 'mt-4' }, tabRow, panel),
    bottomBar(
      h('button', { type: 'button', class: secondary, onclick: () => { draft.look = randomLook(); repaint(); } }, shuffleIcon(), 'Shuffle'),
      h('button', {
        type: 'button', class: `${primary} flex-1`,
        onclick: () => {
          if (!draft.name) {
            nameHelp.textContent = 'Type your name first!';
            nameHelp.classList.replace('text-ink-muted', 'text-danger');
            nameInput.focus();
            return;
          }
          goalScreen();
        },
      }, 'Start ›'),
    ),
  );
}

// After making your kid: pick what the piggy bank is for, then the game starts.
function goalScreen() {
  draft.length ??= theme.days;
  draft.goals ??= R.goalChoices(theme).map((g) => g.id);   // picked once, kept while you change the length
  const start = (goal) => {
    state = R.newGame(theme, { name: draft.name, look: { ...draft.look }, goal, length: draft.length, seed: (Math.random() * 2 ** 32) >>> 0 });
    draft = null;
    save();
    dayScreen();
  };
  show(
    h('h1', { class: 'title-px pt-4 text-4xl', text: 'How long?' }),
    h('div', { class: 'mt-3 grid grid-cols-4 gap-2', role: 'group', 'aria-label': 'Game length' }, theme.lengths.map((n) => h('button', {
      type: 'button', 'aria-pressed': String(draft.length === n), class: 'btn btn-plain min-h-20 flex-col px-1 text-2xl',
      onclick: () => { draft.length = n; goalScreen(); },
    }, n === 0 ? h('span', { role: 'img', 'aria-label': 'Endless', class: 'flex h-[1lh] items-center' }, infinitySign()) : h('span', { text: String(n) }),
      h('span', { class: 'text-sm', text: n === 0 ? 'Endless' : 'days' })))),
    draft.length !== 30 && h('p', { class: 'title-px mt-2 text-base', text: draft.length === 0 ? 'Play as long as you like. Close the stand when you are done.' : 'Summer, then fall, then winter!' }),
    h('h2', { class: 'title-px mt-8 text-3xl', text: 'What are you saving for?' }),
    h('p', { class: 'title-px mt-2 text-lg', text: draft.length === 0 ? 'Fill your piggy bank!' : 'Fill your piggy bank by the last day!' }),
    h('div', { class: 'mt-4 space-y-3' }, draft.goals.map((id) => theme.goals.find((g) => g.id === id)).map((g) => ({ ...g, cost: g.cost * (draft.length === 0 ? 1 : draft.length / 30) })).map((g) => h('button', {
      type: 'button', class: 'panel flex w-full items-center gap-4 p-3 text-left active:translate-y-1', onclick: () => start(g.id),
    },
      pic(`drawn/${g.sprite}`, 64),
      h('span', { class: 'min-w-0 flex-1' }, h('span', { class: 'block text-2xl', text: g.name }), h('span', { class: 'mt-1 block' }, coins(g.cost, 24))),
      h('span', { class: 'text-3xl', 'aria-hidden': 'true', text: '›' })))),
    bottomBar(h('button', { type: 'button', class: `${secondary} flex-1`, onclick: makeScreen, text: '‹ Back' })),
  );
}

function pixelSign(kind, cls = 'size-7') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('class', `block shrink-0 ${cls}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('fill', 'currentColor');
  const bars = { plus: [[0, 5, 14, 4], [5, 0, 4, 14]], minus: [[0, 5, 14, 4]], equals: [[0, 2, 14, 4], [0, 8, 14, 4]] }[kind];
  for (const [x, y, w, hgt] of bars) {
    const r = document.createElementNS(ns, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', hgt);
    svg.append(r);
  }
  return svg;
}

// ∞ drawn on the font's pixel grid: the font has no ∞, and the fallback glyph looked thin and small.
// 15 x 9 font pixels: the digits are 9 font pixels tall (9/16 em) with 2-pixel sides, so this matches them.
function infinitySign() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 15 9');
  svg.setAttribute('style', `height:${INFINITY_EM}em;width:auto`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('fill', 'currentColor');
  const rows = ['.xxxx.....xxxx.', 'xx..xx...xx..xx', 'xx...xx.xx...xx', 'xx....xxx....xx', 'xx.....x.....xx',
    'xx....xxx....xx', 'xx...xx.xx...xx', 'xx..xx...xx..xx', '.xxxx.....xxxx.'];
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== 'x') return;
    const r = document.createElementNS(ns, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1); r.setAttribute('height', 1);
    svg.append(r);
  }));
  return svg;
}
const INFINITY_EM = 9 / 16;

function shuffleIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'size-6');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const d of ['M16 3h5v5', 'M4 20 21 3', 'M21 16v5h-5', 'M15 15l6 6', 'M4 4l5 5']) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

// The swatches for one tab. Each swatch shows the kid wearing that choice, so
// nothing needs reading.
function optionsFor(tab, pick) {
  const look = draft.look;
  const dot = (color, on, label, change) => h('button', {
    type: 'button', 'aria-label': label, 'aria-pressed': String(on), onclick: () => pick(change),
    class: 'btn btn-plain min-h-16 w-full px-0',
  }, h('span', { class: 'block size-8 ring-2 ring-ink', style: `background:${color}` }));
  const swatch = (change, crop, scale, on, label) => h('button', {
    type: 'button', 'aria-label': label, 'aria-pressed': String(on), onclick: () => pick(change),
    class: 'btn btn-plain min-h-16 w-full overflow-hidden px-0',
  }, kidCanvas({ ...look, ...change }, { crop, scale }));
  // Cells fill the row and the gap keeps neighbors apart, so a slightly-off tap still lands right.
  const grid = (cols, ...kids) => h('div', { class: `grid ${cols} gap-3` }, ...kids);

  if (tab === 'skin') {
    return [grid('grid-cols-3', CHOICES.skin.map((c, i) => dot(c.color, look.skin === c.row, `Skin ${i + 1}`, { skin: c.row })))];
  }
  if (tab === 'hair') {
    return [
      grid('grid-cols-3', CHOICES.hairStyle.map((s) => swatch({ hairStyle: s }, CROPS.head, 3, look.hairStyle === s, `Hair style ${s + 1}`))),
      h('div', { class: 'mt-4' }, grid('grid-cols-3', CHOICES.hairColor.map((c, i) => dot(c.color, look.hairColor === c.row, `Hair color ${i + 1}`, { hairColor: c.row })))),
    ];
  }
  if (tab === 'eyes') {
    return [grid('grid-cols-2 min-[360px]:grid-cols-4', CHOICES.eyes.map((e) => swatch({ eyes: e }, [11, 9, 10], 6, look.eyes === e, `Eyes ${e + 1}`)))];
  }
  const crop = { top: CROPS.top, bottom: CROPS.bottom, shoes: CROPS.shoes }[tab];
  const scale = tab === 'shoes' ? 5 : 4;
  const name = { top: 'Shirt', bottom: 'Pants', shoes: 'Shoes' }[tab];
  return [grid('grid-cols-3 min-[360px]:grid-cols-4 sm:grid-cols-5', CHOICES[tab].map((n) => swatch({ [tab]: n }, crop, scale, look[tab] === n, `${name} ${n + 1}`)))];
}

// ---------- the day: Morning → Shop → Price → Sell → Evening ----------

let view = 'shop';       // inside the shop phase: 'shop' (buy) or 'sell' (set the price)
let cupPrice = 2;
let adPick = null;        // the ad whose place picker is open (flyers, newspaper)

// Pixel art is sized so each art pixel is a whole number of device pixels.
const dpr = () => Math.max(1, Math.round(window.devicePixelRatio || 1));
function fitScale(native, target, round = Math.floor) {
  const k = Math.max(1, round((target * dpr()) / native));
  return k / dpr();
}
const contentWidth = () => Math.min(app.clientWidth, 576) - 32;

const SPRITE_FILES = { cup: 'drawn/cups', cookie: 'food/cookies', kids: 'drawn/person', parade: 'drawn/star', ants: 'food/cookies', wind: 'drawn/cloud' };
const spritePath = (key) => SPRITE_FILES[key] || `drawn/${key}`;

// A 32 px sprite at about `target` CSS px.
function pic(path, target, extra = '', alt = '') {
  const size = 32 * fitScale(32, target, Math.round);
  return h('img', {
    src: `assets/sprites/${path}.png`, alt, 'aria-hidden': alt ? null : 'true',
    class: `pixel inline-block shrink-0 ${extra}`, style: `width:${size}px;height:${size}px`,
  });
}
const coins = (n, target = 22) => h('span', { class: 'inline-flex items-center gap-1' }, pic('drawn/coin', target), String(n));

const WEATHER_TIP = {
  sunny: 'A nice day for lemonade.',
  hot: 'Hot! Everyone is thirsty.',
  cloudy: 'Cloudy. Fewer people out.',
  rainy: 'Rainy. Most people stay in.',
};
const PRICE_TIP = {
  sunny: 'On sunny days, most people will pay 2.',
  hot: 'On hot days, people will pay 3!',
  cloudy: 'On cloudy days, 2 or 1 works best.',
  rainy: 'On rainy days, try 1.',
};

// The smallest button in the game: 56 px tall and at least 64 wide (kids' fingers).
const smallButton = 'btn btn-plain min-h-14 min-w-16 px-4 text-lg';

// Pinned to the top while you scroll, so coins and savings stay in view
// next to the shop and the bank. A fixed height lets the "You can make"
// card pin right under it (see BAR_H).
const BAR_H = 84;
const dayText = (s) => (R.endless(theme, s) ? `Day ${s.day}` : `Day ${s.day} of ${R.lastDay(theme, s)}`);
const lengthText = (n) => (n === 0 ? 'Endless' : `${n} days`);

// With the radio: today's weather and the next days', small, beside the day.
function radioIcons() {
  if (!R.has(state, 'radio')) return null;
  const days = Array.from({ length: R.forecastDays(theme, state) }, (_, k) => state.day + k);
  const names = days.map((d) => R.weatherOf(theme, state, d));
  return h('span', { class: 'flex shrink-0 items-center', role: 'img', 'aria-label': `Weather: ${names.map((w) => w.name).join(', ')}` },
    names.map((w) => pic(spritePath(w.sprite), 18)));
}

function topBar(cash = state.cash) {
  // The wood runs edge to edge like the bottom bar (no side frames), so on an
  // iPad it reads as a toolbar, not a card stuck to the status bar. The contents line up with the page.
  return h('header', {
    class: 'panel-wood sticky top-0 z-20 -mt-6 pt-[env(safe-area-inset-top)]',
    style: `height:calc(${BAR_H}px + env(safe-area-inset-top));margin-inline:calc(50% - 50vw);border-inline-width:0;border-image-width:10px 0`,
  }, h('div', { class: 'mx-auto flex h-full max-w-[calc(36rem+16px)] items-center gap-2 px-4' },
    h('button', { type: 'button', 'aria-label': 'Home', onclick: startScreen, class: 'btn btn-plain px-0.5' },
      kidCanvas(state.look, { scale: 2, crop: CROPS.head })),
    h('div', { class: 'min-w-0 flex-1' },
      // With the radio there's no room for name, day and forecast: the day moves up, the forecast goes under it.
      R.has(state, 'radio')
        ? [h('p', { class: 'title-px truncate text-sm', }, h('span', { class: 'max-[359px]:hidden', text: `${R.dayName(theme, state).slice(0, 3)} · ` }), dayText(state)), h('div', { class: 'mt-1' }, radioIcons())]
        // Without the radio: today's weather beside your name, so it's in view while you shop and set a price.
        : [h('p', { class: 'flex items-center gap-1.5' }, h('span', { class: 'title-px min-w-0 truncate text-lg', text: state.name }),
            h('span', { class: 'shrink-0', role: 'img', 'aria-label': `Today: ${R.weatherOf(theme, state).name}` }, pic(spritePath(R.weatherOf(theme, state).sprite), 24))),
          h('p', { class: 'title-px mt-1 truncate text-sm', }, h('span', { class: 'max-[359px]:hidden', text: `${R.dayName(theme, state).slice(0, 3)} · ` }), dayText(state))]),
    // Savings over coins, in one frame: side by side they left too little room for the day on phones.
    h('span', { class: 'panel flex shrink-0 flex-col items-start justify-center px-1 py-0 text-lg leading-none text-ink' },
      h('span', { class: 'inline-flex items-center gap-1', 'aria-label': `${state.piggy} coins saved` }, pic('drawn/piggy', 22), String(state.piggy)),
      h('span', { 'aria-label': `${cash} coins` }, coins(cash, 22)))),
  );
}

function dayScreen() {
  if (state.phase === 'morning') return morningScreen();
  if (state.phase === 'shop') return view === 'sell' ? sellScreen() : shopScreen();
  if (state.phase === 'evening') return eveningScreen();
  return theme.mall ? mallScreen() : endScreen();   // game over: the last Mall trip comes first
}

// ----- Morning: weather, news, pick a place -----

function morningScreen() {
  const weather = R.weatherOf(theme, state);
  const col = (contentWidth() - 12) / 2;
  const night = state.day > 1 && state.night;
  const meltedIce = night && Object.keys(night.melted).length > 0;
  const ahead = Array.from({ length: R.forecastDays(theme, state) - 1 }, (_, k) => state.day + 1 + k);
  const due = state.order?.day === state.day ? state.order : null;
  show(
    topBar(),
    h('h1', { class: 'title-px mt-4 text-3xl', text: state.day === 1 ? `Hi, ${state.name}!` : 'Good morning!' }),
    (meltedIce || night?.growth > 0) && card({ class: 'mt-4 space-y-2' },
      meltedIce && h('p', { class: 'flex items-center gap-3' }, pic('drawn/ice', 32), 'Your ice melted in the night.'),
      night?.growth > 0 && h('p', { class: 'flex items-center gap-3' }, pic('drawn/piggy', 32), `Your piggy bank grew! +${night.growth}`),
    ),
    night?.month && card({ class: 'mt-4 flex items-center gap-4' }, pic('drawn/star', 48),
      h('div', {},
        h('p', { class: 'text-sm uppercase text-ink-muted', text: `Month ${night.month.n + 1} begins!` }),
        h('p', { class: 'flex items-center gap-2 text-lg' }, 'Last month you earned', coins(night.month.earned, 24)))),
    night?.missed && card({ class: 'mt-4 flex items-center gap-3' }, pic('drawn/order', 32), `${night.missed.name} found another stand.`),
    card({ class: 'mt-4' },
      h('div', { class: 'flex items-center gap-4' },
        pic(`drawn/${weather.sprite}`, 64),
        h('div', {},
          h('p', { class: 'text-sm uppercase text-ink-muted', text: [R.dayName(theme, state), R.seasonOf(theme, state)?.name].filter(Boolean).join(' · ') }),
          h('p', { class: 'text-2xl', text: weather.name }),
          h('p', { class: 'text-ink-muted', text: WEATHER_TIP[weather.id] }))),
      ahead.length > 0 && h('div', { class: 'mt-2 flex items-center justify-around border-t-2 border-border pt-2' },
        pic('drawn/radio', 32, '', 'Radio'),
        ahead.map((d) => h('span', { class: 'flex flex-col items-center text-sm', role: 'img', 'aria-label': `${R.dayName(theme, state, d)}: ${R.weatherOf(theme, state, d).name}` },
          h('span', { text: R.dayName(theme, state, d).slice(0, 3) }), pic(`drawn/${R.weatherOf(theme, state, d).sprite}`, 32))))),
    challengeCard(),
    due && card({ class: 'mt-4 flex items-center gap-4' }, pic('drawn/order', 48),
      h('p', { class: 'text-lg' }, `Today: bring ${due.cups} cups of lemonade to the ${theme.places[due.place].name} for ${due.name}.`)),
    [state.event, state.surprise].map((e) => e && card({ class: 'mt-4 flex items-center gap-4' },
      pic(spritePath(e.sprite), 48),
      h('p', { class: 'text-lg', text: e.text }))),
    state.broken && brokenCard(),
    state.upcoming && upcomingCard(),
    state.offer && offerCard(),
    fameCard(),
    // Stops before picking a place: the Mall (free) and, with a bike or the truck, the Bank.
    h('div', { class: `mt-4 grid gap-3 ${R.canBankStop(theme, state) ? 'grid-cols-2' : ''}` },
      h('button', { type: 'button', class: 'btn btn-plain min-h-24 flex-col gap-1 px-2 py-2 text-xl leading-tight', onclick: () => { R.visitMall(theme, state); save(); mallScreen(); } },
        pic('drawn/bag', 40), 'The Mall', h('span', { class: 'text-sm text-success', text: 'Free' })),
      R.canBankStop(theme, state) && h('button', {
        type: 'button', class: 'btn btn-plain min-h-24 flex-col gap-1 px-2 py-2 text-xl leading-tight',
        onclick: () => { if (R.startBankStop(theme, state)) { save(); bankStopScreen(); } else toast('Not enough coins.'); },
      }, pic(R.has(state, 'bike') ? 'drawn/bike' : 'drawn/truck', 40), 'The Bank',
        h('span', { class: 'text-sm' }, state.bankStopDay === state.day ? 'Paid today' : coins(theme.bankStopCost, 18)))),
    h('p', { class: 'mt-2 text-center text-sm text-ink-muted', text: 'Stops before you pick a place. They don’t use up the day.' }),
    h('h2', { class: 'title-px mt-8 text-3xl', text: 'Where to today?' }),
    h('div', { class: 'mt-3 grid grid-cols-2 gap-3' }, theme.places.map((place, i) => placeCard(place, i, col))),
  );
}

// Something you own broke, just for today: fix it, or do without.
function brokenCard() {
  const b = R.breakdownOf(theme, state);
  if (state.broken.fixed) return card({ class: 'mt-4 flex items-center gap-4' }, pic(`drawn/${b.sprite}`, 48), h('p', { class: 'text-lg', text: 'All fixed!' }));
  return card({ class: 'mt-4 ring-4 ring-danger' },
    h('div', { class: 'flex items-center gap-4' }, pic(`drawn/${b.sprite}`, 48),
      h('div', { class: 'min-w-0 flex-1' },
        h('p', { class: 'text-sm uppercase text-ink-muted', text: 'Oh no!' }),
        h('p', { class: 'text-lg', text: b.text }),
        h('p', { class: 'text-sm text-ink-muted', text: `${b.without} It's fine again tomorrow.` }))),
    h('button', {
      type: 'button', class: `${primary} mt-3 w-full gap-2`, disabled: state.cash < b.fix,
      onclick: () => { if (R.fixBroken(theme, state)) { save(); morningScreen(); toast('Fixed!'); } },
    }, 'Fix it for', coins(b.fix, 24)),
    state.cash < b.fix && h('p', { class: 'mt-2 text-sm text-ink-muted', text: 'Not enough pocket coins to fix it today.' }));
}

// The Mall: fun things to buy with what you've earned. Free to visit; back to the morning after.
function mallScreen(keepScroll = false) {
  const y = window.scrollY;
  const last = state.phase === 'done';   // the trip after the last day, before "See how you did"
  const have = state.piggy + state.cash;
  const refresh = () => mallScreen(true);
  const buy = async (sprite, name, cost, doIt) => {
    if (!(await ask({ text: `Buy ${name.toLowerCase()}?`, sprite: `drawn/${sprite}`, cost, yes: 'Buy it!', no: 'Not now' }))) return;
    if (doIt()) { save(); refresh(); toast(`You got ${name.toLowerCase()}!`); } else toast('Not enough coins.');
  };
  const goalGot = (g) => g.got ?? g.name;
  const goal = R.goalOf(theme, state);
  const row = (sprite, name, cost, owned, onBuy) => h('li', { class: 'flex items-center gap-3 py-3' },
    pic(`drawn/${sprite}`, 48, owned || have >= cost ? '' : 'opacity-60'),
    h('div', { class: 'min-w-0 flex-1' }, h('p', { class: 'text-lg', text: name }), owned ? h('p', { class: 'text-sm text-success', text: 'You have it!' }) : coins(cost, 20)),
    !owned && h('button', { type: 'button', class: smallButton, disabled: have < cost, onclick: onBuy, text: 'Buy' }));
  show(
    topBar(),
    h('h1', { class: 'title-px mt-4 text-3xl', text: last ? 'Last stop: the Mall!' : 'The Mall' }),
    last && h('p', { class: 'title-px mt-1 text-lg', text: 'Spend your hard-earned coins!' }),
    h('div', { class: 'mt-3' }, sceneBanner(theme.mall, 224, true, true)),
    card({ class: 'mt-4 flex items-center gap-3' }, pic('drawn/piggy', 32),
      h('p', { class: 'flex flex-wrap items-center gap-x-2' }, 'You have', coins(have, 22), h('span', { class: 'text-sm text-ink-muted', text: 'Piggy bank and pocket coins both count.' }))),
    goal && card({ class: 'mt-4 ring-4 ring-accent' },
      h('h2', { class: 'flex items-center gap-2 text-xl' }, pic('drawn/star', 24), 'Your goal'),
      h('ul', {}, row(goal.sprite, state.goalBought ? goalGot(goal) : goal.name, goal.cost, !!state.goalBought, () => buy(goal.sprite, goalGot(goal), goal.cost, () => R.buyGoal(theme, state))))),
    card({ class: 'mt-4' },
      h('h2', { class: 'text-xl', text: 'Fun things' }),
      h('p', { class: 'text-sm text-ink-muted', text: 'Work hard, then treat yourself!' }),
      h('ul', { class: 'mt-1 divide-y-2 divide-border' }, theme.mall.items.map((w) =>
        row(w.sprite, w.name, w.cost, R.ownsWish(state, w.id), () => buy(w.sprite, w.name, w.cost, () => R.buyWish(theme, state, w.id)))))),
    stuffShelf(),
    bottomBar(last
      ? h('button', { type: 'button', class: `${primary} flex-1`, onclick: () => { clearSave(); endScreen(); window.scrollTo(0, 0); } }, 'See how you did ›')
      : h('button', { type: 'button', class: `${primary} flex-1`, onclick: () => { save(); morningScreen(); window.scrollTo(0, 0); } }, 'Back ›')),
  );
  if (keepScroll) window.scrollTo(0, y);
}

// Everything you've bought at the Mall, on a wooden shelf.
function stuffShelf(s = state, size = 40, cls = 'mt-4') {
  const goal = R.goalOf(theme, s);
  const things = [...(s.goalBought && goal ? [goal] : []), ...(s.stuff ?? []).map((id) => R.wishOf(theme, id)).filter(Boolean)];
  if (!things.length) return null;
  return h('div', { class: `panel-wood ${cls} px-3 py-2` },
    h('p', { class: 'title-px text-sm', text: 'My stuff' }),
    h('div', { class: 'mt-1 flex flex-wrap gap-2', role: 'img', 'aria-label': `My stuff: ${things.map((t) => t.name).join(', ')}` },
      things.map((t) => h('span', { class: 'panel p-0.5' }, pic(`drawn/${t.sprite}`, size)))));
}

// Fame: a star per level; more people come everywhere as it grows.
// With a bike or the truck: a quick morning stop at the Bank. Then back to pick a place.
function bankStopScreen(keepScroll = false) {
  const y = window.scrollY;
  show(
    topBar(),
    h('h1', { class: 'title-px mt-4 text-3xl', text: 'Quick stop at the Bank' }),
    h('div', { class: 'mt-3' }, sceneBanner(theme.places.find((p) => p.bank), 224)),
    bankCard(() => bankStopScreen(true)),
    bottomBar(h('button', { type: 'button', class: `${primary} flex-1`, onclick: () => { save(); morningScreen(); window.scrollTo(0, 0); } }, 'Off to sell ›')),
  );
  if (keepScroll) window.scrollTo(0, y);
}

function fameCard() {
  const level = R.fameLevel(theme, state), next = R.fameToNext(theme, state);
  return card({ class: 'mt-4' },
    h('p', { class: 'text-sm uppercase text-ink-muted', text: `${theme.standName(state.name)}: fame` }),
    h('div', { class: 'mt-1 flex justify-between', role: 'img', 'aria-label': `Fame ${level} of ${theme.fame.max}` },
      Array.from({ length: theme.fame.max }, (_, k) => pic('drawn/star', 24, k < level ? '' : 'brightness-0 opacity-20'))),
    h('p', { class: 'mt-1 text-sm text-ink-muted', text: next ? `${next} more cups sold for the next star. More stars, more people!` : 'The whole town knows your stand!' }));
}

function upcomingCard() {
  const u = state.upcoming;
  return card({ class: 'mt-4 flex items-center gap-4' }, pic(spritePath(u.sprite), 48),
    h('div', {}, h('p', { class: 'text-sm uppercase text-ink-muted', text: 'Tomorrow' }), h('p', { class: 'text-lg', text: u.text })));
}

function offerCard() {
  const o = state.offer;
  return card({ class: 'mt-4' },
    h('div', { class: 'flex items-center gap-4' }, pic(o.party ? 'drawn/gift' : 'drawn/order', 48),
      h('div', {},
        h('p', { class: 'text-sm uppercase text-ink-muted', text: o.party ? 'A birthday party!' : 'An order!' }),
        h('p', { class: 'text-lg', text: o.party ? `${o.name} is having a birthday party at the ${theme.places[o.place].name} tomorrow, and wants ${o.cups} cups of lemonade!`
          : `${o.name} wants ${o.cups} cups of lemonade at the ${theme.places[o.place].name} tomorrow.` }),
        h('p', { class: 'mt-1 flex items-center gap-2 text-lg' }, 'You get', coins(o.pay, 24)),
        o.away && h('p', { class: 'text-sm text-success', text: `+${theme.orders.awayBonus} extra: you haven't sold there in a while!` }))),
    h('div', { class: 'mt-3 flex gap-2' },
      h('button', { type: 'button', class: `${primary} flex-1`, onclick: () => { R.acceptOffer(theme, state); save(); morningScreen(); toast(`See you tomorrow, ${o.name}!`); } }, 'Yes!'),
      h('button', { type: 'button', class: secondary, onclick: () => { R.declineOffer(theme, state); save(); morningScreen(); } }, 'No thanks')));
}

function placeCard(place, i, col) {
  const m = state.market[i];
  const crowd = m.crowd + m.crowdAdd;
  const closed = R.isClosed(theme, state, i);
  const tired = R.tiredLevel(state, i) > 0;
  const people = closed ? 0 : crowd >= 15 ? 3 : crowd >= 9 ? 2 : 1;
  const event = state.event?.place === i ? state.event : null;
  const busy = theme.weekNotes?.[place.id]?.[R.weekday(state)];
  // One note per card, most important first.
  const orderToday = state.order?.day === state.day && state.order.place === i;
  const note = closed ? { icon: null, text: 'Closed today', cls: 'text-danger' }
    : orderToday ? { icon: 'drawn/order', text: 'Your order!', cls: '' }
    : adsArriving(i) ? { icon: `drawn/${theme.ads[adsArriving(i)].sprite}`, text: adsArriving(i) === 'flyers' ? 'Your flyers!' : 'Your ad!', cls: '' }
    : event?.bad ? { icon: spritePath(event.sprite), text: 'Another stand', cls: 'text-danger' }
    : event ? { icon: 'drawn/star', text: 'Special today!', cls: '' }
    : busy ? { icon: 'drawn/star', text: busy, cls: '' }
    : tired ? { icon: 'drawn/zzz', text: 'Here lately', cls: 'text-ink-muted' }
    : !state.history.some((r) => r.place === i) ? { icon: 'drawn/star', text: 'New for you!', cls: 'text-success' }
    : null;
  // Prices: 1-3 coins, ranked against today's other places (one of each recipe pack).
  const cost = (k) => theme.recipe.reduce((sum, id) => sum + state.market[k].prices[id], 0);
  const all = theme.places.map((_, k) => cost(k));
  const lo = Math.min(...all), hi = Math.max(...all);
  const dear = hi === lo ? 2 : 1 + Math.round(((cost(i) - lo) / (hi - lo)) * 2);
  const s = fitScale(112, col - 16);
  const meter = (label, sprite, n, words) => h('span', { class: 'flex w-full items-center justify-between gap-1 px-1', role: 'img', 'aria-label': `${label}: ${words[n]}` },
    h('span', { class: 'text-sm text-ink-muted', text: label }),
    h('span', { class: 'flex' }, [0, 1, 2].map((k) => pic(sprite, 20, k < n ? '' : 'opacity-20'))));
  const likes = place.likes;
  const fans = R.heartsAt(state, i);
  return h('button', {
    type: 'button', class: `panel relative flex flex-col items-center gap-1 p-1 pb-2 text-center active:translate-y-1 ${closed ? 'opacity-70' : ''}`,
    // The name comes first for screen readers (the fan badge sits before it in the card).
    'aria-label': [place.name, note?.text, likes?.text, fans > 0 && `${fans} fan${fans === 1 ? '' : 's'}`,
      `people: ${['none', 'a few', 'some', 'lots'][people]}`, `prices: ${['', 'low', 'medium', 'high'][dear]}`].filter(Boolean).join(', '),
    onclick: () => { R.choosePlace(theme, state, i); view = 'shop'; save(); shopScreen(); },
  },
    h('span', { class: 'relative' },
      h('img', { src: `assets/sprites/places/${place.sprite}.png`, alt: '', class: `pixel ring-2 ring-border-strong ${closed ? 'grayscale' : ''}`, style: `width:${112 * s}px;height:${96 * s}px` }),
      closed && h('span', { class: 'panel-wood absolute inset-x-3 top-1/2 -translate-y-1/2 py-1 text-lg', text: 'Closed' }),
      event && !event.bad && h('span', { class: 'absolute -right-1 -top-1' }, pic('drawn/star', 32)),
      tired && !closed && h('span', { class: 'absolute -left-1 -top-1' }, pic('drawn/zzz', 32)),
      fans > 0 && h('span', { class: 'panel absolute -bottom-1 -left-1 flex items-center gap-1 px-1 py-0 text-base', role: 'img', 'aria-label': `${fans} fan${fans === 1 ? '' : 's'}` }, pic('drawn/heart', 20), String(fans))),
    h('span', { class: 'text-lg leading-tight', text: place.name }),
    note && h('span', { class: `flex items-center gap-1 whitespace-nowrap text-sm ${note.cls}` }, note.icon && pic(note.icon, 20), note.text),
    likes && h('span', { class: 'flex items-center gap-1 whitespace-nowrap text-sm' }, pic('drawn/heart', 20),
      Array.from({ length: likes.count ?? 1 }, () => pic(likes.icon, 20)), likes.text),
    h('span', { class: 'mt-auto' }),
    meter('People', 'drawn/person', people, ['none', 'a few', 'some', 'lots']),
    meter('Prices', 'drawn/coin', dear, ['', 'low', 'medium', 'high']),
  );
}

// ----- Shop: buy supplies (and the bank, at the Bank) -----

function sceneBanner(place, width, standing = true, onFoot = false) {
  const s = fitScale(112, width);
  const cart = theme.carts[state.cart], truck = !onFoot && cart.scene;
  const at = truck && standLayout(cart, place.standX ?? 28, place.ground, 112);
  return h('div', { class: 'panel relative mx-auto w-fit p-0' },
    h('img', { src: `assets/sprites/places/${place.sprite}.png`, alt: place.name, class: 'pixel block', style: `width:${112 * s}px;height:${96 * s}px` }),
    standing && !truck && h('div', { class: 'absolute', style: `left:${(place.standX ?? 40) * s}px;top:${(place.ground - 32) * s}px` }, kidCanvas(state.look, { scale: s, animate: true })),
    // With the truck: your kid inside it, at the window, as in the selling scene.
    standing && truck && [
      h('div', { class: 'absolute overflow-hidden', style: `left:${at.clip[0] * s}px;top:${at.clip[1] * s}px;width:${at.clip[2] * s}px;height:${at.clip[3] * s}px` },
        h('div', { class: 'absolute', style: `left:${(at.kidX - at.clip[0]) * s}px;top:${(at.kidY - at.clip[1]) * s}px` }, kidCanvas(state.look, { scale: s, animate: true }))),
      h('img', { src: `assets/sprites/drawn/${truck.sprite}.png`, alt: '', class: 'pixel absolute', style: `left:${at.cartX * s}px;top:${at.cartY * s}px;width:${truck.w * s}px;height:${truck.h * s}px` }),
    ],
  );
}

// What today's supplies add up to: the recipe strip, the cups it makes, and
// the extras. Everything is counted in cups, never in packs.
function makeCard() {
  const goods = Object.fromEntries(theme.goods.map((g) => [g.id, g]));
  const ready = R.cupsReady(theme, state);
  const missing = theme.recipe.filter((id) => state.stock[id] === 0).map((id) => goods[id].name.toLowerCase());
  const counts = theme.recipe.map((id) => state.stock[id]);
  // Highlight the supply holding you back; when they're all equal, nothing is.
  const lowest = Math.max(...counts) > Math.min(...counts) ? Math.min(...counts) : -1;
  const extras = [
    { id: 'mint', sprite: 'drawn/mint', n: Math.min(ready, state.stock.mint), label: 'with mint' },
    { id: 'strawberries', sprite: 'drawn/strawberry', n: Math.min(ready, state.stock.strawberries), label: 'pink' },
    { id: 'cookies', sprite: 'food/cookies', n: state.stock.cookies, label: state.stock.cookies === 1 ? 'cookie' : 'cookies' },
    { id: 'popsicles', sprite: 'drawn/popsicle', n: state.stock.popsicles, label: state.stock.popsicles === 1 ? 'popsicle' : 'popsicles' },
    { id: 'cocoa', sprite: 'drawn/cocoa', n: state.stock.cocoa, label: 'cocoa' },
  ].filter((x) => R.unlocked(theme, state, x.id) || x.n > 0);
  const order = R.orderHere(theme, state);
  const list = (names) => names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  // Compact on purpose: it stays pinned while you buy, so it must leave room for the + buttons.
  return card({ class: 'p-2', 'aria-live': 'polite' },
    h('h2', { class: 'text-sm', text: 'You can make' }),
    h('div', { class: 'flex items-center justify-between' },
      theme.recipe.map((id, k) => [
        k > 0 && pixelSign('plus', 'size-4 text-ink-muted'),
        h('span', { class: `flex w-12 flex-col items-center py-0.5 ${state.stock[id] === lowest ? 'bg-accent-subtle ring-2 ring-border' : ''}` },
          pic(spritePath(goods[id].sprite), 32, '', goods[id].name),
          h('span', { class: `text-lg leading-none ${state.stock[id] === 0 ? 'text-danger' : ''}`, text: String(state.stock[id]) })),
      ]),
      pixelSign('equals', 'size-4 text-ink-muted'),
      h('span', { class: 'flex w-12 flex-col items-center py-0.5' }, pic('drawn/lemonade', 32, '', 'Lemonade'), h('span', { class: 'text-lg leading-none', text: String(ready) }))),
    h('p', { class: `text-sm ${missing.length ? 'text-danger' : 'text-ink-muted'}`, text: missing.length ? `Need ${list(missing)}!` : `${ready} cups of lemonade` }),
    order && h('p', { class: `flex items-center gap-2 text-sm ${ready >= order.cups ? 'text-success' : 'text-danger'}` }, pic('drawn/order', 20),
      ready >= order.cups ? `${order.name}'s ${order.cups} lemonades are ready!` : `${order.name} needs ${order.cups} lemonades. Make ${order.cups - ready} more!`),
    // One row, so the pinned card stays short: big picture + number (words for screen readers).
    h('div', { class: 'mt-1 flex items-center justify-around gap-1 border-t-2 border-border pt-1' },
      extras.map((x) => h('span', { class: `flex items-center gap-1 text-lg ${x.n ? '' : 'opacity-50'}`, role: 'img', 'aria-label': `${x.n} ${x.label}` },
        pic(x.sprite, 32), h('span', { 'aria-hidden': 'true', text: String(x.n) })))),
    cartRow(),
  );
}

// The cart as one slim row of the pinned card: a fill bar, not a box per spot, so it stays short.
function cartRow() {
  const cart = theme.carts[state.cart];
  const used = R.packsUsed(theme, state);
  const full = used >= cart.space;
  return h('div', { class: 'mt-1 flex items-center gap-2 border-t-2 border-border pt-1', role: 'img', 'aria-label': `${cart.name}: ${used} of ${cart.space} spots full` },
    pic(`drawn/${cart.sprite}`, 32),
    h('span', { class: 'relative h-4 flex-1 bg-surface-sunken ring-2 ring-ink', 'aria-hidden': 'true' },
      h('span', { class: `absolute inset-y-0 left-0 ${full ? 'bg-danger' : 'bg-accent'}`, style: `width:${Math.min(100, (used / cart.space) * 100)}%` })),
    h('span', { class: `shrink-0 text-lg leading-none ${full ? 'text-danger' : ''}`, 'aria-hidden': 'true', text: full ? 'Full!' : `${used}/${cart.space}` }));
}

function supplyRow(good) {
  const price = R.priceOf(theme, state, good.id);
  if (!R.unlocked(theme, state, good.id)) {
    const need = theme.upgrades.find((u) => u.id === good.needs);
    const broken = R.owns(state, need.id);
    return h('li', { class: 'flex items-center gap-2 py-3 text-ink-muted' },
      pic(spritePath(good.sprite), 40, 'opacity-40'),
      h('div', { class: 'min-w-0 flex-1' },
        h('p', { class: 'text-lg', text: good.name }),
        h('p', { class: 'flex items-center gap-1 text-sm' }, pic(`drawn/${need.sprite}`, 20), broken ? `Your ${need.name.toLowerCase()} is broken today` : `Needs a ${need.name.toLowerCase()} from the Bank`)));
  }
  const kept = good.melts && R.has(state, 'cooler');
  const note = good.melts ? (kept ? 'Stays cold in your cooler' : 'Melts tonight!')
    : (theme.addons.find((a) => a.id === good.id) ?? theme.sides.find((x) => x.id === good.id))?.note ?? '';
  const have = state.stock[good.id];
  const plus = () => {
    const result = R.buy(theme, state, good.id, 1);
    if (!result.ok) toast(result.reason === 'room' ? `Your ${theme.carts[state.cart].name.toLowerCase()} is full!` : 'Not enough coins.');
    save(); shopScreen(true);
  };
  const minus = () => { R.unbuy(theme, state, good.id); save(); shopScreen(true); };
  return h('li', { class: 'flex items-center gap-3 py-3' },
    pic(spritePath(good.sprite), 40),
    h('div', { class: 'min-w-0 flex-1' },
      h('p', { class: 'text-lg', text: good.name }),
      h('p', { class: 'flex items-center gap-1' }, `${theme.packSize} for`, price === 0 ? h('span', { class: 'text-success', text: 'free!' }) : coins(price, 20)),
      h('p', { class: `text-sm ${have ? '' : 'text-ink-subtle'}`, text: have ? `You have ${have}` : 'You have none' }),
      note && h('p', { class: 'text-sm text-ink-muted', text: note })),
    h('button', { type: 'button', class: 'btn btn-plain size-16 px-0', 'aria-label': `Put back ${theme.packSize} ${good.name}`, disabled: !R.canReturn(theme, state, good.id), onclick: minus }, pixelSign('minus')),
    h('button', { type: 'button', class: 'btn btn-lemon size-16 px-0', 'aria-label': `Buy ${theme.packSize} ${good.name}`, onclick: plus }, pixelSign('plus')),
  );
}

function shopScreen(keepScroll = false) {
  const place = theme.places[state.place];
  const y = window.scrollY;
  show(
    topBar(),
    h('h1', { class: 'title-px mt-4 text-3xl', text: place.name }),
    h('div', { class: 'mt-3' }, sceneBanner(place, contentWidth())),
    orderCard(),
    challengeCard(true),
    // "You can make" (with the cart) stays pinned under the top bar while you scroll the supplies.
    h('div', { class: 'sticky z-[5] mt-4', style: `top:calc(${BAR_H}px + env(safe-area-inset-top))` }, makeCard()),
    card({ class: 'mt-4' },
      h('h2', { class: 'text-xl', text: 'Buy supplies' }),
      h('ul', { class: 'mt-1 divide-y-2 divide-border' }, [...theme.goods].sort((a, b) => R.unlocked(theme, state, b.id) - R.unlocked(theme, state, a.id)).map(supplyRow))),
    adsCard(),
    place.bank ? bankCard() : card({ class: 'mt-4 flex items-center gap-3 text-ink-muted' }, pic('drawn/piggy', 32), 'Save coins at the Bank.'),
    bottomBar(h('button', { type: 'button', class: `${primary} flex-1`, onclick: () => { view = 'sell'; sellScreen(); } }, 'Set your price ›')),
  );
  if (keepScroll) window.scrollTo(0, y);
}

// Today's challenge: on the morning screen, and again while you shop with a hint about your supplies.
function challengeCard(shopping = false) {
  const c = state.challenge;
  if (!c) return null;
  const ready = R.cupsReady(theme, state);
  const hint = !shopping ? null
    : c.id === 'place' ? (c.place === state.place ? { ok: true, text: "You're here!" } : { ok: false, text: 'Not here today. Try tomorrow!' })
    : c.id === 'cups' ? (ready >= c.n ? { ok: true, text: `You can make ${ready}.` } : { ok: false, text: `You can make ${ready}. Buy enough for ${c.n - ready} more!` })
    : c.id === 'cookies' ? (state.stock.cookies >= c.n ? { ok: true, text: `You have ${state.stock.cookies} cookies.` } : { ok: false, text: `You have ${state.stock.cookies}. Buy ${c.n - state.stock.cookies} more!` })
    : c.id === 'stocked' ? { ok: ready > 0, text: 'Buy plenty, so you don\'t run out!' }
    : null;
  return card({ class: 'mt-4 flex items-center gap-4' }, pic('drawn/sticker', 48),
    h('div', { class: 'min-w-0 flex-1' },
      h('p', { class: 'text-sm uppercase text-ink-muted', text: "Today's challenge" }),
      h('p', { class: 'text-lg', text: c.text }),
      hint && h('p', { class: `text-sm ${hint.ok ? 'text-success' : 'text-danger'}`, text: hint.text })),
    h('span', { class: 'flex items-center gap-1 text-lg' }, '+', coins(theme.challengeReward, 22)));
}

// Reminds you of an open order: big when it's for here, small when it's elsewhere.
function orderCard() {
  const o = state.order;
  if (!o) return null;
  const where = theme.places[o.place].name;
  const ready = R.cupsReady(theme, state);
  const today = o.day === state.day;
  if (o.place !== state.place || !today) {
    return card({ class: 'mt-4 flex items-center gap-3' }, pic('drawn/order', 32),
      h('p', { text: `${today ? 'Today' : 'Tomorrow'}: ${o.cups} lemonades for ${o.name} at the ${where}.` }));
  }
  return card({ class: 'mt-4 flex items-center gap-4 ring-4 ring-accent' }, pic('drawn/order', 48),
    h('div', { class: 'min-w-0 flex-1' },
      h('p', { class: 'text-sm uppercase text-ink-muted', text: 'Your order is here!' }),
      h('p', { class: 'text-lg', text: `${o.name} wants ${o.cups} cups of lemonade.` }),
      h('p', { class: 'flex items-center gap-2' }, 'You get', coins(o.pay, 20)),
      h('p', { class: ready >= o.cups ? 'text-success' : 'text-danger', text: ready >= o.cups ? `Ready! You can make ${ready}.` : `You can make ${ready}. Buy enough for ${o.cups - ready} more!` })));
}

// The biggest `tomorrow` ad bringing people to place i today, if any.
function adsArriving(i) {
  return Object.entries(theme.ads).filter(([id, ad]) => ad.kind === 'tomorrow' && state.ads?.[id]?.day === state.day && state.ads[id].place === i)
    .sort(([, a], [, b]) => b.add - a.add)[0]?.[0] ?? null;
}

function adsCard() {
  const act = (ok, fail) => { if (!ok) toast(fail); save(); shopScreen(true); };
  const row = (sprite, title, detail, ...rest) => h('li', { class: 'flex gap-3 py-4' },
    h('div', { class: 'flex h-12 w-12 shrink-0 items-center justify-center' }, pic(sprite, 48)),
    h('div', { class: 'min-w-0 flex-1' },
      h('p', { class: 'flex min-h-12 flex-col justify-center' }, h('span', { class: 'text-lg', text: title }), h('span', { class: 'text-sm text-ink-muted' }, detail)),
      rest.filter(Boolean).length > 0 && h('div', { class: 'mt-3 flex flex-wrap gap-3' }, rest)));
  const what = (ad) => (ad.kind === 'tomorrow' ? `${ad.add} more people tomorrow`
    : ad.kind === 'days' ? `More people everywhere for ${ad.days} days` : 'More people here today');
  const running = (id, ad) => (ad.kind === 'tomorrow' ? `${ad.add} more people at the ${theme.places[state.ads[id].place].name} tomorrow.`
    : ad.kind === 'days' ? (state.ads[id].day === state.day ? 'Last day!' : `Up until day ${state.ads[id].day}.`) : 'More people stop here today.');
  const rows = Object.entries(theme.ads).sort(([, a], [, b]) => a.cost - b.cost).map(([id, ad]) => {
    if (R.adOn(state, id)) return row(`drawn/${ad.sprite}`, ad.on, running(id, ad));
    if (!R.canAd(theme, state, id)) return null;
    const detail = h('span', { class: 'flex items-center gap-2' }, `${what(ad)} ·`, coins(ad.cost, 20));
    if (ad.kind !== 'tomorrow') {
      return row(`drawn/${ad.sprite}`, ad.name, detail,
        h('button', { type: 'button', class: smallButton, disabled: state.cash < ad.cost, onclick: () => act(R.buyAd(theme, state, id), 'Not enough coins.'), text: ad.verb }));
    }
    const picking = adPick === id;
    return row(`drawn/${ad.sprite}`, ad.name, detail,
      !picking && h('button', { type: 'button', class: smallButton, disabled: state.cash < ad.cost, onclick: () => { adPick = id; shopScreen(true); }, text: 'Pick a place' }),
      picking && h('p', { class: 'w-full text-sm', text: 'Where should people go tomorrow?' }),
      picking && theme.places.map((pl, i) => h('button', {
        type: 'button', class: smallButton, disabled: R.isClosed(theme, state, i, state.day + 1),
        onclick: () => { adPick = null; act(R.buyAd(theme, state, id, i), 'Not enough coins.'); }, text: pl.name,
      })));
  });
  return card({ class: 'mt-4' }, h('h2', { class: 'text-xl', text: 'Get more people' }), h('ul', { class: 'divide-y divide-border' }, rows));
}

// Progress toward the savings goal: a pixel bar, filled in whole steps.
function goalBar(goal) {
  const steps = 10, filled = Math.min(steps, Math.floor((state.piggy / goal.cost) * steps));
  return h('span', { class: 'mt-1 block' },
    h('span', { class: 'flex items-center gap-2' }, pic(`drawn/${goal.sprite}`, 24), state.goalBought ? `You bought ${(goal.got ?? goal.name).toLowerCase()}!` : `${goal.name}: ${Math.min(state.piggy, goal.cost)} of ${goal.cost}`),
    !state.goalBought && h('span', { class: 'block', text: 'For sale at the Mall.' }),
    h('span', { class: 'mt-1 flex gap-0.5', role: 'img', 'aria-label': `${Math.round((100 * Math.min(state.piggy, goal.cost)) / goal.cost)} percent saved` },
      Array.from({ length: steps }, (_, k) => h('span', { class: `h-3 flex-1 ring-2 ring-border-strong ${k < filled ? 'bg-success' : 'bg-surface-sunken'}` }))));
}

function bankCard(refresh = () => shopScreen(true)) {
  const act = (ok, fail) => { if (!ok) toast(fail); save(); refresh(); };
  const next = R.nextCart(theme, state);
  const borrowable = R.borrowLeft(theme, state);
  const goal = R.goalOf(theme, state);
  const row = (sprite, title, detail, ...buttons) => h('li', { class: 'flex gap-3 py-4' },
    h('div', { class: 'flex h-12 w-12 shrink-0 items-center justify-center' }, pic(sprite, 48)),
    h('div', { class: 'min-w-0 flex-1' },
      h('p', { class: 'flex min-h-12 flex-col justify-center' },
        h('span', { class: 'text-lg', text: title }),
        detail && h('span', { class: 'text-sm text-ink-muted' }, detail)),
      buttons.filter(Boolean).length > 0 && h('div', { class: 'mt-3 flex flex-wrap gap-3' }, buttons)));
  const btn = (label, onclick, disabled = false) => h('button', { type: 'button', class: smallButton, onclick, disabled, text: label });
  return card({ class: 'mt-4' },
    h('h2', { class: 'text-xl', text: 'Town bank' }),
    h('ul', { class: 'divide-y divide-border' },
      row('drawn/piggy', `Piggy bank: ${state.piggy}`, goal ? goalBar(goal) : 'Safe from wind. Grows a little every night.',
        btn('Save 5', () => act(R.deposit(theme, state, Math.min(5, state.cash)), 'No coins to save.'), state.cash === 0),
        btn('Save all', () => act(R.deposit(theme, state, state.cash), 'No coins to save.'), state.cash === 0),
        btn('Take 5', () => act(R.withdraw(theme, state, Math.min(5, state.piggy)), 'Nothing saved yet.'), state.piggy === 0)),
      row('drawn/coin', state.debt > 0 ? `You owe Grandma ${state.debt}` : 'Grandma is paid back!', state.debt > 0 ? (R.endless(theme, state) ? 'Pay her back when you can.' : `Pay her back by day ${R.lastDay(theme, state)}.`) : null,
        state.debt > 0 && btn('Pay 5', () => act(R.repay(theme, state, Math.min(5, state.debt, state.cash)), 'Not enough coins.'), state.cash === 0),
        state.debt > 0 && btn('Pay all', () => act(R.repay(theme, state, state.debt), 'Not enough coins.'), state.cash < state.debt),
        borrowable > 0 && btn(`Borrow ${borrowable}`, () => {
          ask({ text: `Borrow ${borrowable} more coins from Grandma? You can only do this once.`, sprite: 'drawn/coin', yes: 'Borrow', no: 'Not now' })
            .then((ok) => ok && act(R.borrow(theme, state, borrowable), 'Grandma said not now.'));
        })),
      // Everything for sale, cheapest first.
      [
        next && { cost: next.cost, sprite: next.sprite, title: `${next.name}: ${next.space} spaces`, name: next.name, buy: () => R.buyCart(theme, state) },
        !state.sign && { cost: theme.sign.cost, sprite: 'sign', title: 'Sign: more people stop', name: 'Sign', buy: () => R.buySign(theme, state) },
        ...theme.upgrades.filter((u) => !R.owns(state, u.id)).map((u) => ({ cost: u.cost, sprite: u.sprite, title: `${u.name}: ${u.text}`, name: u.name, buy: () => R.buyUpgrade(theme, state, u.id) })),
      ].filter(Boolean).sort((a, b) => a.cost - b.cost).map((item) => row(`drawn/${item.sprite}`, item.title, coins(item.cost, 20),
        btn(`Buy ${item.name.toLowerCase()}`, () => act(item.buy(), 'Not enough coins.'), state.cash < item.cost))),
    ));
}

// ----- Price: pick 1, 2 or 3 coins, then open -----

function sellScreen() {
  const weather = R.weatherOf(theme, state);
  const ready = R.cupsReady(theme, state);
  const order = R.orderHere(theme, state);
  const priceButton = (p) => h('button', {
    type: 'button', 'aria-pressed': String(cupPrice === p), 'aria-label': `${p} coin${p > 1 ? 's' : ''} a cup`,
    class: 'btn btn-plain min-h-36 flex-col gap-2',
    onclick: () => { cupPrice = p; sellScreen(); },
  },
    h('span', { class: 'flex -space-x-3' }, Array.from({ length: p }, () => pic('drawn/coin', 36))),
    h('span', { class: 'text-5xl', text: String(p) }));
  show(
    topBar(),
    h('h1', { class: 'title-px mt-4 text-3xl', text: 'Pick your price' }),
    card({ class: 'mt-4 flex items-center gap-4' }, pic(`drawn/${weather.sprite}`, 48), h('p', { class: 'text-lg', text: PRICE_TIP[weather.id] })),
    h('div', { class: 'mt-4 grid grid-cols-3 gap-3', role: 'group', 'aria-label': 'Price for one cup' }, theme.prices.map(priceButton)),
    card({ class: 'mt-4' },
      order && h('p', { class: 'mb-2 flex items-center gap-3 text-lg' }, pic('drawn/order', 40),
        ready >= order.cups ? `${order.cups} lemonades go to ${order.name} first` : `Not enough for ${order.name}'s ${order.cups} lemonades`),
      h('p', { class: 'flex items-center gap-3 text-lg' }, pic('drawn/lemonade', 40), `${order && ready >= order.cups ? ready - order.cups : ready} cups to sell`),
      state.stock.mint > 0 && h('p', { class: 'mt-2 flex items-center gap-3 text-ink-muted' }, pic('drawn/mint', 32), 'Mint makes some cups +1'),
      state.stock.strawberries > 0 && h('p', { class: 'mt-2 flex items-center gap-3 text-ink-muted' }, pic('drawn/strawberry', 32), 'Pink makes some cups +1'),
      state.stock.cookies > 0 && h('p', { class: 'mt-2 flex items-center gap-3 text-ink-muted' }, pic('food/cookies', 32), `${state.stock.cookies} cookies to sell`),
      state.stock.popsicles > 0 && h('p', { class: 'mt-2 flex items-center gap-3 text-ink-muted' }, pic('drawn/popsicle', 32), `${state.stock.popsicles} popsicles to sell`),
      state.stock.cocoa > 0 && h('p', { class: 'mt-2 flex items-center gap-3 text-ink-muted' }, pic('drawn/cocoa', 32), `${state.stock.cocoa} cocoa to sell`),
      ready === 0 && h('p', { class: 'mt-3 text-danger', text: 'No lemonade yet! Go back and buy all four.' })),
    bottomBar(
      h('button', { type: 'button', class: secondary, onclick: () => { view = 'shop'; shopScreen(); }, text: '‹ Shop' }),
      h('button', {
        type: 'button', class: `${primary} flex-1`,
        onclick: async () => {
          if (ready === 0 && theme.sides.every((x) => !state.stock[x.id])
            && !(await ask({ text: 'You have nothing to sell. Open anyway?', sprite: 'drawn/lemonade', yes: 'Open', no: 'Go back' }))) return;
          const report = R.openStand(theme, state, cupPrice);
          view = 'shop';
          save();
          saleScreen(report);
        },
      }, 'Open stand!'),
    ),
  );
}

// ----- Sell: customers walk by -----

const loadImg = (src) => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = src; });

// Draw inside a clip rectangle [x, y, w, h] (or unclipped if none).
function inClip(ctx, clip, draw) {
  if (!clip) return draw();
  ctx.save(); ctx.beginPath(); ctx.rect(...clip); ctx.clip(); draw(); ctx.restore();
}

// Where your kid, the cart and the customers' stop go in a scene. A cart with a
// `scene` (the truck) is bigger and holds your kid inside, at its window.
function standLayout(cart, standX, ground, width) {
  const sc = cart.scene;
  if (!sc) return { cartX: standX, cartY: ground - 32, kidX: standX, kidY: ground - 44, stopX: standX + 34 };
  const x = Math.max(1, Math.min(width - sc.w - 1, standX + sc.dx)), y = ground - sc.h;
  const [bx0, by0, bx1, by1] = sc.box;   // your kid only shows inside the truck's box (through the window)
  return { cartX: x, cartY: y, kidX: x + sc.kid[0], kidY: y + sc.kid[1], stopX: x + sc.stop, clip: [x + bx0, y + by0, bx1 - bx0, by1 - by0] };
}

// A fan's look is fixed by place and number, so the same kids come back.
function fanLook(place, k) {
  let seed = (place * 7919 + k * 104729 + 12345) >>> 0;
  const random = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return randomLook(random);
}

async function saleScreen(report) {
  const place = theme.places[report.place];
  const s = fitScale(112, contentWidth());
  const canvas = h('canvas', { width: 112, height: 96, class: 'pixel block', style: `width:${112 * s}px;height:${96 * s}px`, role: 'img', 'aria-label': `Customers at ${place.name}` });
  const soldText = h('span', { class: '', text: '0' });
  const earnedText = h('span', { class: '', text: '0' });
  let done = false;
  const finish = () => { if (done) return; done = true; eveningScreen(); };
  const cashBar = topBar(state.cash - report.earned);
  const settle = () => cashBar.replaceWith(topBar());
  show(
    cashBar,
    h('h1', { class: 'title-px mt-4 text-3xl', text: 'Open for business!' }),
    h('div', { class: 'panel mx-auto mt-4 w-fit p-0' }, canvas),
    h('div', { class: 'mt-4 grid grid-cols-2 gap-3' },
      card({ class: 'flex items-center gap-3 p-2! text-2xl' }, pic('drawn/lemonade', 40), soldText),
      card({ class: 'flex items-center gap-3 p-2! text-2xl' }, pic('drawn/coin', 40), earnedText)),
    bottomBar(h('button', { type: 'button', class: `${secondary} flex-1`, onclick: finish, text: 'Skip ›' })),
  );
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }

  const cart = theme.carts[state.cart];
  let assets;
  try {
    assets = await Promise.all([
      loadImg(`assets/sprites/places/${place.sprite}.png`), loadImg(`assets/sprites/drawn/${cart.scene?.sprite ?? cart.sprite}.png`),
      loadImg('assets/sprites/drawn/coin.png'), loadPose('Idle', 'Front'), loadPose('Walk', 'Left'),
      loadImg('assets/sprites/drawn/heart.png'),
    ]);
  } catch { finish(); return; }
  const [scene, standImg, coinImg, idle, walk, heartImg] = assets;

  // Up to 12 walkers stand in for the day's visitors; buyers stop at the stand.
  const shown = Math.min(report.visitors, 12);
  const buyers = report.visitors ? Math.round((shown * report.cups) / report.visitors) : 0;
  const flags = Array.from({ length: shown }, (_, i) => i < buyers);
  for (let i = flags.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [flags[i], flags[j]] = [flags[j], flags[i]]; }
  const gap = Math.min(900, 6500 / Math.max(1, shown));
  // Your fans come first, and look the same every time.
  const fans = Math.min(report.regulars || 0, buyers);
  const walkers = flags.map((buys, i) => ({ buys, look: randomLook(), start: i * gap }));
  let f = 0;
  for (const w of walkers) if (w.buys && f < fans) { w.look = fanLook(report.place, f++); w.fan = true; }
  const SPEED = 0.045;  // art px per ms
  const at = standLayout(cart, place.standX ?? 28, place.ground, 112), STOP_X = at.stopX, PAUSE = 700;
  let served = 0;
  const t0 = performance.now();

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const frame = (now) => {
    if (done || !canvas.isConnected) return;
    const t = now - t0;
    ctx.drawImage(scene, 0, 0);
    inClip(ctx, at.clip, () => drawKidNow(ctx, state.look, idle, { frame: Math.floor(t / 220) % 4, x: at.kidX, y: at.kidY }));
    ctx.drawImage(standImg, at.cartX, at.cartY);   // back to front: your kid, the cart, then customers
    let left = 0;
    for (const w of walkers) {
      const dt = t - w.start;
      if (dt < 0) { left++; continue; }
      let x = 112 - dt * SPEED;
      let walking = true;
      if (w.buys) {
        const arrive = (112 - STOP_X) / SPEED;
        if (dt >= arrive && dt < arrive + PAUSE) { x = STOP_X; walking = false; }
        else if (dt >= arrive + PAUSE) x = STOP_X - (dt - arrive - PAUSE) * SPEED;
        if (dt >= arrive && !w.paid) { w.paid = true; served++; soldText.textContent = String(Math.round((report.cups * served) / Math.max(1, buyers))); earnedText.textContent = String(Math.round((report.earned * served) / Math.max(1, buyers))); }
        if (!walking) ctx.drawImage(coinImg, 0, 0, 32, 32, STOP_X - 6, place.ground - 40 - Math.min(10, (dt - arrive) / 40), 16, 16);
      }
      if (x > -32) {
        left++;
        const y = Math.min(place.ground + 2, 96) - 32;
        drawKidNow(ctx, w.look, walk, { dir: 'Left', frame: walking ? Math.floor(dt / 150) % 4 : 0, x, y });
        if (w.fan) ctx.drawImage(heartImg, 0, 0, 32, 32, Math.round(x) + 12, y - 6, 8, 8);
      }
    }
    if (left === 0 || t > 20000) { soldText.textContent = String(report.cups); earnedText.textContent = String(report.earned); settle(); setTimeout(finish, 900); return; }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ----- Evening: how did it go? -----

function eveningScreen() {
  const r = state.report;
  const tomorrow = state.day < R.lastDay(theme, state) ? R.weatherOf(theme, state, state.day + 1) : null;
  const line = (sprite, text, muted = false) => h('li', { class: `flex items-center gap-3 py-3 ${muted ? 'text-ink-muted' : ''}` }, pic(sprite, 36), h('span', { class: 'text-lg', text }));
  const great = r.earned >= 25;
  show(
    topBar(),
    h('h1', { class: 'title-px mt-4 text-3xl', text: great ? `Great day, ${state.name}!` : r.earned > 0 ? `Nice work, ${state.name}!` : 'A slow day. That happens!' }),
    card({ class: 'mt-4 text-center' },
      h('p', { class: 'text-sm uppercase text-ink-muted', text: 'You earned' }),
      h('p', { class: 'mt-1 flex items-center justify-center gap-2 text-5xl' }, pic('drawn/coin', 48), `+${r.earned}`)),
    card({ class: 'mt-4' },
      h('ul', { class: 'divide-y divide-border' },
        r.fame && r.fame.after > r.fame.before && line('drawn/star', `Your stand is more famous! More people will come.`),
        r.challenge?.met && line('drawn/sticker', `Challenge done! A sticker and +${theme.challengeReward}`),
        r.challenge && !r.challenge.met && line('drawn/sticker', `Challenge missed: ${r.challenge.text.toLowerCase()}`, true),
        r.order?.served && line('drawn/order', `${r.order.name} got ${r.order.cups} lemonades! +${r.order.pay}`),
        r.order && !r.order.served && line('drawn/order', `${r.order.name} needed ${r.order.cups} lemonades, but you could make ${r.order.had}. Next time, bring more!`, true),
        r.upkeep?.map((u) => line(`drawn/${u.sprite}`, `${u.name}: -${u.cost}`, true)),
        line('drawn/person', `${r.visitors} people came by`),
        r.regulars > 0 && line('drawn/heart', `${r.regulars} fan${r.regulars === 1 ? '' : 's'} came back`),
        r.hearts && r.hearts.after > r.hearts.before && line('drawn/heart', `+${r.hearts.after - r.hearts.before} new fan${r.hearts.after - r.hearts.before === 1 ? '' : 's'} at the ${theme.places[r.place].name}!`),
        r.hearts && r.hearts.after < r.hearts.before && line('drawn/heart', 'You lost a fan. Bring more cups or lower the price.', true),
        line('drawn/lemonade', `You sold ${r.cups} cup${r.cups === 1 ? '' : 's'}`),
        r.mint > 0 && line('drawn/mint', `${r.mint} with mint (+${r.mint})`),
        r.addons?.strawberries > 0 && line('drawn/strawberry', `${r.addons.strawberries} pink (+${r.addons.strawberries})`),
        r.cookies > 0 && line('food/cookies', `${r.cookies} cookie${r.cookies === 1 ? '' : 's'} sold`),
        r.sides?.popsicles?.sold > 0 && line('drawn/popsicle', `${r.sides.popsicles.sold} popsicle${r.sides.popsicles.sold === 1 ? '' : 's'} sold (+${r.sides.popsicles.sold * 2})`),
        r.sides?.cocoa?.sold > 0 && line('drawn/cocoa', `${r.sides.cocoa.sold} hot cocoa sold (+${r.sides.cocoa.sold * 2})`),
        r.ranOut > 0 && line('drawn/lemon', `${r.ranOut} wanted more. You ran out!`, true),
        r.tooPricey > 0 && line('drawn/coin', `${r.tooPricey} said the price was too high.`, true),
        r.cookiesShort > 0 && line('food/cookies', `${r.cookiesShort} wanted a cookie.`, true),
        r.sides?.popsicles?.short > 0 && R.unlocked(theme, state, 'popsicles') && line('drawn/popsicle', `${r.sides.popsicles.short} wanted a popsicle.`, true),
        r.sides?.cocoa?.short > 0 && R.unlocked(theme, state, 'cocoa') && line('drawn/cocoa', `${r.sides.cocoa.short} wanted hot cocoa.`, true))),
    state.stock.ice > 0 && !R.has(state, 'cooler') && card({ class: 'mt-4 flex items-center gap-3' }, pic('drawn/ice', 36), 'Your leftover ice will melt tonight.'),
    tomorrow ? card({ class: 'mt-4 flex items-center gap-4' }, pic(`drawn/${tomorrow.sprite}`, 48),
      h('div', {}, h('p', { class: 'text-sm uppercase text-ink-muted', text: 'Tomorrow' }), h('p', { class: 'text-xl', text: tomorrow.name })))
      : card({ class: 'mt-4 text-lg', text: 'That was the last day!' }),
    tomorrow && state.upcoming && upcomingCard(),
    bottomBar(h('button', {
      type: 'button', class: `${primary} flex-1`,
      onclick: () => { R.endDay(theme, state); save(); if (state.phase === 'done') lastStop(); else morningScreen(); window.scrollTo(0, 0); },
    }, tomorrow ? 'Go to sleep ›' : 'Go to the Mall ›')),
    R.endless(theme, state) && h('div', { class: 'mt-6 text-center' }, h('button', {
      type: 'button', class: smallButton,
      onclick: async () => {
        if (await ask({ text: 'Close your stand for good? Then one last trip to the Mall.', yes: 'Close it', no: 'Keep going' })) { R.closeStand(theme, state); save(); lastStop(); window.scrollTo(0, 0); }
      },
    }, 'Close the stand for good')),
  );
}

// ----- The end of the month -----

const BADGES = {
  'loan-paid': { sprite: 'drawn/coin', text: 'Paid Grandma back' },
  explorer: { sprite: 'drawn/person', text: 'Visited every place' },
  'big-day': { sprite: 'drawn/lemonade', text: 'A 40-coin day' },
  'full-stand': { sprite: 'drawn/truck', text: 'Got the truck' },
  goal: { sprite: 'drawn/piggy', text: 'Reached your goal' },
};

// After the last day: the Mall if this theme has one, then the end screen.
function lastStop() { if (theme.mall) mallScreen(); else { clearSave(); endScreen(); } }

function endScreen() {
  const result = R.score(theme, state);
  show(
    h('div', { class: 'pt-4 text-center' },
      h('div', { class: 'mx-auto w-fit' }, kidCanvas(state.look, { scale: fitScale(32, 128), animate: true, label: state.name })),
      h('h1', { class: 'title-px mt-4 text-5xl', text: 'You did it!' }),
      h('p', { class: 'title-px mt-2 text-lg', text: `${theme.standName(state.name)} ran for ${state.day} days.` }),
      h('div', { class: 'mt-6 flex justify-center gap-2', role: 'img', 'aria-label': `${result.stars} of 3 stars` },
        [1, 2, 3].map((n) => pic('drawn/star', 72, n <= result.stars ? '' : 'brightness-0 opacity-30')))),
    card({ class: 'mt-6' },
      h('ul', { class: 'divide-y divide-border' },
        h('li', { class: 'flex items-center justify-between py-3 text-lg' }, 'Coins', coins(state.cash, 24)),
        h('li', { class: 'flex items-center justify-between py-3 text-lg' }, 'Piggy bank', coins(state.piggy, 24)),
        state.debt > 0 && h('li', { class: 'flex items-center justify-between py-3 text-lg' }, 'Still owed to Grandma', coins(-state.debt, 24)),
        result.stuff > 0 && h('li', { class: 'flex items-center justify-between py-3 text-lg' }, 'Fun things you bought', coins(result.stuff, 24)),
        h('li', { class: 'flex items-center justify-between py-3 text-xl' }, 'Total', coins(result.worth, 28)),
        result.bestDay && h('li', { class: 'flex items-center justify-between py-3 text-lg text-ink-muted' }, `Best day: day ${result.bestDay.day}`, coins(result.bestDay.earned, 22)))),
    result.goal && card({ class: 'mt-4 flex items-center gap-4' }, pic(`drawn/${result.goal.sprite}`, 64),
      h('div', {},
        h('p', { class: 'text-2xl', text: result.goalBought ? `You bought ${(result.goal.got ?? result.goal.name).toLowerCase()}!` : result.goalMet ? `You saved for ${result.goal.name.toLowerCase()}!` : `${result.goal.name}: ${state.piggy} of ${result.goal.cost}` }),
        h('p', { class: 'text-ink-muted', text: result.goalMet ? 'Your piggy bank did it.' : 'Save a little more next time!' }))),
    stuffShelf(state, 48),
    result.stickers > 0 && card({ class: 'mt-4 flex items-center gap-4' }, pic('drawn/sticker', 48),
      h('p', { class: 'text-xl', text: `${result.stickers} challenge sticker${result.stickers === 1 ? '' : 's'}` })),
    result.badges.length > 0 && card({ class: 'mt-4' },
      h('h2', { class: 'text-xl', text: 'Badges' }),
      h('ul', { class: 'mt-2 grid grid-cols-2 gap-3' }, result.badges.map((id) => h('li', { class: 'flex items-center gap-2 bg-surface-sunken p-2 ring-2 ring-border' }, pic(BADGES[id].sprite, 36), BADGES[id].text)))),
    bottomBar(h('button', {
      type: 'button', class: `${primary} flex-1`,
      onclick: () => { draft = { name: state.name, look: { ...state.look }, tab: 'skin', length: R.lengthOf(theme, state) }; state = null; makeScreen(); },
    }, 'Play again')),
  );
}

// ---------- boot ----------

// No zooming at all. Safari still pinch-zooms despite user-scalable=no, so
// cancel its gesture events and any two-finger move. (CSS touch-action stops double-tap zoom.)
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

startScreen();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}


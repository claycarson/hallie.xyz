// Lemonade Stand rules. No DOM: everything here runs in Node for tests and the
// balance simulator. Functions take the game state and change it in place.
// Randomness comes from a seeded generator kept in the state, so a saved game
// resumes exactly and a test can replay a run.

export const PHASES = ['morning', 'shop', 'evening', 'done'];

// ---------- random ----------

export function rand(state) {
  // mulberry32
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (s, min, max) => Math.floor(rand(s) * (max - min + 1)) + min;
const pick = (s, list) => list[Math.floor(rand(s) * list.length)];
function weighted(s, list, key) {
  const total = list.reduce((sum, item) => sum + item[key], 0);
  let roll = rand(s) * total;
  for (const item of list) { roll -= item[key]; if (roll < 0) return item; }
  return list[list.length - 1];
}

// ---------- helpers ----------

export const goodIndex = (theme, id) => theme.goods.findIndex((g) => g.id === id);
export const packsOf = (theme, servings) => Math.ceil(servings / theme.packSize);
export const space = (theme, state) => theme.carts[state.cart].space;
export function packsUsed(theme, state) {
  return theme.goods.reduce((sum, g) => sum + packsOf(theme, state.stock[g.id]), 0);
}
export const roomLeft = (theme, state) => space(theme, state) - packsUsed(theme, state);
export const cupsReady = (theme, state) => Math.min(...theme.recipe.map((id) => state.stock[id]));
export const atBank = (theme, state) => !!theme.places[state.place]?.bank;
export const weatherOf = (theme, state, day = state.day) => { ensureForecast(theme, state, day); return theme.weather.find((w) => w.id === state.forecast[day - 1]); };

// ---------- game length ----------

// state.length: 30, 60, 90, or 0 for endless (older saves have none: the theme default).
export const lengthOf = (theme, state) => state.length ?? theme.days;
export const endless = (theme, state) => lengthOf(theme, state) === 0;
export const lastDay = (theme, state) => (endless(theme, state) ? Infinity : lengthOf(theme, state));
// How many 30-day months the game is worth, for scaling stars, goals and fame.
export const monthsOf = (theme, state) => (endless(theme, state) ? Math.max(1, Math.floor(state.day / 30)) : lengthOf(theme, state) / 30);
export const seasonOf = (theme, state, day = state.day) =>
  (lengthOf(theme, state) === 30 ? null : theme.seasons[Math.floor((day - 1) / 30) % theme.seasons.length]);
// Weather is rolled as the game goes (endless games have no end to roll to).
export function ensureForecast(theme, state, day) {
  while (state.forecast.length < day) {
    const season = seasonOf(theme, state, state.forecast.length + 1);
    const odds = theme.weather.map((w) => ({ ...w, odds: w.chance * (season?.weather[w.id] ?? 1) }));
    state.forecast.push(weighted(state, odds, 'odds').id);
  }
}
export const weekday = (state, day = state.day) => (day - 1) % 7;
export const dayName = (theme, state, day = state.day) => theme.weekdays[weekday(state, day)];
export const isClosed = (theme, state, i, day = state.day) => !!theme.places[i].closed?.includes(weekday(state, day));
export const tiredLevel = (state, i) => state.tired?.[i] ?? 0;
// Days since you last sold at place i (never: a week more than the whole game so far).
export function daysAway(state, i) {
  for (let k = state.history.length - 1; k >= 0; k--) if (state.history[k].place === i) return state.day - state.history[k].day;
  return state.day + 7;
}
// Pick one of `spots`, favoring places you haven't sold at lately.
function pickAway(state, spots) {
  return weighted(state, spots.map((i) => ({ i, w: (1 + daysAway(state, i)) ** 2 })), 'w').i;
}
export const tiredFactor = (theme, state, i) => 1 - theme.tired.cost * tiredLevel(state, i);
// Share of visitors at place i who buy at price index k today.
export function acceptAt(theme, state, i, k) {
  return Math.min(1, weatherOf(theme, state).accept[k] * (theme.places[i].accept?.[k] ?? 1));
}

// ---------- game ----------

export function newGame(theme, { seed = Date.now(), name = 'Player', look = null, goal = null, length = theme.days } = {}) {
  const state = {
    theme: theme.id, name, look, rng: seed >>> 0,
    day: 1, phase: 'morning', place: 0,
    cash: theme.startCash, debt: theme.startDebt, piggy: 0, extraBorrowed: 0,
    cart: 0, sign: false,
    stock: Object.fromEntries(theme.goods.map((g) => [g.id, 0])),
    forecast: [], market: [], event: null, surprise: null, report: null, night: null,
    history: [], visited: [], tired: theme.places.map(() => 0),
    owned: {}, upcoming: null, offer: null, order: null,
    hearts: theme.places.map(() => 0), ads: {}, stuff: [], broken: null, breakDays: [],
    goal, stickers: 0, challenge: null, happy: 0, length,
  };
  beginDay(theme, state);
  return state;
}

// Bring a saved game from an older version up to date (new goods, new fields).
export function upgradeSave(theme, state) {
  for (const g of theme.goods) state.stock[g.id] ??= 0;
  state.tired ??= theme.places.map(() => 0);
  state.hearts ??= theme.places.map(() => 0);
  state.owned ??= {};
  state.stuff ??= [];
  state.breakDays ??= [];
  state.broken ??= null;
  // Ads used to be two fields.
  if (!state.ads) {
    state.ads = {};
    if (state.chalkDay === state.day) state.ads.chalk = { day: state.day };
    if (state.flyers && state.flyers.day >= state.day) state.ads.flyers = { ...state.flyers };
    delete state.chalkDay; delete state.flyers;
  }
  if (state.goal === 'bike') state.goal = 'skateboard';
  state.happy ??= state.history?.reduce((t, r) => t + r.cups, 0) ?? 0;
  for (const m of state.market ?? []) for (const g of theme.goods) m.prices[g.id] ??= g.base;
  return state;
}

// Morning: roll every place's prices and crowd, then maybe one event.
export function beginDay(theme, state) {
  state.phase = 'morning';
  state.report = null;
  ensureForecast(theme, state, state.day + 4);
  const weather = weatherOf(theme, state);
  state.market = theme.places.map((place, i) => ({
    prices: Object.fromEntries(theme.goods.map((g) => [g.id, g.base + (place.markup[g.id] || 0) + (rand(state) < 0.5 ? 1 : 0)])),
    crowd: place.crowd * weather.crowd * (place.weather?.[weather.id] ?? 1)
      * (place.week?.[weekday(state)] ?? 1) * tiredFactor(theme, state, i),
    crowdAdd: 0,
  }));
  // Flyers and newspaper ads from yesterday bring people today. Old ads come down.
  for (const [id, ad] of Object.entries(state.ads)) {
    const kind = theme.ads[id]?.kind;
    if (kind === 'tomorrow' && ad.day === state.day) state.market[ad.place].crowdAdd += theme.ads[id].add;
    else if (ad.day < state.day) delete state.ads[id];
  }
  // Two slots: a place event (announced yesterday) and a surprise that happens to you.
  state.event = null; state.surprise = null;
  const planned = state.upcoming;
  state.upcoming = null;
  if (planned) applyEvent(theme, state, theme.events.find((e) => e.id === planned.id), planned.place);
  if (state.day > 1 && rand(state) < theme.eventChance) {
    const options = theme.events.filter((e) => !e.place && (!e.when || e.when(state)));
    if (options.length) applyEvent(theme, state, weighted(state, options, 'weight'));
  }
  // Something you own may break for today: fix it, or do without.
  state.broken = null;
  const bd = theme.breakdowns;
  if (bd && state.day > 2 && rand(state) < bd.chance && state.breakDays.filter((d) => d > state.day - 30).length < bd.perMonth) {
    const items = bd.items.filter((b) => ownsItem(theme, state, b));
    if (items.length) {
      const b = pick(state, items);
      state.broken = { id: b.id, fixed: false };
      state.breakDays.push(state.day);
    }
  }
  // Announce a place event for tomorrow.
  const tomorrow = state.day + 1;
  const placeEvents = theme.events.filter((e) => e.place && (!e.when || e.when(state)));
  if (tomorrow <= lastDay(theme, state) && placeEvents.length && rand(state) < theme.aheadChance) {
    const event = weighted(state, placeEvents, 'weight');
    const spots = theme.places.map((_, i) => i)
      .filter((i) => !isClosed(theme, state, i, tomorrow) && (!event.where || event.where.includes(theme.places[i].id)));
    if (spots.length) {
      const place = pick(state, spots);
      state.upcoming = { id: event.id, place, sprite: event.sprite, bad: !!event.bad, text: event.soon(theme.places[place].name) };
    }
  }
  // Today's challenge.
  const kind = pick(state, theme.challenges);
  const open = theme.places.map((_, i) => i).filter((i) => !isClosed(theme, state, i));
  const details = kind.make(state, { int: (a, b) => int(state, a, b), openPlace: () => pickAway(state, open) });
  state.challenge = { id: kind.id, ...details, text: kind.text(details, theme.places) };
  // Maybe an order for tomorrow, if none is open.
  state.offer = null;
  if (!state.order && tomorrow <= lastDay(theme, state) && rand(state) < theme.orders.chance) {
    const spots = theme.places.map((_, i) => i).filter((i) => !isClosed(theme, state, i, tomorrow));
    const place = pickAway(state, spots);
    const most = Math.max(1, Math.floor(space(theme, state) / theme.recipe.length) - 1);
    const away = daysAway(state, place) >= theme.orders.awayDays;
    const name = pick(state, theme.orders.names);
    // Now and then, with a big cart: a birthday party, a much bigger order that pays more a cup.
    const party = theme.party && state.cart >= theme.party.minCart && rand(state) < theme.party.chance;
    if (party) {
      const cups = Math.min(theme.party.cups, most * theme.packSize);
      state.offer = { name, place, cups, away, day: tomorrow, party: true,
        pay: cups * theme.party.perCup + theme.party.tip + (away ? theme.orders.awayBonus : 0) };
    } else {
      const cups = int(state, 1, most) * theme.packSize;
      state.offer = { name, place, cups, away, day: tomorrow,
        pay: cups * theme.orders.perCup + theme.orders.tip + (away ? theme.orders.awayBonus : 0) };
    }
  }
}

// ---------- orders ----------

export function acceptOffer(theme, state) {
  if (state.phase !== 'morning' || !state.offer) return false;
  state.order = state.offer; state.offer = null; return true;
}
export function declineOffer(theme, state) {
  if (state.phase !== 'morning' || !state.offer) return false;
  state.offer = null; return true;
}
// The order you can serve here today, if any.
export const orderHere = (theme, state) => (state.order && state.order.day === state.day && state.order.place === state.place ? state.order : null);

function applyEvent(theme, state, event, place = null) {
  let arg = place === null ? null : theme.places[place].name;
  const h = {
    setPriceEverywhere: (id, value) => state.market.forEach((m) => { m.prices[id] = value; }),
    addPriceEverywhere: (id, value) => state.market.forEach((m) => { m.prices[id] += value; }),
    addCrowd: (i, n) => { state.market[i].crowdAdd += n; },
    multiplyCrowd: (i, n) => { state.market[i].crowd *= n; },
    lose: (id, n) => { state.stock[id] = Math.max(0, state.stock[id] - n); },
    gainPocket: (n) => { state.cash += n; },
    gainStar: () => {
      if (fameLevel(theme, state) >= theme.fame.max) return false;
      state.happy = (fameLevel(theme, state) + 1) * famePer(theme, state); return true;
    },
    losePocket: () => { const n = Math.min(10, Math.floor(state.cash / 5)); state.cash -= n; arg = n; },
    giftPack: () => {
      if (roomLeft(theme, state) <= 0) { state.cash += 5; arg = null; return true; }   // no room: coins instead
      const good = pick(state, theme.goods.filter((g) => !g.melts && !g.needs));
      state.stock[good.id] += theme.packSize;
      arg = good.name.toLowerCase();
      return true;
    },
  };
  const result = event.apply(state, h, place);
  if (result === false) return; // the event fizzled (no room for a gift)
  const text = typeof event.text === 'function' ? event.text(arg) : event.text;
  const happened = { id: event.id, sprite: event.sprite, text, place, bad: !!event.bad };
  if (event.place) state.event = happened; else state.surprise = happened;
}

export function choosePlace(theme, state, index) {
  if (state.phase !== 'morning') throw new Error('choosePlace outside morning');
  state.place = index;
  if (!state.visited.includes(index)) state.visited.push(index);
  state.bought = {};
  state.phase = 'shop';
}

export const priceOf = (theme, state, id) => state.market[state.place].prices[id];

// The most packs of a good you could buy right now.
export function maxPacks(theme, state, id) {
  const price = priceOf(theme, state, id);
  const room = roomLeft(theme, state);
  // Packs are always full, so each pack bought takes exactly one more slot.
  return Math.max(0, Math.min(room, price === 0 ? room : Math.floor(state.cash / price)));
}

export function buy(theme, state, id, packs) {
  if (state.phase !== 'shop') return { ok: false, reason: 'closed' };
  packs = Math.floor(packs);
  if (packs <= 0) return { ok: false, reason: 'none' };
  const price = priceOf(theme, state, id);
  if (!unlocked(theme, state, id)) return { ok: false, reason: 'locked' };
  if (packs > roomLeft(theme, state)) return { ok: false, reason: 'room' };
  if (packs * price > state.cash) return { ok: false, reason: 'cash' };
  state.cash -= packs * price;
  state.stock[id] += packs * theme.packSize;
  state.bought = state.bought || {};
  state.bought[id] = (state.bought[id] || 0) + packs;
  return { ok: true, spent: packs * price };
}

// Put back one pack bought today, for what it cost (the shop's minus button).
export const canReturn = (theme, state, id) => state.phase === 'shop' && (state.bought?.[id] || 0) > 0 && state.stock[id] >= theme.packSize;
export function unbuy(theme, state, id) {
  if (!canReturn(theme, state, id)) return false;
  state.bought[id] -= 1;
  state.stock[id] -= theme.packSize;
  state.cash += priceOf(theme, state, id);
  return true;
}

// Sell for the day at a cup price (1, 2 or 3 coins).
export function openStand(theme, state, cupPrice) {
  if (state.phase !== 'shop') throw new Error('openStand outside shop');
  const priceIndex = theme.prices.indexOf(cupPrice);
  if (priceIndex < 0) throw new Error(`bad price ${cupPrice}`);
  const weather = weatherOf(theme, state);
  const m = state.market[state.place];
  const noise = 0.85 + rand(state) * 0.3;
  const passersby = Math.max(0, Math.round((m.crowd * noise + m.crowdAdd) * crowdBoost(theme, state, state.place)));
  let wanted = 0;
  const place = theme.places[state.place];
  const accept = acceptAt(theme, state, state.place, priceIndex);
  for (let i = 0; i < passersby; i++) if (rand(state) < accept) wanted++;
  // Your fans here come every time, and pay more easily.
  const regulars = heartsAt(state, state.place);
  for (let i = 0; i < regulars; i++) if (rand(state) < theme.hearts.regularBuys[priceIndex]) wanted++;
  const visitors = passersby + regulars;
  // An order is served first, if you brought enough.
  const order = orderHere(theme, state);
  let orderResult = null;
  if (order) {
    const had = cupsReady(theme, state), served = had >= order.cups;
    if (served) { for (const id of theme.recipe) state.stock[id] -= order.cups; state.cash += order.pay; }
    orderResult = { ...order, served, had };
    state.order = null;
  }
  const ready = cupsReady(theme, state);
  const cups = Math.min(wanted, ready);
  for (const id of theme.recipe) state.stock[id] -= cups;
  // Add-ons (+1 a cup) go on cups not already dressed up; sides sell on their own.
  const addons = {};
  let plain = cups;
  for (const a of theme.addons) {
    const n = Math.min(state.stock[a.id] ?? 0, Math.floor(cups * (place.addonShare?.[a.id] ?? a.share)), plain);
    addons[a.id] = n; plain -= n; state.stock[a.id] -= n;
  }
  const sides = {};
  for (const side of theme.sides) {
    const want = Math.round(visitors * Math.min(1, (side.share[weather.id] ?? 0) * (place.sideMult?.[side.id] ?? 1)));
    const sold = Math.min(want, state.stock[side.id] ?? 0);
    sides[side.id] = { sold, short: want - sold }; state.stock[side.id] -= sold;
  }
  const sales = cups * cupPrice + Object.values(addons).reduce((t, n) => t + n, 0)
    + theme.sides.reduce((t, side) => t + sides[side.id].sold * side.price, 0);
  const mint = addons.mint ?? 0, cookies = sides.cookies?.sold ?? 0;
  state.cash += sales;
  // Running costs for what you own, paid from pocket coins (never more than you have).
  const upkeep = upkeepToday(theme, state).map((u) => { const paid = Math.min(u.cost, state.cash); state.cash -= paid; return { ...u, cost: paid }; }).filter((u) => u.cost > 0);
  const earned = sales + (orderResult?.served ? orderResult.pay : 0);
  // Today's challenge: a sticker and a few coins.
  let challenge = null;
  if (state.challenge) {
    const kind = theme.challenges.find((c) => c.id === state.challenge.id);
    const met = !!kind?.met({ cups, cookies, earned, place: state.place, ranOut: wanted - cups }, state.challenge);
    if (met) { state.stickers = (state.stickers ?? 0) + 1; state.cash += theme.challengeReward; }
    challenge = { ...state.challenge, met };
    state.challenge = null;
  }
  // Fame grows with every cup handed over.
  const fameBefore = fameLevel(theme, state);
  state.happy = (state.happy ?? 0) + cups + (orderResult?.served ? orderResult.cups : 0);
  const fame = { before: fameBefore, after: fameLevel(theme, state) };
  // Fans: a good day earns hearts here, a bad one loses one.
  const before = heartsAt(state, state.place);
  const ranOut = wanted - cups, tooPricey = visitors - wanted;
  const good = cups > 0 && ranOut === 0 && tooPricey <= visitors / 2;
  const bad = ranOut >= 5 || tooPricey > visitors * 0.6;
  const after = good ? Math.min(heartsMax(theme, state), before + (has(state, 'punch') ? 2 : 1)) : bad ? Math.max(0, before - 1) : before;
  state.hearts = theme.places.map((_, i) => (i === state.place ? after : heartsAt(state, i)));
  state.report = {
    day: state.day, place: state.place, weather: weather.id, cupPrice, visitors,
    cups, mint, cookies, earned,
    regulars, hearts: { before, after },
    ranOut,                             // wanted lemonade, but you had none left
    tooPricey,                          // walked past at this price
    cookiesShort: sides.cookies?.short ?? 0,
    addons, sides, challenge, fame,
    order: orderResult, upkeep,
  };
  state.history.push(state.report);
  state.phase = 'evening';
  return state.report;
}

// Night: ice melts, the piggy bank grows, and the next morning begins.
export function endDay(theme, state) {
  if (state.phase !== 'evening') throw new Error('endDay outside evening');
  const melted = {};
  if (!has(state, 'cooler')) for (const g of theme.goods) if (g.melts && state.stock[g.id] > 0) { melted[g.id] = packsOf(theme, state.stock[g.id]); state.stock[g.id] = 0; }
  const growth = Math.min(theme.piggy.maxPerNight, Math.floor(state.piggy / theme.piggy.per));
  state.piggy += growth;
  // Customers remember you: the place you sold at today gets more tired, the rest rest.
  const soldAt = state.report?.place ?? state.place;
  state.tired = theme.places.map((_, i) => (i === soldAt ? Math.min(theme.tired.max, tiredLevel(state, i) + 1) : Math.max(0, tiredLevel(state, i) - theme.tired.rest)));
  // An order you didn't get to just goes away.
  let missed = null;
  if (state.order && state.order.day <= state.day) { missed = state.order; state.order = null; }
  state.night = { melted, growth, missed };
  // Endless games report every 30 days.
  if (endless(theme, state) && state.day % 30 === 0) {
    state.night.month = { n: state.day / 30, earned: state.history.slice(-30).reduce((t, r) => t + r.earned, 0) };
  }
  if (state.day >= lastDay(theme, state)) { state.phase = 'done'; return state.night; }
  state.day += 1;
  beginDay(theme, state);
  return state.night;
}

// ---------- bank, loan, upgrades (at the Bank, during the shop step) ----------

// A morning stop at the Bank, before picking where to sell: with a bike or the truck.
export const canBankStop = (theme, state) => has(state, 'bike') || !!theme.carts[state.cart]?.bankStop;
function bankOpen(theme, state) {
  return (state.phase === 'shop' && atBank(theme, state)) || (state.phase === 'morning' && state.bankStopDay === state.day);
}
// Start this morning's stop: costs bankStopCost once a day.
export function startBankStop(theme, state) {
  if (state.phase !== 'morning' || !canBankStop(theme, state)) return false;
  if (state.bankStopDay === state.day) return true;
  if (state.cash < theme.bankStopCost) return false;
  state.cash -= theme.bankStopCost; state.bankStopDay = state.day; return true;
}
const amountOk = (n) => Number.isInteger(n) && n > 0;

export function deposit(theme, state, n) {
  if (!bankOpen(theme, state) || !amountOk(n) || n > state.cash) return false;
  state.cash -= n; state.piggy += n; return true;
}
export function withdraw(theme, state, n) {
  if (!bankOpen(theme, state) || !amountOk(n) || n > state.piggy) return false;
  state.piggy -= n; state.cash += n; return true;
}
export const borrowLeft = (theme, state) => state.extraBorrowed > 0 ? 0 : theme.loan.extraMax;
export function borrow(theme, state, n) {
  if (!bankOpen(theme, state) || !amountOk(n) || n > borrowLeft(theme, state)) return false;
  state.extraBorrowed = n; state.debt += n; state.cash += n; return true;
}
export function repay(theme, state, n) {
  if (!bankOpen(theme, state) || !amountOk(n) || n > state.cash || n > state.debt) return false;
  state.debt -= n; state.cash -= n; return true;
}
export const nextCart = (theme, state) => theme.carts[state.cart + 1] || null;
export function buyCart(theme, state) {
  const next = nextCart(theme, state);
  if (!bankOpen(theme, state) || !next || state.cash < next.cost) return false;
  state.cash -= next.cost; state.cart += 1; return true;
}
// owns: bought it. has: owns it and it isn't broken today.
export const owns = (state, id) => !!state.owned?.[id];
export const has = (state, id) => owns(state, id) && !(state.broken && !state.broken.fixed && state.broken.id === id);

// ---------- running costs and breakdowns ----------

// An upkeep or breakdown item names what it belongs to: a cart (`cart`) or an upgrade (`owns`).
function ownsItem(theme, state, item) {
  return item.cart ? theme.carts[state.cart]?.id === item.cart : owns(state, item.owns);
}
// What you pay today for what you own (a broken thing costs nothing today).
export const upkeepToday = (theme, state) => (theme.upkeep ?? []).filter((u) => ownsItem(theme, state, u) && !brokenNow(state, u.cart ?? u.owns));
// The breakdown today, if it isn't fixed yet.
export const brokenNow = (state, id) => !!state.broken && !state.broken.fixed && (id === undefined || state.broken.id === id);
export const breakdownOf = (theme, state) => (state.broken ? theme.breakdowns.items.find((b) => b.id === state.broken.id) : null);
export function fixBroken(theme, state) {
  const b = breakdownOf(theme, state);
  if (!b || state.broken.fixed || !['morning', 'shop'].includes(state.phase) || state.cash < b.fix) return false;
  state.cash -= b.fix; state.broken.fixed = true; return true;
}
// A goal's cost grows with the game: a 90-day bike costs three times as much.
export function goalOf(theme, state) {
  const g = theme.goals.find((x) => x.id === state.goal);
  return g ? { ...g, cost: g.cost * (endless(theme, state) ? 1 : lengthOf(theme, state) / 30) } : null;
}
// ---------- the Mall: fun things to buy, any morning, without using the day ----------

export function visitMall(theme, state) {
  if (state.phase !== 'morning' || !theme.mall) return false;
  state.mallDay = state.day; return true;
}
// Open on a morning you went, and once the game is over: a last trip to spend what you earned.
export const mallOpen = (theme, state) => !!theme.mall && ((state.phase === 'morning' && state.mallDay === state.day) || state.phase === 'done');
// Piggy coins pay first, then pocket coins.
const canPay = (state, cost) => state.piggy + state.cash >= cost;
function pay(state, cost) { const fromPiggy = Math.min(state.piggy, cost); state.piggy -= fromPiggy; state.cash -= cost - fromPiggy; }
export const wishOf = (theme, id) => theme.mall.items.find((x) => x.id === id) ?? null;
export const ownsWish = (state, id) => !!state.stuff?.includes(id);
export const canBuyWish = (theme, state, id) => { const w = wishOf(theme, id); return !!w && mallOpen(theme, state) && !ownsWish(state, id) && canPay(state, w.cost); };
export function buyWish(theme, state, id) {
  if (!canBuyWish(theme, state, id)) return false;
  pay(state, wishOf(theme, id).cost); state.stuff = [...state.stuff, id]; return true;
}
// The goals to offer: one at random from each price, cheapest first. `random` returns [0, 1).
export function goalChoices(theme, random = Math.random) {
  const prices = [...new Set(theme.goals.map((g) => g.cost))].sort((a, b) => a - b);
  return prices.map((cost) => { const set = theme.goals.filter((g) => g.cost === cost); return set[Math.floor(random() * set.length)]; })
    .slice(0, theme.goalChoices ?? prices.length);
}
// Your savings goal is for sale at the Mall too.
export const canBuyGoal = (theme, state) => {
  const g = goalOf(theme, state);
  return !!g && !state.goalBought && mallOpen(theme, state) && canPay(state, g.cost);
};
export function buyGoal(theme, state) {
  if (!canBuyGoal(theme, state)) return false;
  pay(state, goalOf(theme, state).cost); state.goalBought = true; return true;
}
// Coins spent on fun things (the goal included): they count toward your stars.
export function stuffWorth(theme, state) {
  return (state.stuff ?? []).reduce((t, id) => t + (wishOf(theme, id)?.cost ?? 0), 0) + (state.goalBought ? goalOf(theme, state)?.cost ?? 0 : 0);
}

// Endless games end when you close the stand (morning or evening).
export function closeStand(theme, state) {
  if (!endless(theme, state) || !['morning', 'evening'].includes(state.phase)) return false;
  state.phase = 'done'; return true;
}
// A good you can buy: anything without a `needs`, or once you own what it needs.
export const unlocked = (theme, state, id) => { const g = theme.goods.find((x) => x.id === id); return !!g && (!g.needs || has(state, g.needs)); };
export const heartsAt = (state, i) => state.hearts?.[i] ?? 0;
export const heartsMax = (theme, state) => (has(state, 'punch') ? theme.hearts.punchMax : theme.hearts.max);
// An ad running at the moment: `today` ads until tonight, `days` ads until their last day,
// `tomorrow` ads from when they're bought until the day they bring people.
export const adOn = (state, id) => !!state.ads?.[id] && state.ads[id].day >= state.day;
export const chalkToday = (state) => adOn(state, 'chalk');
// Everything that brings more passersby to place i today: sign, upgrades, chalk.
const famePer = (theme, state) => theme.fame.per * (endless(theme, state) ? 1 : lengthOf(theme, state) / 30);
export const fameLevel = (theme, state) => Math.min(theme.fame.max, Math.floor((state.happy ?? 0) / famePer(theme, state)));
// Happy customers still needed for the next fame level (0 at the top).
export const fameToNext = (theme, state) => (fameLevel(theme, state) >= theme.fame.max ? 0 : (fameLevel(theme, state) + 1) * famePer(theme, state) - (state.happy ?? 0));
export function crowdBoost(theme, state, i) {
  let boost = (state.sign ? theme.sign.crowd : 1) * (1 + theme.fame.boost * fameLevel(theme, state));
  for (const u of theme.upgrades) if (has(state, u.id)) boost *= u.crowdAt?.[theme.places[i].id] ?? u.crowd ?? 1;
  const b = brokenNow(state) && breakdownOf(theme, state);
  if (b?.crowd) boost *= b.crowd;
  for (const [id, ad] of Object.entries(theme.ads)) {
    if (!adOn(state, id)) continue;
    if (ad.kind === 'today' && i === state.place) boost *= ad.crowd;
    if (ad.kind === 'days') boost *= ad.crowd;
  }
  return boost;
}

// ---------- ads (any shop) ----------

// Can you start this ad now? (Coins aside.) One of each at a time; `tomorrow` ads need a tomorrow.
export function canAd(theme, state, id) {
  const ad = theme.ads[id];
  if (!ad || state.phase !== 'shop' || adOn(state, id)) return false;
  return ad.kind !== 'tomorrow' || state.day < lastDay(theme, state);
}
export function buyAd(theme, state, id, place) {
  const ad = theme.ads[id];
  if (!canAd(theme, state, id) || state.cash < ad.cost) return false;
  if (ad.kind === 'tomorrow' && !theme.places[place]) return false;
  state.cash -= ad.cost;
  state.ads[id] = ad.kind === 'tomorrow' ? { place, day: state.day + 1 }
    : ad.kind === 'days' ? { day: state.day + ad.days - 1 } : { day: state.day };
  return true;
}
// Where a `tomorrow` ad brings people, while it's up.
export const adPlace = (state, id) => (adOn(state, id) ? state.ads[id].place : null);
export const buyChalk = (theme, state) => buyAd(theme, state, 'chalk');
export const canFlyer = (theme, state) => canAd(theme, state, 'flyers');
export const buyFlyers = (theme, state, place) => buyAd(theme, state, 'flyers', place);
export function buyUpgrade(theme, state, id) {
  const up = theme.upgrades.find((u) => u.id === id);
  if (!bankOpen(theme, state) || !up || owns(state, id) || state.cash < up.cost) return false;
  state.cash -= up.cost; state.owned = { ...state.owned, [id]: true }; return true;
}
// Days of weather you can see from this morning (today included).
export const forecastDays = (theme, state) => Math.min(has(state, 'radio') ? 4 : 1, lastDay(theme, state) - state.day + 1);

export function buySign(theme, state) {
  if (!bankOpen(theme, state) || state.sign || state.cash < theme.sign.cost) return false;
  state.cash -= theme.sign.cost; state.sign = true; return true;
}

// ---------- score ----------

// Finishing the month always earns 1 star; these net-coin lines earn the 2nd and 3rd.
export const STAR_LINES = [250, 700];
// Longer games need more coins per star; endless games are scored by the months played.
export const STAR_GROWTH = 1;
export const starLines = (theme, state) => STAR_LINES.map((line) => Math.round(line * monthsOf(theme, state) ** STAR_GROWTH));

export function score(theme, state) {
  const net = state.cash + state.piggy - state.debt;
  // What you bought at the Mall still counts: spending on fun is never a lost star.
  const stuff = stuffWorth(theme, state), worth = net + stuff;
  const stars = 1 + starLines(theme, state).filter((line) => worth >= line).length;
  const best = state.history.reduce((top, r) => (r.earned > (top?.earned ?? -1) ? r : top), null);
  const badges = [];
  if (state.debt === 0) badges.push('loan-paid');
  if (state.visited.length === theme.places.length) badges.push('explorer');
  if (best && best.earned >= 40) badges.push('big-day');
  if (state.cart === theme.carts.length - 1) badges.push('full-stand');
  const goal = goalOf(theme, state);
  const goalMet = !!goal && (!!state.goalBought || state.piggy >= goal.cost);
  if (goalMet) badges.push('goal');
  return { net, stuff, worth, stars, badges, bestDay: best, stickers: state.stickers ?? 0, goal, goalMet, goalBought: !!state.goalBought };
}

// ---------- text safety ----------

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESC[c]);
export function cleanName(raw) {
  return Array.from(String(raw ?? '').replace(/[\u0000-\u001f]/g, '').trim()).slice(0, 12).join('');
}

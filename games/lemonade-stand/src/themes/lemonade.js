// The lemonade theme: everything the rules need to know about this world.
// Another theme (the door stays open for adult themes) supplies the same shape.
//
// Money is in coins. Every pack makes PACK_SIZE servings, so a kid counts packs.

export const lemonade = {
  id: 'lemonade',
  title: 'Lemonade Stand',
  standName: (name) => `${name}'s Lemonade Stand`,
  days: 30,                 // the default game length
  lengths: [30, 60, 90, 0], // choices on the goal screen; 0 = endless
  // Games longer than 30 days go through the seasons, 30 days each, and repeat.
  // weather multiplies each weather's chance.
  seasons: [
    { id: 'summer', name: 'Summer', weather: {} },
    { id: 'fall', name: 'Fall', weather: { hot: 0.3, sunny: 0.8, cloudy: 1.5, rainy: 2 } },
    { id: 'winter', name: 'Winter', weather: { hot: 0, sunny: 0.7, cloudy: 1.6, rainy: 2.4 } },
  ],
  packSize: 10,
  startCash: 20,
  startDebt: 20,
  loan: { extraMax: 20, extraTimes: 1 },
  piggy: { per: 20, maxPerNight: 5 },
  prices: [1, 2, 3],

  goods: [
    { id: 'lemons', name: 'Lemons', base: 2, sprite: 'lemon' },
    { id: 'sugar', name: 'Sugar', base: 1, sprite: 'sugar' },
    { id: 'cups', name: 'Cups', base: 1, sprite: 'cup' },
    { id: 'ice', name: 'Ice', base: 1, sprite: 'ice', melts: true },
    { id: 'mint', name: 'Mint', base: 1, sprite: 'mint' },
    { id: 'strawberries', name: 'Strawberries', base: 2, sprite: 'strawberry' },
    { id: 'cookies', name: 'Cookies', base: 2, sprite: 'cookie' },
    { id: 'popsicles', name: 'Popsicles', base: 3, sprite: 'popsicle', melts: true, needs: 'cooler' },
    { id: 'cocoa', name: 'Hot cocoa', base: 3, sprite: 'cocoa', needs: 'thermos' },
  ],
  recipe: ['lemons', 'sugar', 'cups', 'ice'],
  // Add-ons make a cup worth 1 more coin: up to `share` of lemonade buyers want each.
  addons: [
    { id: 'mint', share: 1 / 3, label: 'with mint', note: 'Mint cups sell for 1 more' },
    { id: 'strawberries', share: 1 / 3, label: 'pink', note: 'Pink lemonade sells for 1 more' },
  ],
  // Sides sell on their own; share = visitors who want one, by weather.
  sides: [
    { id: 'cookies', price: 1, share: { sunny: 0.3, hot: 0.3, cloudy: 0.3, rainy: 0.3 }, note: 'Sell for 1 coin each' },
    { id: 'popsicles', price: 2, share: { hot: 0.5, sunny: 0.3, cloudy: 0.1, rainy: 0 }, note: 'Sell for 2 on hot days' },
    { id: 'cocoa', price: 2, share: { rainy: 0.5, cloudy: 0.3, sunny: 0.05, hot: 0 }, note: 'Sell for 2 on rainy days' },
  ],

  // crowd = visitors on an ordinary sunny day; markup = coins added to base prices.
  // ground = the art-pixel row where feet touch the path in the place's scene;
  // standX = the art-pixel column for your kid and cart (default: centered).
  // Busy places cost more to shop in; quiet places are cheap. Ice melts each night,
  // so it has to be bought where you sell. That's the trading game.
  // week = crowd multiplier by weekday (0 Monday … 6 Sunday); closed days use 0.1.
  // Customers differ by place (shown on the place card as "likes"):
  //   addonShare replaces an add-on's share; sideMult multiplies a side's share;
  //   accept multiplies the weather's accept at 1, 2, 3 coins (capped at 1).
  places: [
    { id: 'square', name: 'Bank', sprite: 'square', ground: 94, crowd: 12, markup: { lemons: 1 }, bank: true, shop: true,
      addonShare: { strawberries: 2 / 3 }, likes: { icon: 'drawn/strawberry', text: 'Pink fans' } },
    { id: 'park', name: 'Park', sprite: 'park', ground: 92, crowd: 14, markup: { ice: 1, cookies: 1 }, weather: { sunny: 1.25, hot: 1.25, rainy: 0.5 },
      week: { 6: 1.6 }, sideMult: { cookies: 5 / 3 }, likes: { icon: 'food/cookies', text: 'Cookie fans' } },
    { id: 'school', name: 'School', sprite: 'school', ground: 94, standX: 6, crowd: 18, markup: { cookies: 1 },
      week: { 5: 0.1, 6: 0.1 }, closed: [5, 6], accept: [1, 0.75, 0.45], likes: { icon: 'drawn/coin', text: 'Kids pay 1' } },
    { id: 'river', name: 'River', sprite: 'river', ground: 62, crowd: 13, markup: { lemons: 1, ice: 1 }, weather: { hot: 1.6, cloudy: 0.8 },
      addonShare: { mint: 2 / 3 }, likes: { icon: 'drawn/mint', text: 'Mint fans' } },
    { id: 'library', name: 'Library', sprite: 'library', ground: 94, crowd: 9, markup: { lemons: 1 }, weather: { rainy: 1.8, cloudy: 1.2 },
      sideMult: { cocoa: 1.6 }, likes: { icon: 'drawn/cocoa', text: 'Cocoa fans' } },
    { id: 'market', name: 'Market', sprite: 'market', ground: 94, crowd: 8, markup: {},
      week: { 5: 2 }, accept: [1, 1, 1.3], likes: { icon: 'drawn/coin', text: 'Will pay 3' } },
  ],

  // Day 1 is a Monday.
  weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  // Busy days, announced on the place card.
  weekNotes: { market: { 5: 'Farmers market!' }, park: { 6: 'Sunday picnics!' } },

  // Customers get tired of you: tired goes up 1 each day you sell at a place
  // (up to max) and rests down by `rest` each night you don't. Each level costs
  // `cost` of the crowd. With rest 0.5, a place needs two nights off per visit,
  // so going back and forth between two places is tiring; three or more is not.
  tired: { max: 2, rest: 0.5, cost: 0.225 },

  // crowd: visitor multiplier. accept: share of visitors who buy at 1, 2, 3 coins.
  weather: [
    { id: 'sunny', name: 'Sunny', sprite: 'sun', chance: 0.4, crowd: 1, accept: [1, 0.85, 0.5] },
    { id: 'hot', name: 'Hot', sprite: 'hot', chance: 0.2, crowd: 1.3, accept: [1, 0.95, 0.85] },
    { id: 'cloudy', name: 'Cloudy', sprite: 'cloud', chance: 0.25, crowd: 0.8, accept: [0.95, 0.6, 0.3] },
    { id: 'rainy', name: 'Rainy', sprite: 'rain', chance: 0.15, crowd: 0.5, accept: [0.9, 0.35, 0.1] },
  ],

  carts: [
    { id: 'wagon', name: 'Wagon', sprite: 'wagon', space: 10, cost: 0 },
    { id: 'cart', name: 'Cart', sprite: 'cart', space: 16, cost: 30 },
    { id: 'stand', name: 'Stand', sprite: 'stand', space: 24, cost: 120 },
    { id: 'truck', name: 'Truck', sprite: 'truck', space: 48, cost: 300, bankStop: true,
      // In scenes: a bigger picture with your kid inside, at the serving window.
      scene: { sprite: 'truck-big', w: 64, h: 44, dx: -8, kid: [8, 3], stop: 44, box: [2, 8, 46, 37] } },
  ],
  sign: { name: 'Sign', sprite: 'sign', cost: 30, crowd: 1.25 },
  // Running costs: paid from pocket coins each day you sell, shown in the evening.
  // An item belongs to a cart (`cart`) or an upgrade (`owns`).
  upkeep: [
    { id: 'gas', cart: 'truck', name: 'Gas for the truck', sprite: 'truck', cost: 5 },
    { id: 'icepacks', owns: 'cooler', name: 'Ice for the cooler', sprite: 'cooler', cost: 2 },
  ],
  // Breakdowns: now and then something you own breaks, just for one day. Fix it
  // with pocket coins, or do without it today. You never lose it. At most
  // perMonth in any 30 days. crowd: people multiplier while it's broken.
  breakdowns: {
    chance: 0.07, perMonth: 2,
    items: [
      { id: 'truck', cart: 'truck', sprite: 'truck', fix: 30, crowd: 0.6, text: 'Your truck has a flat tire!', without: 'Without fixing it, you park far away and fewer people find you.' },
      { id: 'cooler', owns: 'cooler', sprite: 'cooler', fix: 10, text: 'The lid of your cooler broke!', without: 'Without fixing it: no popsicles today, and ice melts tonight.' },
      { id: 'speaker', owns: 'speaker', sprite: 'speaker', fix: 8, text: 'Your music speaker stopped working!', without: 'Without fixing it: no music today.' },
      { id: 'balloon', owns: 'balloon', sprite: 'balloon', fix: 5, text: 'Your balloon popped!', without: 'Without a new one: no balloon today.' },
      { id: 'bike', owns: 'bike', sprite: 'bike', fix: 10, text: 'Your bike chain came off!', without: 'Without fixing it: no Bank stop this morning.' },
    ],
  },
  bankStopCost: 20,   // each morning stop at the Bank (bike or truck)
  // Bought once at the Bank. crowd multiplies visitors everywhere (crowdAt
  // overrides it for one place); the rest is read by the rules by id.
  upgrades: [
    { id: 'radio', name: 'Radio', sprite: 'radio', cost: 20, text: 'Hear the weather 3 days ahead' },
    // The bike (and the truck) let you stop at the Bank in the morning, then go sell anywhere.
    { id: 'bike', name: 'Bike', sprite: 'bike', cost: 100, text: 'Stop at the Bank any morning' },
    { id: 'balloon', name: 'Balloon', sprite: 'balloon', cost: 40, text: 'More people see your stand', crowd: 1.1 },
    { id: 'punch', name: 'Punch card', sprite: 'punch', cost: 40, text: 'Make fans twice as fast' },
    { id: 'thermos', name: 'Thermos', sprite: 'thermos', cost: 30, text: 'Sell hot cocoa' },
    { id: 'cooler', name: 'Cooler', sprite: 'cooler', cost: 60, text: 'Sell popsicles; ice keeps overnight' },
    { id: 'speaker', name: 'Music', sprite: 'speaker', cost: 50, text: 'More people stop, most at the Park', crowd: 1.2, crowdAt: { park: 1.35 } },
  ],

  // Ads, bought in any shop. Flyers bring people to a place you pick, tomorrow;
  // chalk art brings more people here, today.
  // Ads, bought at any shop. Three kinds:
  //   today:    crowd multiplies people where you are, today
  //   tomorrow: add more people at a place you pick, tomorrow
  //   days:     crowd multiplies people everywhere for `days` days
  ads: {
    chalk: { kind: 'today', name: 'Chalk art', sprite: 'chalk', cost: 3, crowd: 1.3, verb: 'Draw it', on: 'Chalk art is up!' },
    flyers: { kind: 'tomorrow', name: 'Flyers', sprite: 'flyer', cost: 5, add: 8, on: 'Flyers are up!' },
    costume: { kind: 'today', name: 'Lemon costume', sprite: 'costume', cost: 15, crowd: 2, verb: 'Put it on', on: 'You are a lemon!' },
    newspaper: { kind: 'tomorrow', name: 'Newspaper ad', sprite: 'newspaper', cost: 30, add: 60, on: 'Your ad is in the paper!' },
    billboard: { kind: 'days', name: 'Billboard', sprite: 'billboard', cost: 100, crowd: 1.6, days: 7, verb: 'Put it up', on: 'Your billboard is up!' },
  },

  // Fame: every cup you sell (orders too) is a happy customer. Every `per` of
  // them is one fame level, and each level brings `boost` more people
  // everywhere, up to `max` levels. Selling more brings more people.
  fame: { per: 100, boost: 0.12, max: 10 },

  // Fans: hearts per place. A good day there (no running out, most people
  // happy with the price) earns a heart; a bad one loses a heart. Each heart is
  // a regular who comes every visit and buys at these odds for 1, 2, 3 coins.
  hearts: { max: 5, punchMax: 8, regularBuys: [1, 1, 0.6] },

  // Orders: some mornings someone asks for cups at a place tomorrow.
  // pay = cups × perCup + tip. Missing one costs nothing but the coins.
  orders: {
    chance: 0.3, perCup: 2, tip: 5,
    // Orders favor places you haven't sold at lately, and pay extra there.
    awayDays: 7, awayBonus: 10,
    names: ['Ms. Lee', 'Mr. Diaz', 'Coach Kim', 'Mrs. Patel', 'Grandpa Joe', 'Ms. Rivera', 'Mr. Brooks', 'Nana Rose'],
  },

  // A birthday party: a much bigger order, once you have the stand or the truck.
  party: { chance: 0.15, minCart: 2, cups: 80, perCup: 3, tip: 20 },

  // Savings goals, picked at the start; reach it by the last day. The goal screen
  // shows `goalChoices` of them, one at random from each price (cheap, middle, big),
  // so there's always an easy, a medium and a hard choice. None is sold at the Mall.
  goalChoices: 3,
  goals: [
    { id: 'gift', name: 'A gift for Grandma', sprite: 'gift', cost: 150 },
    { id: 'kite', name: 'A rainbow kite', sprite: 'kite', cost: 150 },
    { id: 'books', name: 'A stack of new books', sprite: 'books', cost: 150 },
    { id: 'skateboard', name: 'A skateboard', sprite: 'skateboard', cost: 250 },
    { id: 'skates', name: 'Roller skates', sprite: 'skates', cost: 250 },
    { id: 'guitar', name: 'A guitar', sprite: 'guitar', cost: 250 },
    { id: 'puppy', name: 'A puppy fund', got: 'A puppy', sprite: 'puppy', cost: 400 },   // got: what you have once it's bought
    { id: 'kitten', name: 'A kitten fund', got: 'A kitten', sprite: 'kitten', cost: 400 },
    { id: 'zoo', name: 'A trip to the zoo', sprite: 'giraffe', cost: 400 },
  ],

  // The Mall: fun things to buy with what you earn. Visiting is free and doesn't
  // use the day. Your savings goal is for sale here too. Nothing here helps the
  // stand: these are just for you.
  mall: {
    name: 'Mall', sprite: 'mall', ground: 94, standX: 40,
    items: [
      { id: 'art', name: 'Art supplies', sprite: 'art', cost: 40 },
      { id: 'soccer', name: 'A soccer ball', sprite: 'ball', cost: 60 },
      { id: 'blocks', name: 'Building blocks', sprite: 'blocks', cost: 120 },
      { id: 'telescope', name: 'A telescope', sprite: 'telescope', cost: 250 },
      { id: 'waterpark', name: 'A water park trip', sprite: 'waterpark', cost: 400 },
      { id: 'console', name: 'A game console', sprite: 'console', cost: 600 },
      { id: 'treehouse', name: 'A treehouse', sprite: 'treehouse', cost: 1200 },
    ],
  },

  // One challenge each morning; meeting it earns a sticker and `reward` coins.
  // make(state, h) picks the details; met(report, challenge) checks the day.
  challengeReward: 5,
  challenges: [
    { id: 'cups', make: (s, h) => ({ n: 10 + 5 * s.cart + 5 * h.int(0, 1) }), text: (c) => `Sell ${c.n} cups`, met: (r, c) => r.cups >= c.n },
    { id: 'place', make: (s, h) => ({ place: h.openPlace() }), text: (c, places) => `Sell at the ${places[c.place].name}`, met: (r, c) => r.place === c.place },
    { id: 'cookies', make: () => ({ n: 5 }), text: (c) => `Sell ${c.n} cookies`, met: (r, c) => r.cookies >= c.n },
    { id: 'earn', make: (s) => ({ n: 20 + 10 * s.cart }), text: (c) => `Earn ${c.n} coins`, met: (r, c) => r.earned >= c.n },
    { id: 'stocked', make: () => ({}), text: () => "Don't run out of lemonade", met: (r) => r.cups > 0 && r.ranOut === 0 },
  ],

  // Each morning at most one event happens. weight is relative; none is the rest.
  // apply(state, h) changes today's market; h has rand/int/pick helpers.
  // Events at a place (place: true) are rolled a day early and announced with
  // soon(placeName), so a kid can plan for them; the rest just happen.
  events: [
    { id: 'sugar-sale', sprite: 'sugar', weight: 5, text: 'Big sugar sale! Sugar is free today.',
      apply: (s, h) => h.setPriceEverywhere('sugar', 0) },
    { id: 'ice-truck', sprite: 'ice', weight: 4, text: 'The ice truck came. Ice is free today!',
      apply: (s, h) => h.setPriceEverywhere('ice', 0) },
    { id: 'lemon-short', sprite: 'lemon', weight: 4, text: 'Lemons are hard to find. They cost more today.',
      apply: (s, h) => h.addPriceEverywhere('lemons', 2) },
    { id: 'school-group', sprite: 'kids', weight: 5, place: true, text: (p) => `A school group is visiting the ${p}!`,
      soon: (p) => `A school group will visit the ${p}.`,
      apply: (s, h, place) => h.addCrowd(place, 10) },
    { id: 'rival', sprite: 'stand', weight: 4, place: true, bad: true, text: (p) => `Another kid set up a stand at the ${p}. Fewer people will stop there today.`,
      soon: (p) => `Another kid will set up a stand at the ${p}.`,
      apply: (s, h, place) => h.multiplyCrowd(place, 0.5) },
    { id: 'soccer', sprite: 'ball', weight: 4, place: true, text: (p) => `A soccer game at the ${p}! Lots of thirsty players.`,
      soon: (p) => `There's a soccer game at the ${p}.`, where: ['park', 'school'],
      apply: (s, h, place) => h.addCrowd(place, 12) },
    { id: 'fair', sprite: 'balloon', weight: 2, place: true, when: (s) => s.day >= 8, text: (p) => `The town fair is at the ${p}! Crowds of people.`,
      soon: (p) => `The town fair comes to the ${p}!`,
      apply: (s, h, place) => { h.multiplyCrowd(place, 2); h.addCrowd(place, 25); } },
    { id: 'parade', sprite: 'parade', weight: 3, place: true, text: (p) => `A parade is going by the ${p}!`,
      soon: (p) => `A parade will go by the ${p}.`,
      apply: (s, h, place) => h.multiplyCrowd(place, 2) },
    { id: 'gift', sprite: 'gift', weight: 4, text: (g) => (g ? `A neighbor gave you 10 free ${g}!` : 'Your cart is full, so a neighbor gave you 5 coins!'),
      apply: (s, h) => h.giftPack() },
    { id: 'ants', sprite: 'ants', weight: 3, text: 'Ants ate 10 of your cookies!',
      when: (s) => s.stock.cookies > 0, apply: (s, h) => h.lose('cookies', 10) },
    { id: 'windy', sprite: 'wind', weight: 3, text: (n) => `A gust of wind blew ${n} coins out of your pocket. Coins in your piggy bank are safe.`,
      when: (s) => s.cash >= 10, apply: (s, h) => h.losePocket() },
    { id: 'tip', sprite: 'coin', weight: 4, text: 'A grown-up loved your lemonade and left you a 5 coin tip!',
      when: (s) => s.history.length > 0, apply: (s, h) => h.gainPocket(5) },
    { id: 'critic', sprite: 'newspaper', weight: 2, text: 'A newspaper writer loved your lemonade! Your stand got a fame star.',
      when: (s) => s.day >= 6 && (s.happy ?? 0) > 0 && !s.criticDone, apply: (s, h) => { if (!h.gainStar()) return false; s.criticDone = true; } },
    { id: 'found', sprite: 'coin', weight: 3, text: 'You found 3 coins on the sidewalk!',
      apply: (s, h) => h.gainPocket(3) },
    { id: 'spill', sprite: 'sugar', weight: 3, text: 'Oops! A bag of sugar spilled. 10 sugar is gone.',
      when: (s) => s.stock.sugar > 0, apply: (s, h) => h.lose('sugar', 10) },
    { id: 'squished', sprite: 'lemon', weight: 3, text: 'Your lemons got squished in the cart. 10 lemons are gone.',
      when: (s) => s.stock.lemons > 0, apply: (s, h) => h.lose('lemons', 10) },
  ],
  eventChance: 0.6,    // chance of a surprise each morning (from day 2), even on a place-event day
  aheadChance: 0.35,   // chance a place event is announced for tomorrow
};

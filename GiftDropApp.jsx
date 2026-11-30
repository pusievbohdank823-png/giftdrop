/**
 * GIFTDROP v2 — Telegram Mini App: кейсы, апгрейд, «Авиа-посадка» и минер с Telegram Gifts.
 *
 * Единый React-компонент. Зависимости: react 18+, lucide-react, Tailwind CSS (v3.2+).
 * Всё работает на клиенте в демо-режиме: баланс, оплата Stars / TON Connect и вывод
 * подарков имитируются, состояние хранится в localStorage.
 *
 * Для продакшена:
 *  - Stars: бэкенд создаёт счёт через Bot API createInvoiceLink (currency "XTR"),
 *    фронт открывает его через Telegram.WebApp.openInvoice(link, cb).
 *  - TON / USDT: @tonconnect/ui-react + проверка транзакции на бэкенде.
 *  - Вывод подарков: бот передаёт уникальный подарок через Bot API.
 *  - Все броски (кейсы, апгрейд, полёт, минер) должны считаться на сервере
 *    (provably fair). Шансы, показанные игроку, совпадают с реальными.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Bomb, Check, ChevronLeft, Copy, Gift, History, Info, Loader2, Package, Plane, Plus, RotateCcw,
  Search, Send, Shuffle, Sparkles, Ticket, TrendingUp, Trophy, User, Volume2, VolumeX, Wallet, X, Zap,
} from "lucide-react";

/* ================================================================== */
/*  КОНФИГ                                                             */
/* ================================================================== */

const RATE = 250; // 1 TON = 250 ⭐ (демо-курс)
const USDT_PER_TON = 5; // 1 TON = 5 USDT (демо-курс)
const STORAGE_KEY = "giftdrop_state_v2";
const CUR_ICON = { stars: "⭐", ton: "💎" };
const MIN_BET = { stars: 1, ton: 0.01 };
const DEFAULT_BET = { stars: 50, ton: 0.2 };
const DEFAULT_BALANCES = { stars: 1500, ton: 3 };
const FREE_CASE_ID = "newyear";
const CASE_RTP = 0.94; // ~94% — в диапазоне 92–95%
const UPGRADE_EDGE = 0.95; // RTP апгрейда 95%
const MAX_CHANCE = 80;
const MIN_CHANCE = 1;

const PROMOS = {
  START: { label: "+500 ⭐", stars: 500 },
  TONVIP: { label: "+5 TON 💎", ton: 5 },
  GIFT: { label: "бесплатный кейс «Новогодний» 🎄", freeCase: 1 },
};

/* ---------- Каталог коллекционных подарков (без спортивных трофеев) ---------- */
// [название, эмодзи, базовая цена ⭐, теги]
const GIFT_DATA = [
  ["Plush Pepe", "🐸", 15000, "top"],
  ["Durov's Cap", "🧢", 7000, "top"],
  ["Precious Peach", "🍑", 4500, "top love"],
  ["Heart Locket", "💗", 3800, "top love"],
  ["Mighty Arm", "💪", 3200, "top"],
  ["Heroic Helmet", "⛑️", 2800, "top"],
  ["Astral Shard", "💠", 2000, "top magic"],
  ["Ion Gem", "🔷", 1700, "magic lux"],
  ["Mini Oscar", "🏆", 1400, "lux top"],
  ["Perfume Bottle", "🧴", 1300, "lux"],
  ["Swiss Watch", "⌚", 1150, "lux"],
  ["Magic Potion", "🧪", 1000, "magic"],
  ["Genie Lamp", "🧞", 950, "magic"],
  ["Loot Bag", "💰", 850, "lux"],
  ["Low Rider", "🚗", 820, "lux fun"],
  ["Artisan Brick", "🧱", 780, "fun"],
  ["Khabib's Papakha", "🦅", 750, "fun"],
  ["Signet Ring", "🪙", 720, "lux"],
  ["Kissed Frog", "💋", 700, "love"],
  ["Electric Skull", "💀", 650, "spooky"],
  ["Scared Cat", "🙀", 600, "spooky fun"],
  ["Bonded Ring", "💞", 560, "love lux"],
  ["Vintage Cigar", "🚬", 520, "lux"],
  ["Sharp Tongue", "👅", 500, "spooky fun"],
  ["Nail Bracelet", "⛓️", 480, "lux"],
  ["Gem Signet", "🔶", 470, "lux"],
  ["Diamond Ring", "💍", 450, "lux love"],
  ["Neko Helmet", "😺", 420, "fun"],
  ["Westside Sign", "🤙", 400, "fun"],
  ["Toy Bear", "🧸", 380, "fun"],
  ["Rare Bird", "🦜", 320, "fun"],
  ["Record Player", "💿", 300, "fun"],
  ["Cupid Charm", "💘", 270, "love"],
  ["Voodoo Doll", "🪆", 260, "spooky"],
  ["Love Potion", "⚗️", 250, "love magic"],
  ["Trapped Heart", "❤️‍🔥", 230, "love spooky"],
  ["Mad Pumpkin", "🎃", 220, "spooky"],
  ["Bling Binky", "🍼", 210, "fun"],
  ["Skull Flower", "🥀", 200, "spooky"],
  ["Flying Broom", "🧹", 190, "spooky magic"],
  ["Eternal Rose", "🌹", 180, "love"],
  ["Crystal Ball", "🔮", 170, "magic"],
  ["Ionic Dryer", "🌬️", 160, "fun"],
  ["Top Hat", "🎩", 150, "lux"],
  ["Bow Tie", "🎀", 130, "lux"],
  ["Valentine Box", "💝", 120, "love"],
  ["Snoop Cigar", "💨", 115, "fun"],
  ["Sleigh Bell", "🔔", 110, "winter"],
  ["Berry Box", "🫐", 105, "food"],
  ["Hypno Lollipop", "🌀", 100, "spooky food"],
  ["Hanging Star", "🌟", 95, "magic winter"],
  ["Sakura Flower", "🌸", 90, "spring"],
  ["Spy Agaric", "🍄", 88, "spooky"],
  ["Witch Hat", "🧙", 85, "spooky magic"],
  ["Evil Eye", "🧿", 82, "spooky magic"],
  ["Love Candle", "💌", 80, "love"],
  ["Joyful Bundle", "🎁", 78, "fun"],
  ["Restless Jar", "🫙", 75, "magic"],
  ["Easter Egg", "🥚", 72, "spring"],
  ["Bunny Muffin", "🥮", 70, "spring food"],
  ["Light Sword", "🗡️", 68, "fun"],
  ["Snoop Dogg", "🐶", 65, "fun"],
  ["Swag Bag", "👜", 62, "fun lux"],
  ["Jelly Bunny", "🐰", 60, "spring food"],
  ["Snow Globe", "🌨️", 58, "winter"],
  ["Sky Stilettos", "👠", 55, "lux love"],
  ["Snow Mittens", "🧤", 52, "winter"],
  ["Santa Hat", "🎅", 50, "winter"],
  ["Ginger Cookie", "🍪", 48, "winter food"],
  ["Winter Wreath", "🎄", 45, "winter"],
  ["Timeless Book", "📖", 42, "magic"],
  ["Jolly Chimp", "🐵", 40, "fun"],
  ["Spiced Wine", "🍷", 38, "winter food"],
  ["Tama Gadget", "📟", 36, "fun"],
  ["Chill Flame", "🔥", 35, "fun"],
  ["Eternal Candle", "🪔", 33, "magic"],
  ["Moon Pendant", "🌙", 32, "magic love"],
  ["Faith Amulet", "📿", 30, "magic"],
  ["Vice Cream", "🍦", 28, "food"],
  ["Jingle Bells", "🛎️", 27, "winter"],
  ["Big Year", "🎆", 26, "winter fun"],
  ["Money Pot", "💸", 25, "fun"],
  ["Snake Box", "📦", 25, "fun"],
  ["Input Key", "🔑", 24, "fun"],
  ["Pet Snake", "🐍", 23, "fun"],
  ["Xmas Stocking", "🧦", 22, "winter"],
  ["Jack-in-the-Box", "🤡", 22, "fun spooky"],
  ["Holiday Drink", "🍹", 21, "winter food"],
  ["Lunar Snake", "🐉", 20, "fun"],
  ["Spring Basket", "🧺", 20, "spring"],
  ["Stellar Rocket", "🚀", 19, "fun"],
  ["Happy Brownie", "🍫", 18, "food"],
  ["Star Notepad", "📒", 18, "fun"],
  ["Lush Bouquet", "💐", 17, "spring love"],
  ["Candy Cane", "🍬", 16, "winter food"],
  ["Jester Hat", "🃏", 16, "fun"],
  ["Party Sparkler", "🎇", 15, "winter fun"],
  ["Clover Pin", "🍀", 14, "spring"],
  ["Pretty Posy", "🌷", 14, "spring"],
  ["Cookie Heart", "🍩", 13, "food love"],
  ["Homemade Cake", "🎂", 13, "food"],
  ["Mousse Cake", "🍰", 12, "food"],
  ["Whip Cupcake", "🧁", 12, "food"],
  ["Fresh Socks", "👟", 11, "fun"],
  ["B-Day Candle", "🕯️", 11, "food fun"],
  ["Ice Cream", "🍨", 10, "food"],
  ["Instant Ramen", "🍜", 9, "food"],
  ["Desk Calendar", "📅", 9, "fun"],
  ["Lol Pop", "🍭", 8, "food"],
];

/* ---------- Редкости и модели ---------- */
const TIERS = {
  common: { name: "Обычная", color: "#9fb0c8", dark: "#121826" },
  uncommon: { name: "Необычная", color: "#4ade80", dark: "#0a1d14" },
  rare: { name: "Редкая", color: "#38bdf8", dark: "#09182b" },
  epic: { name: "Эпическая", color: "#c084fc", dark: "#180a2b" },
  legendary: { name: "Легендарная", color: "#fbbf24", dark: "#261600" },
};
const TIER_ORDER = ["common", "uncommon", "rare", "epic", "legendary"];

// f — CSS-фильтр, который перекрашивает эмодзи; anim — переливающаяся модель
const MODEL_POOL = {
  common: [
    { name: "Классика", hue: 215, f: "" },
    { name: "Мята", hue: 150, f: "hue-rotate(110deg) saturate(.8)" },
    { name: "Карамель", hue: 30, f: "sepia(.6) saturate(1.4)" },
    { name: "Графит", hue: 220, f: "grayscale(1) brightness(.85)" },
    { name: "Лаванда", hue: 265, f: "hue-rotate(230deg) saturate(.7) brightness(1.1)" },
    { name: "Песок", hue: 40, f: "sepia(.8) brightness(1.05)" },
    { name: "Небо", hue: 200, f: "hue-rotate(170deg) saturate(.8)" },
    { name: "Пыльная роза", hue: 340, f: "hue-rotate(300deg) saturate(.6)" },
  ],
  uncommon: [
    { name: "Аква", hue: 185, f: "hue-rotate(150deg) saturate(1.4)" },
    { name: "Вишня", hue: 345, f: "hue-rotate(320deg) saturate(1.6)" },
    { name: "Изумруд", hue: 145, f: "hue-rotate(90deg) saturate(1.6)" },
    { name: "Закат", hue: 20, f: "hue-rotate(-30deg) saturate(1.8)" },
    { name: "Сапфир", hue: 225, f: "hue-rotate(200deg) saturate(1.5)" },
    { name: "Лайм", hue: 90, f: "hue-rotate(60deg) saturate(2)" },
    { name: "Бронза", hue: 28, f: "sepia(1) saturate(2) brightness(.85)" },
    { name: "Индиго", hue: 250, f: "hue-rotate(220deg) saturate(1.8) brightness(.9)" },
  ],
  rare: [
    { name: "Неон", hue: 295, f: "hue-rotate(260deg) saturate(2.5) brightness(1.15)" },
    { name: "Иней", hue: 190, f: "saturate(.4) brightness(1.35) hue-rotate(160deg)" },
    { name: "Лава", hue: 12, f: "hue-rotate(-20deg) saturate(3) contrast(1.2)" },
    { name: "Токсик", hue: 100, f: "hue-rotate(70deg) saturate(3)" },
    { name: "Аврора", hue: 165, f: "hue-rotate(120deg) saturate(2.2) brightness(1.1)" },
    { name: "Сакура", hue: 325, f: "hue-rotate(290deg) saturate(1.8) brightness(1.15)" },
  ],
  epic: [
    { name: "Оникс", hue: 270, f: "grayscale(.85) brightness(.55) contrast(1.5)" },
    { name: "Космос", hue: 260, f: "hue-rotate(230deg) saturate(2.5) brightness(.8) contrast(1.2)" },
    { name: "Призрак", hue: 200, f: "grayscale(1) brightness(1.6) opacity(.85)" },
    { name: "Магма", hue: 15, f: "sepia(1) saturate(5) hue-rotate(-25deg) contrast(1.3)" },
    { name: "Голограмма", hue: 180, f: "hue-rotate(160deg) saturate(2.5) brightness(1.25)" },
  ],
  legendary: [
    { name: "Золото", hue: 45, f: "sepia(1) saturate(4) brightness(1.15) hue-rotate(-5deg)" },
    { name: "Платина", hue: 210, f: "grayscale(1) brightness(1.45) contrast(1.15)" },
    { name: "Радуга", hue: 300, f: "", anim: true },
    { name: "Алмаз", hue: 190, f: "saturate(.3) brightness(1.5) hue-rotate(180deg) contrast(1.1)" },
    { name: "Хамелеон", hue: 120, f: "", anim: true },
  ],
};

/* ================================================================== */
/*  УТИЛИТЫ                                                            */
/* ================================================================== */

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const toCur = (stars, cur) => (cur === "stars" ? stars : stars / RATE);
const toStars = (amt, cur) => (cur === "stars" ? amt : amt * RATE);
const ceilCur = (amt, cur) => (cur === "stars" ? Math.ceil(amt - 1e-9) : Math.ceil(amt * 100 - 1e-9) / 100);
const fmt = (n, cur) =>
  cur === "stars" ? Math.floor(n + 1e-9).toLocaleString("ru-RU") : (Math.floor(n * 100 + 1e-9) / 100).toFixed(2);
const money = (n, cur) => `${fmt(n, cur)} ${CUR_ICON[cur]}`;
const fmtChance = (p) => {
  const pct = p * 100;
  if (pct < 0.001) return "<0.001%";
  return (pct >= 10 ? pct.toFixed(2) : pct >= 1 ? pct.toFixed(2) : pct.toFixed(3)) + "%";
};
const parseAmount = (str, cur) => {
  const n = parseFloat(String(str).replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return 0;
  return cur === "stars" ? Math.floor(n) : Math.floor(n * 100) / 100;
};
const cleanNum = (s) => s.replace(",", ".").replace(/[^\d.]/g, "");
function fakeAddress(seed) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const rnd = mulberry32(hashStr(seed));
  let s = "UQ";
  for (let i = 0; i < 46; i++) s += abc[Math.floor(rnd() * abc.length)];
  return s;
}
const shortAddr = (a) => `${a.slice(0, 6)}…${a.slice(-6)}`;

/* ---------- Построение каталога ---------- */
function shuffleWith(arr, rnd) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function buildModels(id, base) {
  const rnd = mulberry32(hashStr(id));
  const n = 6 + Math.floor(rnd() * 3); // 6–8 моделей
  const plan =
    n === 6 ? ["common", "common", "uncommon", "rare", "epic", "legendary"]
    : n === 7 ? ["common", "common", "uncommon", "uncommon", "rare", "epic", "legendary"]
    : ["common", "common", "uncommon", "uncommon", "rare", "rare", "epic", "legendary"];
  const pools = {
    common: shuffleWith(MODEL_POOL.common.slice(1), rnd),
    uncommon: shuffleWith(MODEL_POOL.uncommon, rnd),
    rare: shuffleWith(MODEL_POOL.rare, rnd),
    epic: shuffleWith(MODEL_POOL.epic, rnd),
    legendary: shuffleWith(MODEL_POOL.legendary, rnd),
  };
  const mults = { common: [1, 1.3], uncommon: [2, 2.6], rare: [4, 5.5] };
  const used = {};
  return plan.map((tier) => {
    const idx = (used[tier] = (used[tier] ?? -1) + 1);
    const src = tier === "common" ? (idx === 0 ? MODEL_POOL.common[0] : pools.common[idx - 1]) : pools[tier][idx];
    const mult = tier === "epic" ? (rnd() < 0.5 ? 7.5 : 9.5) : tier === "legendary" ? (rnd() < 0.5 ? 12 : 15) : mults[tier][Math.min(idx, 1)];
    return { ...src, tier, mult, price: Math.max(1, Math.round(base * mult)) };
  });
}

const GIFTS = GIFT_DATA.map(([name, emoji, base, tags]) => {
  const id = slug(name);
  return { id, name, emoji, base, tags: tags.split(" "), models: buildModels(id, base) };
});
const giftById = Object.fromEntries(GIFTS.map((g) => [g.id, g]));
const getModel = (v) => giftById[v.giftId].models[v.mi];
const ALL_VARIANTS = GIFTS.flatMap((g) => g.models.map((m, mi) => ({ giftId: g.id, mi, price: m.price }))).sort((a, b) => a.price - b.price);
const vKey = (v) => `${v.giftId}:${v.mi}`;

/* ---------- 10 кейсов ---------- */
const CASES_DEF = [
  { id: "piggy", name: "Копилка", tag: "Бюджетный", price: 15, emoji: "🐷", color: ["#94a3b8", "#334155"], tags: null },
  { id: "starter", name: "Стартовый", tag: "Бюджетный", price: 35, emoji: "🎁", color: ["#38bdf8", "#1d4ed8"], tags: null },
  { id: "sweet", name: "Сладкоежка", tag: "Тематический", price: 60, emoji: "🍭", color: ["#fb7185", "#be123c"], tags: ["food"] },
  { id: "party", name: "Тусовка", tag: "Тематический", price: 110, emoji: "🎉", color: ["#facc15", "#a16207"], tags: ["fun"] },
  { id: "newyear", name: "Новогодний", tag: "Тематический", price: 180, emoji: "🎄", color: ["#34d399", "#047857"], tags: ["winter"] },
  { id: "love", name: "Весна и любовь", tag: "Тематический", price: 350, emoji: "💘", color: ["#f472b6", "#9d174d"], tags: ["love", "spring"] },
  { id: "spooky", name: "Хэллоуин", tag: "Редкий", price: 650, emoji: "🎃", color: ["#fb923c", "#7c2d12"], tags: ["spooky"] },
  { id: "magic", name: "Мистика", tag: "Редкий", price: 1200, emoji: "🔮", color: ["#a78bfa", "#5b21b6"], tags: ["magic"] },
  { id: "lux", name: "Люкс", tag: "Элитный", price: 3000, emoji: "⌚", color: ["#fbbf24", "#92400e"], tags: ["lux"] },
  { id: "elite", name: "Durov Elite", tag: "Ультра", price: 12000, emoji: "🧢", color: ["#22d3ee", "#0e7490"], tags: ["top"] },
];
const BAND_LO = 0.12;
const BAND_HI = 30;
const POOL_MAX = 30;

function stratify(list, n) {
  const s = [...list].sort((a, b) => a.price - b.price);
  if (s.length <= n) return s;
  const out = [];
  for (let i = 0; i < n; i++) out.push(s[Math.round((i * (s.length - 1)) / (n - 1))]);
  return [...new Map(out.map((v) => [vKey(v), v])).values()];
}
function buildCases() {
  const pools = CASES_DEF.map((c) => {
    const lo = c.price * BAND_LO, hi = c.price * BAND_HI;
    const inBand = (v) => v.price >= lo && v.price <= hi;
    let cand = ALL_VARIANTS.filter((v) => inBand(v) && (!c.tags || c.tags.some((t) => giftById[v.giftId].tags.includes(t))));
    if (cand.length < 16) {
      const have = new Set(cand.map(vKey));
      cand = [...cand, ...stratify(ALL_VARIANTS.filter((v) => inBand(v) && !have.has(vKey(v))), 16 - cand.length)];
    }
    let pool = stratify(cand, POOL_MAX);
    if (!pool.some((v) => v.price < c.price * 0.6)) {
      pool = [...ALL_VARIANTS.filter((v) => v.price >= lo && v.price < c.price * 0.6).slice(-3), ...pool];
    }
    return pool;
  });
  // каждый подарок должен встречаться хотя бы в одном кейсе
  const covered = new Set(pools.flat().map((v) => v.giftId));
  for (const g of GIFTS) {
    if (covered.has(g.id)) continue;
    let best = -1, bestD = Infinity;
    CASES_DEF.forEach((c, i) => {
      const p = g.models[0].price;
      if (p < c.price * BAND_LO || p > c.price * BAND_HI) return;
      const d = Math.abs(Math.log(p) - Math.log(c.price * 0.8));
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best < 0) continue;
    const c = CASES_DEF[best];
    g.models.forEach((m, mi) => {
      if (m.price <= c.price * BAND_HI && (mi === 0 || m.tier === "rare")) pools[best].push({ giftId: g.id, mi, price: m.price });
    });
    covered.add(g.id);
  }
  return CASES_DEF.map((c, i) => tuneCase(c, pools[i]));
}
/** Веса ∝ price^-a, параметр a подбирается так, чтобы матожидание = price × RTP. */
function tuneCase(c, pool) {
  const items = pool;
  const target = c.price * CASE_RTP;
  const ev = (a) => {
    let s = 0, w = 0;
    for (const it of items) { const wi = Math.pow(it.price, -a); s += wi * it.price; w += wi; }
    return s / w;
  };
  let lo = 0, hi = 12;
  for (let i = 0; i < 70; i++) { const mid = (lo + hi) / 2; if (ev(mid) > target) lo = mid; else hi = mid; }
  const a = (lo + hi) / 2;
  const total = items.reduce((s, it) => s + Math.pow(it.price, -a), 0);
  const drops = items.map((it) => ({ ...it, chance: Math.pow(it.price, -a) / total })).sort((x, y) => y.price - x.price);
  return { ...c, drops, ev: ev(a) };
}
const CASES = buildCases();

function rollFrom(drops) {
  let r = Math.random();
  for (const d of drops) { r -= d.chance; if (r <= 0) return d; }
  return drops[drops.length - 1];
}
const makeItem = (v) => ({ uid: uid(), giftId: v.giftId, mi: v.mi, price: giftById[v.giftId].models[v.mi].price });

/* ---------- Telegram + звук ---------- */
function haptic(type = "light") {
  try {
    const h = window.Telegram?.WebApp?.HapticFeedback;
    if (!h) return;
    if (type === "success" || type === "error" || type === "warning") h.notificationOccurred(type);
    else if (type === "select") h.selectionChanged();
    else h.impactOccurred(type);
  } catch (e) { /* не в Telegram */ }
}

function createSfx(enabledRef) {
  let ctx = null;
  const getCtx = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  const tone = (freq, dur, type = "sine", vol = 0.08, delay = 0, slide = 0) => {
    if (!enabledRef.current) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  };
  const noise = (dur, vol = 0.12) => {
    if (!enabledRef.current) return;
    const c = getCtx();
    if (!c) return;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 900;
    g.gain.value = vol;
    src.buffer = buf;
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    src.start();
  };
  return {
    tick: () => tone(1100, 0.03, "square", 0.025),
    click: () => tone(620, 0.06, "triangle", 0.05),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, "triangle", 0.07, i * 0.08)),
    jackpot: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.35, "triangle", 0.08, i * 0.07)),
    lose: () => { tone(260, 0.3, "sawtooth", 0.05); tone(170, 0.45, "sawtooth", 0.05, 0.14); },
    cash: () => { tone(880, 0.1, "sine", 0.08); tone(1320, 0.18, "sine", 0.08, 0.08); },
    boom: () => { tone(90, 0.6, "sawtooth", 0.1); noise(0.5, 0.15); },
    gem: (k = 0) => tone(520 + k * 55, 0.12, "sine", 0.07),
    takeoff: () => tone(180, 1.2, "sawtooth", 0.035, 0, 420),
    splash: () => noise(0.7, 0.18),
    land: () => { tone(140, 0.15, "square", 0.06); tone(660, 0.2, "triangle", 0.06, 0.15); },
  };
}

function useLatest(v) {
  const r = useRef(v);
  r.current = v;
  return r;
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const s = raw ? JSON.parse(raw) : null;
    if (s?.inventory) s.inventory = s.inventory.filter((i) => giftById[i.giftId]?.models[i.mi]);
    return s;
  } catch (e) {
    return null;
  }
}
const starterInventory = () =>
  [["homemade-cake", 0], ["santa-hat", 2], ["eternal-rose", 0], ["jelly-bunny", 1]].map(([giftId, mi]) => makeItem({ giftId, mi }));

/* ================================================================== */
/*  КОНТЕКСТ И БАЗОВЫЙ UI                                              */
/* ================================================================== */

const AppCtx = createContext(null);
const useApp = () => useContext(AppCtx);
const glass = "rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl";

function Btn({ children, variant = "primary", className = "", ...rest }) {
  const v = {
    primary: "bg-gradient-to-r from-cyan-400 to-blue-500 text-[#04121c] shadow-[0_0_24px_rgba(34,211,238,0.35)]",
    green: "bg-gradient-to-r from-emerald-400 to-teal-400 text-[#03140d] shadow-[0_0_24px_rgba(52,211,153,0.35)]",
    gold: "bg-gradient-to-r from-amber-300 to-orange-500 text-[#1a0d00] shadow-[0_0_24px_rgba(251,191,36,0.4)]",
    pink: "bg-gradient-to-r from-fuchsia-500 to-pink-500 text-white shadow-[0_0_24px_rgba(217,70,239,0.35)]",
    ghost: "border border-white/10 bg-white/[0.06] text-white",
    danger: "bg-gradient-to-r from-rose-500 to-red-600 text-white",
  }[variant];
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${v} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

function Seg({ value, onChange, options, disabled }) {
  return (
    <div className="flex rounded-xl border border-white/10 bg-white/5 p-1 text-xs font-bold">
      {options.map(([id, label]) => (
        <button
          key={id}
          disabled={disabled}
          onClick={() => { onChange(id); haptic("select"); }}
          className={`flex-1 rounded-lg px-2 py-2 transition disabled:opacity-50 ${value === id ? "bg-white/12 bg-white/10 text-white" : "text-white/45"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function GiftEmoji({ v, className = "", style }) {
  const g = giftById[v.giftId];
  const m = getModel(v);
  return (
    <span
      className={`inline-block select-none ${m.anim ? "gd-hue" : ""} ${className}`}
      style={{ filter: m.anim ? undefined : `${m.f} drop-shadow(0 6px 12px hsl(${m.hue} 90% 50% / .45))`, ...style }}
    >
      {g.emoji}
    </span>
  );
}

function GiftCard({ v, cur, chance, selected, onClick, className = "", big = false, hidePrice = false }) {
  const g = giftById[v.giftId];
  const m = getModel(v);
  const t = TIERS[m.tier];
  const top = m.tier === "epic" || m.tier === "legendary";
  return (
    <div
      onClick={onClick}
      className={`relative flex flex-col items-center overflow-hidden rounded-2xl border p-2 text-center transition ${
        onClick ? "cursor-pointer active:scale-[0.96]" : ""
      } ${m.tier !== "common" && m.tier !== "uncommon" ? "gd-shine" : ""} ${className}`}
      style={{
        background: `radial-gradient(120% 90% at 50% 0%, hsl(${m.hue} 70% 40% / .85), ${t.dark} 72%)`,
        borderColor: selected ? "#ffffff" : `${t.color}66`,
        boxShadow: selected ? `0 0 0 2px #fff, 0 0 22px ${t.color}` : top ? `0 0 18px ${t.color}55` : `0 0 10px ${t.color}1f`,
      }}
    >
      <div className="flex w-full items-center justify-between gap-1">
        <span
          className="truncate rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide"
          style={{ background: `${t.color}26`, color: t.color }}
        >
          {m.name}
        </span>
        {chance != null && <span className="shrink-0 text-[9px] font-bold text-white/80">{fmtChance(chance)}</span>}
        {selected && (
          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white text-black">
            <Check size={11} strokeWidth={4} />
          </span>
        )}
      </div>
      <GiftEmoji v={v} className={big ? "gd-float my-5 text-7xl" : "my-2 text-4xl"} />
      <div className={`w-full truncate font-bold ${big ? "text-base" : "text-[11px]"}`}>{g.name}</div>
      {big && <div className="text-xs font-bold" style={{ color: t.color }}>{t.name} · ×{m.mult}</div>}
      {!hidePrice && (
        <div className={`mt-0.5 font-extrabold text-white/85 ${big ? "text-sm" : "text-[11px]"}`}>{money(toCur(v.price, cur), cur)}</div>
      )}
      <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: t.color, opacity: 0.8 }} />
    </div>
  );
}

function Sheet({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div className="gd-fade fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="gd-sheet relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0c0e1a]/95 p-4 pb-8 shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black">{title}</h3>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full bg-white/10" aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function WinModal({ item, title = "Вы выиграли!", onKeep, onSell }) {
  const { cur } = useApp();
  if (!item) return null;
  const t = TIERS[getModel(item).tier];
  return (
    <div className="gd-fade fixed inset-0 z-50 grid place-items-center p-6">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={onKeep} />
      <div className="gd-pop relative w-full max-w-xs">
        <div
          className="gd-rays pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] rounded-full"
          style={{ maskImage: "radial-gradient(circle, black 20%, transparent 65%)", WebkitMaskImage: "radial-gradient(circle, black 20%, transparent 65%)" }}
        />
        <div className="relative text-center">
          <div className="mb-1 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.25em]" style={{ color: t.color }}>
            <Sparkles size={14} /> {t.name} <Sparkles size={14} />
          </div>
          <h2 className="mb-4 text-3xl font-black">{title}</h2>
          <GiftCard v={item} cur={cur} big className="mx-auto w-52 p-4" />
          <div className="mt-5 grid gap-2">
            <Btn variant="green" onClick={onKeep}>
              <Package size={16} /> Забрать в инвентарь
            </Btn>
            <Btn variant="ghost" onClick={onSell}>
              Продать за {money(toCur(item.price, cur), cur)}
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

function BetInput({ value, onChange, disabled, label = "Ставка" }) {
  const { cur, balances } = useApp();
  const num = parseFloat(String(value).replace(",", ".")) || 0;
  const set = (n) => onChange(String(cur === "stars" ? Math.max(0, Math.floor(n)) : Math.max(0, Math.floor(n * 100) / 100)));
  return (
    <div className={`${glass} p-3`}>
      <div className="mb-2 flex items-center justify-between text-xs text-white/50">
        <span>{label}</span>
        <span>Баланс: {money(balances[cur], cur)}</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3">
          <span>{CUR_ICON[cur]}</span>
          <input
            inputMode="decimal"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(cleanNum(e.target.value))}
            className="w-full bg-transparent py-2.5 text-base font-extrabold outline-none disabled:opacity-50"
          />
        </div>
        {[
          ["½", () => set(num / 2)],
          ["×2", () => set(num * 2)],
          ["MAX", () => set(balances[cur])],
        ].map(([l, fn]) => (
          <button
            key={l}
            disabled={disabled}
            onClick={fn}
            className="rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-2.5 text-xs font-extrabold active:scale-95 disabled:opacity-40"
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Empty({ text }) {
  return (
    <div className={`${glass} grid place-items-center gap-2 py-10 text-center text-sm text-white/40`}>
      <Package size={28} className="text-white/20" />
      {text}
    </div>
  );
}

function FakeQR({ text, size = 168 }) {
  const N = 25;
  const cells = useMemo(() => {
    const rnd = mulberry32(hashStr(text));
    const grid = Array.from({ length: N }, () => Array.from({ length: N }, () => rnd() > 0.52));
    const finder = (ox, oy) => {
      for (let y = 0; y < 7; y++)
        for (let x = 0; x < 7; x++) {
          const edge = x === 0 || y === 0 || x === 6 || y === 6;
          const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          grid[oy + y][ox + x] = edge || core;
        }
      for (let i = -1; i <= 7; i++) {
        [[ox + i, oy - 1], [ox + i, oy + 7], [ox - 1, oy + i], [ox + 7, oy + i]].forEach(([x, y]) => {
          if (x >= 0 && y >= 0 && x < N && y < N) grid[y][x] = false;
        });
      }
    };
    finder(0, 0);
    finder(N - 7, 0);
    finder(0, N - 7);
    return grid;
  }, [text]);
  return (
    <svg viewBox={`-2 -2 ${N + 4} ${N + 4}`} width={size} height={size} className="shrink-0 rounded-xl bg-white" shapeRendering="crispEdges">
      {cells.flatMap((row, y) => row.map((on, x) => (on ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#0b0d18" /> : null)))}
    </svg>
  );
}

/* ================================================================== */
/*  ШАПКА + НАВИГАЦИЯ                                                  */
/* ================================================================== */

function Header({ onDeposit, onProfile }) {
  const { cur, setCur, balances, tgUser } = useApp();
  const initial = (tgUser?.first_name || "Гость")[0].toUpperCase();
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07080f]/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-md items-center gap-2 px-3 py-2.5">
        <div className="mr-auto flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-fuchsia-600 shadow-[0_0_20px_rgba(34,211,238,0.45)]">
            <Gift size={18} />
          </div>
          <div className="hidden leading-none min-[400px]:block">
            <div className="text-sm font-black tracking-wide">
              GIFT<span className="text-cyan-300">DROP</span>
            </div>
            <div className="text-[10px] text-white/40">Telegram Gifts</div>
          </div>
        </div>
        <div className="flex items-center rounded-xl border border-white/10 bg-white/5 p-0.5 text-xs font-extrabold">
          {["stars", "ton"].map((c) => (
            <button
              key={c}
              onClick={() => { setCur(c); haptic("select"); }}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 transition ${
                cur === c
                  ? c === "stars"
                    ? "bg-amber-400/20 text-amber-200 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.45)]"
                    : "bg-sky-400/20 text-sky-200 shadow-[inset_0_0_0_1px_rgba(56,189,248,0.45)]"
                  : "text-white/45"
              }`}
            >
              <span>{CUR_ICON[c]}</span>
              {fmt(balances[c], c)}
            </button>
          ))}
        </div>
        <button
          onClick={onDeposit}
          className="flex h-9 items-center gap-1 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 px-2 text-xs font-black text-black shadow-[0_0_16px_rgba(16,185,129,0.5)] active:scale-95"
          aria-label="Пополнить"
        >
          <Plus size={18} strokeWidth={3} />
          <span className="hidden sm:inline">Пополнить</span>
        </button>
        <button
          onClick={onProfile}
          className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-gradient-to-br from-fuchsia-500/40 to-cyan-500/30 text-sm font-black"
          aria-label="Профиль"
        >
          {initial}
        </button>
      </div>
    </header>
  );
}

const TABS = [
  { id: "cases", label: "Кейсы", icon: Package },
  { id: "upgrade", label: "Апгрейд", icon: TrendingUp },
  { id: "avia", label: "Самолёт", icon: Plane },
  { id: "mines", label: "Минер", icon: Bomb },
  { id: "profile", label: "Профиль", icon: User },
];

function BottomNav({ tab, setTab }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#07080f]/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      <div className="mx-auto grid max-w-md grid-cols-5 px-2 py-1.5">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => { setTab(id); haptic("select"); }}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition ${active ? "text-cyan-300" : "text-white/45"}`}
            >
              {active && <span className="absolute -top-1.5 h-0.5 w-8 rounded-full bg-cyan-300 shadow-[0_0_10px_#22d3ee]" />}
              <Icon size={20} strokeWidth={active ? 2.6 : 2} />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* ================================================================== */
/*  КЕЙСЫ                                                              */
/* ================================================================== */

const CARD_W = 104;
const STEP = CARD_W + 8;
const REEL_LEN = 60;
const WIN_IDX = 52;

const makeReel = (c) =>
  Array.from({ length: REEL_LEN }, () => {
    const d = c.drops[Math.floor(Math.random() * c.drops.length)];
    return { giftId: d.giftId, mi: d.mi, price: d.price };
  });

function CasesTab() {
  const { freeCases } = useApp();
  const [openId, setOpenId] = useState(null);
  const c = CASES.find((x) => x.id === openId);
  if (c) return <CaseView c={c} onBack={() => setOpenId(null)} />;
  const totalModels = GIFTS.reduce((s, g) => s + g.models.length, 0);
  return (
    <div className="space-y-4">
      <div className={`${glass} relative overflow-hidden p-4`}>
        <div className="absolute -right-6 -top-6 text-8xl opacity-20">🐸</div>
        <div className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Telegram Gifts</div>
        <h1 className="mt-1 text-2xl font-black leading-tight">
          Открывай кейсы —<br />лови редкие модели
        </h1>
        <div className="mt-1 text-xs text-white/45">
          {GIFTS.length} подарков · {totalModels} моделей · RTP ≈ {Math.round(CASE_RTP * 100)}%
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {TIER_ORDER.map((t) => (
            <span key={t} className="rounded-md px-2 py-0.5 text-[10px] font-extrabold" style={{ background: `${TIERS[t].color}22`, color: TIERS[t].color }}>
              {TIERS[t].name}
            </span>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {CASES.map((cs) => {
          const free = cs.id === FREE_CASE_ID && freeCases > 0;
          const preview = [...cs.drops].slice(0, 5);
          return (
            <button
              key={cs.id}
              onClick={() => { setOpenId(cs.id); haptic("light"); }}
              className="relative overflow-hidden rounded-3xl border border-white/10 p-3 text-left transition active:scale-[0.97]"
              style={{ background: `linear-gradient(160deg, ${cs.color[0]}30, #0b0d18 72%)` }}
            >
              <div className="pointer-events-none absolute -top-12 left-1/2 h-32 w-32 -translate-x-1/2 rounded-full blur-2xl" style={{ background: `${cs.color[0]}55` }} />
              <div className="relative flex items-center justify-between">
                <span className="rounded-md bg-black/30 px-2 py-0.5 text-[10px] font-bold text-white/70">{cs.tag}</span>
                {free && <span className="rounded-md bg-emerald-400 px-2 py-0.5 text-[10px] font-black text-black">FREE ×{freeCases}</span>}
              </div>
              <div className="gd-float relative my-3 text-center text-5xl" style={{ filter: `drop-shadow(0 8px 20px ${cs.color[0]})` }}>
                {cs.emoji}
              </div>
              <div className="relative truncate text-sm font-black">{cs.name}</div>
              <div className="relative mt-1 flex items-center gap-1.5 text-[11px] font-extrabold">
                <span className="text-amber-200">{cs.price.toLocaleString("ru-RU")} ⭐</span>
                <span className="text-white/30">·</span>
                <span className="text-sky-200">{(cs.price / RATE).toFixed(2)} 💎</span>
              </div>
              <div className="relative mt-2 flex -space-x-1.5">
                {preview.map((d) => (
                  <span key={vKey(d)} className="grid h-6 w-6 place-items-center rounded-full border border-white/10 bg-black/50 text-xs">
                    <GiftEmoji v={d} />
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CaseView({ c, onBack }) {
  const { cur, spend, addItems, sellItem, sfx, freeCases, consumeFreeCase, bumpStat } = useApp();
  const wrapRef = useRef(null);
  const stripRef = useRef(null);
  const rafRef = useRef(0);
  const timerRef = useRef(0);
  const pendingRef = useRef(null);
  const [reel, setReel] = useState(() => makeReel(c));
  const [offset, setOffset] = useState(0);
  const [anim, setAnim] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [fast, setFast] = useState(false);
  const [result, setResult] = useState(null);
  const [sortBy, setSortBy] = useState("price");
  const isFree = c.id === FREE_CASE_ID && freeCases > 0;
  const cost = toCur(c.price, cur);
  const duration = fast ? 2200 : 6500;
  const drops = useMemo(
    () => (sortBy === "price" ? c.drops : [...c.drops].sort((a, b) => b.chance - a.chance)),
    [c, sortBy]
  );
  const tierShare = useMemo(() => {
    const s = {};
    c.drops.forEach((d) => { const t = getModel(d).tier; s[t] = (s[t] || 0) + d.chance; });
    return s;
  }, [c]);

  useEffect(() => () => { cancelAnimationFrame(rafRef.current); clearTimeout(timerRef.current); }, []);

  const startTicks = () => {
    let last = -1;
    const loop = () => {
      const el = stripRef.current;
      const wrap = wrapRef.current;
      if (!el || !wrap) return;
      const t = getComputedStyle(el).transform;
      const tx = t && t !== "none" ? new DOMMatrixReadOnly(t).m41 : 0;
      const idx = Math.floor((-tx + wrap.offsetWidth / 2) / STEP);
      if (idx !== last) {
        if (last !== -1) { sfx.tick(); haptic("select"); }
        last = idx;
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const finish = () => {
    const win = pendingRef.current;
    if (!win) return;
    pendingRef.current = null;
    cancelAnimationFrame(rafRef.current);
    clearTimeout(timerRef.current);
    setSpinning(false);
    setResult(win);
    const tier = getModel(win).tier;
    if (tier === "epic" || tier === "legendary" || tier === "rare") sfx.jackpot();
    else sfx.win();
    haptic("success");
  };

  const open = () => {
    if (spinning) return;
    if (isFree) consumeFreeCase();
    else if (!spend(cost, cur)) return;
    sfx.click();
    const win = makeItem(rollFrom(c.drops));
    addItems([win]); // предмет сразу в инвентаре — не потеряется при уходе со страницы
    bumpStat("opened");
    pendingRef.current = win;
    const r = makeReel(c);
    r[WIN_IDX] = win;
    setResult(null);
    setAnim(false);
    setOffset(0);
    setReel(r);
    setSpinning(true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const w = wrapRef.current?.offsetWidth || 340;
        const jitter = (Math.random() - 0.5) * CARD_W * 0.8;
        setAnim(true);
        setOffset(-(WIN_IDX * STEP + CARD_W / 2 - w / 2 + jitter));
        startTicks();
        timerRef.current = setTimeout(finish, duration + 400);
      })
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onBack} disabled={spinning} className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 disabled:opacity-30" aria-label="Назад">
          <ChevronLeft size={18} />
        </button>
        <div>
          <div className="text-lg font-black leading-none">{c.emoji} {c.name}</div>
          <div className="mt-0.5 text-xs text-white/45">
            {c.price.toLocaleString("ru-RU")} ⭐ · {(c.price / RATE).toFixed(2)} TON · RTP {((c.ev / c.price) * 100).toFixed(1)}%
          </div>
        </div>
      </div>

      <div ref={wrapRef} className="relative overflow-hidden rounded-3xl border border-white/10 bg-black/40 py-4">
        <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(60% 80% at 50% 50%, ${c.color[0]}22, transparent)` }} />
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-14 bg-gradient-to-r from-[#07080f] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-14 bg-gradient-to-l from-[#07080f] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-[3px] -translate-x-1/2 rounded-full bg-gradient-to-b from-cyan-300 via-white to-cyan-300 shadow-[0_0_14px_#22d3ee]" />
        <div className="pointer-events-none absolute left-1/2 top-0 z-20 h-0 w-0 -translate-x-1/2 border-x-[8px] border-t-[10px] border-x-transparent border-t-cyan-300" />
        <div className="pointer-events-none absolute bottom-0 left-1/2 z-20 h-0 w-0 -translate-x-1/2 border-x-[8px] border-b-[10px] border-x-transparent border-b-cyan-300" />
        <div
          ref={stripRef}
          onTransitionEnd={(e) => { if (e.target === stripRef.current && e.propertyName === "transform") finish(); }}
          className="relative flex gap-2"
          style={{
            transform: `translate3d(${offset}px,0,0)`,
            transition: anim ? `transform ${duration}ms cubic-bezier(0.08, 0.62, 0.1, 1)` : "none",
            willChange: "transform",
          }}
        >
          {reel.map((v, i) => <GiftCard key={i} v={v} cur={cur} className="w-[104px] shrink-0" />)}
        </div>
      </div>

      <div className="flex gap-2">
        <Btn variant={isFree ? "green" : "primary"} className="flex-1 py-3.5 text-base" onClick={open} disabled={spinning}>
          {spinning ? <><Loader2 size={18} className="animate-spin" /> Крутим…</>
            : isFree ? <><Gift size={18} /> Открыть бесплатно</>
            : <>Открыть за {money(cost, cur)}</>}
        </Btn>
        <button
          onClick={() => setFast((f) => !f)}
          disabled={spinning}
          className={`grid w-14 place-items-center rounded-xl border text-xs font-bold transition ${
            fast ? "border-amber-300/50 bg-amber-400/15 text-amber-200" : "border-white/10 bg-white/5 text-white/50"
          }`}
          aria-label="Быстрое открытие"
          title="Быстрое открытие"
        >
          <Zap size={18} />
        </button>
      </div>

      <div className={`${glass} grid grid-cols-5 gap-1 p-2 text-center`}>
        {TIER_ORDER.map((t) => (
          <div key={t}>
            <div className="text-[9px] font-bold uppercase" style={{ color: TIERS[t].color }}>{TIERS[t].name}</div>
            <div className="text-xs font-black">{tierShare[t] ? fmtChance(tierShare[t]) : "—"}</div>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-black">Содержимое кейса <span className="text-white/40">({c.drops.length})</span></h3>
          <div className="flex rounded-lg border border-white/10 bg-white/5 p-0.5 text-[11px] font-bold">
            {[["price", "Цена"], ["chance", "Шанс"]].map(([id, l]) => (
              <button key={id} onClick={() => setSortBy(id)} className={`rounded-md px-2 py-1 ${sortBy === id ? "bg-white/10" : "text-white/45"}`}>{l}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {drops.map((d) => <GiftCard key={vKey(d)} v={d} cur={cur} chance={d.chance} />)}
        </div>
      </div>

      <WinModal item={result} onKeep={() => setResult(null)} onSell={() => { sellItem(result.uid); setResult(null); }} />
    </div>
  );
}

/* ================================================================== */
/*  АПГРЕЙД                                                            */
/* ================================================================== */

function UpgradeWheel({ chance, rot, spinning, onEnd, status }) {
  const R = 86;
  const C = 2 * Math.PI * R;
  const color = status === "win" ? "#34d399" : status === "lose" ? "#f43f5e" : "#22d3ee";
  return (
    <div className={`relative mx-auto h-56 w-56 ${status === "lose" ? "gd-shake" : ""}`}>
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full -rotate-90">
        <defs>
          <linearGradient id="gdUpg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="16" />
        <circle
          cx="100" cy="100" r={R} fill="none" stroke="url(#gdUpg)" strokeWidth="16"
          strokeDasharray={`${(C * chance) / 100} ${C}`}
          style={{ transition: "stroke-dasharray .4s ease", filter: `drop-shadow(0 0 6px ${color})` }}
        />
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * Math.PI * 2;
          const r1 = 70, r2 = i % 5 === 0 ? 64 : 67;
          return <line key={i} x1={100 + r1 * Math.cos(a)} y1={100 + r1 * Math.sin(a)} x2={100 + r2 * Math.cos(a)} y2={100 + r2 * Math.sin(a)} stroke="rgba(255,255,255,0.18)" strokeWidth="1" />;
        })}
      </svg>
      <div
        className="absolute inset-0"
        style={{ transform: `rotate(${rot}deg)`, transition: spinning ? "transform 5s cubic-bezier(0.12, 0.72, 0.1, 1)" : "none" }}
        onTransitionEnd={onEnd}
      >
        <div className="absolute left-1/2 top-[4px] h-[104px] w-[4px] -translate-x-1/2 rounded-full bg-gradient-to-b from-white to-white/0 shadow-[0_0_10px_white]" />
        <div className="absolute left-1/2 top-0 h-0 w-0 -translate-x-1/2 border-x-[7px] border-t-[12px] border-x-transparent border-t-white" />
      </div>
      <div className="absolute inset-[42px] grid place-items-center rounded-full border border-white/10 bg-[#0b0d18]/95 text-center shadow-inner">
        <div>
          <div className="text-3xl font-black tabular-nums" style={{ color }}>
            {status === "win" ? "WIN" : status === "lose" ? "LOSE" : `${chance.toFixed(2)}%`}
          </div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-white/40">{status ? "результат" : "шанс успеха"}</div>
        </div>
      </div>
    </div>
  );
}

function TargetPicker({ open, onClose, onPick }) {
  const { cur } = useApp();
  const [q, setQ] = useState("");
  const [gid, setGid] = useState(null);
  useEffect(() => { if (!open) { setGid(null); setQ(""); } }, [open]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return GIFTS.filter((g) => !s || g.name.toLowerCase().includes(s)).sort((a, b) => b.base - a.base);
  }, [q]);
  const g = gid ? giftById[gid] : null;
  return (
    <Sheet open={open} onClose={onClose} title={g ? `${g.emoji} ${g.name}` : "Выбор цели"}>
      {g ? (
        <div className="space-y-3">
          <button onClick={() => setGid(null)} className="flex items-center gap-1 text-xs font-bold text-white/50"><ChevronLeft size={14} /> Все подарки</button>
          <div className="text-xs text-white/45">Выберите модель — {g.models.length} шт.</div>
          <div className="grid grid-cols-3 gap-2">
            {g.models.map((m, mi) => {
              const v = { giftId: g.id, mi, price: m.price };
              return <GiftCard key={mi} v={v} cur={cur} onClick={() => { onPick(v); onClose(); }} />;
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3">
            <Search size={16} className="text-white/40" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск подарка…" className="w-full bg-transparent py-2.5 text-sm font-bold outline-none placeholder:text-white/25" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {list.map((gg) => (
              <button key={gg.id} onClick={() => setGid(gg.id)} className={`${glass} flex flex-col items-center gap-1 p-2 active:scale-[0.97]`}>
                <span className="text-3xl">{gg.emoji}</span>
                <span className="w-full truncate text-[11px] font-bold">{gg.name}</span>
                <span className="text-[10px] text-white/45">от {money(toCur(gg.models[0].price, cur), cur)}</span>
              </button>
            ))}
          </div>
          {!list.length && <Empty text="Ничего не найдено" />}
        </div>
      )}
    </Sheet>
  );
}

const MULT_QUICK = [1.5, 2, 3, 5, 10, 20, 50];
const CHANCE_QUICK = [1, 5, 10, 25, 50, 75, 80];

function UpgradeTab() {
  const { inventory, cur, balances, spend, credit, removeItems, addItems, sellItem, sfx, toast, bumpStat } = useApp();
  const [betMode, setBetMode] = useState("items");
  const [targetMode, setTargetMode] = useState("gift");
  const [sel, setSel] = useState([]);
  const [betAmt, setBetAmt] = useState(String(DEFAULT_BET[cur]));
  const [target, setTarget] = useState(null);
  const [mult, setMult] = useState(2);
  const [picker, setPicker] = useState(false);
  const [rot, setRot] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [frozen, setFrozen] = useState(null);
  const [status, setStatus] = useState(null);
  const [won, setWon] = useState(null);
  const pending = useRef(null);
  const timerRef = useRef(0);

  useEffect(() => () => clearTimeout(timerRef.current), []);
  useEffect(() => { setSel((s) => s.filter((id) => inventory.some((i) => i.uid === id))); }, [inventory]);
  useEffect(() => { if (!spinning) setBetAmt(String(DEFAULT_BET[cur])); }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const selItems = inventory.filter((i) => sel.includes(i.uid));
  const itemsSum = selItems.reduce((s, i) => s + i.price, 0);
  const amt = parseAmount(betAmt, cur);
  const betStars = betMode === "items" ? itemsSum : toStars(amt, cur);
  const rawChance =
    targetMode === "gift"
      ? target && betStars > 0 ? (betStars / target.price) * UPGRADE_EDGE * 100 : 0
      : (UPGRADE_EDGE / mult) * 100;
  const chance = Math.min(MAX_CHANCE, rawChance);
  const over = targetMode === "gift" && rawChance > MAX_CHANCE;
  // сколько реально спишем с баланса (при перелимите — только сумма на 80%)
  const capAmt = targetMode === "gift" && target ? ceilCur(toCur((target.price * MAX_CHANCE) / (100 * UPGRADE_EDGE), cur), cur) : Infinity;
  const spendAmt = betMode === "balance" ? Math.min(amt, capAmt) : 0;
  const payoutStars = targetMode === "gift" ? target?.price || 0 : betMode === "items" ? itemsSum * mult : toStars(spendAmt, cur) * mult;

  const sliderLocked = betMode === "items" && targetMode === "gift";
  const view = frozen || { chance, betMode, targetMode, items: selItems, betStars, target, mult, payoutStars };

  let blocker = null;
  if (betMode === "items" && !selItems.length) blocker = "Выберите до 6 подарков";
  else if (betMode === "balance" && amt < MIN_BET[cur]) blocker = `Минимальная ставка ${money(MIN_BET[cur], cur)}`;
  else if (betMode === "balance" && spendAmt > balances[cur] + 1e-9) blocker = "Недостаточно средств";
  else if (targetMode === "gift" && !target) blocker = "Выберите цель";
  else if (chance < MIN_CHANCE) blocker = "Шанс меньше 1% — увеличьте ставку";

  const setChance = (c) => {
    if (spinning) return;
    const cc = clamp(c, MIN_CHANCE, MAX_CHANCE);
    setStatus(null);
    if (targetMode === "mult") {
      setMult(Math.round(((UPGRADE_EDGE * 100) / cc) * 100) / 100);
    } else if (betMode === "balance" && target) {
      setBetAmt(String(ceilCur(toCur((target.price * cc) / (100 * UPGRADE_EDGE), cur), cur)));
    }
  };

  const toggle = (id) => {
    if (spinning) return;
    setStatus(null);
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 6 ? s : [...s, id]));
    haptic("select");
  };

  const finish = () => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    clearTimeout(timerRef.current);
    setSpinning(false);
    setStatus(p.success ? "win" : "lose");
    if (p.success) {
      sfx.jackpot();
      haptic("success");
      if (p.item) { addItems([p.item]); setWon(p.item); }
      else { credit(p.payout, p.cur); toast(`Апгрейд успешен: +${money(p.payout, p.cur)}`, "success"); }
    } else {
      sfx.lose();
      haptic("error");
      toast("Апгрейд не удался", "error");
    }
    setFrozen(null);
  };

  const spin = () => {
    if (spinning || blocker) return;
    if (betMode === "balance") { if (!spend(spendAmt, cur)) return; }
    else removeItems(selItems.map((i) => i.uid));
    const c = chance;
    const r = Math.random() * 100;
    const success = r < c;
    let item = null, payout = 0;
    if (success) {
      if (targetMode === "gift") item = makeItem(target);
      else payout = toCur(payoutStars, cur);
    }
    pending.current = { success, item, payout, cur };
    setFrozen({ ...view, chance: c, betStars: betMode === "items" ? itemsSum : toStars(spendAmt, cur) });
    if (betMode === "items") setSel([]);
    bumpStat("upgrades");
    setStatus(null);
    sfx.click();
    const base = Math.ceil(rot / 360) * 360;
    setRot(base + 360 * 5 + r * 3.6);
    setSpinning(true);
    timerRef.current = setTimeout(finish, 5400);
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-2xl font-black">Апгрейд</h1>
        <p className="text-xs text-white/45">Ставка подарками или с баланса · цель — подарок или умножение · шанс 1–80%</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="mb-1 text-[10px] font-bold uppercase text-white/40">Ставка</div>
          <Seg value={betMode} onChange={(v) => { setBetMode(v); setStatus(null); }} disabled={spinning} options={[["items", "🎁 Подарки"], ["balance", `${CUR_ICON[cur]} Баланс`]]} />
        </div>
        <div>
          <div className="mb-1 text-[10px] font-bold uppercase text-white/40">Цель</div>
          <Seg value={targetMode} onChange={(v) => { setTargetMode(v); setStatus(null); }} disabled={spinning} options={[["gift", "🎯 Подарок"], ["mult", "✖️ Множитель"]]} />
        </div>
      </div>

      <div className={`${glass} p-3`}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="rounded-xl border border-dashed border-white/15 bg-black/20 p-2 text-center">
            <div className="text-[10px] font-bold uppercase text-white/40">Ставите</div>
            <div className="my-1 flex min-h-[36px] flex-wrap items-center justify-center gap-0.5 text-2xl">
              {view.betMode === "items"
                ? view.items.length ? view.items.map((i) => <GiftEmoji key={i.uid} v={i} />) : <span className="text-white/20">?</span>
                : <span>{CUR_ICON[cur]}</span>}
            </div>
            <div className="text-xs font-extrabold">{money(toCur(view.betStars, cur), cur)}</div>
          </div>
          <TrendingUp className="text-cyan-300" size={20} />
          <button
            disabled={spinning || view.targetMode !== "gift"}
            onClick={() => setPicker(true)}
            className="rounded-xl border border-dashed border-white/15 bg-black/20 p-2 text-center"
          >
            <div className="text-[10px] font-bold uppercase text-white/40">Цель</div>
            <div className="my-1 flex min-h-[36px] items-center justify-center text-3xl">
              {view.targetMode === "mult"
                ? <span className="text-2xl font-black text-fuchsia-300">x{view.mult}</span>
                : view.target ? <GiftEmoji v={view.target} /> : <span className="text-2xl text-white/25">+</span>}
            </div>
            <div className="truncate text-xs font-extrabold">
              {view.targetMode === "mult"
                ? money(toCur(view.payoutStars, cur), cur)
                : view.target ? `${getModel(view.target).name} · ${money(toCur(view.target.price, cur), cur)}` : "выбрать"}
            </div>
          </button>
        </div>

        <div className="my-4">
          <UpgradeWheel chance={view.chance} rot={rot} spinning={spinning} status={status} onEnd={(e) => { if (e.propertyName === "transform") finish(); }} />
        </div>

        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="text-white/50">Шанс успеха</span>
          <span className="font-black text-cyan-300">{chance.toFixed(2)}%</span>
        </div>
        <input
          type="range" min={MIN_CHANCE} max={MAX_CHANCE} step={0.5}
          value={clamp(chance || MIN_CHANCE, MIN_CHANCE, MAX_CHANCE)}
          disabled={spinning || sliderLocked}
          onChange={(e) => setChance(+e.target.value)}
          className="gd-range-cyan w-full disabled:opacity-40"
        />
        <div className="mt-2 flex gap-1">
          {CHANCE_QUICK.map((c) => (
            <button key={c} disabled={spinning || sliderLocked} onClick={() => setChance(c)}
              className="flex-1 rounded-lg border border-white/10 bg-white/[0.05] py-1.5 text-[11px] font-extrabold disabled:opacity-30">
              {c}%
            </button>
          ))}
        </div>
        {sliderLocked && <p className="mt-2 text-[11px] text-white/40">Шанс считается из стоимости выбранных подарков. Ползунок работает при ставке с баланса или цели «Множитель».</p>}
        {over && (
          <p className="mt-2 rounded-lg bg-amber-400/10 px-2 py-1.5 text-[11px] text-amber-200">
            Ставка больше нужной — шанс ограничен {MAX_CHANCE}%.
            {betMode === "balance" ? ` Спишется только ${money(spendAmt, cur)}.` : " Лишняя стоимость подарков не вернётся — выберите цель дороже."}
          </p>
        )}

        <Btn variant="pink" className="mt-3 w-full py-3.5 text-base" onClick={spin} disabled={spinning || !!blocker}>
          {spinning ? <><Loader2 size={18} className="animate-spin" /> Крутим…</> : blocker || <><Sparkles size={18} /> Апгрейд · {chance.toFixed(2)}%</>}
        </Btn>
      </div>

      {targetMode === "mult" && (
        <div className={`${glass} p-3`}>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-white/50">Умножение</span>
            <span className="font-black text-fuchsia-300">x{mult} → {money(toCur(payoutStars, cur), cur)}</span>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {MULT_QUICK.map((m) => (
              <button key={m} disabled={spinning} onClick={() => { setMult(m); setStatus(null); }}
                className={`rounded-lg border py-2 text-[11px] font-extrabold ${mult === m ? "border-fuchsia-400/60 bg-fuchsia-500/20" : "border-white/10 bg-white/[0.05]"}`}>
                x{m}
              </button>
            ))}
          </div>
        </div>
      )}

      {betMode === "balance" ? (
        <BetInput value={betAmt} onChange={(v) => { setBetAmt(v); setStatus(null); }} disabled={spinning} label="Ставка с баланса" />
      ) : inventory.length ? (
        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold">Мои подарки ({inventory.length})</span>
            <span className="text-white/45">выбрано {sel.length}/6 · {money(toCur(itemsSum, cur), cur)}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[...inventory].sort((a, b) => b.price - a.price).map((i) => (
              <GiftCard key={i.uid} v={i} cur={cur} selected={sel.includes(i.uid)} onClick={() => toggle(i.uid)} />
            ))}
          </div>
        </div>
      ) : (
        <Empty text="Инвентарь пуст — откройте кейс или ставьте с баланса" />
      )}

      <TargetPicker open={picker} onClose={() => setPicker(false)} onPick={(v) => { setTarget(v); setStatus(null); }} />
      <WinModal item={won} title="Апгрейд успешен!" onKeep={() => setWon(null)} onSell={() => { sellItem(won.uid); setWon(null); }} />
    </div>
  );
}

/* ================================================================== */
/*  САМОЛЁТ — ПОСАДКА НА АВИАНОСЕЦ                                     */
/* ================================================================== */

const AV = { W: 360, H: 230, SEA: 182, START: [46, 156], DECK_Y: 152, SHIP_X0: 234, SHIP_X1: 322 };
const LAND_P = 0.47; // общий шанс посадки
const AV_XMIN = 1.2;
const AV_XMAX = 20;
const AV_RTP = 0.95;
// Иксы посадки: усечённое распределение Парето на [1.2; 20]. Показатель k подбирается под RTP.
const truncMean = (k) => {
  const r = AV_XMIN / AV_XMAX;
  return ((AV_XMIN * k) / (k - 1)) * (1 - Math.pow(r, k - 1)) / (1 - Math.pow(r, k));
};
const AV_K = (() => {
  const target = AV_RTP / LAND_P;
  let lo = 1.01, hi = 12;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (truncMean(m) > target) lo = m; else hi = m; }
  return (lo + hi) / 2;
})();
const AV_R = Math.pow(AV_XMIN / AV_XMAX, AV_K);
const sampleLandX = () => {
  const x = AV_XMIN / Math.pow(1 - Math.random() * (1 - AV_R), 1 / AV_K);
  return Math.min(AV_XMAX, Math.max(AV_XMIN, Math.floor(x * 100) / 100));
};
const pLandAtLeast = (x) => (x <= AV_XMIN ? LAND_P : (LAND_P * (Math.pow(AV_XMIN / x, AV_K) - AV_R)) / (1 - AV_R));

function rollFlight() {
  if (Math.random() < LAND_P) return { type: "land", x: sampleLandX() };
  if (Math.random() < 0.55) {
    return { type: "under", x: Math.max(1.02, Math.floor(sampleLandX() * (0.45 + Math.random() * 0.45) * 100) / 100) };
  }
  const raw = (AV_XMIN / Math.pow(1 - Math.random(), 1 / AV_K)) * (1.1 + Math.random() * 0.8);
  return { type: "over", x: Math.min(AV_XMAX, Math.floor(raw * 100) / 100) };
}
function flightPath(f) {
  const [sx, sy] = AV.START;
  const lx = Math.log(f.x) / Math.log(AV_XMAX);
  let ex, ey, apex;
  if (f.type === "land") { ex = 250 + Math.random() * 46; ey = AV.DECK_Y; apex = 112 - lx * 90; }
  else if (f.type === "under") { ex = 105 + lx * 95 + Math.random() * 20; ey = AV.SEA + 4; apex = 118 - lx * 80; }
  else { ex = 430; ey = AV.SEA + 4; apex = 16 + (1 - lx) * 36; }
  const hgt = Math.max(28, Math.min(sy, ey) - apex);
  const dur = 2300 + 3200 * lx + (f.type === "over" ? 500 : 0);
  return { sx, sy, ex, ey, hgt, dur };
}
const posAt = (P, p) => [P.sx + (P.ex - P.sx) * p, P.sy + (P.ey - P.sy) * p - 4 * P.hgt * p * (1 - p)];
const angleAt = (P, p) => (Math.atan2(P.ey - P.sy - 4 * P.hgt * (1 - 2 * p), P.ex - P.sx) * 180) / Math.PI;

function AviaScene({ flight, p, phase }) {
  const P = flight?.P;
  const [x, y] = P ? posAt(P, Math.min(1, p)) : AV.START;
  const ang = P ? (phase === "result" && flight.f.type === "land" ? 0 : angleAt(P, Math.min(1, p))) : -8;
  const m = flight ? Math.pow(flight.f.x, Math.min(1, p)) : 1;
  const done = phase === "result";
  const splashX = flight ? Math.min(AV.W - 10, flight.P.ex) : 0;
  const inWater = done && flight && flight.f.type !== "land";
  const trail = P ? Array.from({ length: 24 }, (_, i) => posAt(P, (Math.min(1, p) * i) / 23)) : [];
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10" style={{ aspectRatio: `${AV.W}/${AV.H}` }}>
      <svg viewBox={`0 0 ${AV.W} ${AV.H}`} className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="avSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0b1030" />
            <stop offset="70%" stopColor="#1b2a5c" />
            <stop offset="100%" stopColor="#2d3f7a" />
          </linearGradient>
          <linearGradient id="avSea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0e4d78" />
            <stop offset="100%" stopColor="#041427" />
          </linearGradient>
          <linearGradient id="avTrail" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity=".9" />
          </linearGradient>
        </defs>
        <rect width={AV.W} height={AV.H} fill="url(#avSky)" />
        {Array.from({ length: 26 }, (_, i) => (
          <circle key={i} cx={(i * 137) % AV.W} cy={(i * 61) % 120} r={i % 4 === 0 ? 1.1 : 0.6} fill="#fff" opacity={0.25 + (i % 3) * 0.15} />
        ))}
        <circle cx="300" cy="40" r="14" fill="#fef3c7" opacity=".85" />
        <rect y={AV.SEA} width={AV.W} height={AV.H - AV.SEA} fill="url(#avSea)" />
        <g className="gd-waves">
          <path
            d={`M-40 ${AV.SEA} ${Array.from({ length: 12 }, (_, i) => `q 10 -4 20 0 q 10 4 20 0`).join(" ")}`}
            fill="none" stroke="#38bdf8" strokeOpacity=".5" strokeWidth="1.5"
          />
        </g>

        {/* стартовая площадка */}
        <rect x="0" y="160" width="64" height="22" rx="2" fill="#1f2937" />
        <rect x="0" y="158" width="64" height="4" fill="#64748b" />
        {[8, 22, 36, 50].map((lx) => <circle key={lx} cx={lx} cy="160" r="1.6" fill="#22d3ee" className="gd-blink" />)}

        {/* авианосец */}
        <path d={`M${AV.SHIP_X0 - 6} ${AV.DECK_Y + 4} L${AV.SHIP_X1 + 8} ${AV.DECK_Y + 4} L${AV.SHIP_X1 - 6} ${AV.SEA + 6} L${AV.SHIP_X0 + 8} ${AV.SEA + 6} Z`} fill="#334155" />
        <rect x={AV.SHIP_X0 - 6} y={AV.DECK_Y} width={AV.SHIP_X1 - AV.SHIP_X0 + 14} height="5" fill="#64748b" />
        <line x1={AV.SHIP_X0} x2={AV.SHIP_X1 - 22} y1={AV.DECK_Y + 2.5} y2={AV.DECK_Y + 2.5} stroke="#facc15" strokeWidth="1" strokeDasharray="5 4" />
        <rect x={AV.SHIP_X1 - 18} y={AV.DECK_Y - 24} width="12" height="24" fill="#475569" />
        <rect x={AV.SHIP_X1 - 16} y={AV.DECK_Y - 20} width="8" height="3" fill="#93c5fd" />
        <line x1={AV.SHIP_X1 - 12} x2={AV.SHIP_X1 - 12} y1={AV.DECK_Y - 24} y2={AV.DECK_Y - 34} stroke="#94a3b8" />
        <circle cx={AV.SHIP_X1 - 12} cy={AV.DECK_Y - 34} r="1.8" fill="#f43f5e" className="gd-blink" />

        {/* след */}
        {trail.length > 1 && (
          <polyline points={trail.map((t) => t.join(",")).join(" ")} fill="none" stroke="url(#avTrail)" strokeWidth="2" strokeDasharray="3 3" />
        )}

        {/* самолётик */}
        {!(inWater && p >= 1) && (
          <g transform={`translate(${x} ${y}) rotate(${ang})`}>
            <path d="M14 0 L-12 -9 L-6 0 L-12 9 Z" fill="#e0f2fe" stroke="#22d3ee" strokeWidth="1" style={{ filter: "drop-shadow(0 0 6px #22d3ee)" }} />
            <path d="M14 0 L-6 0 L-9 5 Z" fill="#7dd3fc" />
          </g>
        )}

        {/* брызги */}
        {inWater && (
          <g transform={`translate(${splashX} ${AV.SEA})`}>
            <circle r="8" fill="none" stroke="#bae6fd" strokeWidth="2" className="gd-splash" />
            <circle r="14" fill="none" stroke="#7dd3fc" strokeWidth="1.5" className="gd-splash" style={{ animationDelay: ".15s" }} />
            <path d="M-6 0 L-3 -12 L0 -2 L3 -14 L6 0" fill="#e0f2fe" opacity=".8" />
          </g>
        )}
      </svg>

      {/* множитель над самолётом */}
      {flight && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-md bg-black/50 px-1.5 py-0.5 text-[11px] font-black tabular-nums text-white"
          style={{ left: `${(clamp(x, 20, AV.W - 20) / AV.W) * 100}%`, top: `${(clamp(y - 26, 4, AV.H - 20) / AV.H) * 100}%` }}
        >
          x{m.toFixed(2)}
        </div>
      )}
      {!flight && (
        <div className="pointer-events-none absolute inset-x-0 top-6 text-center text-xs font-bold uppercase tracking-[0.2em] text-white/50">
          Посадите самолётик на авианосец
        </div>
      )}
      {done && flight && (
        <div className="gd-pop pointer-events-none absolute inset-x-0 top-5 text-center">
          {flight.f.type === "land" ? (
            <>
              <div className="text-4xl font-black text-emerald-300 drop-shadow-[0_0_18px_rgba(52,211,153,0.8)]">x{flight.f.x.toFixed(2)}</div>
              <div className="text-xs font-extrabold uppercase tracking-widest text-emerald-200">Посадка!</div>
            </>
          ) : (
            <>
              <div className="text-3xl font-black text-rose-400 drop-shadow-[0_0_18px_rgba(244,63,94,0.8)]">
                {flight.f.type === "under" ? "Недолёт" : "Перелёт"}
              </div>
              <div className="text-xs font-bold text-rose-200">
                {flight.f.type === "under" ? "не хватило высоты — упал до корабля" : flight.f.x >= AV_XMAX ? "обрыв на x20.00 — пролетел мимо палубы" : "пролетел мимо палубы"}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function AviaTab() {
  const app = useApp();
  const { cur, spend, sfx, toast } = app;
  const appRef = useLatest(app);
  const [betVal, setBetVal] = useState(String(DEFAULT_BET[cur]));
  const [phase, setPhase] = useState("idle"); // idle | flying | result
  const [flight, setFlight] = useState(null);
  const [p, setP] = useState(0);
  const [history, setHistory] = useState(() =>
    Array.from({ length: 10 }, () => { const f = rollFlight(); return { type: f.type, x: f.x, id: Math.random() }; })
  );
  const rafRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);
  useEffect(() => { if (phase !== "flying") setBetVal(String(DEFAULT_BET[cur])); }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const odds = useMemo(() => [2, 5, 10, 15].map((x) => [x, pLandAtLeast(x)]), []);

  const launch = () => {
    if (phase === "flying") return;
    const amt = parseAmount(betVal, cur);
    if (amt < MIN_BET[cur]) { toast(`Минимальная ставка ${money(MIN_BET[cur], cur)}`, "error"); return; }
    if (!spend(amt, cur)) return;
    app.bumpStat("games");
    const f = rollFlight();
    const P = flightPath(f);
    const fl = { f, P, bet: amt, cur };
    setFlight(fl);
    setP(0);
    setPhase("flying");
    sfx.takeoff();
    haptic("medium");
    const t0 = performance.now();
    const loop = (now) => {
      const prog = Math.min(1, (now - t0) / P.dur);
      setP(prog);
      if (prog < 1) { rafRef.current = requestAnimationFrame(loop); return; }
      setPhase("result");
      const a = appRef.current;
      if (f.type === "land") {
        const win = fl.bet * f.x;
        a.credit(win, fl.cur);
        a.sfx.land();
        setTimeout(() => a.sfx.win(), 180);
        haptic("success");
        a.toast(`Посадка x${f.x.toFixed(2)} · +${money(win, fl.cur)}`, "success");
      } else {
        a.sfx.splash();
        haptic("error");
      }
      setHistory((h) => [{ type: f.type, x: f.x, id: Math.random() }, ...h].slice(0, 20));
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const amt = parseAmount(betVal, cur);
  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-black">Самолётик</h1>
          <p className="text-xs text-white/45">Посадка на авианосец · максимум x{AV_XMAX.toFixed(2)}</p>
        </div>
        <span className="flex items-center gap-1 text-xs text-white/40"><History size={14} /> История</span>
      </div>

      <div className="gd-scroll flex gap-1.5 overflow-x-auto">
        {history.map((h) => (
          <span key={h.id} className={`shrink-0 rounded-lg px-2 py-1 text-xs font-extrabold tabular-nums ${
            h.type === "land" ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
          }`}>
            {h.type === "land" ? `x${h.x.toFixed(2)}` : h.type === "under" ? "Недолёт" : "Перелёт"}
          </span>
        ))}
      </div>

      <AviaScene flight={flight} p={p} phase={phase} />

      <div className={`${glass} grid grid-cols-5 gap-1 p-2 text-center`}>
        <div>
          <div className="text-[9px] font-bold uppercase text-white/40">Посадка</div>
          <div className="text-xs font-black text-emerald-300">{Math.round(LAND_P * 100)}%</div>
        </div>
        {odds.map(([x, pr]) => (
          <div key={x}>
            <div className="text-[9px] font-bold uppercase text-white/40">x{x}+</div>
            <div className="text-xs font-black">{fmtChance(pr)}</div>
          </div>
        ))}
      </div>

      <BetInput value={betVal} onChange={setBetVal} disabled={phase === "flying"} />

      <Btn variant="primary" className="w-full py-4 text-base" onClick={launch} disabled={phase === "flying"}>
        {phase === "flying"
          ? <><Loader2 size={18} className="animate-spin" /> В полёте…</>
          : <><Plane size={18} /> Запустить · {money(amt, cur)}</>}
      </Btn>
      <p className="text-center text-[11px] text-white/35">
        Без кнопки «Забрать»: выигрыш = ставка × икс в момент посадки на палубу. Недолёт или перелёт — ставка сгорает.
      </p>
    </div>
  );
}

/* ================================================================== */
/*  МИНЕР                                                              */
/* ================================================================== */

const multFor = (k, bombs) => {
  if (k <= 0) return 1;
  let m = 1;
  for (let i = 0; i < k; i++) m *= (25 - i) / (25 - bombs - i);
  return Math.floor(m * 0.97 * 100) / 100;
};

function MinesTab() {
  const { cur, spend, credit, sfx, toast, bumpStat } = useApp();
  const [bombs, setBombs] = useState(3);
  const [betVal, setBetVal] = useState(String(DEFAULT_BET[cur]));
  const [game, setGame] = useState(null);
  useEffect(() => { if (!game || game.status !== "playing") setBetVal(String(DEFAULT_BET[cur])); }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const playing = game?.status === "playing";
  const b = game?.bombs ?? bombs;
  const picks = game?.picks ?? 0;
  const curMult = multFor(picks, b);
  const nextMult = multFor(picks + 1, b);

  const start = () => {
    const amt = parseAmount(betVal, cur);
    if (amt < MIN_BET[cur]) { toast(`Минимальная ставка ${money(MIN_BET[cur], cur)}`, "error"); return; }
    if (!spend(amt, cur)) return;
    const idx = Array.from({ length: 25 }, (_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const mines = Array(25).fill(false);
    idx.slice(0, bombs).forEach((i) => { mines[i] = true; });
    setGame({ mines, revealed: Array(25).fill(false), amount: amt, cur, bombs, picks: 0, status: "playing", win: 0 });
    bumpStat("games");
    sfx.click();
    haptic("light");
  };

  const cashout = (g = game) => {
    if (!g || g.status !== "playing" || g.picks === 0) return;
    const m = multFor(g.picks, g.bombs);
    const win = g.amount * m;
    credit(win, g.cur);
    setGame({ ...g, status: "won", win });
    sfx.cash();
    haptic("success");
    toast(`Выигрыш x${m.toFixed(2)} · +${money(win, g.cur)}`, "success");
  };

  const open = (i) => {
    if (!game || game.status !== "playing" || game.revealed[i]) return;
    const revealed = [...game.revealed];
    revealed[i] = true;
    if (game.mines[i]) {
      setGame({ ...game, revealed, status: "lost" });
      sfx.boom();
      haptic("error");
      return;
    }
    const g = { ...game, revealed, picks: game.picks + 1 };
    sfx.gem(g.picks);
    haptic("light");
    if (g.picks === 25 - g.bombs) cashout(g);
    else setGame(g);
  };

  const randomCell = () => {
    if (!playing) return;
    const free = game.revealed.map((r, i) => (r ? -1 : i)).filter((i) => i >= 0);
    open(free[Math.floor(Math.random() * free.length)]);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-black">Минер</h1>
        <div className="text-right text-xs text-white/45">
          {playing ? <>Потенциал: <b className="text-emerald-300">{money(game.amount * curMult, game.cur)}</b></> : "Поле 5×5"}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Множитель", `x${curMult.toFixed(2)}`, "text-cyan-300"],
          ["Следующий", picks < 25 - b ? `x${nextMult.toFixed(2)}` : "—", "text-fuchsia-300"],
          ["Мин / Открыто", `${b} / ${picks}`, "text-white"],
        ].map(([l, v, c]) => (
          <div key={l} className={`${glass} py-2`}>
            <div className="text-[10px] font-bold uppercase text-white/40">{l}</div>
            <div className={`text-base font-black tabular-nums ${c}`}>{v}</div>
          </div>
        ))}
      </div>

      <div className={`${glass} p-3 ${game?.status === "lost" ? "gd-shake" : ""}`}>
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 25 }, (_, i) => {
            const rev = game?.revealed[i];
            const isMine = game?.mines[i];
            const over = game && game.status !== "playing";
            let cls = "border-white/10 bg-white/[0.06]";
            let content = null;
            if (rev && !isMine) {
              cls = "border-emerald-300/50 bg-gradient-to-br from-emerald-400/40 to-cyan-500/30 shadow-[0_0_16px_rgba(52,211,153,0.45)]";
              content = <span className="gd-pop">💎</span>;
            } else if (rev && isMine) {
              cls = "border-rose-400/60 bg-gradient-to-br from-rose-500/60 to-red-700/50 shadow-[0_0_20px_rgba(244,63,94,0.7)]";
              content = <span className="gd-pop">💥</span>;
            } else if (over) {
              content = <span className="opacity-35">{isMine ? "💣" : "💎"}</span>;
            }
            return (
              <button
                key={i}
                onClick={() => open(i)}
                disabled={!playing || rev}
                className={`grid aspect-square place-items-center rounded-xl border text-2xl transition ${cls} ${playing && !rev ? "hover:bg-white/10 active:scale-90" : ""}`}
              >
                {content}
              </button>
            );
          })}
        </div>
      </div>

      <div className="gd-scroll flex gap-1.5 overflow-x-auto">
        {Array.from({ length: Math.min(25 - b, 15) }, (_, k) => k + 1).map((k) => (
          <span key={k} className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-extrabold tabular-nums ${
            k === picks ? "bg-cyan-400 text-black" : k < picks ? "bg-cyan-400/20 text-cyan-200" : "bg-white/5 text-white/45"
          }`}>
            x{multFor(k, b).toFixed(2)}
          </span>
        ))}
      </div>

      <BetInput value={betVal} onChange={setBetVal} disabled={playing} />

      <div className={`${glass} p-3`}>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="text-white/50">Количество мин</span>
          <span className="font-black text-rose-300">💣 {bombs}</span>
        </div>
        <input type="range" min={3} max={20} value={bombs} disabled={playing} onChange={(e) => setBombs(+e.target.value)} className="gd-range w-full disabled:opacity-40" />
        <div className="mt-2 flex gap-1.5">
          {[3, 5, 10, 15, 20].map((n) => (
            <button key={n} disabled={playing} onClick={() => setBombs(n)}
              className={`flex-1 rounded-lg border py-1.5 text-xs font-extrabold disabled:opacity-40 ${bombs === n ? "border-rose-400/50 bg-rose-500/20 text-rose-200" : "border-white/10 bg-white/[0.05]"}`}>
              {n}
            </button>
          ))}
        </div>
      </div>

      {playing ? (
        <div className="flex gap-2">
          <Btn variant="gold" className="flex-1 py-4 text-base" onClick={() => cashout()} disabled={picks === 0}>
            {picks === 0 ? "Откройте ячейку" : `Забрать ${money(game.amount * curMult, game.cur)}`}
          </Btn>
          <Btn variant="ghost" className="px-3" onClick={randomCell} aria-label="Случайная ячейка" title="Случайная ячейка">
            <Shuffle size={18} />
          </Btn>
        </div>
      ) : (
        <Btn variant="green" className="w-full py-4 text-base" onClick={start}>
          {game ? <><RotateCcw size={16} /> Играть снова</> : "Начать игру"}
        </Btn>
      )}
    </div>
  );
}

/* ================================================================== */
/*  ПРОФИЛЬ / ИНВЕНТАРЬ                                                */
/* ================================================================== */

function ItemSheet({ item, onClose }) {
  const { cur, sellItem, removeItems, toast, sfx } = useApp();
  const [step, setStep] = useState("info");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setStep("info"); setUsername(""); setBusy(false); }, [item?.uid]);
  if (!item) return null;
  const g = giftById[item.giftId];
  const m = getModel(item);
  const t = TIERS[m.tier];
  const clean = username.trim().replace(/^@/, "");
  const valid = /^[a-zA-Z](?!.*__)[a-zA-Z0-9_]{3,30}[a-zA-Z0-9]$/.test(clean);

  const withdraw = () => {
    if (!valid || busy) return;
    setBusy(true);
    // Продакшен: запрос на бэкенд → бот передаёт уникальный подарок пользователю.
    setTimeout(() => {
      removeItems([item.uid], { withdraw: true });
      sfx.cash();
      haptic("success");
      toast(`${g.emoji} ${g.name} отправлен @${clean}`, "success");
      setBusy(false);
      onClose();
    }, 1400);
  };

  return (
    <Sheet open={!!item} onClose={onClose} title={step === "info" ? g.name : "Вывод в Telegram"}>
      {step === "info" ? (
        <div className="space-y-4">
          <GiftCard v={item} cur={cur} big className="mx-auto w-48 p-4" />
          <div className={`${glass} divide-y divide-white/5 text-sm`}>
            {[
              ["Модель", <span key="m" style={{ color: t.color }} className="font-extrabold">{m.name}</span>],
              ["Редкость", <span key="t" style={{ color: t.color }} className="font-extrabold">{t.name} · ×{m.mult}</span>],
              ["Цена в Stars", `${item.price.toLocaleString("ru-RU")} ⭐`],
              ["Цена в TON", `${(item.price / RATE).toFixed(2)} 💎`],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between px-3 py-2.5">
                <span className="text-white/50">{k}</span>
                <span className="font-bold">{v}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Btn variant="gold" onClick={() => { sellItem(item.uid); onClose(); }}>Продать за {money(toCur(item.price, cur), cur)}</Btn>
            <Btn variant="primary" onClick={() => setStep("withdraw")}><Send size={16} /> Вывести</Btn>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`${glass} flex items-center gap-3 p-3`}>
            <GiftEmoji v={item} className="text-4xl" />
            <div>
              <div className="font-black">{g.name}</div>
              <div className="text-xs" style={{ color: t.color }}>{m.name} · {t.name}</div>
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs text-white/50">Получатель (Telegram username)</span>
            <div className="flex items-center rounded-xl border border-white/10 bg-black/30 px-3">
              <span className="text-white/40">@</span>
              <input
                value={clean}
                onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                placeholder="username"
                className="w-full bg-transparent py-3 font-bold outline-none placeholder:text-white/25"
              />
            </div>
            {clean && !valid && <span className="mt-1 block text-xs text-rose-300">5–32 символа: латиница, цифры, «_»; начинается с буквы, без «__» и «_» в конце</span>}
          </label>
          <div className="flex gap-2 rounded-xl border border-sky-400/20 bg-sky-400/10 p-3 text-xs text-sky-100/80">
            <Info size={16} className="shrink-0" /> Подарок будет отправлен ботом на указанный аккаунт. Это демо — отправка имитируется.
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Btn variant="ghost" onClick={() => setStep("info")}><ChevronLeft size={16} /></Btn>
            <Btn variant="primary" onClick={withdraw} disabled={!valid || busy}>
              {busy ? <><Loader2 size={16} className="animate-spin" /> Отправляем…</> : <><Send size={16} /> Отправить подарок</>}
            </Btn>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function ProfileTab() {
  const { inventory, cur, sellAll, stats, sound, setSound, tgUser, resetAll, setCur } = useApp();
  const [sort, setSort] = useState("price");
  const [activeUid, setActiveUid] = useState(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const total = inventory.reduce((s, i) => s + i.price, 0);
  const sorted = useMemo(() => {
    const arr = [...inventory];
    if (sort === "price") arr.sort((a, b) => b.price - a.price);
    else if (sort === "rarity") arr.sort((a, b) => TIER_ORDER.indexOf(getModel(b).tier) - TIER_ORDER.indexOf(getModel(a).tier) || b.price - a.price);
    else if (sort === "name") arr.sort((a, b) => giftById[a.giftId].name.localeCompare(giftById[b.giftId].name));
    return arr; // "new" — порядок инвентаря (новые сверху)
  }, [inventory, sort]);
  const active = inventory.find((i) => i.uid === activeUid) || null;
  const name = tgUser ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ") : "Гость";
  const handle = tgUser?.username ? `@${tgUser.username}` : "@guest";

  useEffect(() => { if (confirmAll) { const t = setTimeout(() => setConfirmAll(false), 3500); return () => clearTimeout(t); } }, [confirmAll]);
  useEffect(() => { if (confirmReset) { const t = setTimeout(() => setConfirmReset(false), 3500); return () => clearTimeout(t); } }, [confirmReset]);

  return (
    <div className="space-y-4">
      <div className={`${glass} relative overflow-hidden p-4`}>
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-fuchsia-500/25 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-cyan-400 text-2xl font-black shadow-[0_0_24px_rgba(217,70,239,0.45)]">
            {name[0].toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-black">{name}</div>
            <div className="text-xs text-white/45">{handle}{tgUser?.id ? ` · ID ${tgUser.id}` : ""}</div>
          </div>
          <button onClick={() => setSound(!sound)} className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5" aria-label="Звук" title="Звук">
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} className="text-white/40" />}
          </button>
        </div>
        <div className="relative mt-4 grid grid-cols-4 gap-2 text-center">
          {[["Кейсов", stats.opened], ["Апгрейдов", stats.upgrades], ["Игр", stats.games], ["Выводов", stats.withdrawn || 0]].map(([l, v]) => (
            <div key={l} className="rounded-xl bg-black/25 py-2">
              <div className="text-lg font-black">{v}</div>
              <div className="text-[9px] font-bold uppercase text-white/40">{l}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-black"><Trophy size={18} className="text-amber-300" /> Инвентарь</h2>
          <div className="text-xs text-white/45">{inventory.length} шт · {money(toCur(total, cur), cur)}</div>
        </div>
      </div>
      <div className="flex rounded-lg border border-white/10 bg-white/5 p-0.5 text-[11px] font-bold">
        {[["price", "Дороже"], ["rarity", "Редкость"], ["new", "Новые"], ["name", "А–Я"]].map(([id, l]) => (
          <button key={id} onClick={() => setSort(id)} className={`flex-1 rounded-md px-2 py-1.5 ${sort === id ? "bg-white/10" : "text-white/45"}`}>{l}</button>
        ))}
      </div>

      {inventory.length > 0 && (
        <Btn variant={confirmAll ? "danger" : "ghost"} className="w-full" onClick={() => { if (confirmAll) { sellAll(); setConfirmAll(false); } else setConfirmAll(true); }}>
          {confirmAll ? `Точно продать ${inventory.length} шт за ${money(toCur(total, cur), cur)}?` : `Продать всё за ${money(toCur(total, cur), cur)}`}
        </Btn>
      )}

      {sorted.length ? (
        <div className="grid grid-cols-3 gap-2">
          {sorted.map((i) => <GiftCard key={i.uid} v={i} cur={cur} onClick={() => setActiveUid(i.uid)} />)}
        </div>
      ) : (
        <Empty text="Здесь появятся ваши подарки" />
      )}

      <div className={`${glass} divide-y divide-white/5 text-sm`}>
        <div className="flex items-center justify-between px-3 py-3">
          <span className="text-white/60">Основная валюта</span>
          <div className="flex rounded-lg border border-white/10 bg-black/20 p-0.5 text-xs font-bold">
            {["stars", "ton"].map((c) => (
              <button key={c} onClick={() => setCur(c)} className={`rounded-md px-2.5 py-1 ${cur === c ? "bg-white/10" : "text-white/45"}`}>
                {c === "stars" ? "⭐ Stars" : "💎 TON"}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between px-3 py-3">
          <span className="text-white/60">Звук</span>
          <button onClick={() => setSound(!sound)} className={`relative h-6 w-11 rounded-full transition ${sound ? "bg-cyan-400" : "bg-white/15"}`} aria-label="Переключить звук">
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${sound ? "left-[22px]" : "left-0.5"}`} />
          </button>
        </div>
        <div className="flex items-center justify-between px-3 py-3">
          <span className="text-white/60">Курс</span>
          <span className="font-bold">1 TON = {RATE} ⭐</span>
        </div>
        <button
          onClick={() => { if (confirmReset) { resetAll(); setConfirmReset(false); } else setConfirmReset(true); }}
          className="flex w-full items-center justify-between px-3 py-3 text-left text-rose-300"
        >
          <span>{confirmReset ? "Нажмите ещё раз — всё будет сброшено" : "Сбросить демо-аккаунт"}</span>
          <RotateCcw size={16} />
        </button>
      </div>

      <ItemSheet item={active} onClose={() => setActiveUid(null)} />
    </div>
  );
}

/* ================================================================== */
/*  ПОПОЛНЕНИЕ + ПРОМОКОДЫ                                             */
/* ================================================================== */

const STAR_PACKS = [
  { s: 100, bonus: 0 }, { s: 250, bonus: 0 }, { s: 500, bonus: 5 },
  { s: 1000, bonus: 10 }, { s: 2500, bonus: 15 }, { s: 5000, bonus: 20 },
];
const WALLETS = [
  { id: "tonkeeper", name: "Tonkeeper", emoji: "🔷" },
  { id: "tgwallet", name: "Wallet в Telegram", emoji: "👛" },
  { id: "mytonwallet", name: "MyTonWallet", emoji: "💠" },
  { id: "tonhub", name: "Tonhub", emoji: "🟦" },
];

function DepositSheet({ open, onClose }) {
  const { credit, redeemPromo, toast, sfx, tgUser } = useApp();
  const [method, setMethod] = useState("stars");
  const [pack, setPack] = useState(500);
  const [busy, setBusy] = useState(false);
  const [wallet, setWallet] = useState(null);
  const [picker, setPicker] = useState(false);
  const [token, setToken] = useState("TON");
  const [amount, setAmount] = useState("5");
  const [copied, setCopied] = useState(false);
  const [promo, setPromo] = useState("");
  const [promoMsg, setPromoMsg] = useState(null);
  const depositAddr = useMemo(() => fakeAddress("giftdrop-treasury"), []);
  const memo = useMemo(() => `GD${tgUser?.id ?? (hashStr(String(Date.now())) % 900000) + 100000}`, [tgUser?.id]);

  useEffect(() => { if (!open) { setPromoMsg(null); setPicker(false); } }, [open]);

  const payStars = () => {
    const p = STAR_PACKS.find((x) => x.s === pack);
    const total = Math.floor(p.s * (1 + p.bonus / 100));
    setBusy(true);
    // Продакшен: бэкенд → createInvoiceLink(XTR) → Telegram.WebApp.openInvoice(link, status => ...)
    setTimeout(() => {
      credit(total, "stars");
      setBusy(false);
      sfx.win();
      haptic("success");
      toast(`Оплата прошла: +${total.toLocaleString("ru-RU")} ⭐`, "success");
    }, 1100);
  };

  const connect = (w) => {
    setPicker(false);
    setBusy(true);
    setTimeout(() => {
      setWallet({ ...w, address: fakeAddress(w.id + Date.now()) });
      setBusy(false);
      haptic("success");
      toast(`${w.name} подключён`, "success");
    }, 900);
  };

  const amt = parseFloat(String(amount).replace(",", ".")) || 0;
  const minAmt = token === "TON" ? 0.1 : 1;
  const tonValue = token === "TON" ? amt : amt / USDT_PER_TON;

  const sendCrypto = () => {
    if (amt < minAmt) { toast(`Минимум ${minAmt} ${token}`, "error"); return; }
    setBusy(true);
    setTimeout(() => {
      credit(tonValue, "ton");
      setBusy(false);
      sfx.win();
      haptic("success");
      toast(`Транзакция подтверждена: +${tonValue.toFixed(2)} TON`, "success");
    }, 1600);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(depositAddr); } catch (e) { /* буфер недоступен */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const applyPromo = () => {
    const r = redeemPromo(promo);
    setPromoMsg(r);
    if (r.ok) setPromo("");
  };

  return (
    <Sheet open={open} onClose={onClose} title="Пополнение баланса">
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-sm font-bold">
        {[["stars", "⭐ Telegram Stars"], ["crypto", "💎 TON / USDT"]].map(([id, l]) => (
          <button key={id} onClick={() => setMethod(id)} className={`rounded-lg py-2 transition ${method === id ? "bg-white/10" : "text-white/45"}`}>{l}</button>
        ))}
      </div>

      {method === "stars" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {STAR_PACKS.map((p) => (
              <button key={p.s} onClick={() => setPack(p.s)}
                className={`relative rounded-2xl border p-3 text-center transition ${pack === p.s ? "border-amber-300/60 bg-amber-400/15 shadow-[0_0_18px_rgba(251,191,36,0.25)]" : "border-white/10 bg-white/[0.04]"}`}>
                {p.bonus > 0 && <span className="absolute -top-2 right-1 rounded-md bg-emerald-400 px-1.5 text-[9px] font-black text-black">+{p.bonus}%</span>}
                <div className="text-xl">⭐</div>
                <div className="font-black">{p.s.toLocaleString("ru-RU")}</div>
              </button>
            ))}
          </div>
          <Btn variant="gold" className="w-full py-3.5" onClick={payStars} disabled={busy}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Ожидаем оплату…</> : <>Оплатить {pack.toLocaleString("ru-RU")} ⭐</>}
          </Btn>
          <p className="text-center text-[11px] text-white/35">Оплата через встроенный счёт Telegram Stars (демо)</p>
        </div>
      ) : (
        <div className="space-y-3">
          {!wallet ? (
            picker ? (
              <div className="space-y-2">
                {WALLETS.map((w) => (
                  <button key={w.id} onClick={() => connect(w)} className={`${glass} flex w-full items-center gap-3 p-3 text-left active:scale-[0.98]`}>
                    <span className="text-2xl">{w.emoji}</span>
                    <span className="flex-1 font-bold">{w.name}</span>
                    <ChevronLeft size={16} className="rotate-180 text-white/40" />
                  </button>
                ))}
                <button onClick={() => setPicker(false)} className="w-full py-2 text-xs text-white/40">Отмена</button>
              </div>
            ) : (
              <Btn variant="primary" className="w-full py-3.5" onClick={() => setPicker(true)} disabled={busy}>
                {busy ? <><Loader2 size={16} className="animate-spin" /> Подключение…</> : <><Wallet size={16} /> Подключить TON Connect</>}
              </Btn>
            )
          ) : (
            <div className={`${glass} flex items-center gap-3 p-3`}>
              <span className="text-2xl">{wallet.emoji}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">{wallet.name}</div>
                <div className="truncate font-mono text-xs text-white/45">{shortAddr(wallet.address)}</div>
              </div>
              <button onClick={() => setWallet(null)} className="text-xs text-rose-300">Отключить</button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-sm font-bold">
            {["TON", "USDT"].map((t) => (
              <button key={t} onClick={() => { setToken(t); setAmount(t === "TON" ? "5" : "25"); }} className={`rounded-lg py-1.5 ${token === t ? "bg-white/10" : "text-white/45"}`}>
                {t === "TON" ? "💎 TON" : "💵 USDT (сеть TON)"}
              </button>
            ))}
          </div>

          <div className={`${glass} p-3`}>
            <div className="mb-2 flex justify-between text-xs text-white/50">
              <span>Сумма</span>
              <span>≈ {tonValue.toFixed(2)} TON · {Math.floor(tonValue * RATE).toLocaleString("ru-RU")} ⭐</span>
            </div>
            <div className="flex items-center gap-2">
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(cleanNum(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-lg font-black outline-none" />
              <span className="font-bold text-white/60">{token}</span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {(token === "TON" ? [1, 5, 10, 20] : [10, 25, 50, 100]).map((v) => (
                <button key={v} onClick={() => setAmount(String(v))} className="flex-1 rounded-lg border border-white/10 bg-white/[0.05] py-1.5 text-xs font-bold">{v}</button>
              ))}
            </div>
          </div>

          <div className={`${glass} flex items-center gap-3 p-3`}>
            <FakeQR text={`ton://transfer/${depositAddr}?amount=${amt}&text=${memo}`} size={104} />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="text-[10px] font-bold uppercase text-white/40">Адрес депозита</div>
                <button onClick={copy} className="flex w-full items-center gap-1 text-left font-mono text-xs">
                  <span className="truncate">{shortAddr(depositAddr)}</span>
                  {copied ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} className="text-white/40" />}
                </button>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-white/40">Комментарий (обязательно)</div>
                <div className="font-mono text-xs text-amber-200">{memo}</div>
              </div>
            </div>
          </div>

          <Btn variant="primary" className="w-full py-3.5" onClick={sendCrypto} disabled={!wallet || busy}>
            {busy && wallet ? <><Loader2 size={16} className="animate-spin" /> Ждём подтверждения…</> : wallet ? <>Отправить {amt || 0} {token}</> : "Сначала подключите кошелёк"}
          </Btn>
        </div>
      )}

      <div className="my-5 flex items-center gap-3 text-[11px] font-bold uppercase tracking-widest text-white/25">
        <span className="h-px flex-1 bg-white/10" /> промокод <span className="h-px flex-1 bg-white/10" />
      </div>
      <div className="flex gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3">
          <Ticket size={16} className="text-fuchsia-300" />
          <input
            value={promo}
            onChange={(e) => { setPromo(e.target.value.toUpperCase()); setPromoMsg(null); }}
            onKeyDown={(e) => e.key === "Enter" && applyPromo()}
            placeholder="Введите промокод"
            className="w-full bg-transparent py-3 font-bold uppercase outline-none placeholder:normal-case placeholder:text-white/25"
          />
        </div>
        <Btn variant="pink" onClick={applyPromo}>OK</Btn>
      </div>
      {promoMsg && (
        <div className={`gd-pop mt-2 rounded-xl px-3 py-2 text-sm font-semibold ${promoMsg.ok ? "bg-emerald-500/15 text-emerald-200" : "bg-rose-500/15 text-rose-200"}`}>
          {promoMsg.ok ? "✓ " : "✕ "}{promoMsg.msg}
        </div>
      )}
      <p className="mt-2 text-center text-[11px] text-white/30">Демо-коды: START · TONVIP · GIFT</p>
    </Sheet>
  );
}

/* ================================================================== */
/*  ГЛОБАЛЬНЫЕ СТИЛИ                                                   */
/* ================================================================== */

const GLOBAL_CSS = `
@keyframes gdFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
.gd-float{animation:gdFloat 3.2s ease-in-out infinite}
.gd-shine::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.22) 48%,transparent 60%);transform:translateX(-130%);animation:gdShine 3.4s ease-in-out infinite}
@keyframes gdShine{0%{transform:translateX(-130%)}55%,100%{transform:translateX(130%)}}
@keyframes gdHue{0%{filter:hue-rotate(0deg) saturate(2) drop-shadow(0 0 10px #f0f)}50%{filter:hue-rotate(180deg) saturate(2) drop-shadow(0 0 14px #0ff)}100%{filter:hue-rotate(360deg) saturate(2) drop-shadow(0 0 10px #f0f)}}
.gd-hue{animation:gdHue 3s linear infinite}
.gd-float.gd-hue{animation:gdHue 3s linear infinite,gdFloat 3.2s ease-in-out infinite}
@keyframes gdPop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}
.gd-pop{animation:gdPop .45s cubic-bezier(.2,.9,.3,1.3) both}
@keyframes gdShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-5px)}80%{transform:translateX(5px)}}
.gd-shake{animation:gdShake .45s}
@keyframes gdSpin{from{transform:translate(-50%,-50%) rotate(0deg)}to{transform:translate(-50%,-50%) rotate(360deg)}}
.gd-rays{background:repeating-conic-gradient(rgba(255,255,255,.08) 0 9deg,transparent 9deg 18deg);animation:gdSpin 14s linear infinite}
@keyframes gdUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
.gd-sheet{animation:gdUp .32s cubic-bezier(.2,.8,.2,1)}
@keyframes gdFadeIn{from{opacity:0}to{opacity:1}}
.gd-fade{animation:gdFadeIn .2s ease}
@keyframes gdWaves{from{transform:translateX(0)}to{transform:translateX(40px)}}
.gd-waves{animation:gdWaves 2.4s linear infinite}
@keyframes gdBlink{0%,100%{opacity:1}50%{opacity:.2}}
.gd-blink{animation:gdBlink 1.2s infinite}
@keyframes gdSplash{from{transform:scale(.3);opacity:1}to{transform:scale(2.4);opacity:0}}
.gd-splash{transform-box:fill-box;transform-origin:center;animation:gdSplash 1s ease-out infinite}
.gd-scroll{scrollbar-width:none}.gd-scroll::-webkit-scrollbar{display:none}
.gd-range{accent-color:#f43f5e}
.gd-range-cyan{accent-color:#22d3ee}
*{-webkit-tap-highlight-color:transparent}
`;

/* ================================================================== */
/*  ПРИЛОЖЕНИЕ                                                         */
/* ================================================================== */

const DEFAULT_STATS = { opened: 0, upgrades: 0, games: 0, withdrawn: 0 };

export default function GiftDropApp() {
  const [saved] = useState(loadState);
  const [tab, setTab] = useState("cases");
  const [cur, setCur] = useState(saved?.cur || "stars");
  const [balances, setBalances] = useState(saved?.balances || DEFAULT_BALANCES);
  const [inventory, setInventory] = useState(() => saved?.inventory || starterInventory());
  const [usedPromos, setUsedPromos] = useState(saved?.usedPromos || []);
  const [freeCases, setFreeCases] = useState(saved?.freeCases || 0);
  const [stats, setStats] = useState({ ...DEFAULT_STATS, ...(saved?.stats || {}) });
  const [sound, setSound] = useState(saved?.sound ?? true);
  const [depositOpen, setDepositOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const soundRef = useLatest(sound);
  const balRef = useLatest(balances);
  const invRef = useLatest(inventory);
  const curRef = useLatest(cur);
  const usedRef = useLatest(usedPromos);
  const sfx = useMemo(() => createSfx(soundRef), [soundRef]);
  const tgUser = typeof window !== "undefined" ? window.Telegram?.WebApp?.initDataUnsafe?.user || null : null;

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.("#07080f");
      tg.setBackgroundColor?.("#07080f");
    } catch (e) { /* старые клиенты */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ cur, balances, inventory, usedPromos, freeCases, stats, sound }));
    } catch (e) { /* storage недоступен */ }
  }, [cur, balances, inventory, usedPromos, freeCases, stats, sound]);

  const toast = useCallback((text, type = "info") => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
  }, []);

  const spend = useCallback((amt, c) => {
    if (!(amt > 0)) return false;
    if (balRef.current[c] + 1e-9 < amt) {
      toast("Недостаточно средств — пополните баланс", "error");
      haptic("error");
      return false;
    }
    balRef.current = { ...balRef.current, [c]: balRef.current[c] - amt };
    setBalances((b) => ({ ...b, [c]: c === "stars" ? Math.round(b.stars - amt) : Math.round((b.ton - amt) * 1e4) / 1e4 }));
    return true;
  }, [balRef, toast]);

  const credit = useCallback((amt, c) => {
    if (!(amt > 0)) return;
    const add = c === "stars" ? Math.floor(amt + 1e-9) : Math.floor(amt * 1e4 + 1e-9) / 1e4;
    balRef.current = { ...balRef.current, [c]: balRef.current[c] + add };
    setBalances((b) => ({ ...b, [c]: c === "stars" ? b.stars + add : Math.round((b.ton + add) * 1e4) / 1e4 }));
  }, [balRef]);

  const addItems = useCallback((items) => {
    invRef.current = [...items, ...invRef.current];
    setInventory((inv) => [...items, ...inv]);
  }, [invRef]);

  const bumpStat = useCallback((k) => setStats((s) => ({ ...s, [k]: (s[k] || 0) + 1 })), []);

  const removeItems = useCallback((uids) => {
    invRef.current = invRef.current.filter((i) => !uids.includes(i.uid));
    setInventory((inv) => inv.filter((i) => !uids.includes(i.uid)));
  }, [invRef]);

  const withdrawItem = useCallback((uids) => { removeItems(uids); bumpStat("withdrawn"); }, [removeItems, bumpStat]);

  const sellItem = useCallback((id) => {
    const it = invRef.current.find((i) => i.uid === id);
    if (!it) return false;
    const c = curRef.current;
    const v = toCur(it.price, c);
    removeItems([id]);
    credit(v, c);
    sfx.cash();
    haptic("light");
    toast(`Продано: ${giftById[it.giftId].name} · +${money(v, c)}`, "success");
    return true;
  }, [invRef, curRef, removeItems, credit, sfx, toast]);

  const sellAll = useCallback(() => {
    const items = invRef.current;
    if (!items.length) return;
    const c = curRef.current;
    const total = toCur(items.reduce((s, i) => s + i.price, 0), c);
    removeItems(items.map((i) => i.uid));
    credit(total, c);
    sfx.cash();
    haptic("success");
    toast(`Продано ${items.length} шт · +${money(total, c)}`, "success");
  }, [invRef, curRef, removeItems, credit, sfx, toast]);

  const consumeFreeCase = useCallback(() => setFreeCases((f) => Math.max(0, f - 1)), []);

  const redeemPromo = useCallback((raw) => {
    const code = String(raw || "").trim().toUpperCase();
    if (!code) return { ok: false, msg: "Введите промокод" };
    const p = PROMOS[code];
    if (!p) { haptic("error"); sfx.lose(); return { ok: false, msg: "Промокод не найден или истёк" }; }
    if (usedRef.current.includes(code)) { haptic("warning"); return { ok: false, msg: "Этот промокод уже активирован" }; }
    usedRef.current = [...usedRef.current, code];
    setUsedPromos((u) => [...u, code]);
    if (p.stars) credit(p.stars, "stars");
    if (p.ton) credit(p.ton, "ton");
    if (p.freeCase) setFreeCases((f) => f + p.freeCase);
    sfx.win();
    haptic("success");
    toast(`Промокод ${code}: ${p.label}`, "success");
    return { ok: true, msg: `Промокод активирован: ${p.label}` };
  }, [usedRef, credit, sfx, toast]);

  const resetAll = useCallback(() => {
    setBalances(DEFAULT_BALANCES);
    balRef.current = DEFAULT_BALANCES;
    const inv = starterInventory();
    setInventory(inv);
    invRef.current = inv;
    setUsedPromos([]);
    usedRef.current = [];
    setFreeCases(0);
    setStats(DEFAULT_STATS);
    toast("Демо-аккаунт сброшен", "info");
  }, [balRef, invRef, usedRef, toast]);

  const ctx = {
    cur, setCur, balances, inventory, freeCases, stats, sound, setSound, tgUser, sfx,
    spend, credit, addItems, removeItems: withdrawOrRemove(removeItems, withdrawItem), sellItem, sellAll, toast, bumpStat, consumeFreeCase, redeemPromo, resetAll,
  };

  return (
    <AppCtx.Provider value={ctx}>
      <style>{GLOBAL_CSS}</style>
      <div className="relative min-h-screen overflow-x-hidden bg-[#07080f] font-sans text-white antialiased">
        <div className="pointer-events-none fixed inset-0">
          <div className="absolute -left-24 -top-32 h-80 w-80 rounded-full bg-cyan-500/20 blur-3xl" />
          <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-fuchsia-600/20 blur-3xl" />
          <div className="absolute bottom-0 left-1/4 h-72 w-72 rounded-full bg-indigo-600/20 blur-3xl" />
          <div
            className="absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage: "linear-gradient(rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.6) 1px, transparent 1px)",
              backgroundSize: "32px 32px",
              maskImage: "radial-gradient(ellipse at top, black 20%, transparent 70%)",
              WebkitMaskImage: "radial-gradient(ellipse at top, black 20%, transparent 70%)",
            }}
          />
        </div>

        <div className="relative z-10">
          <Header onDeposit={() => setDepositOpen(true)} onProfile={() => setTab("profile")} />
          <main className="mx-auto max-w-md px-3 pb-28 pt-4">
            {/* вкладки остаются смонтированными — игры не прерываются при переключении */}
            <div className={tab === "cases" ? "" : "hidden"}><CasesTab /></div>
            <div className={tab === "upgrade" ? "" : "hidden"}><UpgradeTab /></div>
            <div className={tab === "avia" ? "" : "hidden"}><AviaTab /></div>
            <div className={tab === "mines" ? "" : "hidden"}><MinesTab /></div>
            <div className={tab === "profile" ? "" : "hidden"}><ProfileTab /></div>
          </main>
          <BottomNav tab={tab} setTab={setTab} />
        </div>

        <DepositSheet open={depositOpen} onClose={() => setDepositOpen(false)} />

        <div className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex flex-col items-center gap-2 px-3">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`gd-pop flex max-w-sm items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold shadow-xl backdrop-blur-xl ${
                t.type === "success" ? "border-emerald-400/30 bg-emerald-500/20 text-emerald-50"
                  : t.type === "error" ? "border-rose-400/30 bg-rose-500/20 text-rose-50"
                  : "border-white/15 bg-white/10"
              }`}
            >
              {t.type === "success" ? <Check size={16} /> : t.type === "error" ? <X size={16} /> : <Info size={16} />}
              {t.text}
            </div>
          ))}
        </div>
      </div>
    </AppCtx.Provider>
  );
}

/** removeItems с отметкой вывода: removeItems(uids, { withdraw: true }). */
function withdrawOrRemove(remove, withdraw) {
  return (uids, opts) => (opts?.withdraw ? withdraw(uids) : remove(uids));
}

/** Данные каталога — для тестов и бэкенда. */
export const __DATA = { GIFTS, CASES, ALL_VARIANTS, AV_K, LAND_P, pLandAtLeast };

/**
 * GIFTDROP v5 — Telegram Mini App: кейсы, апгрейд, «Авиа-посадка» и минер с Telegram Gifts.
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

const RATE = 170; // 1 TON = 170 ⭐
const USDT_PER_TON = 5; // 1 TON = 5 USDT (демо-курс)
const STORAGE_KEY = "giftdrop_state_v5";
const CUR_ICON = { stars: "⭐", ton: "💎" };
const MIN_BET = { stars: 1, ton: 0.01 };
const DEFAULT_BET = { stars: 50, ton: 0.2 };
const DEFAULT_BALANCES = { stars: 2000, ton: 5 };
const FREE_CASE_ID = "c5";
const CASE_RTP = 0.92; // RTP кейсов 92% (в диапазоне 90–94%)
const UPGRADE_EDGE = 0.95; // RTP апгрейда 95%
const MAX_CHANCE = 80;
const MIN_CHANCE = 1;

const PROMOS = {
  START: { label: "+25 000 ⭐", stars: 25000 },
  TONVIP: { label: "+1 500 TON 💎", ton: 1500 },
  GIFT: { label: "бесплатный кейс «Зимний» ❄️", freeCase: 1 },
};

/* ---------- Каталог: реальные модели и флоры с Fragment ---------- */
// Данные собраны с Fragment (fragment.com/gifts/…) 30.11.2026.
// Для каждой модели: самый дешёвый активный лот («Floor»), а если лотов нет — последняя продажа («Продажа»).
// Флор модели не ниже флора коллекции; «запросные» лоты дороже 30× флора коллекции исключены.
// Формат модели: [название, экземпляр (#номер для картинки), флор TON, источник "sale"|"sold", дата продажи, кол-во в коллекции]
const GIFT_DATA = [
  { id: "plushpepe", name: "Plush Pepe", emoji: "🐸", floorTon: 8444, floorNum: 1438, totalModels: 50, tags: "top", models: [["Cozy Galaxy", 1515, 48000.0, "sold", "2025-08-18", 19], ["Louis Vuittoad", 1406, 19999.0, "sale", null, 21], ["Eggplant", 1625, 14399.0, "sale", null, 80], ["Christmas", 1342, 13420.0, "sale", null, 46], ["Stripes", 91, 12500.0, "sold", "2026-01-28", 53], ["Ninja Mike", 1848, 9999.0, "sold", "2026-08-11", 33], ["Aqua Plush", 1849, 9999.0, "sale", null, 73], ["Spectrum", 760, 9000.0, "sale", null, 83]] },
  { id: "durovscap", name: "Durov's Cap", emoji: "🧢", floorTon: 473, floorNum: 4120, totalModels: 55, tags: "top", models: [["Asterix", 1896, 5999.0, "sold", "2025-05-18", 12], ["Aurora", 2298, 3999.0, "sale", null, 61], ["RGB Glitch", 226, 2888.0, "sale", null, 28], ["Toxic Guy", 3896, 1250.0, "sale", null, 51], ["Villager", 680, 1000.0, "sold", "2025-06-14", 65], ["Krueger", 286, 999.0, "sold", "2026-01-05", 84], ["Goldrose", 2309, 500.0, "sale", null, 75]] },
  { id: "heartlocket", name: "Heart Locket", emoji: "💗", floorTon: 1700, floorNum: 1437, totalModels: 60, tags: "top love", models: [["Azure Gem", 1493, 2500.0, "sold", "2026-11-25", 35], ["Reactor", 772, 2000.0, "sale", null, 21], ["Vampire", 1769, 1999.0, "sold", "2025-06-24", 35], ["Compass", 91, 1888.0, "sale", null, 24], ["Valentine", 1355, 1700.0, "sold", "2025-08-26", 17], ["Saturn", 1525, 1700.0, "sold", "2025-11-03", 27]] },
  { id: "preciouspeach", name: "Precious Peach", emoji: "🍑", floorTon: 306, floorNum: 1037, totalModels: 80, tags: "top love", models: [["Rosegold", 10, 5050.0, "sale", null, 58], ["Christmas", 333, 3500.0, "sale", null, 38], ["Pyrite", 11, 1999.0, "sale", null, 45], ["Bronze", 941, 1800.0, "sale", null, 31], ["Jelly Stars", 1760, 420.28, "sold", "2025-10-23", 18], ["Heirloom", 1859, 343.4, "sold", "2025-11-04", 26]] },
  { id: "astralshard", name: "Astral Shard", emoji: "💠", floorTon: 180, floorNum: 1274, totalModels: 50, tags: "top magic", models: [["Elven Might", 3432, 800.0, "sale", null, 24], ["Galactite", 549, 549.0, "sale", null, 75], ["True Opal", 1473, 380.0, "sale", null, 66], ["Gold 999", 1402, 380.0, "sale", null, 84], ["Emerald", 240, 300.0, "sale", null, 84], ["Pure Silver", 4145, 268.0, "sale", null, 51], ["Tourmaline", 2896, 266.0, "sale", null, 61]] },
  { id: "lootbag", name: "Loot Bag", emoji: "💰", floorTon: 174, floorNum: 12930, totalModels: 80, tags: "top lux", models: [["Glacier", 1535, 999.0, "sale", null, 25], ["Bouquet", 12232, 588.0, "sale", null, 45], ["Lust Beat", 9710, 450.0, "sale", null, 32], ["Cherry Red", 10472, 320.0, "sale", null, 164], ["Circus", 7897, 299.0, "sale", null, 64], ["Riviera", 10099, 235.0, "sale", null, 122], ["Ombre", 3363, 197.0, "sale", null, 151], ["Biscuit", 10534, 188.0, "sale", null, 100]] },
  { id: "iongem", name: "Ion Gem", emoji: "🔷", floorTon: 108, floorNum: 1338, totalModels: 56, tags: "top magic", models: [["Paper Plane", 2418, 333.0, "sale", null, 56], ["Solarium", 1447, 200.0, "sale", null, 91], ["Time Stone", 2593, 150.0, "sale", null, 69], ["Blood Gem", 2213, 150.0, "sale", null, 99], ["Ice Crystal", 3266, 145.0, "sale", null, 49]] },
  { id: "minioscar", name: "Mini Oscar", emoji: "🏆", floorTon: 119, floorNum: 536, totalModels: 100, tags: "top lux", models: [["Amanita", 4583, 2500.0, "sale", null, 16], ["Spidey", 1100, 1100.0, "sale", null, 25], ["Santa Claus", 145, 650.0, "sale", null, 34], ["Electric", 4217, 189.0, "sale", null, 48]] },
  { id: "heroichelmet", name: "Heroic Helmet", emoji: "⛑️", floorTon: 219, floorNum: 3426, totalModels: 50, tags: "top", models: [["Punk Skull", 2660, 3333.0, "sale", null, 11], ["Cyberpunk", 988, 1988.0, "sale", null, 10], ["Centurion", 1022, 1250.0, "sale", null, 35], ["Hippotigris", 807, 649.0, "sale", null, 26], ["Ladybug", 269, 600.0, "sold", "2025-06-16", 19], ["Aegean Sea", 1468, 599.0, "sale", null, 52], ["Athena", 1327, 380.0, "sale", null, 46]] },
  { id: "magicpotion", name: "Magic Potion", emoji: "🧪", floorTon: 78, floorNum: 3526, totalModels: 50, tags: "magic", models: [["Chromatica", 268, 999.0, "sale", null, 71], ["Green Goo", 293, 999.0, "sale", null, 109], ["Error Elixir", 4435, 555.0, "sale", null, 33], ["Star Power", 4415, 320.0, "sale", null, 38], ["Saltwater", 1424, 259.0, "sale", null, 101], ["Moonlight", 4134, 150.0, "sold", "2026-09-03", 49], ["Black Bile", 673, 100.0, "sale", null, 90]] },
  { id: "perfumebottle", name: "Perfume Bottle", emoji: "🧴", floorTon: 100, floorNum: 3517, totalModels: 50, tags: "lux", models: [["Flame Kiss", 3892, 400.0, "sold", "2025-06-02", 8], ["Solar Eclipse", 3334, 186.0, "sale", null, 92], ["Aurora Joy", 1010, 151.0, "sold", "2026-02-22", 26], ["Juicy Bliss", 1089, 150.0, "sale", null, 77], ["Luminous", 2991, 140.0, "sale", null, 35], ["Millet Fields", 2791, 120.0, "sold", "2025-06-08", 101], ["Violet Veil", 2547, 100.0, "sold", "2026-10-13", 43]] },
  { id: "nailbracelet", name: "Nail Bracelet", emoji: "⛓️", floorTon: 170, floorNum: 2783, totalModels: 50, tags: "lux", models: [["Mystic Copper", 3368, 5000.0, "sale", null, 7], ["Blue Velvet", 403, 899.0, "sale", null, 30], ["Red Fang", 813, 777.0, "sold", "2026-11-27", 55], ["Rainbow Pills", 232, 670.0, "sale", null, 45], ["Moon Cat", 464, 646.0, "sold", "2026-08-14", 33], ["Shadow", 1021, 333.0, "sale", null, 73], ["Gold Rush", 3117, 250.0, "sold", "2026-09-03", 11], ["Ultramarine", 3664, 200.0, "sale", null, 66]] },
  { id: "scaredcat", name: "Scared Cat", emoji: "🙀", floorTon: 300, floorNum: 14521, totalModels: 50, tags: "spooky", models: [["Azuki Siam", 10558, 1111.0, "sale", null, 79], ["Bubblegum", 11900, 950.0, "sale", null, 72], ["Caramel", 12801, 499.0, "sale", null, 156], ["Cat Nukem", 16519, 475.0, "sale", null, 551], ["Copperclaw", 15526, 388.0, "sale", null, 217], ["Esmeralda", 17682, 388.0, "sale", null, 342], ["Virus", 17869, 333.0, "sale", null, 556], ["Instacat", 9701, 330.0, "sale", null, 489]] },
  { id: "genielamp", name: "Genie Lamp", emoji: "🧞", floorTon: 44, floorNum: 5003, totalModels: 50, tags: "magic", models: [["Aladdin", 3228, 890.0, "sold", "2025-07-09", 10], ["Lava Lamp", 2520, 134.0, "sold", "2025-06-10", 13], ["Golden Flame", 4865, 90.0, "sale", null, 112], ["Meowgical", 1369, 70.0, "sale", null, 47], ["Gold Tarnish", 506, 69.0, "sale", null, 112], ["Jade Lantern", 2211, 65.0, "sale", null, 72], ["Sunset Rays", 5652, 49.0, "sale", null, 81], ["Herbal Wind", 20, 44.0, "sold", "2025-03-19", 25]] },
  { id: "kissedfrog", name: "Kissed Frog", emoji: "💋", floorTon: 66, floorNum: 1273, totalModels: 50, tags: "love", models: [["Brewtoad", 12064, 555.0, "sale", null, 46], ["Count Croakula", 8665, 422.0, "sale", null, 43], ["Lucifrog", 6875, 333.0, "sale", null, 58], ["Boingo", 11335, 200.0, "sale", null, 129], ["Sarutoad", 2864, 200.0, "sale", null, 177], ["Frogwave", 341, 99.0, "sale", null, 310], ["Lemon Juice", 1011, 99.0, "sale", null, 320], ["Peach", 13180, 68.0, "sale", null, 261]] },
  { id: "swisswatch", name: "Swiss Watch", emoji: "⌚", floorTon: 80, floorNum: 13310, totalModels: 50, tags: "lux", models: [["Blue Daytona", 2444, 605.0, "sale", null, 367], ["Gold Band", 20129, 234.0, "sale", null, 375], ["Galactic Year", 5098, 225.0, "sale", null, 282], ["Platinum", 13670, 180.0, "sale", null, 212], ["Outer Space", 5905, 153.0, "sale", null, 239], ["Secret Agent", 4306, 121.0, "sale", null, 179], ["Cupid Clock", 16955, 120.0, "sale", null, 144], ["The Grid", 13575, 111.0, "sale", null, 155]] },
  { id: "signetring", name: "Signet Ring", emoji: "🪙", floorTon: 43, floorNum: 16358, totalModels: 50, tags: "lux", models: [["Skibidi", 10523, 499.0, "sale", null, 38], ["Ring of Power", 2765, 268.0, "sale", null, 93], ["Jade Lord", 2058, 130.0, "sale", null, 212], ["Platinum", 14350, 115.0, "sale", null, 301], ["Chrome", 12532, 69.0, "sale", null, 132], ["Titanium", 14072, 68.0, "sale", null, 143], ["Carpenter", 7157, 60.0, "sale", null, 66], ["Gold", 8414, 48.0, "sale", null, 386]] },
  { id: "electricskull", name: "Electric Skull", emoji: "💀", floorTon: 40, floorNum: 7940, totalModels: 50, tags: "spooky", models: [["Bad Fortune", 7135, 799.0, "sale", null, 17], ["Bone White", 3040, 777.0, "sale", null, 203], ["Cobweb", 1299, 700.0, "sale", null, 34], ["Terminator", 3952, 333.0, "sale", null, 16], ["Herbal Glow", 2137, 100.0, "sale", null, 165], ["Twisted Heart", 753, 88.0, "sale", null, 49], ["Phantom", 651, 60.0, "sale", null, 99], ["Deadman", 1228, 60.0, "sale", null, 192]] },
  { id: "vintagecigar", name: "Vintage Cigar", emoji: "🚬", floorTon: 55, floorNum: 4562, totalModels: 55, tags: "lux", models: [["El Classico", 14875, 395.0, "sale", null, 38], ["Oil Baron", 14812, 199.0, "sale", null, 81], ["Far Out", 12899, 140.0, "sold", "2025-06-08", 35], ["Premium Blend", 3479, 75.0, "sale", null, 342], ["Green Goblin", 1731, 69.0, "sale", null, 176], ["Long Draw", 14131, 69.0, "sale", null, 200], ["Purple Patron", 14763, 68.0, "sale", null, 266], ["Red Devil", 16562, 59.0, "sale", null, 330]] },
  { id: "sharptongue", name: "Sharp Tongue", emoji: "👅", floorTon: 65, floorNum: 3305, totalModels: 50, tags: "spooky", models: [["Succubus", 4665, 295.0, "sale", null, 80], ["Zombie Bite", 7550, 255.0, "sold", "2026-02-14", 21], ["Sunset", 1905, 189.0, "sale", null, 109], ["Teasing Look", 5593, 125.0, "sale", null, 22], ["Mystique", 7819, 100.0, "sale", null, 90], ["Rainbow", 240, 100.0, "sold", "2025-09-09", 112], ["Melony", 591, 88.0, "sold", "2025-09-09", 69], ["Queen", 5324, 80.0, "sold", "2026-02-14", 98]] },
  { id: "eternalrose", name: "Eternal Rose", emoji: "🌹", floorTon: 39, floorNum: 2904, totalModels: 50, tags: "love", models: [["Silver Flower", 20833, 203.97, "sold", "2026-02-14", 130], ["3D Glow", 10190, 100.0, "sold", "2026-02-23", 104], ["Midnight Glow", 14943, 100.0, "sold", "2026-03-17", 120], ["Quantum", 7911, 64.0, "sale", null, 72], ["Fracture", 3299, 56.0, "sold", "2025-12-03", 76], ["Jade Bloom", 687, 40.0, "sale", null, 167], ["Phantom Glow", 2904, 39.0, "sale", null, 167]] },
  { id: "diamondring", name: "Diamond Ring", emoji: "💍", floorTon: 48, floorNum: 11370, totalModels: 100, tags: "love lux", models: [["Couture", 31453, 150.0, "sale", null, 32], ["Cobalt Rose", 25019, 150.0, "sale", null, 36], ["Marigold", 22000, 112.0, "sale", null, 64], ["Blue Pearl", 16320, 82.0, "sale", null, 164], ["Mikado Yellow", 3581, 75.0, "sale", null, 176], ["Cold Desire", 16777, 60.0, "sale", null, 49], ["Champagne", 8127, 55.0, "sale", null, 130], ["Copper Rose", 11370, 48.0, "sale", null, 112]] },
  { id: "madpumpkin", name: "Mad Pumpkin", emoji: "🎃", floorTon: 15, floorNum: 4620, totalModels: 50, tags: "spooky", models: [["The Joker", 4831, 100.0, "sale", null, 87], ["Cucurbita", 12284, 50.0, "sale", null, 199], ["Shamrock", 3901, 30.0, "sale", null, 231], ["Squashbuckler", 6993, 27.0, "sale", null, 152], ["Hollow Gold", 14452, 25.0, "sale", null, 225], ["Red Demon", 12471, 23.0, "sale", null, 140]] },
  { id: "crystalball", name: "Crystal Ball", emoji: "🔮", floorTon: 17, floorNum: 22266, totalModels: 55, tags: "magic", models: [["Ghosted", 16018, 45.0, "sale", null, 274], ["Femme Fatale", 10218, 38.0, "sold", "2026-07-29", 35], ["Electric Shock", 22432, 29.0, "sale", null, 176], ["Druid Circle", 11204, 19.0, "sale", null, 37], ["Nebula", 11876, 19.0, "sale", null, 89], ["Hot Head", 22046, 19.0, "sale", null, 159], ["Seeing Red", 21019, 19.0, "sale", null, 249], ["Prophet", 22266, 17.0, "sale", null, 289]] },
  { id: "flyingbroom", name: "Flying Broom", emoji: "🧹", floorTon: 16, floorNum: 11755, totalModels: 50, tags: "spooky magic", models: [["Pearl Whirl", 1305, 100.0, "sale", null, 147], ["Nimbus", 1832, 44.0, "sale", null, 187], ["Lightspeed", 10327, 27.0, "sale", null, 104], ["Zippy Hearts", 10299, 21.0, "sale", null, 98], ["Warm Oak", 24554, 21.0, "sale", null, 181], ["Zig-Zag", 20770, 20.0, "sale", null, 117], ["Pop Art", 16083, 20.0, "sale", null, 135], ["Glitch Witch", 4247, 17.0, "sale", null, 164]] },
  { id: "recordplayer", name: "Record Player", emoji: "💿", floorTon: 16, floorNum: 1491, totalModels: 100, tags: "fun", models: [["Barbie Land", 29902, 149.0, "sale", null, 19], ["High-End", 16013, 50.0, "sale", null, 18], ["Coldwave", 28273, 44.0, "sale", null, 86], ["Mint Vinyl", 15090, 35.0, "sale", null, 63], ["Yellow Line", 25449, 35.0, "sale", null, 120], ["Fluorescent", 15079, 29.0, "sale", null, 33], ["Inktober", 22703, 24.0, "sale", null, 130], ["Rattlesnake", 6498, 23.0, "sold", "2026-05-28", 44]] },
  { id: "lovepotion", name: "Love Potion", emoji: "⚗️", floorTon: 20, floorNum: 20217, totalModels: 70, tags: "love magic", models: [["First Kiss", 11563, 100.0, "sale", null, 41], ["Healing Potion", 8247, 50.0, "sale", null, 41], ["Beauty Brew", 7647, 50.0, "sale", null, 55], ["Gothic Cola", 17251, 44.0, "sale", null, 77], ["Sunset Serum", 15866, 30.0, "sale", null, 156], ["Toxic Waste", 18306, 28.0, "sale", null, 186], ["Ruby Essence", 18180, 22.0, "sale", null, 114], ["Copper Sulfate", 11661, 22.0, "sale", null, 195]] },
  { id: "trappedheart", name: "Trapped Heart", emoji: "❤️‍🔥", floorTon: 22, floorNum: 12542, totalModels: 50, tags: "love spooky", models: [["Purple Haze", 9675, 300.0, "sale", null, 243], ["Faded Relic", 11100, 34.0, "sale", null, 287], ["Jack-o-Love", 1100, 29.0, "sale", null, 64], ["Love Bomb", 10275, 25.0, "sale", null, 111], ["Silver Luxe", 13571, 25.0, "sale", null, 201], ["Sandy Red", 18657, 25.0, "sale", null, 269], ["Orange Blaze", 22031, 23.0, "sale", null, 284]] },
  { id: "tophat", name: "Top Hat", emoji: "🎩", floorTon: 14, floorNum: 18314, totalModels: 70, tags: "lux", models: [["Pixel Perfect", 15342, 399.0, "sale", null, 30], ["Constable", 15225, 82.0, "sale", null, 27], ["Golden Ratio", 7772, 33.0, "sale", null, 299], ["Snowstorm", 15695, 28.0, "sale", null, 55], ["Glam Safari", 16100, 17.0, "sale", null, 100], ["Silver Glass", 9420, 15.0, "sale", null, 155], ["Spectrum", 5057, 15.0, "sale", null, 245], ["Victorian Era", 12418, 15.0, "sale", null, 280]] },
  { id: "bowtie", name: "Bow Tie", emoji: "🎀", floorTon: 8, floorNum: 54147, totalModels: 50, tags: "lux budget", models: [["Cambridge", 36686, 65.0, "sale", null, 46], ["Dracarys", 39329, 55.0, "sale", null, 85], ["Farfalle", 34494, 50.0, "sale", null, 50], ["Utyan", 22411, 18.0, "sale", null, 278], ["Bordeaux", 18170, 13.0, "sale", null, 454], ["Red Rose", 54489, 12.0, "sale", null, 354], ["The Lion", 7292, 10.0, "sale", null, 165], ["The Raven", 54147, 8.0, "sale", null, 225]] },
  { id: "skullflower", name: "Skull Flower", emoji: "🥀", floorTon: 15, floorNum: 13841, totalModels: 50, tags: "spooky", models: [["Black Cat", 12630, 300.0, "sale", null, 48], ["Marigold", 9173, 37.0, "sale", null, 141], ["Cocoon", 5712, 33.0, "sale", null, 102], ["Joyful Duck", 13228, 27.0, "sale", null, 221], ["Royal Azure", 1304, 23.0, "sale", null, 195], ["Black Dahlia", 4345, 21.0, "sale", null, 170], ["Sunburst", 8176, 19.0, "sale", null, 226]] },
  { id: "berrybox", name: "Berry Box", emoji: "🫐", floorTon: 12, floorNum: 37036, totalModels: 70, tags: "food", models: [["Sweet Game", 26973, 36.0, "sale", null, 157], ["Ribbons", 1360, 30.0, "sold", "2026-01-08", 128], ["Clarity", 21779, 20.0, "sold", "2025-04-29", 108], ["Chillberry", 29030, 19.0, "sold", "2025-05-18", 141], ["Sweet Kiss", 26883, 15.0, "sale", null, 61], ["Golden Dip", 14255, 14.0, "sale", null, 310], ["Lady Bites", 26865, 13.0, "sale", null, 65], ["Manga", 35981, 12.0, "sale", null, 257]] },
  { id: "sakuraflower", name: "Sakura Flower", emoji: "🌸", floorTon: 14, floorNum: 44262, totalModels: 100, tags: "love", models: [["Zap Aster", 32437, 141.0, "sale", null, 41], ["Venus Flytrap", 3598, 55.0, "sale", null, 93], ["Glitch", 82140, 34.0, "sale", null, 202], ["Dark Loader", 47849, 25.0, "sale", null, 149], ["Crimsonia", 5751, 19.0, "sale", null, 184]] },
  { id: "jellybunny", name: "Jelly Bunny", emoji: "🐰", floorTon: 12, floorNum: 54382, totalModels: 100, tags: "food", models: [["Blue Glaze", 37976, 23.0, "sale", null, 75], ["Pudding", 35827, 20.0, "sale", null, 60], ["Dr. Jelly", 62094, 20.0, "sold", "2026-11-05", 185], ["Blue Swirl", 18136, 16.0, "sale", null, 82], ["Sticky Red", 71199, 13.0, "sold", "2026-05-09", 53]] },
  { id: "evileye", name: "Evil Eye", emoji: "🧿", floorTon: 12, floorNum: 70774, totalModels: 50, tags: "spooky magic", models: [["Blue Flame", 44618, 119.0, "sold", "2026-04-29", 106]] },
  { id: "bunnymuffin", name: "Bunny Muffin", emoji: "🥮", floorTon: 12, floorNum: 4160, totalModels: 100, tags: "food", models: [["Silent Film", 47032, 100.0, "sale", null, 141], ["Sweet Grape", 23758, 50.0, "sale", null, 77], ["Unicorn", 3879, 33.0, "sale", null, 38], ["Berry Punch", 29573, 28.0, "sale", null, 90], ["Classic", 51124, 20.0, "sale", null, 121], ["Meltdown", 16121, 19.0, "sale", null, 39], ["Party Time", 26215, 14.0, "sale", null, 52], ["Tiffani", 41873, 13.0, "sale", null, 67]] },
  { id: "snowglobe", name: "Snow Globe", emoji: "🌨️", floorTon: 10, floorNum: 38408, totalModels: 50, tags: "winter", models: [["Musk", 26106, 140.0, "sale", null, 120], ["Pepe Frost", 30117, 100.0, "sale", null, 69], ["Orange Tale", 8927, 28.0, "sale", null, 186], ["Sea Whisper", 590, 20.0, "sale", null, 165], ["Party Cat", 19161, 19.0, "sale", null, 73], ["White Day", 20601, 19.0, "sale", null, 246], ["Midas Manor", 15373, 15.0, "sale", null, 317], ["Fish Tank", 2485, 10.0, "sale", null, 99]] },
  { id: "witchhat", name: "Witch Hat", emoji: "🧙", floorTon: 8, floorNum: 10101, totalModels: 100, tags: "spooky budget", models: [["Bat Swarm", 29144, 77.0, "sale", null, 207], ["Narnia", 11730, 33.0, "sale", null, 543], ["Obi-Wan", 5284, 18.0, "sale", null, 179], ["Aeromancy", 50369, 15.0, "sale", null, 506], ["Ultraviolet", 63653, 14.0, "sale", null, 143], ["Lemon Aid", 82683, 11.0, "sale", null, 464], ["Polka Dot", 41355, 10.0, "sale", null, 124], ["Witch Hazel", 4517, 10.0, "sale", null, 432]] },
  { id: "santahat", name: "Santa Hat", emoji: "🎅", floorTon: 10, floorNum: 59675, totalModels: 70, tags: "winter", models: [["All-Star", 33593, 95.0, "sale", null, 144], ["Jingle Volts", 19149, 19.0, "sold", "2025-05-16", 30], ["Holiday Spirit", 29832, 14.0, "sale", null, 407], ["Santa Claus", 34094, 14.0, "sale", null, 477], ["Sunset", 51440, 11.0, "sale", null, 230], ["Cold Limeade", 63986, 10.0, "sale", null, 190], ["The Grinch", 49313, 10.0, "sale", null, 253]] },
  { id: "spyagaric", name: "Spy Agaric", emoji: "🍄", floorTon: 9, floorNum: 3831, totalModels: 80, tags: "spooky", models: [["Ocean Star", 9495, 63.0, "sale", null, 165], ["Shrek Shroom", 31424, 50.0, "sold", "2025-03-18", 50], ["Monoshroom", 58041, 20.0, "sale", null, 652], ["DuskBloom", 13631, 17.0, "sale", null, 577], ["Lime Pop", 42403, 15.0, "sale", null, 446], ["Tiger’s Eye", 13211, 11.0, "sale", null, 300], ["Truffle Trip", 38520, 11.0, "sale", null, 715]] },
  { id: "hypnolollipop", name: "Hypno Lollipop", emoji: "🌀", floorTon: 7, floorNum: 82981, totalModels: 100, tags: "food spooky budget", models: [["Shirtless", 29909, 33.0, "sale", null, 162], ["Ketchum", 43183, 20.0, "sale", null, 164], ["Secret Citrus", 21437, 15.0, "sale", null, 114], ["Color Swap", 26581, 14.0, "sale", null, 78], ["Pangea", 15079, 11.0, "sale", null, 88], ["Sakura", 14302, 10.0, "sale", null, 101], ["Sickly Sweet", 52624, 8.0, "sale", null, 59]] },
  { id: "lightsword", name: "Light Sword", emoji: "🗡️", floorTon: 9, floorNum: 29930, totalModels: 52, tags: "fun", models: [["Wrath of Vader", 62939, 199.0, "sale", null, 37], ["Fury of Kylo", 81754, 39.0, "sale", null, 57], ["Eva Unit-01", 54606, 20.0, "sale", null, 156], ["Cultist", 73632, 13.0, "sale", null, 357], ["Crystal Queen", 20848, 13.0, "sale", null, 633], ["Lava Forge", 65811, 12.0, "sale", null, 485], ["Sensei", 65460, 12.0, "sale", null, 545], ["Toy Blade", 54596, 9.0, "sale", null, 605]] },
  { id: "restlessjar", name: "Restless Jar", emoji: "🫙", floorTon: 7, floorNum: 39122, totalModels: 50, tags: "magic budget", models: [["Piggy Bank", 89377, 15.0, "sale", null, 81], ["Hot Tea", 39906, 13.0, "sale", null, 479], ["Tomatoes", 35619, 10.0, "sale", null, 191], ["Blueberry", 5139, 10.0, "sale", null, 217], ["Mocktail", 29046, 9.0, "sale", null, 118], ["Witchcraft", 27889, 9.0, "sale", null, 163], ["Pineapple", 17499, 9.0, "sale", null, 251], ["Chocolate", 63847, 9.0, "sale", null, 348]] },
  { id: "spicedwine", name: "Spiced Wine", emoji: "🍷", floorTon: 7, floorNum: 23543, totalModels: 100, tags: "winter food budget", models: [["Flaming Mint", 56, 30.0, "sale", null, 99], ["Tequila Sunrise", 21583, 30.0, "sold", "2026-10-13", 149], ["South Pacific", 7939, 20.0, "sale", null, 166], ["Shark Attack", 39514, 19.0, "sale", null, 118], ["High Class", 96619, 11.01, "sold", "2026-03-01", 63], ["Desaturated", 82180, 10.0, "sale", null, 216], ["Blackout", 82380, 10.0, "sale", null, 247], ["Dark Disco", 82223, 8.0, "sale", null, 58]] },
  { id: "gingercookie", name: "Ginger Cookie", emoji: "🍪", floorTon: 7, floorNum: 72983, totalModels: 100, tags: "winter food budget", models: [["Rose Gold", 27597, 40.0, "sale", null, 63], ["Cooking...", 125293, 19.0, "sale", null, 564], ["Pun-Cake", 31572, 17.0, "sale", null, 63], ["Jolly Roger", 121289, 15.0, "sale", null, 166], ["Opposite", 96326, 15.0, "sale", null, 414], ["Choco Glazed", 102018, 9.0, "sale", null, 227], ["Gentleman", 102341, 8.0, "sale", null, 284], ["Le Biscuit", 38487, 7.0, "sale", null, 119]] },
  { id: "tamagadget", name: "Tama Gadget", emoji: "📟", floorTon: 7, floorNum: 23572, totalModels: 90, tags: "fun budget", models: [["Nyan Cat", 54331, 69.0, "sale", null, 72], ["Pepe Feels", 93829, 48.0, "sale", null, 103], ["Game Boy", 11070, 24.0, "sale", null, 48], ["Wild Hunt", 83537, 15.0, "sale", null, 131], ["Poo Byte", 61201, 14.0, "sale", null, 50], ["Gold Rush", 104878, 9.0, "sale", null, 324], ["Cherry Milk", 72887, 7.0, "sale", null, 209], ["Amber", 14679, 7.0, "sale", null, 257]] },
  { id: "jesterhat", name: "Jester Hat", emoji: "🃏", floorTon: 6, floorNum: 144022, totalModels: 100, tags: "fun budget", models: [["Thumbs Up", 140485, 45.0, "sale", null, 40], ["Heartwarming", 49578, 25.0, "sale", null, 104], ["Inverse", 104186, 18.0, "sale", null, 240], ["King of Jokes", 26900, 15.0, "sale", null, 136], ["Mind Blown", 16808, 11.0, "sale", null, 54], ["Sketchy", 123892, 10.0, "sale", null, 250], ["Witty Whisper", 130199, 9.0, "sale", null, 183], ["Plum Swirl", 4117, 7.0, "sale", null, 160]] },
  { id: "starnotepad", name: "Star Notepad", emoji: "📒", floorTon: 7, floorNum: 30319, totalModels: 100, tags: "fun budget", models: [["Matte Black", 14479, 24.0, "sale", null, 190], ["Clown", 65233, 20.0, "sale", null, 46], ["Snow Globe", 62407, 20.0, "sale", null, 109], ["Toilet Paper", 48959, 19.0, "sale", null, 36], ["Sterling", 4326, 15.0, "sale", null, 153], ["Pearlescent", 40209, 10.0, "sale", null, 74], ["Novelist", 41679, 8.0, "sale", null, 97], ["Blue Jeans", 53890, 8.0, "sale", null, 123]] },
  { id: "candycane", name: "Candy Cane", emoji: "🍬", floorTon: 7, floorNum: 145506, totalModels: 50, tags: "winter food budget", models: [["Mythic Candy", 53972, 10.0, "sale", null, 140], ["Malfoy", 61223, 9.0, "sale", null, 152], ["Peppy Pink", 213451, 9.0, "sale", null, 347], ["Golden Jelly", 111168, 9.0, "sale", null, 538], ["Joker", 113502, 9.0, "sale", null, 548], ["Honeycomb", 118239, 7.0, "sale", null, 232], ["Violet Berry", 203472, 7.0, "sale", null, 448], ["Lime Twist", 13380, 7.0, "sale", null, 492]] },
  { id: "homemadecake", name: "Homemade Cake", emoji: "🎂", floorTon: 7, floorNum: 101000, totalModels: 100, tags: "food budget", models: [["Interstellar", 27955, 36.0, "sale", null, 130], ["Birthday", 128824, 30.0, "sale", null, 131], ["Ocean Wave", 146127, 10.0, "sale", null, 453], ["Cream Dream", 121609, 10.0, "sale", null, 481], ["Sponge Cake", 106369, 10.0, "sale", null, 504], ["Midsummer", 18035, 9.0, "sale", null, 299], ["Paradise", 119035, 8.0, "sale", null, 200], ["Lemon Mint", 88940, 7.0, "sale", null, 533]] },
  { id: "deskcalendar", name: "Desk Calendar", emoji: "📅", floorTon: 7, floorNum: 347162, totalModels: 157, tags: "fun budget", models: [["May the Fourth", 251919, 179.0, "sale", null, 22], ["Loki’s Day", 130834, 77.0, "sale", null, 20], ["Shuffle", 124262, 50.0, "sale", null, 81], ["Highlighter", 27883, 20.0, "sale", null, 457], ["Anno Domini", 21577, 14.0, "sale", null, 154], ["April", 312656, 10.0, "sale", null, 274], ["Shocktober", 73548, 10.0, "sale", null, 588], ["Lilac Black", 191436, 8.0, "sale", null, 391]] },
  { id: "lolpop", name: "Lol Pop", emoji: "🍭", floorTon: 6, floorNum: 127943, totalModels: 100, tags: "food budget", models: [["Satellite", 37708, 85.0, "sale", null, 963], ["Sweetheart", 94332, 9.0, "sale", null, 291], ["Love Bubbles", 67227, 9.0, "sale", null, 508], ["Rosebud", 630, 8.0, "sale", null, 330], ["Mint Lemon", 129213, 7.0, "sale", null, 828], ["Bitter Lemon", 72079, 7.0, "sale", null, 868], ["Choco Pop", 377425, 7.0, "sale", null, 1033], ["Cappuccino", 407828, 6.0, "sale", null, 770]] },
  { id: "bdaycandle", name: "B-Day Candle", emoji: "🕯️", floorTon: 7, floorNum: 24028, totalModels: 100, tags: "food budget", models: [["Final Boss", 222529, 10.0, "sale", null, 87], ["Kaboom!", 220533, 10.0, "sale", null, 94], ["Party Hard", 161816, 10.0, "sale", null, 179], ["Ice Crackle", 190480, 9.0, "sale", null, 376], ["Starry Night", 215791, 7.0, "sale", null, 253], ["Magic Powers", 222349, 7.0, "sale", null, 290], ["Twilight Beam", 222065, 7.0, "sale", null, 339], ["Candy Message", 222405, 7.0, "sale", null, 370]] },
];

/* ---------- Редкость в игре (по цене модели внутри подарка) ---------- */
const TIERS = {
  common: { name: "Обычная", color: "#9fb0c8", dark: "#121826" },
  uncommon: { name: "Необычная", color: "#4ade80", dark: "#0a1d14" },
  rare: { name: "Редкая", color: "#38bdf8", dark: "#09182b" },
  epic: { name: "Эпическая", color: "#c084fc", dark: "#180a2b" },
  legendary: { name: "Легендарная", color: "#fbbf24", dark: "#261600" },
};
const TIER_ORDER = ["common", "uncommon", "rare", "epic", "legendary"];
const TIER_HUE = { common: 215, uncommon: 145, rare: 200, epic: 275, legendary: 45 };
// Призы звёздами — нужны в дешёвых кейсах: самая дешёвая модель на рынке стоит ~6 TON (≈1 000 ⭐)
const STAR_PRIZES = [5, 10, 15, 25, 40, 60, 100, 150, 250, 400, 600, 1000, 1500, 2500, 4000, 6000, 10000, 25000];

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
const tierByRank = (i, n) => {
  if (n <= 1) return "common";
  if (i === 0) return "legendary";
  if (i === 1 && n >= 4) return "epic";
  const f = i / (n - 1);
  return f < 0.45 ? "rare" : f < 0.75 ? "uncommon" : "common";
};
// Картинка конкретного экземпляра: на ней именно эта модель. .medium.jpg = 320×320 (есть ещё .small.jpg и .webp 1500×1500)
const fragmentUrl = (slug, num) => `https://nft.fragment.com/gift/${slug}-${num}.medium.jpg`;
const fragmentPage = (slug, num) => `https://fragment.com/gift/${slug}-${num}`;

const NFT_GIFTS = GIFT_DATA.map((g) => {
  const ms = [...g.models].sort((a, b) => b[2] - a[2]);
  return {
    ...g,
    tags: g.tags.split(" "),
    base: Math.round(g.floorTon * RATE),
    models: ms.map(([name, num, floorTon, src, date, count], i) => {
      const tier = tierByRank(i, ms.length);
      return { name, num, floorTon, src, date, count, tier, hue: TIER_HUE[tier], price: Math.round(floorTon * RATE) };
    }),
  };
});

/* ---------- Обычные (неулучшенные) подарки Telegram: фиксированная цена, без моделей ---------- */
// [id, название, англ. название, эмодзи, цена ⭐, цвет]
const BASIC_GIFT_DATA = [
  ["teddybear", "Плюшевый мишка", "Teddy Bear", "🧸", 15, "#b45309"],
  ["redheart", "Красное сердце", "Red Heart", "❤️", 15, "#e11d48"],
  ["giftbox", "Подарочная коробка", "Gift Box", "🎁", 25, "#7c3aed"],
  ["rose", "Роза", "Rose", "🌹", 25, "#be123c"],
  ["birthdaycake", "Праздничный торт", "Birthday Cake", "🎂", 50, "#db2777"],
  ["bouquet", "Букет цветов", "Bouquet", "💐", 50, "#16a34a"],
  ["rocket", "Ракета", "Rocket", "🚀", 50, "#2563eb"],
  ["champagne", "Шампанское", "Champagne", "🍾", 50, "#ca8a04"],
  ["ring", "Кольцо", "Ring", "💍", 100, "#0891b2"],
  ["diamond", "Бриллиант", "Diamond", "💎", 100, "#06b6d4"],
];
const BASIC_GIFTS = BASIC_GIFT_DATA.map(([id, name, en, emoji, stars, color]) => ({
  id, name, en, emoji, stars, color, isBasic: true, tags: ["basic"], floorTon: stars / RATE, base: stars,
  models: [{ name: en, num: 0, floorTon: stars / RATE, src: "fixed", tier: "common", hue: 215, price: stars }],
}));
const GIFTS = [...NFT_GIFTS, ...BASIC_GIFTS];
const STAR_GIFTS = STAR_PRIZES.map((a) => ({
  id: `stars${a}`, name: `${a.toLocaleString("ru-RU")} ⭐`, emoji: "⭐", isStars: true, stars: a, tags: [],
  models: [{ num: 0, name: "Звёзды", tier: "common", hue: 45, price: a, floorTon: a / RATE }],
}));
const giftById = Object.fromEntries([...GIFTS, ...STAR_GIFTS].map((g) => [g.id, g]));
const getModel = (v) => giftById[v.giftId].models[v.mi];
const ALL_VARIANTS = GIFTS.flatMap((g) => g.models.map((m, mi) => ({ giftId: g.id, mi, price: m.price }))).sort((a, b) => a.price - b.price);
const vKey = (v) => `${v.giftId}:${v.mi}`;
const cheapestMi = (g) => g.models.reduce((best, m, i) => (m.price < g.models[best].price ? i : best), 0);

/* ---------- 10 кейсов по строгим ценовым тирам ---------- */
// Цены — в ⭐ (1 TON = 170 ⭐). Самый дорогой дроп не дороже цены кейса × MAX_JACKPOT_X.
// Веса подбираются автоматически так, чтобы RTP каждого кейса = CASE_RTP.
const MAX_JACKPOT_X = 15;
const POOL_MAX = 28;
const BASIC_IDS = BASIC_GIFT_DATA.map((b) => b[0]);
// Тиры по реальному флору коллекций на Fragment (30.11.2026)
const TIER_BUDGET = ["bdaycandle", "lolpop", "deskcalendar", "homemadecake", "gingercookie", "jesterhat", "candycane", "starnotepad", "tamagadget", "restlessjar", "hypnolollipop"]; // 6–7 TON
const TIER_START = ["santahat", "witchhat", "bowtie", "spicedwine", "jellybunny", "evileye", "bunnymuffin", "tophat", "sakuraflower", "snowglobe", "spyagaric", "lightsword"]; // 7–14 TON
const TIER_MID = ["crystalball", "eternalrose", "diamondring", "nailbracelet", "berrybox", "flyingbroom", "scaredcat", "kissedfrog", "genielamp", "swisswatch", "vintagecigar", "perfumebottle", "magicpotion", "madpumpkin", "skullflower", "recordplayer", "lovepotion", "trappedheart", "signetring", "sharptongue"]; // 12–300 TON
const TIER_ELITE = ["electricskull", "heroichelmet", "iongem", "lootbag", "astralshard", "heartlocket", "durovscap", "plushpepe", "minioscar", "preciouspeach"]; // 40+ TON
const CASES_DEF = [
  { id: "c1", name: "Мини-сюрприз", tag: "Базовый", price: 25, color: ["#d6a56b", "#7c4a1e"], gifts: BASIC_IDS, filler: [] },
  { id: "c2", name: "Подарочный", tag: "Базовый", price: 75, color: ["#f472b6", "#9d174d"], gifts: [...BASIC_IDS, "lolpop", "bdaycandle"], filler: [] },
  { id: "c3", name: "Сладкий", tag: "Бюджетный", price: 200, color: ["#fb7185", "#be123c"], gifts: TIER_BUDGET, filler: BASIC_IDS },
  { id: "c4", name: "Праздничный", tag: "Бюджетный", price: 450, color: ["#facc15", "#a16207"], gifts: TIER_BUDGET, filler: BASIC_IDS },
  { id: "c5", name: "Зимний", tag: "Начальный", price: 900, color: ["#7dd3fc", "#0369a1"], gifts: TIER_START, filler: BASIC_IDS },
  { id: "c6", name: "Мистический", tag: "Начальный", price: 2200, color: ["#c084fc", "#6b21a8"], gifts: TIER_START, filler: TIER_BUDGET },
  { id: "c7", name: "Серебряный", tag: "Средний", price: 4000, color: ["#e2e8f0", "#475569"], gifts: TIER_MID, filler: TIER_START },
  { id: "c8", name: "Золотой", tag: "Средний", price: 10000, color: ["#fcd34d", "#b45309"], gifts: TIER_MID, filler: TIER_START },
  { id: "c9", name: "Алмазный", tag: "Элитный", price: 25000, color: ["#67e8f9", "#0e7490"], gifts: TIER_ELITE, filler: [] },
  { id: "c10", name: "Durov Elite", tag: "Ультра", price: 120000, color: ["#fde68a", "#b45309"], gifts: TIER_ELITE, filler: [] },
];

function stratify(list, n) {
  const s = [...list].sort((a, b) => a.price - b.price);
  if (s.length <= n) return s;
  const out = [];
  for (let i = 0; i < n; i++) out.push(s[Math.round((i * (s.length - 1)) / (n - 1))]);
  return [...new Map(out.map((v) => [vKey(v), v])).values()];
}
function buildCases() {
  return CASES_DEF.map((c) => {
    const hi = c.price * MAX_JACKPOT_X;
    const lo = c.price * 0.04;
    const of = (ids) => ALL_VARIANTS.filter((v) => ids.includes(v.giftId) && v.price <= hi && v.price >= lo);
    let pool = stratify(of(c.gifts), POOL_MAX);
    // каждый подарок тира представлен хотя бы одной моделью
    for (const id of c.gifts) {
      if (pool.some((v) => v.giftId === id)) continue;
      const own = of([id]).sort((x, y) => x.price - y.price);
      if (own.length) pool.push(own[0]);
    }
    // дешёвые дропы нужны, иначе RTP не сойдётся (все модели тира дороже кейса)
    if (!pool.some((v) => v.price < c.price * 0.6)) {
      pool = [...stratify(of(c.filler).filter((v) => v.price < c.price * 0.6), 6), ...pool];
    }
    return tuneCase(c, pool);
  });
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
  ["teddybear", "redheart", "rose", "lolpop"].map((id) => makeItem({ giftId: id, mi: cheapestMi(giftById[id]) }));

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

function GiftImgInner({ v, size, className }) {
  const g = giftById[v.giftId];
  const m = getModel(v);
  const [err, setErr] = useState(false);
  const box = { width: size, height: size };
  if (g.isStars) {
    return (
      <span className={`grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300/30 to-orange-600/30 ${className}`} style={{ ...box, fontSize: size * 0.58 }}>
        ⭐
      </span>
    );
  }
  if (g.isBasic) {
    // обычные подарки — без NFT-рендера, рисуем эмодзи на цветной подложке
    return (
      <span
        className={`grid shrink-0 place-items-center rounded-xl ${className}`}
        style={{ ...box, fontSize: size * 0.56, background: `radial-gradient(circle at 50% 35%, ${g.color}cc, ${g.color}33 60%, transparent 75%)` }}
      >
        <span style={{ filter: `drop-shadow(0 4px 10px ${g.color})` }}>{g.emoji}</span>
      </span>
    );
  }
  if (err) {
    // заглушка — только если CDN Fragment недоступен
    return <span className={`grid shrink-0 place-items-center ${className}`} style={{ ...box, fontSize: size * 0.66 }}>{g.emoji}</span>;
  }
  return (
    <img
      src={fragmentUrl(g.id, m.num)}
      alt={`${g.name} ${m.name}`}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setErr(true)}
      className={`shrink-0 select-none rounded-xl object-cover ${className}`}
      style={box}
    />
  );
}
function GiftImg({ v, size = 48, className = "" }) {
  return <GiftImgInner key={vKey(v)} v={v} size={size} className={className} />;
}

/** Подпись цены как на маркете: Floor — активный лот, «Продажа» — последняя сделка, если лотов нет. */
function FloorLabel({ v, cur, className = "" }) {
  const g = giftById[v.giftId];
  const m = getModel(v);
  if (g.isStars) return <span className={className}>{g.stars.toLocaleString("ru-RU")} ⭐</span>;
  if (g.isBasic) {
    return (
      <span className={className}>
        <span className="opacity-60">Цена:</span> {cur === "ton" ? `${(g.stars / RATE).toFixed(2)} TON` : `${g.stars} ⭐`}
      </span>
    );
  }
  const label = m.src === "sold" ? "Продажа" : "Floor";
  const value = cur === "ton" ? `${(+m.floorTon).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} TON` : `${m.price.toLocaleString("ru-RU")} ⭐`;
  return (
    <span className={className} title={m.src === "sold" ? `Последняя продажа на Fragment${m.date ? ` ${m.date}` : ""}` : "Самый дешёвый лот этой модели на Fragment"}>
      <span className="opacity-60">{label}:</span> {value}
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
        background: g.isStars
          ? "radial-gradient(120% 90% at 50% 0%, #b4530999, #1a1206 72%)"
          : `radial-gradient(120% 90% at 50% 0%, hsl(${m.hue} 70% 40% / .85), ${t.dark} 72%)`,
        borderColor: selected ? "#ffffff" : g.isStars ? "#fbbf2466" : `${t.color}66`,
        boxShadow: selected ? `0 0 0 2px #fff, 0 0 22px ${t.color}` : top ? `0 0 18px ${t.color}55` : `0 0 10px ${t.color}1f`,
      }}
    >
      <div className="flex w-full items-center justify-between gap-1">
        <span
          className="truncate rounded-md px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wide"
          style={g.isStars ? { background: "#fbbf2426", color: "#fbbf24" } : { background: `${t.color}26`, color: t.color }}
        >
          {g.isStars ? "Звёзды" : g.isBasic ? "Обычный" : t.name}
        </span>
        {chance != null && <span className="shrink-0 text-[9px] font-bold text-white/80">{fmtChance(chance)}</span>}
        {selected && (
          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white text-black">
            <Check size={11} strokeWidth={4} />
          </span>
        )}
      </div>
      <GiftImg v={v} size={big ? 160 : 72} className={big ? "gd-float my-3" : "my-1.5"} />
      <div className={`w-full truncate font-bold leading-tight ${big ? "text-base" : "text-[11px]"}`}>{g.name}</div>
      {!g.isStars && (
        <div className={`w-full truncate font-semibold leading-tight ${big ? "text-sm" : "text-[10px]"}`} style={{ color: g.isBasic ? "#cbd5e1" : t.color }}>
          {g.isBasic ? g.en : m.name}
        </div>
      )}
      {!hidePrice && (
        <FloorLabel v={v} cur={cur} className={`mt-0.5 w-full truncate font-extrabold text-white/90 ${big ? "text-sm" : "text-[10px]"}`} />
      )}
      <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: g.isStars ? "#fbbf24" : t.color, opacity: 0.8 }} />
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
  const star = !!giftById[item.giftId].isStars;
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
            <Sparkles size={14} /> {star ? "Приз звёздами" : giftById[item.giftId].isBasic ? "Обычный подарок" : t.name} <Sparkles size={14} />
          </div>
          <h2 className="mb-4 text-3xl font-black">{title}</h2>
          <GiftCard v={item} cur={cur} big className="mx-auto w-52 p-4" />
          <div className="mt-5 grid gap-2">
            {star ? (
              <Btn variant="green" onClick={onKeep}>
                <Check size={16} /> Зачислено на баланс
              </Btn>
            ) : (
              <>
                <Btn variant="green" onClick={onKeep}>
                  <Package size={16} /> Забрать в инвентарь
                </Btn>
                <Btn variant="ghost" onClick={onSell}>
                  Продать за {money(toCur(item.price, cur), cur)}
                </Btn>
              </>
            )}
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

/* ================================================================== */
/*  SVG-ОБЛОЖКИ КЕЙСОВ                                                 */
/* ================================================================== */

/** Базовый сундук: корпус, крышка, металлические полосы и замок. Всё — в координатах 0..120. */
function ChestBase({ p, body, lid, trim, edge, lock = true, bands = true }) {
  return (
    <>
      <defs>
        <linearGradient id={`${p}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={body[0]} /><stop offset="1" stopColor={body[1]} />
        </linearGradient>
        <linearGradient id={`${p}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lid[0]} /><stop offset="1" stopColor={lid[1]} />
        </linearGradient>
        <linearGradient id={`${p}t`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={trim[0]} /><stop offset=".5" stopColor={trim[1]} /><stop offset="1" stopColor={trim[0]} />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="104" rx="42" ry="6" fill="#000" opacity=".45" />
      <rect x="20" y="54" width="80" height="46" rx="6" fill={`url(#${p}b)`} stroke={edge} strokeWidth="1.5" />
      <rect x="22" y="56" width="76" height="8" rx="3" fill="#fff" opacity=".12" />
      <path d="M16 56 L24 32 Q60 20 96 32 L104 56 Z" fill={`url(#${p}l)`} stroke={edge} strokeWidth="1.5" />
      <path d="M26 34 Q60 25 94 34" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2" />
      {bands && (
        <>
          <rect x="15" y="52" width="90" height="6" rx="2" fill={`url(#${p}t)`} />
          <rect x="30" y="30" width="7" height="70" rx="2" fill={`url(#${p}t)`} />
          <rect x="83" y="30" width="7" height="70" rx="2" fill={`url(#${p}t)`} />
          {[[33, 64], [33, 92], [86, 64], [86, 92]].map(([x, y]) => <circle key={`${x}${y}`} cx={x + 0.5} cy={y} r="1.6" fill="#fff" opacity=".7" />)}
        </>
      )}
      {lock && (
        <>
          <rect x="51" y="54" width="18" height="20" rx="4" fill={`url(#${p}t)`} stroke={edge} strokeWidth="1" />
          <circle cx="60" cy="62" r="3" fill="#111" />
          <rect x="59" y="63" width="2" height="6" fill="#111" />
        </>
      )}
    </>
  );
}

function Sparkle({ x, y, s = 1, c = "#fff" }) {
  return <path d={`M${x} ${y - 6 * s} L${x + 1.5 * s} ${y - 1.5 * s} L${x + 6 * s} ${y} L${x + 1.5 * s} ${y + 1.5 * s} L${x} ${y + 6 * s} L${x - 1.5 * s} ${y + 1.5 * s} L${x - 6 * s} ${y} L${x - 1.5 * s} ${y - 1.5 * s} Z`} fill={c} className="gd-blink" />;
}

function CaseArt({ id, size = 96 }) {
  const p = `ca-${id}-`;
  let art;
  switch (id) {
    case "c1": // картонная коробка со скотчем
      art = (
        <>
          <defs>
            <linearGradient id={`${p}f`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d6a56b" /><stop offset="1" stopColor="#8a5a2b" /></linearGradient>
            <linearGradient id={`${p}s`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#a06c35" /><stop offset="1" stopColor="#6b4320" /></linearGradient>
          </defs>
          <ellipse cx="60" cy="104" rx="40" ry="6" fill="#000" opacity=".45" />
          <path d="M18 44 L60 56 L60 102 L18 90 Z" fill={`url(#${p}f)`} />
          <path d="M60 56 L102 44 L102 90 L60 102 Z" fill={`url(#${p}s)`} />
          <path d="M18 44 L60 32 L102 44 L60 56 Z" fill="#e2b77f" />
          <path d="M18 44 L8 30 L50 20 L60 32 Z" fill="#c9965c" />
          <path d="M102 44 L112 30 L70 20 L60 32 Z" fill="#b9864d" />
          <path d="M39 38 L81 50 L81 58 L39 46 Z" fill="#e8d9a8" opacity=".85" />
          <path d="M60 56 L60 102" stroke="#5b3a1a" strokeOpacity=".4" />
          <path d="M28 70 l6 -6 l6 6 M31 64 v12" stroke="#5b3a1a" strokeWidth="2" fill="none" opacity=".6" />
          <path d="M70 84 h18" stroke="#5b3a1a" strokeWidth="2" opacity=".5" />
        </>
      );
      break;
    case "c2": // подарочная коробка с бантом
      art = (
        <>
          <defs>
            <linearGradient id={`${p}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f9a8d4" /><stop offset="1" stopColor="#be185d" /></linearGradient>
            <linearGradient id={`${p}r`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fde68a" /><stop offset=".5" stopColor="#f59e0b" /><stop offset="1" stopColor="#fde68a" /></linearGradient>
          </defs>
          <ellipse cx="60" cy="104" rx="40" ry="6" fill="#000" opacity=".45" />
          <rect x="22" y="50" width="76" height="50" rx="5" fill={`url(#${p}g)`} />
          <rect x="18" y="40" width="84" height="16" rx="4" fill="#f472b6" stroke="#9d174d" />
          <rect x="54" y="40" width="12" height="60" fill={`url(#${p}r)`} />
          <rect x="18" y="45" width="84" height="6" fill={`url(#${p}r)`} opacity=".9" />
          <path d="M60 40 C40 18 26 30 40 40 Z" fill={`url(#${p}r)`} stroke="#b45309" />
          <path d="M60 40 C80 18 94 30 80 40 Z" fill={`url(#${p}r)`} stroke="#b45309" />
          <circle cx="60" cy="40" r="6" fill="#f59e0b" stroke="#b45309" />
          {[[30, 72], [86, 86], [40, 90], [78, 64]].map(([x, y]) => <circle key={`${x}`} cx={x} cy={y} r="2.2" fill="#fff" opacity=".6" />)}
          <Sparkle x={100} y={24} s={0.8} />
        </>
      );
      break;
    case "c3": // деревянный ящик со сладостями
      art = (
        <>
          <ChestBase p={p} body={["#b45309", "#78350f"]} lid={["#d97706", "#92400e"]} trim={["#fecdd3", "#fb7185"]} edge="#451a03" lock={false} />
          {[0, 1, 2, 3].map((i) => <rect key={i} x={22 + i * 20} y="66" width="16" height="3" fill="#451a03" opacity=".35" />)}
          <line x1="72" y1="34" x2="86" y2="8" stroke="#fef3c7" strokeWidth="3" strokeLinecap="round" />
          <circle cx="88" cy="8" r="9" fill="#fb7185" stroke="#be123c" strokeWidth="1.5" />
          <path d="M82 8 a6 6 0 0 1 12 0 a3 3 0 0 1 -6 0" fill="none" stroke="#fff" strokeWidth="2" />
          <path d="M40 30 l6 -12 l6 12 z" fill="#facc15" stroke="#a16207" />
          <circle cx="56" cy="62" r="7" fill="#fb7185" stroke="#fff" strokeWidth="2" />
        </>
      );
      break;
    case "c4": // праздничный сундук с конфетти и звездой
      art = (
        <>
          <ChestBase p={p} body={["#7c3aed", "#3b0764"]} lid={["#a855f7", "#581c87"]} trim={["#fde68a", "#f59e0b"]} edge="#2e1065" />
          <path d="M60 4 L66 18 L81 18 L69 27 L73 41 L60 33 L47 41 L51 27 L39 18 L54 18 Z" fill="#facc15" stroke="#b45309" strokeWidth="1.5" style={{ filter: "drop-shadow(0 0 6px #fde047)" }} />
          {[[14, 20, "#22d3ee"], [104, 16, "#f472b6"], [20, 46, "#4ade80"], [100, 46, "#fde047"], [10, 70, "#f472b6"], [110, 74, "#22d3ee"]].map(([x, y, c], i) => (
            <rect key={i} x={x} y={y} width="5" height="9" rx="1" fill={c} transform={`rotate(${i * 37} ${x} ${y})`} />
          ))}
        </>
      );
      break;
    case "c5": // ледяной сундук
      art = (
        <>
          <ChestBase p={p} body={["#bae6fd", "#0369a1"]} lid={["#e0f2fe", "#38bdf8"]} trim={["#f8fafc", "#94a3b8"]} edge="#0c4a6e" />
          {[[30, 100], [44, 100], [74, 100], [90, 100]].map(([x, y], i) => <path key={i} d={`M${x - 3} ${y} L${x} ${y + 8 + (i % 2) * 4} L${x + 3} ${y} Z`} fill="#e0f2fe" opacity=".9" />)}
          {[[18, 18, 1], [100, 22, 0.8], [60, 10, 1.1]].map(([x, y, s], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${s})`} stroke="#e0f2fe" strokeWidth="1.6" strokeLinecap="round">
              {[0, 60, 120].map((a) => <line key={a} x1="-8" y1="0" x2="8" y2="0" transform={`rotate(${a})`} />)}
            </g>
          ))}
          <path d="M40 30 L46 18 L52 30 Z M68 28 L74 14 L80 28 Z" fill="#a5f3fc" opacity=".8" />
        </>
      );
      break;
    case "c6": // мистический сундук с рунами
      art = (
        <>
          <ChestBase p={p} body={["#4c1d95", "#1e1b4b"]} lid={["#6d28d9", "#2e1065"]} trim={["#c4b5fd", "#7c3aed"]} edge="#a855f7" />
          <g stroke="#e879f9" strokeWidth="1.5" fill="none" style={{ filter: "drop-shadow(0 0 4px #e879f9)" }}>
            <path d="M42 80 l4 -8 l4 8 M44 76 h4" />
            <path d="M72 72 v10 M68 76 l8 4" />
            <circle cx="60" cy="88" r="5" />
          </g>
          <circle cx="60" cy="62" r="4" fill="#e879f9" style={{ filter: "drop-shadow(0 0 6px #e879f9)" }} />
          {[[18, 26, 5], [102, 30, 4], [60, 8, 6]].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill="#c084fc" opacity=".8" className="gd-blink" style={{ filter: "drop-shadow(0 0 6px #a855f7)" }} />
          ))}
        </>
      );
      break;
    case "c7": // стальной сейф
      art = (
        <>
          <defs>
            <linearGradient id={`${p}m`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f1f5f9" /><stop offset=".5" stopColor="#94a3b8" /><stop offset="1" stopColor="#475569" /></linearGradient>
            <radialGradient id={`${p}d`}><stop offset="0" stopColor="#e2e8f0" /><stop offset="1" stopColor="#64748b" /></radialGradient>
          </defs>
          <ellipse cx="60" cy="106" rx="40" ry="6" fill="#000" opacity=".45" />
          <rect x="20" y="20" width="80" height="84" rx="8" fill={`url(#${p}m)`} stroke="#334155" strokeWidth="2" />
          <rect x="28" y="28" width="64" height="68" rx="5" fill="none" stroke="#334155" strokeWidth="1.5" />
          <circle cx="60" cy="58" r="16" fill={`url(#${p}d)`} stroke="#1e293b" strokeWidth="2" />
          {Array.from({ length: 12 }, (_, i) => <line key={i} x1="60" y1="44" x2="60" y2="47" stroke="#1e293b" transform={`rotate(${i * 30} 60 58)`} />)}
          <line x1="60" y1="58" x2="60" y2="46" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="78" y="76" width="10" height="16" rx="2" fill="#1e293b" />
          {[[24, 24], [96, 24], [24, 100], [96, 100]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.5" fill="#cbd5e1" stroke="#334155" />)}
          <Sparkle x={34} y={36} s={0.7} />
        </>
      );
      break;
    case "c8": // золотой сундук с самоцветами и монетами
      art = (
        <>
          <ChestBase p={p} body={["#b45309", "#78350f"]} lid={["#fbbf24", "#b45309"]} trim={["#fef3c7", "#f59e0b"]} edge="#78350f" />
          {[[33, 55, "#ef4444"], [60, 55, "#22c55e"], [86, 55, "#3b82f6"]].map(([x, y, c]) => (
            <path key={x} d={`M${x} ${y - 4} L${x + 4} ${y} L${x} ${y + 4} L${x - 4} ${y} Z`} fill={c} stroke="#fff" strokeWidth=".8" />
          ))}
          {[[14, 98], [22, 102], [100, 100], [108, 96]].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx="6" ry="3" fill="#fbbf24" stroke="#b45309" />
          ))}
          <Sparkle x={98} y={22} s={1} c="#fef3c7" />
          <Sparkle x={22} y={30} s={0.7} c="#fef3c7" />
        </>
      );
      break;
    case "c9": // кристальный сундук с бриллиантом и крыльями
      art = (
        <>
          <defs>
            <linearGradient id={`${p}w`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ecfeff" /><stop offset="1" stopColor="#67e8f9" /></linearGradient>
            <linearGradient id={`${p}dm`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ecfeff" /><stop offset=".5" stopColor="#22d3ee" /><stop offset="1" stopColor="#0e7490" /></linearGradient>
          </defs>
          <path d="M20 60 C0 50 -2 28 6 20 C10 34 18 38 26 40 C16 30 16 18 22 12 C26 28 32 34 38 40 Z" fill={`url(#${p}w)`} opacity=".9" />
          <path d="M100 60 C120 50 122 28 114 20 C110 34 102 38 94 40 C104 30 104 18 98 12 C94 28 88 34 82 40 Z" fill={`url(#${p}w)`} opacity=".9" />
          <ChestBase p={p} body={["#0891b2", "#164e63"]} lid={["#67e8f9", "#0e7490"]} trim={["#ecfeff", "#a5f3fc"]} edge="#083344" />
          <path d="M46 14 L74 14 L84 24 L60 46 L36 24 Z" fill={`url(#${p}dm)`} stroke="#ecfeff" strokeWidth="1.2" style={{ filter: "drop-shadow(0 0 8px #22d3ee)" }} />
          <path d="M36 24 H84 M46 14 L54 24 L60 46 L66 24 L74 14" stroke="#ecfeff" strokeWidth=".8" fill="none" opacity=".8" />
          <Sparkle x={88} y={10} s={0.9} />
        </>
      );
      break;
    default: // c10 — Durov Elite: чёрное золото, корона, неон
      art = (
        <>
          <defs>
            <linearGradient id={`${p}cr`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fef3c7" /><stop offset="1" stopColor="#d97706" /></linearGradient>
            <linearGradient id={`${p}w`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#b45309" /></linearGradient>
          </defs>
          <path d="M20 62 C0 52 -2 30 6 22 C10 36 18 40 26 42 C16 32 16 20 22 14 C26 30 32 36 38 42 Z" fill={`url(#${p}w)`} />
          <path d="M100 62 C120 52 122 30 114 22 C110 36 102 40 94 42 C104 32 104 20 98 14 C94 30 88 36 82 42 Z" fill={`url(#${p}w)`} />
          <ChestBase p={p} body={["#27272a", "#09090b"]} lid={["#3f3f46", "#18181b"]} trim={["#fde68a", "#d97706"]} edge="#22d3ee" />
          <path d="M20 54 H100" stroke="#22d3ee" strokeWidth="1" style={{ filter: "drop-shadow(0 0 4px #22d3ee)" }} />
          <path d="M38 30 L42 8 L52 20 L60 4 L68 20 L78 8 L82 30 Z" fill={`url(#${p}cr)`} stroke="#92400e" strokeWidth="1.5" style={{ filter: "drop-shadow(0 0 8px #fbbf24)" }} />
          {[[42, 8, "#ef4444"], [60, 4, "#22d3ee"], [78, 8, "#22c55e"]].map(([x, y, c]) => <circle key={x} cx={x} cy={y} r="3" fill={c} stroke="#fff" strokeWidth=".8" />)}
          <rect x="40" y="26" width="40" height="5" rx="2" fill="#fde68a" />
          <Sparkle x={100} y={70} s={0.8} c="#fde68a" />
          <Sparkle x={18} y={76} s={0.6} c="#67e8f9" />
        </>
      );
  }
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className="overflow-visible" aria-hidden="true">
      {art}
    </svg>
  );
}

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
              <div className="gd-float relative my-2 flex justify-center" style={{ filter: `drop-shadow(0 8px 18px ${cs.color[0]}88)` }}>
                <CaseArt id={cs.id} size={92} />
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
                    <GiftImg v={d} size={22} className="rounded-full" />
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
  const { cur, spend, credit, addItems, sellItem, sfx, freeCases, consumeFreeCase, bumpStat } = useApp();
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
    c.drops.forEach((d) => { const t = giftById[d.giftId].isStars ? "stars" : getModel(d).tier; s[t] = (s[t] || 0) + d.chance; });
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
    if (win.starPrize) credit(win.price, "stars"); // приз звёздами — сразу на баланс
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
    const drop = rollFrom(c.drops);
    const starPrize = !!giftById[drop.giftId].isStars;
    const win = starPrize ? { ...drop, uid: uid(), starPrize } : makeItem(drop);
    if (!starPrize) addItems([win]); // подарок сразу в инвентаре — не потеряется при уходе со страницы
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
        <CaseArt id={c.id} size={44} />
        <div>
          <div className="text-lg font-black leading-none">{c.name}</div>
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

      <div className={`${glass} grid grid-cols-3 gap-1 p-2 text-center`}>
        {[...(tierShare.stars ? ["stars"] : []), ...TIER_ORDER].map((t) => (
          <div key={t}>
            <div className="text-[9px] font-bold uppercase" style={{ color: t === "stars" ? "#fbbf24" : TIERS[t].color }}>
              {t === "stars" ? "Звёзды" : TIERS[t].name}
            </div>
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
    <Sheet open={open} onClose={onClose} title={g ? g.name : "Выбор цели"}>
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
                <GiftImg v={{ giftId: gg.id, mi: cheapestMi(gg), price: gg.models[cheapestMi(gg)].price }} size={56} />
                <span className="w-full truncate text-[11px] font-bold">{gg.name}</span>
                <span className="text-[10px] text-white/45">{gg.isBasic ? "Цена" : "Floor"} {money(toCur(gg.models[cheapestMi(gg)].price, cur), cur)}</span>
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
                ? view.items.length ? view.items.map((i) => <GiftImg key={i.uid} v={i} size={30} className="rounded-lg" />) : <span className="text-white/20">?</span>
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
                : view.target ? <GiftImg v={view.target} size={40} /> : <span className="text-2xl text-white/25">+</span>}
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
/*  САМОЛЁТ — БОНУСЫ, РАКЕТЫ И ПОСАДКА НА АВИАНОСЕЦ                    */
/* ================================================================== */

const AV = { W: 360, H: 230, SEA: 182, SX: 46, SY: 156, DECK_Y: 152, SHIP_W: 88, SPEED: 95, GAP: 74 };
const AV_MAX = 20;
const AV_RTP = 0.95;
// Исходы раунда. На экране игроку не показываются, но математика честная: RTP = 95%.
const OUT_P = { land: 0.47, shot: 0.15, under: 0.2, over: 0.18 };
// Иксы посадки: 1.5, 2.0 … 20.0, веса ∝ x^-k; k подбирается так, чтобы RTP был ровно AV_RTP.
const LAND_VALUES = Array.from({ length: (AV_MAX - 1.5) / 0.5 + 1 }, (_, i) => 1.5 + i * 0.5);
const landEv = (k) => {
  let s = 0, w = 0;
  for (const v of LAND_VALUES) { const wi = Math.pow(v, -k); s += wi * v; w += wi; }
  return s / w;
};
const AV_K = (() => {
  const target = AV_RTP / OUT_P.land;
  let lo = 0, hi = 15;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (landEv(m) > target) lo = m; else hi = m; }
  return (lo + hi) / 2;
})();
const LAND_DIST = (() => {
  const w = LAND_VALUES.map((v) => Math.pow(v, -AV_K));
  const s = w.reduce((a, b) => a + b, 0);
  return LAND_VALUES.map((v, i) => ({ v, p: w[i] / s }));
})();
const sampleLand = () => {
  let r = Math.random();
  for (const d of LAND_DIST) { r -= d.p; if (r <= 0) return d.v; }
  return LAND_VALUES[0];
};

const BONUS = { p1: { label: "+0.5x", add: 1 }, p2: { label: "+1x", add: 2 }, p4: { label: "+2x", add: 4 }, mul: { label: "×2" } };

/** Цепочка бонусов от fromH до toH (в половинках икса: 2 = x1.00). */
function buildSteps(fromH, toH, maxSteps = 8) {
  const make = (greedy) => {
    const steps = [];
    let c = fromH;
    while (c < toH) {
      const opts = [];
      if (c * 2 <= toH) opts.push(["mul", 3]);
      if (c + 4 <= toH) opts.push(["p4", 2]);
      if (c + 2 <= toH) opts.push(["p2", 2]);
      opts.push(["p1", 1]);
      let pick = opts[0][0];
      if (!greedy) {
        let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
        for (const [k, w] of opts) { r -= w; if (r <= 0) { pick = k; break; } }
      }
      c = pick === "mul" ? c * 2 : c + BONUS[pick].add;
      steps.push({ kind: "bonus", label: BONUS[pick].label, value: c / 2 });
    }
    return steps;
  };
  for (let i = 0; i < 40; i++) { const s = make(false); if (s.length <= maxSteps) return s; }
  return make(true);
}

/** Исход полёта определяется до взлёта; бонусы и ракеты на пути — его визуализация. */
function rollFlight() {
  const r = Math.random();
  const type = r < OUT_P.land ? "land" : r < OUT_P.land + OUT_P.shot ? "shot" : r < OUT_P.land + OUT_P.shot + OUT_P.under ? "under" : "over";
  let x = sampleLand();
  if (type === "over") x = Math.min(AV_MAX, Math.round(x * (1.4 + Math.random()) * 2) / 2);
  const T = Math.round(x * 2);
  const rocketP = type === "under" ? 0.6 : type === "shot" ? 0 : 0.3;
  let events;
  if (Math.random() < rocketP && T >= 3) {
    // ракета режет икс вдвое: набираем vPre, после попадания vPre/2, затем добираем до цели
    const vPre = 2 + Math.floor(Math.random() * (Math.min(AV_MAX, T) - 1));
    events = [...buildSteps(2, vPre * 2, 5), { kind: "rocket", label: "÷2", value: vPre / 2 }, ...buildSteps(vPre, T, 5)];
  } else {
    events = buildSteps(2, T);
  }
  if (type === "shot") {
    const k = Math.floor(Math.random() * (events.length + 1));
    events = [...events.slice(0, k), { kind: "kill", label: "💥", value: k ? events[k - 1].value : 1 }];
  }
  return { type, x: events.length ? events[events.length - 1].value : 1, events };
}

function yAt(kf, X) {
  if (X <= kf[0][0]) return kf[0][1];
  for (let i = 1; i < kf.length; i++) {
    const [x0, y0] = kf[i - 1];
    const [x1, y1] = kf[i];
    if (X <= x1) {
      const t = (X - x0) / (x1 - x0 || 1);
      const s = (t + t * t * (3 - 2 * t)) / 2;
      return y0 + (y1 - y0) * s;
    }
  }
  return kf[kf.length - 1][1];
}

/** Раскладка мира: события на пути, траектория (ключевые точки), позиция корабля. */
function layoutFlight(f) {
  const evs = f.events.map((e, i) => ({ ...e, X: 160 + i * AV.GAP }));
  const lastX = evs.length ? evs[evs.length - 1].X : 100;
  let y = 108;
  const kf = [[AV.SX, AV.SY], [AV.SX + 64, y]];
  for (const e of evs) {
    e.Y = y;
    kf.push([e.X, y]);
    if (e.kind === "kill") { kf.push([e.X + 46, AV.SEA + 6]); break; }
    y = e.kind === "rocket" ? clamp(y + 36, 60, 150) : clamp(y - 12 - Math.random() * 8, 34, 140);
    kf.push([e.X + 30, y]);
  }
  const shipX = lastX + 210;
  let endX;
  if (f.type === "shot") {
    endX = kf[kf.length - 1][0];
  } else if (f.type === "land") {
    endX = shipX + 22 + Math.random() * 40;
    kf.push([shipX - 46, Math.min(y, 120)]);
    kf.push([endX, AV.DECK_Y]);
  } else if (f.type === "under") {
    endX = lastX + 95 + Math.random() * 60;
    kf.push([endX, AV.SEA + 6]);
  } else {
    const hy = Math.min(y, 70);
    kf.push([shipX + 20, hy]);
    kf.push([shipX + AV.SHIP_W + 40, hy + 25]);
    endX = shipX + AV.SHIP_W + 120;
    kf.push([endX, AV.SEA + 6]);
  }
  // ракеты-обманки: пролетают мимо, ничего не меняют
  const decor = [];
  evs.forEach((e) => {
    const X = e.X + AV.GAP / 2;
    if (e.kind !== "kill" && X < endX - 20 && Math.random() < 0.45) {
      const dy = (Math.random() < 0.5 ? -1 : 1) * (38 + Math.random() * 12);
      decor.push({ X, Y: clamp(yAt(kf, X) + dy, 22, 168) });
    }
  });
  return { evs, kf, shipX, endX, decor, worldW: Math.max(AV.W, shipX + AV.SHIP_W + 150), dur: ((endX - AV.SX) / AV.SPEED) * 1000 };
}
const IDLE_LAYOUT = { evs: [], kf: [[AV.SX, AV.SY]], shipX: 250, endX: AV.SX, decor: [], worldW: AV.W, dur: 0 };
const timeAtX = (X) => ((X - AV.SX) / AV.SPEED) * 1000;

/* ---------- Отрисовка сцены на Canvas ---------- */
const hash01 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const lerp = (a, b, k) => a + (b - a) * k;
const mixHex = (a, b, k) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], k))).join(",")})`;
};

function drawCloud(ctx, x, y, s, a) {
  const puffs = [[0, 0, 14], [12, -6, 12], [24, 0, 13], [8, 5, 11], [-10, 4, 9], [34, 5, 9]];
  for (const [dx, dy, r] of puffs) {
    const g = ctx.createRadialGradient(x + dx * s, y + dy * s - r * s * 0.3, 1, x + dx * s, y + dy * s, r * s);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.7, `rgba(226,232,255,${a * 0.75})`);
    g.addColorStop(1, "rgba(200,210,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShip(ctx, x0, sec) {
  const D = AV.DECK_Y;
  const S = AV.SEA;
  const W = AV.SHIP_W;
  // корпус
  const hull = ctx.createLinearGradient(0, D, 0, S + 8);
  hull.addColorStop(0, "#64748b");
  hull.addColorStop(0.6, "#334155");
  hull.addColorStop(1, "#0f172a");
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(x0 - 10, D + 3);
  ctx.lineTo(x0 + W + 12, D + 3);
  ctx.lineTo(x0 + W - 2, S + 8);
  ctx.lineTo(x0 + 6, S + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#b91c1c"; // ватерлиния
  ctx.fillRect(x0 + 2, S - 1, W - 2, 3);
  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.font = "bold 8px sans-serif";
  ctx.fillText("77", x0 + 6, D + 14);
  // палуба
  ctx.fillStyle = "#3f4a5c";
  ctx.fillRect(x0 - 12, D - 2, W + 26, 5);
  ctx.strokeStyle = "rgba(255,255,255,.9)";
  ctx.lineWidth = 0.8;
  ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(x0 - 6, D + 0.5); ctx.lineTo(x0 + W - 24, D + 0.5); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(x0 - 10, D - 1.6); ctx.lineTo(x0 + W + 10, D - 1.6); ctx.moveTo(x0 - 10, D + 2.6); ctx.lineTo(x0 + W + 10, D + 2.6); ctx.stroke();
  // тросы аэрофинишера
  ctx.strokeStyle = "rgba(226,232,240,.6)";
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x0 + 8 + i * 7, D - 2); ctx.lineTo(x0 + 10 + i * 7, D + 3); ctx.stroke(); }
  // огни посадки вдоль палубы (бегущая волна)
  for (let i = 0; i < 9; i++) {
    const on = (Math.sin(sec * 6 - i * 0.7) + 1) / 2;
    ctx.fillStyle = `rgba(74,222,128,${0.25 + on * 0.75})`;
    ctx.beginPath(); ctx.arc(x0 - 8 + i * 12, D - 2.5, 0.9, 0, Math.PI * 2); ctx.fill();
  }
  // надстройка («остров»)
  const ix = x0 + W - 26;
  const isl = ctx.createLinearGradient(ix, 0, ix + 16, 0);
  isl.addColorStop(0, "#94a3b8");
  isl.addColorStop(1, "#475569");
  ctx.fillStyle = isl;
  ctx.fillRect(ix, D - 24, 16, 22);
  ctx.fillRect(ix + 3, D - 31, 9, 8);
  ctx.fillStyle = "#7dd3fc";
  for (let i = 0; i < 3; i++) ctx.fillRect(ix + 2 + i * 4.6, D - 20, 3, 2.4);
  ctx.fillStyle = "#e0f2fe";
  ctx.fillRect(ix + 4, D - 29, 7, 2);
  // мачта и радар
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(ix + 8, D - 31); ctx.lineTo(ix + 8, D - 44); ctx.stroke();
  const rw = Math.abs(Math.cos(sec * 2.2)) * 7 + 1;
  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath(); ctx.ellipse(ix + 8, D - 38, rw, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  // сигнальные огни
  const blink = Math.sin(sec * 5) > 0.2;
  ctx.fillStyle = blink ? "#ef4444" : "rgba(239,68,68,.25)";
  ctx.beginPath(); ctx.arc(ix + 8, D - 45, 1.8, 0, Math.PI * 2); ctx.fill();
  if (blink) {
    const g = ctx.createRadialGradient(ix + 8, D - 45, 0, ix + 8, D - 45, 8);
    g.addColorStop(0, "rgba(239,68,68,.6)"); g.addColorStop(1, "rgba(239,68,68,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ix + 8, D - 45, 8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = Math.sin(sec * 3 + 1) > 0 ? "#22c55e" : "rgba(34,197,94,.3)";
  ctx.beginPath(); ctx.arc(x0 + W + 10, D - 3, 1.4, 0, Math.PI * 2); ctx.fill();
  if (Math.sin(sec * 9) > 0.92) {
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(x0 - 10, D - 3, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlane(ctx, x, y, ang, killed, sec, thrust) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  // реактивное пламя
  if (thrust) {
    const len = 7 + Math.sin(sec * 40) * 1.5 + hash01(Math.floor(sec * 30)) * 2;
    const fl = ctx.createLinearGradient(-16, 0, -16 - len, 0);
    fl.addColorStop(0, "rgba(255,255,255,.95)");
    fl.addColorStop(0.3, "rgba(253,186,116,.9)");
    fl.addColorStop(1, "rgba(249,115,22,0)");
    ctx.fillStyle = fl;
    ctx.beginPath(); ctx.moveTo(-15, -1.8); ctx.lineTo(-16 - len, 0); ctx.lineTo(-15, 1.8); ctx.closePath(); ctx.fill();
  }
  // нижнее крыло (дальнее)
  ctx.fillStyle = killed ? "#7f1d1d" : "#64748b";
  ctx.beginPath(); ctx.moveTo(2, 1); ctx.lineTo(-7, 9); ctx.lineTo(-11, 9); ctx.lineTo(-6, 1); ctx.closePath(); ctx.fill();
  // фюзеляж
  const body = ctx.createLinearGradient(0, -4, 0, 4);
  body.addColorStop(0, killed ? "#fecaca" : "#f8fafc");
  body.addColorStop(0.55, killed ? "#ef4444" : "#cbd5e1");
  body.addColorStop(1, killed ? "#7f1d1d" : "#475569");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.bezierCurveTo(11, -3.4, -8, -3.6, -15, -2.2);
  ctx.lineTo(-17, 0);
  ctx.lineTo(-15, 2.2);
  ctx.bezierCurveTo(-8, 3.6, 11, 3.2, 16, 0);
  ctx.closePath();
  ctx.fill();
  // киль
  ctx.fillStyle = killed ? "#991b1b" : "#94a3b8";
  ctx.beginPath(); ctx.moveTo(-9, -2); ctx.lineTo(-15, -10); ctx.lineTo(-18, -10); ctx.lineTo(-15, -1.5); ctx.closePath(); ctx.fill();
  // верхнее крыло (ближнее)
  ctx.fillStyle = killed ? "#b91c1c" : "#e2e8f0";
  ctx.beginPath(); ctx.moveTo(3, -0.5); ctx.lineTo(-6, -11); ctx.lineTo(-10, -11); ctx.lineTo(-6, -0.5); ctx.closePath(); ctx.fill();
  // фонарь кабины
  const cp = ctx.createLinearGradient(5, -3, 10, 0);
  cp.addColorStop(0, "#e0f2fe"); cp.addColorStop(1, "#0284c7");
  ctx.fillStyle = cp;
  ctx.beginPath(); ctx.ellipse(7.5, -1.8, 3.4, 1.5, -0.15, 0, Math.PI * 2); ctx.fill();
  // неоновая кромка
  ctx.strokeStyle = killed ? "rgba(248,113,113,.9)" : "rgba(34,211,238,.9)";
  ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.bezierCurveTo(11, 3.2, -8, 3.6, -15, 2.2); ctx.stroke();
  // огонь на подбитом самолёте
  if (killed) {
    for (let i = 0; i < 4; i++) {
      const r = 2 + hash01(i + Math.floor(sec * 20)) * 2.5;
      ctx.fillStyle = i % 2 ? "rgba(251,146,60,.85)" : "rgba(253,224,71,.85)";
      ctx.beginPath(); ctx.arc(-4 + i * 3, -2 - hash01(i * 7 + Math.floor(sec * 25)) * 3, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawMissile(ctx, x, y, sec, seed) {
  // дымный след (ракета летит влево — след справа)
  for (let i = 1; i <= 7; i++) {
    const a = 0.32 - i * 0.04;
    ctx.fillStyle = `rgba(203,213,225,${a})`;
    ctx.beginPath(); ctx.arc(x + 12 + i * 5, y + Math.sin(sec * 8 + i + seed) * 1.2, 1.6 + i * 0.6, 0, Math.PI * 2); ctx.fill();
  }
  // огненный хвост
  const len = 8 + Math.sin(sec * 45 + seed) * 2;
  const fl = ctx.createLinearGradient(9, 0, 9 + len, 0);
  fl.addColorStop(0, "rgba(255,255,255,1)");
  fl.addColorStop(0.35, "rgba(251,146,60,.95)");
  fl.addColorStop(1, "rgba(239,68,68,0)");
  ctx.save();
  ctx.translate(0, y);
  ctx.fillStyle = fl;
  ctx.beginPath(); ctx.moveTo(x + 9, -2); ctx.lineTo(x + 9 + len, 0); ctx.lineTo(x + 9, 2); ctx.closePath(); ctx.fill();
  // корпус
  const b = ctx.createLinearGradient(0, -2.5, 0, 2.5);
  b.addColorStop(0, "#f8fafc"); b.addColorStop(1, "#64748b");
  ctx.fillStyle = b;
  ctx.fillRect(x - 8, -2.3, 17, 4.6);
  ctx.fillStyle = "#dc2626";
  ctx.beginPath(); ctx.moveTo(x - 14, 0); ctx.lineTo(x - 8, -2.3); ctx.lineTo(x - 8, 2.3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#1e293b";
  ctx.beginPath(); ctx.moveTo(x + 5, -2.3); ctx.lineTo(x + 10, -6); ctx.lineTo(x + 10, -2.3); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 5, 2.3); ctx.lineTo(x + 10, 6); ctx.lineTo(x + 10, 2.3); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawExplosion(ctx, x, y, age, seed) {
  const k = clamp(age / 900, 0, 1);
  // вспышка
  const fr = 6 + k * 26;
  const g = ctx.createRadialGradient(x, y, 0, x, y, fr);
  g.addColorStop(0, `rgba(255,255,255,${(1 - k) ** 2})`);
  g.addColorStop(0.35, `rgba(253,224,71,${(1 - k) * 0.9})`);
  g.addColorStop(0.7, `rgba(249,115,22,${(1 - k) * 0.7})`);
  g.addColorStop(1, "rgba(239,68,68,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, fr, 0, Math.PI * 2); ctx.fill();
  // дымовое кольцо
  ctx.strokeStyle = `rgba(148,163,184,${0.5 * (1 - k)})`;
  ctx.lineWidth = 3 * (1 - k) + 0.5;
  ctx.beginPath(); ctx.arc(x, y, 8 + k * 34, 0, Math.PI * 2); ctx.stroke();
  // обломки
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + hash01(seed + i) * 0.5;
    const d = (12 + hash01(seed * 3 + i) * 30) * k;
    ctx.fillStyle = i % 3 ? `rgba(251,146,60,${1 - k})` : `rgba(30,41,59,${1 - k})`;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d + k * k * 10, 1.8 * (1 - k) + 0.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSplash(ctx, x, age) {
  const S = AV.SEA;
  const k = clamp(age / 1100, 0, 1);
  for (let i = 0; i < 18; i++) {
    const vx = (hash01(i) - 0.5) * 44;
    const vy = -26 - hash01(i + 40) * 34;
    const px = x + vx * k;
    const py = S + vy * k + 70 * k * k;
    if (py > S + 2) continue;
    ctx.fillStyle = `rgba(224,242,254,${1 - k})`;
    ctx.beginPath(); ctx.arc(px, py, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  for (let r = 0; r < 3; r++) {
    const rk = clamp(age / 1600 - r * 0.25, 0, 1);
    if (rk <= 0 || rk >= 1) continue;
    ctx.strokeStyle = `rgba(186,230,253,${0.7 * (1 - rk)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(x, S + 3, 6 + rk * 30, 1.5 + rk * 4, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawBonus(ctx, e, sec) {
  const r = 10;
  const g = ctx.createRadialGradient(e.X, e.Y, 0, e.X, e.Y, r * 2);
  g.addColorStop(0, "rgba(134,239,172,.55)");
  g.addColorStop(1, "rgba(34,197,94,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(e.X, e.Y, r * 2 * (1 + Math.sin(sec * 4) * 0.08), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#14532d";
  ctx.beginPath(); ctx.arc(e.X, e.Y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#4ade80";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.lineDashOffset = -sec * 12;
  ctx.beginPath(); ctx.arc(e.X, e.Y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#dcfce7";
  ctx.font = "900 7.5px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(e.label, e.X, e.Y + 0.5);
}

function drawAviaFrame(ctx, st, now) {
  const { flight, t = 0, phase } = st;
  const L = flight?.L || IDLE_LAYOUT;
  const f = flight?.f;
  const done = phase === "result";
  const sec = now / 1000;
  const W = AV.W;
  const H = AV.H;
  const S = AV.SEA;
  const planeX = flight ? Math.min(L.endX, AV.SX + (AV.SPEED * t) / 1000) : AV.SX;
  const planeY = flight ? yAt(L.kf, planeX) : AV.SY;
  const killEv = L.evs.find((e) => e.kind === "kill");
  const killed = !!killEv && planeX >= killEv.X;
  let ang = flight ? Math.atan2(yAt(L.kf, planeX + 3) - yAt(L.kf, planeX - 3), 6) : -0.12;
  if (killed) ang = (planeX - killEv.X) * 0.12;
  if (done && f?.type === "land") ang = 0;
  const camX = clamp(planeX - 120, 0, L.worldW - W);
  const alt = clamp((AV.SY - planeY) / 130, 0, 1);
  const inWater = done && f && f.type !== "land";
  const sinceEnd = done && st.resultAt ? now - st.resultAt : 0;
  const tFx = done ? L.dur + sinceEnd : t; // время эффектов продолжает идти и после конца раунда

  // небо: темнее с набором высоты
  const sky = ctx.createLinearGradient(0, 0, 0, S);
  sky.addColorStop(0, mixHex("#1a2456", "#060a1f", alt));
  sky.addColorStop(0.55, mixHex("#4b3f8c", "#27306b", alt));
  sky.addColorStop(1, mixHex("#f59e6b", "#c46a72", alt * 0.6));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, S);
  for (let i = 0; i < 40; i++) {
    const sx = (hash01(i) * W * 2 - camX * 0.05) % W;
    ctx.fillStyle = `rgba(255,255,255,${(0.15 + 0.5 * alt) * (0.5 + 0.5 * Math.sin(sec * 2 + i))})`;
    ctx.fillRect((sx + W) % W, hash01(i + 99) * 80, 1, 1);
  }
  // солнце у горизонта
  const sunX = 290 - camX * 0.03;
  const sun = ctx.createRadialGradient(sunX, S - 8, 2, sunX, S - 8, 70);
  sun.addColorStop(0, "rgba(255,237,180,.95)");
  sun.addColorStop(0.15, "rgba(253,186,116,.6)");
  sun.addColorStop(1, "rgba(253,186,116,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, S);
  // параллакс-облака: дальние → ближние
  [[0.12, 34, 0.9, 0.22], [0.3, 62, 1.1, 0.32], [0.6, 96, 1.3, 0.42]].forEach(([fz, cy, sc, a], li) => {
    const off = camX * fz;
    const span = 150;
    const k0 = Math.floor(off / span) - 1;
    for (let k = k0; k < k0 + 5; k++) {
      const x = k * span + hash01(k * 7 + li * 31) * 70 - off;
      drawCloud(ctx, x, cy + hash01(k * 13 + li) * 18, sc * (0.8 + hash01(k + li * 5) * 0.4), a);
    }
  });
  // море
  const sea = ctx.createLinearGradient(0, S, 0, H);
  sea.addColorStop(0, "#1d4f8f");
  sea.addColorStop(1, "#020617");
  ctx.fillStyle = sea;
  ctx.fillRect(0, S, W, H - S);
  // солнечная дорожка
  const path = ctx.createLinearGradient(sunX - 30, 0, sunX + 30, 0);
  path.addColorStop(0, "rgba(253,186,116,0)");
  path.addColorStop(0.5, "rgba(253,186,116,.28)");
  path.addColorStop(1, "rgba(253,186,116,0)");
  ctx.fillStyle = path;
  ctx.fillRect(sunX - 30, S, 60, H - S);
  // волны
  for (let r = 0; r < 6; r++) {
    const wy = S + 2 + r * r * 1.6 + r * 3;
    ctx.strokeStyle = `rgba(147,197,253,${0.42 - r * 0.05})`;
    ctx.lineWidth = 0.8 + r * 0.15;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 5) {
      const y = wy + Math.sin((x + camX * (0.8 + r * 0.05)) * (0.09 - r * 0.008) + sec * (1.6 + r * 0.25)) * (0.8 + r * 0.45);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // блики
  for (let i = 0; i < 26; i++) {
    const gx = (hash01(i * 3) * W * 1.5 - camX * 0.9) % W;
    const gy = S + 4 + hash01(i * 5) * (H - S - 8);
    const a = Math.pow((Math.sin(sec * 2.5 + i * 1.7) + 1) / 2, 6);
    ctx.fillStyle = `rgba(255,255,255,${a * 0.9})`;
    ctx.fillRect((gx + W) % W, gy, 3 + hash01(i) * 3, 0.8);
  }

  // ---------- мир (сдвиг камерой) ----------
  ctx.save();
  ctx.translate(-camX, 0);
  // стартовая площадка
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(0, 160, 66, 24);
  ctx.fillStyle = "#64748b";
  ctx.fillRect(0, 157, 66, 4);
  ctx.strokeStyle = "#475569";
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(4 + i * 14, 161); ctx.lineTo(10 + i * 14, 184); ctx.stroke(); }
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = Math.sin(sec * 6 - i) > 0 ? "#22d3ee" : "rgba(34,211,238,.25)";
    ctx.beginPath(); ctx.arc(6 + i * 13, 158, 1.3, 0, Math.PI * 2); ctx.fill();
  }
  drawShip(ctx, L.shipX, sec);

  // бонусы
  for (const e of L.evs) {
    if (e.kind !== "bonus") continue;
    if (planeX < e.X) drawBonus(ctx, e, sec);
    else if (planeX - e.X < 60) {
      const age = planeX - e.X;
      ctx.fillStyle = `rgba(74,222,128,${1 - age / 60})`;
      ctx.font = "900 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(e.label, e.X, e.Y - 12 - age * 0.5);
    }
  }
  // ракеты навстречу и взрывы
  if (flight) {
    L.evs.forEach((e, i) => {
      if (e.kind === "bonus") return;
      const tE = timeAtX(e.X);
      if (tFx < tE - 1700) return;
      if (tFx < tE) drawMissile(ctx, e.X + (tE - tFx) * 0.13, e.Y, sec, i);
      else if (tFx - tE < 900) {
        drawExplosion(ctx, e.X, e.Y, tFx - tE, i * 17);
        if (e.kind === "rocket") {
          ctx.fillStyle = `rgba(248,113,113,${1 - (tFx - tE) / 900})`;
          ctx.font = "900 11px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("÷2", e.X, e.Y - 20 - (tFx - tE) / 60);
        }
      }
    });
    L.decor.forEach((d, i) => {
      const tD = timeAtX(d.X);
      if (tFx > tD - 1700 && tFx < tD + 1700) drawMissile(ctx, d.X + (tD - tFx) * 0.13, d.Y, sec, 50 + i);
    });
  }

  // реактивный след / дым
  if (flight && !(inWater && planeX >= L.endX)) {
    const from = Math.max(AV.SX, planeX - 150);
    for (let x = planeX - 14; x > from; x -= 4) {
      const k = (planeX - x) / 150;
      const y = yAt(L.kf, x);
      ctx.fillStyle = killed && x > killEv.X ? `rgba(30,41,59,${0.55 * (1 - k)})` : `rgba(226,232,240,${0.28 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(x + Math.sin(x * 0.3 + sec * 3) * k * 2, y + k * 3, 1 + k * 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // самолёт
  if (!(inWater && planeX >= L.endX)) {
    const bob = !flight ? Math.sin(sec * 2) * 0.6 : 0;
    drawPlane(ctx, planeX, planeY - 3 + bob, ang, killed, sec, !!flight && !done && !killed);
  }
  // брызги
  if (inWater) drawSplash(ctx, L.endX, sinceEnd);
  ctx.restore();

  // виньетка
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,.35)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function AviaCanvas({ flight, t, phase }) {
  const ref = useRef(null);
  const st = useRef({});
  st.current.flight = flight;
  st.current.t = t;
  if (st.current.phase !== phase) {
    st.current.phase = phase;
    if (phase === "result") st.current.resultAt = performance.now();
  }
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv.getContext("2d");
    let raf;
    const loop = (now) => {
      const r = cv.getBoundingClientRect();
      if (r.width > 0) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.round(r.width * dpr);
        const h = Math.round(r.height * dpr);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        ctx.setTransform(w / AV.W, 0, 0, h / AV.H, 0, 0);
        drawAviaFrame(ctx, st.current, now);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

function AviaScene({ flight, t, phase }) {
  const L = flight?.L || IDLE_LAYOUT;
  const f = flight?.f;
  const done = phase === "result";
  const planeX = flight ? Math.min(L.endX, AV.SX + (AV.SPEED * t) / 1000) : AV.SX;
  const planeY = flight ? yAt(L.kf, planeX) : AV.SY;
  const killEv = L.evs.find((e) => e.kind === "kill");
  const killed = !!killEv && planeX >= killEv.X;
  const camX = clamp(planeX - 120, 0, L.worldW - AV.W);
  let curX = 1;
  for (const e of L.evs) if (planeX >= e.X) curX = e.value;
  const inWater = done && f && f.type !== "land";
  const distM = flight && !done ? Math.max(0, Math.round((L.shipX - planeX) / 3)) : null;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0b1433]" style={{ aspectRatio: `${AV.W}/${AV.H}` }}>
      <AviaCanvas flight={flight} t={t} phase={phase} />

      {/* множитель над самолётом */}
      {flight && !inWater && (
        <div
          className={`pointer-events-none absolute -translate-x-1/2 rounded-md px-1.5 py-0.5 text-[11px] font-black tabular-nums ${killed ? "bg-rose-600/70 text-white" : "bg-black/55 text-white"}`}
          style={{ left: `${(clamp(planeX - camX, 20, AV.W - 20) / AV.W) * 100}%`, top: `${(clamp(planeY - 28, 4, AV.H - 20) / AV.H) * 100}%` }}
        >
          x{curX.toFixed(2)}
        </div>
      )}

      {/* HUD */}
      {flight && !done && (
        <div className="pointer-events-none absolute inset-x-3 top-2 flex items-start justify-between">
          <div className="rounded-xl bg-black/45 px-2.5 py-1 text-2xl font-black tabular-nums text-white drop-shadow-[0_0_12px_rgba(34,211,238,0.7)]">
            x{curX.toFixed(2)}
          </div>
          {distM != null && <div className="rounded-lg bg-black/45 px-2 py-1 text-[11px] font-bold text-white/80">🚢 {distM} м</div>}
        </div>
      )}
      {!flight && (
        <div className="pointer-events-none absolute inset-x-0 top-6 text-center text-xs font-bold uppercase tracking-[0.2em] text-white/50">
          Собирай иксы · уворачивайся от ракет · садись на палубу
        </div>
      )}
      {done && f && (
        <div className="gd-pop pointer-events-none absolute inset-x-0 top-5 text-center">
          {f.type === "land" ? (
            <>
              <div className="text-4xl font-black text-emerald-300 drop-shadow-[0_0_18px_rgba(52,211,153,0.8)]">x{f.x.toFixed(2)}</div>
              <div className="text-xs font-extrabold uppercase tracking-widest text-emerald-200">Посадка!</div>
            </>
          ) : (
            <>
              <div className="text-3xl font-black text-rose-400 drop-shadow-[0_0_18px_rgba(244,63,94,0.8)]">
                {f.type === "under" ? "Недолёт" : f.type === "over" ? "Перелёт" : "Сбит ракетой!"}
              </div>
              <div className="text-xs font-bold text-rose-200">
                {f.type === "under" ? "не хватило высоты — упал до корабля"
                  : f.type === "over" ? (f.x >= AV_MAX ? "обрыв на x20.00 — пролетел мимо палубы" : "пролетел мимо палубы")
                  : `потерян икс x${f.x.toFixed(2)}`}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const FLIGHT_LABEL = { under: "Недолёт", over: "Перелёт", shot: "Сбит" };

function AviaTab() {
  const app = useApp();
  const { cur, spend, sfx, toast } = app;
  const appRef = useLatest(app);
  const [betVal, setBetVal] = useState(String(DEFAULT_BET[cur]));
  const [phase, setPhase] = useState("idle"); // idle | flying | result
  const [flight, setFlight] = useState(null);
  const [t, setT] = useState(0);
  const [history, setHistory] = useState(() =>
    Array.from({ length: 10 }, () => { const f = rollFlight(); return { type: f.type, x: f.x, id: Math.random() }; })
  );
  const rafRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);
  useEffect(() => { if (phase !== "flying") setBetVal(String(DEFAULT_BET[cur])); }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const launch = () => {
    if (phase === "flying") return;
    const amt = parseAmount(betVal, cur);
    if (amt < MIN_BET[cur]) { toast(`Минимальная ставка ${money(MIN_BET[cur], cur)}`, "error"); return; }
    if (!spend(amt, cur)) return;
    app.bumpStat("games");
    const f = rollFlight();
    const L = layoutFlight(f);
    const fl = { f, L, bet: amt, cur };
    setFlight(fl);
    setT(0);
    setPhase("flying");
    sfx.takeoff();
    haptic("medium");
    const t0 = performance.now();
    const seen = new Set();
    const loop = (now) => {
      const el = now - t0;
      setT(Math.min(el, L.dur));
      const px = AV.SX + (AV.SPEED * el) / 1000;
      L.evs.forEach((e, i) => {
        if (seen.has(i) || px < e.X) return;
        seen.add(i);
        const a = appRef.current;
        if (e.kind === "bonus") { a.sfx.gem(i); haptic("light"); }
        else { a.sfx.boom(); haptic(e.kind === "kill" ? "error" : "heavy"); }
      });
      if (el < L.dur) { rafRef.current = requestAnimationFrame(loop); return; }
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
          <p className="text-xs text-white/45">Посадка на авианосец · максимум x{AV_MAX.toFixed(2)}</p>
        </div>
        <span className="flex items-center gap-1 text-xs text-white/40"><History size={14} /> История</span>
      </div>

      <div className="gd-scroll flex gap-1.5 overflow-x-auto">
        {history.map((h) => (
          <span key={h.id} className={`shrink-0 rounded-lg px-2 py-1 text-xs font-extrabold tabular-nums ${
            h.type === "land" ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
          }`}>
            {h.type === "land" ? `x${h.x.toFixed(2)}` : FLIGHT_LABEL[h.type]}
          </span>
        ))}
      </div>

      <AviaScene flight={flight} t={t} phase={phase} />

      <div className={`${glass} grid grid-cols-3 gap-2 p-2 text-center text-[11px]`}>
        <div><div className="font-black text-emerald-300">+0.5x · +1x · +2x · ×2</div><div className="text-white/45">бонусы в небе</div></div>
        <div><div className="font-black text-rose-300">🚀 ÷2 или 💥</div><div className="text-white/45">ракеты</div></div>
        <div><div className="font-black text-cyan-300">🚢 палуба</div><div className="text-white/45">выигрыш = ставка × икс</div></div>
      </div>

      <BetInput value={betVal} onChange={setBetVal} disabled={phase === "flying"} />

      <Btn variant="primary" className="w-full py-4 text-base" onClick={launch} disabled={phase === "flying"}>
        {phase === "flying"
          ? <><Loader2 size={18} className="animate-spin" /> В полёте…</>
          : <><Plane size={18} /> Запустить · {money(amt, cur)}</>}
      </Btn>
      <p className="text-center text-[11px] text-white/35">
        Кнопки «Забрать» нет: выигрыш начисляется только при посадке на палубу. Сбит ракетой, недолёт или перелёт — ставка сгорает.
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
      toast(`${g.name} ${m.name} отправлен @${clean}`, "success");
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
              ...(g.isBasic
                ? [
                    ["Подарок", `${g.name} (${g.en})`],
                    ["Тип", "Обычный подарок Telegram"],
                    ["Цена", `${g.stars} ⭐ · ${(g.stars / RATE).toFixed(2)} TON`],
                  ]
                : [
                    ["Подарок", g.name],
                    ["Модель", <span key="m" style={{ color: t.color }} className="font-extrabold">{m.name}</span>],
                    ["Редкость в игре", <span key="t" style={{ color: t.color }} className="font-extrabold">{t.name}</span>],
                    ["Экземпляров модели", m.count ? `${m.count} шт` : "—"],
                    [m.src === "sold" ? "Последняя продажа" : "Floor (Fragment)", `${(+m.floorTon).toLocaleString("ru-RU")} TON · ${item.price.toLocaleString("ru-RU")} ⭐`],
                    ["Источник", <a key="l" href={fragmentPage(g.id, m.num)} target="_blank" rel="noreferrer" className="text-cyan-300 underline">Fragment #{m.num}{m.date ? ` · ${m.date}` : ""}</a>],
                  ]),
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
            <GiftImg v={item} size={52} />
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
export const __DATA = { GIFTS, CASES, ALL_VARIANTS, AV_K, OUT_P, LAND_DIST, rollFlight, layoutFlight };

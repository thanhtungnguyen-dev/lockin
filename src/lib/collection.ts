import { addDays } from "./time";

export type Rarity = "Common" | "Rare" | "Epic" | "Legendary";
export type Category = "frame" | "effect" | "pet" | "supply";
export interface Item {
  id: string;
  group: Category;
  vi: string;
  en: string;
  glyph: string;
  rarity: Rarity;
  price: number;
}
function item(
  id: string,
  group: Category,
  vi: string,
  en: string,
  glyph: string,
  rarity: Rarity,
  price: number,
): Item {
  return { id, group, vi, en, glyph, rarity, price };
}
export const items = [
  item("ears", "frame", "Tai mèo Neon", "Neon ears", "♢", "Rare", 90),
  item("solar", "frame", "Vòng lửa Solar", "Solar halo", "☀", "Legendary", 300),
  item("cyber", "frame", "Hào quang Cyber", "Cyber orbit", "◎", "Epic", 180),
  item("grad", "frame", "Mũ tốt nghiệp", "Graduation cap", "🎓", "Common", 45),
  item("sakura", "frame", "Vòng hoa Sakura", "Sakura wreath", "✿", "Epic", 160),
  item("storm", "effect", "Sấm sét viền", "Stormfront", "ϟ", "Epic", 185),
  item(
    "meteor",
    "effect",
    "Mưa sao băng",
    "Meteor shower",
    "☄",
    "Legendary",
    320,
  ),
  item("matrix", "effect", "Ma trận Neon", "Neon matrix", "▦", "Rare", 95),
  item("shades", "pet", "Kính râm", "Sunglasses", "🕶️", "Common", 45),
  item("phones", "pet", "Tai nghe", "Headphones", "🎧", "Rare", 85),
  item("glasses", "pet", "Kính cận", "Study glasses", "👓", "Common", 40),
  item("flower", "pet", "Hoa cài tai", "Ear flower", "✿", "Common", 50),
  item("partyhat", "pet", "Mũ tiệc", "Party hat", "🎉", "Rare", 80),
  item("scarf", "pet", "Khăn len", "Knit scarf", "🧣", "Rare", 90),
  item("hoodie", "pet", "Áo hoodie", "Cozy hoodie", "◖", "Epic", 150),
  item("cape", "pet", "Áo choàng", "Star cape", "✦", "Epic", 170),
  item(
    "crown",
    "pet",
    "Vương miện chuỗi",
    "Streak crown",
    "👑",
    "Legendary",
    290,
  ),
  item("freeze", "supply", "Khiên giữ chuỗi", "Streak freeze", "❄", "Rare", 75),
  item(
    "boost",
    "supply",
    "Vé nhân đôi XP",
    "Double XP ticket",
    "×2",
    "Common",
    40,
  ),
];
const cosmetics = items.filter((i) => i.group !== "supply");
export const findItem = (id: string) => items.find((i) => i.id === id);
export function featured(day: string) {
  return cosmetics[
    Math.abs(Math.floor(Date.parse(day) / 86400000)) % cosmetics.length
  ];
}
export const priceOn = (i: Item, day: string) =>
  i.id === featured(day)?.id ? Math.floor(i.price * 0.75) : i.price;
export const comboRate = (chain: number) =>
  chain >= 5 ? 3 : chain >= 3 ? 2 : chain >= 2 ? 1.5 : 1;
export interface DayRewards {
  xp: number;
  blocks: number;
  minutes: number;
  reviews: number;
  quest: boolean;
}
export const emptyDay = (): DayRewards => ({
  xp: 0,
  blocks: 0,
  minutes: 0,
  reviews: 0,
  quest: false,
});
export interface Rewards {
  xp: number;
  gems: number;
  chain: number;
  fever: boolean;
  chests: number;
  pity: number;
  opened: number;
  freezes: number;
  boosts: number;
  owned: string[];
  equipped: Record<string, string>;
  days: Record<string, DayRewards>;
  frozen: string[];
  settledWeek: string;
  lastDay: string;
  lastDrop: string;
  duplicate: number;
  lastXP: number;
  lastGems: number;
  /** Day (YYYY-MM-DD) the Daily Spark check-in was last claimed. */
  lastCheckinDay: string;
  /** Mochi Bond XP from check-ins and finished focus blocks. */
  mochiBondXp: number;
  exam: boolean;
  floating: boolean;
  pack: "playful" | "wood" | "off";
}
export function freshRewards(): Rewards {
  return {
    xp: 0,
    gems: 0,
    chain: 0,
    fever: false,
    chests: 0,
    pity: 0,
    opened: 0,
    freezes: 0,
    boosts: 0,
    owned: [],
    equipped: {},
    days: {},
    frozen: [],
    settledWeek: "",
    lastDay: "",
    lastDrop: "",
    duplicate: 0,
    lastXP: 0,
    lastGems: 0,
    lastCheckinDay: "",
    mochiBondXp: 0,
    exam: false,
    floating: true,
    pack: "playful",
  };
}
const count = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0;
const dayKey = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v));
export function readRewards(raw: unknown): Rewards {
  const r = freshRewards();
  if (!raw || typeof raw !== "object") return r;
  const x = raw as Partial<Rewards>;
  for (const key of [
    "xp",
    "gems",
    "chain",
    "chests",
    "pity",
    "opened",
    "freezes",
    "boosts",
    "duplicate",
    "lastXP",
    "lastGems",
    "mochiBondXp",
  ] as const)
    r[key] = count(x[key]);
  r.pity = Math.min(4, r.pity);
  r.owned = cosmetics
    .filter((i) => Array.isArray(x.owned) && x.owned.includes(i.id))
    .map((i) => i.id);
  for (const id of r.owned) {
    const g = findItem(id)!.group;
    if (x.equipped?.[g] === id) r.equipped[g] = id;
  }
  for (const [day, d] of Object.entries(x.days ?? {}))
    if (dayKey(day) && d && typeof d === "object") {
      r.days[day] = {
        xp: count(d.xp),
        blocks: count(d.blocks),
        minutes: count(d.minutes),
        reviews: count(d.reviews),
        quest: d.quest === true,
      };
    }
  r.frozen = Array.isArray(x.frozen) ? x.frozen.filter(dayKey) : [];
  r.lastDay = dayKey(x.lastDay) ? x.lastDay : "";
  r.settledWeek = dayKey(x.settledWeek) ? x.settledWeek : "";
  r.lastCheckinDay = dayKey(x.lastCheckinDay) ? x.lastCheckinDay : "";
  r.lastDrop = cosmetics.find((i) => i.id === x.lastDrop)?.id ?? "";
  r.exam = x.exam === true;
  r.floating = x.floating !== false;
  r.fever = x.fever === true;
  r.pack = x.pack === "wood" || x.pack === "off" ? x.pack : "playful";
  return r;
}
export function award(
  r: Rewards,
  today: string,
  event: "focus" | "correct" | "miss",
  minutes = 0,
  paused = false,
): Rewards {
  const d = { ...(r.days[today] ?? emptyDay()) };
  const chain =
    event === "miss" || paused ? 0 : (r.lastDay === today ? r.chain : 0) + 1;
  const fever = chain >= 5 || (event === "focus" && minutes >= 45 && !paused);
  const rate = comboRate(chain) * (fever ? 2 : 1);
  const base = event === "focus" ? minutes * 2 : event === "correct" ? 10 : 0;
  const xp = Math.round(base * rate * (r.boosts > 0 ? 2 : 1));
  const gems = Math.round(
    (event === "focus" ? Math.max(5, minutes) : event === "correct" ? 2 : 0) *
      rate,
  );
  d.xp += xp;
  if (event === "focus") {
    d.blocks++;
    d.minutes += minutes;
  } else d.reviews++;
  const quest = !d.quest && d.blocks >= 2 && d.minutes >= 30 && d.reviews >= 10;
  if (quest) d.quest = true;
  return {
    ...r,
    chain,
    fever,
    lastDay: today,
    xp: r.xp + xp,
    gems: r.gems + gems + (quest ? 20 : 0),
    lastXP: xp,
    lastGems: gems + (quest ? 20 : 0),
    days: { ...r.days, [today]: d },
    boosts: r.boosts - (base > 0 && r.boosts > 0 ? 1 : 0),
    chests: r.chests + Number(event === "focus") + Number(quest),
  };
}
export function openChest(r: Rewards, roll: number, pick: number): Rewards {
  if (!r.chests || ![roll, pick].every((n) => n >= 0 && n < 1)) return r;
  const rarity: Rarity =
    roll < 0.05
      ? "Legendary"
      : roll < 0.23 || r.pity >= 4
        ? "Epic"
        : roll < 0.55
          ? "Rare"
          : "Common";
  const pool = cosmetics.filter((i) => i.rarity === rarity);
  const prize = pool[Math.floor(pick * pool.length)];
  const duplicate = r.owned.includes(prize.id) ? Math.ceil(prize.price / 3) : 0;
  return {
    ...r,
    chests: r.chests - 1,
    opened: r.opened + 1,
    lastDrop: prize.id,
    duplicate,
    pity: ["Epic", "Legendary"].includes(rarity) ? 0 : r.pity + 1,
    gems: r.gems + duplicate,
    owned: duplicate ? r.owned : [...r.owned, prize.id],
  };
}
export function acquire(r: Rewards, id: string, today: string): Rewards {
  const i = findItem(id);
  if (!i) return r;
  if (r.owned.includes(id))
    return {
      ...r,
      equipped: {
        ...r.equipped,
        [i.group]: r.equipped[i.group] === id ? "" : id,
      },
    };
  const cost = priceOn(i, today);
  if (r.gems < cost) return r;
  const next = { ...r, gems: r.gems - cost };
  if (id === "freeze") return { ...next, freezes: r.freezes + 1 };
  if (id === "boost") return { ...next, boosts: r.boosts + 1 };
  return {
    ...next,
    owned: [...r.owned, id],
    equipped: { ...r.equipped, [i.group]: id },
  };
}
export function weekStart(day: string) {
  return addDays(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
}
export function weekXP(r: Rewards, start: string) {
  return Array.from(
    { length: 7 },
    (_, i) => r.days[addDays(start, i)]?.xp ?? 0,
  ).reduce((a, b) => a + b, 0);
}
export function settleDay(
  r: Rewards,
  today: string,
  active: (day: string) => boolean,
) {
  const yesterday = addDays(today, -1),
    week = weekStart(today),
    prior = addDays(week, -7);
  const freeze =
    r.freezes > 0 &&
    !active(yesterday) &&
    !r.frozen.includes(yesterday) &&
    active(addDays(today, -2));
  const rival =
    r.settledWeek !== week && weekXP(r, prior) > weekXP(r, addDays(prior, -7));
  if (!freeze && r.settledWeek === week && (r.lastDay === today || !r.chain))
    return r;
  return {
    ...r,
    settledWeek: week,
    gems: r.gems + (rival ? 40 : 0),
    chain: r.lastDay === today ? r.chain : 0,
    fever: r.lastDay === today && r.fever,
    freezes: r.freezes - Number(freeze),
    frozen: freeze ? [...r.frozen, yesterday] : r.frozen,
  };
}

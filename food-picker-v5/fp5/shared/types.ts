export interface MealTime {
  id: string;
  label: string;
  time: string; // "HH:MM"
  enabled: boolean;
}

export interface UserSettings {
  reminders: boolean;
  mealTimes: MealTime[];
  tz: string;
  currency: string;
  radius: number;
}

export interface PublicUser {
  id: string;
  name: string;
  handle: string;
  emoji: string;
  avatar?: string | null;
  friendCode: string;
}

export interface Me extends PublicUser {
  email: string;
  phone?: string;
  settings: UserSettings;
  createdAt: string;
}

export interface Place {
  id: string;
  name: string;
  address?: string;
  lat: number;
  lng: number;
  type?: string;
  rating?: number;
  ratings?: number;
  priceLevel?: number; // 0-4
  priceMin?: number;
  priceMax?: number;
  price: number; // 估計每人花費（當地幣別）
  priceEstimated: boolean;
  openNow?: boolean | null;
  mapsUrl?: string;
  distance?: number; // m
  source: "google" | "osm" | "demo";
}

export interface Meal {
  id: string;
  userId: string;
  at: string; // ISO
  tz: string;
  mood: string;
  budget: number;
  cost: number;
  currency: string;
  item: string;
  restaurant: { name: string; placeId?: string; address?: string; lat?: number; lng?: number };
  source: "pick" | "wheel" | "search" | "map" | "manual";
  note?: string;
  noteAt?: string;
}

export interface Friend extends PublicUser {
  friendshipId: string;
  alias?: string;
  status: "accepted" | "incoming" | "outgoing";
}

export interface Poke {
  id: string;
  from: PublicUser & { alias?: string };
  to: string;
  message: string;
  photo?: string | null;
  at: string;
  readAt?: string | null;
}

export interface LeaderRow {
  user: PublicUser & { alias?: string };
  isMe: boolean;
  meals: number;
  spent: number;
  budget: number;
  saved: number; // TWD 換算
  rank: number;
}

export const DEFAULT_MEAL_TIMES: MealTime[] = [
  { id: "breakfast", label: "早餐", time: "08:00", enabled: false },
  { id: "lunch", label: "午餐", time: "11:45", enabled: true },
  { id: "dinner", label: "晚餐", time: "18:00", enabled: true },
  { id: "late", label: "宵夜", time: "22:30", enabled: false },
];

// 國家 → 幣別
export const COUNTRY_CURRENCY: Record<string, string> = {
  TW: "TWD", JP: "JPY", KR: "KRW", HK: "HKD", MO: "MOP", CN: "CNY", SG: "SGD", MY: "MYR",
  TH: "THB", VN: "VND", PH: "PHP", ID: "IDR", US: "USD", CA: "CAD", GB: "GBP", AU: "AUD",
  NZ: "NZD", FR: "EUR", DE: "EUR", IT: "EUR", ES: "EUR", NL: "EUR", PT: "EUR", AT: "EUR",
  BE: "EUR", FI: "EUR", IE: "EUR", GR: "EUR", CH: "CHF",
};

// 粗略匯率（1 單位 = 多少 TWD），只用於好友排行榜跨國換算
export const TWD_RATE: Record<string, number> = {
  TWD: 1, JPY: 0.21, KRW: 0.023, HKD: 4.1, MOP: 4, CNY: 4.4, SGD: 24, MYR: 7, THB: 0.9,
  VND: 0.0013, PHP: 0.55, IDR: 0.002, USD: 32, CAD: 23, GBP: 41, AUD: 21, NZD: 19, EUR: 35, CHF: 37,
};

// Google priceLevel(1-4) → 每人估計花費（當地幣別）
export const PRICE_LEVEL_TABLE: Record<string, [number, number, number, number, number]> = {
  TWD: [120, 120, 300, 800, 2000],
  JPY: [1000, 1000, 2500, 6000, 15000],
  KRW: [10000, 10000, 25000, 60000, 150000],
  HKD: [70, 70, 180, 450, 1000],
  CNY: [40, 40, 100, 250, 600],
  SGD: [10, 10, 25, 60, 150],
  THB: [120, 120, 350, 900, 2500],
  USD: [15, 15, 30, 60, 120],
  EUR: [15, 15, 30, 60, 120],
  GBP: [12, 12, 25, 50, 100],
};

export function priceForLevel(level: number | undefined, currency: string): number {
  const t = PRICE_LEVEL_TABLE[currency];
  if (t) return t[Math.max(0, Math.min(4, level ?? 1))];
  // 其他幣別：用 USD 表換算
  const usd = PRICE_LEVEL_TABLE.USD[Math.max(0, Math.min(4, level ?? 1))];
  const rate = (TWD_RATE.USD || 32) / (TWD_RATE[currency] || 1);
  return Math.round(usd * rate);
}

export const CURRENCY_SYMBOL: Record<string, string> = {
  TWD: "$", JPY: "¥", KRW: "₩", HKD: "HK$", CNY: "¥", USD: "US$", EUR: "€", GBP: "£", SGD: "S$", THB: "฿",
};

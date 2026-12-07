// 附近餐廳抓取
// 1) 有 GOOGLE_MAPS_API_KEY → Google Places API (New) Nearby Search
//    Google 每次最多回 20 間，所以把範圍切成多個小圓「鋪磚」搜尋；
//    某塊回滿 20 間就再細切，直到抓乾淨（有請求上限保護費用）。
// 2) 沒有 Google 金鑰 → OpenStreetMap Overpass（免費，回傳範圍內所有有登錄的餐飲店）
// 3) DEMO_PLACES=1 → 假資料（離線開發用）
import { COUNTRY_CURRENCY, priceForLevel, type Place } from "../shared/types";

const GKEY = process.env.GOOGLE_MAPS_API_KEY || "";
const UA = "FoodPickerRoast/5.0 (contact: dev@example.com)";

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;
export function dist(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function offset(lat: number, lng: number, dx: number, dy: number) {
  return { lat: lat + (dy / R) * (180 / Math.PI), lng: lng + (dx / (R * Math.cos(rad(lat)))) * (180 / Math.PI) };
}

const cache = new Map<string, { t: number; v: unknown }>();
function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const c = cache.get(key);
  if (c && Date.now() - c.t < ttl) return Promise.resolve(c.v as T);
  return fn().then(v => { cache.set(key, { t: Date.now(), v }); return v; });
}

async function fetchJson(url: string, init: RequestInit = {}, ms = 12000) {
  const ac = new AbortController();
  const to = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ac.signal, headers: { "User-Agent": UA, ...(init.headers || {}) } });
    if (!r.ok) throw new Error(`${r.status} ${await r.text().catch(() => "")}`.slice(0, 300));
    return await r.json();
  } finally { clearTimeout(to); }
}

// ── 反查地址 / 國家 ──────────────────────────────────────────────────────────
export async function reverseGeocode(lat: number, lng: number) {
  const key = `rev:${lat.toFixed(3)},${lng.toFixed(3)}`;
  return cached(key, 30 * 60 * 1000, async () => {
    if (GKEY) {
      try {
        const j = await fetchJson(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=zh-TW&key=${GKEY}`);
        const r0 = j.results?.[0];
        if (r0) {
          const comp = (t: string) => r0.address_components.find((c: any) => c.types.includes(t));
          const cc = comp("country")?.short_name || "";
          const label = [comp("administrative_area_level_1")?.long_name, comp("administrative_area_level_2")?.long_name || comp("locality")?.long_name, comp("sublocality_level_1")?.long_name || comp("administrative_area_level_3")?.long_name].filter(Boolean).join("");
          return { label: label || r0.formatted_address, countryCode: cc, currency: COUNTRY_CURRENCY[cc] || "USD" };
        }
      } catch (e) { console.warn("[geocode] google failed", String(e)); }
    }
    try {
      const j = await fetchJson(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=jsonv2&zoom=16&accept-language=zh-TW`);
      const a = j.address || {};
      const cc = (a.country_code || "").toUpperCase();
      const label = [a.city || a.town || a.county || a.state, a.suburb || a.city_district || a.district || a.neighbourhood].filter(Boolean).join(" ");
      return { label: label || j.display_name, countryCode: cc, currency: COUNTRY_CURRENCY[cc] || "USD" };
    } catch (e) {
      console.warn("[geocode] nominatim failed", String(e));
      return { label: `${lat.toFixed(4)}, ${lng.toFixed(4)}`, countryCode: "", currency: "" };
    }
  });
}

// ── Google Places (New) ─────────────────────────────────────────────────────
const G_TYPES = ["restaurant", "cafe", "fast_food_restaurant", "bakery", "meal_takeaway", "food_court", "ramen_restaurant", "breakfast_restaurant"];
const G_FIELDS = [
  "places.id", "places.displayName", "places.formattedAddress", "places.shortFormattedAddress", "places.location",
  "places.priceLevel", "places.priceRange", "places.rating", "places.userRatingCount", "places.primaryTypeDisplayName",
  "places.currentOpeningHours.openNow", "places.googleMapsUri", "places.businessStatus",
].join(",");
const PL: Record<string, number> = { PRICE_LEVEL_FREE: 0, PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };

async function googleTile(lat: number, lng: number, radius: number) {
  const j = await fetchJson("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": GKEY, "X-Goog-FieldMask": G_FIELDS },
    body: JSON.stringify({
      includedTypes: G_TYPES,
      maxResultCount: 20,
      rankPreference: "DISTANCE",
      languageCode: "zh-TW",
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } },
    }),
  });
  return (j.places || []) as any[];
}

async function googleAll(lat: number, lng: number, radius: number) {
  const seen = new Map<string, any>();
  let budget = Number(process.env.PLACES_MAX_REQUESTS || 45); // 每次掃描最多幾個 API 請求
  const queue: { lat: number; lng: number; r: number; depth: number }[] = [{ lat, lng, r: radius, depth: 0 }];
  while (queue.length && budget > 0) {
    const batch = queue.splice(0, 6);
    budget -= batch.length;
    const results = await Promise.all(batch.map(t => googleTile(t.lat, t.lng, t.r).catch(() => [])));
    results.forEach((list, i) => {
      list.forEach(p => seen.set(p.id, p));
      const t = batch[i];
      // 回滿 20 間代表這塊還有更多 → 切成 7 個小圓（中心 + 六邊形）
      if (list.length >= 20 && t.depth < 3 && t.r > 120) {
        const sr = t.r / 2;
        queue.push({ lat: t.lat, lng: t.lng, r: sr, depth: t.depth + 1 });
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const c = offset(t.lat, t.lng, Math.cos(a) * sr * 1.5, Math.sin(a) * sr * 1.5);
          if (dist({ lat, lng }, c) - sr < radius) queue.push({ ...c, r: sr, depth: t.depth + 1 });
        }
      }
    });
  }
  return { raw: [...seen.values()], complete: queue.length === 0 };
}

function fromGoogle(p: any, currency: string, center: { lat: number; lng: number }): Place {
  const lvl = p.priceLevel ? PL[p.priceLevel] : undefined;
  const pr = p.priceRange;
  const min = pr?.startPrice?.units ? Number(pr.startPrice.units) : undefined;
  const max = pr?.endPrice?.units ? Number(pr.endPrice.units) : undefined;
  const price = min && max ? Math.round((min + max) / 2) : min ? Math.round(min * 1.2) : priceForLevel(lvl, currency);
  const loc = { lat: p.location.latitude, lng: p.location.longitude };
  return {
    id: "g_" + p.id,
    name: p.displayName?.text || "（無名店）",
    address: p.shortFormattedAddress || p.formattedAddress,
    ...loc,
    type: p.primaryTypeDisplayName?.text,
    rating: p.rating,
    ratings: p.userRatingCount,
    priceLevel: lvl,
    priceMin: min,
    priceMax: max,
    price,
    priceEstimated: !(min || max),
    openNow: p.currentOpeningHours?.openNow ?? null,
    mapsUrl: p.googleMapsUri,
    distance: Math.round(dist(center, loc)),
    source: "google",
  };
}

// ── OpenStreetMap Overpass ──────────────────────────────────────────────────
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const OSM_TYPE: Record<string, { label: string; lvl: number }> = {
  fast_food: { label: "速食小吃", lvl: 1 }, cafe: { label: "咖啡廳", lvl: 2 }, restaurant: { label: "餐廳", lvl: 2 },
  food_court: { label: "美食街", lvl: 1 }, ice_cream: { label: "冰品", lvl: 1 }, bakery: { label: "麵包店", lvl: 1 },
  pub: { label: "酒吧", lvl: 3 }, bar: { label: "酒吧", lvl: 3 }, biergarten: { label: "啤酒花園", lvl: 3 },
};
const CHEAP_CUISINE = /noodle|bento|dumpling|taiwanese|breakfast|street|kebab|sandwich|chicken|burger|pizza|ramen|beef_bowl|rice/;
const PRICEY_CUISINE = /steak|sushi|french|fine|bbq|yakiniku|teppanyaki|hot_pot|omakase|seafood/;

async function overpass(lat: number, lng: number, radius: number) {
  const q = `[out:json][timeout:25];(nwr["amenity"~"^(restaurant|fast_food|cafe|food_court|ice_cream|pub|bar|biergarten)$"]["name"](around:${radius},${lat},${lng});nwr["shop"="bakery"]["name"](around:${radius},${lat},${lng}););out center tags;`;
  let lastErr: unknown;
  for (const url of OVERPASS) {
    try {
      const j = await fetchJson(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) }, 25000);
      return j.elements as any[];
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

function fromOsm(e: any, currency: string, center: { lat: number; lng: number }): Place {
  const t = e.tags || {};
  const kind = t.amenity || (t.shop === "bakery" ? "bakery" : "restaurant");
  const info = OSM_TYPE[kind] || OSM_TYPE.restaurant;
  let lvl = info.lvl;
  const cuisine = (t.cuisine || "").toLowerCase();
  if (CHEAP_CUISINE.test(cuisine)) lvl = Math.min(lvl, 1);
  if (PRICEY_CUISINE.test(cuisine)) lvl = Math.max(lvl, 3);
  const loc = { lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon };
  const addr = [t["addr:city"], t["addr:district"], t["addr:street"], t["addr:housenumber"] && t["addr:housenumber"] + "號"].filter(Boolean).join("");
  return {
    id: `o_${e.type}${e.id}`,
    name: t["name:zh-Hant"] || t["name:zh"] || t.name,
    address: addr || undefined,
    ...loc,
    type: cuisine ? `${info.label}・${cuisine.split(";")[0]}` : info.label,
    priceLevel: lvl,
    price: priceForLevel(lvl, currency),
    priceEstimated: true,
    openNow: null,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${t.name} ${loc.lat},${loc.lng}`)}`,
    distance: Math.round(dist(center, loc)),
    source: "osm",
  };
}

// ── Demo ────────────────────────────────────────────────────────────────────
const DEMO = [
  ["隱家拉麵", "拉麵", 280, 4.6], ["鬍鬚張魯肉飯", "台式", 95, 4.0], ["吉豚屋炸豬排", "日式炸物", 180, 4.2], ["學生自助餐", "自助餐", 75, 3.8],
  ["すき家 Sukiya", "牛丼", 140, 3.9], ["爭鮮迴轉壽司", "壽司", 160, 3.7], ["路邊臭豆腐攤", "小吃", 50, 4.7], ["全家便利商店", "超商", 60, 3.5],
  ["麥當勞", "速食", 150, 3.6], ["Campus Cafe", "咖啡輕食", 320, 4.3], ["胡同燒肉", "燒肉", 650, 4.8], ["阿吉割包", "小吃", 80, 4.4],
  ["老王牛肉麵", "牛肉麵", 220, 4.5], ["八方雲集", "鍋貼水餃", 90, 3.9], ["瓦城泰國料理", "泰式", 380, 4.1], ["鼎泰豐", "小籠包", 550, 4.6],
  ["阿宗麵線", "小吃", 70, 4.2], ["石二鍋", "火鍋", 300, 3.9], ["Subway", "潛艇堡", 150, 3.8], ["巷口早餐店", "早餐", 70, 4.0],
] as const;
function demo(lat: number, lng: number, radius: number): Place[] {
  return DEMO.map(([name, type, price, rating], i) => {
    const a = (i * 137.5 * Math.PI) / 180, d = Math.sqrt((i + 1) / DEMO.length) * radius * 0.9;
    const loc = offset(lat, lng, Math.cos(a) * d, Math.sin(a) * d);
    return { id: "d_" + i, name, type, ...loc, price, priceEstimated: false, rating, ratings: 100 + i * 37, openNow: i % 7 !== 3, distance: Math.round(d), source: "demo" as const, address: "示範資料" };
  });
}

export async function nearby(lat: number, lng: number, radius: number, currencyHint?: string) {
  radius = Math.max(200, Math.min(5000, radius || 1500));
  const key = `nb:${lat.toFixed(3)},${lng.toFixed(3)},${radius},${currencyHint}`;
  return cached(key, 10 * 60 * 1000, async () => {
    const geo = await reverseGeocode(lat, lng).catch(() => ({ label: "", countryCode: "", currency: "" }));
    const currency = currencyHint || geo.currency || "TWD";
    const center = { lat, lng };
    if (process.env.DEMO_PLACES === "1") return { places: demo(lat, lng, radius), source: "demo", complete: true, currency, geo };
    if (GKEY) {
      try {
        const { raw, complete } = await googleAll(lat, lng, radius);
        const places = raw.filter(p => p.businessStatus !== "CLOSED_PERMANENTLY").map(p => fromGoogle(p, currency, center)).filter(p => (p.distance ?? 0) <= radius * 1.05);
        places.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
        return { places, source: "google", complete, currency, geo };
      } catch (e) { console.warn("[places] google failed → OSM", String(e)); }
    }
    const els = await overpass(lat, lng, radius);
    const places = els.filter(e => e.tags?.name && (e.lat || e.center)).map(e => fromOsm(e, currency, center));
    places.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
    return { places, source: "osm", complete: true, currency, geo };
  });
}

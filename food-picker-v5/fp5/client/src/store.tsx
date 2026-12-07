import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { RoastContext, RoastScene } from "@shared/roasts";
import type { Me, Place, Poke } from "@shared/types";
import { api, API_BASE, tokenStore } from "./lib/api";
import { fetchRoast } from "./lib/roast";
import { haptic, sfx } from "./lib/fx";
import { pushActive } from "./lib/push";
import { todayKey } from "./lib/util";

export type LocStatus = "need-consent" | "asking" | "granted" | "denied" | "unavailable";
export interface Loc { lat: number; lng: number; accuracy?: number; label?: string; countryCode?: string; currency?: string; at: number }
export interface Config { ai: { enabled: boolean; provider: string; model: string | null }; vapidPublicKey: string; places: string }
export type Tab = "decide" | "map" | "log" | "friends" | "me";

interface LockFx { id: number; title: string; sub?: string; tone?: "cyan" | "red" | "yellow" }

interface Store {
  config: Config | null;
  me: Me | null;
  setMe: (m: Me | null) => void;
  logout: () => Promise<void>;
  tab: Tab;
  setTab: (t: Tab) => void;

  locStatus: LocStatus;
  loc: Loc | null;
  grantLocation: () => void;
  declineLocation: () => void;
  currency: string;

  places: Place[];
  placesState: "idle" | "loading" | "ready" | "error";
  placesSource: string;
  refreshPlaces: (force?: boolean) => void;

  roast: { text: string; source: "ai" | "local"; loading: boolean; key: number };
  say: (scene: RoastScene, ctx?: RoastContext) => Promise<string>;

  mood: string; setMood: (m: string) => void;
  moodLocked: boolean; setMoodLocked: (b: boolean) => void;
  budget: number | null; setBudget: (n: number | null) => void;
  budgetLocked: boolean; setBudgetLocked: (b: boolean) => void;

  lockFx: LockFx | null;
  showLock: (title: string, sub?: string, tone?: LockFx["tone"]) => void;

  unreadPokes: number;
  incomingRequests: number;
  refreshBadges: () => void;
  lastPoke: Poke | null;
  hasPush: boolean;
  setHasPush: (b: boolean) => void;
  mealsVersion: number;
  bumpMeals: () => void;
}

const Ctx = createContext<Store>(null as any);
export const useStore = () => useContext(Ctx);

const CONSENT = "fp5_loc_consent";
const DAY = "fp5_day";

function loadDay() {
  try {
    const d = JSON.parse(localStorage.getItem(DAY) || "{}");
    // 心情每天重置；預算每一餐重置（記錄一餐後清掉）
    if (d.date !== todayKey()) return { mood: "", moodLocked: false, budget: null, budgetLocked: false };
    return d;
  } catch { return { mood: "", moodLocked: false, budget: null, budgetLocked: false }; }
}

const dist = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371000, r = (x: number) => (x * Math.PI) / 180;
  const x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<Config | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [tab, setTabRaw] = useState<Tab>(() => (new URLSearchParams(location.search).get("tab") as Tab) || "decide");

  const [locStatus, setLocStatus] = useState<LocStatus>(() => (localStorage.getItem(CONSENT) === "yes" ? "asking" : localStorage.getItem(CONSENT) === "no" ? "denied" : "need-consent"));
  const [loc, setLoc] = useState<Loc | null>(() => { try { return JSON.parse(localStorage.getItem("fp5_loc") || "null"); } catch { return null; } });

  const [places, setPlaces] = useState<Place[]>([]);
  const [placesState, setPlacesState] = useState<Store["placesState"]>("idle");
  const [placesSource, setPlacesSource] = useState("");
  const fetchedAt = useRef<{ lat: number; lng: number; t: number; r: number } | null>(null);

  const [roast, setRoast] = useState<Store["roast"]>({ text: "", source: "local", loading: false, key: 0 });
  const roastSeq = useRef(0);

  const day = useMemo(loadDay, []);
  const [mood, setMood] = useState<string>(day.mood);
  const [moodLocked, setMoodLocked] = useState<boolean>(day.moodLocked);
  const [budget, setBudget] = useState<number | null>(day.budget);
  const [budgetLocked, setBudgetLocked] = useState<boolean>(day.budgetLocked);
  useEffect(() => { localStorage.setItem(DAY, JSON.stringify({ date: todayKey(), mood, moodLocked, budget, budgetLocked })); }, [mood, moodLocked, budget, budgetLocked]);

  const [lockFx, setLockFx] = useState<LockFx | null>(null);
  const [unreadPokes, setUnread] = useState(0);
  const [incomingRequests, setIncoming] = useState(0);
  const [lastPoke, setLastPoke] = useState<Poke | null>(null);
  const [hasPush, setHasPush] = useState(false);
  const [mealsVersion, setMV] = useState(0);

  const setTab = useCallback((t: Tab) => { setTabRaw(t); sfx.tap(); haptic("light"); history.replaceState(null, "", t === "decide" ? "/" : `/?tab=${t}`); }, []);

  // ── 啟動：讀設定 + 用記住的 token 自動登入 ──
  useEffect(() => {
    api<Config>("/config").then(setConfig).catch(() => {});
    if (tokenStore.get()) api<Me>("/me").then(setMe).catch(() => tokenStore.clear());
    pushActive().then(setHasPush);
  }, []);

  const logout = useCallback(async () => {
    await api("/auth/logout", { body: {} }).catch(() => {});
    tokenStore.clear();
    setMe(null);
  }, []);

  // ── 毒舌 ──
  const say = useCallback(async (scene: RoastScene, ctx: RoastContext = {}) => {
    const seq = ++roastSeq.current;
    setRoast(r => ({ ...r, loading: true }));
    const r = await fetchRoast(scene, { name: me?.name, mood: mood || undefined, ...ctx });
    if (seq === roastSeq.current) setRoast(prev => ({ text: r.text, source: r.source, loading: false, key: prev.key + 1 }));
    return r.text;
  }, [me?.name, mood]);

  const showLock = useCallback((title: string, sub?: string, tone: LockFx["tone"] = "cyan") => {
    setLockFx({ id: Date.now(), title, sub, tone });
    sfx.lock(); haptic("heavy");
    setTimeout(() => setLockFx(f => (f && Date.now() - f.id >= 1300 ? null : f)), 1400);
  }, []);

  // ── 定位：先同意 → watchPosition 持續追蹤（出國也會跟著更新）──
  const watchId = useRef<number | null>(null);
  const startWatch = useCallback(() => {
    if (!("geolocation" in navigator)) { setLocStatus("unavailable"); return; }
    if (watchId.current !== null) return;
    setLocStatus(s => (s === "granted" ? s : "asking"));
    watchId.current = navigator.geolocation.watchPosition(
      p => {
        setLocStatus("granted");
        setLoc(prev => {
          const next: Loc = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: Date.now(), label: prev?.label, countryCode: prev?.countryCode, currency: prev?.currency };
          if (prev && dist(prev, next) < 25) return prev; // 小抖動不更新
          // 移動超過 500m 才重新反查地名
          if (prev && dist(prev, next) < 500) return next;
          return { ...next, label: undefined };
        });
      },
      err => {
        if (err.code === err.PERMISSION_DENIED) { setLocStatus("denied"); localStorage.setItem(CONSENT, "no"); }
        else setLocStatus(s => (s === "granted" ? s : "unavailable"));
      },
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 },
    );
  }, []);

  const grantLocation = useCallback(() => { localStorage.setItem(CONSENT, "yes"); startWatch(); }, [startWatch]);
  const declineLocation = useCallback(() => { localStorage.setItem(CONSENT, "no"); setLocStatus("denied"); }, []);

  useEffect(() => {
    if (!me) return;
    if (localStorage.getItem(CONSENT) === "yes") startWatch();
    // App 回到前景時重新抓（例如飛機落地打開 App）
    const onVis = () => { if (document.visibilityState === "visible" && localStorage.getItem(CONSENT) === "yes") navigator.geolocation?.getCurrentPosition(() => {}, () => {}, { maximumAge: 0 }); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [me, startWatch]);

  useEffect(() => { if (loc) localStorage.setItem("fp5_loc", JSON.stringify(loc)); }, [loc]);

  // 地名 / 國家 / 幣別
  useEffect(() => {
    if (!me || !loc || loc.label) return;
    api<{ label: string; countryCode: string; currency: string }>(`/geo/reverse?lat=${loc.lat}&lng=${loc.lng}`).then(g => {
      setLoc(l => (l ? { ...l, label: g.label, countryCode: g.countryCode, currency: g.currency || l.currency } : l));
      if (g.currency && me.settings.currency !== g.currency) {
        api<Me>("/me", { method: "PATCH", body: { settings: { currency: g.currency, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } } }).then(setMe).catch(() => {});
        if (loc && me.settings.currency) toast(`偵測到你在新地區，幣別切換為 ${g.currency}`, { description: "出國還記得吃飯，系統給你一點掌聲。" });
      }
    }).catch(() => {});
  }, [me, loc]);

  const currency = loc?.currency || me?.settings.currency || "TWD";

  // ── 附近餐廳 ──
  const refreshPlaces = useCallback((force = false) => {
    if (!me || !loc) return;
    const radius = me.settings.radius || 1500;
    const f = fetchedAt.current;
    if (!force && f && f.r === radius && dist(f, loc) < 300 && Date.now() - f.t < 10 * 60 * 1000) return;
    fetchedAt.current = { lat: loc.lat, lng: loc.lng, t: Date.now(), r: radius };
    setPlacesState("loading");
    api<{ places: Place[]; source: string; currency: string }>(`/places/nearby?lat=${loc.lat}&lng=${loc.lng}&radius=${radius}${loc.currency ? `&currency=${loc.currency}` : ""}`)
      .then(r => { setPlaces(r.places); setPlacesSource(r.source); setPlacesState("ready"); })
      .catch(e => { setPlacesState("error"); fetchedAt.current = null; toast.error(e.message); });
  }, [me, loc]);
  useEffect(() => { refreshPlaces(); }, [refreshPlaces]);

  // ── 即時事件（戳戳 / 好友 / 飯點提醒）──
  const refreshBadges = useCallback(() => {
    if (!me) return;
    api<Poke[]>("/pokes").then(l => setUnread(l.filter(p => !p.readAt).length)).catch(() => {});
    api<any[]>("/friends").then(l => setIncoming(l.filter(f => f.status === "incoming").length)).catch(() => {});
  }, [me]);
  useEffect(() => { refreshBadges(); }, [refreshBadges]);

  useEffect(() => {
    if (!me) return;
    let es: EventSource | null = null, retry: any;
    const open = () => {
      es = new EventSource(`${API_BASE}/api/events?token=${encodeURIComponent(tokenStore.get() || "")}`);
      es.addEventListener("poke", (e: MessageEvent) => {
        const p: Poke = JSON.parse(e.data);
        setLastPoke(p); setUnread(n => n + 1);
        sfx.poke(); haptic("medium");
      });
      es.addEventListener("friend", (e: MessageEvent) => {
        const d = JSON.parse(e.data);
        toast(d.type === "request" ? `🙋 ${d.by.name} 想加你好友` : `🤝 ${d.by.name} 接受了你的好友邀請`);
        refreshBadges();
      });
      es.addEventListener("reminder", (e: MessageEvent) => {
        const d = JSON.parse(e.data);
        sfx.poke(); haptic("medium");
        toast(d.title, { description: d.body, duration: 10000 });
        setRoast(r => ({ text: d.body, source: "ai", loading: false, key: r.key + 1 }));
      });
      es.onerror = () => { es?.close(); retry = setTimeout(open, 5000); };
    };
    open();
    return () => { es?.close(); clearTimeout(retry); };
  }, [me, refreshBadges]);

  const value: Store = {
    config, me, setMe, logout, tab, setTab,
    locStatus, loc, grantLocation, declineLocation, currency,
    places, placesState, placesSource, refreshPlaces,
    roast, say,
    mood, setMood, moodLocked, setMoodLocked, budget, setBudget, budgetLocked, setBudgetLocked,
    lockFx, showLock,
    unreadPokes, incomingRequests, refreshBadges, lastPoke, hasPush, setHasPush,
    mealsVersion, bumpMeals: () => setMV(v => v + 1),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

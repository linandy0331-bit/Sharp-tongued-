import { AnimatePresence, motion } from "framer-motion";
import { Lock, LockOpen, MapPin, Minus, Plus, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MOODS, pickLocal } from "@shared/roasts";
import { priceForLevel, type Place } from "@shared/types";
import { haptic, sfx } from "@/lib/fx";
import { cn, money } from "@/lib/util";
import { useStore } from "@/store";
import { LargeTitle } from "@/components/Chrome";
import { GachaReveal, RARITY, rarityOf } from "@/components/Gacha";
import { MealSheet, placeToDraft, type MealDraft } from "@/components/MealSheet";
import { PlaceCard } from "@/components/PlaceCard";
import { RoastBar } from "@/components/RoastBar";
import { Btn, Card, Segmented, Spinner } from "@/components/ui";
import { Wheel } from "@/components/Wheel";

const VAGUE = ["隨便", "不知道", "沒想法", "都可以", "whatever", "啥都行", "看你", "無所謂", "都好"];

export function LocationChip() {
  const { locStatus, loc, places, placesState, grantLocation, refreshPlaces } = useStore();
  if (locStatus === "denied" || locStatus === "unavailable" || locStatus === "need-consent")
    return <button onClick={grantLocation} className="flex items-center gap-1 rounded-full bg-red/15 px-3 py-1.5 text-[13px] font-semibold text-red"><MapPin size={14} />開啟定位</button>;
  return (
    <button onClick={() => { sfx.tap(); refreshPlaces(true); }} className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[13px] font-semibold">
      {locStatus === "asking" || placesState === "loading" ? <Spinner className="h-3.5 w-3.5 text-cyan" /> : <MapPin size={14} className="text-cyan" />}
      <span className="truncate">{loc?.label || (locStatus === "asking" ? "定位中…" : "定位完成")}</span>
      {placesState === "ready" && <span className="shrink-0 text-cyan">· {places.length}間</span>}
    </button>
  );
}

function StepBadge({ n, done }: { n: number; done: boolean }) {
  return (
    <motion.span animate={done ? { scale: [1, 1.3, 1], backgroundColor: "#30d158" } : {}} className={cn("flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-bold", done ? "bg-green text-black" : "bg-white/15")}>
      {done ? <Lock size={13} strokeWidth={3} /> : n}
    </motion.span>
  );
}

export default function Decide() {
  const s = useStore();
  const { me, mood, setMood, moodLocked, setMoodLocked, budget, setBudget, budgetLocked, setBudgetLocked, currency, places, placesState, locStatus, say, showLock } = s;
  const [mode, setMode] = useState<"force" | "wheel" | "search">("force");
  const [budgetInput, setBudgetInput] = useState(budget != null ? String(budget) : "");
  const [gacha, setGacha] = useState<Place | null>(null);
  const [picked, setPicked] = useState<Place | null>(null);
  const [redraws, setRedraws] = useState(0);
  const seen = useRef(new Set<string>());
  const [draft, setDraft] = useState<MealDraft | null>(null);
  const [wheelItems, setWheelItems] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("fp5_wheel") || "") } catch { return ["拉麵", "便當", "火鍋", "壽司", "炸雞", "牛肉麵"]; } });
  const [wheelResult, setWheelResult] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Place[] | null>(null);
  const lastMoodRoast = useRef(0);

  useEffect(() => { localStorage.setItem("fp5_wheel", JSON.stringify(wheelItems)); }, [wheelItems]);
  useEffect(() => { if (!s.roast.text) say(new Date().getHours() < 5 ? "latenight" : "welcome", { name: me?.name }); }, []); // eslint-disable-line

  const scale = priceForLevel(1, currency) / 120;
  const quick = [80, 120, 150, 200, 300, 500].map(v => Math.round((v * scale) / (scale >= 5 ? 100 : 10)) * (scale >= 5 ? 100 : 10));
  const bNum = budgetInput === "" ? null : Number(budgetInput);
  const ready = moodLocked && budgetLocked;
  const inBudget = useMemo(() => places.filter(p => budget != null && p.price <= budget && p.openNow !== false), [places, budget]);

  // ── 鎖定 ──
  const lockMood = () => {
    if (!mood) { sfx.error(); haptic("error"); return; }
    setMoodLocked(true);
    showLock("心情鎖定", pickLocal("mood_lock", { mood }));
    say("mood_lock", { mood });
  };
  const lockBudget = () => {
    if (bNum == null || !Number.isFinite(bNum)) { sfx.error(); haptic("error"); return; }
    setBudget(bNum); setBudgetLocked(true);
    showLock("預算鎖定", pickLocal("budget_lock", { budget: bNum }), bNum < 60 * scale ? "red" : "cyan");
    say("budget_lock", { budget: bNum, currency });
  };
  const unlock = (what: "mood" | "budget") => {
    sfx.unlock(); haptic("medium");
    if (what === "mood") setMoodLocked(false); else setBudgetLocked(false);
    setPicked(null); setWheelResult(null);
    say("unlock");
  };

  // ── 強制愛：預算內只推一家 ──
  const forcePick = (isRedraw = false) => {
    if (locStatus !== "granted" && !places.length) { say("location_denied"); sfx.error(); return; }
    if (placesState === "loading") { sfx.error(); return; }
    let pool = inBudget.filter(p => !seen.current.has(p.id));
    if (!pool.length && inBudget.length) { seen.current.clear(); pool = inBudget; }
    if (!pool.length) { say(places.length ? "over_budget" : "no_restaurants", { budget: budget ?? undefined }); sfx.error(); haptic("error"); return; }
    // 評分高的機率比較大，但不是絕對
    const w = pool.map(p => Math.pow((p.rating ?? 3.8) - 2.5, 2) + 0.4);
    let r = Math.random() * w.reduce((a, b) => a + b, 0), choice = pool[0];
    for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) { choice = pool[i]; break; } }
    seen.current.add(choice.id);
    if (isRedraw) { const n = redraws + 1; setRedraws(n); say("redraw", { count: n }); }
    setPicked(null);
    setGacha(choice);
  };

  const onGachaDone = () => {
    const p = gacha!;
    setGacha(null); setPicked(p);
    if (!redraws) say("pick", { restaurant: p.name, price: p.price, budget: budget ?? undefined, currency });
  };

  // ── 轉盤 ──
  const fillFromNearby = () => {
    const pool = [...inBudget].sort(() => Math.random() - 0.5).slice(0, 10).map(p => p.name);
    if (!pool.length) say("over_budget", { budget: budget ?? undefined });
    return pool;
  };
  const confirmWheel = () => {
    if (!wheelResult) return;
    const place = places.find(p => p.name === wheelResult);
    if (place) { setDraft(placeToDraft(place, "wheel")); return; }
    showLock("就吃" + (wheelResult.length > 4 ? "這個" : wheelResult), "幫你找附近有賣的店", "yellow");
    setMode("search"); doSearch(wheelResult);
  };

  // ── 搜尋 ──
  const doSearch = (raw = q) => {
    const query = raw.trim();
    setQ(query);
    if (!query || VAGUE.some(v => query.toLowerCase().includes(v))) { setFound(null); say("search_vague"); sfx.error(); return; }
    sfx.select();
    const ql = query.toLowerCase();
    const list = places.filter(p => p.name.toLowerCase().includes(ql) || (p.type || "").toLowerCase().includes(ql))
      .sort((a, b) => Number(budget != null && a.price > budget) - Number(budget != null && b.price > budget) || (a.distance ?? 0) - (b.distance ?? 0));
    setFound(list);
    if (!list.length) say("search_empty", { query });
    else say("search_found", { count: list.length, query });
  };

  return (
    <div className="pb-28">
      <LargeTitle sub={new Date().toLocaleDateString("zh-TW", { month: "long", day: "numeric", weekday: "long" })} title="今天吃什麼" right={<LocationChip />} />
      <div className="relative z-10 space-y-3 px-4">
        <RoastBar />

        {/* ① 心情 */}
        <Card className={cn(moodLocked && "border border-green/30")}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[17px] font-bold"><StepBadge n={1} done={moodLocked} />今天心情</div>
            {moodLocked && <button onClick={() => unlock("mood")} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[13px] text-label2"><LockOpen size={13} />反悔</button>}
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {moodLocked ? (
              <motion.div key="locked" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
                className="flex items-center gap-3 rounded-2xl bg-green/10 px-4 py-3">
                <span className="text-[34px]">{MOODS.find(m => m.label === mood)?.emoji || "🫥"}</span>
                <div className="flex-1"><div className="text-[12px] text-green">已鎖定</div><div className="text-[20px] font-black">{mood}</div></div>
                <Lock className="text-green" />
              </motion.div>
            ) : (
              <motion.div key="pick" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                <div className="grid grid-cols-4 gap-2">
                  {MOODS.map((m, i) => (
                    <motion.button key={m.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.015 } }} whileTap={{ scale: 0.88 }}
                      onClick={() => {
                        setMood(m.label); sfx.select(); haptic("light");
                        if (Date.now() - lastMoodRoast.current > 1500) { lastMoodRoast.current = Date.now(); say("mood_pick", { mood: m.label }); }
                      }}
                      className={cn("flex flex-col items-center gap-0.5 rounded-2xl px-1 py-2.5 text-[11px] font-semibold transition-colors", mood === m.label ? "bg-purple/30 text-white ring-2 ring-purple" : "bg-bg3 text-label2")}>
                      <span className="text-[22px]">{m.emoji}</span>{m.label}
                    </motion.button>
                  ))}
                </div>
                <Btn color="purple" className={cn("mt-3 w-full py-3.5", mood && "glow-pulse")} disabled={!mood} onClick={lockMood}><Lock size={17} />確定心情{mood ? `：${mood}` : ""}</Btn>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>

        {/* ② 預算 */}
        <Card className={cn(budgetLocked && "border border-green/30")}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[17px] font-bold"><StepBadge n={2} done={budgetLocked} />這餐預算</div>
            {budgetLocked && <button onClick={() => unlock("budget")} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[13px] text-label2"><LockOpen size={13} />反悔</button>}
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {budgetLocked && budget != null ? (
              <motion.div key="locked" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
                className="flex items-center gap-3 rounded-2xl bg-green/10 px-4 py-3">
                <span className="text-[34px]">👛</span>
                <div className="flex-1"><div className="text-[12px] text-green">已鎖定・附近 {inBudget.length} 間預算內</div><div className="font-round text-[26px] font-black tabular">{money(budget, currency)}</div></div>
                <Lock className="text-green" />
              </motion.div>
            ) : (
              <motion.div key="pick" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                <div className="flex items-center gap-2">
                  <motion.button whileTap={{ scale: 0.85 }} onClick={() => { sfx.tick(); haptic("light"); setBudgetInput(String(Math.max(0, (bNum || 0) - Math.round(10 * scale)))); }} className="flex h-12 w-12 items-center justify-center rounded-full bg-bg3"><Minus /></motion.button>
                  <div className="relative flex-1">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-label2">{currency}</span>
                    <input value={budgetInput} onChange={e => setBudgetInput(e.target.value.replace(/\D/g, "").slice(0, 7))} inputMode="numeric" placeholder="0"
                      className="font-round w-full rounded-2xl bg-bg3 py-3 pl-14 pr-4 text-right text-[34px] font-black tabular text-cyan outline-none" />
                  </div>
                  <motion.button whileTap={{ scale: 0.85 }} onClick={() => { sfx.tick(); haptic("light"); setBudgetInput(String((bNum || 0) + Math.round(10 * scale))); }} className="flex h-12 w-12 items-center justify-center rounded-full bg-bg3"><Plus /></motion.button>
                </div>
                <div className="mt-2.5 flex gap-1.5 overflow-x-auto">
                  {quick.map(v => (
                    <motion.button key={v} whileTap={{ scale: 0.9 }} onClick={() => { setBudgetInput(String(v)); sfx.select(); haptic("light"); }}
                      className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-[14px] font-semibold tabular", bNum === v ? "bg-cyan text-black" : "bg-bg3 text-label2")}>{v}</motion.button>
                  ))}
                </div>
                <motion.div key={bNum === null ? "x" : Math.min(5, Math.floor((bNum || 0) / (60 * scale)))} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                  className="mt-2.5 rounded-xl bg-red/10 px-3 py-2 text-[13px] font-semibold text-[#ffb4ae]">
                  {bNum === null ? "輸個數字，窮到連預算都不知道？" : bNum <= 0 ? "零元？你是來乞討的嗎？" : bNum < 60 * scale ? "這點錢你是要吃空氣？" : bNum < 120 * scale ? "窮廢物預算，系統尊重但不認同。" : bNum < 300 * scale ? "中等預算配中等人生。" : "有錢了不起喔？"}
                  {placesState === "ready" && bNum !== null && <span className="text-label2">　附近 {places.filter(p => p.price <= bNum).length} 間吃得起</span>}
                </motion.div>
                <Btn color="cyan" className={cn("mt-3 w-full py-3.5", bNum !== null && "glow-pulse")} disabled={bNum === null} onClick={lockBudget}><Lock size={17} />確定預算{bNum !== null ? `：${money(bNum, currency)}` : ""}</Btn>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>

        {/* ③ 決定 */}
        <Card className="overflow-hidden">
          <div className="mb-3 flex items-center gap-2 text-[17px] font-bold"><StepBadge n={3} done={false} />讓系統決定</div>
          <Segmented value={mode} onChange={setMode} items={[{ value: "force", label: "😈 強制愛" }, { value: "wheel", label: "🎡 轉盤" }, { value: "search", label: "🔍 我想吃…" }]} />

          <div className={cn("relative mt-4 transition", !ready && "pointer-events-none select-none blur-[3px] opacity-40")}>
            {mode === "force" && (
              <div>
                <p className="mb-3 text-[14px] leading-relaxed text-label2">按下去，系統從附近 <b className="text-white">{inBudget.length}</b> 間預算內、營業中的店<b className="text-white">只選一家</b>給你。你的主觀意願沒有參考價值。</p>
                <motion.button whileTap={{ scale: 0.95 }} onClick={() => forcePick(false)}
                  className="relative w-full overflow-hidden rounded-[18px] py-5 text-[20px] font-black text-white shadow-[0_10px_30px_rgba(255,69,58,.4)]"
                  style={{ background: "linear-gradient(135deg,#ff453a,#ff375f 50%,#bf5af2)" }}>
                  <motion.span className="absolute inset-0 bg-[linear-gradient(110deg,transparent_30%,rgba(255,255,255,.35)_50%,transparent_70%)]" animate={{ x: ["-100%", "100%"] }} transition={{ repeat: Infinity, duration: 2.2, ease: "linear" }} />
                  <span className="relative">😈 強制愛我</span>
                </motion.button>
                {placesState === "loading" && <div className="mt-3 flex items-center justify-center gap-2 text-[13px] text-label2"><Spinner className="h-4 w-4" />正在掃描附近所有餐廳…</div>}
                <AnimatePresence>
                  {picked && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[13px] font-bold" style={{ color: RARITY[rarityOf(picked)].c }}>{rarityOf(picked)} · 系統強制推薦</span>
                        <button onClick={() => forcePick(true)} className="flex items-center gap-1 rounded-full bg-red/15 px-3 py-1 text-[13px] font-semibold text-red"><RefreshCw size={13} />重抽{redraws ? `（${redraws}）` : ""}</button>
                      </div>
                      <PlaceCard p={picked} currency={currency} budget={budget} highlight={RARITY[rarityOf(picked)].c} onEat={() => setDraft(placeToDraft(picked, "pick"))} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {mode === "wheel" && (
              <div>
                <Wheel items={wheelItems} onItems={setWheelItems} onSpinStart={() => { setWheelResult(null); say("wheel_spin"); }} disabled={!ready}
                  onResult={it => { setWheelResult(it); say("wheel_result", { item: it }); }} fillSuggestions={fillFromNearby} />
                <AnimatePresence>
                  {wheelResult && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 flex gap-2">
                      <Btn color="yellow" className="flex-[2] py-3.5" onClick={confirmWheel}><Lock size={17} />確定吃「{wheelResult}」</Btn>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {mode === "search" && (
              <div>
                <form onSubmit={e => { e.preventDefault(); doSearch(); }} className="flex gap-2">
                  <input value={q} onChange={e => setQ(e.target.value)} placeholder="拉麵、咖哩、店名…" className="ios-input flex-1" enterKeyHint="search" />
                  <Btn color="cyan" type="submit" className="px-5">找</Btn>
                </form>
                <div className="mt-3 space-y-2">
                  {found?.slice(0, 15).map(p => <PlaceCard key={p.id} p={p} currency={currency} budget={budget} onEat={() => setDraft(placeToDraft(p, "search"))} />)}
                  {found && !found.length && q && (
                    <Btn kind="tinted" color="yellow" className="w-full" onClick={() => setDraft({ restaurant: { name: q }, source: "manual", item: q })}>附近查不到，直接記錄「{q}」</Btn>
                  )}
                </div>
              </div>
            )}

          </div>
          {!ready && (
            <div className="absolute inset-x-0 bottom-0 top-[96px] flex flex-col items-center justify-center gap-2 text-center">
              <motion.div animate={{ rotate: [0, -10, 10, 0] }} transition={{ repeat: Infinity, duration: 2 }}><Lock size={36} className="text-label2" /></motion.div>
              <div className="px-8 text-[15px] font-bold">先把心情跟預算按「確定」鎖起來</div>
              <div className="text-[13px] text-label2">沒鎖定就想吃？系統不跟沒主見的人談。</div>
            </div>
          )}
        </Card>
      </div>

      <AnimatePresence>{gacha && <GachaReveal place={gacha} currency={currency} onDone={onGachaDone} />}</AnimatePresence>
      <MealSheet draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}

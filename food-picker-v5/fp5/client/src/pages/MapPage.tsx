import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import type { Place } from "@shared/types";
import { km, money } from "@/lib/util";
import { sfx } from "@/lib/fx";
import { useStore } from "@/store";
import { LargeTitle } from "@/components/Chrome";
import { GMap } from "@/components/GMap";
import { MealSheet, placeToDraft, type MealDraft } from "@/components/MealSheet";
import { PlaceCard } from "@/components/PlaceCard";
import { Btn, Segmented, Spinner } from "@/components/ui";
import { LocationChip } from "./Decide";

const SRC: Record<string, string> = { google: "Google 地點", osm: "OpenStreetMap", demo: "示範資料" };

export default function MapPage() {
  const { loc, places, placesState, placesSource, budget, currency, me, locStatus, grantLocation } = useStore();
  const [filter, setFilter] = useState<"all" | "budget" | "open">("budget");
  const [sort, setSort] = useState<"dist" | "price" | "rating">("dist");
  const [sel, setSel] = useState<Place | null>(null);
  const [draft, setDraft] = useState<MealDraft | null>(null);
  const [limit, setLimit] = useState(40);

  const list = useMemo(() => {
    let l = places;
    if (filter === "budget" && budget != null) l = l.filter(p => p.price <= budget);
    if (filter === "open") l = l.filter(p => p.openNow !== false);
    return [...l].sort((a, b) => sort === "price" ? a.price - b.price : sort === "rating" ? (b.rating ?? 0) - (a.rating ?? 0) : (a.distance ?? 0) - (b.distance ?? 0));
  }, [places, filter, sort, budget]);

  return (
    <div className="pb-28">
      <LargeTitle title="附近餐廳" sub={`半徑 ${km(me?.settings.radius || 1500)}`} right={<LocationChip />} />
      <div className="relative z-10 px-4">
        <div className="relative overflow-hidden rounded-[22px] bg-bg2" style={{ height: "42vh" }}>
          {loc ? <GMap center={loc} places={list.slice(0, 200)} budget={budget} currency={currency} selected={sel} onSelect={p => { sfx.select(); setSel(p); }} className="h-full w-full" />
            : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="text-[40px]">🗺️</div>
                <div className="text-[15px] text-label2">{locStatus === "asking" ? "正在取得你的位置…" : "要開定位才能顯示附近地圖。不給位置，系統只能用猜的。"}</div>
                {locStatus !== "asking" && <Btn color="blue" onClick={grantLocation}>開啟定位</Btn>}
              </div>
            )}
          {placesState === "loading" && (
            <div className="material absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1.5 text-[13px]"><Spinner className="h-4 w-4 text-cyan" />掃描附近所有餐廳中…</div>
          )}
        </div>

        <AnimatePresence>
          {sel && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3">
              <PlaceCard p={sel} currency={currency} budget={budget} highlight="#ffd60a" onEat={() => setDraft(placeToDraft(sel, "map"))} />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-4 space-y-2">
          <Segmented value={filter} onChange={setFilter} items={[{ value: "budget", label: budget != null ? `預算內 ≤${money(budget, currency)}` : "預算內" }, { value: "open", label: "營業中" }, { value: "all", label: "全部" }]} />
          <div className="flex items-center justify-between text-[13px] text-label2">
            <span>{list.length} 間{placesSource && `・資料：${SRC[placesSource] || placesSource}`}</span>
            <div className="flex gap-1">
              {([["dist", "距離"], ["price", "便宜"], ["rating", "評分"]] as const).map(([k, l]) => (
                <button key={k} onClick={() => { sfx.tap(); setSort(k); }} className={`rounded-full px-2.5 py-1 ${sort === k ? "bg-white/15 text-white" : ""}`}>{l}</button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-2 overflow-hidden rounded-[18px] bg-bg2">
          {list.slice(0, limit).map((p, i) => (
            <motion.button key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: Math.min(i, 15) * 0.02 } }}
              onClick={() => { sfx.tap(); setSel(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              className="flex w-full items-center gap-3 border-b border-white/5 px-4 py-3 text-left last:border-0 active:bg-white/5">
              <div className="w-10 shrink-0 text-center text-[12px] text-label3 tabular">{km(p.distance)}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{p.name}</div>
                <div className="truncate text-[12px] text-label2">{p.type}{p.rating ? ` · ★${p.rating.toFixed(1)}` : ""}{p.openNow === false ? " · 休息中" : ""}</div>
              </div>
              <div className={`font-round text-[15px] font-bold tabular ${budget != null && p.price > budget ? "text-red" : "text-cyan"}`}>{p.priceEstimated ? "~" : ""}{money(p.price, currency)}</div>
            </motion.button>
          ))}
          {!list.length && placesState === "ready" && <div className="p-6 text-center text-[14px] text-label2">這條件下一間都沒有。你的預算跟這城市不熟。</div>}
        </div>
        {list.length > limit && <Btn kind="gray" className="mt-2 w-full" onClick={() => setLimit(l => l + 60)}>再顯示 60 間</Btn>}
        <p className="mt-3 text-center text-[11px] text-label3">價格前面有「~」代表依店家等級估算，實際以店家為準</p>
      </div>
      <MealSheet draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}

import { motion } from "framer-motion";
import type { Place } from "@shared/types";
import { appleMaps, gmapsDir, km, money } from "@/lib/util";
import { sfx } from "@/lib/fx";

export function PlaceCard({ p, currency, budget, onEat, highlight }: { p: Place; currency: string; budget?: number | null; onEat?: () => void; highlight?: string }) {
  const over = budget != null && p.price > budget;
  return (
    <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="rounded-[18px] border p-3.5" style={{ borderColor: highlight ? highlight + "66" : "rgba(255,255,255,0.08)", background: highlight ? `linear-gradient(150deg, ${highlight}22, #1c1c1e 60%)` : "#1c1c1e" }}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[17px] font-bold">{p.name}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-label2">
            {p.type && <span>{p.type}</span>}
            {p.rating && <span className="text-yellow">★ {p.rating.toFixed(1)}{p.ratings ? <span className="text-label3"> ({p.ratings})</span> : null}</span>}
            <span>🚶 {km(p.distance)}</span>
            {p.openNow === true && <span className="text-green">營業中</span>}
            {p.openNow === false && <span className="text-red">休息中</span>}
          </div>
          {p.address && <div className="mt-0.5 truncate text-[12px] text-label3">{p.address}</div>}
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] text-label3">{p.priceEstimated ? "估計每人" : "每人"}</div>
          <div className={`font-round text-[20px] font-black tabular ${over ? "text-red" : "text-cyan"}`}>{money(p.price, currency)}</div>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <a href={p.mapsUrl || gmapsDir(p.lat, p.lng)} target="_blank" rel="noreferrer" onClick={() => sfx.tap()} className="flex-1 rounded-[11px] bg-[#0a84ff22] py-2 text-center text-[13px] font-semibold text-blue">Google 地圖</a>
        <a href={appleMaps(p.lat, p.lng, p.name)} target="_blank" rel="noreferrer" onClick={() => sfx.tap()} className="flex-1 rounded-[11px] bg-white/10 py-2 text-center text-[13px] font-semibold"> Apple 地圖</a>
        {onEat && <motion.button whileTap={{ scale: 0.94 }} onClick={onEat} className="flex-[1.2] rounded-[11px] bg-yellow py-2 text-[13px] font-bold text-black">就吃這家</motion.button>}
      </div>
    </motion.div>
  );
}

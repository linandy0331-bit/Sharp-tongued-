import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { Place } from "@shared/types";
import { haptic, sfx } from "@/lib/fx";
import { km, money } from "@/lib/util";
import { burst, rain } from "./FxLayer";

export const RARITY = {
  N: { c: "#8e8e93", label: "N", sub: "普通到不行" },
  R: { c: "#64d2ff", label: "R", sub: "還算可以" },
  SR: { c: "#bf5af2", label: "SR", sub: "你今天運氣不錯" },
  SSR: { c: "#ffd60a", label: "SSR", sub: "傳說級！你不配但還是給你" },
} as const;
export type Rarity = keyof typeof RARITY;

export function rarityOf(p: Place): Rarity {
  const r = p.rating ?? 3.5 + Math.random();
  if (r >= 4.6) return "SSR";
  if (r >= 4.3) return "SR";
  if (r >= 4.0) return "R";
  return "N";
}

// 強制愛抽卡動畫：卡背蓄力 → 光束 → 翻牌 → 稀有度砸下來
export function GachaReveal({ place, currency, onDone }: { place: Place; currency: string; onDone: () => void }) {
  const rar = rarityOf(place);
  const cfg = RARITY[rar];
  const [phase, setPhase] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    sfx.drumroll(); haptic("medium");
    const iv = setInterval(() => haptic("light"), 120);
    const t1 = setTimeout(() => { clearInterval(iv); setPhase(1); sfx.whoosh(); }, 1100);
    const t2 = setTimeout(() => {
      setPhase(2); sfx.reveal(rar); haptic("success");
      burst({ count: rar === "SSR" ? 220 : rar === "SR" ? 140 : 80, power: rar === "SSR" ? 20 : 14, colors: [cfg.c, "#fff", "#ffd60a"], y: innerHeight * 0.45 });
      if (rar === "SSR") rain(["⭐", "✨", "👑", "🍽️"], 36);
    }, 1550);
    return () => { clearInterval(iv); clearTimeout(t1); clearTimeout(t2); };
  }, [rar, cfg.c]);

  return (
    <motion.div className="fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-hidden bg-black/90 backdrop-blur-md"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => phase === 2 && onDone()}>
      {/* 放射光束 */}
      <motion.div className="absolute h-[200vmax] w-[200vmax]"
        style={{ background: `repeating-conic-gradient(from 0deg, ${cfg.c}00 0deg 8deg, ${cfg.c}30 8deg 14deg)` }}
        initial={{ opacity: 0, rotate: 0 }} animate={{ opacity: phase >= 1 ? 1 : 0.15, rotate: 360 }} transition={{ rotate: { repeat: Infinity, duration: 14, ease: "linear" }, opacity: { duration: 0.4 } }} />
      <motion.div className="absolute h-72 w-72 rounded-full" style={{ background: cfg.c, filter: "blur(70px)" }}
        animate={{ scale: phase === 0 ? [0.4, 0.7, 0.4] : phase === 1 ? 1.8 : 1.2, opacity: phase === 0 ? 0.3 : 0.55 }} transition={{ repeat: phase === 0 ? Infinity : 0, duration: 0.5 }} />

      <motion.div className="relative" style={{ perspective: 1000 }}
        animate={phase === 0 ? { x: [-3, 3, -4, 4, -2, 2, 0], rotate: [-2, 2, -3, 3, 0] } : { x: 0 }}
        transition={{ repeat: phase === 0 ? Infinity : 0, duration: 0.35 }}>
        <motion.div className="relative h-[300px] w-[220px]" style={{ transformStyle: "preserve-3d" }}
          initial={{ rotateY: 0, scale: 0.6 }} animate={{ rotateY: phase === 2 ? 180 : phase === 1 ? 90 : 0, scale: phase === 2 ? 1 : 0.9 }}
          transition={{ type: "spring", stiffness: 140, damping: 16 }}>
          {/* 卡背 */}
          <div className="absolute inset-0 flex items-center justify-center rounded-[22px] border-2" style={{ backfaceVisibility: "hidden", borderColor: cfg.c, background: "radial-gradient(circle at 50% 40%, #2c2c2e, #0b0b0c)" }}>
            <div className="text-center">
              <div className="text-[64px]">😈</div>
              <div className="mt-2 text-[13px] font-bold tracking-[0.3em] text-white/60">強制愛</div>
            </div>
          </div>
          {/* 卡面 */}
          <div className="absolute inset-0 flex flex-col overflow-hidden rounded-[22px] border-2 p-4" style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)", borderColor: cfg.c, background: `linear-gradient(160deg, ${cfg.c}33, #1c1c1e 55%)`, boxShadow: `0 0 50px ${cfg.c}88` }}>
            <div className="text-[13px] font-black tracking-widest" style={{ color: cfg.c }}>{cfg.label}</div>
            <div className="mt-auto">
              <div className="text-[13px] text-label2">{place.type || "餐廳"}</div>
              <div className="text-[24px] font-black leading-tight">{place.name}</div>
              <div className="mt-2 flex items-center gap-2 text-[13px] text-label2">
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-bold text-white">{place.priceEstimated ? "約 " : ""}{money(place.price, currency)}</span>
                {place.rating && <span className="text-yellow">★ {place.rating.toFixed(1)}</span>}
                <span>{km(place.distance)}</span>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>

      <AnimatePresence>
        {phase === 2 && (
          <>
            <motion.div className="relative mt-8 text-[64px] font-black italic tracking-tight" style={{ color: cfg.c, textShadow: `0 0 30px ${cfg.c}, 0 0 60px ${cfg.c}` }}
              initial={{ scale: 4, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: -4 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}>
              {rar === "SSR" ? "S·S·R" : cfg.label}
            </motion.div>
            <motion.div className="relative text-[14px] font-semibold text-white/80" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>{cfg.sub}</motion.div>
            <motion.div className="relative mt-6 text-[13px] text-white/50" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.4, 1] }} transition={{ delay: 0.7, duration: 1.5, repeat: Infinity }}>點一下繼續</motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

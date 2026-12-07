import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";
import { useStore } from "@/store";
import { burst } from "./FxLayer";

const TONE = { cyan: "#64d2ff", red: "#ff453a", yellow: "#ffd60a" };

// 「確定」後的鎖定特效：鎖頭扣下 → 震動波 → 印章蓋下 → 彩帶
export function LockOverlay() {
  const { lockFx } = useStore();
  const c = TONE[lockFx?.tone || "cyan"];

  useEffect(() => {
    if (!lockFx) return;
    const t = setTimeout(() => burst({ count: 90, power: 15, colors: [c, "#fff", "#ffd60a"], y: innerHeight * 0.42 }), 330);
    return () => clearTimeout(t);
  }, [lockFx, c]);

  return (
    <AnimatePresence>
      {lockFx && (
        <motion.div key={lockFx.id} className="pointer-events-none fixed inset-0 z-[150] flex flex-col items-center justify-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
          <motion.div className="absolute inset-0 bg-black/60 backdrop-blur-[6px]" />
          {/* 掃描光 */}
          <motion.div className="absolute inset-x-0 h-24" style={{ background: `linear-gradient(transparent, ${c}33, transparent)` }}
            initial={{ top: "-10%" }} animate={{ top: "110%" }} transition={{ duration: 0.7, ease: "easeIn" }} />
          {/* 衝擊波 */}
          {[0, 1, 2].map(i => (
            <motion.div key={i} className="absolute rounded-full border-2" style={{ borderColor: c, top: "42%", left: "50%", x: "-50%", y: "-50%" }}
              initial={{ width: 40, height: 40, opacity: 0 }} animate={{ width: [40, 520], height: [40, 520], opacity: [0.9, 0] }}
              transition={{ delay: 0.32 + i * 0.12, duration: 0.8, ease: "easeOut" }} />
          ))}
          <motion.div className="relative" style={{ marginTop: "-8vh" }}
            initial={{ scale: 1.8, opacity: 0, rotate: -12 }} animate={{ scale: [1.8, 1, 1.08, 1], opacity: 1, rotate: 0, x: [0, 0, -6, 6, -3, 0] }}
            transition={{ duration: 0.6, times: [0, 0.5, 0.7, 1] }}>
            <svg width="120" height="140" viewBox="0 0 120 140" style={{ filter: `drop-shadow(0 0 24px ${c})` }}>
              <motion.path d="M30 62 V40 a30 30 0 0 1 60 0 V62" fill="none" stroke={c} strokeWidth="12" strokeLinecap="round"
                initial={{ y: -22, rotate: -18 }} animate={{ y: 0, rotate: 0 }} style={{ originX: "90px", originY: "62px" }}
                transition={{ delay: 0.25, type: "spring", stiffness: 900, damping: 18 }} />
              <rect x="14" y="58" width="92" height="74" rx="16" fill={c} />
              <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.34, type: "spring", stiffness: 600, damping: 14 }} style={{ originX: "60px", originY: "95px" }}>
                <circle cx="60" cy="90" r="10" fill="#000" />
                <rect x="55" y="94" width="10" height="20" rx="4" fill="#000" />
              </motion.g>
            </svg>
          </motion.div>
          <motion.div className="relative mt-6 rounded-xl border-[3px] px-5 py-1 text-[34px] font-black tracking-[0.25em]"
            style={{ color: c, borderColor: c, textShadow: `0 0 20px ${c}` }}
            initial={{ scale: 2.6, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }}
            transition={{ delay: 0.36, type: "spring", stiffness: 520, damping: 16 }}>
            {lockFx.title}
          </motion.div>
          {lockFx.sub && (
            <motion.div className="relative mt-4 max-w-[80%] text-center text-[15px] font-semibold text-white/90"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
              {lockFx.sub}
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

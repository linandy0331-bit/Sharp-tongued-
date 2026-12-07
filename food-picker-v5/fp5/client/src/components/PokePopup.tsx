import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { Poke } from "@shared/types";
import { assetUrl } from "@/lib/api";
import { useStore } from "@/store";
import { burst } from "./FxLayer";
import { Avatar, Btn } from "./ui";

// 收到戳戳：整個畫面被戳一下
export function PokePopup() {
  const { lastPoke, setTab } = useStore();
  const [p, setP] = useState<Poke | null>(null);
  useEffect(() => {
    if (!lastPoke) return;
    setP(lastPoke);
    burst({ emojis: ["👉", "💥", "👀"], count: 20, power: 12, y: innerHeight * 0.3 });
  }, [lastPoke]);
  return (
    <AnimatePresence>
      {p && (
        <motion.div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setP(null)}>
          <motion.div className="w-full max-w-[360px] rounded-[26px] bg-bg2 p-5" onClick={e => e.stopPropagation()}
            initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: 0, x: [0, -14, 14, -10, 10, 0] }} transition={{ type: "spring", stiffness: 400, damping: 14, x: { delay: 0.25, duration: 0.4 } }}>
            <div className="flex items-center gap-3">
              <Avatar user={p.from} size={48} />
              <div><div className="text-[18px] font-black">{p.from.alias || p.from.name}</div><div className="text-[13px] text-orange">戳了你一下 👉</div></div>
            </div>
            {p.message && <div className="mt-4 text-[20px] font-bold leading-snug">「{p.message}」</div>}
            {p.photo && <img src={assetUrl(p.photo)} className="mt-3 max-h-64 w-full rounded-2xl object-cover" alt="" />}
            <div className="mt-5 flex gap-2">
              <Btn kind="gray" className="flex-1" onClick={() => setP(null)}>已讀不回</Btn>
              <Btn color="red" className="flex-1" onClick={() => { setP(null); setTab("friends"); }}>回戳</Btn>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

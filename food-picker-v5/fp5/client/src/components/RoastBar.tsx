import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useStore } from "@/store";
import { haptic } from "@/lib/fx";

function useTyping(text: string, key: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (!text) return;
    let i = 0;
    const id = setInterval(() => { i++; setN(i); if (i % 3 === 0) haptic("light"); if (i >= text.length) clearInterval(id); }, 28);
    return () => clearInterval(id);
  }, [text, key]);
  return text.slice(0, n);
}

// 系統毒舌泡泡：打字機效果 + AI 標記
export function RoastBar({ compact }: { compact?: boolean }) {
  const { roast, say, budget } = useStore();
  const shown = useTyping(roast.text, roast.key);
  const typing = shown.length < roast.text.length;

  return (
    <motion.button layout onClick={() => say("idle", { budget: budget ?? undefined })}
      className="relative flex w-full items-start gap-3 overflow-hidden rounded-[20px] border border-red/25 bg-gradient-to-br from-red/15 via-[#1c1c1e] to-[#1c1c1e] p-3.5 text-left">
      <motion.div className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red/20 text-[22px]"
        animate={roast.loading ? { rotate: [0, -12, 12, -8, 0] } : typing ? { scale: [1, 1.08, 1] } : {}}
        transition={{ repeat: roast.loading || typing ? Infinity : 0, duration: roast.loading ? 0.6 : 0.4 }}>
        😈
        {roast.loading && <span className="absolute inset-0 animate-ping rounded-full border-2 border-red/60" />}
      </motion.div>
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-red/80">
          系統毒舌
          {roast.source === "ai" && roast.text && <span className="rounded bg-purple/25 px-1.5 py-px text-[10px] text-purple">AI 即興</span>}
        </div>
        <AnimatePresence mode="wait">
          {roast.loading && !typing ? (
            <motion.div key="dots" className="flex h-[22px] items-center gap-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {[0, 1, 2].map(i => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-red" animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.12 }} />)}
              <span className="ml-1 text-[13px] text-label2">正在想怎麼嘴你…</span>
            </motion.div>
          ) : (
            <motion.div key={roast.key} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className={`${compact ? "text-[14px]" : "text-[15px]"} font-semibold leading-snug text-[#ffd0cc]`}>
              {shown || "點我，系統隨時準備嘴你。"}
              {typing && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-red" />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.button>
  );
}

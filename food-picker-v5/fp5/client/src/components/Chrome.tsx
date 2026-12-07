import { AnimatePresence, motion } from "framer-motion";
import { Dices, Map as MapIcon, NotebookPen, UserRound, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { useStore, type Tab } from "@/store";
import { Badge, Btn } from "./ui";

const TABS: { id: Tab; label: string; icon: typeof Dices }[] = [
  { id: "decide", label: "決定", icon: Dices },
  { id: "map", label: "地圖", icon: MapIcon },
  { id: "log", label: "紀錄", icon: NotebookPen },
  { id: "friends", label: "好友", icon: UsersRound },
  { id: "me", label: "我", icon: UserRound },
];

export function TabBar() {
  const { tab, setTab, unreadPokes, incomingRequests } = useStore();
  return (
    <nav className="material pb-safe fixed inset-x-0 bottom-0 z-50 border-t border-white/10">
      <div className="mx-auto flex max-w-[560px]">
        {TABS.map(t => {
          const on = tab === t.id;
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} className="relative flex flex-1 flex-col items-center gap-0.5 pb-0.5 pt-2">
              <motion.div className="relative" animate={on ? { scale: [1, 1.25, 1], y: [0, -3, 0] } : { scale: 1 }} transition={{ duration: 0.35 }}>
                <Icon size={25} strokeWidth={on ? 2.4 : 1.8} className={on ? "text-cyan" : "text-[#8e8e93]"} />
                {t.id === "friends" && <Badge n={unreadPokes + incomingRequests} />}
              </motion.div>
              <span className={`text-[10px] font-medium ${on ? "text-cyan" : "text-[#8e8e93]"}`}>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// iOS 大標題
export function LargeTitle({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="pt-safe relative z-10 px-4 pb-2">
      <div className="flex items-end justify-between gap-2 pt-3">
        <div className="shrink-0">
          {sub && <div className="text-[13px] font-semibold uppercase tracking-wide text-label2">{sub}</div>}
          <h1 className="whitespace-nowrap text-[34px] font-bold leading-tight tracking-tight">{title}</h1>
        </div>
        <div className="mb-1.5 flex min-w-0 justify-end">{right}</div>
      </div>
    </div>
  );
}

export function LocationGate() {
  const { me, locStatus, grantLocation, declineLocation, say } = useStore();
  return (
    <AnimatePresence>
      {me && locStatus === "need-consent" && (
        <motion.div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="pb-safe w-full max-w-[460px] rounded-t-[28px] bg-bg2 px-6 pt-7 sm:rounded-[28px] sm:pb-6"
            initial={{ y: 400 }} animate={{ y: 0 }} exit={{ y: 400 }} transition={{ type: "spring", stiffness: 300, damping: 30 }}>
            <motion.div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-blue/20 text-[40px]"
              animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 1.6 }}>📍</motion.div>
            <h2 className="text-center text-[22px] font-bold">讓系統知道你在哪</h2>
            <p className="mt-2 text-center text-[15px] leading-relaxed text-label2">
              系統會自動抓你的位置、掃描附近所有餐廳。你移動、出差、出國，位置都會自動更新，不用再自己打地址。
            </p>
            <ul className="mt-4 space-y-2 rounded-2xl bg-bg3 p-4 text-[14px] text-label2">
              <li>✅ 只在使用 App 時取得位置</li>
              <li>✅ 只用來找附近餐廳、換算當地幣別</li>
              <li>✅ 隨時可以在「設定 › 隱私權 › 定位服務」關掉</li>
            </ul>
            <Btn color="blue" className="mt-5 w-full py-4 text-[17px]" onClick={grantLocation}>同意並取得我的位置</Btn>
            <button className="mt-2 w-full py-3 text-[15px] text-label2" onClick={() => { declineLocation(); say("location_denied"); }}>先不要</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Meal, Place } from "@shared/types";
import { api } from "@/lib/api";
import { appleMaps, gmapsDir, money } from "@/lib/util";
import { useStore } from "@/store";
import { Btn, Sheet } from "./ui";

export interface MealDraft { restaurant: { name: string; placeId?: string; address?: string; lat?: number; lng?: number }; price?: number; source: Meal["source"]; item?: string }

export function placeToDraft(p: Place, source: Meal["source"]): MealDraft {
  return { restaurant: { name: p.name, placeId: p.id, address: p.address, lat: p.lat, lng: p.lng }, price: p.price, source };
}

// 確定用餐 → 精確記錄 日期時間 / 心情 / 店 / 餐點 / 花費 / 預算
export function MealSheet({ draft, onClose }: { draft: MealDraft | null; onClose: () => void }) {
  const { mood, budget, currency, showLock, say, bumpMeals, setBudgetLocked, me } = useStore();
  const [item, setItem] = useState("");
  const [cost, setCost] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Meal | null>(null);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    if (!draft) return;
    setItem(draft.item || ""); setSaved(null); setNow(new Date());
    const guess = draft.price ? (budget ? Math.min(draft.price, budget) : draft.price) : budget || "";
    setCost(guess ? String(guess) : "");
  }, [draft, budget]);

  const save = async () => {
    if (!draft) return;
    const c = Number(cost);
    if (!cost || !Number.isFinite(c) || c < 0) { toast.error("花費要填，系統要幫你記帳，你自己也該知道花了多少。"); return; }
    setSaving(true);
    try {
      const m = await api<Meal>("/meals", { body: { ...draft, item: item.trim() || draft.restaurant.name, cost: c, budget: budget ?? 0, mood, currency, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
      setSaved(m);
      bumpMeals();
      const line = await say("meal_saved", { restaurant: draft.restaurant.name, price: c, budget: budget ?? undefined, item: m.item });
      showLock("已記錄", line, budget && c > budget ? "red" : "yellow");
      setBudgetLocked(false); // 一餐一個預算，下一餐重新設定
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };

  const left = budget != null && cost ? budget - Number(cost) : null;

  return (
    <Sheet open={Boolean(draft)} onOpenChange={o => !o && onClose()} title={saved ? "記好了，去吃吧" : "確定吃這家？"}>
      {draft && (
        <div className="pb-4">
          <div className="rounded-2xl bg-bg3 p-4">
            <div className="text-[13px] text-label2">{now.toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short", hour12: false })}</div>
            <div className="mt-1 text-[22px] font-black">{draft.restaurant.name}</div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
              <span className="rounded-full bg-purple/20 px-2 py-0.5 text-purple">心情：{mood || "沒鎖定"}</span>
              <span className="rounded-full bg-cyan/20 px-2 py-0.5 text-cyan">預算：{budget != null ? money(budget, currency) : "沒鎖定"}</span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-label2">@{me?.handle}</span>
            </div>
          </div>

          {!saved ? (
            <>
              <label className="mt-4 block text-[13px] text-label2">吃了什麼（餐點）</label>
              <input className="ios-input mt-1.5" value={item} onChange={e => setItem(e.target.value)} placeholder="例：豚骨拉麵加蛋" maxLength={40} />
              <label className="mt-3 block text-[13px] text-label2">實際花費（{currency}）</label>
              <input className="ios-input mt-1.5 font-round text-[22px] font-black tabular" inputMode="decimal" value={cost} onChange={e => setCost(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" />
              {left !== null && (
                <div className={`mt-2 text-[13px] font-semibold ${left >= 0 ? "text-green" : "text-red"}`}>
                  {left >= 0 ? `👛 這餐省下 ${money(left, currency)}，窮鬼榜加分` : `💸 超支 ${money(-left, currency)}，系統會記住的`}
                </div>
              )}
              <Btn color="yellow" className="mt-5 w-full py-4 text-[17px]" onClick={save} disabled={saving}>{saving ? "記錄中…" : "🔒 確定，就吃這家"}</Btn>
            </>
          ) : (
            <div className="mt-4 space-y-2">
              {draft.restaurant.lat != null && (
                <div className="flex gap-2">
                  <a className="flex-1 rounded-[14px] bg-blue py-3.5 text-center font-semibold" href={gmapsDir(draft.restaurant.lat, draft.restaurant.lng!)} target="_blank" rel="noreferrer">Google 導航</a>
                  <a className="flex-1 rounded-[14px] bg-white/15 py-3.5 text-center font-semibold" href={appleMaps(draft.restaurant.lat, draft.restaurant.lng!, draft.restaurant.name)} target="_blank" rel="noreferrer"> Apple 地圖</a>
                </div>
              )}
              <Btn kind="gray" className="w-full" onClick={onClose}>完成</Btn>
              <p className="pt-1 text-center text-[12px] text-label3">吃完可以到「紀錄」寫餐後心得</p>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

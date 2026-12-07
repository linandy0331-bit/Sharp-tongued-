import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, MessageSquareText, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { MOODS } from "@shared/roasts";
import { TWD_RATE, type Meal } from "@shared/types";
import { api } from "@/lib/api";
import { haptic, sfx } from "@/lib/fx";
import { fmtDate, fmtTime, money } from "@/lib/util";
import { useStore } from "@/store";
import { LargeTitle } from "@/components/Chrome";
import { MealSheet, type MealDraft } from "@/components/MealSheet";
import { Btn, Sheet, Spinner } from "@/components/ui";

const dayOf = (m: Meal) => new Date(m.at).toLocaleDateString("sv-SE", { timeZone: m.tz });

export default function LogPage() {
  const { mealsVersion, currency, say, showLock } = useStore();
  const [meals, setMeals] = useState<Meal[] | null>(null);
  const [date, setDate] = useState("");
  const [open, setOpen] = useState<Meal | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [manual, setManual] = useState<MealDraft | null>(null);
  const [manualName, setManualName] = useState("");
  const [askManual, setAskManual] = useState(false);

  useEffect(() => { api<Meal[]>("/meals").then(setMeals).catch(e => toast.error(e.message)); }, [mealsVersion]);

  const shown = useMemo(() => (meals || []).filter(m => !date || dayOf(m) === date), [meals, date]);
  const groups = useMemo(() => {
    const g = new Map<string, Meal[]>();
    shown.forEach(m => { const k = dayOf(m); g.set(k, [...(g.get(k) || []), m]); });
    return [...g.entries()];
  }, [shown]);

  // 統計（換算成目前幣別）
  const conv = (m: Meal, v: number) => (v * (TWD_RATE[m.currency] ?? 1)) / (TWD_RATE[currency] ?? 1);
  const today = new Date().toLocaleDateString("sv-SE");
  const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7)); weekStart.setHours(0, 0, 0, 0);
  const all = meals || [];
  const todaySpent = all.filter(m => dayOf(m) === today).reduce((s, m) => s + conv(m, m.cost), 0);
  const weekMeals = all.filter(m => new Date(m.at) >= weekStart);
  const weekSaved = weekMeals.reduce((s, m) => s + conv(m, (m.budget || m.cost) - m.cost), 0);
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const k = d.toLocaleDateString("sv-SE");
    const ms = all.filter(m => dayOf(m) === k);
    return { k, label: "日一二三四五六"[d.getDay()], spent: ms.reduce((s, m) => s + conv(m, m.cost), 0), budget: ms.reduce((s, m) => s + conv(m, m.budget || m.cost), 0) };
  });
  const max = Math.max(1, ...last7.map(d => Math.max(d.spent, d.budget)));

  const openMeal = (m: Meal) => { sfx.tap(); setOpen(m); setNote(m.note || ""); };
  const saveNote = async () => {
    if (!open) return;
    setSaving(true);
    try {
      const m = await api<Meal>(`/meals/${open.id}`, { method: "PATCH", body: { note } });
      setMeals(l => l?.map(x => (x.id === m.id ? m : x)) || null);
      setOpen(null);
      const line = await say("note_saved", { restaurant: m.restaurant.name, item: m.item });
      showLock("心得已存", line, "yellow");
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };
  const del = async () => {
    if (!open || !confirm(`刪除「${open.restaurant.name}」這筆紀錄？刪了就救不回來。`)) return;
    await api(`/meals/${open.id}`, { method: "DELETE" });
    sfx.unlock(); haptic("medium");
    setMeals(l => l?.filter(x => x.id !== open.id) || null);
    setOpen(null);
  };

  return (
    <div className="pb-28">
      <LargeTitle title="吃飯黑歷史" sub="每一餐都記得清清楚楚"
        right={<button onClick={() => { sfx.tap(); setAskManual(true); }} className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan/20 text-cyan"><Plus size={20} /></button>} />
      <div className="relative z-10 space-y-3 px-4">
        <div className="grid grid-cols-3 gap-2">
          {[["今天花了", money(todaySpent, currency), "text-white"], ["本週省下", money(weekSaved, currency), weekSaved >= 0 ? "text-green" : "text-red"], ["本週餐數", `${weekMeals.length} 餐`, "text-cyan"]].map(([l, v, c], i) => (
            <motion.div key={l} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }} className="rounded-[18px] bg-bg2 p-3">
              <div className="text-[12px] text-label2">{l}</div>
              <div className={`font-round mt-0.5 truncate text-[19px] font-black tabular ${c}`}>{v}</div>
            </motion.div>
          ))}
        </div>

        <div className="rounded-[18px] bg-bg2 p-4">
          <div className="mb-2 flex justify-between text-[13px] text-label2"><span>近 7 天</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-white/20" />預算　<i className="mr-1 inline-block h-2 w-2 rounded-full bg-cyan" />花費</span></div>
          <div className="flex h-28 items-end gap-2">
            {last7.map((d, i) => (
              <button key={d.k} onClick={() => { sfx.tap(); setDate(date === d.k ? "" : d.k); }} className="flex flex-1 flex-col items-center gap-1">
                <div className="relative flex h-24 w-full items-end justify-center">
                  <motion.div className="absolute bottom-0 w-full rounded-md bg-white/10" initial={{ height: 0 }} animate={{ height: `${(d.budget / max) * 100}%` }} transition={{ delay: i * 0.04 }} />
                  <motion.div className={`relative w-[60%] rounded-md ${d.spent > d.budget ? "bg-red" : "bg-cyan"}`} initial={{ height: 0 }} animate={{ height: `${(d.spent / max) * 100}%` }} transition={{ delay: 0.1 + i * 0.04, type: "spring" }} />
                </div>
                <span className={`text-[11px] ${date === d.k ? "font-bold text-cyan" : "text-label2"}`}>{d.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="relative flex flex-1 items-center gap-2 rounded-[12px] bg-bg2 px-3 py-2.5">
            <CalendarDays size={18} className="text-cyan" />
            <span className="text-[15px]">{date ? fmtDate(date + "T12:00:00") : "查詢日期（全部）"}</span>
            <input type="date" value={date} max={today} onChange={e => setDate(e.target.value)} className="absolute inset-0 opacity-0" />
          </label>
          {date && <button onClick={() => setDate("")} className="flex h-10 w-10 items-center justify-center rounded-full bg-bg2"><X size={18} /></button>}
        </div>

        {!meals && <div className="flex justify-center py-10"><Spinner /></div>}
        {meals && !shown.length && (
          <div className="py-12 text-center">
            <div className="text-[44px]">🍽️</div>
            <div className="mt-2 text-[15px] text-label2">{date ? "那天沒記錄，你是在斷食還是在偷吃？" : "還沒有任何紀錄。去「決定」頁鎖定心情跟預算，然後確定一家店。"}</div>
          </div>
        )}

        {groups.map(([day, ms]) => (
          <div key={day}>
            <div className="mb-1.5 mt-2 flex items-baseline justify-between px-1">
              <span className="text-[15px] font-bold">{fmtDate(ms[0].at, ms[0].tz)}</span>
              <span className="text-[13px] text-label2 tabular">共 {money(ms.reduce((s, m) => s + conv(m, m.cost), 0), currency)}</span>
            </div>
            <div className="overflow-hidden rounded-[18px] bg-bg2">
              {ms.map(m => {
                const saved = (m.budget || 0) - m.cost;
                return (
                  <motion.button key={m.id} layout onClick={() => openMeal(m)} className="flex w-full gap-3 border-b border-white/5 px-4 py-3 text-left last:border-0 active:bg-white/5">
                    <div className="w-11 shrink-0 pt-0.5 text-[13px] font-semibold text-label2 tabular">{fmtTime(m.at, m.tz)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[16px] font-semibold">{m.restaurant.name}</div>
                      <div className="truncate text-[13px] text-label2">{m.item && m.item !== m.restaurant.name ? m.item + " · " : ""}{MOODS.find(x => x.label === m.mood)?.emoji} {m.mood || "沒心情"}</div>
                      {m.note && <div className="mt-1 flex items-start gap-1 text-[13px] text-yellow/90"><MessageSquareText size={13} className="mt-0.5 shrink-0" /><span className="line-clamp-2">{m.note}</span></div>}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-round text-[17px] font-black tabular">{money(m.cost, m.currency)}</div>
                      {m.budget > 0 && <div className={`text-[12px] font-semibold tabular ${saved >= 0 ? "text-green" : "text-red"}`}>{saved >= 0 ? `省 ${saved}` : `超 ${-saved}`}</div>}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <Sheet open={Boolean(open)} onOpenChange={o => !o && setOpen(null)} title="這一餐">
        <AnimatePresence>
          {open && (
            <div className="pb-4">
              <div className="rounded-2xl bg-bg3 p-4">
                <div className="text-[13px] text-label2">{new Date(open.at).toLocaleString("zh-TW", { timeZone: open.tz, dateStyle: "full", timeStyle: "short", hour12: false })}</div>
                <div className="mt-1 text-[22px] font-black">{open.restaurant.name}</div>
                {open.restaurant.address && <div className="text-[13px] text-label3">{open.restaurant.address}</div>}
                <div className="mt-3 grid grid-cols-2 gap-2 text-[14px]">
                  <div><span className="text-label2">餐點　</span>{open.item || "-"}</div>
                  <div><span className="text-label2">心情　</span>{open.mood || "-"}</div>
                  <div><span className="text-label2">花費　</span><b>{money(open.cost, open.currency)}</b></div>
                  <div><span className="text-label2">預算　</span>{open.budget ? money(open.budget, open.currency) : "-"}</div>
                </div>
              </div>
              <label className="mt-4 block text-[13px] text-label2">餐後心得（{note.length}/140）</label>
              <textarea value={note} onChange={e => setNote(e.target.value.slice(0, 140))} rows={4} placeholder="好吃嗎？會再來嗎？還是想給它一星？" className="ios-input mt-1.5 resize-none" />
              <Btn color="yellow" className="mt-3 w-full py-3.5" onClick={saveNote} disabled={saving}>{saving ? "儲存中…" : "儲存心得"}</Btn>
              <button onClick={del} className="mt-2 flex w-full items-center justify-center gap-1.5 py-3 text-[15px] text-red"><Trash2 size={16} />刪除這筆</button>
            </div>
          )}
        </AnimatePresence>
      </Sheet>

      <Sheet open={askManual} onOpenChange={setAskManual} title="手動補記一餐">
        <div className="pb-4">
          <p className="mb-2 text-[13px] text-label2">忘了用系統選？補記也行，系統一樣會嘴你。</p>
          <input className="ios-input" value={manualName} onChange={e => setManualName(e.target.value)} placeholder="店名" />
          <Btn className="mt-3 w-full" disabled={!manualName.trim()} onClick={() => { setAskManual(false); setManual({ restaurant: { name: manualName.trim() }, source: "manual" }); setManualName(""); }}>下一步</Btn>
        </div>
      </Sheet>
      <MealSheet draft={manual} onClose={() => setManual(null)} />
    </div>
  );
}

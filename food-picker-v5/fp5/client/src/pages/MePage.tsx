import { motion } from "framer-motion";
import { Bell, BrainCircuit, Camera, Clock, KeyRound, LogOut, MapPin, Plus, Radar, Share, SquarePlus, Trash2, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { MealTime, Me } from "@shared/types";
import { api } from "@/lib/api";
import { sound, sfx } from "@/lib/fx";
import { disablePush, enablePush, pushSupported } from "@/lib/push";
import { compressImage, isIOS, isStandalone, km } from "@/lib/util";
import { useStore } from "@/store";
import { LargeTitle } from "@/components/Chrome";
import { Avatar, Btn, Row, Segmented, Sheet, Switch } from "@/components/ui";

const EMOJIS = ["😈", "💀", "🔥", "👻", "🤡", "😤", "🥲", "😭", "🫠", "⚡", "🗿", "🐷"];

export default function MePage() {
  const { me, setMe, logout, config, hasPush, setHasPush, locStatus, loc, grantLocation, showLock, say } = useStore();
  const [name, setName] = useState(me!.name);
  const [phone, setPhone] = useState(me!.phone || "");
  const [times, setTimes] = useState<MealTime[]>(me!.settings.mealTimes);
  const [muted, setMuted] = useState(sound.muted);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [installHelp, setInstallHelp] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setTimes(me!.settings.mealTimes); }, [me]);

  const patch = async (body: any, quiet = false) => {
    try { const m = await api<Me>("/me", { method: "PATCH", body }); setMe(m); if (!quiet) sfx.select(); return m; }
    catch (e: any) { toast.error(e.message); }
  };

  const saveTimes = async (next: MealTime[]) => { setTimes(next); await patch({ settings: { mealTimes: next, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } }, true); };

  const onAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (f) await patch({ avatar: await compressImage(f, 512, 0.8) });
  };

  const togglePush = async (on: boolean) => {
    if (!on) { await disablePush(); setHasPush(false); return; }
    if (isIOS() && !isStandalone()) { setInstallHelp(true); return; }
    const r = await enablePush(config?.vapidPublicKey || "");
    if (r === "granted") { setHasPush(true); showLock("通知開啟", "飯點到了系統會準時來嘴你，逃不掉了。"); }
    else if (r === "denied") toast.error("你拒絕了通知權限。到「設定 › 通知」找到這個 App 打開。");
    else toast.error("這個瀏覽器不支援推播。");
  };

  const changePw = async () => {
    try { await api("/me/password", { body: pw }); toast.success("密碼改好了，其他裝置已登出"); setPwOpen(false); setPw({ current: "", next: "" }); }
    catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="pb-28">
      <LargeTitle title="我" />
      <div className="relative z-10 space-y-5 px-4">
        <div className="flex flex-col items-center">
          <motion.button whileTap={{ scale: 0.92 }} onClick={() => fileRef.current?.click()} className="relative">
            <Avatar user={me!} size={96} />
            <span className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-cyan text-black"><Camera size={16} /></span>
          </motion.button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onAvatar} />
          <div className="mt-2 text-[22px] font-bold">{me!.name}</div>
          <div className="text-[14px] text-label2">@{me!.handle} · 好友碼 <b className="font-mono text-cyan">{me!.friendCode}</b></div>
          <div className="mt-2 flex flex-wrap justify-center gap-1">
            {EMOJIS.map(e => <button key={e} onClick={() => patch({ emoji: e })} className={`h-8 w-8 rounded-lg text-[18px] ${me!.emoji === e ? "bg-cyan/25" : ""}`}>{e}</button>)}
          </div>
          {me!.avatar && <button onClick={() => patch({ avatar: null })} className="mt-1 text-[12px] text-label3">移除照片，改用表情</button>}
        </div>

        <Group title="個人資料">
          <div className="flex items-center gap-3 px-4 py-2.5"><span className="w-16 text-label2">暱稱</span><input className="flex-1 bg-transparent outline-none" value={name} onChange={e => setName(e.target.value)} onBlur={() => name !== me!.name && patch({ name })} maxLength={20} /></div>
          <div className="flex items-center gap-3 px-4 py-2.5"><span className="w-16 text-label2">手機</span><input className="flex-1 bg-transparent outline-none" value={phone} onChange={e => setPhone(e.target.value)} onBlur={() => phone !== (me!.phone || "") && patch({ phone })} inputMode="tel" placeholder="選填，讓朋友用通訊錄找到你" /></div>
          <div className="flex items-center gap-3 px-4 py-2.5"><span className="w-16 text-label2">Email</span><span className="flex-1 truncate text-label2">{me!.email}</span></div>
        </Group>

        <Group title="飯點毒舌提醒" footer="時間到系統會用毒舌提醒你吃飯；兩小時內已經記錄過一餐就不吵你。時間依你所在時區自動換算，出國也準。">
          <Row icon={<Bell className="text-red" />} title="開啟提醒" right={<Switch checked={me!.settings.reminders} onChange={v => patch({ settings: { reminders: v } })} />} />
          {me!.settings.reminders && times.map((t, i) => (
            <div key={t.id} className="flex items-center gap-3 px-4 py-2">
              <Clock size={18} className="text-label3" />
              <input className="w-16 bg-transparent font-semibold outline-none" value={t.label} maxLength={6} onChange={e => setTimes(ts => ts.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} onBlur={() => saveTimes(times)} />
              <input type="time" value={t.time} onChange={e => saveTimes(times.map((x, k) => (k === i ? { ...x, time: e.target.value } : x)))} className="rounded-lg bg-bg3 px-2 py-1 text-cyan tabular outline-none" />
              <div className="flex-1" />
              <button onClick={() => saveTimes(times.filter((_, k) => k !== i))} className="text-label3"><Trash2 size={16} /></button>
              <Switch checked={t.enabled} onChange={v => saveTimes(times.map((x, k) => (k === i ? { ...x, enabled: v } : x)))} />
            </div>
          ))}
          {me!.settings.reminders && times.length < 8 && <Row icon={<Plus className="text-cyan" />} title={<span className="text-cyan">新增提醒時間</span>} onClick={() => saveTimes([...times, { id: Math.random().toString(36).slice(2, 7), label: "點心", time: "15:00", enabled: true }])} />}
          <Row icon={<SquarePlus className="text-orange" />} title="推播通知（App 關著也收得到）" sub={!pushSupported() ? "這個瀏覽器不支援" : isIOS() && !isStandalone() ? "iPhone 需先「加入主畫面」" : hasPush ? "已開啟" : "未開啟"}
            right={<Switch checked={hasPush} onChange={togglePush} />} />
          {hasPush && <Row title={<span className="text-cyan">傳一則測試通知</span>} onClick={() => api("/push/test", { body: {} }).then(() => toast("已送出，看看通知中心"))} />}
        </Group>

        <Group title="位置與搜尋" footer={loc?.label ? `目前位置：${loc.label}${loc.currency ? `（${loc.currency}）` : ""}` : undefined}>
          <Row icon={<MapPin className="text-blue" />} title="自動定位" sub={locStatus === "granted" ? "使用中・移動或出國會自動更新" : locStatus === "denied" ? "已拒絕・到「設定 › 隱私權 › 定位服務」開啟" : "未開啟"}
            right={locStatus !== "granted" ? <Btn kind="tinted" color="blue" className="px-3 py-1.5 text-[13px]" onClick={grantLocation}>開啟</Btn> : <span className="text-green">●</span>} />
          <div className="px-4 py-3">
            <div className="mb-2 flex items-center gap-2 text-[15px]"><Radar size={18} className="text-cyan" />搜尋範圍 <span className="text-label2">{km(me!.settings.radius)}</span></div>
            <Segmented value={String(me!.settings.radius)} onChange={v => patch({ settings: { radius: Number(v) } })} items={[500, 1000, 1500, 3000].map(r => ({ value: String(r), label: km(r) }))} />
          </div>
        </Group>

        <Group title="App">
          <Row icon={<Volume2 className="text-purple" />} title="音效" right={<Switch checked={!muted} onChange={v => { sound.muted = !v; setMuted(!v); }} />} />
          <Row icon={<BrainCircuit className="text-pink" />} title="毒舌引擎" sub={config?.ai.enabled ? `AI 即時生成（${config.ai.model}）` : "本地訊息包（設定 AI 金鑰後自動升級）"} />
          {isIOS() && !isStandalone() && <Row icon={<Share className="text-cyan" />} title="加入主畫面，變成 App" sub="全螢幕、推播通知、更像原生 App" onClick={() => setInstallHelp(true)} />}
          <Row icon={<span>🎲</span>} title="測試一句毒舌" onClick={() => say("idle")} />
        </Group>

        <Group title="帳號">
          <Row icon={<KeyRound className="text-yellow" />} title="變更密碼" onClick={() => setPwOpen(true)} />
          <Row icon={<LogOut className="text-red" />} title={<span className="text-red">登出</span>} onClick={() => { if (confirm("確定登出？")) logout(); }} />
        </Group>
        <p className="pb-4 text-center text-[12px] text-label3">麥靠杯你也配挑食 v5.0 · 本系統不對你的血脂、體重、感情及人生選擇負責</p>
      </div>

      <Sheet open={pwOpen} onOpenChange={setPwOpen} title="變更密碼">
        <div className="space-y-2 pb-4">
          <input className="ios-input" type="password" autoComplete="current-password" placeholder="目前密碼" value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} />
          <input className="ios-input" type="password" autoComplete="new-password" placeholder="新密碼（至少 8 字）" value={pw.next} onChange={e => setPw({ ...pw, next: e.target.value })} />
          <Btn className="w-full" onClick={changePw}>更新密碼</Btn>
        </div>
      </Sheet>

      <Sheet open={installHelp} onOpenChange={setInstallHelp} title="加入主畫面">
        <div className="space-y-3 pb-6 text-[15px]">
          <p className="text-label2">iPhone 規定：網頁 App 要先加入主畫面，才能收推播通知。</p>
          {[["1", <>點 Safari 下方的 <Share className="inline" size={18} /> 分享按鈕</>], ["2", <>往下滑，點「<b>加入主畫面</b>」</>], ["3", <>從主畫面打開「毒舌吃飯」，再到這裡開啟通知</>]].map(([n, t]) => (
            <div key={n as string} className="flex items-center gap-3 rounded-2xl bg-bg3 p-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan font-bold text-black">{n}</span><span>{t}</span></div>
          ))}
          <p className="text-[12px] text-label3">需要 iOS 16.4 以上。</p>
        </div>
      </Sheet>
    </div>
  );
}

function Group({ title, footer, children }: { title?: string; footer?: string; children: React.ReactNode }) {
  return (
    <div>
      {title && <div className="mb-1.5 px-4 text-[13px] uppercase text-label2">{title}</div>}
      <div className="group-list">{children}</div>
      {footer && <div className="mt-1.5 px-4 text-[12px] leading-relaxed text-label3">{footer}</div>}
    </div>
  );
}

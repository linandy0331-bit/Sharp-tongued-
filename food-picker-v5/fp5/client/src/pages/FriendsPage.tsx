import { AnimatePresence, motion } from "framer-motion";
import { Camera, Check, Contact, Copy, ImageIcon, Pencil, Share, Sparkles, UserMinus, UserPlus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { POKE_PRESETS } from "@shared/roasts";
import type { Friend, LeaderRow, Poke, PublicUser } from "@shared/types";
import { api, assetUrl } from "@/lib/api";
import { fetchRoast } from "@/lib/roast";
import { haptic, sfx } from "@/lib/fx";
import { cn, compressImage, money, normPhoneClient, sha256 } from "@/lib/util";
import { useStore } from "@/store";
import { LargeTitle } from "@/components/Chrome";
import { burst, rain } from "@/components/FxLayer";
import { Avatar, Badge, Btn, Segmented, Sheet, Spinner, Switch } from "@/components/ui";

const displayName = (u: { name: string; alias?: string }) => u.alias || u.name;
const ago = (iso: string) => {
  const s = (Date.now() - +new Date(iso)) / 1000;
  return s < 60 ? "剛剛" : s < 3600 ? `${Math.floor(s / 60)} 分鐘前` : s < 86400 ? `${Math.floor(s / 3600)} 小時前` : new Date(iso).toLocaleDateString("zh-TW");
};

export default function FriendsPage() {
  const { me, unreadPokes, incomingRequests, refreshBadges, lastPoke, say } = useStore();
  const [view, setView] = useState<"friends" | "board" | "pokes">(() => (new URLSearchParams(location.search).get("box") === "pokes" ? "pokes" : "friends"));
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [pokes, setPokes] = useState<Poke[] | null>(null);
  const [board, setBoard] = useState<{ rows: LeaderRow[] } | null>(null);
  const [period, setPeriod] = useState<"day" | "week" | "month">("week");
  const [addQ, setAddQ] = useState("");
  const [useContacts, setUseContacts] = useState(() => localStorage.getItem("fp5_contacts") === "1");
  const [matches, setMatches] = useState<PublicUser[] | null>(null);
  const [aliasFor, setAliasFor] = useState<Friend | null>(null);
  const [aliasText, setAliasText] = useState("");
  const [pokeTo, setPokeTo] = useState<Friend | null>(null);
  const [photoView, setPhotoView] = useState<string | null>(null);

  const loadFriends = useCallback(() => api<Friend[]>("/friends").then(setFriends).catch(() => {}), []);
  const loadPokes = useCallback(() => api<Poke[]>("/pokes").then(setPokes).catch(() => {}), []);
  useEffect(() => { loadFriends(); }, [loadFriends]);
  useEffect(() => { if (view === "pokes") loadPokes(); }, [view, loadPokes, lastPoke]);
  useEffect(() => {
    if (view !== "board") return;
    setBoard(null);
    api<{ rows: LeaderRow[] }>(`/leaderboard?period=${period}`).then(b => {
      setBoard(b);
      const mine = b.rows.find(r => r.isMe);
      if (mine && b.rows.length > 1) {
        say("leaderboard", { rank: mine.rank, saved: mine.saved });
        if (mine.rank === 1) setTimeout(() => { rain(["😭", "🪙", "☝️", "💸"], 40); sfx.win(); haptic("success"); }, 500);
      }
    }).catch(() => {});
  }, [view, period]); // eslint-disable-line

  // 進到戳戳頁 → 標成已讀
  useEffect(() => {
    if (view !== "pokes" || !pokes) return;
    const unread = pokes.filter(p => !p.readAt);
    if (unread.length) Promise.all(unread.map(p => api(`/pokes/${p.id}/read`, { body: {} }))).then(refreshBadges);
  }, [view, pokes, refreshBadges]);

  const add = async (q = addQ) => {
    if (!q.trim()) return;
    try {
      const r = await api<{ status: string }>("/friends/request", { body: { query: q.trim() } });
      sfx.send(); haptic("success");
      toast.success(r.status === "accepted" ? "你們現在是好友了，一起當窮鬼吧" : "邀請送出了，等對方接受");
      setAddQ(""); loadFriends();
    } catch (e: any) { sfx.error(); haptic("error"); toast.error(e.message); }
  };

  const pickContacts = async () => {
    const nav: any = navigator;
    if (!nav.contacts?.select) {
      toast("這台裝置的瀏覽器不支援讀取通訊錄", { description: "iPhone 可在「設定 › Safari › 進階 › 功能旗標」開啟 Contact Picker API，或改用好友碼 / 分享連結加好友。打包成 iOS App 版會用原生通訊錄。", duration: 9000 });
      return;
    }
    try {
      const cs = await nav.contacts.select(["email", "tel"], { multiple: true });
      const raw: string[] = cs.flatMap((c: any) => [...(c.email || []).map((e: string) => e.trim().toLowerCase()), ...(c.tel || []).map(normPhoneClient)]).filter(Boolean);
      const hashes = await Promise.all(raw.map(sha256));
      const list = await api<PublicUser[]>("/friends/match", { body: { hashes } });
      setMatches(list);
      if (!list.length) toast("通訊錄裡沒人在用這個 App。你的朋友都比你有主見。");
    } catch { /* 使用者取消 */ }
  };

  const respond = async (f: Friend, accept: boolean) => {
    if (accept) { await api(`/friends/${f.friendshipId}/accept`, { body: {} }); sfx.win(); burst({ count: 60 }); }
    else await api(`/friends/${f.friendshipId}`, { method: "DELETE" });
    loadFriends(); refreshBadges();
  };

  const remove = async (f: Friend) => {
    if (!confirm(`解除跟「${displayName(f)}」的好友關係？`)) return;
    await api(`/friends/${f.friendshipId}`, { method: "DELETE" });
    sfx.unlock(); loadFriends();
  };

  const saveAlias = async () => {
    if (!aliasFor) return;
    await api(`/friends/${aliasFor.friendshipId}`, { method: "PATCH", body: { alias: aliasText } });
    sfx.select(); setAliasFor(null); loadFriends();
  };

  const shareMe = async () => {
    const url = `${location.origin}/?add=${me!.friendCode}`;
    const text = `來跟我比誰比較窮 😭 加我好友：${me!.friendCode}`;
    if (navigator.share) { try { await navigator.share({ title: "毒舌吃飯", text, url }); } catch {} }
    else { await navigator.clipboard.writeText(`${text}\n${url}`); toast.success("已複製邀請連結"); }
  };

  const accepted = friends?.filter(f => f.status === "accepted") || [];
  const incoming = friends?.filter(f => f.status === "incoming") || [];
  const outgoing = friends?.filter(f => f.status === "outgoing") || [];

  return (
    <div className="pb-28">
      <LargeTitle title="好友" sub="一起吃、一起窮" />
      <div className="relative z-10 space-y-3 px-4">
        <Segmented value={view} onChange={setView} items={[
          { value: "friends", label: <span className="relative">好友{incomingRequests > 0 && <Badge n={incomingRequests} />}</span> },
          { value: "board", label: "☝️ 窮鬼榜" },
          { value: "pokes", label: <span className="relative">戳戳<Badge n={unreadPokes} /></span> },
        ]} />

        {view === "friends" && (
          <>
            {/* 我的名片 */}
            <div className="flex items-center gap-3 rounded-[20px] bg-gradient-to-br from-cyan/20 to-bg2 p-4">
              <Avatar user={me!} size={54} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[18px] font-bold">{me!.name}</div>
                <div className="text-[13px] text-label2">@{me!.handle}</div>
                <button onClick={() => { navigator.clipboard?.writeText(me!.friendCode); sfx.select(); toast.success("好友碼已複製"); }} className="mt-1 flex items-center gap-1 font-mono text-[17px] font-black tracking-[0.2em] text-cyan">
                  {me!.friendCode}<Copy size={14} />
                </button>
              </div>
              <Btn kind="tinted" color="cyan" className="px-3 py-2.5 text-[14px]" onClick={shareMe}><Share size={16} />邀請</Btn>
            </div>

            {/* 加好友 */}
            <div className="rounded-[20px] bg-bg2 p-4">
              <div className="mb-2 flex items-center gap-2 text-[15px] font-semibold"><UserPlus size={18} className="text-cyan" />加好友</div>
              <form onSubmit={e => { e.preventDefault(); add(); }} className="flex gap-2">
                <input value={addQ} onChange={e => setAddQ(e.target.value)} placeholder="好友碼或 @ID" className="ios-input flex-1" autoCapitalize="none" />
                <Btn type="submit" className="px-4">加</Btn>
              </form>
              <div className="mt-3 flex items-center justify-between rounded-[12px] bg-bg3 px-3 py-2.5">
                <div className="pr-3">
                  <div className="text-[15px]">包含手機通訊錄聯絡人</div>
                  <div className="text-[12px] text-label2">只上傳加密雜湊比對，不會存你的通訊錄</div>
                </div>
                <Switch checked={useContacts} onChange={v => { setUseContacts(v); localStorage.setItem("fp5_contacts", v ? "1" : "0"); if (!v) setMatches(null); }} />
              </div>
              {useContacts && <Btn kind="gray" className="mt-2 w-full py-2.5 text-[15px]" onClick={pickContacts}><Contact size={17} />從通訊錄找朋友</Btn>}
              {matches?.map(u => (
                <div key={u.id} className="mt-2 flex items-center gap-3 rounded-[12px] bg-bg3 px-3 py-2">
                  <Avatar user={u} size={34} />
                  <div className="flex-1"><div className="text-[15px] font-semibold">{u.name}</div><div className="text-[12px] text-label2">@{u.handle}</div></div>
                  <Btn kind="tinted" className="px-3 py-1.5 text-[13px]" onClick={() => add(u.friendCode)}>加好友</Btn>
                </div>
              ))}
            </div>

            {incoming.length > 0 && (
              <div className="rounded-[20px] bg-bg2 p-2">
                <div className="px-2 py-1 text-[13px] font-semibold text-orange">🙋 好友邀請</div>
                {incoming.map(f => (
                  <motion.div key={f.id} layout className="flex items-center gap-3 px-2 py-2">
                    <Avatar user={f} size={40} />
                    <div className="flex-1"><div className="font-semibold">{f.name}</div><div className="text-[12px] text-label2">@{f.handle}</div></div>
                    <button onClick={() => respond(f, true)} className="flex h-9 w-9 items-center justify-center rounded-full bg-green text-black"><Check size={18} /></button>
                    <button onClick={() => respond(f, false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"><X size={18} /></button>
                  </motion.div>
                ))}
              </div>
            )}

            <div className="overflow-hidden rounded-[20px] bg-bg2">
              {!friends && <div className="flex justify-center p-6"><Spinner /></div>}
              {friends && !accepted.length && <div className="p-6 text-center text-[14px] text-label2">一個好友都沒有？把好友碼丟給朋友，一起來被嘴。</div>}
              {accepted.map(f => (
                <motion.div key={f.id} layout className="flex items-center gap-3 border-b border-white/5 px-4 py-3 last:border-0">
                  <Avatar user={f} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 truncate text-[16px] font-semibold">{displayName(f)}
                      <button onClick={() => { setAliasFor(f); setAliasText(f.alias || ""); }} className="text-label3"><Pencil size={13} /></button>
                    </div>
                    <div className="truncate text-[12px] text-label2">{f.alias ? `${f.name} · ` : ""}@{f.handle}</div>
                  </div>
                  <motion.button whileTap={{ scale: 0.85, rotate: -15 }} onClick={() => { sfx.tap(); setPokeTo(f); }} className="rounded-full bg-orange/20 px-3.5 py-2 text-[14px] font-bold text-orange">👉 戳</motion.button>
                  <button onClick={() => remove(f)} className="p-1 text-label3"><UserMinus size={17} /></button>
                </motion.div>
              ))}
              {outgoing.map(f => (
                <div key={f.id} className="flex items-center gap-3 border-t border-white/5 px-4 py-2.5 opacity-60">
                  <Avatar user={f} size={32} />
                  <div className="flex-1 text-[14px]">{f.name} <span className="text-label2">等待對方接受…</span></div>
                  <button onClick={() => remove(f)} className="text-[13px] text-red">取消</button>
                </div>
              ))}
            </div>
          </>
        )}

        {view === "board" && <Board board={board} period={period} setPeriod={setPeriod} />}

        {view === "pokes" && (
          <div className="space-y-2">
            {!pokes && <div className="flex justify-center p-6"><Spinner /></div>}
            {pokes && !pokes.length && <div className="py-12 text-center text-[14px] text-label2">還沒人戳你。人緣這種東西，跟預算一樣要經營。</div>}
            {pokes?.map((p, i) => (
              <motion.div key={p.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0, transition: { delay: i * 0.03 } }} className={cn("rounded-[18px] bg-bg2 p-3.5", !p.readAt && "ring-1 ring-orange/60")}>
                <div className="flex items-center gap-2.5">
                  <Avatar user={p.from} size={36} />
                  <div className="flex-1"><div className="text-[15px] font-semibold">{displayName(p.from)} 戳了你</div><div className="text-[12px] text-label2">{ago(p.at)}</div></div>
                  <Btn kind="tinted" color="yellow" className="px-3 py-1.5 text-[13px]" onClick={() => { const f = accepted.find(x => x.id === p.from.id); if (f) setPokeTo(f); }}>回戳</Btn>
                </div>
                {p.message && <div className="mt-2 rounded-2xl rounded-tl-sm bg-bg3 px-3 py-2 text-[15px]">{p.message}</div>}
                {p.photo && <img src={assetUrl(p.photo)} onClick={() => setPhotoView(p.photo!)} className="mt-2 max-h-64 w-full rounded-2xl object-cover" alt="" />}
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <Sheet open={Boolean(aliasFor)} onOpenChange={o => !o && setAliasFor(null)} title="修改好友暱稱">
        <div className="pb-4">
          <p className="mb-2 text-[13px] text-label2">只有你看得到。本名：{aliasFor?.name}（@{aliasFor?.handle}）</p>
          <input autoFocus className="ios-input" value={aliasText} onChange={e => setAliasText(e.target.value)} placeholder="例：吃土王、拖延仔" maxLength={20} />
          <Btn className="mt-3 w-full" onClick={saveAlias}>儲存</Btn>
        </div>
      </Sheet>

      <PokeComposer to={pokeTo} onClose={() => setPokeTo(null)} />

      <AnimatePresence>
        {photoView && (
          <motion.div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/95 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPhotoView(null)}>
            <motion.img src={assetUrl(photoView)} className="max-h-full max-w-full rounded-2xl" initial={{ scale: 0.8 }} animate={{ scale: 1 }} alt="" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Board({ board, period, setPeriod }: { board: { rows: LeaderRow[] } | null; period: "day" | "week" | "month"; setPeriod: (p: "day" | "week" | "month") => void }) {
  const rows = board?.rows || [];
  const top = rows.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  return (
    <div className="space-y-3">
      <Segmented value={period} onChange={setPeriod} items={[{ value: "day", label: "今天" }, { value: "week", label: "本週" }, { value: "month", label: "本月" }]} />
      {!board && <div className="flex justify-center p-8"><Spinner /></div>}
      {board && rows.length <= 1 && <div className="rounded-[20px] bg-bg2 p-6 text-center text-[14px] text-label2">排行榜要有好友才比得起來。一個人當窮鬼沒有競爭感。</div>}
      {board && rows.length > 0 && (
        <>
          {rows[0] && rows.length > 1 && (
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 15 }}
              className="rounded-[20px] bg-gradient-to-r from-yellow/30 via-orange/20 to-red/20 p-3 text-center">
              <div className="text-[13px] font-semibold text-yellow">本{period === "day" ? "日" : period === "week" ? "週" : "月"}最摳之王</div>
              <div className="text-[20px] font-black">☝️ {displayName(rows[0].user)} 榮登第一名窮鬼 😭</div>
            </motion.div>
          )}
          <div className="flex items-end justify-center gap-2 pt-4">
            {order.map(r => {
              const h = r.rank === 1 ? 130 : r.rank === 2 ? 100 : 80;
              const c = r.rank === 1 ? "#ffd60a" : r.rank === 2 ? "#c7c7cc" : "#ac8e68";
              return (
                <motion.div key={r.user.id} className="flex w-[30%] flex-col items-center" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: r.rank === 1 ? 0.35 : r.rank === 2 ? 0.15 : 0, type: "spring" }}>
                  {r.rank === 1 && <motion.div className="text-[30px]" animate={{ rotate: [-10, 10, -10], y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 1.4 }}>👑</motion.div>}
                  <Avatar user={r.user} size={r.rank === 1 ? 60 : 48} className={cn("ring-2", r.isMe && "ring-cyan")} />
                  <div className="mt-1 max-w-full truncate text-[13px] font-semibold">{displayName(r.user)}</div>
                  <div className="font-round text-[14px] font-black tabular" style={{ color: r.saved >= 0 ? c : "#ff453a" }}>{r.saved >= 0 ? `省 ${money(r.saved)}` : `超支 ${money(-r.saved)}`}</div>
                  <motion.div className="mt-1 flex w-full items-start justify-center rounded-t-xl pt-2 text-[26px] font-black text-black/70" style={{ background: `linear-gradient(${c}, ${c}66)` }}
                    initial={{ height: 0 }} animate={{ height: h }} transition={{ delay: 0.2, type: "spring", stiffness: 120 }}>{r.rank}</motion.div>
                </motion.div>
              );
            })}
          </div>
          <div className="overflow-hidden rounded-[20px] bg-bg2">
            {rows.map(r => (
              <div key={r.user.id} className={cn("flex items-center gap-3 border-b border-white/5 px-4 py-3 last:border-0", r.isMe && "bg-cyan/10")}>
                <div className="w-6 text-center font-round text-[17px] font-black text-label2">{r.rank}</div>
                <Avatar user={r.user} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">{displayName(r.user)}{r.isMe && <span className="text-cyan">（你）</span>}{r.rank === 1 && rows.length > 1 && " 😭"}</div>
                  <div className="text-[12px] text-label2">{r.meals} 餐 · 花 {money(r.spent)}</div>
                </div>
                <div className={`font-round text-[16px] font-black tabular ${r.saved >= 0 ? "text-green" : "text-red"}`}>{r.saved >= 0 ? "+" : ""}{money(r.saved)}</div>
              </div>
            ))}
          </div>
          <p className="text-center text-[11px] text-label3">省下 = 預算 − 實際花費（跨國換算成新台幣，匯率為概估）</p>
        </>
      )}
    </div>
  );
}

function PokeComposer({ to, onClose }: { to: Friend | null; onClose: () => void }) {
  const { say } = useStore();
  const [msg, setMsg] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [flying, setFlying] = useState(false);
  const camFront = useRef<HTMLInputElement>(null), camBack = useRef<HTMLInputElement>(null), lib = useRef<HTMLInputElement>(null);

  useEffect(() => { if (to) { setMsg(""); setPhoto(null); } }, [to]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    try { setPhoto(await compressImage(f)); sfx.select(); } catch { toast.error("照片讀不出來"); }
  };

  const aiLine = async () => {
    setAiBusy(true);
    const r = await fetchRoast("poke_compose", { name: to?.alias || to?.name, hour: new Date().getHours() });
    setMsg(r.text); setAiBusy(false); sfx.select();
  };

  const send = async () => {
    if (!to || (!msg.trim() && !photo)) return;
    setSending(true);
    try {
      await api("/pokes", { body: { to: to.id, message: msg.trim(), photo } });
      setFlying(true); sfx.send(); haptic("success");
      burst({ emojis: ["👉", "💥", "😂"], count: 24, power: 13 });
      say("poke_sent");
      setTimeout(() => { setFlying(false); onClose(); }, 700);
    } catch (e: any) { toast.error(e.message); sfx.error(); } finally { setSending(false); }
  };

  return (
    <Sheet open={Boolean(to)} onOpenChange={o => !o && onClose()} title={to ? `戳 ${to.alias || to.name}` : ""}>
      <div className="relative pb-4">
        <AnimatePresence>{flying && <motion.div className="pointer-events-none absolute left-1/2 top-10 z-10 text-[70px]" initial={{ x: -150, scale: 0.5, rotate: -20 }} animate={{ x: 260, scale: 1.6, rotate: 10, opacity: [1, 1, 0] }} transition={{ duration: 0.6 }}>👉</motion.div>}</AnimatePresence>

        {photo ? (
          <div className="relative">
            <img src={photo} className="max-h-72 w-full rounded-2xl object-cover" alt="" />
            <button onClick={() => setPhoto(null)} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60"><X size={16} /></button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => camFront.current?.click()} className="flex flex-col items-center gap-1 rounded-2xl bg-bg3 py-4 text-[13px]"><Camera className="text-orange" />自拍</button>
            <button onClick={() => camBack.current?.click()} className="flex flex-col items-center gap-1 rounded-2xl bg-bg3 py-4 text-[13px]"><span className="text-[22px] leading-6">🍜</span>拍食物</button>
            <button onClick={() => lib.current?.click()} className="flex flex-col items-center gap-1 rounded-2xl bg-bg3 py-4 text-[13px]"><ImageIcon className="text-cyan" />相簿</button>
          </div>
        )}
        <input ref={camFront} type="file" accept="image/*" capture="user" hidden onChange={onFile} />
        <input ref={camBack} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
        <input ref={lib} type="file" accept="image/*" hidden onChange={onFile} />

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          <button onClick={aiLine} disabled={aiBusy} className="flex shrink-0 items-center gap-1 rounded-full bg-purple/25 px-3 py-1.5 text-[13px] font-semibold text-purple">{aiBusy ? <Spinner className="h-3.5 w-3.5" /> : <Sparkles size={14} />}AI 幫我嘴</button>
          {POKE_PRESETS.map(p => (
            <button key={p} onClick={() => { setMsg(p); sfx.tap(); }} className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px]", msg === p ? "bg-orange text-black" : "bg-bg3 text-label2")}>{p}</button>
          ))}
        </div>
        <textarea value={msg} onChange={e => setMsg(e.target.value.slice(0, 80))} rows={2} placeholder="自己打一句嘴對方（80 字內）" className="ios-input mt-2 resize-none" />
        <Btn color="red" className="mt-3 w-full py-4 text-[17px]" disabled={sending || (!msg.trim() && !photo)} onClick={send}>{sending ? "發射中…" : "👉 戳下去"}</Btn>
        <p className="mt-2 text-center text-[12px] text-label3">對方會立刻收到通知（加入主畫面並開啟通知後，App 沒開也收得到）</p>
      </div>
    </Sheet>
  );
}

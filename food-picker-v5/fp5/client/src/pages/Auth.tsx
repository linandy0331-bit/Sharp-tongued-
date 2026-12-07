import { motion, useAnimation } from "framer-motion";
import { useState } from "react";
import { pickLocal } from "@shared/roasts";
import type { Me } from "@shared/types";
import { api, tokenStore } from "@/lib/api";
import { haptic, sfx } from "@/lib/fx";
import { useStore } from "@/store";
import { Btn, Segmented, Switch } from "@/components/ui";
import { burst } from "@/components/FxLayer";

const EMOJIS = ["😈", "💀", "🔥", "👻", "🤡", "😤", "🥲", "😭", "🫠", "⚡", "🗿", "🐷"];
const LAST = "fp5_last_login";

export default function Auth() {
  const { setMe, say } = useStore();
  const [mode, setMode] = useState<"login" | "register">(() => (localStorage.getItem(LAST) ? "login" : "register"));
  const [email, setEmail] = useState(() => localStorage.getItem(LAST) || "");
  const [pw, setPw] = useState("");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [emoji, setEmoji] = useState("😈");
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const shake = useAnimation();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const body = mode === "login"
        ? { email, password: pw, remember }
        : { email, password: pw, name, handle, emoji, remember, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
      const r = await api<{ token: string; me: Me }>(`/auth/${mode}`, { body });
      tokenStore.set(r.token, remember);
      if (remember) localStorage.setItem(LAST, email); else localStorage.removeItem(LAST);
      sfx.win(); haptic("success");
      burst({ count: 120, power: 16 });
      setMe(r.me);
      say("welcome", { name: r.me.name });
    } catch (e: any) {
      setErr(e.status === 401 ? pickLocal("login_fail") : e.message);
      sfx.error(); haptic("error");
      shake.start({ x: [0, -12, 12, -8, 8, -4, 0], transition: { duration: 0.45 } });
    } finally { setBusy(false); }
  };

  return (
    <div className="ambient pt-safe pb-safe relative flex min-h-[100dvh] flex-col items-center justify-center px-5">
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="relative z-10 w-full max-w-[400px]">
        <div className="mb-6 text-center">
          <motion.div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-[22px] bg-gradient-to-br from-[#2c2c2e] to-black text-[44px] shadow-[0_10px_40px_rgba(255,69,58,.35)]"
            animate={{ rotate: [0, -6, 6, 0] }} transition={{ repeat: Infinity, duration: 3, repeatDelay: 1.5 }}>{emoji}</motion.div>
          <h1 className="text-[30px] font-black leading-tight tracking-tight">
            麥靠杯，<br /><span className="bg-gradient-to-r from-red via-orange to-yellow bg-clip-text text-transparent">你也配挑食？</span>
          </h1>
          <div className="mx-auto mt-3 inline-block rounded-full bg-red/15 px-3 py-1 text-[12px] font-semibold text-red">⚠ 純屬娛樂・玻璃心慎入・全程毒舌</div>
        </div>

        <Segmented value={mode} onChange={v => { setMode(v); setErr(""); }} items={[{ value: "login", label: "登入" }, { value: "register", label: "註冊新帳號" }]} className="mb-4" />

        <motion.form animate={shake} onSubmit={submit} className="space-y-2.5">
          {mode === "register" && (
            <>
              <div className="flex flex-wrap justify-center gap-1.5 pb-1">
                {EMOJIS.map(e => (
                  <motion.button type="button" key={e} whileTap={{ scale: 0.8 }} onClick={() => { setEmoji(e); sfx.select(); haptic("light"); }}
                    className={`h-10 w-10 rounded-xl text-[22px] ${emoji === e ? "bg-cyan/25 ring-2 ring-cyan" : "bg-bg2"}`}>{e}</motion.button>
                ))}
              </div>
              <input className="ios-input" placeholder="暱稱（系統嘴你時用）" value={name} onChange={e => setName(e.target.value)} autoComplete="nickname" maxLength={20} required />
              <input className="ios-input" placeholder="好友 ID（英數字，例：poor_king）" value={handle} onChange={e => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))} autoCapitalize="none" maxLength={20} required />
            </>
          )}
          <input className="ios-input" type={mode === "login" ? "text" : "email"} placeholder={mode === "login" ? "Email 或好友 ID" : "Email"} value={email} onChange={e => setEmail(e.target.value)}
            autoComplete="username" autoCapitalize="none" inputMode="email" required />
          <input className="ios-input" type="password" placeholder={mode === "login" ? "密碼" : "密碼（至少 8 字）"} value={pw} onChange={e => setPw(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "register" ? 8 : undefined} required />

          <div className="flex items-center justify-between rounded-[12px] bg-bg2 px-4 py-2.5">
            <div>
              <div className="text-[15px]">記住我</div>
              <div className="text-[12px] text-label2">{remember ? "90 天內免登入，有在用就自動延長" : "關掉 App 後要重新登入"}</div>
            </div>
            <Switch checked={remember} onChange={setRemember} />
          </div>

          {err && <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="rounded-[12px] bg-red/15 px-4 py-2.5 text-[14px] font-semibold text-[#ffb4ae]">☠ {err}</motion.div>}

          <Btn type="submit" color="red" className="w-full py-4 text-[17px]" disabled={busy}>{busy ? "系統審核你中…" : mode === "login" ? "進入系統" : "建立帳號，開始被嘴"}</Btn>
          <p className="pt-1 text-center text-[12px] text-label3">密碼加密儲存於伺服器・支援 iPhone「密碼」自動填入</p>
        </motion.form>
      </motion.div>
    </div>
  );
}

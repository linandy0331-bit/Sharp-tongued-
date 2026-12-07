import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { haptic, sfx } from "@/lib/fx";
import { cn } from "@/lib/util";
import { burst } from "./FxLayer";
import { indexAt, targetFor } from "@/lib/wheelMath";

const PALETTE = ["#ff453a", "#ff9f0a", "#ffd60a", "#30d158", "#64d2ff", "#0a84ff", "#bf5af2", "#ff375f", "#5e5ce6", "#ac8e68", "#66d4cf", "#ff6482"];

export { indexAt, targetFor };

interface Props {
  items: string[];
  onItems: (v: string[]) => void;
  onSpinStart?: () => void;
  onResult: (item: string) => void;
  fillSuggestions?: () => string[];
  disabled?: boolean;
}

export function Wheel({ items, onItems, onSpinStart, onResult, fillSuggestions, disabled }: Props) {
  const [theta, setTheta] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<number | null>(null);
  const [flap, setFlap] = useState(0);
  const [input, setInput] = useState("");
  const thetaRef = useRef(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const n = items.length;
  const size = Math.min(typeof window !== "undefined" ? window.innerWidth - 64 : 320, 340);
  const R = size / 2, cx = R, cy = R, r = R - 18;

  useEffect(() => { setWinner(null); }, [items.length]);

  const spin = () => {
    if (spinning || n < 2 || disabled) return;
    onSpinStart?.();
    setWinner(null);
    setSpinning(true);
    sfx.whoosh(); haptic("medium");
    const w = Math.floor(Math.random() * n);
    const start = thetaRef.current;
    const end = targetFor(start, w, n, 6 + Math.floor(Math.random() * 3));
    const dur = 4800 + Math.random() * 1200;
    const t0 = performance.now();
    let lastIdx = indexAt(start, n);
    // 前段快、尾段拖很長的「抽獎感」緩動
    const ease = (t: number) => 1 - Math.pow(1 - t, 4.2);
    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const th = start + (end - start) * ease(p);
      thetaRef.current = th;
      setTheta(th);
      const idx = indexAt(th, n);
      if (idx !== lastIdx) { lastIdx = idx; sfx.tick(); setFlap(f => f + 1); if (p > 0.55) haptic("light"); }
      if (p < 1) requestAnimationFrame(frame);
      else {
        const final = indexAt(th, n); // 用最終角度實際算出來 → 保證跟指針一致
        setSpinning(false);
        setWinner(final);
        sfx.win(); haptic("success");
        const rect = wrapRef.current?.getBoundingClientRect();
        if (rect) {
          burst({ x: rect.left + rect.width / 2, y: rect.top + 6, count: 120, power: 16, spread: Math.PI * 1.2 });
          burst({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, emojis: ["🍜", "🍣", "🍔", "🍱", "🔥", "✨"], count: 18, power: 11 });
        }
        onResult(items[final]);
      }
    };
    requestAnimationFrame(frame);
  };

  const add = () => {
    const v = input.trim();
    if (!v) return;
    if (n >= 12) { sfx.error(); return; }
    sfx.select(); haptic("light");
    onItems([...items, v.slice(0, 12)]);
    setInput("");
  };

  const segs = useMemo(() => items.map((it, i) => {
    const seg = (Math.PI * 2) / n;
    const a0 = i * seg - Math.PI / 2, a1 = (i + 1) * seg - Math.PI / 2;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const mid = (a0 + a1) / 2;
    const tr = r * 0.62;
    return { it, d: `M${cx},${cy} L${x0},${y0} A${r},${r} 0 ${seg > Math.PI ? 1 : 0} 1 ${x1},${y1} Z`, tx: cx + tr * Math.cos(mid), ty: cy + tr * Math.sin(mid), rot: (mid * 180) / Math.PI + (Math.cos(mid) < 0 ? 180 : 0) /* 左半邊翻正，字不會倒著 */, color: PALETTE[i % PALETTE.length] };
  }), [items, n, cx, cy, r]);

  const bulbs = 24;

  return (
    <div className="flex flex-col items-center">
      <div ref={wrapRef} className="relative" style={{ width: size, height: size + 14 }}>
        {/* 外圈光暈 */}
        <motion.div className="absolute rounded-full" style={{ left: 0, top: 14, width: size, height: size, background: "conic-gradient(from 0deg, #ff453a, #ffd60a, #30d158, #64d2ff, #bf5af2, #ff453a)", filter: "blur(18px)" }}
          animate={{ opacity: spinning ? 0.7 : winner !== null ? [0.5, 0.9, 0.5] : 0.3, rotate: spinning ? 360 : 0 }}
          transition={{ rotate: { repeat: Infinity, duration: 1.2, ease: "linear" }, opacity: { repeat: winner !== null ? Infinity : 0, duration: 0.8 } }} />
        <div className="absolute" style={{ left: 0, top: 14 }}>
          <svg width={size} height={size} className="relative">
            <defs>
              <radialGradient id="rim" cx="50%" cy="50%" r="50%"><stop offset="86%" stopColor="#2c2c2e" /><stop offset="100%" stopColor="#0b0b0c" /></radialGradient>
              <radialGradient id="shine" cx="35%" cy="25%" r="75%"><stop offset="0%" stopColor="#fff" stopOpacity=".22" /><stop offset="60%" stopColor="#fff" stopOpacity="0" /></radialGradient>
            </defs>
            <circle cx={cx} cy={cy} r={R - 1} fill="url(#rim)" stroke="#48484a" strokeWidth="2" />
            <g style={{ transform: `rotate(${theta}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
              {segs.map((s, i) => (
                <g key={i} opacity={winner !== null && winner !== i ? 0.35 : 1} style={{ transition: "opacity .3s" }}>
                  <path d={s.d} fill={s.color} stroke="#000" strokeOpacity=".35" strokeWidth="1.5" />
                  <text x={s.tx} y={s.ty} fill={["#ffd60a", "#64d2ff", "#30d158", "#66d4cf"].includes(s.color) ? "#111" : "#fff"} fontSize={n > 8 ? 12 : 14} fontWeight={800}
                    textAnchor="middle" dominantBaseline="middle" transform={`rotate(${s.rot} ${s.tx} ${s.ty})`} style={{ paintOrder: "stroke" }}>
                    {s.it.length > 6 ? s.it.slice(0, 6) + "…" : s.it}
                  </text>
                </g>
              ))}
              {/* 分隔釘 */}
              {items.map((_, i) => {
                const a = (i / n) * Math.PI * 2 - Math.PI / 2;
                return <circle key={i} cx={cx + (r + 1) * Math.cos(a)} cy={cy + (r + 1) * Math.sin(a)} r={3.5} fill="#f2f2f7" stroke="#000" strokeWidth="1" />;
              })}
            </g>
            <circle cx={cx} cy={cy} r={r} fill="url(#shine)" pointerEvents="none" />
            {/* 跑馬燈 */}
            {Array.from({ length: bulbs }).map((_, i) => {
              const a = (i / bulbs) * Math.PI * 2;
              return <circle key={i} cx={cx + (R - 9) * Math.cos(a)} cy={cy + (R - 9) * Math.sin(a)} r={3.2} fill={i % 2 ? "#ffd60a" : "#fff"}
                style={{ animation: `bulb ${spinning ? 0.18 : winner !== null ? 0.3 : 1.2}s ${(i % 2) * (spinning ? 0.09 : 0.6)}s infinite` }} />;
            })}
          </svg>
          {/* 中心按鈕 */}
          <motion.button onClick={spin} disabled={spinning || n < 2 || disabled} whileTap={{ scale: 0.9 }}
            className="absolute flex items-center justify-center rounded-full border-4 border-[#1c1c1e] text-[15px] font-black text-black shadow-[0_6px_20px_rgba(0,0,0,.6),inset_0_2px_0_rgba(255,255,255,.6)] disabled:opacity-60"
            style={{ width: 74, height: 74, left: cx - 37, top: cy - 37, background: "radial-gradient(circle at 35% 30%, #fff6c2, #ffd60a 45%, #ff9f0a)" }}
            animate={!spinning && n >= 2 ? { scale: [1, 1.06, 1] } : {}} transition={{ repeat: Infinity, duration: 1.4 }}>
            {spinning ? "🌀" : "轉！"}
          </motion.button>
        </div>
        {/* 指針（正上方） */}
        <motion.div key={flap} className="absolute left-1/2 top-0 z-10 -translate-x-1/2" style={{ transformOrigin: "50% 8px" }}
          initial={{ rotate: spinning ? -22 : 0 }} animate={{ rotate: 0 }} transition={{ type: "spring", stiffness: 900, damping: 12 }}>
          <svg width="34" height="44" viewBox="0 0 34 44" style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,.6)) drop-shadow(0 0 8px #ff453a)" }}>
            <path d="M17 42 L4 12 A13 13 0 1 1 30 12 Z" fill="#ff453a" stroke="#fff" strokeWidth="2.5" />
            <circle cx="17" cy="13" r="4.5" fill="#fff" />
          </svg>
        </motion.div>
      </div>

      <AnimatePresence>
        {winner !== null && !spinning && (
          <motion.div key={winner + "-" + theta} initial={{ scale: 0.6, opacity: 0, y: -10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 420, damping: 18 }}
            className="mt-3 rounded-2xl border border-yellow/40 bg-yellow/10 px-5 py-2 text-center">
            <div className="text-[11px] font-semibold tracking-widest text-yellow/80">指針指到 ▼</div>
            <div className="text-[24px] font-black" style={{ color: PALETTE[winner % PALETTE.length] }}>{items[winner]}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 編輯選項 */}
      <div className="mt-4 w-full">
        <div className="flex gap-2">
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && add()} placeholder={`新增選項（${n}/12）`} className="ios-input flex-1" disabled={spinning} />
          <motion.button whileTap={{ scale: 0.92 }} onClick={add} disabled={spinning} className="rounded-[10px] bg-cyan/20 px-4 font-semibold text-cyan">新增</motion.button>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <AnimatePresence initial={false}>
            {items.map((it, i) => (
              <motion.span key={it + i} layout initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0, opacity: 0 }}
                className={cn("flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-[13px] font-semibold")} style={{ background: PALETTE[i % PALETTE.length] + "2a", color: PALETTE[i % PALETTE.length] }}>
                {it}
                <button disabled={spinning} onClick={() => { sfx.tap(); onItems(items.filter((_, k) => k !== i)); }} className="flex h-5 w-5 items-center justify-center rounded-full bg-black/30 text-[12px] text-white/80">×</button>
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
        <div className="mt-2.5 flex gap-2">
          {fillSuggestions && (
            <button disabled={spinning} onClick={() => { const s = fillSuggestions(); if (s.length) { sfx.select(); onItems(s.slice(0, 10)); } else sfx.error(); }}
              className="flex-1 rounded-[10px] bg-bg3 py-2 text-[13px] font-semibold text-cyan">📍 用附近預算內的店填滿</button>
          )}
          <button disabled={spinning} onClick={() => { sfx.select(); onItems(["拉麵", "便當", "火鍋", "壽司", "炸雞", "牛肉麵", "義大利麵", "滷肉飯"]); }}
            className="flex-1 rounded-[10px] bg-bg3 py-2 text-[13px] font-semibold text-label2">🍱 食物類別</button>
        </div>
      </div>
    </div>
  );
}

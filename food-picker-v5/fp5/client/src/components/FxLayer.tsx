import { useEffect, useRef } from "react";

// 全域粒子特效層：任何地方呼叫 burst() 就會噴彩帶 / emoji / 火花
interface P { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; life: number; decay: number; color: string; shape: "rect" | "circle" | "star" | "emoji"; emoji?: string; g: number }
type Opts = { x?: number; y?: number; count?: number; colors?: string[]; emojis?: string[]; spread?: number; power?: number; gravity?: number; shapes?: P["shape"][] };

type Emit = (ps: P[], w: number, h: number) => void;
let queue: ((fn: Emit) => void) | null = null;

export function burst(o: Opts = {}) {
  queue?.((ps, w, h) => {
    const x = o.x ?? w / 2, y = o.y ?? h / 2;
    const n = o.count ?? 80, pow = o.power ?? 12, spread = o.spread ?? Math.PI * 2;
    const colors = o.colors ?? ["#64d2ff", "#ff453a", "#ffd60a", "#30d158", "#bf5af2", "#ffffff"];
    const shapes = o.shapes ?? (o.emojis ? ["emoji"] : ["rect", "circle", "star"]);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * spread;
      const v = pow * (0.35 + Math.random() * 0.75);
      const shape = shapes[Math.floor(Math.random() * shapes.length)];
      ps.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: shape === "emoji" ? 14 + Math.random() * 12 : 3 + Math.random() * 5,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, life: 1, decay: 0.008 + Math.random() * 0.012,
        color: colors[Math.floor(Math.random() * colors.length)], shape, emoji: o.emojis?.[Math.floor(Math.random() * o.emojis.length)], g: o.gravity ?? 0.32,
      });
    }
  });
}

export function rain(emojis: string[], count = 30) {
  queue?.((ps, w) => {
    for (let i = 0; i < count; i++) ps.push({ x: Math.random() * w, y: -40 - Math.random() * 300, vx: (Math.random() - 0.5) * 1.5, vy: 2 + Math.random() * 3, r: 18 + Math.random() * 14, rot: 0, vr: (Math.random() - 0.5) * 0.08, life: 1, decay: 0.004, color: "#fff", shape: "emoji", emoji: emojis[i % emojis.length], g: 0.05 });
  });
}

export function FxLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext("2d")!;
    const ps: P[] = [];
    let raf = 0, running = false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); addEventListener("resize", resize);
    const star = (r: number) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); };
    const tick = () => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.vx *= 0.985; p.vy = p.vy * 0.985 + p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
        if (p.life <= 0 || p.y > innerHeight + 60) { ps.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.5); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
        if (p.shape === "rect") ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
        else if (p.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, p.r * 0.7, 0, Math.PI * 2); ctx.fill(); }
        else if (p.shape === "star") { ctx.shadowColor = p.color; ctx.shadowBlur = 8; star(p.r); }
        else { ctx.font = `${p.r}px system-ui, "Apple Color Emoji"`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(p.emoji || "✨", 0, 0); }
        ctx.restore();
      }
      if (ps.length) raf = requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
    };
    queue = fn => { fn(ps, innerWidth, innerHeight); if (!running) { running = true; raf = requestAnimationFrame(tick); } };
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", resize); queue = null; };
  }, []);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[200] h-full w-full" />;
}

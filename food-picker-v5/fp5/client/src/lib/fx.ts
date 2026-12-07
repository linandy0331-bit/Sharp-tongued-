// 音效 + 觸覺回饋
// iOS 網頁不支援 navigator.vibrate；iOS 18 起點擊 <input type=checkbox switch> 會有系統觸覺，
// 這裡用隱藏開關觸發。打包成 Capacitor App 時則自動改用原生 Haptics。

let ctx: AudioContext | null = null;
let muted = localStorage.getItem("fp5_mute") === "1";
export const sound = {
  get muted() { return muted; },
  set muted(v: boolean) { muted = v; localStorage.setItem("fp5_mute", v ? "1" : "0"); },
};

function ac() {
  if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
// iOS 需要在第一次觸碰時解鎖音訊
if (typeof window !== "undefined") {
  const unlock = () => { try { const c = ac(); const b = c.createBuffer(1, 1, 22050); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch {} window.removeEventListener("touchend", unlock); window.removeEventListener("click", unlock); };
  window.addEventListener("touchend", unlock, { once: true });
  window.addEventListener("click", unlock, { once: true });
}

function tone(freq: number, t0: number, dur: number, type: OscillatorType = "sine", vol = 0.08, slideTo?: number) {
  const c = ac(), o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + t0 + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
  o.connect(g); g.connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.02);
}
function noise(t0: number, dur: number, vol = 0.1, hp = 800) {
  const c = ac(), len = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  f.type = "highpass"; f.frequency.value = hp; g.gain.value = vol;
  s.buffer = b; s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + t0);
}
const safe = (fn: () => void) => () => { if (muted) return; try { fn(); } catch {} };

export const sfx = {
  tap: safe(() => tone(1200, 0, 0.03, "square", 0.025)),
  select: safe(() => { tone(660, 0, 0.06, "triangle", 0.05); tone(990, 0.04, 0.08, "triangle", 0.04); }),
  // 鎖定：金屬「喀鏘」+ 低音撞擊 + 叮
  lock: safe(() => { noise(0, 0.08, 0.25, 2500); tone(90, 0, 0.25, "sine", 0.35, 45); tone(1568, 0.09, 0.5, "sine", 0.07); tone(2093, 0.12, 0.6, "sine", 0.05); }),
  unlock: safe(() => { tone(800, 0, 0.08, "square", 0.04, 400); noise(0, 0.05, 0.12, 3000); }),
  tick: safe(() => { noise(0, 0.025, 0.18, 3500); tone(2400, 0, 0.02, "square", 0.02); }),
  whoosh: safe(() => { const c = ac(); noise(0, 0.5, 0.12, 400); tone(200, 0, 0.5, "sawtooth", 0.02, 900); void c; }),
  drumroll: safe(() => { for (let i = 0; i < 18; i++) noise(i * 0.05, 0.04, 0.05 + i * 0.006, 200); }),
  win: safe(() => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.35, "triangle", 0.09)); [1047, 1319, 1568].forEach(f => tone(f, 0.4, 0.8, "sine", 0.06)); }),
  reveal: (rarity: string) => safe(() => {
    const ch = rarity === "SSR" ? [[440, 554, 659, 880], [523, 659, 784, 1047], [659, 830, 988, 1319]] : rarity === "SR" ? [[440, 554, 659], [523, 659, 784]] : [[392, 494, 587]];
    ch.forEach((chord, ci) => chord.forEach(f => tone(f, ci * 0.22, 0.7, rarity === "SSR" ? "sine" : "triangle", 0.07)));
    if (rarity === "SSR") tone(80, 0.6, 0.9, "sine", 0.1, 2400);
  })(),
  poke: safe(() => { tone(300, 0, 0.18, "sine", 0.15, 900); tone(900, 0.15, 0.12, "sine", 0.06, 500); }),
  error: safe(() => { tone(180, 0, 0.12, "square", 0.05); tone(140, 0.13, 0.18, "square", 0.05); }),
  send: safe(() => { tone(500, 0, 0.25, "sine", 0.07, 1800); noise(0, 0.2, 0.05, 2000); }),
};

// ── 觸覺 ──
let hapticLabel: HTMLLabelElement | null = null;
function iosSwitchHaptic() {
  if (!hapticLabel) {
    const input = document.createElement("input");
    input.type = "checkbox"; input.setAttribute("switch", ""); input.id = "__haptic"; input.style.display = "none";
    hapticLabel = document.createElement("label");
    hapticLabel.htmlFor = "__haptic"; hapticLabel.style.display = "none";
    document.body.append(input, hapticLabel);
  }
  hapticLabel.click();
}
export function haptic(kind: "light" | "medium" | "heavy" | "success" | "error" = "light") {
  const cap = (window as any).Capacitor?.Plugins?.Haptics;
  if (cap) {
    if (kind === "success" || kind === "error") cap.notification({ type: kind === "success" ? "SUCCESS" : "ERROR" });
    else cap.impact({ style: kind.toUpperCase() });
    return;
  }
  if (navigator.vibrate) { navigator.vibrate(kind === "heavy" ? 40 : kind === "success" ? [20, 40, 30] : kind === "error" ? [40, 30, 40] : kind === "medium" ? 20 : 10); return; }
  try {
    iosSwitchHaptic();
    if (kind === "heavy" || kind === "success" || kind === "error") setTimeout(iosSwitchHaptic, 90);
    if (kind === "success") setTimeout(iosSwitchHaptic, 200);
  } catch {}
}

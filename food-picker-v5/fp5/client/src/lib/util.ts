import { CURRENCY_SYMBOL } from "@shared/types";
export { cn } from "./utils";

export const money = (n: number, cur = "TWD") => `${CURRENCY_SYMBOL[cur] ?? cur + " "}${Math.round(n).toLocaleString()}`;
export const km = (m?: number) => (m === undefined ? "" : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);
export const todayKey = () => new Date().toLocaleDateString("sv-SE");
export const pickOne = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

export function fmtDate(iso: string, tz?: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("zh-TW", { timeZone: tz, month: "long", day: "numeric", weekday: "short" });
}
export function fmtTime(iso: string, tz?: string) {
  return new Date(iso).toLocaleTimeString("zh-TW", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
}

// 照片壓縮：最長邊 1080，JPEG 0.72 → 通常 < 250KB
export function compressImage(file: File, max = 1080, q = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", q));
    };
    img.onerror = reject;
    img.src = url;
  });
}

export async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}

export const isStandalone = () => (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true);
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// 地圖 App 深層連結
export const gmapsDir = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
export const appleMaps = (lat: number, lng: number, name?: string) => `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=w${name ? `&q=${encodeURIComponent(name)}` : ""}`;

// 與伺服器相同的電話正規化（+886912… → 0912…）
export function normPhoneClient(p: string) {
  let d = p.replace(/[^\d+]/g, "");
  if (d.startsWith("+886")) d = "0" + d.slice(4);
  return d.replace(/^\+/, "");
}

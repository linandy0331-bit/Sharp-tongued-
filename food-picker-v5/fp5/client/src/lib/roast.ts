import { pickLocal, type RoastContext, type RoastScene } from "@shared/roasts";
import { api } from "./api";

// 先問 AI（伺服器端，金鑰不外露），超時或失敗就用本地訊息包
export async function fetchRoast(scene: RoastScene, ctx: RoastContext = {}, timeout = 5000): Promise<{ text: string; source: "ai" | "local" }> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeout);
  try {
    return await api("/roast", { body: { scene, ctx: { hour: new Date().getHours(), ...ctx } }, signal: ac.signal });
  } catch {
    return { text: pickLocal(scene, ctx), source: "local" };
  } finally { clearTimeout(t); }
}

// API 呼叫：Bearer token（「記住我」存 localStorage，否則 sessionStorage）
// 打包成 iOS App（Capacitor）時，設定 VITE_API_BASE=https://你的伺服器 即可
export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") || "";

const K = "fp5_token";
export const tokenStore = {
  get: () => localStorage.getItem(K) || sessionStorage.getItem(K),
  set: (t: string, remember: boolean) => {
    tokenStore.clear();
    (remember ? localStorage : sessionStorage).setItem(K, t);
  },
  clear: () => { localStorage.removeItem(K); sessionStorage.removeItem(K); },
};

export class ApiError extends Error { constructor(msg: string, public status: number) { super(msg); } }

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const t = tokenStore.get();
  const r = await fetch(API_BASE + "/api" + path, {
    method: opts.method || (opts.body ? "POST" : "GET"),
    headers: { ...(opts.body ? { "content-type": "application/json" } : {}), ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.error || `伺服器回 ${r.status}，它也在耍廢。`, r.status);
  return j as T;
}

export const assetUrl = (p?: string | null) => (!p ? undefined : p.startsWith("data:") || p.startsWith("http") ? p : API_BASE + p);

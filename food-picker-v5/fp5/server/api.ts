import fs from "node:fs";
import path from "node:path";
import express, { type Request, type Response } from "express";
import { db, save, UPLOAD_DIR } from "./db";
import {
  bearer, clearAttempts, createSession, createUser, hashPassword, id, userFromToken, normEmail, normPhone, requireAuth, revoke, sha, toMe, toPublic, tooMany, verifyPassword,
} from "./auth";
import { nearby, reverseGeocode } from "./places";
import { aiInfo, roast } from "./roast";
import { addStream, emit, push, vapidPublicKey } from "./notify";
import { TWD_RATE, type Friend, type LeaderRow, type Meal, type Poke } from "../shared/types";
import type { RoastScene } from "../shared/roasts";

export const api = express.Router();
api.use(express.json({ limit: "4mb" }));

const bad = (res: Response, msg: string, code = 400) => res.status(code).json({ error: msg });
const HANDLE_RE = /^[a-z0-9_.]{3,20}$/;

function saveImage(dataUrl: unknown): string | null {
  if (typeof dataUrl !== "string") return null;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 3 * 1024 * 1024) return null;
  const name = `${id(16)}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return `/uploads/${name}`;
}

// ── 設定 ──────────────────────────────────────────────────────────────────
api.get("/config", (_req, res) => {
  res.json({
    ai: aiInfo(),
    vapidPublicKey: vapidPublicKey(),
    places: process.env.DEMO_PLACES === "1" ? "demo" : process.env.GOOGLE_MAPS_API_KEY ? "google" : "osm",
  });
});

// ── 帳號 ──────────────────────────────────────────────────────────────────
api.post("/auth/register", (req, res) => {
  const { email, password, name, handle, emoji, remember, tz } = req.body || {};
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad(res, "Email 格式不對，你是用腳打字嗎？");
  if (!password || String(password).length < 8) return bad(res, "密碼至少 8 個字，你的帳號比你的人生更需要保護。");
  if (!name || !String(name).trim()) return bad(res, "暱稱要填，系統要知道該嘴誰。");
  const h = String(handle || "").toLowerCase();
  if (!HANDLE_RE.test(h)) return bad(res, "ID 只能用 3–20 個英數字、底線或點。");
  if (db.users.some(u => u.email === normEmail(email))) return bad(res, "這個 Email 註冊過了，直接登入吧。", 409);
  if (db.users.some(u => u.handle === h)) return bad(res, "這個 ID 被搶走了，你連 ID 都慢人一步。", 409);
  const u = createUser(email, String(password), String(name), h, emoji, tz);
  const s = createSession(u.id, Boolean(remember), req.headers["user-agent"]);
  res.json({ ...s, me: toMe(u) });
});

api.post("/auth/login", (req, res) => {
  const { email, password, remember } = req.body || {};
  const ident = String(email || "").trim().toLowerCase();
  const key = `${req.ip}|${ident}`;
  if (tooMany(key)) return bad(res, "試太多次了，冷靜 10 分鐘再來。", 429);
  const u = db.users.find(x => x.email === ident || x.handle === ident.replace(/^@/, ""));
  if (!u || !verifyPassword(String(password || ""), u.salt, u.passHash)) return bad(res, "帳號或密碼錯了。你連自己的密碼都記不住？", 401);
  clearAttempts(key);
  const s = createSession(u.id, Boolean(remember), req.headers["user-agent"]);
  res.json({ ...s, me: toMe(u) });
});

api.post("/auth/logout", (req, res) => {
  const t = bearer(req);
  if (t) revoke(t);
  res.json({ ok: true });
});

api.get("/me", requireAuth, (req, res) => res.json(toMe(req.user!)));

api.patch("/me", requireAuth, (req, res) => {
  const u = req.user!;
  const { name, emoji, phone, avatar, settings } = req.body || {};
  if (name !== undefined) u.name = String(name).trim().slice(0, 20) || u.name;
  if (emoji !== undefined) u.emoji = String(emoji).slice(0, 8);
  if (phone !== undefined) {
    const p = normPhone(String(phone));
    u.phone = p || undefined;
    u.phoneHash = p ? sha(p) : undefined;
  }
  if (avatar !== undefined) u.avatar = avatar === null ? null : saveImage(avatar) || u.avatar;
  if (settings) {
    const s = u.settings;
    if (typeof settings.reminders === "boolean") s.reminders = settings.reminders;
    if (typeof settings.tz === "string") s.tz = settings.tz;
    if (typeof settings.currency === "string") s.currency = settings.currency.slice(0, 3).toUpperCase();
    if (typeof settings.radius === "number") s.radius = Math.max(200, Math.min(5000, settings.radius));
    if (Array.isArray(settings.mealTimes)) {
      s.mealTimes = settings.mealTimes
        .filter((m: any) => /^\d{2}:\d{2}$/.test(m.time))
        .slice(0, 8)
        .map((m: any) => ({ id: String(m.id || id(4)), label: String(m.label || "吃飯").slice(0, 8), time: m.time, enabled: Boolean(m.enabled) }));
    }
  }
  save();
  res.json(toMe(u));
});

api.post("/me/password", requireAuth, (req, res) => {
  const u = req.user!;
  const { current, next } = req.body || {};
  if (!verifyPassword(String(current || ""), u.salt, u.passHash)) return bad(res, "舊密碼錯了。", 401);
  if (!next || String(next).length < 8) return bad(res, "新密碼至少 8 個字。");
  const h = hashPassword(String(next));
  u.passHash = h.hash; u.salt = h.salt;
  db.sessions = db.sessions.filter(s => s.userId !== u.id || s.tokenHash === sha(req.token!));
  save();
  res.json({ ok: true });
});

// ── 毒舌 ──────────────────────────────────────────────────────────────────
api.post("/roast", async (req, res) => {
  const { scene, ctx } = req.body || {};
  const u = userFromToken(bearer(req));
  const r = await roast(String(scene) as RoastScene, { name: u?.name, ...(ctx || {}) });
  res.json(r);
});

// ── 地點 ──────────────────────────────────────────────────────────────────
api.get("/places/nearby", requireAuth, async (req, res) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return bad(res, "沒有座標");
  try {
    res.json(await nearby(lat, lng, Number(req.query.radius) || req.user!.settings.radius, (req.query.currency as string) || undefined));
  } catch (e) {
    console.error("[places]", e);
    bad(res, "餐廳資料抓不到，地圖服務在耍廢，等等再試。", 502);
  }
});

api.get("/geo/reverse", requireAuth, async (req, res) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return bad(res, "沒有座標");
  res.json(await reverseGeocode(lat, lng));
});

// ── 用餐紀錄 ──────────────────────────────────────────────────────────────
api.get("/meals", requireAuth, (req, res) => {
  const from = req.query.from ? new Date(String(req.query.from)).getTime() : 0;
  const to = req.query.to ? new Date(String(req.query.to)).getTime() : Infinity;
  const list = db.meals.filter(m => m.userId === req.user!.id && +new Date(m.at) >= from && +new Date(m.at) <= to).sort((a, b) => +new Date(b.at) - +new Date(a.at));
  res.json(list);
});

api.post("/meals", requireAuth, (req, res) => {
  const b = req.body || {};
  if (!b.restaurant?.name) return bad(res, "要選一家店才能記錄。");
  const cost = Number(b.cost);
  if (!Number.isFinite(cost) || cost < 0) return bad(res, "花費要填數字。");
  const m: Meal = {
    id: id(9),
    userId: req.user!.id,
    at: new Date().toISOString(),
    tz: String(b.tz || req.user!.settings.tz),
    mood: String(b.mood || "").slice(0, 20),
    budget: Number(b.budget) || 0,
    cost,
    currency: String(b.currency || req.user!.settings.currency || "TWD").slice(0, 3),
    item: String(b.item || "").slice(0, 40),
    restaurant: { name: String(b.restaurant.name).slice(0, 60), placeId: b.restaurant.placeId, address: b.restaurant.address, lat: b.restaurant.lat, lng: b.restaurant.lng },
    source: ["pick", "wheel", "search", "map", "manual"].includes(b.source) ? b.source : "manual",
  };
  db.meals.push(m);
  save();
  res.json(m);
});

api.patch("/meals/:id", requireAuth, (req, res) => {
  const m = db.meals.find(x => x.id === req.params.id && x.userId === req.user!.id);
  if (!m) return bad(res, "找不到這筆", 404);
  const { note, cost, item } = req.body || {};
  if (note !== undefined) { m.note = String(note).slice(0, 140); m.noteAt = new Date().toISOString(); }
  if (cost !== undefined && Number.isFinite(Number(cost))) m.cost = Number(cost);
  if (item !== undefined) m.item = String(item).slice(0, 40);
  save();
  res.json(m);
});

api.delete("/meals/:id", requireAuth, (req, res) => {
  db.meals = db.meals.filter(x => !(x.id === req.params.id && x.userId === req.user!.id));
  save();
  res.json({ ok: true });
});

// ── 好友 ──────────────────────────────────────────────────────────────────
function friendsOf(uid: string): Friend[] {
  return db.friendships.filter(f => f.a === uid || f.b === uid).flatMap(f => {
    const other = db.users.find(u => u.id === (f.a === uid ? f.b : f.a));
    if (!other) return [];
    const status = f.status === "accepted" ? "accepted" : f.requester === uid ? "outgoing" : "incoming";
    return [{ ...toPublic(other), friendshipId: f.id, alias: f.aliases[uid], status } as Friend];
  });
}
const areFriends = (a: string, b: string) => db.friendships.some(f => f.status === "accepted" && ((f.a === a && f.b === b) || (f.a === b && f.b === a)));
const aliasFor = (viewer: string, other: string) => db.friendships.find(f => (f.a === viewer && f.b === other) || (f.a === other && f.b === viewer))?.aliases[viewer];

api.get("/friends", requireAuth, (req, res) => res.json(friendsOf(req.user!.id)));

api.post("/friends/request", requireAuth, (req, res) => {
  const me = req.user!;
  const q = String(req.body?.query || "").trim();
  const target = db.users.find(u => u.friendCode === q.toUpperCase() || u.handle === q.toLowerCase().replace(/^@/, "") || u.id === q);
  if (!target) return bad(res, "查無此人。你朋友是不是假的？", 404);
  if (target.id === me.id) return bad(res, "加自己好友？你是有多孤單。");
  const ex = db.friendships.find(f => (f.a === me.id && f.b === target.id) || (f.a === target.id && f.b === me.id));
  if (ex) {
    if (ex.status === "pending" && ex.requester !== me.id) { ex.status = "accepted"; save(); emit(target.id, "friend", { type: "accepted", by: toPublic(me) }); return res.json({ status: "accepted" }); }
    return res.json({ status: ex.status === "accepted" ? "accepted" : "outgoing" });
  }
  db.friendships.push({ id: id(9), a: me.id, b: target.id, requester: me.id, status: "pending", aliases: {}, createdAt: new Date().toISOString() });
  save();
  emit(target.id, "friend", { type: "request", by: toPublic(me) });
  push(target.id, { title: "有人想加你好友", body: `${me.name}（@${me.handle}）想跟你一起當窮鬼`, url: "/?tab=friends" });
  res.json({ status: "outgoing" });
});

api.post("/friends/:fid/accept", requireAuth, (req, res) => {
  const f = db.friendships.find(x => x.id === req.params.fid && (x.a === req.user!.id || x.b === req.user!.id));
  if (!f || f.requester === req.user!.id) return bad(res, "找不到邀請", 404);
  f.status = "accepted";
  save();
  emit(f.requester, "friend", { type: "accepted", by: toPublic(req.user!) });
  res.json({ ok: true });
});

api.patch("/friends/:fid", requireAuth, (req, res) => {
  const f = db.friendships.find(x => x.id === req.params.fid && (x.a === req.user!.id || x.b === req.user!.id));
  if (!f) return bad(res, "找不到", 404);
  const alias = String(req.body?.alias ?? "").trim().slice(0, 20);
  if (alias) f.aliases[req.user!.id] = alias; else delete f.aliases[req.user!.id];
  save();
  res.json({ ok: true });
});

api.delete("/friends/:fid", requireAuth, (req, res) => {
  db.friendships = db.friendships.filter(x => !(x.id === req.params.fid && (x.a === req.user!.id || x.b === req.user!.id)));
  save();
  res.json({ ok: true });
});

// 通訊錄比對：前端只送 SHA-256 雜湊，不送原始電話/Email
api.post("/friends/match", requireAuth, (req, res) => {
  const hashes = new Set<string>((req.body?.hashes || []).slice(0, 2000).map(String));
  const list = db.users.filter(u => u.id !== req.user!.id && (hashes.has(u.emailHash) || (u.phoneHash && hashes.has(u.phoneHash)))).map(toPublic);
  res.json(list);
});

// ── 戳戳 ──────────────────────────────────────────────────────────────────
function pokeOut(p: (typeof db.pokes)[number], viewer: string): Poke {
  const from = db.users.find(u => u.id === p.from)!;
  return { id: p.id, from: { ...toPublic(from), alias: aliasFor(viewer, from.id) }, to: p.to, message: p.message, photo: p.photo, at: p.at, readAt: p.readAt };
}

api.get("/pokes", requireAuth, (req, res) => {
  const uid = req.user!.id;
  const list = db.pokes.filter(p => (req.query.box === "out" ? p.from === uid : p.to === uid)).sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 100);
  res.json(list.filter(p => db.users.some(u => u.id === p.from)).map(p => pokeOut(p, uid)));
});

const pokeRate = new Map<string, number[]>();
api.post("/pokes", requireAuth, (req, res) => {
  const me = req.user!;
  const { to, message, photo } = req.body || {};
  if (!areFriends(me.id, String(to))) return bad(res, "你們又不是好友，戳什麼戳。", 403);
  const msg = String(message || "").trim().slice(0, 80);
  if (!msg && !photo) return bad(res, "要嘛寫字要嘛拍照，空空的戳是要戳心酸的嗎？");
  const now = Date.now();
  const hist = (pokeRate.get(me.id) || []).filter(t => now - t < 60000);
  if (hist.length >= 10) return bad(res, "一分鐘戳十次？對方會封鎖你喔。", 429);
  hist.push(now); pokeRate.set(me.id, hist);
  const p = { id: id(9), from: me.id, to: String(to), message: msg, photo: photo ? saveImage(photo) : null, at: new Date().toISOString(), readAt: null };
  db.pokes.push(p);
  save();
  const out = pokeOut(p, String(to));
  emit(String(to), "poke", out);
  const name = aliasFor(String(to), me.id) || me.name;
  push(String(to), { title: `👉 ${name} 戳了你`, body: msg || "傳了一張照片給你", url: "/?tab=friends&box=pokes", tag: "poke", image: p.photo || undefined });
  res.json(out);
});

api.post("/pokes/:id/read", requireAuth, (req, res) => {
  const p = db.pokes.find(x => x.id === req.params.id && x.to === req.user!.id);
  if (p && !p.readAt) { p.readAt = new Date().toISOString(); save(); }
  res.json({ ok: true });
});

// ── 窮鬼排行榜 ─────────────────────────────────────────────────────────────
api.get("/leaderboard", requireAuth, (req, res) => {
  const me = req.user!;
  const period = req.query.period === "month" ? "month" : req.query.period === "day" ? "day" : "week";
  const now = new Date();
  const start = new Date(now);
  if (period === "day") start.setHours(0, 0, 0, 0);
  else if (period === "week") { start.setDate(now.getDate() - ((now.getDay() + 6) % 7)); start.setHours(0, 0, 0, 0); }
  else { start.setDate(1); start.setHours(0, 0, 0, 0); }
  const ids = [me.id, ...friendsOf(me.id).filter(f => f.status === "accepted").map(f => f.id)];
  const rows: LeaderRow[] = ids.map(uid => {
    const u = db.users.find(x => x.id === uid)!;
    const meals = db.meals.filter(m => m.userId === uid && +new Date(m.at) >= +start);
    const conv = (m: Meal, v: number) => v * (TWD_RATE[m.currency] ?? 1);
    const spent = meals.reduce((s, m) => s + conv(m, m.cost), 0);
    const budget = meals.reduce((s, m) => s + conv(m, m.budget || m.cost), 0);
    return { user: { ...toPublic(u), alias: uid === me.id ? undefined : aliasFor(me.id, uid) }, isMe: uid === me.id, meals: meals.length, spent: Math.round(spent), budget: Math.round(budget), saved: Math.round(budget - spent), rank: 0 };
  });
  rows.sort((a, b) => b.saved - a.saved || a.spent - b.spent);
  rows.forEach((r, i) => (r.rank = i + 1));
  res.json({ period, start: start.toISOString(), rows });
});

// ── 即時事件 / 推播 ────────────────────────────────────────────────────────
api.get("/events", requireAuth, (req: Request, res: Response) => {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.write(`event: hello\ndata: {}\n\n`);
  addStream(req.user!.id, res);
});

api.post("/push/subscribe", requireAuth, (req, res) => {
  const sub = req.body?.sub;
  if (!sub?.endpoint) return bad(res, "訂閱資料不完整");
  db.push = db.push.filter(p => p.endpoint !== sub.endpoint);
  db.push.push({ userId: req.user!.id, endpoint: sub.endpoint, sub, createdAt: new Date().toISOString() });
  save();
  res.json({ ok: true });
});
api.post("/push/unsubscribe", requireAuth, (req, res) => {
  db.push = db.push.filter(p => p.endpoint !== req.body?.endpoint);
  save();
  res.json({ ok: true });
});
api.post("/push/test", requireAuth, async (req, res) => {
  const r = await roast("reminder", { name: req.user!.name, meal: "測試" });
  const payload = { title: "🔔 推播測試", body: r.text, url: "/" };
  emit(req.user!.id, "reminder", payload);
  await push(req.user!.id, payload);
  res.json({ ok: true, subs: db.push.filter(p => p.userId === req.user!.id).length });
});

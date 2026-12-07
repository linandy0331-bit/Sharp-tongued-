import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { db, save, type UserRow } from "./db";
import { DEFAULT_MEAL_TIMES, type Me, type PublicUser } from "../shared/types";

export const id = (n = 12) => crypto.randomBytes(n).toString("base64url");
export const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const normEmail = (e: string) => e.trim().toLowerCase();
export const normPhone = (p: string) => {
  let d = p.replace(/[^\d+]/g, "");
  if (d.startsWith("+886")) d = "0" + d.slice(4);
  return d.replace(/^\+/, "");
};

const REMEMBER_MS = 1000 * 60 * 60 * 24 * 90; // 記住我：90 天
const SHORT_MS = 1000 * 60 * 60 * 12; // 沒勾記住我：12 小時

export function hashPassword(pw: string, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
  return { hash, salt };
}
export function verifyPassword(pw: string, salt: string, hash: string) {
  const h = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(h, Buffer.from(hash, "hex"));
}

function friendCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  do { c = Array.from(crypto.randomBytes(6), b => A[b % A.length]).join(""); } while (db.users.some(u => u.friendCode === c));
  return c;
}

export function createUser(email: string, password: string, name: string, handle: string, emoji: string, tz: string): UserRow {
  const { hash, salt } = hashPassword(password);
  const u: UserRow = {
    id: id(9),
    email: normEmail(email),
    emailHash: sha(normEmail(email)),
    passHash: hash,
    salt,
    name: name.trim().slice(0, 20),
    handle: handle.toLowerCase(),
    emoji: emoji || "😈",
    avatar: null,
    friendCode: friendCode(),
    settings: { reminders: true, mealTimes: DEFAULT_MEAL_TIMES, tz: tz || "Asia/Taipei", currency: "TWD", radius: 1500 },
    createdAt: new Date().toISOString(),
  };
  db.users.push(u);
  save();
  return u;
}

export function createSession(userId: string, remember: boolean, ua?: string) {
  const token = id(32);
  const now = Date.now();
  db.sessions = db.sessions.filter(s => s.expiresAt > now);
  db.sessions.push({ tokenHash: sha(token), userId, remember, expiresAt: now + (remember ? REMEMBER_MS : SHORT_MS), createdAt: now, ua });
  save();
  return { token, expiresAt: now + (remember ? REMEMBER_MS : SHORT_MS) };
}

export function userFromToken(token?: string | null): UserRow | null {
  if (!token) return null;
  const s = db.sessions.find(x => x.tokenHash === sha(token));
  if (!s || s.expiresAt < Date.now()) return null;
  // 記住我：有在用就自動續期（滑動到期）
  if (s.remember && s.expiresAt - Date.now() < REMEMBER_MS / 2) { s.expiresAt = Date.now() + REMEMBER_MS; save(); }
  return db.users.find(u => u.id === s.userId) || null;
}

export function revoke(token: string) {
  db.sessions = db.sessions.filter(s => s.tokenHash !== sha(token));
  save();
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: UserRow; token?: string } }
}

export function bearer(req: Request) {
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ")) return h.slice(7);
  return (req.query.token as string) || null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const t = bearer(req);
  const u = userFromToken(t);
  if (!u) return res.status(401).json({ error: "請先登入" });
  req.user = u;
  req.token = t!;
  next();
}

export const toPublic = (u: UserRow): PublicUser => ({ id: u.id, name: u.name, handle: u.handle, emoji: u.emoji, avatar: u.avatar, friendCode: u.friendCode });
export const toMe = (u: UserRow): Me => ({ ...toPublic(u), email: u.email, phone: u.phone, settings: u.settings, createdAt: u.createdAt });

// 簡單的登入防爆破：同 IP+帳號 10 分鐘內最多 8 次
const attempts = new Map<string, { n: number; t: number }>();
export function tooMany(key: string) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || now - a.t > 10 * 60 * 1000) { attempts.set(key, { n: 1, t: now }); return false; }
  a.n++;
  return a.n > 8;
}
export const clearAttempts = (key: string) => attempts.delete(key);

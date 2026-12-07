// 即時通知：App 開著 → SSE 即時事件；App 關著 → Web Push（iOS 16.4+ 加入主畫面後支援）
import fs from "node:fs";
import path from "node:path";
import type { Response } from "express";
import * as webpush from "web-push";
import { DATA_DIR, db, save } from "./db";
import { roast } from "./roast";

// ── VAPID 金鑰：環境變數優先，否則第一次啟動自動產生並保存 ──
const VAPID_FILE = path.join(DATA_DIR, "vapid.json");
let vapid = { publicKey: process.env.VAPID_PUBLIC_KEY || "", privateKey: process.env.VAPID_PRIVATE_KEY || "" };
if (!vapid.publicKey) {
  try { vapid = JSON.parse(fs.readFileSync(VAPID_FILE, "utf8")); } catch {
    vapid = webpush.generateVAPIDKeys();
    fs.writeFileSync(VAPID_FILE, JSON.stringify(vapid));
  }
}
webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:dev@example.com", vapid.publicKey, vapid.privateKey);
export const vapidPublicKey = () => vapid.publicKey;

// ── SSE ──
const streams = new Map<string, Set<Response>>();
export function addStream(userId: string, res: Response) {
  if (!streams.has(userId)) streams.set(userId, new Set());
  streams.get(userId)!.add(res);
  res.on("close", () => streams.get(userId)?.delete(res));
}
export function emit(userId: string, type: string, data: unknown) {
  const set = streams.get(userId);
  if (!set) return false;
  for (const r of set) r.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  return set.size > 0;
}
setInterval(() => { for (const set of streams.values()) for (const r of set) r.write(": ping\n\n"); }, 25000);

export async function push(userId: string, payload: { title: string; body: string; url?: string; tag?: string; image?: string }) {
  const subs = db.push.filter(p => p.userId === userId);
  await Promise.all(subs.map(async s => {
    try {
      await webpush.sendNotification(s.sub as webpush.PushSubscription, JSON.stringify(payload), { TTL: 3600 });
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) { db.push = db.push.filter(p => p.endpoint !== s.endpoint); save(); }
    }
  }));
}

// ── 飯點提醒排程：每 30 秒檢查一次每個人「自己時區」的時間 ──
function localParts(tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour === "24" ? "00" : p.hour}:${p.minute}`, hour: Number(p.hour) % 24 };
}

export function startReminderLoop() {
  setInterval(async () => {
    for (const u of db.users) {
      if (!u.settings?.reminders) continue;
      const hasPush = db.push.some(p => p.userId === u.id);
      let lp;
      try { lp = localParts(u.settings.tz || "Asia/Taipei"); } catch { continue; }
      for (const m of u.settings.mealTimes || []) {
        if (!m.enabled || m.time !== lp.hm) continue;
        const k = `${u.id}:${m.id}`;
        if (db.reminderSent[k] === lp.date) continue;
        db.reminderSent[k] = lp.date;
        save();
        // 兩小時內已經記錄過一餐 → 不吵他
        const recent = db.meals.some(x => x.userId === u.id && Date.now() - new Date(x.at).getTime() < 2 * 3600 * 1000);
        if (recent) continue;
        const r = await roast("reminder", { name: u.name, meal: m.label, hour: lp.hour });
        const payload = { title: `🍚 ${m.label}時間到`, body: r.text, url: "/", tag: `meal-${m.id}` };
        emit(u.id, "reminder", payload);
        if (hasPush) push(u.id, payload);
      }
    }
  }, 30000);
}

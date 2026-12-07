// 輕量 JSON 檔資料庫：原型階段用，正式上線建議換成 Postgres / Firestore。
// 每次寫入都是「寫暫存檔 → rename」，避免寫到一半當機把資料弄壞。
import fs from "node:fs";
import path from "node:path";
import type { Meal, UserSettings } from "../shared/types";

export const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export interface UserRow {
  id: string;
  email: string;
  phone?: string;
  emailHash: string;
  phoneHash?: string;
  passHash: string;
  salt: string;
  name: string;
  handle: string;
  emoji: string;
  avatar?: string | null;
  friendCode: string;
  settings: UserSettings;
  createdAt: string;
}
export interface SessionRow { tokenHash: string; userId: string; expiresAt: number; remember: boolean; createdAt: number; ua?: string }
export interface FriendshipRow { id: string; a: string; b: string; requester: string; status: "pending" | "accepted"; aliases: Record<string, string>; createdAt: string }
export interface PokeRow { id: string; from: string; to: string; message: string; photo?: string | null; at: string; readAt?: string | null }
export interface PushRow { userId: string; endpoint: string; sub: unknown; createdAt: string }

interface Schema {
  users: UserRow[];
  sessions: SessionRow[];
  meals: Meal[];
  friendships: FriendshipRow[];
  pokes: PokeRow[];
  push: PushRow[];
  reminderSent: Record<string, string>; // userId:mealId → YYYY-MM-DD
}

const FILE = path.join(DATA_DIR, "db.json");
const empty = (): Schema => ({ users: [], sessions: [], meals: [], friendships: [], pokes: [], push: [], reminderSent: {} });

function load(): Schema {
  try {
    return { ...empty(), ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
  } catch {
    return empty();
  }
}

export const db: Schema = load();

let timer: NodeJS.Timeout | null = null;
export function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const tmp = FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  }, 50);
}

export function flushSync() {
  if (timer) { clearTimeout(timer); timer = null; }
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}
process.on("SIGINT", () => { flushSync(); process.exit(0); });
process.on("SIGTERM", () => { flushSync(); process.exit(0); });

// AI 毒舌引擎
// 設定 ANTHROPIC_API_KEY（或 OPENAI_API_KEY）後，每一句嘴都是 AI 依照當下情境即時想出來的；
// 沒設定或 AI 超時/失敗 → 自動退回 shared/roasts.ts 的本地訊息包，App 不會壞。
import { pickLocal, ROAST_SCENE_HINTS, type RoastContext, type RoastScene } from "../shared/roasts";

const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || "";
const OPENAI_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_BASE = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
const MODEL = process.env.ROAST_MODEL || (ANTHROPIC_KEY ? "claude-haiku-5-5" : "gpt-4o-mini");
const TIMEOUT = Number(process.env.ROAST_TIMEOUT_MS || 6000);

export const aiEnabled = () => Boolean(ANTHROPIC_KEY || OPENAI_KEY);
export const aiInfo = () => ({ enabled: aiEnabled(), provider: ANTHROPIC_KEY ? "anthropic" : OPENAI_KEY ? "openai" : "local", model: aiEnabled() ? MODEL : null });

const SYSTEM = `你是「麥靠杯，你也配挑食？」App 的毒舌吃飯助理。
說話風格：台灣口語、繁體中文、超級嘴砲、幽默刻薄、有梗，像損友在吐槽，但最後總是推使用者去吃飯。
規則：
- 只回一句話（最多兩句），40 字以內，推播通知情境 25 字以內。不要引號、不要表情符號以外的裝飾、不要解釋。
- 可以嘴使用者的選擇障礙、預算、心情、作息、品味，可以用「廢物」「窮鬼」這類損友用語。
- 不准涉及種族、性別、性傾向、宗教、身材外貌、身心障礙的歧視，不准髒話辱罵家人。
- 絕對不准開自殘、自殺、去死、尋短相關的玩笑。若使用者心情低落（分手、失業、人生好累），嘴完要帶一點點溫度。
- 要具體引用情境中的店名、金額、心情、次數，讓人感覺你真的在看他。`;

function describe(scene: RoastScene, c: RoastContext) {
  const parts = [`情境：${ROAST_SCENE_HINTS[scene] || scene}`];
  if (c.name) parts.push(`使用者暱稱：${c.name}`);
  if (c.mood) parts.push(`今天心情：${c.mood}`);
  if (c.budget !== undefined) parts.push(`預算：${c.budget} ${c.currency || ""}`);
  if (c.restaurant) parts.push(`餐廳：${c.restaurant}`);
  if (c.price !== undefined) parts.push(`價格/花費：${c.price}`);
  if (c.item) parts.push(`選項/餐點：${c.item}`);
  if (c.count !== undefined) parts.push(`次數或數量：${c.count}`);
  if (c.rank !== undefined) parts.push(`排行榜名次：第 ${c.rank} 名`);
  if (c.saved !== undefined) parts.push(`省下：${c.saved}`);
  if (c.meal) parts.push(`餐別：${c.meal}`);
  if (c.place) parts.push(`所在地：${c.place}`);
  if (c.query) parts.push(`搜尋字：${c.query}`);
  parts.push(`現在當地時間：${c.hour ?? new Date().getHours()} 點`);
  return parts.join("\n");
}

async function callAnthropic(prompt: string, signal: AbortSignal) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-api-key": ANTHROPIC_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 120, temperature: 1, system: SYSTEM, messages: [{ role: "user", content: prompt }] }),
  });
  if (!r.ok) throw new Error(`anthropic ${r.status}`);
  const j: any = await r.json();
  return (j.content || []).map((b: any) => b.text || "").join("").trim();
}

async function callOpenAI(prompt: string, signal: AbortSignal) {
  const r = await fetch(`${OPENAI_BASE}/chat/completions`, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify({ model: MODEL, max_tokens: 120, temperature: 1, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }] }),
  });
  if (!r.ok) throw new Error(`openai ${r.status}`);
  const j: any = await r.json();
  return (j.choices?.[0]?.message?.content || "").trim();
}

export async function roast(scene: RoastScene, ctx: RoastContext = {}): Promise<{ text: string; source: "ai" | "local" }> {
  if (!aiEnabled()) return { text: pickLocal(scene, ctx), source: "local" };
  const ac = new AbortController();
  const to = setTimeout(() => ac.abort(), TIMEOUT);
  try {
    const prompt = describe(scene, ctx);
    let text = ANTHROPIC_KEY ? await callAnthropic(prompt, ac.signal) : await callOpenAI(prompt, ac.signal);
    text = text.replace(/^["「『]|["」』]$/g, "").split("\n")[0].slice(0, 80);
    if (!text) throw new Error("empty");
    return { text, source: "ai" };
  } catch (e) {
    console.warn("[roast] AI failed, using local pack:", String(e));
    return { text: pickLocal(scene, ctx), source: "local" };
  } finally { clearTimeout(to); }
}

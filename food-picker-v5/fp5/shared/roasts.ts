// ─────────────────────────────────────────────────────────────────────────────
// 毒舌訊息包（本地備援）
// 有設定 AI API 時，伺服器會用 AI 即時生成；AI 失敗或沒設定時才用這裡的句子。
// 原則：嘴人可以，但不碰族群/外貌歧視，不開自殘或尋死的玩笑。
// ─────────────────────────────────────────────────────────────────────────────

export type RoastScene =
  | "welcome"
  | "mood_pick"
  | "mood_lock"
  | "budget_lock"
  | "unlock"
  | "pick"
  | "redraw"
  | "over_budget"
  | "wheel_spin"
  | "wheel_result"
  | "search_vague"
  | "search_empty"
  | "search_found"
  | "meal_saved"
  | "note_saved"
  | "reminder"
  | "latenight"
  | "location_denied"
  | "location_found"
  | "no_restaurants"
  | "leaderboard"
  | "poke_sent"
  | "poke_compose"
  | "login_fail"
  | "idle";

export interface RoastContext {
  name?: string;
  mood?: string;
  budget?: number;
  currency?: string;
  restaurant?: string;
  price?: number;
  item?: string;
  count?: number;
  rank?: number;
  saved?: number;
  meal?: string;
  place?: string;
  query?: string;
  hour?: number;
}

export const MOODS: { label: string; emoji: string }[] = [
  { label: "今天很窮", emoji: "🪙" },
  { label: "想吃垃圾食物", emoji: "🍟" },
  { label: "想報復社會", emoji: "😤" },
  { label: "今天很emo", emoji: "🌧️" },
  { label: "想吃到爽", emoji: "🤤" },
  { label: "剛領薪水", emoji: "💸" },
  { label: "分手了", emoji: "💔" },
  { label: "今天加班", emoji: "💻" },
  { label: "完全沒想法", emoji: "🫥" },
  { label: "隨便啦", emoji: "🙄" },
  { label: "懶得思考", emoji: "🦥" },
  { label: "一個人吃飯", emoji: "🧍" },
  { label: "跟朋友吵架", emoji: "🗯️" },
  { label: "考試沒過", emoji: "📉" },
  { label: "人生好累", emoji: "🫠" },
  { label: "今天失業了", emoji: "📦" },
];

const MOOD_ROASTS: Record<string, string[]> = {
  今天很窮: ["窮就窮，還要演心情？錢包比你誠實多了。", "窮成這樣還在挑，你的自尊比你的存款值錢。"],
  想吃垃圾食物: ["垃圾食物配垃圾作息，你很懂一致性。", "想吃垃圾？剛好跟你的人生選擇很搭。"],
  想報復社會: ["報復社會從多加一顆滷蛋開始，你好溫柔喔。", "你的報復方式是吃飽，社會表示：喔。"],
  今天很emo: ["emo 不會讓卡路里消失，但吃飽會讓你少 emo 一點。", "又 emo？你的情緒比天氣預報還不準。"],
  想吃到爽: ["想吃到爽，預算說不行，你的胃說好喔。", "吃到爽可以，明天量體重別哭。"],
  剛領薪水: ["剛領薪水就想揮霍？月底的你正在默默流淚。", "薪水到帳三秒就想花，你跟錢的感情比你的戀愛還短。"],
  分手了: ["愛情沒了，胃還在。去吃，吃完繼續單身。", "分手很痛，但餓肚子更痛，選一家吧。"],
  今天加班: ["社畜你好，老闆欠你一頓飯，但他不會請。", "加班還要自己想晚餐吃什麼，你的人生真的很完整。"],
  完全沒想法: ["沒想法？很好，系統最愛幫沒主見的人做決定。", "你沒想法這件事，系統一點都不意外。"],
  隨便啦: ["說隨便的人最難搞，你就是那個人。", "隨便？好，那系統就隨便嘴你。"],
  懶得思考: ["思考都懶？那你吃飯是靠什麼驅動的，本能嗎？", "懶到不想想，還好系統替你動腦。"],
  一個人吃飯: ["一個人吃飯，至少不用跟別人說「都可以」。", "孤單沒關係，菜單不會嫌棄你。"],
  跟朋友吵架: ["吵完架還有胃口，你心臟很大顆欸。", "跟朋友吵架？先吃飽，吵第二回合才有力。"],
  考試沒過: ["考試沒過，至少吃飯不用考試。", "分數不及格沒關係，這頓飯系統幫你及格。"],
  人生好累: ["累就先吃飯，人生的事吃飽再煩。", "人生很累，但你連晚餐都要系統決定，系統也很累。"],
  今天失業了: ["失業了？那更要吃好一點，下一份工作需要體力。", "沒工作還在挑餐廳，這份從容我很佩服。"],
};

function budgetRoasts(b: number | undefined): string[] {
  if (b === undefined || Number.isNaN(b)) return ["連預算都懶得填，你的懶惰很穩定。"];
  if (b <= 0) return ["零元？你是來乞討的嗎？", "你的預算跟你的計畫一樣，都是零。"];
  if (b < 60) return ["這點錢你是要吃空氣還是吃自己？", "這預算連超商御飯糰都在猶豫要不要理你。"];
  if (b < 120) return ["窮廢物預算，系統尊重但不認同。", "省成這樣，你的胃應該頒你一張感謝狀。"];
  if (b < 300) return ["中等預算配中等人生，完美。", "能吃飽就偷笑了，還想吃什麼好的？"];
  if (b < 600) return ["哇今天刮刮樂中獎喔？", "有點錢了不起啊？你還不是不知道吃什麼。"];
  return ["這預算夠吃米其林了，但你還在用這個 App，感人。", "有錢人也會選擇障礙，原來錢買不到主見。"];
}

const PACKS: Record<RoastScene, (c: RoastContext) => string[]> = {
  welcome: c => [
    `${c.name || "廢物"}，你又來了。今天也沒想法對吧？`,
    `歡迎回來 ${c.name || "你"}，系統已經準備好嘴你了。`,
  ],
  mood_pick: c => MOOD_ROASTS[c.mood || ""] || ["這心情系統沒見過，你很特別，特別麻煩。"],
  mood_lock: c => [
    `心情鎖定：${c.mood}。再改就是你沒主見。`,
    `好，${c.mood}，系統記住了，你賴不掉。`,
    ...(MOOD_ROASTS[c.mood || ""] || []),
  ],
  budget_lock: c => budgetRoasts(c.budget).map(s => `預算鎖定 ${c.budget}。${s}`),
  unlock: () => ["又反悔？你的決定跟你的戀愛一樣不穩定。", "解鎖了。系統就知道你撐不過三秒。", "改來改去，你是在玩系統還是系統在玩你？"],
  pick: c => [
    `就「${c.restaurant}」，${c.price ? `大約 ${c.price} 塊，` : ""}預算內，閉嘴去吃。`,
    `系統替你選了「${c.restaurant}」，你的意見不重要。`,
    `「${c.restaurant}」，命運決定了，敢不去就是廢物。`,
  ],
  redraw: c => [
    `第 ${c.count} 次重抽？你不是選擇障礙，你是選擇罷工。`,
    "再抽下去店都打烊了，你還在這邊轉。",
    "重抽可以，但你的人生沒有重抽鍵。",
    "系統都快被你抽到過熱了，你還不累？",
  ],
  over_budget: c => [
    `附近沒有 ${c.budget} 塊以內的店，你的錢包跟這城市不熟。`,
    "這預算在這裡只能聞香，系統幫不了你。",
  ],
  wheel_spin: () => ["轉吧，反正你也不會自己決定。", "命運之輪啟動，你的主見正式下線。"],
  wheel_result: c => [
    `轉到「${c.item}」，有意見嗎？沒有吧，去吃。`,
    `「${c.item}」。命運說的，不是我說的。`,
    `「${c.item}」，再轉一次就是你沒種。`,
  ],
  search_vague: () => ["說「隨便」是要系統搜什麼？搜你的主見嗎？", "沒想法還打字，浪費你的手指。"],
  search_empty: c => [
    `「${c.query}」？這附近沒有，就像你的品味一樣稀有。`,
    "查不到。你輸入的是什麼火星文？",
  ],
  search_found: c => [`找到 ${c.count} 間，你真難搞，${c.name || "廢物"}。`, `${c.count} 間給你挑，挑不出來就去轉盤。`],
  meal_saved: c => {
    const left = (c.budget ?? 0) - (c.price ?? 0);
    if (c.budget && left > 0) return [`記下了，省了 ${left} 塊。窮鬼排行榜在對你招手。`, `省 ${left}？摳成這樣，系統敬你是條漢子。`];
    if (c.budget && left < 0) return [`超支 ${-left} 塊。你的預算是拿來裝飾的嗎？`, `說好的預算呢？超支 ${-left}，嘴巴比錢包誠實。`];
    return ["記下了，這一餐的黑歷史已存檔。", "已紀錄。系統會一直記得你吃了什麼。"];
  },
  note_saved: () => ["心得收到，寫得跟美食評論家一樣廢。", "好啦，你的餐後感言系統看了，不予置評。"],
  reminder: c => [
    `${c.meal || "飯點"}到了，你還在滑手機？去吃飯。`,
    `${c.name || "喂"}，${c.meal || "吃飯時間"}了。餓死不會讓你比較有生產力。`,
    `${c.meal || "飯"}時間到。不吃飯是想省錢還是想省命？先吃。`,
    "胃在叫了，你聽不到嗎？打開 App，系統幫你選。",
  ],
  latenight: () => ["這時間還在找吃的？你的肝在罷工你知道嗎？", "深夜覓食，明天的黑眼圈會謝謝你。", "半夜吃東西，你不是餓，你是寂寞。"],
  location_denied: () => ["不給定位？那系統只好用想像力幫你找餐廳，你自己看著辦。", "連位置都不給，你是在躲債嗎？"],
  location_found: c => [`抓到你了，你在 ${c.place || "某個地方"}。附近 ${c.count ?? "一堆"} 間店，沒藉口了。`],
  no_restaurants: () => ["這附近一間店都沒有，你住深山嗎？", "掃描完畢：方圓之內只有你跟你的孤單。"],
  leaderboard: c => {
    if (c.rank === 1) return ["☝️ 榮登第一名窮鬼 😭 恭喜，你的摳門無人能敵。", "第一名窮鬼！你的錢包看到你都會哭。"];
    if (c.rank && c.rank <= 3) return [`第 ${c.rank} 名，窮得不夠徹底，再省一點。`];
    return ["排這麼後面？你是不是偷偷吃好料？", "省錢省輸朋友，連窮都窮輸人。"];
  },
  poke_sent: () => ["戳出去了，對方現在一定很想封鎖你。", "訊息送達，友情正在受損中。"],
  poke_compose: () => POKE_PRESETS,
  login_fail: () => ["密碼錯了。你連自己的密碼都記不住？", "帳號密碼不對，再試一次，別讓系統更看不起你。"],
  idle: c => [...budgetRoasts(c.budget), "還在發呆？鎖定心情跟預算，然後按下去。"],
};

export const POKE_PRESETS = [
  "我已經在吃了，啊你怎麼還在上課？",
  "我在吃好料，你在吃土嗎？",
  "下班了沒？我都吃第二碗了。",
  "你的胃在叫，我在這邊都聽到了。",
  "還不吃飯？是要修仙嗎？",
  "看看我吃什麼，羨慕嗎？羨慕就自己去吃。",
  "今天也在省錢喔？窮鬼榜第一名預定。",
  "出來吃飯，不要逼我一直戳你。",
];

export function pickLocal(scene: RoastScene, ctx: RoastContext = {}): string {
  const list = PACKS[scene]?.(ctx) || ["……系統無言了。"];
  let line = list[Math.floor(Math.random() * list.length)];
  const h = ctx.hour ?? new Date().getHours();
  if (scene !== "latenight" && h >= 0 && h < 5 && Math.random() < 0.35) {
    const late = PACKS.latenight(ctx);
    line = late[Math.floor(Math.random() * late.length)] + " " + line;
  }
  return line;
}

export const ROAST_SCENE_HINTS: Record<RoastScene, string> = {
  welcome: "使用者剛登入",
  mood_pick: "使用者剛點了一個心情",
  mood_lock: "使用者按下確定，鎖定了今天的心情",
  budget_lock: "使用者按下確定，鎖定了這餐的預算",
  unlock: "使用者反悔，解除了已鎖定的選擇",
  pick: "系統強制替使用者選了一家預算內的餐廳",
  redraw: "使用者不滿意，又重抽了",
  over_budget: "附近找不到預算內的餐廳",
  wheel_spin: "使用者開始轉轉盤",
  wheel_result: "轉盤停下來，指到了一個選項",
  search_vague: "使用者搜尋時打了「隨便」之類的話",
  search_empty: "使用者搜尋的食物附近找不到",
  search_found: "使用者搜尋到一些餐廳",
  meal_saved: "使用者確定吃這家並記錄了花費",
  note_saved: "使用者寫了餐後心得",
  reminder: "到飯點了，要提醒使用者去吃飯（推播通知用，請更短）",
  latenight: "使用者半夜在找東西吃",
  location_denied: "使用者拒絕提供定位",
  location_found: "系統剛抓到使用者的位置",
  no_restaurants: "附近完全沒有餐廳",
  leaderboard: "好友間的省錢窮鬼排行榜，第一名代表最窮最摳",
  poke_sent: "使用者剛戳了朋友",
  poke_compose: "幫使用者寫一句要傳給朋友的毒舌戳戳訊息（用第一人稱，例如：我已經在吃了，啊你怎麼還在上課？），可以炫耀自己在吃飯、嘲笑對方還沒吃或很窮",
  login_fail: "使用者登入失敗",
  idle: "使用者打開首頁還沒做任何事",
};

# 麥靠杯，你也配挑食？ v5 🍚😈

全程毒舌的 iOS 風格吃飯決策 App。前端 React + Tailwind + Framer Motion，後端 Express。

## 快速開始

```bash
pnpm install
cp .env.example .env        # 填金鑰（全部都可以先不填）
pnpm dev                    # http://localhost:3000
DEMO_PLACES=1 pnpm dev      # 沒網路時用假餐廳測試
pnpm build && pnpm start    # 正式版
```

> 定位、相機、推播都需要 **HTTPS**（localhost 除外）。部署到 Render / Railway / Fly.io 等有 HTTPS 的主機即可。

## 金鑰說明

| 變數 | 用途 | 沒填會怎樣 |
|---|---|---|
| `ANTHROPIC_API_KEY` 或 `OPENAI_API_KEY` | AI 依當下情境即時想毒舌句子（店名、金額、心情、重抽次數、時間） | 用內建毒舌訊息包，功能正常 |
| `GOOGLE_MAPS_API_KEY`（伺服器） | Google Places 抓附近餐廳＋真實價位、營業中、評分 | 改用 OpenStreetMap（免費，價位用店型估算） |
| `VITE_GOOGLE_MAPS_API_KEY`（前端） | 互動式 Google 地圖，每間店都有價格標記 | 顯示 Google 地圖內嵌畫面 |

AI 金鑰只放在伺服器，前端呼叫 `/api/roast`；AI 超時（6 秒）或失敗會自動退回本地訊息包。

## 在 iPhone 上用

**方式 A：網頁 App（不用上架）**
Safari 開網址 →「分享」→「加入主畫面」。會全螢幕執行，iOS 16.4 以上可收推播（飯點提醒、被戳通知）。

**方式 B：原生 iOS App（Capacitor，同一份程式）**
```bash
pnpm add @capacitor/core @capacitor/ios @capacitor/haptics && pnpm add -D @capacitor/cli
# .env 設定 VITE_API_BASE=https://你的伺服器
pnpm ios:init && pnpm ios:sync && pnpm ios:open   # 需要 Mac + Xcode
```
在 Xcode 的 Info.plist 加上 `NSLocationWhenInUseUsageDescription`、`NSCameraUsageDescription`、`NSContactsUsageDescription`。
裝了 `@capacitor/haptics` 後，觸覺回饋會自動改用原生。原生推播可再加 `@capacitor/push-notifications`。

## 功能一覽

- **帳號**：Email/ID＋密碼（scrypt 加密）、「記住我」90 天且有在用自動延長、支援 iPhone 密碼自動填入、登入防爆破
- **定位**：先跳同意說明 → 系統定位、持續追蹤，移動或出國自動更新地名與當地幣別；不用自己打地址
- **附近餐廳**：Google Places 分塊掃描（回滿 20 間就再細切），盡量抓完範圍內所有餐廳；可調 500m–3km
- **心情／預算**：每個決定都有「確定」鍵，按下有鎖頭扣下、震波、印章、彩帶、音效與觸覺；可「反悔」解鎖（會被嘴）
- **強制愛**：只從預算內、營業中的店選 **一家**，抽卡翻牌動畫（N/R/SR/SSR 依評分）
- **轉盤**：修正指針錯位（指針固定正上方，停點依實際角度計算，2 萬次測試 0 誤差）；跑馬燈、彈片、逐格音效、彩帶，可一鍵用附近預算內的店填滿
- **用餐紀錄**：確定後記錄日期時間、心情、店、餐點、花費、預算、省下多少；可依日期查詢、寫 140 字餐後心得
- **飯點毒舌提醒**：預設午餐 11:45、晚餐 18:00（可自訂，依使用者時區），兩小時內已吃過就不吵
- **好友**：好友碼 / @ID / 分享連結 /（可選）通訊錄比對（只傳雜湊）；可改好友暱稱
- **戳戳**：自拍或拍食物＋預設毒舌句或 AI 代寫，對方即時跳出提示＋推播
- **窮鬼排行榜**：今天 / 本週 / 本月，省下 = 預算 − 花費，第一名「☝️ 榮登第一名窮鬼 😭」

## 資料

原型使用 `data/db.json`（JSON 檔，寫入時先寫暫存檔再取代）與 `data/uploads/`。正式上線建議換 Postgres 或 Firestore，介面集中在 `server/db.ts`。

## 結構

```
server/  index.ts api.ts auth.ts db.ts places.ts roast.ts notify.ts
shared/  roasts.ts（毒舌訊息包＋AI 情境）types.ts
client/src/
  pages/       Auth Decide MapPage LogPage FriendsPage MePage
  components/  Wheel Gacha LockOverlay FxLayer RoastBar GMap MealSheet PlaceCard …
  lib/         api fx(音效/觸覺) roast push wheelMath util
```

import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { api } from "./api";
import { UPLOAD_DIR } from "./db";
import { startReminderLoop } from "./notify";
import { aiInfo } from "./roast";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === "production";

async function start() {
  const app = express();
  app.set("trust proxy", 1);
  const server = createServer(app);

  // Capacitor iOS App（capacitor://localhost）跨來源呼叫 API 用
  app.use((req, res, next) => {
    const o = req.headers.origin;
    const allow = (process.env.CORS_ORIGINS || "capacitor://localhost,ionic://localhost,http://localhost").split(",");
    if (o && allow.includes(o)) {
      res.setHeader("Access-Control-Allow-Origin", o);
      res.setHeader("Access-Control-Allow-Headers", "authorization,content-type");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
      if (req.method === "OPTIONS") return res.sendStatus(204);
    }
    next();
  });

  app.use("/api", api);
  app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "30d", immutable: true }));

  if (isProd) {
    const staticPath = path.resolve(__dirname, "public");
    app.use(express.static(staticPath, { setHeaders: (res, p) => { if (p.endsWith("sw.js")) res.setHeader("Cache-Control", "no-cache"); } }));
    app.get("*", (_req, res) => res.sendFile(path.join(staticPath, "index.html")));
  } else {
    const { createServer: createVite } = await import("vite");
    const vite = await createVite({ server: { middlewareMode: true, hmr: { server } }, appType: "spa", configFile: path.resolve(__dirname, "..", "vite.config.ts") });
    app.use(vite.middlewares);
  }

  startReminderLoop();
  const port = Number(process.env.PORT || 3000);
  server.listen(port, "0.0.0.0", () => {
    const ai = aiInfo();
    console.log(`🍚 毒舌吃飯系統 v5 → http://localhost:${port}/  (AI: ${ai.provider}${ai.model ? " / " + ai.model : ""})`);
  });
}

start().catch(e => { console.error(e); process.exit(1); });

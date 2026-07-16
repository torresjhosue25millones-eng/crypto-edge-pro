import express from "express";
import cors from "cors";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import path from "path";
import { readFileSync } from "fs";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env manually (lightweight, no dotenv dependency needed)
try {
  const env = readFileSync(path.join(__dirname, ".env"), "utf8");
  for (const line of env.split("\n")) {
    const [k, ...v] = line.split("=");
    if (k && v.length) process.env[k.trim()] = v.join("=").trim();
  }
} catch {}

const PORT = process.env.PORT || 8789;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || "";
const ACCESS_PASSWORD = process.env.ACCESS_PASSWORD || "";

const app = express();
app.use(cors());
app.use(express.json({ limit: "4mb" }));

// ── Auth ──────────────────────────────────────────────────────────────────────
app.post("/api/login", (req, res) => {
  const { password } = req.body || {};
  if (!password || password !== ACCESS_PASSWORD)
    return res.status(401).json({ ok: false, error: "Contraseña incorrecta" });
  res.json({ ok: true });
});

function requireAuth(req, res, next) {
  if (req.get("x-access-key") === ACCESS_PASSWORD) return next();
  res.status(401).json({ error: "No autorizado" });
}

// ── Anthropic helper ──────────────────────────────────────────────────────────
async function callAnthropic(prompt) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!r.ok) throw new Error(`Anthropic ${r.status}`);
  const data = await r.json();
  return data.content?.[0]?.text || "";
}

// ── AI endpoint ───────────────────────────────────────────────────────────────
app.post("/api/ai/analyze", requireAuth, async (req, res) => {
  try {
    const { prompt } = req.body || {};
    if (!prompt) return res.status(400).json({ error: "Falta el prompt" });
    const text = await callAnthropic(prompt);
    res.json({ text });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Error al contactar Anthropic" });
  }
});

// ── Static frontend ───────────────────────────────────────────────────────────
const clientDir = path.join(__dirname, "..", "client");
app.use(express.static(clientDir));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(clientDir, "index.html"));
});

app.listen(PORT, () => console.log(`CryptoEdge Pro escuchando en :${PORT}`));

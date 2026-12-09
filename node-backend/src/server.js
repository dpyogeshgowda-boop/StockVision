import axios from "axios";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { connectDB } from "./config/db.js";
import mongoRoutes from "./routes/mongoRoutes.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../.env") });

const app = express();
const PORT = Number(process.env.PORT) || 5001;
const PYTHON_API_URL = (
  process.env.PYTHON_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const extraOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        extraOrigins.includes(origin) ||
        /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/.test(origin) ||
        /^https:\/\/[a-zA-Z0-9-]+\.vercel\.app$/.test(origin)
      ) {
        callback(null, true);
      } else {
        callback(new Error(`Origin not allowed by CORS: ${origin}`));
      }
    },
    credentials: true,
  })
);

app.use(express.json());

// MongoDB Watchlist & Research Notes endpoints
app.use("/api", mongoRoutes);

// Gateway proxy to Python FastAPI AI & Market Analytics engine
const PYTHON_PATHS = [
  "/health",
  "/stocks",
  "/market-summary",
  "/market-data",
  "/technical-indicators",
  "/candlestick-analysis",
  "/market-analysis",
  "/lstm-prediction",
  "/garch-forecast",
  "/backtest",
  "/data-status",
  "/update-progress",
  "/update-data",
];

app.all(PYTHON_PATHS, async (req, res) => {
  try {
    const response = await axios({
      method: req.method,
      url: `${PYTHON_API_URL}${req.path}`,
      params: req.query,
      data: ["GET", "HEAD"].includes(req.method) ? undefined : req.body,
      timeout: 240000,
    });
    res.status(response.status).json(response.data);
  } catch (err) {
    if (err.response) {
      return res.status(err.response.status).json(err.response.data);
    }
    res.status(502).json({
      detail: `Python AI service unreachable at ${PYTHON_API_URL}: ${err.message}`,
    });
  }
});

app.get("/", (req, res) => {
  res.json({
    application: "StockVision Node.js + MongoDB Gateway",
    endpoints: {
      nodeHealth: "/api/health",
      watchlist: "/api/watchlist",
      notes: "/api/notes",
      pythonProxy: PYTHON_API_URL,
    },
  });
});

async function start() {
  app.listen(PORT, () => {
    console.log(`[Node.js] Express server listening on http://127.0.0.1:${PORT}`);
    console.log(`[Gateway] Forwarding AI & market routes to ${PYTHON_API_URL}`);
  });
  await connectDB();
}

start();

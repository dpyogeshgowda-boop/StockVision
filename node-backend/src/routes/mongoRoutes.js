import express from "express";
import { getDbStatus } from "../config/db.js";
import { AnalysisNote } from "../models/AnalysisNote.js";
import { WatchlistItem } from "../models/WatchlistItem.js";

const router = express.Router();

function requireDb(res) {
  const status = getDbStatus();
  if (!status.connected) {
    res.status(503).json({
      detail:
        "MongoDB is not connected. Start your local MongoDB service or set MONGODB_URI in node-backend/.env.",
      db: status,
    });
    return false;
  }
  return true;
}

router.get("/health", (req, res) => {
  res.json({
    service: "StockVision Node.js + MongoDB Backend",
    status: "Healthy",
    pythonGateway: process.env.PYTHON_API_URL || "http://127.0.0.1:8000",
    mongodb: getDbStatus(),
  });
});

// ---------------------------
// WATCHLIST CRUD (MongoDB)
// ---------------------------

router.get("/watchlist", async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const items = await WatchlistItem.find().sort({ createdAt: -1 }).lean();
    res.json({ items });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

router.post("/watchlist", async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const { symbol, name, targetPrice, note } = req.body || {};
    if (!symbol || !name) {
      return res.status(400).json({ detail: "symbol and name are required." });
    }

    const parsedTarget =
      targetPrice === "" || targetPrice == null ? null : Number(targetPrice);

    const item = await WatchlistItem.findOneAndUpdate(
      { symbol: String(symbol).trim().toUpperCase() },
      {
        symbol: String(symbol).trim().toUpperCase(),
        name: String(name).trim(),
        targetPrice: Number.isFinite(parsedTarget) ? parsedTarget : null,
        note: note ? String(note).trim() : "",
      },
      { new: true, upsert: true, runValidators: true }
    );

    res.status(201).json({ item });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

router.delete("/watchlist/:symbol", async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const symbol = String(req.params.symbol || "").trim().toUpperCase();
    const deleted = await WatchlistItem.findOneAndDelete({ symbol });
    if (!deleted) {
      return res.status(404).json({ detail: `${symbol} was not in your watchlist.` });
    }
    res.json({ removed: symbol });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// ---------------------------
// RESEARCH NOTES CRUD (MongoDB)
// ---------------------------

router.get("/notes", async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const filter = req.query.symbol
      ? { symbol: String(req.query.symbol).trim().toUpperCase() }
      : {};
    const notes = await AnalysisNote.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ notes });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

router.post("/notes", async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const { symbol, title, sentiment, summary, priceAtNote } = req.body || {};
    if (!symbol || !title || !summary) {
      return res
        .status(400)
        .json({ detail: "symbol, title, and summary are required." });
    }

    const parsedPrice =
      priceAtNote === "" || priceAtNote == null ? null : Number(priceAtNote);

    const created = await AnalysisNote.create({
      symbol: String(symbol).trim().toUpperCase(),
      title: String(title).trim(),
      sentiment: ["Bullish", "Bearish", "Neutral"].includes(sentiment)
        ? sentiment
        : "Neutral",
      summary: String(summary).trim(),
      priceAtNote: Number.isFinite(parsedPrice) ? parsedPrice : null,
    });

    res.status(201).json({ note: created });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

router.delete("/notes/:id", async (req, res) => {
  if (!requireDb(res)) return;
  try {
    const deleted = await AnalysisNote.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ detail: "Note not found." });
    }
    res.json({ deletedId: req.params.id });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

export default router;

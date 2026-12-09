import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  BookmarkCheck,
  BrainCircuit,
  ChartCandlestick,
  ChartNoAxesCombined,
  CheckCircle2,
  Database,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  createResearchNote,
  deleteResearchNote,
  fetchAvailableStocks,
  fetchBacktestResult,
  fetchDataStatus,
  fetchGarchForecast,
  fetchLstmPrediction,
  fetchMarketBundle,
  fetchNodeHealth,
  fetchResearchNotes,
  fetchUpdateProgress,
  fetchWatchlist,
  NODE_API_BASE_URL,
  removeWatchlistItem,
  saveWatchlistItem,
  triggerMarketDataSync,
} from "./services/api";
import "./App.css";

const QUICK_WATCHLIST = [
  "NIFTY50",
  "RELIANCE",
  "TCS",
  "HDFCBANK",
  "INFY",
  "ICICIBANK",
  "SBIN",
  "ITC",
];

const PERIOD_OPTIONS = [
  { key: "1M", label: "1M", days: 30 },
  { key: "6M", label: "6M", days: 180 },
  { key: "1Y", label: "1Y", days: 365 },
  { key: "5Y", label: "5Y", days: 1825 },
];

const CANDLE_RANGES = [
  { key: "1M", label: "1M (22d)", count: 22 },
  { key: "3M", label: "3M (60d)", count: 60 },
  { key: "6M", label: "6M (120d)", count: 120 },
];

const SECTIONS = [
  { name: "Dashboard", id: "dashboard", icon: LayoutDashboard },
  { name: "Market Trends", id: "market-trends", icon: TrendingUp },
  { name: "Technical Analysis", id: "technical-analysis", icon: ChartNoAxesCombined },
  { name: "Candlestick Analysis", id: "candlestick-analysis", icon: ChartCandlestick },
  { name: "AI Market Insights", id: "ai-market-insights", icon: Sparkles },
  { name: "AI Prediction", id: "ai-prediction", icon: BrainCircuit },
  { name: "Volatility Analysis", id: "volatility-analysis", icon: Activity },
  { name: "Backtesting", id: "backtesting", icon: ShieldCheck },
  { name: "Watchlist & Notes", id: "watchlist-notes", icon: BookmarkCheck },
];

function formatPrice(value) {
  if (value == null || !Number.isFinite(Number(value))) {
    return "--";
  }
  return `₹${Number(value).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function GlassChartTooltip({ active, payload, label, isPercent = false, isCurrency = true }) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="custom-tooltip">
      <div className="custom-tooltip-date">{label}</div>
      {payload.map((entry) => {
        const val = entry.value;
        const formatted =
          val == null || !Number.isFinite(Number(val))
            ? "--"
            : isPercent
              ? `${Number(val).toFixed(2)}%`
              : isCurrency
                ? formatPrice(val)
                : Number(val).toFixed(2);
        return (
          <div className="custom-tooltip-row" key={entry.dataKey || entry.name}>
            <span style={{ color: entry.color || "#94a3b8" }}>{entry.name}</span>
            <span className="custom-tooltip-value">{formatted}</span>
          </div>
        );
      })}
    </div>
  );
}

function CandlestickShape(props) {
  const { x = 0, y = 0, width = 8, height = 0, payload } = props;
  if (!payload || payload.open == null || payload.close == null) return null;

  const { open, high, low, close, pattern } = payload;
  const isBullish = close >= open;
  const color = isBullish ? "#4ade80" : "#fb7185";
  const span = Math.max(high - low, 1e-6);
  const absHeight = Math.abs(height);
  const topY = height >= 0 ? y : y + height;

  const priceToY = (price) => topY + ((high - price) / span) * absHeight;
  const openY = priceToY(open);
  const closeY = priceToY(close);
  const bodyTop = Math.min(openY, closeY);
  const bodyHeight = Math.max(Math.abs(closeY - openY), 2);
  const candleWidth = Math.max(Math.min(width * 0.68, 14), 3);
  const bodyX = x + (width - candleWidth) / 2;
  const wickX = x + width / 2;

  return (
    <g>
      <line
        x1={wickX}
        y1={topY}
        x2={wickX}
        y2={topY + absHeight}
        stroke={color}
        strokeWidth={1.5}
      />
      <rect
        x={bodyX}
        y={bodyTop}
        width={candleWidth}
        height={bodyHeight}
        rx={1.5}
        fill={isBullish ? "rgba(74, 222, 128, 0.85)" : "rgba(251, 113, 133, 0.88)"}
        stroke={pattern ? "#38bdf8" : color}
        strokeWidth={pattern ? 1.5 : 0.8}
      />
      {pattern && (
        <circle cx={wickX} cy={Math.max(topY - 6, 4)} r={3} fill="#38bdf8" />
      )}
    </g>
  );
}

function GlassCandlestickTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  const pct = d.open > 0 ? ((d.close - d.open) / d.open) * 100 : 0;
  const isBull = d.close >= d.open;

  return (
    <div className="custom-tooltip">
      <div className="custom-tooltip-date">
        {d.date} ·{" "}
        <span style={{ color: isBull ? "#4ade80" : "#fb7185", fontWeight: 700 }}>
          {isBull ? "Bullish" : "Bearish"} ({pct >= 0 ? "+" : ""}
          {pct.toFixed(2)}%)
        </span>
      </div>
      <div className="custom-tooltip-row">
        <span style={{ color: "#94a3b8" }}>Open</span>
        <span className="custom-tooltip-value">{formatPrice(d.open)}</span>
      </div>
      <div className="custom-tooltip-row">
        <span style={{ color: "#4ade80" }}>High</span>
        <span className="custom-tooltip-value">{formatPrice(d.high)}</span>
      </div>
      <div className="custom-tooltip-row">
        <span style={{ color: "#fb7185" }}>Low</span>
        <span className="custom-tooltip-value">{formatPrice(d.low)}</span>
      </div>
      <div className="custom-tooltip-row">
        <span style={{ color: "#38bdf8" }}>Close</span>
        <span className="custom-tooltip-value">{formatPrice(d.close)}</span>
      </div>
      {d.pattern && (
        <div className="custom-tooltip-row" style={{ marginTop: 6 }}>
          <span style={{ color: "#facc15" }}>Pattern</span>
          <span className="custom-tooltip-value" style={{ color: "#facc15" }}>
            {d.pattern}
          </span>
        </div>
      )}
    </div>
  );
}

function App() {
  const [stocks, setStocks] = useState([]);
  const [selectedStock, setSelectedStock] = useState("NIFTY50");

  const [summary, setSummary] = useState(null);
  const [marketData, setMarketData] = useState([]);
  const [technicalData, setTechnicalData] = useState([]);
  const [marketAnalysis, setMarketAnalysis] = useState(null);
  const [candlestickData, setCandlestickData] = useState(null);
  const [candleRange, setCandleRange] = useState("3M");

  const [lstmResult, setLstmResult] = useState(null);
  const [predictionLoading, setPredictionLoading] = useState(false);
  const [predictionError, setPredictionError] = useState("");

  const [garchResult, setGarchResult] = useState(null);
  const [garchLoading, setGarchLoading] = useState(false);
  const [garchError, setGarchError] = useState("");

  const [backtestResult, setBacktestResult] = useState(null);
  const [backtestLoading, setBacktestLoading] = useState(false);
  const [backtestError, setBacktestError] = useState("");

  const [loading, setLoading] = useState(true);
  const [backendReady, setBackendReady] = useState(false);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);

  const [dataStatus, setDataStatus] = useState(null);
  const [syncProgress, setSyncProgress] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const [period, setPeriod] = useState("1Y");
  const [activeSection, setActiveSection] = useState("Dashboard");

  const [showSMA20, setShowSMA20] = useState(true);
  const [showSMA50, setShowSMA50] = useState(true);
  const [showBollinger, setShowBollinger] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Node.js + MongoDB Watchlist & Research Notes states
  const [nodeStatus, setNodeStatus] = useState(null);
  const [watchlist, setWatchlist] = useState([]);
  const [researchNotes, setResearchNotes] = useState([]);
  const [mongoError, setMongoError] = useState("");
  const [mongoBusy, setMongoBusy] = useState(false);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteSentiment, setNoteSentiment] = useState("Bullish");
  const [noteSummary, setNoteSummary] = useState("");
  const [targetPriceInput, setTargetPriceInput] = useState("");

  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const wasUpdatingRef = useRef(false);

  const loadStocks = useCallback(async () => {
    const fetchList = async () => {
      const data = await fetchAvailableStocks();
      setStocks(data.stocks || []);
      setConnected(true);
      setBackendReady(true);
    };

    try {
      setError("");
      try {
        await fetchList();
      } catch (firstErr) {
        if (!firstErr.response || firstErr.response.status >= 500) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          await fetchList();
        } else {
          throw firstErr;
        }
      }
    } catch (err) {
      console.error("Stock List Error:", err);
      setError(
        "Unable to reach the StockVision backend (if hosted on Render free tier, wait ~30s and click Retry)."
      );
      setConnected(false);
      setBackendReady(false);
      setLoading(false);
    }
  }, []);

  const loadDataStatus = useCallback(async () => {
    try {
      setStatusLoading(true);
      const status = await fetchDataStatus();
      setDataStatus(status);
      if (status?.update_progress) {
        setSyncProgress(status.update_progress);
      }
    } catch (err) {
      console.error("Data Status Error:", err);
      setDataStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadMarketData = useCallback(
    async (symbol = selectedStock) => {
      const attemptFetch = async () => {
        const bundle = await fetchMarketBundle(symbol);
        setSummary(bundle.summary);
        setMarketData(bundle.marketData);
        setTechnicalData(bundle.technicalData);
        setMarketAnalysis(bundle.analysis);
        setCandlestickData(bundle.candlesticks || null);
        setLstmResult(null);
        setPredictionError("");
        setGarchResult(null);
        setGarchError("");
        setBacktestResult(null);
        setBacktestError("");
        setConnected(true);
      };

      try {
        setLoading(true);
        setAnalysisLoading(true);
        setAnalysisError("");
        setError("");

        try {
          await attemptFetch();
        } catch (firstErr) {
          // Retry once automatically if the cloud backend is waking up
          if (!firstErr.response || firstErr.response.status >= 500) {
            await new Promise((resolve) => setTimeout(resolve, 2500));
            await attemptFetch();
          } else {
            throw firstErr;
          }
        }
      } catch (err) {
        console.error("Stock API Error:", err);
        const detail =
          err.response?.data?.detail ||
          (err.code === "ECONNABORTED"
            ? "Backend request timed out while waking up. Click Retry."
            : "Unable to retrieve stock information.");
        setError(detail);
        setSummary(null);
        setMarketData([]);
        setTechnicalData([]);
        setMarketAnalysis(null);
        setCandlestickData(null);
        setAnalysisError(detail);
        setConnected(false);
      } finally {
        setLoading(false);
        setAnalysisLoading(false);
      }
    },
    [selectedStock]
  );

  const handleManualSync = async () => {
    try {
      setStatusLoading(true);
      const res = await triggerMarketDataSync(true);
      if (res?.progress) {
        setSyncProgress(res.progress);
      }
    } catch (err) {
      console.error("Manual Sync Error:", err);
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    loadStocks();
    loadDataStatus();
  }, [loadStocks, loadDataStatus]);

  const loadMongoWorkspace = useCallback(async () => {
    if (!NODE_API_BASE_URL) return;
    try {
      const health = await fetchNodeHealth();
      setNodeStatus(health);
      if (health?.mongodb?.connected) {
        const [wlRes, notesRes] = await Promise.all([
          fetchWatchlist(),
          fetchResearchNotes(),
        ]);
        setWatchlist(wlRes.items || []);
        setResearchNotes(notesRes.notes || []);
        setMongoError("");
      } else {
        setMongoError(
          health?.mongodb?.error ||
            "MongoDB is disconnected. Start MongoDB service or check node-backend/.env."
        );
      }
    } catch {
      setNodeStatus(null);
    }
  }, []);

  useEffect(() => {
    loadMongoWorkspace();
  }, [loadMongoWorkspace]);

  useEffect(() => {
    if (backendReady && selectedStock) {
      loadMarketData(selectedStock);
    }
  }, [backendReady, selectedStock, loadMarketData]);

  // Poll live sync progress while an automatic/manual update is running,
  // then reload the active stock automatically once finished.
  useEffect(() => {
    const isUpdating = Boolean(syncProgress?.is_updating);
    if (!isUpdating) {
      if (wasUpdatingRef.current) {
        wasUpdatingRef.current = false;
        loadDataStatus();
        loadMarketData(selectedStock);
      }
      return undefined;
    }

    wasUpdatingRef.current = true;
    const timer = setInterval(async () => {
      try {
        const progress = await fetchUpdateProgress();
        setSyncProgress(progress);
      } catch {
        // Ignore transient poll errors
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [syncProgress?.is_updating, loadDataStatus, loadMarketData, selectedStock]);

  // Close search/notifications popovers on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const generateLstmPrediction = async () => {
    try {
      setPredictionLoading(true);
      setPredictionError("");
      setLstmResult(null);

      if (selectedStock === "NIFTY50") {
        throw new Error(
          "Select an individual company to generate LSTM predictions."
        );
      }

      const data = await fetchLstmPrediction(selectedStock);
      setLstmResult(data);
    } catch (err) {
      console.error("LSTM Prediction Error:", err);
      setPredictionError(
        err.response?.data?.detail ||
          err.message ||
          "Unable to generate prediction."
      );
    } finally {
      setPredictionLoading(false);
    }
  };

  const generateGarchForecast = async () => {
    try {
      setGarchLoading(true);
      setGarchError("");
      setGarchResult(null);

      if (selectedStock === "NIFTY50") {
        throw new Error(
          "Select an individual company to generate a GARCH forecast."
        );
      }

      const data = await fetchGarchForecast(selectedStock);
      setGarchResult(data);
    } catch (err) {
      console.error("GARCH Forecast Error:", err);
      setGarchError(
        err.response?.data?.detail ||
          err.message ||
          "Unable to generate the GARCH volatility forecast."
      );
    } finally {
      setGarchLoading(false);
    }
  };

  const generateBacktest = async () => {
    try {
      setBacktestLoading(true);
      setBacktestError("");
      setBacktestResult(null);

      const data = await fetchBacktestResult(selectedStock);
      setBacktestResult(data);
    } catch (err) {
      console.error("Backtesting Error:", err);
      setBacktestError(
        err.response?.data?.detail ||
          err.message ||
          "Unable to perform backtesting."
      );
    } finally {
      setBacktestLoading(false);
    }
  };

  const isCurrentWatchlisted = useMemo(
    () => watchlist.some((item) => item.symbol === selectedStock),
    [watchlist, selectedStock]
  );

  const handleToggleWatchlist = async () => {
    if (!NODE_API_BASE_URL) return;
    try {
      setMongoBusy(true);
      setMongoError("");
      if (isCurrentWatchlisted) {
        await removeWatchlistItem(selectedStock);
      } else {
        await saveWatchlistItem({
          symbol: selectedStock,
          name: selectedCompany?.name || selectedStock,
          targetPrice: targetPriceInput ? Number(targetPriceInput) : null,
        });
      }
      const wlRes = await fetchWatchlist();
      setWatchlist(wlRes.items || []);
    } catch (err) {
      setMongoError(
        err.response?.data?.detail ||
          "Could not update MongoDB watchlist. Ensure Node.js & MongoDB are running."
      );
    } finally {
      setMongoBusy(false);
    }
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteSummary.trim()) return;
    try {
      setMongoBusy(true);
      setMongoError("");
      await createResearchNote({
        symbol: selectedStock,
        title: noteTitle.trim(),
        sentiment: noteSentiment,
        summary: noteSummary.trim(),
        priceAtNote: latestPrice ?? null,
      });
      setNoteTitle("");
      setNoteSummary("");
      const notesRes = await fetchResearchNotes();
      setResearchNotes(notesRes.notes || []);
    } catch (err) {
      setMongoError(
        err.response?.data?.detail ||
          "Could not save research note to MongoDB."
      );
    } finally {
      setMongoBusy(false);
    }
  };

  const handleDeleteNote = async (id) => {
    try {
      setMongoBusy(true);
      await deleteResearchNote(id);
      setResearchNotes((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      setMongoError(
        err.response?.data?.detail || "Could not delete note from MongoDB."
      );
    } finally {
      setMongoBusy(false);
    }
  };

  const displayData = useMemo(() => {
    if (!marketData.length) return [];
    const activePeriod = PERIOD_OPTIONS.find((item) => item.key === period);
    const sliced = marketData.slice(-(activePeriod?.days || 365));

    const indicatorMap = new Map(
      technicalData.map((item) => [item.Date, item])
    );

    return sliced.map((item) => {
      const indicators = indicatorMap.get(item.Date) || {};
      return {
        date: item.Date,
        Close: item.Close,
        SMA_20: indicators.SMA_20,
        SMA_50: indicators.SMA_50,
        RSI_14: indicators.RSI_14,
        Upper_Band: indicators.Upper_Band,
        Lower_Band: indicators.Lower_Band,
      };
    });
  }, [marketData, technicalData, period]);

  const filteredStocks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return stocks.slice(0, 12);
    return stocks
      .filter(
        (s) =>
          s.symbol.toLowerCase().includes(query) ||
          s.name.toLowerCase().includes(query)
      )
      .slice(0, 14);
  }, [stocks, searchQuery]);

  const quickTickers = useMemo(() => {
    if (!stocks.length) return QUICK_WATCHLIST;
    const availableSymbols = new Set(stocks.map((s) => s.symbol));
    return QUICK_WATCHLIST.filter((sym) => availableSymbols.has(sym));
  }, [stocks]);

  const latestPrice = summary?.latest_close;
  const previousPrice =
    marketData.length > 1 ? marketData[marketData.length - 2]?.Close : null;
  const priceChange =
    latestPrice != null && previousPrice != null
      ? latestPrice - previousPrice
      : null;
  const priceChangePercent =
    priceChange != null && previousPrice
      ? (priceChange / previousPrice) * 100
      : null;

  const selectedCompany = stocks.find((stock) => stock.symbol === selectedStock);

  const predictedChangePercent = lstmResult?.latest_actual_price
    ? ((lstmResult.predicted_next_price - lstmResult.latest_actual_price) /
        lstmResult.latest_actual_price) *
      100
    : null;

  const isSyncing = Boolean(syncProgress?.is_updating);
  const syncPercent =
    syncProgress?.total > 0
      ? Math.round((syncProgress.processed / syncProgress.total) * 100)
      : 0;

  const navigateTo = (section) => {
    setActiveSection(section.name);
    const target = document.getElementById(section.id);
    target?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="app-shell">
      <div className="ambient-backdrop" aria-hidden="true" />

      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-badge">
            <Activity size={22} />
          </div>
          <div className="logo-text">
            <h2>StockVision</h2>
            <span>Quant Analytics</span>
          </div>
        </div>

        <p className="menu-label">Workspace</p>

        <nav className="sidebar-nav">
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <button
                key={section.name}
                type="button"
                className={`nav-item ${
                  activeSection === section.name ? "active" : ""
                }`}
                onClick={() => navigateTo(section)}
              >
                <Icon size={18} />
                <span>{section.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="auto-boot-badge">
            <CheckCircle2 size={16} color="#4ade80" />
            <span>Auto-Sync on Boot</span>
          </div>
          <p className="auto-boot-sub">
            {isSyncing
              ? `Updating ${syncProgress?.current_symbol || "market"} (${syncPercent}%)`
              : dataStatus?.last_updated
                ? `Last synced: ${dataStatus.last_updated}`
                : "Automatic market refresh ready"}
          </p>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main-content" id="dashboard">
        {/* TOPBAR */}
        <header className="topbar">
          <div className="topbar-title">
            <h1>Market Overview</h1>
            <p>
              NIFTY 50 Trend, Technical Signals, LSTM Price &amp; GARCH Volatility Forecaster
            </p>
          </div>

          <div className="top-actions">
            <div className="search-box" ref={searchRef}>
              <div className="search-input-wrap">
                <Search size={16} />
                <input
                  type="text"
                  value={searchQuery}
                  placeholder="Search NIFTY 50 stocks..."
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                />
              </div>

              {searchOpen && (
                <div className="search-dropdown">
                  {filteredStocks.length > 0 ? (
                    filteredStocks.map((stock) => (
                      <button
                        key={stock.symbol}
                        type="button"
                        className="search-option"
                        onClick={() => {
                          setSelectedStock(stock.symbol);
                          setSearchQuery("");
                          setSearchOpen(false);
                        }}
                      >
                        <span>{stock.name}</span>
                        <span className="search-option-symbol">{stock.symbol}</span>
                      </button>
                    ))
                  ) : (
                    <div style={{ padding: "10px 12px", fontSize: "12.5px", color: "#94a3b8" }}>
                      No matching company found
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={{ position: "relative" }} ref={notifRef}>
              <button
                type="button"
                className="icon-btn"
                title="System Auto-Sync Status"
                onClick={() => setNotifOpen((prev) => !prev)}
              >
                <Bell size={18} />
                <span className="notif-dot" />
              </button>

              {notifOpen && (
                <div className="notif-popover">
                  <h4>Automatic System Sync</h4>
                  <p>
                    <strong>Status:</strong>{" "}
                    {isSyncing
                      ? `Syncing ${syncProgress?.current_symbol} (${syncProgress?.processed}/${syncProgress?.total})`
                      : "Up to date"}
                  </p>
                  <p>
                    <strong>Datasets:</strong> {dataStatus?.total_files ?? "--"} NIFTY 50 stocks + Index
                  </p>
                  <p>
                    <strong>Last Updated:</strong> {dataStatus?.last_updated || "Pending"}
                  </p>
                  <p>
                    <strong>Startup Trigger:</strong> Active on Windows logon &amp; backend boot
                  </p>
                </div>
              )}
            </div>

            <div className="profile-avatar" title="StockVision Workspace">
              Y
            </div>
          </div>
        </header>

        {/* QUICK WATCHLIST CHIPS */}
        <div className="watchlist-strip">
          <span className="watchlist-label">Quick Switch</span>
          {quickTickers.map((symbol) => (
            <button
              key={symbol}
              type="button"
              className={`ticker-chip ${selectedStock === symbol ? "active" : ""}`}
              onClick={() => setSelectedStock(symbol)}
            >
              <span>{symbol}</span>
            </button>
          ))}
        </div>

        {/* ERROR BANNER */}
        {error && (
          <div className="error-box">
            <AlertCircle size={20} />
            <span>{error}</span>
            <button
              type="button"
              onClick={() => {
                if (!backendReady) {
                  loadStocks();
                  loadDataStatus();
                } else {
                  loadMarketData();
                }
              }}
            >
              Retry
            </button>
          </div>
        )}

        {/* COMPANY SELECTOR & LIVE SYNC PANEL */}
        <section className="control-panel">
          <div className="glass-panel">
            <div className="panel-eyebrow">
              <span>Select Company / Index</span>
              <span className="connection-pill">
                <span
                  className={`status-dot ${connected ? "online" : "offline"}`}
                />
                {loading
                  ? "Loading..."
                  : connected
                    ? "Backend Live"
                    : "Disconnected"}
              </span>
            </div>

            <div className="company-select-row">
              <select
                className="styled-select"
                value={selectedStock}
                onChange={(e) => setSelectedStock(e.target.value)}
              >
                {stocks.map((stock) => (
                  <option key={stock.symbol} value={stock.symbol}>
                    {stock.name} ({stock.symbol})
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="icon-btn"
                title="Reload current stock"
                onClick={() => loadMarketData()}
                disabled={loading}
              >
                <RefreshCw size={17} className={loading ? "spin" : ""} />
              </button>

              {NODE_API_BASE_URL && (
                <button
                  type="button"
                  className={`watchlist-save-btn ${isCurrentWatchlisted ? "saved" : ""}`}
                  onClick={handleToggleWatchlist}
                  disabled={mongoBusy || !nodeStatus?.mongodb?.connected}
                  title="Save to MongoDB Watchlist"
                >
                  {isCurrentWatchlisted ? (
                    <BookmarkCheck size={15} />
                  ) : (
                    <Bookmark size={15} />
                  )}
                  <span>{isCurrentWatchlisted ? "Saved" : "Watchlist"}</span>
                </button>
              )}
            </div>
          </div>

          <div className="glass-panel">
            <div className="panel-eyebrow">
              <span>Automatic Market Data Sync</span>
              <span style={{ color: "#4ade80", fontWeight: 600 }}>
                {isSyncing ? "Syncing Now" : "On-Boot Active"}
              </span>
            </div>

            <div className="sync-panel-body">
              <div className="sync-meta">
                <strong>
                  {isSyncing
                    ? `Updating ${syncProgress?.current_symbol || "..."} (${syncProgress?.processed}/${syncProgress?.total})`
                    : `${dataStatus?.total_files ?? 50} Company Datasets + NIFTY 50`}
                </strong>
                <p>
                  {statusLoading && !isSyncing
                    ? "Checking dataset timestamps..."
                    : dataStatus?.last_updated
                      ? `Last synced: ${dataStatus.last_updated} · Latest candle: ${summary?.latest_date || "--"}`
                      : "Waiting for backend status..."}
                </p>
              </div>

              <div className="sync-actions">
                <button
                  type="button"
                  className="sync-btn"
                  onClick={handleManualSync}
                  disabled={isSyncing || statusLoading}
                >
                  <RefreshCw size={15} className={isSyncing ? "spin" : ""} />
                  <span>{isSyncing ? `${syncPercent}%` : "Sync Now"}</span>
                </button>
              </div>
            </div>

            {isSyncing && (
              <div className="sync-progress-track">
                <div
                  className="sync-progress-fill"
                  style={{ width: `${Math.max(6, syncPercent)}%` }}
                />
              </div>
            )}
          </div>
        </section>

        {/* KPI STAT CARDS */}
        <section className="stats-grid">
          <div className="stat-card">
            <div className="stat-card-top">
              <p>Latest Stock Price</p>
              <div className="stat-icon">
                <TrendingUp size={17} />
              </div>
            </div>
            <h2>{loading ? "Loading..." : formatPrice(latestPrice)}</h2>
            <span>{selectedCompany?.name || selectedStock}</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-top">
              <p>Daily Price Change</p>
              <div
                className="stat-icon"
                style={{
                  color: priceChange >= 0 ? "#4ade80" : "#fb7185",
                  background:
                    priceChange >= 0
                      ? "rgba(74, 222, 128, 0.14)"
                      : "rgba(251, 113, 133, 0.14)",
                }}
              >
                {priceChange >= 0 ? (
                  <ArrowUpRight size={18} />
                ) : (
                  <ArrowDownRight size={18} />
                )}
              </div>
            </div>
            <h2
              style={{
                color:
                  priceChange == null
                    ? "#38bdf8"
                    : priceChange >= 0
                      ? "#4ade80"
                      : "#fb7185",
              }}
            >
              {priceChangePercent == null
                ? "--"
                : `${priceChangePercent >= 0 ? "+" : ""}${priceChangePercent.toFixed(2)}%`}
            </h2>
            <span>
              {priceChange == null
                ? "Compared with previous close"
                : `${priceChange >= 0 ? "+" : ""}${formatPrice(priceChange)} vs prev close`}
            </span>
          </div>

          <div className="stat-card">
            <div className="stat-card-top">
              <p>Volatility &amp; AI Models</p>
              <div
                className="stat-icon"
                style={{
                  color: "#c084fc",
                  background: "rgba(192, 132, 252, 0.14)",
                }}
              >
                <Activity size={17} />
              </div>
            </div>
            <h2 style={{ color: "#e2e8f0" }}>LSTM + GARCH</h2>
            <span>Trend &amp; conditional risk engines</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-top">
              <p>Historical Records</p>
              <div
                className="stat-icon"
                style={{
                  color: "#facc15",
                  background: "rgba(250, 204, 21, 0.14)",
                }}
              >
                <Database size={17} />
              </div>
            </div>
            <h2>{summary?.total_records?.toLocaleString("en-IN") ?? "--"}</h2>
            <span>
              {summary?.oldest_date && summary?.latest_date
                ? `${summary.oldest_date} → ${summary.latest_date}`
                : "Historical observations"}
            </span>
          </div>
        </section>

        {/* MARKET TRENDS */}
        <section className="chart-section" id="market-trends">
          <div className="section-heading">
            <div>
              <h2>Market Analytics</h2>
              <p>
                {selectedCompany?.name || selectedStock} Historical Price
                Movements &amp; Overlays
              </p>
            </div>

            <div className="period-pills">
              {PERIOD_OPTIONS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`period-pill ${period === item.key ? "active" : ""}`}
                  onClick={() => setPeriod(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="chart-controls">
            <button
              type="button"
              className={`indicator-chip ${showSMA20 ? "active" : ""}`}
              onClick={() => setShowSMA20((prev) => !prev)}
            >
              <span
                className="indicator-swatch"
                style={{ background: "#facc15" }}
              />
              SMA 20
            </button>

            <button
              type="button"
              className={`indicator-chip ${showSMA50 ? "active" : ""}`}
              onClick={() => setShowSMA50((prev) => !prev)}
            >
              <span
                className="indicator-swatch"
                style={{ background: "#c084fc" }}
              />
              SMA 50
            </button>

            <button
              type="button"
              className={`indicator-chip ${showBollinger ? "active" : ""}`}
              onClick={() => setShowBollinger((prev) => !prev)}
            >
              <span
                className="indicator-swatch"
                style={{ background: "#4ade80" }}
              />
              Bollinger Bands
            </button>
          </div>

          {loading ? (
            <div className="loading-box">Loading historical stock data...</div>
          ) : displayData.length > 0 ? (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={displayData}>
                  <defs>
                    <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.12)"
                  />
                  <XAxis
                    dataKey="date"
                    stroke="#64748b"
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    minTickGap={38}
                  />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    domain={["auto", "auto"]}
                    tickFormatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`}
                  />
                  <Tooltip content={<GlassChartTooltip />} />
                  <Legend />

                  <Area
                    type="monotone"
                    dataKey="Close"
                    stroke="#38bdf8"
                    strokeWidth={2.2}
                    fill="url(#priceAreaGrad)"
                    name="Closing Price"
                    connectNulls
                  />

                  {showSMA20 && (
                    <Line
                      type="monotone"
                      dataKey="SMA_20"
                      stroke="#facc15"
                      dot={false}
                      strokeWidth={1.6}
                      name="SMA 20"
                      connectNulls
                    />
                  )}

                  {showSMA50 && (
                    <Line
                      type="monotone"
                      dataKey="SMA_50"
                      stroke="#c084fc"
                      dot={false}
                      strokeWidth={1.6}
                      name="SMA 50"
                      connectNulls
                    />
                  )}

                  {showBollinger && (
                    <>
                      <Line
                        type="monotone"
                        dataKey="Upper_Band"
                        stroke="#4ade80"
                        strokeDasharray="5 5"
                        dot={false}
                        strokeWidth={1.4}
                        name="Upper Band"
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="Lower_Band"
                        stroke="#fb7185"
                        strokeDasharray="5 5"
                        dot={false}
                        strokeWidth={1.4}
                        name="Lower Band"
                        connectNulls
                      />
                    </>
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="loading-box">No market data available.</div>
          )}
        </section>

        {/* TECHNICAL ANALYSIS */}
        <section className="chart-section" id="technical-analysis">
          <div className="section-heading">
            <div>
              <h2>Technical Analysis</h2>
              <p>14-Day Relative Strength Index (RSI)</p>
            </div>
            <span className="model-tag">Overbought 70 · Oversold 30</span>
          </div>

          {!loading && displayData.length > 0 ? (
            <div style={{ width: "100%", height: 280, marginTop: 18 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={displayData}>
                  <defs>
                    <linearGradient id="rsiGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.12)"
                  />
                  <XAxis
                    dataKey="date"
                    stroke="#64748b"
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    minTickGap={38}
                  />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#64748b"
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                  />
                  <Tooltip content={<GlassChartTooltip isCurrency={false} />} />
                  <Legend />
                  <ReferenceLine
                    y={70}
                    stroke="#fb7185"
                    strokeDasharray="4 4"
                    label={{ value: "70", fill: "#fb7185", fontSize: 11 }}
                  />
                  <ReferenceLine
                    y={30}
                    stroke="#4ade80"
                    strokeDasharray="4 4"
                    label={{ value: "30", fill: "#4ade80", fontSize: 11 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="RSI_14"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#rsiGrad)"
                    connectNulls
                    name="RSI 14"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="loading-box">Waiting for RSI data...</div>
          )}

          <p className="indicator-note">
            RSI above 70 may indicate overbought conditions; RSI below 30 may
            indicate oversold conditions.
          </p>
        </section>

        {/* CANDLESTICK ANALYSIS */}
        <section className="chart-section" id="candlestick-analysis">
          <div className="section-heading">
            <div>
              <h2>Candlestick Analysis</h2>
              <p>
                OHLC price action, candle anatomy &amp; pattern detection for{" "}
                {candlestickData?.company ||
                  selectedCompany?.name ||
                  selectedStock}
              </p>
            </div>

            <div className="period-pills">
              {CANDLE_RANGES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`period-pill ${
                    candleRange === item.key ? "active" : ""
                  }`}
                  onClick={() => setCandleRange(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="loading-box">Loading OHLC candlestick data...</div>
          ) : candlestickData?.candles?.length > 0 ? (
            <>
              <div className="stats-grid" style={{ marginTop: 18 }}>
                <div className="stat-card">
                  <p>Latest Candle</p>
                  <h2
                    style={{
                      color:
                        candlestickData.latest_candle?.candle_type === "Bullish"
                          ? "#4ade80"
                          : "#fb7185",
                    }}
                  >
                    {candlestickData.latest_candle?.candle_type || "--"}
                  </h2>
                  <span>
                    Intraday:{" "}
                    {candlestickData.latest_candle?.intraday_change_percent >= 0
                      ? "+"
                      : ""}
                    {candlestickData.latest_candle?.intraday_change_percent ?? 0}%
                  </span>
                </div>

                <div className="stat-card">
                  <p>Body-to-Range Ratio</p>
                  <h2>
                    {candlestickData.latest_candle?.body_percent ?? "--"}%
                  </h2>
                  <span>
                    Range:{" "}
                    {formatPrice(candlestickData.latest_candle?.total_range)}
                  </span>
                </div>

                <div className="stat-card">
                  <p>20-Day Candle Breadth</p>
                  <h2>
                    {candlestickData.summary?.bullish_sessions_20d ?? 0} Bull /{" "}
                    {candlestickData.summary?.bearish_sessions_20d ?? 0} Bear
                  </h2>
                  <span>
                    Avg daily swing:{" "}
                    {candlestickData.summary?.avg_daily_range_percent ?? "--"}%
                  </span>
                </div>

                <div className="stat-card">
                  <p>Price Action Bias</p>
                  <h2 style={{ fontSize: "19px" }}>
                    {candlestickData.summary?.overall_bias || "--"}
                  </h2>
                  <span>
                    {candlestickData.summary?.latest_pattern
                      ? `Latest: ${candlestickData.summary.latest_pattern.pattern} (${candlestickData.summary.latest_pattern.date})`
                      : `${candlestickData.summary?.patterns_found ?? 0} patterns detected`}
                  </span>
                </div>
              </div>

              <div className="chart-container" style={{ marginTop: 22 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={candlestickData.candles.slice(
                      -(
                        CANDLE_RANGES.find((r) => r.key === candleRange)
                          ?.count || 60
                      )
                    )}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(148, 163, 184, 0.12)"
                    />
                    <XAxis
                      dataKey="date"
                      stroke="#64748b"
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
                      minTickGap={28}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
                      domain={["dataMin", "dataMax"]}
                      padding={{ top: 18, bottom: 18 }}
                      tickFormatter={(v) =>
                        `₹${Number(v).toLocaleString("en-IN")}`
                      }
                    />
                    <Tooltip
                      content={<GlassCandlestickTooltip />}
                      cursor={{ fill: "rgba(56, 189, 248, 0.08)" }}
                    />
                    <Bar
                      dataKey="wickRange"
                      name="OHLC Candle"
                      shape={<CandlestickShape />}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              {candlestickData.latest_candle && (
                <div className="anatomy-bar">
                  <div className="anatomy-chip">
                    <span>Open:</span>
                    <strong>
                      {formatPrice(candlestickData.latest_candle.open)}
                    </strong>
                  </div>
                  <div className="anatomy-chip">
                    <span>High:</span>
                    <strong style={{ color: "#4ade80" }}>
                      {formatPrice(candlestickData.latest_candle.high)}
                    </strong>
                  </div>
                  <div className="anatomy-chip">
                    <span>Low:</span>
                    <strong style={{ color: "#fb7185" }}>
                      {formatPrice(candlestickData.latest_candle.low)}
                    </strong>
                  </div>
                  <div className="anatomy-chip">
                    <span>Close:</span>
                    <strong style={{ color: "#38bdf8" }}>
                      {formatPrice(candlestickData.latest_candle.close)}
                    </strong>
                  </div>
                  <div className="anatomy-chip">
                    <span>Upper Wick:</span>
                    <strong>
                      {formatPrice(candlestickData.latest_candle.upper_wick)}
                    </strong>
                  </div>
                  <div className="anatomy-chip">
                    <span>Lower Wick:</span>
                    <strong>
                      {formatPrice(candlestickData.latest_candle.lower_wick)}
                    </strong>
                  </div>
                </div>
              )}

              {candlestickData.detected_patterns?.length > 0 && (
                <>
                  <h3 style={{ marginTop: 22, marginBottom: 4 }}>
                    Recent Candlestick Patterns
                  </h3>
                  <p style={{ margin: 0, fontSize: "13px", color: "#94a3b8" }}>
                    Blue dots on the chart highlight detected pattern sessions
                  </p>
                  <div className="candle-patterns-grid">
                    {candlestickData.detected_patterns
                      .slice(0, 6)
                      .map((item) => (
                        <div
                          className="pattern-card"
                          key={`${item.date}-${item.pattern}`}
                        >
                          <div className="pattern-card-head">
                            <span className="pattern-name">{item.pattern}</span>
                            <span
                              className={`signal-pill ${(item.signal || "neutral").toLowerCase()}`}
                            >
                              {item.signal}
                            </span>
                          </div>
                          <span className="pattern-date">
                            {item.date} · {item.strength} signal
                          </span>
                          <p>{item.description}</p>
                        </div>
                      ))}
                  </div>
                </>
              )}

              <small className="disclaimer-note">
                {candlestickData.disclaimer}
              </small>
            </>
          ) : (
            <div className="loading-box">
              Candlestick OHLC data is not available for this selection.
            </div>
          )}
        </section>

        {/* AI MARKET INSIGHTS */}
        <section className="chart-section" id="ai-market-insights">
          <div className="section-heading">
            <div>
              <h2>AI Market Insights</h2>
              <p>
                Technical-indicator synthesis for{" "}
                {marketAnalysis?.company ||
                  selectedCompany?.name ||
                  selectedStock}
              </p>
            </div>
            {analysisLoading && (
              <span className="model-tag">Analysing indicators...</span>
            )}
          </div>

          {analysisError && (
            <div className="error-box">
              <AlertCircle size={18} />
              <span>{analysisError}</span>
              <button
                type="button"
                onClick={() => loadMarketData(selectedStock)}
              >
                Retry
              </button>
            </div>
          )}

          {!analysisError && !marketAnalysis && (
            <div className="loading-box">
              {loading || analysisLoading
                ? "Generating market insights..."
                : "Market analysis is not available yet."}
            </div>
          )}

          {marketAnalysis && (
            <>
              <div className="stats-grid">
                <div className="stat-card">
                  <p>Market Trend</p>
                  <h2
                    style={{
                      color:
                        marketAnalysis.market_trend === "Bullish"
                          ? "#4ade80"
                          : marketAnalysis.market_trend === "Bearish"
                            ? "#fb7185"
                            : "#facc15",
                    }}
                  >
                    {marketAnalysis.market_trend || "--"}
                  </h2>
                  <span>{marketAnalysis.latest_date || ""}</span>
                </div>

                <div className="stat-card">
                  <p>RSI Status</p>
                  <h2>
                    {marketAnalysis.technical_indicators?.RSI_status || "--"}
                  </h2>
                  <span>
                    RSI 14:{" "}
                    {marketAnalysis.technical_indicators?.RSI_14 != null
                      ? Number(
                          marketAnalysis.technical_indicators.RSI_14
                        ).toFixed(2)
                      : "--"}
                  </span>
                </div>

                <div className="stat-card">
                  <p>Bollinger Band Position</p>
                  <h2 style={{ fontSize: "19px" }}>
                    {marketAnalysis.technical_indicators?.bollinger_status ||
                      "--"}
                  </h2>
                  <span>Based on latest closing price</span>
                </div>

                <div className="stat-card">
                  <p>Latest Closing Price</p>
                  <h2>{formatPrice(marketAnalysis.latest_price)}</h2>
                  <span>{marketAnalysis.symbol}</span>
                </div>
              </div>

              <div className="insights-narrative-grid">
                <div className="insight-tile">
                  <h4>Trend Analysis</h4>
                  <p>
                    {marketAnalysis.trend_description ||
                      "No trend description is available."}
                  </p>
                </div>

                <div className="insight-tile">
                  <h4>RSI Interpretation</h4>
                  <p>
                    {marketAnalysis.technical_indicators?.RSI_description ||
                      "RSI interpretation is not available."}
                  </p>
                </div>

                <div className="insight-tile">
                  <h4>Bollinger Band Analysis</h4>
                  <p>
                    {marketAnalysis.technical_indicators
                      ?.bollinger_description ||
                      "Bollinger Band interpretation is not available."}
                  </p>
                </div>

                <div className="insight-tile">
                  <h4>Overall Interpretation</h4>
                  <p>
                    {marketAnalysis.overall_interpretation ||
                      "No overall interpretation is available."}
                  </p>
                </div>
              </div>

              <small className="disclaimer-note">
                {marketAnalysis.disclaimer ||
                  "This analysis uses historical technical indicators. It is not a guaranteed prediction or investment recommendation."}
              </small>
            </>
          )}
        </section>

        {/* AI PREDICTION & GARCH VOLATILITY */}
        <section className="bottom-grid" id="ai-prediction">
          {/* LSTM PREDICTION CARD */}
          <div className="analysis-card">
            <div className="card-header-row">
              <div className="card-title-group">
                <div className="card-icon-pill">
                  <BrainCircuit size={22} />
                </div>
                <div>
                  <h3>LSTM Price Prediction</h3>
                  <p style={{ margin: "4px 0 0" }}>
                    Multivariate deep learning model forecasting the next
                    trading day's closing price.
                  </p>
                </div>
              </div>
              <span className="model-tag">TensorFlow Sequential LSTM</span>
            </div>

            <button
              type="button"
              className="predict-button"
              onClick={generateLstmPrediction}
              disabled={predictionLoading || selectedStock === "NIFTY50"}
            >
              {predictionLoading
                ? "Training LSTM Neural Network..."
                : "Generate LSTM Price Prediction"}
            </button>

            {selectedStock === "NIFTY50" && (
              <p className="coming-soon">
                Select an individual company above (e.g., TCS or RELIANCE) to
                run LSTM predictions.
              </p>
            )}

            {predictionLoading && (
              <p className="coming-soon">
                TensorFlow is training on historical sequences. Please wait...
              </p>
            )}

            {predictionError && (
              <p style={{ color: "#fb7185", marginTop: "12px" }}>
                {predictionError}
              </p>
            )}

            {lstmResult && (
              <div className="prediction-results">
                <div className="section-heading">
                  <h3>Prediction Results · {lstmResult.symbol}</h3>
                  {lstmResult.cache_status && (
                    <span className="model-tag">{lstmResult.cache_status}</span>
                  )}
                </div>

                <div className="stats-grid">
                  <div className="stat-card">
                    <p>Latest Closing Price</p>
                    <h2>{formatPrice(lstmResult.latest_actual_price)}</h2>
                  </div>
                  <div className="stat-card">
                    <p>Predicted Next Close</p>
                    <h2 style={{ color: "#38bdf8" }}>
                      {formatPrice(lstmResult.predicted_next_price)}
                    </h2>
                  </div>
                  <div className="stat-card">
                    <p>Expected Price Change</p>
                    <h2
                      style={{
                        color:
                          Number(
                            lstmResult.expected_change_percent ??
                              predictedChangePercent
                          ) >= 0
                            ? "#4ade80"
                            : "#fb7185",
                      }}
                    >
                      {Number(
                        lstmResult.expected_change_percent ??
                          predictedChangePercent
                      ).toFixed(2)}
                      %
                    </h2>
                  </div>
                  <div className="stat-card">
                    <p>Directional Accuracy</p>
                    <h2>
                      {Number(
                        lstmResult.directional_accuracy_percent ?? 0
                      ).toFixed(2)}
                      %
                    </h2>
                  </div>
                </div>

                <h3 style={{ marginTop: "24px" }}>
                  Actual vs Predicted Historical Prices
                </h3>
                <p style={{ fontSize: "13px", marginTop: "4px" }}>
                  LSTM evaluation on held-out historical test records
                </p>

                {Array.isArray(lstmResult.evaluation_data) &&
                lstmResult.evaluation_data.length > 0 ? (
                  <div style={{ width: "100%", height: 340, marginTop: "14px" }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={lstmResult.evaluation_data}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="rgba(148, 163, 184, 0.12)"
                        />
                        <XAxis
                          dataKey="date"
                          stroke="#64748b"
                          tick={{ fontSize: 11, fill: "#94a3b8" }}
                          minTickGap={35}
                        />
                        <YAxis
                          stroke="#64748b"
                          tick={{ fontSize: 11, fill: "#94a3b8" }}
                          domain={["auto", "auto"]}
                          tickFormatter={(value) =>
                            `₹${Number(value).toLocaleString("en-IN")}`
                          }
                        />
                        <Tooltip content={<GlassChartTooltip />} />
                        <Legend />
                        <Line
                          type="monotone"
                          dataKey="actual_price"
                          name="Actual Price"
                          stroke="#38bdf8"
                          strokeWidth={2}
                          dot={false}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="predicted_price"
                          name="LSTM Predicted Price"
                          stroke="#facc15"
                          strokeWidth={2}
                          dot={false}
                          connectNulls
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="coming-soon">
                    Historical evaluation chart is not available.
                  </p>
                )}

                <h3 style={{ marginTop: "24px" }}>Model Evaluation Metrics</h3>
                <div className="stats-grid">
                  <div className="stat-card">
                    <p>MAE</p>
                    <h2>{formatPrice(lstmResult.mae)}</h2>
                    <span>Mean Absolute Error</span>
                  </div>
                  <div className="stat-card">
                    <p>RMSE</p>
                    <h2>{formatPrice(lstmResult.rmse)}</h2>
                    <span>Root Mean Squared Error</span>
                  </div>
                  <div className="stat-card">
                    <p>MAPE</p>
                    <h2>{Number(lstmResult.mape ?? 0).toFixed(2)}%</h2>
                    <span>Mean Absolute Percentage Error</span>
                  </div>
                  <div className="stat-card">
                    <p>Training / Testing Split</p>
                    <h2>
                      {lstmResult.training_records} / {lstmResult.testing_records}
                    </h2>
                    <span>Epochs completed: {lstmResult.epochs_completed}</span>
                  </div>
                </div>

                {lstmResult.model_information && (
                  <div className="model-info-box">
                    <h4 style={{ margin: "0 0 10px", color: "#38bdf8" }}>
                      Model Architecture Details
                    </h4>
                    <p style={{ margin: "4px 0" }}>
                      Model:{" "}
                      <strong>
                        {lstmResult.model_information.model || "LSTM"}
                      </strong>{" "}
                      · Approach:{" "}
                      {lstmResult.model_information.approach || "Deep Learning"}
                    </p>
                    <p style={{ margin: "4px 0" }}>
                      Sequence length:{" "}
                      {lstmResult.model_information.sequence_length ?? 60}{" "}
                      trading days · Split:{" "}
                      {lstmResult.model_information.training_split ||
                        "80% training / 20% testing"}
                    </p>
                  </div>
                )}

                <small className="disclaimer-note">
                  The next-day prediction is an experimental deep learning
                  estimate based on historical patterns, not investment advice.
                </small>
              </div>
            )}
          </div>

          {/* GARCH VOLATILITY CARD */}
          <div className="analysis-card" id="volatility-analysis">
            <div className="card-header-row">
              <div className="card-title-group">
                <div className="card-icon-pill">
                  <Activity size={22} />
                </div>
                <div>
                  <h3>GARCH Volatility Forecast</h3>
                  <p style={{ margin: "4px 0 0" }}>
                    GARCH(1,1) conditional heteroskedasticity model estimating
                    short-term return volatility and risk.
                  </p>
                </div>
              </div>
              <span className="model-tag">5-Day Risk Horizon</span>
            </div>

            <button
              type="button"
              className="predict-button"
              onClick={generateGarchForecast}
              disabled={garchLoading || selectedStock === "NIFTY50"}
            >
              {garchLoading
                ? "Calculating Conditional Volatility..."
                : "Generate Volatility Forecast"}
            </button>

            {selectedStock === "NIFTY50" && (
              <p className="coming-soon">
                Select an individual company above to generate a GARCH forecast.
              </p>
            )}

            {garchLoading && (
              <p className="coming-soon">
                Fitting the GARCH(1,1) model. Please wait...
              </p>
            )}

            {garchError && (
              <p style={{ color: "#fb7185", marginTop: "12px" }}>
                {garchError}
              </p>
            )}

            {garchResult && (
              <div className="prediction-results">
                <div className="section-heading">
                  <h3>
                    Volatility Results · {garchResult.symbol} ({garchResult.model})
                  </h3>
                  <span
                    className="model-tag"
                    style={{
                      color:
                        garchResult.risk_level === "High"
                          ? "#fb7185"
                          : garchResult.risk_level === "Moderate"
                            ? "#facc15"
                            : "#4ade80",
                      borderColor:
                        garchResult.risk_level === "High"
                          ? "rgba(251, 113, 133, 0.35)"
                          : garchResult.risk_level === "Moderate"
                            ? "rgba(250, 204, 21, 0.35)"
                            : "rgba(74, 222, 128, 0.35)",
                    }}
                  >
                    Risk Level: {garchResult.risk_level}
                  </span>
                </div>

                <div className="prediction-value-grid">
                  <div className="prediction-value">
                    <span>Latest Closing Price</span>
                    <h2>{formatPrice(garchResult.latest_actual_price)}</h2>
                  </div>

                  <div className="prediction-value">
                    <span>Latest Daily Volatility</span>
                    <h2>
                      {Number(garchResult.latest_daily_volatility).toFixed(4)}%
                    </h2>
                  </div>

                  <div className="prediction-value">
                    <span>Annualized Forecast Volatility</span>
                    <h2 style={{ color: "#38bdf8" }}>
                      {Number(
                        garchResult.annualized_forecast_volatility
                      ).toFixed(2)}
                      %
                    </h2>
                  </div>
                </div>

                <p style={{ margin: "6px 0", fontSize: "13px" }}>
                  Horizon: {garchResult.forecast_horizon} · Training records:{" "}
                  {garchResult.training_records}
                </p>

                <h4 style={{ marginTop: "18px", marginBottom: "8px" }}>
                  Five-Day Daily Volatility Forecast
                </h4>

                <div style={{ width: "100%", height: 230, marginTop: 10 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={(garchResult.forecast_daily_volatility || []).map(
                        (value, index) => ({
                          day: `Day ${index + 1}`,
                          volatility: value,
                        })
                      )}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(148, 163, 184, 0.12)"
                      />
                      <XAxis dataKey="day" stroke="#94a3b8" />
                      <YAxis
                        stroke="#94a3b8"
                        unit="%"
                        domain={["auto", "auto"]}
                      />
                      <Tooltip
                        content={
                          <GlassChartTooltip isPercent isCurrency={false} />
                        }
                      />
                      <Line
                        type="monotone"
                        dataKey="volatility"
                        name="Forecast Daily Volatility"
                        stroke="#38bdf8"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: "#38bdf8" }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <small className="disclaimer-note">
                  Volatility estimates return dispersion rather than price
                  direction. Risk classifications are illustrative thresholds.
                </small>
              </div>
            )}
          </div>
        </section>

        {/* BACKTESTING MODULE */}
        <section className="chart-section" id="backtesting">
          <div className="section-heading">
            <div>
              <h2>Strategy Backtesting</h2>
              <p>
                Evaluate historical SMA 20 / SMA 50 crossover performance for{" "}
                {selectedCompany?.name || selectedStock}
              </p>
            </div>
            <span className="model-tag">₹1,00,000 Simulated Capital</span>
          </div>

          <div
            className="analysis-card"
            style={{ marginTop: "18px", background: "rgba(7, 13, 25, 0.55)" }}
          >
            <div className="card-header-row">
              <div className="card-title-group">
                <div className="card-icon-pill">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3>SMA 20 / SMA 50 Crossover Strategy</h3>
                  <p style={{ margin: "4px 0 0" }}>
                    Compares trend-following moving average crossovers against
                    passive Buy &amp; Hold with next-day execution.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="predict-button"
              onClick={generateBacktest}
              disabled={backtestLoading || loading}
            >
              {backtestLoading
                ? "Running Historical Backtest..."
                : "Run Strategy Backtest"}
            </button>

            {backtestLoading && (
              <p className="coming-soon">
                Evaluating historical equity curve and risk metrics...
              </p>
            )}

            {backtestError && (
              <p style={{ color: "#fb7185", marginTop: "12px" }}>
                {backtestError}
              </p>
            )}

            {backtestResult && (
              <div className="prediction-results">
                <div className="section-heading">
                  <h3>
                    Backtesting Results · {backtestResult.company}
                  </h3>
                  <span className="model-tag">
                    {backtestResult.backtest_period.start_date} →{" "}
                    {backtestResult.backtest_period.end_date}
                  </span>
                </div>

                <div className="stats-grid">
                  <div className="stat-card">
                    <p>Strategy Return</p>
                    <h2
                      style={{
                        color:
                          backtestResult.performance.strategy_return_percent >= 0
                            ? "#4ade80"
                            : "#fb7185",
                      }}
                    >
                      {backtestResult.performance.strategy_return_percent}%
                    </h2>
                  </div>

                  <div className="stat-card">
                    <p>Buy &amp; Hold Return</p>
                    <h2
                      style={{
                        color:
                          backtestResult.performance
                            .buy_and_hold_return_percent >= 0
                            ? "#38bdf8"
                            : "#fb7185",
                      }}
                    >
                      {backtestResult.performance.buy_and_hold_return_percent}%
                    </h2>
                  </div>

                  <div className="stat-card">
                    <p>Sharpe Ratio</p>
                    <h2>{backtestResult.performance.sharpe_ratio}</h2>
                  </div>

                  <div className="stat-card">
                    <p>Maximum Drawdown</p>
                    <h2 style={{ color: "#fb7185" }}>
                      {backtestResult.performance.maximum_drawdown_percent}%
                    </h2>
                  </div>

                  <div className="stat-card">
                    <p>Annualized Volatility</p>
                    <h2>
                      {backtestResult.performance.annualized_volatility_percent}%
                    </h2>
                  </div>

                  <div className="stat-card">
                    <p>Win Rate</p>
                    <h2>{backtestResult.performance.win_rate_percent}%</h2>
                  </div>
                </div>

                <h3 style={{ marginTop: "24px" }}>
                  Strategy vs Buy &amp; Hold Equity Curve
                </h3>

                <div style={{ width: "100%", height: 340, marginTop: "12px" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={backtestResult.equity_curve}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(148, 163, 184, 0.12)"
                      />
                      <XAxis
                        dataKey="date"
                        stroke="#64748b"
                        tick={{ fontSize: 11, fill: "#94a3b8" }}
                        minTickGap={35}
                      />
                      <YAxis
                        stroke="#64748b"
                        tick={{ fontSize: 11, fill: "#94a3b8" }}
                        domain={["auto", "auto"]}
                        tickFormatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`}
                      />
                      <Tooltip content={<GlassChartTooltip />} />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="strategy_value"
                        name="SMA Strategy"
                        stroke="#38bdf8"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="buy_hold_value"
                        name="Buy & Hold"
                        stroke="#facc15"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <p style={{ marginTop: "14px", fontSize: "13px" }}>
                  Position changes:{" "}
                  <strong>
                    {backtestResult.performance.total_position_changes}
                  </strong>{" "}
                  · Historical records:{" "}
                  <strong>{backtestResult.total_records}</strong>
                </p>

                <small className="disclaimer-note">
                  {backtestResult.disclaimer}
                </small>
              </div>
            )}
          </div>
        </section>

        {/* NODE.JS + MONGODB WATCHLIST & RESEARCH JOURNAL */}
        {NODE_API_BASE_URL && (
          <section className="chart-section" id="watchlist-notes">
            <div className="section-heading">
              <div>
                <h2>Watchlist &amp; Research Notes</h2>
                <p>
                  Persisted in MongoDB via the Node.js Express backend (
                  <code>{NODE_API_BASE_URL}</code>)
                </p>
              </div>
              <span
                className="model-tag"
                style={{
                  color: nodeStatus?.mongodb?.connected ? "#4ade80" : "#fb7185",
                  borderColor: nodeStatus?.mongodb?.connected
                    ? "rgba(74, 222, 128, 0.35)"
                    : "rgba(251, 113, 133, 0.35)",
                }}
              >
                {nodeStatus?.mongodb?.connected
                  ? `MongoDB Connected (${nodeStatus.mongodb.database})`
                  : nodeStatus
                    ? "MongoDB Disconnected"
                    : "Node.js Backend Offline"}
              </span>
            </div>

            {mongoError && (
              <div className="error-box" style={{ marginTop: 14 }}>
                <AlertCircle size={18} />
                <span>{mongoError}</span>
                <button type="button" onClick={loadMongoWorkspace}>
                  Reconnect
                </button>
              </div>
            )}

            <div className="mongo-split-grid">
              {/* Saved Watchlist Panel */}
              <div className="mongo-panel">
                <div className="section-heading">
                  <h3>Saved Watchlist ({watchlist.length})</h3>
                </div>

                <div className="mongo-input-row" style={{ marginTop: 10 }}>
                  <input
                    type="number"
                    step="0.01"
                    className="mongo-input"
                    placeholder={`Target ₹ for ${selectedStock} (optional)`}
                    value={targetPriceInput}
                    onChange={(e) => setTargetPriceInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className={`watchlist-save-btn ${isCurrentWatchlisted ? "saved" : ""}`}
                    onClick={handleToggleWatchlist}
                    disabled={mongoBusy || !nodeStatus?.mongodb?.connected}
                  >
                    {isCurrentWatchlisted ? (
                      <BookmarkCheck size={15} />
                    ) : (
                      <Bookmark size={15} />
                    )}
                    <span>{isCurrentWatchlisted ? "Remove" : "Add Stock"}</span>
                  </button>
                </div>

                <div className="mongo-list">
                  {watchlist.length === 0 ? (
                    <p style={{ fontSize: "13px", color: "#94a3b8" }}>
                      No companies saved in MongoDB yet. Select a stock and click
                      Add Stock.
                    </p>
                  ) : (
                    watchlist.map((item) => (
                      <div className="mongo-item-card" key={item._id || item.symbol}>
                        <div
                          style={{ cursor: "pointer", flex: 1 }}
                          onClick={() => setSelectedStock(item.symbol)}
                        >
                          <strong style={{ color: "#38bdf8", fontSize: "14px" }}>
                            {item.symbol}
                          </strong>
                          <span
                            style={{
                              display: "block",
                              fontSize: "12.5px",
                              color: "#cbd5e1",
                            }}
                          >
                            {item.name}
                          </span>
                          {item.targetPrice != null && (
                            <span
                              style={{
                                display: "block",
                                fontSize: "11.5px",
                                color: "#4ade80",
                                marginTop: 3,
                              }}
                            >
                              Target: {formatPrice(item.targetPrice)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="mongo-delete-btn"
                          onClick={async () => {
                            await removeWatchlistItem(item.symbol);
                            const wlRes = await fetchWatchlist();
                            setWatchlist(wlRes.items || []);
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Research Notes Panel */}
              <div className="mongo-panel">
                <h3>Research Notes ({researchNotes.length})</h3>
                <form className="mongo-form" onSubmit={handleSaveNote}>
                  <div className="mongo-input-row">
                    <input
                      type="text"
                      className="mongo-input"
                      placeholder={`Note title for ${selectedStock}...`}
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      required
                    />
                    <select
                      className="styled-select"
                      value={noteSentiment}
                      onChange={(e) => setNoteSentiment(e.target.value)}
                    >
                      <option value="Bullish">Bullish</option>
                      <option value="Neutral">Neutral</option>
                      <option value="Bearish">Bearish</option>
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    className="mongo-textarea"
                    placeholder="Record technical, candlestick, or LSTM/GARCH observations..."
                    value={noteSummary}
                    onChange={(e) => setNoteSummary(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    className="sync-btn"
                    disabled={mongoBusy || !nodeStatus?.mongodb?.connected}
                  >
                    Save Note to MongoDB
                  </button>
                </form>

                <div className="mongo-list">
                  {researchNotes.length === 0 ? (
                    <p style={{ fontSize: "13px", color: "#94a3b8" }}>
                      No research notes saved yet.
                    </p>
                  ) : (
                    researchNotes.map((note) => (
                      <div className="mongo-item-card" key={note._id}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <strong style={{ color: "#f8fafc", fontSize: "13.5px" }}>
                              {note.title}
                            </strong>
                            <span
                              className={`signal-pill ${(note.sentiment || "neutral").toLowerCase()}`}
                            >
                              {note.sentiment}
                            </span>
                          </div>
                          <span
                            style={{
                              display: "block",
                              fontSize: "11.5px",
                              color: "#38bdf8",
                              marginTop: 2,
                            }}
                          >
                            {note.symbol}
                            {note.priceAtNote != null
                              ? ` · Captured at ${formatPrice(note.priceAtNote)}`
                              : ""}
                          </span>
                          <p style={{ margin: "6px 0 0", fontSize: "12.5px" }}>
                            {note.summary}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="mongo-delete-btn"
                          title="Delete note"
                          onClick={() => handleDeleteNote(note._id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        <footer>
          StockVision · AI-Powered Financial Analytics &amp; Automated Market Sync
        </footer>
      </main>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav className="mobile-nav" aria-label="Mobile sections">
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <button
              key={section.id}
              type="button"
              className={`mobile-nav-btn ${
                activeSection === section.name ? "active" : ""
              }`}
              onClick={() => navigateTo(section)}
            >
              <Icon size={15} />
              <span>{section.name.split(" ")[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;

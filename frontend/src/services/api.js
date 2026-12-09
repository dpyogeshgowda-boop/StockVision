import axios from "axios";

const detectApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.trim().replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const platform = window.Capacitor?.getPlatform?.();
    if (platform === "android") {
      return "http://10.0.2.2:8000";
    }
  }
  return "http://127.0.0.1:8000";
};

const detectNodeApiBaseUrl = () => {
  if (import.meta.env.VITE_NODE_API_URL) {
    return import.meta.env.VITE_NODE_API_URL.trim().replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://127.0.0.1:5001";
    }
  }
  return "";
};

export const API_BASE_URL = detectApiBaseUrl();
export const NODE_API_BASE_URL = detectNodeApiBaseUrl();

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 65000,
});

const nodeClient = axios.create({
  baseURL: NODE_API_BASE_URL || API_BASE_URL,
  timeout: 15000,
});

export const fetchAvailableStocks = async () => {
  const { data } = await apiClient.get("/stocks");
  return data;
};

export const fetchDataStatus = async () => {
  const { data } = await apiClient.get("/data-status");
  return data;
};

export const fetchUpdateProgress = async () => {
  const { data } = await apiClient.get("/update-progress");
  return data;
};

export const triggerMarketDataSync = async (force = true) => {
  const { data } = await apiClient.post("/update-data", null, {
    params: { force },
  });
  return data;
};

export const fetchMarketBundle = async (symbol) => {
  const [summaryRes, marketRes, indicatorsRes, analysisRes, candleRes] =
    await Promise.all([
      apiClient.get("/market-summary", { params: { symbol } }),
      apiClient.get("/market-data", { params: { symbol, limit: 2000 } }),
      apiClient.get("/technical-indicators", { params: { symbol } }),
      apiClient.get("/market-analysis", { params: { symbol }, timeout: 60000 }),
      apiClient.get("/candlestick-analysis", {
        params: { symbol, lookback: 130 },
      }),
    ]);

  return {
    summary: summaryRes.data,
    marketData: marketRes.data.data || [],
    technicalData: indicatorsRes.data.indicators || [],
    analysis: analysisRes.data,
    candlesticks: candleRes.data,
  };
};

export const fetchLstmPrediction = async (symbol) => {
  const { data } = await apiClient.get("/lstm-prediction", {
    params: { symbol },
    timeout: 240000,
  });
  return data;
};

export const fetchGarchForecast = async (symbol) => {
  const { data } = await apiClient.get("/garch-forecast", {
    params: { symbol },
    timeout: 180000,
  });
  return data;
};

export const fetchBacktestResult = async (symbol) => {
  const { data } = await apiClient.get("/backtest", {
    params: { symbol },
    timeout: 60000,
  });
  return data;
};

// ---------------------------
// NODE.JS + MONGODB ENDPOINTS
// ---------------------------

export const fetchNodeHealth = async () => {
  if (!NODE_API_BASE_URL) return null;
  const { data } = await nodeClient.get("/api/health");
  return data;
};

export const fetchWatchlist = async () => {
  if (!NODE_API_BASE_URL) return { items: [] };
  const { data } = await nodeClient.get("/api/watchlist");
  return data;
};

export const saveWatchlistItem = async (payload) => {
  const { data } = await nodeClient.post("/api/watchlist", payload);
  return data;
};

export const removeWatchlistItem = async (symbol) => {
  const { data } = await nodeClient.delete(`/api/watchlist/${encodeURIComponent(symbol)}`);
  return data;
};

export const fetchResearchNotes = async (symbol = "") => {
  if (!NODE_API_BASE_URL) return { notes: [] };
  const { data } = await nodeClient.get("/api/notes", {
    params: symbol ? { symbol } : {},
  });
  return data;
};

export const createResearchNote = async (payload) => {
  const { data } = await nodeClient.post("/api/notes", payload);
  return data;
};

export const deleteResearchNote = async (id) => {
  const { data } = await nodeClient.delete(`/api/notes/${encodeURIComponent(id)}`);
  return data;
};

export default apiClient;

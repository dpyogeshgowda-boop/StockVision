import numpy as np
import pandas as pd

from backend.data_service import STOCKS, get_historical_data


def _compute_technical_frame(df: pd.DataFrame) -> pd.DataFrame:
    """Compute SMA 20, SMA 50, RSI 14, and Bollinger Bands on historical closes."""
    frame = df.copy()
    close = frame["Close"]

    frame["SMA_20"] = close.rolling(window=20).mean()
    frame["SMA_50"] = close.rolling(window=50).mean()

    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.rolling(14).mean()
    avg_loss = loss.rolling(14).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    frame["RSI_14"] = 100 - (100 / (1 + rs))
    frame.loc[(avg_loss == 0) & (avg_gain > 0), "RSI_14"] = 100.0

    rolling_std = close.rolling(20).std()
    frame["Upper_Band"] = frame["SMA_20"] + (2 * rolling_std)
    frame["Lower_Band"] = frame["SMA_20"] - (2 * rolling_std)

    return frame


def generate_market_analysis(symbol: str = "NIFTY50") -> dict:
    """Generate rule-based technical indicator interpretation for a stock or index."""
    symbol = symbol.upper()
    df = get_historical_data(symbol)

    if len(df) < 50:
        raise ValueError(f"Insufficient historical data to analyse {symbol}.")

    frame = _compute_technical_frame(df)
    latest = frame.iloc[-1]

    close_price = float(latest["Close"])
    sma_20 = float(latest["SMA_20"]) if pd.notna(latest["SMA_20"]) else None
    sma_50 = float(latest["SMA_50"]) if pd.notna(latest["SMA_50"]) else None
    rsi_14 = float(latest["RSI_14"]) if pd.notna(latest["RSI_14"]) else None
    upper_band = float(latest["Upper_Band"]) if pd.notna(latest["Upper_Band"]) else None
    lower_band = float(latest["Lower_Band"]) if pd.notna(latest["Lower_Band"]) else None

    # Trend classification
    if sma_20 is not None and sma_50 is not None:
        if close_price > sma_20 and sma_20 > sma_50:
            market_trend = "Bullish"
            trend_description = (
                f"{symbol} is trading above its 20-day SMA (₹{sma_20:,.2f}) and "
                f"50-day SMA (₹{sma_50:,.2f}), signaling sustained upward momentum."
            )
        elif close_price < sma_20 and sma_20 < sma_50:
            market_trend = "Bearish"
            trend_description = (
                f"{symbol} is trading below both its 20-day SMA (₹{sma_20:,.2f}) and "
                f"50-day SMA (₹{sma_50:,.2f}), reflecting downward pressure."
            )
        else:
            market_trend = "Neutral"
            trend_description = (
                f"{symbol} is consolidating between its 20-day SMA (₹{sma_20:,.2f}) and "
                f"50-day SMA (₹{sma_50:,.2f}), indicating mixed short-to-medium term signals."
            )
    else:
        market_trend = "Neutral"
        trend_description = "Moving average trend signals are still forming for this dataset."

    # RSI classification
    if rsi_14 is None:
        rsi_status = "Unavailable"
        rsi_description = "Not enough recent data to compute the 14-day RSI."
    elif rsi_14 >= 70:
        rsi_status = "Overbought"
        rsi_description = (
            f"RSI is elevated at {rsi_14:.2f} (above 70), suggesting strong recent buying "
            "pressure and potential short-term pullback or consolidation."
        )
    elif rsi_14 <= 30:
        rsi_status = "Oversold"
        rsi_description = (
            f"RSI is depressed at {rsi_14:.2f} (below 30), indicating heavy selling pressure "
            "that may precede a technical rebound."
        )
    elif rsi_14 >= 55:
        rsi_status = "Bullish Momentum"
        rsi_description = (
            f"RSI at {rsi_14:.2f} sits in positive momentum territory without reaching overbought extremes."
        )
    elif rsi_14 <= 45:
        rsi_status = "Weak Momentum"
        rsi_description = (
            f"RSI at {rsi_14:.2f} shows softer momentum below the 50 midpoint while staying out of oversold levels."
        )
    else:
        rsi_status = "Neutral"
        rsi_description = (
            f"RSI at {rsi_14:.2f} sits near the 50 midpoint, indicating balanced buying and selling pressure."
        )

    # Bollinger Band classification
    if upper_band is not None and lower_band is not None and upper_band > lower_band:
        band_position = (close_price - lower_band) / (upper_band - lower_band)
        if close_price > upper_band:
            bollinger_status = "Above Upper Band"
            bollinger_description = (
                f"Price (₹{close_price:,.2f}) closed above the upper Bollinger Band "
                f"(₹{upper_band:,.2f}), pointing to an extended breakout or short-term stretch."
            )
        elif close_price < lower_band:
            bollinger_status = "Below Lower Band"
            bollinger_description = (
                f"Price (₹{close_price:,.2f}) closed below the lower Bollinger Band "
                f"(₹{lower_band:,.2f}), suggesting heightened downside volatility."
            )
        elif band_position >= 0.75:
            bollinger_status = "Near Upper Band"
            bollinger_description = (
                f"Price is trading in the upper quartile of its 20-day Bollinger range "
                f"(₹{lower_band:,.2f} – ₹{upper_band:,.2f}), showing firm upward bias."
            )
        elif band_position <= 0.25:
            bollinger_status = "Near Lower Band"
            bollinger_description = (
                f"Price is trading in the lower quartile of its 20-day Bollinger range "
                f"(₹{lower_band:,.2f} – ₹{upper_band:,.2f}), near potential technical support."
            )
        else:
            bollinger_status = "Within Mid-Band"
            bollinger_description = (
                f"Price is comfortably inside the Bollinger envelope "
                f"(₹{lower_band:,.2f} – ₹{upper_band:,.2f}), consistent with normal volatility."
            )
    else:
        bollinger_status = "Unavailable"
        bollinger_description = "Insufficient volatility range data for Bollinger Band analysis."

    rsi_phrase = (
        rsi_status.lower()
        if "momentum" in rsi_status.lower()
        else f"{rsi_status.lower()} momentum"
    )
    overall_interpretation = (
        f"Overall technical posture for {STOCKS[symbol]['name']} ({symbol}) is {market_trend.lower()} "
        f"with {rsi_phrase} ({f'{rsi_14:.1f}' if rsi_14 is not None else 'N/A'} RSI) "
        f"and price positioned {bollinger_status.lower()}."
    )

    return {
        "symbol": symbol,
        "company": STOCKS[symbol]["name"],
        "latest_date": str(latest["Date"].date()),
        "latest_price": round(close_price, 2),
        "market_trend": market_trend,
        "trend_description": trend_description,
        "overall_interpretation": overall_interpretation,
        "technical_indicators": {
            "SMA_20": round(sma_20, 2) if sma_20 is not None else None,
            "SMA_50": round(sma_50, 2) if sma_50 is not None else None,
            "RSI_14": round(rsi_14, 2) if rsi_14 is not None else None,
            "RSI_status": rsi_status,
            "RSI_description": rsi_description,
            "Upper_Band": round(upper_band, 2) if upper_band is not None else None,
            "Lower_Band": round(lower_band, 2) if lower_band is not None else None,
            "bollinger_status": bollinger_status,
            "bollinger_description": bollinger_description,
        },
        "disclaimer": (
            "This analysis uses historical technical indicators. It is not a guaranteed "
            "prediction or investment recommendation."
        ),
    }


def run_backtest(symbol: str = "TCS", initial_capital: float = 100000.0) -> dict:
    """Backtest an SMA 20 / SMA 50 crossover strategy vs Buy & Hold."""
    symbol = symbol.upper()
    df = get_historical_data(symbol)

    if len(df) < 80:
        raise ValueError(f"At least 80 records are required to backtest {symbol}.")

    frame = df[["Date", "Close"]].copy()
    frame["SMA_20"] = frame["Close"].rolling(window=20).mean()
    frame["SMA_50"] = frame["Close"].rolling(window=50).mean()
    frame["Daily_Return"] = frame["Close"].pct_change().fillna(0.0)

    # Shift signal by 1 trading day to prevent look-ahead bias
    frame["Signal"] = (frame["SMA_20"] > frame["SMA_50"]).astype(int)
    frame["Position"] = frame["Signal"].shift(1).fillna(0).astype(int)

    bt = frame.dropna(subset=["SMA_50"]).copy().reset_index(drop=True)
    if bt.empty:
        raise ValueError(f"Insufficient valid rows to run backtest for {symbol}.")

    bt["Strategy_Return"] = bt["Position"] * bt["Daily_Return"]
    bt["Strategy_Equity"] = initial_capital * (1.0 + bt["Strategy_Return"]).cumprod()
    bt["BuyHold_Equity"] = initial_capital * (1.0 + bt["Daily_Return"]).cumprod()

    strategy_return_pct = ((bt["Strategy_Equity"].iloc[-1] / initial_capital) - 1.0) * 100.0
    buy_hold_return_pct = ((bt["BuyHold_Equity"].iloc[-1] / initial_capital) - 1.0) * 100.0

    daily_std = float(bt["Strategy_Return"].std())
    daily_mean = float(bt["Strategy_Return"].mean())
    sharpe_ratio = (daily_mean / daily_std) * np.sqrt(252) if daily_std > 0 else 0.0
    annualized_vol_pct = daily_std * np.sqrt(252) * 100.0

    running_max = bt["Strategy_Equity"].cummax()
    drawdown = (bt["Strategy_Equity"] - running_max) / running_max
    max_drawdown_pct = float(drawdown.min() * 100.0)

    active_days = bt[bt["Position"] == 1]
    win_rate_pct = (
        float((active_days["Strategy_Return"] > 0).mean() * 100.0)
        if len(active_days) > 0
        else 0.0
    )

    position_changes = int(bt["Position"].diff().abs().fillna(0).sum())

    # Downsample equity curve slightly only if huge, keeping latest 365+ points crisp
    curve_rows = bt.tail(500)
    equity_curve = [
        {
            "date": row["Date"].strftime("%Y-%m-%d"),
            "strategy_value": round(float(row["Strategy_Equity"]), 2),
            "buy_hold_value": round(float(row["BuyHold_Equity"]), 2),
        }
        for _, row in curve_rows.iterrows()
    ]

    return {
        "symbol": symbol,
        "company": STOCKS[symbol]["name"],
        "strategy": "SMA 20 / SMA 50 Crossover",
        "total_records": int(len(bt)),
        "backtest_period": {
            "start_date": bt["Date"].iloc[0].strftime("%Y-%m-%d"),
            "end_date": bt["Date"].iloc[-1].strftime("%Y-%m-%d"),
        },
        "performance": {
            "strategy_return_percent": round(float(strategy_return_pct), 2),
            "buy_and_hold_return_percent": round(float(buy_hold_return_pct), 2),
            "sharpe_ratio": round(float(sharpe_ratio), 2),
            "maximum_drawdown_percent": round(float(max_drawdown_pct), 2),
            "annualized_volatility_percent": round(float(annualized_vol_pct), 2),
            "win_rate_percent": round(float(win_rate_pct), 2),
            "total_position_changes": position_changes,
        },
        "equity_curve": equity_curve,
        "disclaimer": (
            "Historical backtesting excludes brokerage fees, slippage, and taxes. "
            "Past strategy performance does not guarantee future results."
        ),
    }


def _classify_candle_patterns(rows: list[dict]) -> list[dict]:
    """Detect classic single- and multi-candle patterns over an ordered OHLC slice."""
    detected = []

    for i, c in enumerate(rows):
        o, h, l, cl = c["open"], c["high"], c["low"], c["close"]
        rng = max(h - l, 0.0)
        if rng <= 0:
            continue

        body = abs(cl - o)
        upper_wick = h - max(o, cl)
        lower_wick = min(o, cl) - l
        body_ratio = body / rng
        is_bull = cl >= o

        prev = rows[i - 1] if i >= 1 else None
        prev2 = rows[i - 2] if i >= 2 else None

        # Multi-candle patterns first (higher priority)
        if prev is not None and prev2 is not None:
            p2_body = prev2["close"] - prev2["open"]
            p2_rng = max(prev2["high"] - prev2["low"], 1e-9)
            p_body = abs(prev["close"] - prev["open"])
            p_rng = max(prev["high"] - prev["low"], 1e-9)
            midpoint_p2 = (prev2["open"] + prev2["close"]) / 2.0

            if (
                p2_body < 0
                and abs(p2_body) / p2_rng >= 0.45
                and p_body / p_rng <= 0.35
                and is_bull
                and body_ratio >= 0.45
                and cl >= midpoint_p2
            ):
                detected.append(
                    {
                        "date": c["date"],
                        "pattern": "Morning Star",
                        "signal": "Bullish",
                        "strength": "Strong",
                        "description": (
                            "3-candle bullish reversal: strong selling gave way to "
                            "indecision followed by decisive buying above the first candle midpoint."
                        ),
                    }
                )
                continue

            if (
                p2_body > 0
                and abs(p2_body) / p2_rng >= 0.45
                and p_body / p_rng <= 0.35
                and not is_bull
                and body_ratio >= 0.45
                and cl <= midpoint_p2
            ):
                detected.append(
                    {
                        "date": c["date"],
                        "pattern": "Evening Star",
                        "signal": "Bearish",
                        "strength": "Strong",
                        "description": (
                            "3-candle bearish reversal: strong buying stalled into "
                            "indecision before sellers pushed below the first candle midpoint."
                        ),
                    }
                )
                continue

        if prev is not None:
            prev_bull = prev["close"] >= prev["open"]
            prev_body = abs(prev["close"] - prev["open"])

            if (
                not prev_bull
                and is_bull
                and prev_body > 0
                and o <= prev["close"]
                and cl >= prev["open"]
                and body > prev_body * 1.05
            ):
                detected.append(
                    {
                        "date": c["date"],
                        "pattern": "Bullish Engulfing",
                        "signal": "Bullish",
                        "strength": "Strong",
                        "description": (
                            "Green candle completely engulfed the prior red body, "
                            "signaling a shift from selling to buying control."
                        ),
                    }
                )
                continue

            if (
                prev_bull
                and not is_bull
                and prev_body > 0
                and o >= prev["close"]
                and cl <= prev["open"]
                and body > prev_body * 1.05
            ):
                detected.append(
                    {
                        "date": c["date"],
                        "pattern": "Bearish Engulfing",
                        "signal": "Bearish",
                        "strength": "Strong",
                        "description": (
                            "Red candle completely engulfed the prior green body, "
                            "pointing to renewed downward selling pressure."
                        ),
                    }
                )
                continue

        # Single-candle patterns
        if body_ratio <= 0.12:
            detected.append(
                {
                    "date": c["date"],
                    "pattern": "Doji",
                    "signal": "Neutral",
                    "strength": "Moderate",
                    "description": (
                        "Open and close finished nearly equal, showing buyer-seller "
                        "equilibrium and potential pause or trend inflection."
                    ),
                }
            )
        elif body_ratio >= 0.82 and is_bull:
            detected.append(
                {
                    "date": c["date"],
                    "pattern": "Bullish Marubozu",
                    "signal": "Bullish",
                    "strength": "Strong",
                    "description": (
                        "Full-bodied green candle with minimal wicks, reflecting "
                        "sustained buying conviction from open to close."
                    ),
                }
            )
        elif body_ratio >= 0.82 and not is_bull:
            detected.append(
                {
                    "date": c["date"],
                    "pattern": "Bearish Marubozu",
                    "signal": "Bearish",
                    "strength": "Strong",
                    "description": (
                        "Full-bodied red candle with minimal wicks, showing persistent "
                        "selling pressure throughout the session."
                    ),
                }
            )
        elif (
            lower_wick >= max(body * 2.0, rng * 0.55)
            and upper_wick <= rng * 0.18
            and prev is not None
            and prev["close"] < prev["open"]
        ):
            detected.append(
                {
                    "date": c["date"],
                    "pattern": "Hammer",
                    "signal": "Bullish",
                    "strength": "Moderate",
                    "description": (
                        "Long lower shadow after a dip indicates buyers rejected lower "
                        "prices and stepped in near session highs."
                    ),
                }
            )
        elif (
            upper_wick >= max(body * 2.0, rng * 0.55)
            and lower_wick <= rng * 0.18
            and prev is not None
            and prev["close"] > prev["open"]
        ):
            detected.append(
                {
                    "date": c["date"],
                    "pattern": "Shooting Star",
                    "signal": "Bearish",
                    "strength": "Moderate",
                    "description": (
                        "Long upper shadow after an advance shows intraday rally rejection "
                        "and potential near-term resistance."
                    ),
                }
            )

    return detected


def analyze_candlesticks(symbol: str = "NIFTY50", lookback: int = 120) -> dict:
    """Compute OHLC candlestick series, latest candle anatomy, and pattern signals."""
    symbol = symbol.upper()
    df = get_historical_data(symbol)

    required_cols = {"Date", "Open", "High", "Low", "Close"}
    if not required_cols.issubset(set(df.columns)):
        raise ValueError(f"OHLC columns are not available for {symbol}.")

    ohlc = df.dropna(subset=["Open", "High", "Low", "Close"]).copy()
    if len(ohlc) < 10:
        raise ValueError(f"Insufficient OHLC records to run candlestick analysis for {symbol}.")

    lookback = min(max(int(lookback), 20), 250)
    recent = ohlc.tail(lookback).copy()

    candles = []
    for _, row in recent.iterrows():
        o = round(float(row["Open"]), 2)
        h = round(float(row["High"]), 2)
        l = round(float(row["Low"]), 2)
        cl = round(float(row["Close"]), 2)
        vol = int(row["Volume"]) if "Volume" in recent.columns and pd.notna(row["Volume"]) else 0
        candles.append(
            {
                "date": row["Date"].strftime("%Y-%m-%d"),
                "open": o,
                "high": h,
                "low": l,
                "close": cl,
                "volume": vol,
                "wickRange": [l, h],
                "isBullish": cl >= o,
            }
        )

    detected = _classify_candle_patterns(candles)
    pattern_by_date = {item["date"]: item for item in detected}
    for candle in candles:
        if candle["date"] in pattern_by_date:
            candle["pattern"] = pattern_by_date[candle["date"]]["pattern"]
            candle["patternSignal"] = pattern_by_date[candle["date"]]["signal"]

    latest = candles[-1]
    latest_range = max(latest["high"] - latest["low"], 0.0)
    latest_body = abs(latest["close"] - latest["open"])
    upper_wick = round(latest["high"] - max(latest["open"], latest["close"]), 2)
    lower_wick = round(min(latest["open"], latest["close"]) - latest["low"], 2)
    body_percent = round((latest_body / latest_range) * 100.0, 1) if latest_range > 0 else 0.0
    candle_change_pct = (
        round(((latest["close"] - latest["open"]) / latest["open"]) * 100.0, 2)
        if latest["open"] > 0
        else 0.0
    )

    last_20 = candles[-20:]
    bullish_20 = sum(1 for c in last_20 if c["isBullish"])
    bearish_20 = len(last_20) - bullish_20
    avg_range_pct = round(
        float(
            np.mean(
                [
                    ((c["high"] - c["low"]) / c["open"]) * 100.0
                    for c in last_20
                    if c["open"] > 0
                ]
            )
        ),
        2,
    )

    latest_pattern = detected[-1] if detected else None
    if bullish_20 >= 12:
        overall_bias = "Bullish Pressure"
    elif bearish_20 >= 12:
        overall_bias = "Bearish Pressure"
    else:
        overall_bias = "Balanced / Consolidation"

    return {
        "symbol": symbol,
        "company": STOCKS[symbol]["name"],
        "lookback": len(candles),
        "latest_candle": {
            **latest,
            "candle_type": "Bullish" if latest["isBullish"] else "Bearish",
            "body_size": round(latest_body, 2),
            "upper_wick": upper_wick,
            "lower_wick": lower_wick,
            "total_range": round(latest_range, 2),
            "body_percent": body_percent,
            "intraday_change_percent": candle_change_pct,
        },
        "summary": {
            "bullish_sessions_20d": bullish_20,
            "bearish_sessions_20d": bearish_20,
            "avg_daily_range_percent": avg_range_pct,
            "overall_bias": overall_bias,
            "patterns_found": len(detected),
            "latest_pattern": latest_pattern,
        },
        "detected_patterns": list(reversed(detected[-12:])),
        "candles": candles,
        "disclaimer": (
            "Candlestick patterns reflect historical price action and should be confirmed "
            "with volume and trend indicators before making trading decisions."
        ),
    }

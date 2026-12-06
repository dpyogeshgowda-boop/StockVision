import argparse
import json
import socket
import threading
import time
from datetime import datetime, date
from pathlib import Path

import numpy as np
import pandas as pd
import yfinance as yf

# Project directories
BASE_DIR = Path(__file__).resolve().parents[2]
STOCK_DIR = BASE_DIR / "data" / "stocks"
LOG_DIR = BASE_DIR / "update_logs"
CONSTITUENTS_FILE = BASE_DIR / "ind_nifty50list.csv"
NIFTY_FILE = BASE_DIR / "nifty50_technical_data.csv"
STATUS_FILE = LOG_DIR / "last_update_status.json"

LOG_DIR.mkdir(parents=True, exist_ok=True)

_UPDATE_LOCK = threading.Lock()
_PROGRESS_STATE = {
    "is_updating": False,
    "started_at": None,
    "completed_at": None,
    "total": 0,
    "processed": 0,
    "successful": 0,
    "failed": 0,
    "current_symbol": None,
    "last_trigger": None,
    "message": "Idle",
}


def get_update_progress():
    """Return a thread-safe snapshot of the updater's progress and persisted status."""
    snapshot = dict(_PROGRESS_STATE)
    if STATUS_FILE.exists():
        try:
            persisted = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
            snapshot["last_summary"] = persisted
        except (OSError, json.JSONDecodeError):
            snapshot["last_summary"] = None
    else:
        snapshot["last_summary"] = None
    return snapshot


def _save_status_summary(summary: dict):
    try:
        tmp = STATUS_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(summary, indent=2), encoding="utf-8")
        tmp.replace(STATUS_FILE)
    except OSError:
        pass


def log_message(message: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    formatted = f"[{timestamp}] {message}"
    print(formatted)
    try:
        with open(LOG_DIR / "daily_update.log", "a", encoding="utf-8") as file:
            file.write(formatted + "\n")
    except OSError:
        pass


def wait_for_internet(timeout_seconds: int = 60, interval_seconds: int = 3) -> bool:
    """Wait for DNS/TCP connectivity on system boot before hitting Yahoo Finance."""
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        try:
            with socket.create_connection(("query1.finance.yahoo.com", 443), timeout=4):
                return True
        except OSError:
            time.sleep(interval_seconds)
    return False


def load_stock_list():
    """Read the NIFTY 50 constituent list."""
    stocks = pd.read_csv(CONSTITUENTS_FILE, sep="\t", encoding="utf-8-sig")
    stocks.columns = stocks.columns.str.strip()

    if "Symbol" not in stocks.columns:
        raise ValueError("Symbol column not found in NIFTY 50 list.")

    stocks["Symbol"] = stocks["Symbol"].astype(str).str.strip()
    stocks = stocks[stocks["Symbol"].ne("")]

    if len(stocks) != 50:
        raise ValueError(f"Expected 50 companies, but found {len(stocks)}.")

    return stocks["Symbol"].tolist()


def _download_history(yahoo_symbol: str, latest_date: pd.Timestamp) -> pd.DataFrame:
    """Download recent daily candles using a lookback window wide enough to cover gaps."""
    gap_days = (pd.Timestamp.today().normalize() - latest_date.normalize()).days
    if gap_days <= 4:
        period = "5d"
    elif gap_days <= 25:
        period = "1mo"
    elif gap_days <= 85:
        period = "3mo"
    else:
        period = "1y"

    new_data = yf.download(
        yahoo_symbol,
        period=period,
        interval="1d",
        auto_adjust=True,
        progress=False,
        threads=False,
        timeout=10,
    )

    if new_data.empty:
        return new_data

    if isinstance(new_data.columns, pd.MultiIndex):
        new_data.columns = new_data.columns.get_level_values(0)

    new_data = new_data.reset_index()
    new_data.columns = new_data.columns.astype(str).str.strip()

    if "Date" not in new_data.columns or "Close" not in new_data.columns:
        raise ValueError("Downloaded data is missing Date or Close column.")

    new_data["Date"] = pd.to_datetime(new_data["Date"], errors="coerce", utc=True).dt.tz_localize(None)
    new_data = new_data.dropna(subset=["Date", "Close"])
    return new_data


def update_nifty_index() -> bool:
    """Update NIFTY 50 index data and recalculate its technical indicators."""
    if not NIFTY_FILE.exists():
        log_message("NIFTY50: nifty50_technical_data.csv not found.")
        return False

    try:
        old_data = pd.read_csv(NIFTY_FILE)
        old_data.columns = [str(col).strip() for col in old_data.columns]

        if "Price" in old_data.columns and "Date" not in old_data.columns:
            old_data.rename(columns={"Price": "Date"}, inplace=True)

        old_data = old_data[old_data["Date"].astype(str).str.strip().ne("Date")]
        old_data["Date"] = pd.to_datetime(old_data["Date"], errors="coerce", utc=True).dt.tz_localize(None)
        old_data = old_data.dropna(subset=["Date"])

        for col in ["Close", "High", "Low", "Open", "Volume"]:
            if col in old_data.columns:
                old_data[col] = pd.to_numeric(old_data[col], errors="coerce")

        old_data = old_data.dropna(subset=["Close"]).sort_values("Date").reset_index(drop=True)
        existing_dates = set(old_data["Date"].dt.normalize())
        latest_date = old_data["Date"].max()

        new_data = _download_history("^NSEI", latest_date)
        if new_data.empty:
            log_message("NIFTY50: No new index data returned.")
            return False

        new_data["Date"] = new_data["Date"].dt.normalize()
        new_dates = set(new_data["Date"]) - existing_dates

        base_cols = [c for c in ["Date", "Close", "High", "Low", "Open", "Volume"] if c in old_data.columns]
        combined = pd.concat([old_data[base_cols], new_data[base_cols]], ignore_index=True)
        combined = combined.drop_duplicates(subset=["Date"], keep="last").sort_values("Date").reset_index(drop=True)

        # Recalculate technical indicator columns cleanly
        close = combined["Close"]
        combined["SMA_20"] = close.rolling(20).mean()
        combined["SMA_50"] = close.rolling(50).mean()
        delta = close.diff()
        gain = delta.clip(lower=0)
        loss = -delta.clip(upper=0)
        avg_gain = gain.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
        avg_loss = loss.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
        rs = avg_gain / avg_loss.replace(0, np.nan)
        combined["RSI_14"] = 100 - (100 / (1 + rs))
        rolling_std = close.rolling(20).std()
        combined["Upper_Band"] = combined["SMA_20"] + (2 * rolling_std)
        combined["Lower_Band"] = combined["SMA_20"] - (2 * rolling_std)

        temp_file = NIFTY_FILE.with_suffix(".tmp")
        combined.to_csv(temp_file, index=False)
        temp_file.replace(NIFTY_FILE)

        log_message(
            f"NIFTY50: Updated index. New records: {len(new_dates)}. "
            f"Latest date: {combined['Date'].max().date()}"
        )
        return True
    except Exception as error:
        log_message(f"NIFTY50: Index update failed: {error}")
        return False


def _extract_ticker_frame(batch_df: pd.DataFrame, yahoo_symbol: str) -> pd.DataFrame:
    """Extract and normalize a single ticker DataFrame from a batch yf.download result."""
    if batch_df is None or batch_df.empty:
        return pd.DataFrame()

    if isinstance(batch_df.columns, pd.MultiIndex):
        level0 = set(batch_df.columns.get_level_values(0))
        if yahoo_symbol in level0:
            sub = batch_df[yahoo_symbol].copy()
        else:
            return pd.DataFrame()
    else:
        sub = batch_df.copy()

    sub = sub.reset_index()
    sub.columns = sub.columns.astype(str).str.strip()
    if "Date" not in sub.columns or "Close" not in sub.columns:
        return pd.DataFrame()

    sub["Date"] = pd.to_datetime(sub["Date"], errors="coerce", utc=True).dt.tz_localize(None)
    sub = sub.dropna(subset=["Date", "Close"])
    return sub


def _merge_stock_csv(symbol: str, new_data: pd.DataFrame) -> bool:
    """Merge downloaded candles into data/stocks/<SYMBOL>.csv atomically."""
    file_path = STOCK_DIR / f"{symbol}.csv"
    if not file_path.exists():
        log_message(f"{symbol}: CSV file not found.")
        return False

    old_data = pd.read_csv(file_path)
    old_data.columns = old_data.columns.astype(str).str.strip()
    if "Date" not in old_data.columns or "Close" not in old_data.columns:
        raise ValueError("Existing CSV must contain Date and Close.")

    old_data["Date"] = pd.to_datetime(old_data["Date"], errors="coerce").dt.tz_localize(None)
    old_data = old_data.dropna(subset=["Date"])
    if old_data.empty:
        raise ValueError("Existing CSV contains no valid dates.")

    existing_dates = set(old_data["Date"].dt.normalize())
    new_data = new_data.copy()
    new_data["Date"] = new_data["Date"].dt.normalize()
    new_dates = set(new_data["Date"]) - existing_dates

    combined = pd.concat([old_data, new_data], ignore_index=True)
    combined = combined.drop_duplicates(subset=["Date"], keep="last")
    combined = combined.sort_values("Date").reset_index(drop=True)

    if not new_dates:
        return True

    temp_file = file_path.with_suffix(".tmp")
    combined.to_csv(temp_file, index=False)
    temp_file.replace(file_path)

    log_message(
        f"{symbol}: Updated successfully. "
        f"New records: {len(new_dates)}. "
        f"Total records: {len(combined)}. "
        f"Latest date: {combined['Date'].max().date()}"
    )
    return True


def update_stock(symbol: str, preloaded_data: pd.DataFrame = None) -> bool:
    """Download and append new daily stock data."""
    file_path = STOCK_DIR / f"{symbol}.csv"

    if not file_path.exists():
        log_message(f"{symbol}: CSV file not found.")
        return False

    try:
        if preloaded_data is not None and not preloaded_data.empty:
            return _merge_stock_csv(symbol, preloaded_data)

        old_data = pd.read_csv(file_path)
        old_data.columns = old_data.columns.astype(str).str.strip()

        if "Date" not in old_data.columns or "Close" not in old_data.columns:
            raise ValueError("Existing CSV must contain Date and Close.")

        old_data["Date"] = pd.to_datetime(old_data["Date"], errors="coerce").dt.tz_localize(None)
        old_data = old_data.dropna(subset=["Date"])

        if old_data.empty:
            raise ValueError("Existing CSV contains no valid dates.")

        latest_date = old_data["Date"].max()
        new_data = _download_history(f"{symbol}.NS", latest_date)
        if new_data.empty:
            log_message(f"{symbol}: No new data returned.")
            return False

        return _merge_stock_csv(symbol, new_data)

    except Exception as error:
        log_message(f"{symbol}: Update failed: {error}")
        return False


def is_update_needed(max_age_hours: float = 6.0) -> bool:
    """Return True if no successful update ran today or within max_age_hours."""
    if not STATUS_FILE.exists():
        return True
    try:
        data = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
        completed_str = data.get("completed_at")
        if not completed_str:
            return True
        completed_dt = datetime.fromisoformat(completed_str)
        if completed_dt.date() < date.today():
            return True
        age_hours = (datetime.now() - completed_dt).total_seconds() / 3600.0
        return age_hours >= max_age_hours
    except Exception:
        return True


def run_update(
    trigger: str = "manual",
    only_if_stale: bool = False,
    wait_network: bool = False,
    delay_seconds: float = 0.25,
):
    """Run market data update across NIFTY 50 index and all 50 constituent stocks."""
    if only_if_stale and not is_update_needed():
        log_message(f"Skipping update ({trigger}): market data already synced recently today.")
        return get_update_progress()

    if not _UPDATE_LOCK.acquire(blocking=False):
        log_message(f"Update already in progress; ignoring {trigger} request.")
        return get_update_progress()

    try:
        _PROGRESS_STATE.update(
            {
                "is_updating": True,
                "started_at": datetime.now().isoformat(),
                "completed_at": None,
                "total": 51,
                "processed": 0,
                "successful": 0,
                "failed": 0,
                "current_symbol": "Connecting...",
                "last_trigger": trigger,
                "message": "Checking network connection...",
            }
        )

        log_message("=" * 55)
        log_message(f"STOCKVISION AUTO-UPDATE STARTED (trigger={trigger})")

        if wait_network:
            log_message("Waiting for internet connection after system startup...")
            if not wait_for_internet(timeout_seconds=60):
                log_message("Network unavailable after 60s timeout. Skipping update.")
                _PROGRESS_STATE.update(
                    {
                        "is_updating": False,
                        "completed_at": datetime.now().isoformat(),
                        "current_symbol": None,
                        "message": "Network unavailable during startup check.",
                    }
                )
                return get_update_progress()

        try:
            symbols = load_stock_list()
        except Exception as error:
            log_message(f"Could not load NIFTY 50 list: {error}")
            _PROGRESS_STATE.update(
                {
                    "is_updating": False,
                    "completed_at": datetime.now().isoformat(),
                    "current_symbol": None,
                    "message": f"Failed to load stock list: {error}",
                }
            )
            return get_update_progress()

        total_items = len(symbols) + 1
        _PROGRESS_STATE["total"] = total_items
        _PROGRESS_STATE["message"] = "Syncing NIFTY 50 index & constituents..."

        successful = 0
        failed = 0

        # 1. Update NIFTY 50 index first
        _PROGRESS_STATE["current_symbol"] = "NIFTY50"
        if update_nifty_index():
            successful += 1
        else:
            failed += 1
        _PROGRESS_STATE["processed"] = 1
        _PROGRESS_STATE["successful"] = successful
        _PROGRESS_STATE["failed"] = failed

        # 2. Batch download constituent companies in chunks for speed & stability
        batch_size = 25
        for start in range(0, len(symbols), batch_size):
            chunk = symbols[start : start + batch_size]
            yahoo_chunk = [f"{sym}.NS" for sym in chunk]
            _PROGRESS_STATE["current_symbol"] = f"{chunk[0]}..{chunk[-1]}"

            batch_df = pd.DataFrame()
            try:
                batch_df = yf.download(
                    yahoo_chunk,
                    period="1mo",
                    interval="1d",
                    group_by="ticker",
                    auto_adjust=True,
                    progress=False,
                    threads=False,
                    timeout=15,
                )
            except Exception as batch_err:
                log_message(f"Batch download warning ({chunk[0]}..{chunk[-1]}): {batch_err}")

            for offset, symbol in enumerate(chunk):
                _PROGRESS_STATE["current_symbol"] = symbol
                preloaded = _extract_ticker_frame(batch_df, f"{symbol}.NS")
                if update_stock(symbol, preloaded_data=preloaded):
                    successful += 1
                else:
                    failed += 1

                _PROGRESS_STATE["processed"] = start + offset + 2
                _PROGRESS_STATE["successful"] = successful
                _PROGRESS_STATE["failed"] = failed

            if delay_seconds > 0:
                time.sleep(delay_seconds)

        completed_at = datetime.now().isoformat()
        summary = {
            "trigger": trigger,
            "completed_at": completed_at,
            "completed_display": datetime.now().strftime("%d %b %Y, %I:%M %p"),
            "total": total_items,
            "successful": successful,
            "failed": failed,
        }
        _save_status_summary(summary)

        _PROGRESS_STATE.update(
            {
                "is_updating": False,
                "completed_at": completed_at,
                "current_symbol": None,
                "message": f"Synced {successful}/{total_items} datasets",
            }
        )

        log_message("=" * 55)
        log_message(
            f"AUTO-UPDATE FINISHED | Successful: {successful} | Failed: {failed}"
        )
        log_message("=" * 55)
        return get_update_progress()
    finally:
        _UPDATE_LOCK.release()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="StockVision Market Data Auto-Updater")
    parser.add_argument(
        "--startup",
        action="store_true",
        help="Run in system-startup mode (waits for network and skips if already synced recently).",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Force update even if data was synced recently today.",
    )
    args = parser.parse_args()

    run_update(
        trigger="system_startup" if args.startup else "cli",
        only_if_stale=args.startup and not args.force,
        wait_network=args.startup,
    )

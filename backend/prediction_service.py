import json
from pathlib import Path


# -----------------------------------------
# PATH CONFIGURATION
# -----------------------------------------

BASE_DIR = Path(__file__).resolve().parents[1]

STOCK_DIR = BASE_DIR / "data" / "stocks"

CACHE_DIR = BASE_DIR / "backend" / "cache"

CACHE_DIR.mkdir(parents=True, exist_ok=True)


# -----------------------------------------
# GET DATASET INFORMATION
# -----------------------------------------

def get_dataset_info(symbol):

    file_path = STOCK_DIR / f"{symbol}.csv"

    if not file_path.exists():

        raise FileNotFoundError(
            f"Dataset not found: {symbol}"
        )

    return {
        "modified": file_path.stat().st_mtime_ns,
        "size": file_path.stat().st_size
    }


# -----------------------------------------
# CACHE FILE PATH
# -----------------------------------------

def get_cache_path(model_type, symbol):

    return CACHE_DIR / f"{symbol}_{model_type}.json"


# -----------------------------------------
# LOAD CACHED RESULTS
# -----------------------------------------

def load_cached_result(model_type, symbol):

    cache_path = get_cache_path(
        model_type,
        symbol
    )

    if not cache_path.exists():
        return None

    try:

        with open(cache_path, "r") as file:

            cached = json.load(file)

        current_info = get_dataset_info(symbol)

        if cached["dataset_info"] != current_info:

            return None

        return cached["result"]

    except (
        json.JSONDecodeError,
        KeyError,
        OSError
    ):

        return None


# -----------------------------------------
# SAVE RESULTS
# -----------------------------------------

def save_cached_result(
    model_type,
    symbol,
    result
):

    cache_path = get_cache_path(
        model_type,
        symbol
    )

    cache_data = {

        "dataset_info": get_dataset_info(symbol),

        "result": result

    }

    temporary_path = cache_path.with_suffix(".tmp")

    with open(temporary_path, "w") as file:

        json.dump(cache_data, file)

    temporary_path.replace(cache_path)


# -----------------------------------------
# LSTM PREDICTION SERVICE
# -----------------------------------------

def get_lstm_prediction(
    symbol="TCS",
    force_refresh=False
):

    symbol = symbol.upper()

    if not force_refresh:

        cached_result = load_cached_result(
            "lstm",
            symbol
        )

        if cached_result is not None:

            return {
                **cached_result,
                "cache_status": "Cached result"
            }

    # Train model if cache is unavailable (lazy import keeps server startup fast)
    from backend.models.lstm_model import train_lstm_model

    result = train_lstm_model(symbol)

    save_cached_result(
        "lstm",
        symbol,
        result
    )

    return {
        **result,
        "cache_status": "Newly generated"
    }


# -----------------------------------------
# GARCH FORECAST SERVICE
# -----------------------------------------

def get_garch_forecast(
    symbol="TCS",
    force_refresh=False
):

    symbol = symbol.upper()

    if not force_refresh:

        cached_result = load_cached_result(
            "garch",
            symbol
        )

        if cached_result is not None:

            return {
                **cached_result,
                "cache_status": "Cached result"
            }

    # Fit GARCH if cache is unavailable (lazy import keeps server startup fast)
    from backend.models.garch_model import train_garch_model

    result = train_garch_model(symbol)

    save_cached_result(
        "garch",
        symbol,
        result
    )

    return {
        **result,
        "cache_status": "Newly generated"
    }
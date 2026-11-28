import argparse
import importlib.util
import json
import os
import pickle
import platform
import sys
from pathlib import Path
from datetime import datetime, timezone


def check_package(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def handle_health():
    packages = {
        "numpy": check_package("numpy"),
        "pandas": check_package("pandas"),
        "scikit_learn": check_package("sklearn"),
        "random_forest": check_package("sklearn"),
        "xgboost": check_package("xgboost"),
        "lightgbm": check_package("lightgbm"),
    }
    print(json.dumps({
        "ok": True,
        "python": platform.python_version(),
        "packages": packages,
    }))


def build_features(candles, predict=False):
    closes = [float(c["close"]) for c in candles]
    highs = [float(c["high"]) for c in candles]
    lows = [float(c["low"]) for c in candles]
    vols = [float(c["volume"]) for c in candles]

    X = []
    y = []
    # Causal feature engineering (only past bars used to predict next 3-bar direction)
    for i in range(25, len(candles) if predict else len(candles) - 3):
        c0 = closes[i]
        ret1 = (c0 - closes[i - 1]) / closes[i - 1] if closes[i - 1] else 0.0
        ret5 = (c0 - closes[i - 5]) / closes[i - 5] if closes[i - 5] else 0.0
        sma10 = sum(closes[i - 9 : i + 1]) / 10.0
        sma20 = sum(closes[i - 19 : i + 1]) / 20.0
        ema_diff = (sma10 - sma20) / sma20 if sma20 else 0.0
        hl_range = (highs[i] - lows[i]) / c0 if c0 else 0.0
        vol_avg = sum(vols[i - 19 : i + 1]) / 20.0
        vol_ratio = vols[i] / vol_avg if vol_avg else 1.0

        X.append([ret1, ret5, ema_diff, hl_range, vol_ratio])
        if predict:
            continue
        future_ret = (closes[i + 3] - c0) / c0 if c0 else 0.0
        y.append(1 if future_ret > 0.002 else 0)
    return X, y


def handle_train():
    raw = sys.stdin.read().strip()
    if not raw:
        print(json.dumps({"ok": False, "error": "Giriş məlumatı boşdur."}))
        return

    req = json.loads(raw)
    model_type = req.get("model_type", "random_forest")
    symbol = req.get("symbol", "BTCUSDT")
    candles = req.get("candles", [])

    if not check_package("sklearn"):
        print(json.dumps({
            "ok": False,
            "error": "scikit-learn quraşdırılmayıb. 'pip install -r requirements.txt' icra edin."
        }))
        return

    if model_type == "xgboost" and not check_package("xgboost"):
        print(json.dumps({
            "ok": False,
            "error": "xgboost paketi quraşdırılmayıb. 'pip install -r requirements.txt' icra edin."
        }))
        return

    if model_type == "lightgbm" and not check_package("lightgbm"):
        print(json.dumps({
            "ok": False,
            "error": "lightgbm paketi quraşdırılmayıb. 'pip install -r requirements.txt' icra edin."
        }))
        return

    X, y = build_features(candles)
    if len(X) < 80:
        print(json.dumps({"ok": False, "error": "Feature engineering üçün yetərli şam yoxdur."}))
        return

    # Strict chronological train/validation/out-of-sample split (no leakage!)
    split_idx = int(len(X) * 0.75)
    X_train, y_train = X[:split_idx - 3], y[:split_idx - 3]
    X_test, y_test = X[split_idx:], y[split_idx:]

    if len(set(y_train)) < 2 or len(set(y_test)) < 2:
        print(json.dumps({"ok": False, "error": "Training and holdout need both target classes."}))
        return

    if model_type == "xgboost":
        from xgboost import XGBClassifier
        clf = XGBClassifier(n_estimators=80, max_depth=3, learning_rate=0.08, eval_metric="logloss")
    elif model_type == "lightgbm":
        from lightgbm import LGBMClassifier
        clf = LGBMClassifier(n_estimators=80, max_depth=3, learning_rate=0.08, verbose=-1)
    else:
        from sklearn.ensemble import RandomForestClassifier
        clf = RandomForestClassifier(n_estimators=100, max_depth=5, random_state=42)

    clf.fit(X_train, y_train)
    preds = clf.predict(X_test)
    correct = sum(1 for p, t in zip(preds, y_test) if int(p) == int(t))
    accuracy = correct / len(y_test) if y_test else 0.0

    tp = sum(1 for p, t in zip(preds, y_test) if int(p) == 1 and int(t) == 1)
    pp = sum(1 for p in preds if int(p) == 1)
    precision = tp / pp if pp > 0 else 0.0

    models_dir = os.path.join(os.environ.get("OXINVO_DATA_DIR") or os.path.join(os.getcwd(), "data"), "models")
    os.makedirs(models_dir, exist_ok=True)
    version = datetime.now(timezone.utc).strftime("v%Y%m%d%H%M%S%f")
    artifact_path = os.path.join(models_dir, f"{model_type}_{symbol}_{version}.pkl")
    with open(artifact_path, "wb") as f:
        pickle.dump(clf, f)

    print(json.dumps({
        "ok": True,
        "version": version,
        "accuracy": round(accuracy, 4),
        "baseline": max(sum(y_test), len(y_test) - sum(y_test)) / len(y_test),
        "precision": round(precision, 4),
        "samples": len(X),
        "artifact_path": artifact_path,
    }))


def handle_predict():
    req = json.load(sys.stdin)
    model_dir = (Path(os.environ.get("OXINVO_DATA_DIR") or "data") / "models").resolve()
    artifact = Path(req["artifact_path"]).resolve()
    features, _ = build_features(req["candles"], predict=True)
    if artifact.parent != model_dir or artifact.suffix != ".pkl" or not features:
        print(json.dumps({"ok": False}))
        return
    with artifact.open("rb") as model_file:
        model = pickle.load(model_file)
    print(json.dumps({"bullish": int(model.predict([features[-1]])[0]) == 1}))


def main():
    parser = argparse.ArgumentParser(description="OXINVO Python ML Worker")
    parser.add_argument("--action", required=True, choices=["health", "train", "predict"])
    args = parser.parse_args()
    if args.action == "health":
        handle_health()
    elif args.action == "train":
        handle_train()
    elif args.action == "predict":
        handle_predict()


if __name__ == "__main__":
    main()

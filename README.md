# OXINVO — Şəxsi AI Kripto Siqnal və Analiz Sistemi

OXINVO yalnız şəxsi istifadə üçün hazırlanmış, Windows kompüterində lokal işləyən 24/7 kriptovalyuta bazar skaneri, texniki analiz mühərriki, avtomatik Telegram siqnal botu və Paper Trading laboratoriyasıdır.

## Əsas Xüsusiyyətlər

- **24/7 Lokal İcra**: Node.js + Express + SQLite (`node:sqlite`) + Python ML Worker.
- **Binance Public API & WebSocket**: 10–100 likvid USDT cütlüyü üçün real qiymətlər, avtomatik reconnect və rate limiting.
- **Texniki Analiz Mühərriki**: RSI, MACD, EMA(20/50), SMA, ATR, Bollinger Bands, ADX, Volume Analysis, Momentum, Support & Resistance (`1M`, `5M`, `15M`, `1H`, `4H`).
- **Xəbər və Sentiment Skaneri**: CoinDesk, Cointelegraph RSS və Alternative.me Fear & Greed Index (saxta xəbər yaradılmır).
- **Modular AI Engine**: Google Gemini, Ollama Local AI, XGBoost, LightGBM, Random Forest (təlim edilməmiş model proqnoz vermir).
- **Telegram Bot (Long Polling)**: İcazə siyahısı (allowlist) əsasında şəxsi söhbət təhlükəsizliyi, inline menyular, siqnal və TP/SL bildirişləri.
- **Paper Trading Lab**: Spot və Futures ayrı simulyasiya (standart 30 USDT, leverage deaktiv), komissiya, slippage, equity əyrisi.
- **Backtesting**: Look-ahead bias olmadan causal tarixi strategiya testi.

## Addım-Addım Quraşdırma (Windows)

1. **Node.js 22+** (və opsional **Python 3.11+**) quraşdırın.
2. `setup.bat` faylını işə salın (npm paketlərini, build-i, Python paketlərini və `.env` faylını hazırlayacaq).
3. `.env` faylını açın və `TELEGRAM_BOT_TOKEN` (və istəyə bağlı `GEMINI_API_KEY`) daxil edin.
4. `start.bat` faylını işə salın — brauzerdə `http://127.0.0.1:3000` açılacaq.
5. İlk girişdə administrator istifadəçi adı və şifrəsini yaradın.
6. **Telegram** bölməsindən şəxsi Telegram ID-nizi əlavə edin və bota `/start` yazın.
7. Dayandırmaq üçün `stop.bat` faylını icra edin.

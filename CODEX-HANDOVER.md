# OXINVO Təhvil-Təslim Qeydi (CODEX-HANDOVER.md)

## Tamamlanan Funksiyalar
1. **Tam Lokal Full-Stack Sistem (Node.js + Express + React + TypeScript + SQLite)**:
   - Node 22 daxili `node:sqlite` (WAL rejimi) ilə persistent saxlama, backup və restore (`data/backups/`).
   - `scrypt` şifrə hashing-i, ilk girişdə administrator hesabı yaratma ekranı, session token/Remember Me cookie və IP rate limiting.
2. **Binance Public API & WebSocket Skaneri**:
   - 10–100 likvid USDT cütlüyünün real REST skanı və `!miniTicker@arr` WebSocket axını, avtomatik reconnect və exponential backoff.
3. **Texniki Analiz və Decision Engine**:
   - RSI, MACD, EMA(20/50), SMA, ATR, Bollinger Bands, ADX, Volume, Momentum, Support/Resistance (`1M`, `5M`, `15M`, `1H`, `4H`).
   - Staleness yoxlaması, təkrar siqnal qoruması, R:R filtri, Emergency Stop və saxta confidence/siqnal olmadan işləyən qərarvermə mühərriki.
4. **Telegram Bot (Long Polling)**:
   - Backend allowlist yoxlaması, yalnız şəxsi söhbət dəstəyi, icazəsiz istifadəçilərə tam səssizlik, 8 əsas komanda (`/start`, `/status`, `/signals`, `/balance`, `/profit`, `/history`, `/market`, `/help`), inline menyular, OXINVO siqnal formatı və TP/SL bildirişləri.
5. **Paper Trading Lab & Backtesting**:
   - Spot və Futures ayrı simulyasiya (30 USDT standart balans, leverage deaktiv), komissiya, slippage, kapital kilidi, Equity Curve, Binance Demo API adapter statusu və causal walk-forward backtester.
6. **Modular AI Engine & Python Worker**:
   - Google Gemini, Ollama Local AI və `python_engine/ml_worker.py` (XGBoost, LightGBM, Random Forest). Təlim edilməmiş modellər proqnoz vermir; açarsız provayderlər `Not Configured` göstərilir.
7. **Windows Quraşdırma Skriptləri**:
   - `setup.bat`, `start.bat`, `stop.bat`, `requirements.txt`, `README.md`, `SETUP-WINDOWS.md`, `ARCHITECTURE.md`.

## İstifadəçi Tərəfindən Konfiqurasiya Edilməli Mühit Dəyişənləri
- `TELEGRAM_BOT_TOKEN`: Real Telegram bildirişləri və bot komandaları üçün `.env` faylında və ya mühit dəyişənlərində təyin edilməlidir.
- `GEMINI_API_KEY` / `OLLAMA_BASE_URL` (istəyə bağlı): AI Engine provayderləri üçün.
- Python ML paketləri (`pip install -r requirements.txt`): XGBoost / LightGBM modellərini lokalda təlim etmək üçün quraşdırılmalıdır.

## Gələcək İnkişaf Üçün Qeydlər
- **ML Real-Time İnferensiya**: `server/aiEngine.ts` daxilində `predictIfTrained` metodu hazırda təlim edilməmiş modelləri bloklayır; təlim edilmiş `.pkl` fayllarından real-time inferensiya üçün `ml_worker.py`-ə `--action predict` rejimi əlavə oluna bilər.
- **İkinci Kompüter Worker-i**: `python_engine` və `backtester` modul şəkildə ayrılıb; gələcəkdə HTTP/RPC worker servisinə köçürülə bilər.

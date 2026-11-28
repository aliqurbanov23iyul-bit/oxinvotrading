# OXINVO Arxitekturası (ARCHITECTURE.md)

## Ümumi Struktur

```
OXINVO
├── server.ts                 # Express REST API, Auth middleware, Vite/Static server
├── server/
│   ├── db.ts                 # node:sqlite (WAL), schema, settings, backup/restore
│   ├── auth.ts               # scrypt hashing, session token/cookie, IP rate limiter
│   ├── binanceService.ts     # Binance Public REST + WebSocket (!miniTicker@arr) + reconnect
│   ├── indicators.ts         # Pure TypeScript indikatorlar (RSI, MACD, EMA, ATR, BB, ADX)
│   ├── decisionEngine.ts     # Pure qerarverme (staleness, duplicate, R:R, Emergency Stop)
│   ├── newsService.ts        # CoinDesk/Cointelegraph RSS + Fear & Greed Index
│   ├── aiEngine.ts           # Modular AI (Gemini, Ollama, Python ML Worker)
│   ├── paperTradingMath.ts   # Pure komissiya, slippage, kapital kilidi hesablamaları
│   ├── paperTrading.ts       # Spot & Futures SQLite Paper Trading mühərriki
│   ├── backtester.ts         # Look-ahead bias qorumalı walk-forward backtester
│   ├── signalService.ts      # Siqnal dövrü, TP/SL izləmə, CSV ixracı
│   ├── telegramService.ts    # Long polling bot, allowlist qoruması, inline menyular
│   └── scheduler.ts          # 24/7 intervallar, PID kilidi, sistem telemetriyası
├── python_engine/
│   └── ml_worker.py          # XGBoost, LightGBM, Random Forest təlim & out-of-sample test
├── shared/
│   └── types.ts              # Backend və Frontend arasında paylaşılan TypeScript tipləri
└── src/
    ├── App.tsx               # Auth gate, Light/Dark tema, naviqasiya
    ├── components/           # LoginScreen, LayoutShell, OxinvoLogo, ToastProvider
    └── views/                # 8 əsas bölmə (Dashboard, Telegram, Bazar, AI, Siqnal, Paper, Log, Ayarlar)
```

## İkinci Kompüter (Distributed Worker) Dəstəyi

Sistem gələcəkdə ikinci kompüterə genişləndirilə bilməsi üçün modul sərhədləri ilə ayrılıb:
- **ML Training & Backtesting**: `python_engine/ml_worker.py` və `server/backtester.ts` HTTP/Queue adapterinə çevrilərək ikinci kompüterdə işlədilə bilər.
- **Lokal AI (Ollama)**: `OLLAMA_BASE_URL` dəyişəni vasitəsilə ikinci kompüterdəki GPU serverinə yönləndirilə bilər.
- **Ehtiyat Server**: SQLite backup/restore mexanizmi (`data/backups/*.db`) ehtiyat nüsxələrin köçürülməsini asanlaşdırır.

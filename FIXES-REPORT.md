# OXINVO changes

- server.ts, server/auth.ts and frontend auth components now use a single configured administrator, Argon2id and revocable HttpOnly cookies. Browser mutations require an allowed Origin and custom header.
- Binance Public data uses public-only hosts, timestamps, stream health checking, retries and rate-limit cooldown. Stale ticks and absent order-book data block fresh decisions. The optional Demo adapter checks account connectivity using signed read-only requests.
- The scanner uses closed candles. It monitors signal levels and paper trades using eligible WebSocket or REST price updates. Spot and futures simulation use separate local SQLite ledgers.
- The news service uses dated RSS, optional CryptoPanic v2 and the official BLS release calendar. Gemini and Ollama annotate setups. Python models learn next-three-bar bullishness, use a chronological holdout with a three-bar gap and require performance above the majority baseline before enabling inference. A negative bullishness result is neutral.
- Windows wrappers manage one background task with logon and crash restart. Vercel routing, lockfile and client offline status support the split deployment. The React interface retains the existing visual design.

The existing paper simulator exits at the stop or final target. TP1 and TP2 are signal milestones. Drawdown in the simulator measures realized equity. Intrabar order and missed price crossings during outages cannot be reconstructed from a later price snapshot.

# Test results

- Windows: TypeScript check and Vite production build passed against existing installed packages. The local npm package cache lacked tarballs for a fresh offline install.
- Vercel: fresh npm ci and Vite production build passed.
- The 15 local tests passed. Coverage includes indicators, decision rules, paper execution math, causal backtesting, Express authorization, CSRF, cookies, rate limiting, expiry, SPA fallback, Telegram allowlisting, RSS validation, the BLS release calendar and SQLite persistence.
- The configured administrator's password verified against the local Argon2id hash. Express integration tests use in-process HTTP objects because the execution environment denied loopback listeners. Its Windows Task Scheduler API also denied access.
- The production domain rendered the login page and /paper deep link. The mobile login fit a 390-pixel viewport. The upstream API was unavailable, so live login and dashboard testing is pending.
- Live Binance Public requests were blocked by DNS in the workspace. Telegram, Gemini, Binance Demo and CryptoPanic live integration tests need valid service credentials and a network-enabled Windows host. Python execution and live model training remain unverified.

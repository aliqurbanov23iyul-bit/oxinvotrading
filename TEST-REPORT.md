# Test coverage

- Run npm run lint for the TypeScript check and npm run build for the Vite production build.
- Run npm test after the build. It covers the existing indicators, decision rules, paper execution math and causal backtesting, plus Express authorization, CSRF, cookies, rate limiting, session expiration, SPA fallback, Telegram allowlisting, RSS validation and SQLite persistence.
- The Express integration tests use in-process HTTP objects, which lets them exercise the actual Express router where the workspace blocks loopback listeners.
- Live connectivity checks require a network-enabled Windows host. Telegram, Gemini, Binance Spot Demo and CryptoPanic live tests require valid credentials. Model training needs Python and the corresponding packages. Windows Task Scheduler registration requires access to the host task service.

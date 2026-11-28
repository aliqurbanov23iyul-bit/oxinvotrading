# OXINVO

OXINVO is a private crypto market scanner and paper-trading dashboard. Windows runs Express, Telegram, Binance market data, technical analysis, the news scanner, SQLite, backtesting and the optional Python ML worker. Vercel serves the React frontend and forwards API calls to the Windows backend through the configured HTTPS upstream.

- [Windows setup](SETUP-WINDOWS.md)
- [Environment variables](ENVIRONMENT-VARIABLES.md)
- [Optional API credentials](REQUIRED-API-KEYS.md)
- [Audit findings](AUDIT-REPORT.md) and [code changes](FIXES-REPORT.md)
- [Deployment](DEPLOYMENT-REPORT.md), [tests](TEST-REPORT.md) and [system status](SYSTEM-STATUS.md)

Use Node.js 24. Run setup.bat and start.bat on Windows, then open http://127.0.0.1:3000. Use npm run build and npm test for local checks. Keep .env, the local SQLite database and trained model artifacts out of Git.

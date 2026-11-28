# System status

- Frontend status is derived from the API response. It displays Backend Offline if the local API cannot be reached.
- Local health: http://127.0.0.1:3000/api/health. Tunnel health: https://api.oxinvo.com/api/health.
- Telegram reports Not Configured when its token is missing. The allowlist denies group and unauthorized traffic.
- Gemini, Ollama, optional news API and Binance Demo have separate connection status. Technical analysis can run independently of them.
- Binance Spot Demo only exposes a read-only account check. All orders and trade results in the app are virtual SQLite records. Futures paper trading uses no leverage.
- Python model inference depends on local training and holdout verification. A model can be inactive if its artifact is missing or evaluation fails.

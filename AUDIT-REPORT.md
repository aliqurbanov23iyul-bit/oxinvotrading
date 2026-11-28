# OXINVO audit

- GitHub main at the audit began with f24c4a3. The original local project directory held an older React/Prisma project. The signal-bot source was prepared separately to preserve those files.
- Vercel inherited an npm ci command after the source replacement removed the lockfile. The new Vite app used relative API requests without an upstream API route.
- Authentication exposed bearer tokens to JavaScript and included first-run browser account creation. Cookie mutation checks could accept a custom header alone. Missing or malformed credentials did not prevent boot.
- Market data could use persisted prices for paper trades and signal decisions could treat missing price timestamps as current. Telegram authorization existed, but private chat identity needed to match the sender.
- RSS parsing was incomplete, CryptoPanic targeted v1, Ollama lacked inference, and the ML module returned a fixed neutral direction for any saved model.
- The Windows scripts lacked crash recovery and the stop script could terminate unrelated Node processes. Initial CPU data was fabricated at 1 percent on idle or unsupported platforms.
- Existing indicator, decision, paper calculation and chronological backtest modules were retained. The backend uses SQLite on Windows. Vercel serves the frontend and proxies HTTPS API requests.

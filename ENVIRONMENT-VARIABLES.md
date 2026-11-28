# Environment variables

The frontend sends same-origin /api requests. The Vercel request proxy uses the production API_UPSTREAM_URL variable, set to https://api.oxinvo.com. Its browser-facing responses are never cached and its upstream must use HTTPS. The Windows backend reads the local .env. Keep it outside commits.

| Variable | Environment | Purpose |
| --- | --- | --- |
| ADMIN_USERNAME | Local, required | Single administrator account |
| ADMIN_PASSWORD_HASH | Local, required | Argon2id password verifier |
| PORT, APP_ORIGINS | Local | Loopback port and approved browser origins |
| OXINVO_DATA_DIR | Local, optional | SQLite, models and backups directory override |
| OXINVO_BACKGROUND | Local, optional | Set to off to leave workers stopped during diagnostics |
| PYTHON_BIN | Local, optional | Override the Python executable selected by the backend |
| GEMINI_MODEL | Local, optional | Gemini model ID |
| OLLAMA_BASE_URL, OLLAMA_MODEL | Local, optional | Local Ollama endpoint and downloaded model |
| CRYPTOPANIC_API_PLAN | Local, optional | developer, growth or enterprise |
| TELEGRAM_BOT_TOKEN, GEMINI_API_KEY, BINANCE_DEMO_API_KEY, BINANCE_DEMO_API_SECRET, CRYPTOPANIC_API_KEY | Local, optional | Credentials for the selected integrations |

ADMIN_PASSWORD_HASH was generated locally. Session tokens use 32 cryptographically random bytes and SQLite stores their SHA-256 digests. No additional JWT or session signing secret is needed.

The previous frontend API base URL and Neon integration variables are unused by this architecture. Neon data and its integration are independent from the SQLite runtime.

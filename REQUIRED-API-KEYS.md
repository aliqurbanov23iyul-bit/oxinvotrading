# Integration credentials

Place credentials for the integrations you use in the Windows project's .env, then restart the backend. Binance Public market data, RSS, market sentiment headlines and the BLS calendar need no key.

| Integration | Local variables | Obtain and test |
| --- | --- | --- |
| Telegram | TELEGRAM_BOT_TOKEN | In [BotFather](https://t.me/BotFather), use /newbot, choose the bot name and username, then save the issued token locally. Bot API is free for ordinary use. Add your numerical Telegram user ID under Telegram, send /start in a private chat, then run the dashboard test send. |
| Gemini | GEMINI_API_KEY | Sign in to [Google AI Studio](https://aistudio.google.com/app/apikey), select or create a project and create a key. Gemini has a limited free tier and paid usage. Select Gemini in settings and run the Gemini connection test in AI Engine. |
| Binance Spot Demo | BINANCE_DEMO_API_KEY, BINANCE_DEMO_API_SECRET | Sign into [Binance](https://www.binance.com/), open Demo Trading and create credentials in Demo API Key Management. Use the virtual Demo environment. While logged in to OXINVO, check /api/market/demo/status for connected. |
| CryptoPanic | CRYPTOPANIC_API_KEY | Sign into [CryptoPanic Developers](https://cryptopanic.com/developers/api/), obtain a key for your plan and set CRYPTOPANIC_API_PLAN if different from developer. Review current plan limits there. Run a news scan and check the scanner result. RSS is a free keyless alternative. |
| Cloudflare Tunnel | Tunnel connector token | Sign into [Cloudflare](https://one.dash.cloudflare.com/), create a remotely managed tunnel, register api.oxinvo.com with upstream http://127.0.0.1:3000 and install its Windows connector using the token shown by Cloudflare. The token belongs to cloudflared, outside app variables. Verify https://api.oxinvo.com/api/health. |

Ollama uses no API key. Install or launch [Ollama](https://ollama.com/), pull your preferred model, set OLLAMA_BASE_URL to http://127.0.0.1:11434 and OLLAMA_MODEL to the installed model. Run the Ollama connection test. No separate news or sentiment API subscription is needed for the built-in sources.

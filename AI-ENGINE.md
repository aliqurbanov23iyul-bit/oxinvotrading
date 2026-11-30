# OXINVO AI Engine

The Windows OXINVO backend runs the engine. Windows Control Center starts and stops it with the existing backend process. The Vercel deployment serves the existing UI and forwards authenticated AI report requests to that backend. The gateway rejects credential writes. On the Windows host, open http://127.0.0.1:3000/#ai-management to manage credentials. Each API key is encrypted locally using the existing OXINVO vault. Revoke any credential previously pasted into a chat and enter its replacement locally.

## Framework evaluation

- TauricResearch TradingAgents v1.0.1 uses the Apache 2.0 license. The current upstream package is a Node/TypeScript CLI. Its documented quickstart uses a Tauric account and its filings, financial data and news integration. The Windows execution environment could not resolve the npm registry, so its distribution could not be installed or tested here. OXINVO uses its own bounded analyst/debate/risk workflow, with Binance and local SQLite as the source of truth.
- BerriAI LiteLLM v1.111.1 publishes a Python SDK under MIT. No usable local Python interpreter was available in the execution environment. The implemented fallback uses the existing Node backend, an ordered model registry, per-model daily and minute limits, provider cooldowns and recorded usage. No separate paid framework service is needed.

## Runtime behavior

- FAST attempts one usable model. SMART requires a different model for the review when one is available. If no independent model is usable, the review falls back to local rules. COUNCIL is bounded to one pass through the analyst, scenario, critic, risk and director stages. AUTO chooses a mode using fresh market facts and eligible external model capacity.
- The deterministic market data and risk engine own the decision, entry, stop, targets and virtual size. Stale market data produces WAIT. The AI never opens or closes an order. The workflow reads historical signals and backtests. Paper sizing is advisory and makes no writes to the virtual account.
- Local Ollama accepts installed local models. OpenRouter completions are restricted to named free routes and send a zero-price routing limit. DeepSeek, Mistral AI, NVIDIA NIM and OpenAI have read-only authenticated model catalog probes. The UI displays prices returned by the catalog and links to official pricing when the API omits them. Paid or unverified billing routes cannot generate completions in this release.
- Usage shows reported tokens and costs when present. Performance compares successful completions, errors and average latency. It does not estimate model profitability.
- Authorized Telegram users can send plain text or use `/ask`, `/fast`, `/smart`, `/council` and `/auto`. These use the same local AI service as the website.

# Running OXINVO on Windows

1. Use Node.js 24. The optional ML worker needs Python 3.11+.
2. Run setup.bat from the project folder. It installs the lockfile dependencies, builds Vite, creates the local env template if needed, and registers the background task. Keep any configured local .env and data directory when updating.
3. Run start.bat. Run status.bat to confirm the worker and local health route. Open http://127.0.0.1:3000. Use stop.bat and restart.bat to control the same task.
4. Register api.oxinvo.com in Cloudflare Tunnel with upstream http://127.0.0.1:3000 and install its Windows service. Verify the API health URL before testing the public login.
5. Configure optional credentials using REQUIRED-API-KEYS.md and restart the task.

The scheduled task uses the current Windows user, launches at sign-in and can restart after a failure. For startup before sign-in, run `powershell -File runtime.ps1 InstallAtBoot` in an interactive Windows terminal and enter the Windows account password in the Windows credential prompt. For Cloudflare, install the remotely managed connector as a Windows service from its dashboard command. Set the tunnel to route only `api.oxinvo.com` to `http://127.0.0.1:3000`. Closing the browser leaves the task running. Signing out, sleeping or powering off can make the local worker unavailable. For foreground diagnosis run npm start from the project folder. Logs and SQLite data are in data/.

# Windows quraşdırması

1. Node.js 24 LTS tələb olunur. Eyni qovluqda `setup.bat` asılılıqları quraşdırır, Vite build yaradır və SQLite sxemini hazırlayır.
2. Əvvəlki `../current-signal-bot/.env` faylında administrator adı və Argon2id şifrə heşi varsa, ilk başlanğıcda yalnız həmin dəyərlər istifadə olunur. Alternativ olaraq təmiz `.env` faylında `ADMIN_USERNAME` və `ADMIN_PASSWORD_HASH` təyin et. Şifrə heşi interaktiv `node scripts/admin-hash.mjs` əmri ilə yaradıla bilər. `.env.example` konfiqurasiya adlarını göstərir.
3. Telegram üçün `.env` faylında `TELEGRAM_BOT_TOKEN` saxlanılır. İcazəli şəxsi Telegram ID-lərini terminalın Ayarlar bölməsində və ya ilkin `TELEGRAM_ALLOWED_IDS` dəyərində təyin et. Telegram-da istifadəçi bota bir dəfə `/start` yazır.
4. `start.bat` işə salındıqdan sonra `status.bat` və lokal paneli yoxla. `stop.bat` idarə olunan prosesə səliqəli dayanma siqnalı verir. `restart.bat` bu iki əməliyyatı icra edir.
5. `startup.bat` Windows istifadəçisi daxil olduqda supervisor-u gizli işə salan giriş yaradır. Bu seçim Windows-a daxil olunandan sonra işləyir.
6. Cloudflare üçün ilkin qəbul meyarı `http://127.0.0.1:3000/api/health` ünvanından HTTP 200 və real administrator girişidir. Sonra mövcud tuneldə `oxinvo.com` üçün HTTP origin kimi `127.0.0.1:3000` seçilir. MX və TXT qeydləri olduğu kimi saxlanılır. Dəyişiklikdən sonra HTTPS və administrator sessiyası ayrıca yoxlanılır.

`npm run build`, `npm run typecheck`, `npm run lint` və `npm test` lokal yoxlamalardır. `node scripts/live.mjs` Binance REST, WebSocket və Telegram şəbəkə çıxışını yoxlayır. Canlı bot əmrləri və mesaj çatdırılması ayrıca etibarlı token və icazəli hesabla yoxlanılır.

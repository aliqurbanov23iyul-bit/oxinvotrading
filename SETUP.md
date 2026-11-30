# Windows quraşdırması

1. Node.js 24 LTS tələb olunur. Eyni qovluqda `setup.bat` asılılıqları quraşdırır, Vite build yaradır və SQLite sxemini hazırlayır.
2. Əvvəlki `../current-signal-bot/.env` faylında administrator adı və Argon2id şifrə heşi varsa, ilk başlanğıcda yalnız həmin dəyərlər istifadə olunur. Alternativ olaraq təmiz `.env` faylında `ADMIN_USERNAME` və `ADMIN_PASSWORD_HASH` təyin et. Şifrə heşi interaktiv `node scripts/admin-hash.mjs` əmri ilə yaradıla bilər. `.env.example` konfiqurasiya adlarını göstərir.
3. Telegram üçün `configure-telegram.bat` faylını adi Windows sessiyasında işə sal. Tokeni görünməyən sorğuya, icazəli şəxsi ID-ləri növbəti sorğuya daxil et. Konfiqurasiya istifadəçi profilinin `%LOCALAPPDATA%\OXINVO\telegram.env` faylında qalır. Həmin faylın ID siyahısı terminalda yalnız oxunur. Telegram-da hər icazəli istifadəçi bota bir dəfə `/start` yazmalıdır. Terminalın Telegram bölməsində tokeni və mesaj çatdırılmasını ayrı düymələrlə yoxlamaq mümkündür.
4. `start.bat` işə salındıqdan sonra `status.bat` və lokal paneli yoxla. `stop.bat` idarə olunan prosesə səliqəli dayanma siqnalı verir. `restart.bat` bu iki əməliyyatı icra edir.
5. `startup.bat` Windows istifadəçisi daxil olduqda supervisor-u gizli işə salan giriş yaradır. Bu seçim Windows-a daxil olunandan sonra işləyir.
6. Cloudflare üçün ilkin qəbul meyarı `http://127.0.0.1:3000/api/health` ünvanından HTTP 200 və real administrator girişidir. Sonra mövcud tuneldə `oxinvo.com` üçün HTTP origin kimi `127.0.0.1:3000` seçilir. MX və TXT qeydləri olduğu kimi saxlanılır. Dəyişiklikdən sonra HTTPS və administrator sessiyası ayrıca yoxlanılır.

`verify-windows.bat` setup, build, TypeScript, ESLint və testləri icra edir. Bu yoxlamalar keçdikdən sonra idarə olunan restart aparır, istifadəçi girişində başladılmanı qeydiyyatdan keçirir və canlı Binance ilə izolə edilmiş 30 USDT hesabında ticarət yoxlamasını icra edir. Brauzerdə administrator girişi, Telegram əmri və mesajın qəbulu ayrıca yoxlanılır. `node scripts/live.mjs` Binance REST, WebSocket və Telegram şəbəkə çıxışını yoxlayır. Canlı bot əmrləri və mesaj çatdırılması ayrıca etibarlı token və icazəli hesabla yoxlanılır.


### Telegram analizi və Ollama

Telegram-da `/start` menyunu açır. Ayarlarda dil, skaner, analiz izahı və dörd bildiriş kateqoriyası idarə olunur. Yeni siqnal bildirişində minimum 80 analiz balı tələb olunur. Skaner xəbərdarlığı üç ardıcıl uğursuz bazar yoxlamasından sonra göndərilir.

Ollama seçildikdə OXINVO lokal quraşdırılmış modeli axtarır. `OXINVO_OLLAMA_MODEL` könüllü olaraq mövcud modelin adını təyin edir. Model yalnız hesablanmış sübutların identifikatorlarını seçir. Azərbaycan dilində mətn və bütün qiymət səviyyələri OXINVO-da hazırlanır. Ollama əlçatan olmadıqda qayda əsaslı izah işləyir.

`node scripts/verify-telegram.mjs` aktiv botun identifikasiyasını və əmr menyusunu yoxlayır, sonra allowlist-də ilk şəxsi hesaba bir sınaq bildirişi göndərir.

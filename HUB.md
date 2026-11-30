# OXINVO idarəetmə paneli

Lokal OXINVO Windows Control Center qısayolu backend-in başlanmasını, dayanmasını və restartını idarə edir. Admin panelində System Control bölməsi skaneri dayandırır və bərpa edir. Bu əməliyyat gələcək skanları və avtomatik siqnalları idarə edir. Mövcud Paper Trading mövqelərinin risk nəzarəti işləməyə davam edir.

## AI rejimləri

- FAST canlı Binance şamlarını və SQLite-dakı mövzuya uyğun xəbərləri yerli qaydalarla işləyir.
- SMART eyni məlumatla direktorun şərhini hazırlayır. Əlçatan model olmadıqda yerli şablon işləyir.
- COUNCIL texniki, xəbər və strategiya qeydlərini hazırlayır. Risk meneceri onları müqayisə edir. Direktor risk qeydi və digər analitiklərin mövqeyi əsasında yekun yazır.
- AI Chat seçilmiş Binance cütünün bazar kontekstindən istifadə edir. Söhbət sessiyasının son mesajları hər sorğu ilə göndərilir. Xarici OpenRouter modelini aktiv etdikdə bu məzmun həmin provayderlə paylaşılır.

Siqnal istiqaməti, bal, giriş zonası, stop və hədəfləri yerli mühərrik hesablayır. Council hesabatı ticarət açmır və Telegram-a avtomatik siqnal göndərmir. Council hesabatı SQLite-da saxlanılır.

AI Management bölməsində OpenRouter açarını daxil etmək və yalnız `openrouter/free` və provayder kataloqundakı `provider/model:free` identifikatorlarını əlavə etmək mümkündür. Modelin adı canlı kataloqda mövcud olmalıdır. Lokal Ollama üçün kompüterdə əvvəlcədən quraşdırılmış modelin adını daxil et. İlk açılış ləngdirsə «Lokal modeli hazırla» düyməsi modeli arxa planda yükləyir. Gündəlik istifadə sıfırlanması UTC gecə yarısıdır. AI açarı SQLite-a şifrələnmiş şəkildə yazılır. Açmaq üçün istifadəçinin Windows profilindəki `%LOCALAPPDATA%\OXINVO\ai-vault.key` faylı və ya əvvəlcədən təyin edilmiş `OXINVO_AI_MASTER_KEY` tələb olunur. Başqa kompüterə köçürərkən açarı bazadan ayrı saxla.

## Vercel və Cloudflare

Vercel Vite frontend-i və eyni origin-dən işləyən API gateway-i xidmətə verir. Gateway yalnız `https://api.oxinvo.com` üzərindən lokal backend-ə sorğu göndərir. Cloudflare Tunnel-də həmin hostname `http://127.0.0.1:3000` xidmətinə yönəlməlidir. Vercel-də OXINVO admin məlumatları, SQLite və model açarları üçün konfiqurasiya tələb olunmur. Backend cavab verməyəndə gateway `503` və `status: offline` qaytarır, brauzer OFFLINE göstərir.

Canlı yoxlamada əvvəlcə lokal `/api/health`, sonra tunel və domen üzərindən həmin endpoint və `/api/auth/status` yoxlanılır. Administrator daxil olduqdan sonra Council-in FAST rejimi ilə canlı analiz, lokal Ollama və ya pulsuz OpenRouter ilə isə SMART/COUNCIL sınaqdan keçirilir. Real provayder testi üçün işlək lokal model və ya istifadəçinin OpenRouter açarı tələb olunur.


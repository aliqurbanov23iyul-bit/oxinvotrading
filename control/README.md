# OXINVO Control Center

`OXINVO-Control-Center.exe` faylını `oxinvo-local` qovluğundan aç. İlk açılış masaüstündə **OXINVO Control Center** qısayolunu yaradır. Pəncərəni bağlamaq paneli Windows bildiriş sahəsinə keçirir. Bildiriş sahəsindəki menyudan idarəetmə düymələri əlçatandır.

- START mövcud Windows supervisor-u işə salır və lokal HTTP yoxlamasını gözləyir.
- STOP həmin supervisor və onun OXINVO backend-ini səliqəli dayandırır. Windows Cloudflare xidməti başqa marşrutlara da xidmət göstərə bildiyi üçün ayrıca xidmət olaraq idarə olunur.
- PAUSE avtomatik bazar skanını və yeni avtomatik siqnalları dayandırır. Panel, Telegram menyusu və virtual hesab qoruyucu izləməsi işləməyə davam edir.
- RESUME avtomatik skanı yenidən aktivləşdirir.
- Ayarlarda Telegram tokeni, istifadəçi allowlist-i və Windows-a daxil olanda avtomatik başlatma idarə olunur. Ətraflı skan və sistem ayarları qorunan lokal paneldədir.

Backend ilə idarəetmə əlaqəsi yalnız həmin Windows istifadəçisinin `%LOCALAPPDATA%\OXINVO\Control` qovluğundadır. Bu kanal internet marşrutu deyil. Əvvəlki `OXINVO-Local.vbs` giriş elementi tanındıqda əvvəlcə yeni qısayol yazılır, sonra köhnə fayl `%LOCALAPPDATA%\OXINVO\StartupBackup` altına köçürülür. Başqa başladıcılar seçilmir.

Mənbədən EXE yaratmaq üçün `control/build.ps1` Windows-un .NET Framework kompilyatorundan istifadə edir. İdarəetmə proqramı üçün ayrıca server və ya aylıq ödəniş yoxdur.

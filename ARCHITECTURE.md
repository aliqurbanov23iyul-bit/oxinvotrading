# Arxitektura

`oxinvo.com` domeni üçün nəzərdə tutulan marşrut Cloudflare Tunnel → Windows üzərində `127.0.0.1:3000` → Express → Vite frontend, same-origin API və SQLite-dır. Yalnız `dist` qovluğu HTTP üzərindən təqdim olunur.

- Express administrator sessiyalarını SQLite-da saxlayır. Helmet təhlükəsizlik başlıqlarını, Zod isə API girişlərini və Telegram cavablarının istifadə olunan sahələrini yoxlayır. Argon2id heş, HttpOnly və SameSite sessiya kukisi, origin və CSRF yoxlaması, vaxtı bitən sessiyalar və giriş limiti tətbiq olunur.
- TradingView Lightweight Charts terminalda şamlar, həcm, EMA, siqnal markerləri və virtual kapital qrafikini göstərir.
- Binance Spot REST və WebSocket ictimai məlumatları oxuyur. Köhnə qiymətlər portfel qiymətləndirilməsində istifadə edilmir.
- Analiz mühərriki bağlanmış şamlarla işləyir. Bir neçə zaman intervalı və son xəbərlərin istiqaməti analiz balına təsir edə bilər. Bu bal kalibrə edilmiş ehtimal deyil.
- Paper Trading hər mövqe üçün risk ölçüsü, virtual 1× marja, komissiya və qiymət sürüşməsi hesablayır. Günlük limit UTC üzrə reallaşmış zərərə əsaslanır.
- Avtomatik bağlanışlar girişdən sonrakı tam, bağlanmış 1 dəqiqəlik şamlarla qiymətləndirilir. Girişin daxil olduğu natamam şam buraxılır. Bir tam şamda həm stop, həm hədəf görünürsə, stop əvvəl icra olunur. Stop səviyyəsi açılışda keçilibsə, daha əlverişsiz açılış qiyməti tətbiq olunur. Backtest siqnalı yalnız növbəti şamın açılışında girişə çevirir.
- Telegram polling şəxsi söhbətdə göndərənin və söhbətin ID-sini yoxlayır. Bildiriş jurnalı eyni hadisə və alıcı kombinasiyasını təkrar göndərişdən qoruyur.
- SQLite WAL və 5 saniyəlik busy timeout ilə açılır. Backup SQLite backup API-sindən istifadə edir. Son 14 ehtiyat nüsxə saxlanır.

`.env`, verilənlər bazası, ehtiyatlar, build və runtime jurnalları Git-dən istisna edilir.

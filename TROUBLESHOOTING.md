# Diaqnostika

| Əlamət | Yoxlama |
| --- | --- |
| `start.bat` HTTP 200 təsdiqləmir | `status.bat` və `diagnose.bat` ilə PID, port və jurnalı yoxla. Digər proqram 3000 portunu tutursa, onun aidiyyətini müəyyənləşdir. |
| Panel açılır, giriş 401 qaytarır | Administrator adını və şifrəni yoxla. Təkrar uğursuz cəhdlər 15 dəqiqəlik blok yaradır. |
| Binance boşdur | `node scripts/live.mjs` nəticəsində REST, WebSocket və DNS xətalarını yoxla. Hesablamalar üçün Binance məlumatı tələb olunur. |
| Telegram hazır görünmür | Tokeni və icazəli şəxsi ID-ni yoxla. Başqa bir prosesin eyni bot üçün polling etmədiyini təsdiqlə. |
| Domen 502 və ya tunel xətası göstərir | Əvvəl lokal HTTP 200-ü təsdiqlə. Sonra tunelin Healthy vəziyyətini və origin ünvanını yoxla. |
| SQLite kilidi | Supervisor PID və backend proseslərini yoxla. `backup.bat` SQLite ehtiyatı yaradır. SQLite faylını silmək problem diaqnostikasını və bərpanı çətinləşdirir. |
| Sandbox `EACCES` qaytarır | Windows istifadəçi sessiyasında həmin yoxlamanı təkrar et. İcra mühitinin TCP və Startup icazələri runtime xətasından ayrı qiymətləndirilir. |


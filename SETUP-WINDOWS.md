# Windows Quraşdırma Təlimatı (SETUP-WINDOWS.md)

## Tələblər
- Windows 10 / Windows 11 (64-bit)
- **Node.js v22.12+** (daxili `node:sqlite` modulu üçün vacibdir)
- **Python 3.11+** (yalnız ML modellərinin təlimi üçün; texniki analiz Python olmadan da işləyir)

## Quraşdırma Addımları

1. Terminal (CMD və ya PowerShell) açın və layihə qovluğuna keçin.
2. `setup.bat` icra edin:
   ```bat
   setup.bat
   ```
3. `.env` faylını konfiqurasiya edin:
   - `HOST=127.0.0.1` (yalnız lokal giriş üçün)
   - `PORT=3000`
   - `TELEGRAM_BOT_TOKEN=...` (@BotFather-dən alınan token)
   - `GEMINI_API_KEY=...` (istəyə bağlı)
   - `PYTHON_BIN=python` (Windows-da adətən `python` olur)
4. Sistemə başlamaq üçün:
   ```bat
   start.bat
   ```
5. Brauzer bağlansa belə backend prosesi arxa planda 24/7 işləməyə davam edəcək.
6. Bütün prosesləri dayandırmaq üçün:
   ```bat
   stop.bat
   ```

## Təhlükəsizlik Qeydləri
- Heç vaxt `.env` faylını paylaşmayın.
- Administrator şifrəsi SQLite bazasında `scrypt` + unikal duz (salt) ilə hash olunur.
- Real Binance pul əməliyyatları sistemdə tamamilə deaktivdir.

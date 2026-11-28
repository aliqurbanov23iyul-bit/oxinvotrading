# OXINVO Test Hesabatı (TEST-REPORT.md)

## 1. Avtomatlaşdırılmış Backend Unit Testləri (`node:test`)
- **Test runner**: `npx tsx --test server/*.test.ts`
- **Əhatə olunan modullar**:
  - `server/indicators.test.ts`: EMA, RSI, MACD, Bollinger Bands, ATR və explainable texniki strategiya qiymətləndirməsi.
  - `server/decisionEngine.test.ts`: Köhnəlmiş bazar məlumatı filtri, Emergency Stop bloklaması, LONG/SHORT siqnal + TP1/TP2/TP3/SL/R:R hesablamaları.
  - `server/paperTradingMath.test.ts`: Minimum 5 USDT yoxlaması, sərbəst kapital bloklaması (kapitalın təkrar istifadəsinin qarşısı), komissiya + slippage və TP/SL triggerləri.
  - `server/backtester.test.ts`: Look-ahead bias olmadan causal walk-forward tarixi simulyasiya.
- **Nəticə**: 10 / 10 test uğurla keçdi.

## 2. TypeScript və Build Yoxlaması
- `npm run lint` (`tsc --noEmit`): 0 xəta.
- `npm run build` (`vite build`): Uğurlu production build.

## 3. Real Brauzer və End-to-End Yoxlamalar (`playwright-cli`)
- **Giriş & İlkin Quraşdırma**: `scrypt` hashing ilə administrator hesabının yaradılması və session autentifikasiyası yoxlanıldı.
- **Canlı Binance Public API & WebSocket**: 60 likvid USDT cütlüyünün skanı, canlı qiymət axını və `İndi analiz et` ilə real texniki siqnalların (`ETHUSDT`, `LINKUSDT`, `ADAUSDT`) generasiyası + avtomatik Paper Trading əməliyyatlarının açılması təsdiqləndi.
- **News Scanner**: `Fear & Greed Index` və real RSS oxuması işləkdir.
- **Light / Dark Mode & Mobil Uyğunluq (`390x844`)**: Bütün 8 bölmə (`Ana panel`, `Telegram`, `Bazar analizi`, `AI Engine`, `Siqnallar`, `Paper Trading`, `Sistem logları`, `Ayarlar`) sıfır konsol xətası ilə yoxlanıldı.

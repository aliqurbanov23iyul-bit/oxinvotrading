import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  createDatabaseBackup,
  db,
  getSettings,
  initDatabase,
  listDatabaseBackups,
  restoreDatabaseBackup,
  saveSettings,
  writeSystemLog,
} from './server/db';
import {
  authenticateCredentials, clearLoginFailures, clearSessionCookies, checkRateLimit, createSession,
  extractSessionToken, loginBuckets, protectMutation, recordLoginFailure, requireAuth, revokeSession,
  validateAuthConfiguration, verifySessionToken,
} from './server/auth';
import { binanceService } from './server/binanceService';
import { checkBinanceDemo } from './server/binanceDemo';
import { newsService } from './server/newsService';
import {
  analyzeSymbolAndMaybeEmitSignal,
  cancelSignal,
  exportSignalsCsv,
  getActiveSignals,
  getSignals,
} from './server/signalService';
import {
  closePaperTrade,
  getPaperSummary,
  openPaperTrade,
  resetPaperAccount,
  setPaperBalance,
} from './server/paperTrading';
import { executeLiveBacktest } from './server/backtester';
import { telegramService } from './server/telegramService';
import { aiEngine } from './server/aiEngine';
import { scheduler } from './server/scheduler';
import type { PaperMode } from './shared/types';
import { parseSettings, parseSymbol, parseTimeframe } from './server/requestValidation';

export async function createApp(isProd = true) {
  validateAuthConfiguration();
  initDatabase();
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.disable('x-powered-by');
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  }, protectMutation);

  app.get('/api/health', (_req, res) => {
    try {
      db.prepare('SELECT COUNT(*) FROM settings').get();
      res.json({ status: 'online' });
    } catch {
      res.status(503).json({ status: 'offline' });
    }
  });
  app.get('/api/auth/status', (req, res) => {
    const session = verifySessionToken(extractSessionToken(req));
    res.json({ authenticated: Boolean(session), username: session?.username ?? null });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password, rememberMe } = req.body ?? {};
    if (typeof username !== 'string' || !/^[\w.-]{3,32}$/.test(username.trim()) ||
      typeof password !== 'string' || password.length < 1 || password.length > 256 ||
      typeof rememberMe !== 'boolean') {
      res.status(400).json({ error: 'Giriş məlumatlarının formatı yanlışdır.' });
      return;
    }
    const buckets = loginBuckets(req);
    const retryAfter = checkRateLimit(buckets);
    if (retryAfter > 0) {
      res.setHeader('Retry-After', retryAfter);
      res.status(429).json({ error: 'Çox sayda uğursuz cəhd. Bir qədər sonra yenidən yoxlayın.' });
      return;
    }
    const user = authenticateCredentials(username.trim(), password);
    if (!user) {
      recordLoginFailure(buckets);
      res.status(401).json({ error: 'İstifadəçi adı və ya şifrə yanlışdır.' });
      return;
    }
    clearLoginFailures(buckets);
    const previous = extractSessionToken(req);
    if (previous) revokeSession(previous);
    const expiresAt = createSession(req, res, user, rememberMe);
    res.json({ username: user, expiresAt });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractSessionToken(req);
    if (token) revokeSession(token);
    clearSessionCookies(res);
    res.json({ ok: true });
  });

  app.use('/api', requireAuth);

  // Dashboard summary
  app.get('/api/dashboard', (_req, res) => {
    const settings = getSettings();
    const stats = scheduler.getTodayStats();
    const telemetry = scheduler.getSystemTelemetry();
    const modules = scheduler.getModuleHealthList();
    const recentSignals = getSignals({ limit: 8 });
    const recentLogs = db
      .prepare(`SELECT * FROM system_logs ORDER BY id DESC LIMIT 12`)
      .all() as Array<Record<string, unknown>>;

    res.json({
      botRunning: scheduler.botRunning,
      analysisRunning: scheduler.analysisRunning,
      emergencyStop: settings.emergencyStop,
      trackedCoins: binanceService.status.trackedCount || binanceService.getCachedMarketCoins().length,
      lastAnalysisAt: scheduler.lastAnalysisAt,
      stats,
      telemetry,
      modules,
      recentSignals,
      recentActivities: recentLogs.map((l) => ({
        id: Number(l.id),
        level: String(l.level),
        module: String(l.module),
        message: String(l.message),
        createdAt: String(l.created_at),
      })),
    });
  });

  // Bot control actions
  app.post('/api/control/bot/start', (_req, res) => {
    scheduler.startBot();
    res.json({ ok: true, botRunning: scheduler.botRunning });
  });

  app.post('/api/control/bot/stop', (_req, res) => {
    scheduler.stopBot();
    res.json({ ok: true, botRunning: scheduler.botRunning });
  });

  app.post('/api/control/analysis/start', (_req, res) => {
    scheduler.startAnalysis();
    res.json({ ok: true, analysisRunning: scheduler.analysisRunning });
  });

  app.post('/api/control/analysis/stop', (_req, res) => {
    scheduler.stopAnalysis();
    res.json({ ok: true, analysisRunning: scheduler.analysisRunning });
  });

  app.post('/api/control/analyze-now', async (req, res) => {
    try {
      const tf = parseTimeframe(req.body?.timeframe ?? '15m');
      await scheduler.runMarketScan();
      const result = await scheduler.runFullAnalysisCycle(tf);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Analiz xətası.' });
    }
  });

  app.post('/api/control/emergency-stop', (req, res) => {
    if (typeof req.body?.enable !== 'boolean') return res.status(400).json({ error: 'enable boolean olmalıdır.' });
    const enable = req.body.enable;
    scheduler.triggerEmergencyStop(enable);
    res.json({ ok: true, emergencyStop: enable });
  });

  // Telegram endpoints (token never sent to frontend)
  app.get('/api/telegram', (_req, res) => {
    res.json({
      status: telegramService.status,
      allowlist: telegramService.getAllowlist(),
      messages: telegramService.getMessageHistory(60),
    });
  });

  app.post('/api/telegram/allowlist', (req, res) => {
    try {
      const { telegramId, label } = req.body as { telegramId?: string; label?: string };
      const entry = telegramService.addAllowlistId(String(telegramId || ''), String(label || ''));
      res.json({ ok: true, entry });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Əlavə edilmədi.' });
    }
  });

  app.patch('/api/telegram/allowlist/:telegramId', (req, res) => {
    if (typeof req.body?.isActive !== 'boolean') return res.status(400).json({ error: 'isActive boolean olmalıdır.' });
    const isActive = req.body.isActive;
    telegramService.toggleAllowlistId(req.params.telegramId, isActive);
    res.json({ ok: true });
  });

  app.delete('/api/telegram/allowlist/:telegramId', (req, res) => {
    telegramService.deleteAllowlistId(req.params.telegramId);
    res.json({ ok: true });
  });

  app.post('/api/telegram/test', async (req, res) => {
    const telegramId = String(req.body?.telegramId || '');
    if (!telegramId) {
      const firstActive = telegramService.getAllowlist().find((a) => a.isActive);
      if (!firstActive) {
        res.status(400).json({ error: 'Test mesajı üçün aktiv Telegram ID tapılmadı.' });
        return;
      }
      const r = await telegramService.sendTestMessage(firstActive.telegramId);
      res.status(r.ok ? 200 : 400).json(r);
      return;
    }
    const r = await telegramService.sendTestMessage(telegramId);
    res.status(r.ok ? 200 : 400).json(r);
  });

  app.get('/api/market/demo/status', async (_req, res) => {
    try {
      res.json(await checkBinanceDemo());
    } catch {
      res.status(502).json({ status: 'offline', error: 'Binance Demo bağlantısı təsdiqlənmədi.' });
    }
  });

  // Market & Technical Analysis & News & Backtesting
  app.get('/api/market', (_req, res) => {
    res.json({
      coins: binanceService.getCachedMarketCoins(),
      binanceStatus: binanceService.status,
      news: newsService.getLatestNews(30),
      newsStatus: newsService.state,
    });
  });

  app.post('/api/market/scan', async (_req, res) => {
    try {
      const coins = await binanceService.scanTopPairs();
      res.json({ ok: true, coins, binanceStatus: binanceService.status });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Binance API əlçatan deyil.' });
    }
  });

  app.post('/api/market/analyze-coin', async (req, res) => {
    try {
      const symbol = parseSymbol(req.body?.symbol ?? 'BTCUSDT');
      const timeframe = parseTimeframe(req.body?.timeframe ?? '15m');
      const result = await analyzeSymbolAndMaybeEmitSignal(symbol, timeframe);
      res.json({ ok: true, result });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Coin analizi alınmadı.' });
    }
  });

  app.post('/api/news/scan', async (_req, res) => {
    const status = await newsService.scanNewsAndSentiment();
    res.json({ ok: true, status, news: newsService.getLatestNews(30) });
  });

  app.post('/api/backtest', async (req, res) => {
    try {
      const result = await executeLiveBacktest(req.body);
      res.json({ ok: true, result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Backtest icra edilə bilmədi.' });
    }
  });

  // AI Engine
  app.get('/api/ai', (_req, res) => {
    const decisions = db
      .prepare(`SELECT * FROM ai_decisions ORDER BY id DESC LIMIT 20`)
      .all() as Array<Record<string, unknown>>;
    res.json({
      modules: aiEngine.getModuleCards(),
      decisions,
    });
  });

  app.post('/api/ai/test/:moduleId', async (req, res) => {
    const result = await aiEngine.testConnection(req.params.moduleId);
    res.json(result);
  });

  app.post('/api/ai/train', async (req, res) => {
    try {
      const modelType = req.body?.modelType as 'xgboost' | 'lightgbm' | 'random_forest';
      const symbol = parseSymbol(req.body?.symbol ?? 'BTCUSDT');
      const result = await aiEngine.trainMLModel(modelType, symbol);
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : 'Model təlimi xətası.' });
    }
  });

  // Signals History
  app.get('/api/signals', (req, res) => {
    const signals = getSignals({
      search: req.query.search as string | undefined,
      status: req.query.status as string | undefined,
      from: req.query.from as string | undefined,
      to: req.query.to as string | undefined,
    });
    res.json({ signals, activeCount: getActiveSignals().length });
  });

  app.post('/api/signals/:uid/cancel', (req, res) => {
    const updated = cancelSignal(req.params.uid);
    res.json({ ok: Boolean(updated), signal: updated });
  });

  app.get('/api/signals/export/csv', (_req, res) => {
    const csv = exportSignalsCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="oxinvo-signals.csv"');
    res.send('\uFEFF' + csv);
  });

  // Paper Trading Lab
  app.get('/api/paper', (req, res) => {
    const mode: PaperMode = req.query.mode === 'futures' ? 'futures' : 'spot';
    res.json(getPaperSummary(mode));
  });

  app.post('/api/paper/balance', (req, res) => {
    try {
      const mode: PaperMode = req.body?.mode === 'futures' ? 'futures' : 'spot';
      const balance = Number(req.body?.balance);
      const account = setPaperBalance(mode, balance);
      res.json({ ok: true, account });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Balans dəyişdirilmədi.' });
    }
  });

  app.post('/api/paper/reset', (req, res) => {
    const mode: PaperMode = req.body?.mode === 'futures' ? 'futures' : 'spot';
    const account = resetPaperAccount(mode, 30);
    res.json({ ok: true, account });
  });

  app.post('/api/paper/open', (req, res) => {
    try {
      const { mode, symbol, direction, notionalUsdt } = req.body as {
        mode: PaperMode;
        symbol: string;
        direction: 'LONG' | 'SHORT';
        notionalUsdt: number;
      };
      const cleanSym = parseSymbol(symbol ?? 'BTCUSDT');
      const price = binanceService.getFreshPrice(cleanSym)?.price;
      if (!price || price <= 0) {
        res.status(400).json({ error: `${cleanSym} üçün cari bazar qiyməti mövcud deyil. Əvvəlcə bazar skanı edin.` });
        return;
      }
      if (direction !== 'LONG' && direction !== 'SHORT') throw new Error('İstiqamət yanlışdır.');
      const tp1 = direction === 'LONG' ? price * 1.012 : price * 0.988;
      const tp2 = direction === 'LONG' ? price * 1.022 : price * 0.978;
      const tp3 = direction === 'LONG' ? price * 1.035 : price * 0.965;
      const sl = direction === 'LONG' ? price * 0.988 : price * 1.012;

      const trade = openPaperTrade({
        mode: mode === 'futures' ? 'futures' : 'spot',
        symbol: cleanSym,
        direction: direction === 'SHORT' ? 'SHORT' : 'LONG',
        rawPrice: price,
        notionalUsdt: Number(notionalUsdt ?? 10),
        tp1,
        tp2,
        tp3,
        sl,
      });
      res.json({ ok: true, trade });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Əməliyyat açılmadı.' });
    }
  });

  app.post('/api/paper/close/:id', (req, res) => {
    try {
      const tradeId = Number(req.params.id);
      const trades = getPaperSummary('spot').openTrades.concat(getPaperSummary('futures').openTrades);
      const target = trades.find((t) => t.id === tradeId);
      if (!target) {
        res.status(404).json({ error: 'Açıq əməliyyat tapılmadı.' });
        return;
      }
      const exitPrice = binanceService.getFreshPrice(target.symbol)?.price;
      if (exitPrice === undefined) {
        res.status(503).json({ error: 'Cari bazar qiyməti alınmadı. Əməliyyat açıq saxlanıldı.' });
        return;
      }
      const closed = closePaperTrade(tradeId, exitPrice, 'Manual Close');
      res.json({ ok: true, trade: closed });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Əməliyyat bağlanmadı.' });
    }
  });

  // Logs & Monitoring & Database Backups
  app.get('/api/system', (req, res) => {
    const level = (req.query.level as string) || 'ALL';
    const from = (req.query.from as string) || '';
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (level !== 'ALL') {
      clauses.push(`level = ?`);
      params.push(level);
    }
    if (from) {
      clauses.push(`created_at >= ?`);
      params.push(from);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const logs = db
      .prepare(`SELECT * FROM system_logs ${where} ORDER BY id DESC LIMIT 150`)
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      modules: scheduler.getModuleHealthList(),
      telemetry: scheduler.getSystemTelemetry(),
      backups: listDatabaseBackups(),
      logs: logs.map((l) => ({
        id: Number(l.id),
        level: String(l.level),
        module: String(l.module),
        message: String(l.message),
        createdAt: String(l.created_at),
      })),
    });
  });

  app.post('/api/database/backup', async (_req, res) => {
    try {
      const info = await createDatabaseBackup();
      res.json({ ok: true, backup: info, backups: listDatabaseBackups() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Ehtiyat nüsxə alınmadı.' });
    }
  });

  app.post('/api/database/restore', (req, res) => {
    try {
      const filename = String(req.body?.filename || '');
      restoreDatabaseBackup(filename);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bərpa xətası.' });
    }
  });

  // Settings
  app.get('/api/settings', (_req, res) => {
    res.json({ settings: getSettings() });
  });

  app.put('/api/settings', (req, res) => {
    let payload;
    try {
      payload = parseSettings(req.body);
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Ayarlar yanlışdır.' });
    }
    const updated = saveSettings(payload);
    scheduler.reloadIntervals();
    writeSystemLog('INFO', 'Settings', 'Sistem ayarları yeniləndi.');
    res.json({ ok: true, settings: updated });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint tapılmadı.' }));

  // Vite middleware (dev) or static dist serving (prod)
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build tapılmadı. Əvvəlcə npm run build icra edin.');
      }
    });
  }

  return app;
}

async function startServer() {
  const app = await createApp(process.env.NODE_ENV === 'production' || process.argv.includes('--prod'));
  if (!scheduler.acquireLock()) throw new Error('OXINVO is already running or its data directory cannot be locked.');

  const PORT = Number(process.env.PORT || 3000);
  const HOST = '127.0.0.1';

  const server = app.listen(PORT, HOST, () => {
    console.log(`OXINVO server running at http://${HOST}:${PORT}`);
    if (process.env.OXINVO_BACKGROUND === 'off') return;
    scheduler.bootstrap().catch((err) => {
      console.error('Bootstrap xətası:', err);
    });
  });

  server.on('error', (error) => {
    scheduler.releaseLock();
    console.error('OXINVO could not start:', error.message);
    process.exit(1);
  });
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    scheduler.stopBot();
    server.close(() => {
      scheduler.releaseLock();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('disconnect', shutdown);
  process.on('message', (message) => {
    if (message === 'oxinvo:shutdown') shutdown();
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startServer().catch((error) => {
    console.error('OXINVO could not start:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

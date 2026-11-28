import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DATA_DIR, db, getSettings, saveSettings, writeSystemLog } from './db';
import { binanceService } from './binanceService';
import { newsService } from './newsService';
import {
  analyzeSymbolAndMaybeEmitSignal,
  getActiveSignals,
  processPriceTickForSignals,
  setSignalNotifyCallback,
} from './signalService';
import { getPaperAccount, processLivePriceForPaperTrades } from './paperTrading';
import { telegramService } from './telegramService';
import { aiEngine } from './aiEngine';
import type { ModuleHealth, Timeframe } from '../shared/types';

const PID_PATH = path.resolve(DATA_DIR, 'oxinvo.pid');

class RuntimeScheduler {
  public startedAtMs = Date.now();
  public botRunning = false;
  public analysisRunning = false;
  public lastAnalysisAt: string | null = null;
  public lastAnalysisError: string | null = null;
  public isAnalyzingNow = false;

  private scannerTimer: NodeJS.Timeout | null = null;
  private analysisTimer: NodeJS.Timeout | null = null;
  private newsTimer: NodeJS.Timeout | null = null;
  private dailyReportTimer: NodeJS.Timeout | null = null;
  private lastDailyReportDate = '';
  private cpuSample: { idleMs: number; totalMs: number } | null = null;

  public acquireLock(): boolean {
    try {
      if (fs.existsSync(PID_PATH)) {
        const existingPid = Number(fs.readFileSync(PID_PATH, 'utf8').trim());
        if (existingPid && existingPid !== process.pid) {
          try {
            process.kill(existingPid, 0);
            // Process is alive
            return false;
          } catch {
            // Stale PID file
          }
        }
      }
      if (fs.existsSync(PID_PATH)) fs.unlinkSync(PID_PATH);
      fs.writeFileSync(PID_PATH, String(process.pid), { encoding: 'utf8', flag: 'wx' });
      return true;
    } catch {
      return false;
    }
  }

  public releaseLock() {
    try {
      if (fs.existsSync(PID_PATH)) {
        const existingPid = Number(fs.readFileSync(PID_PATH, 'utf8').trim());
        if (existingPid === process.pid) {
          fs.unlinkSync(PID_PATH);
        }
      }
    } catch {
      // ignore
    }
  }

  public async bootstrap() {
    this.startedAtMs = Date.now();

    // Wire live price tick monitor -> Signal TP/SL + Paper Trading TP/SL
    binanceService.onPriceTick((symbol, price) => {
      processPriceTickForSignals(symbol, price);
      processLivePriceForPaperTrades(symbol, price);
    });

    // Wire signal notifications -> Telegram
    setSignalNotifyCallback(async (event, signal, note) => {
      if (event === 'NEW_SIGNAL') {
        await telegramService.broadcastSignal(signal);
      } else if (event === 'TP_SL_HIT') {
        await telegramService.broadcastTpSlHit(signal, note || signal.status);
      }
    });

    telegramService.setRuntimeStatusProvider(() => ({
      botRunning: this.botRunning,
      uptimeSec: Math.floor((Date.now() - this.startedAtMs) / 1000),
      todaySignals: this.getTodayStats().todaySignals,
    }));

    void aiEngine.checkPythonWorker();
    void telegramService.initializeAndStart();

    // Start live market & analysis loops automatically (24/7 operation)
    this.startBot();

    // Initial background sync without blocking server startup
    this.runMarketScan().catch(() => {});
    this.runNewsScan().catch(() => {});
  }

  public startBot() {
    if (this.botRunning) return;
    this.botRunning = true;
    binanceService.startWebSocket();
    telegramService.startPolling();
    this.scheduleScannerLoop();
    this.scheduleNewsLoop();
    this.scheduleDailyReportLoop();
    this.startAnalysis();
    writeSystemLog('INFO', 'System', 'OXINVO botu işə salındı.');
  }

  public stopBot() {
    this.botRunning = false;
    this.stopAnalysis();
    if (this.scannerTimer) clearInterval(this.scannerTimer);
    if (this.newsTimer) clearInterval(this.newsTimer);
    if (this.dailyReportTimer) clearInterval(this.dailyReportTimer);
    this.scannerTimer = null;
    this.newsTimer = null;
    this.dailyReportTimer = null;
    binanceService.stopWebSocket();
    telegramService.stopPolling();
    writeSystemLog('INFO', 'System', 'OXINVO botu dayandırıldı.');
  }

  public startAnalysis() {
    if (this.analysisRunning) return;
    this.analysisRunning = true;
    const settings = getSettings();
    if (this.analysisTimer) clearInterval(this.analysisTimer);
    this.analysisTimer = setInterval(() => {
      if (this.analysisRunning && !getSettings().emergencyStop) {
        this.runFullAnalysisCycle().catch(() => {});
      }
    }, settings.analysisIntervalSec * 1000);
    writeSystemLog('INFO', 'TechnicalEngine', 'Avtomatik texniki analiz dövrü aktivləşdirildi.');
  }

  public stopAnalysis() {
    this.analysisRunning = false;
    if (this.analysisTimer) {
      clearInterval(this.analysisTimer);
      this.analysisTimer = null;
    }
    writeSystemLog('INFO', 'TechnicalEngine', 'Avtomatik texniki analiz dayandırıldı.');
  }

  public triggerEmergencyStop(enable: boolean) {
    saveSettings({ emergencyStop: enable });
    if (enable) {
      this.stopAnalysis();
      writeSystemLog('WARN', 'EmergencyStop', 'EMERGENCY STOP AKTİVLƏŞDİRİLDİ! Yeni siqnal və əməliyyatlar dayandırıldı.');
    } else {
      if (this.botRunning) this.startAnalysis();
      writeSystemLog('INFO', 'EmergencyStop', 'Emergency Stop söndürüldü.');
    }
  }

  public reloadIntervals() {
    if (this.botRunning) {
      this.scheduleScannerLoop();
      this.scheduleNewsLoop();
    }
    if (this.analysisRunning) {
      this.stopAnalysis();
      this.startAnalysis();
    }
  }

  private scheduleScannerLoop() {
    if (this.scannerTimer) clearInterval(this.scannerTimer);
    const settings = getSettings();
    this.scannerTimer = setInterval(() => {
      this.runMarketScan().catch(() => {});
    }, settings.scannerIntervalSec * 1000);
  }

  private scheduleNewsLoop() {
    if (this.newsTimer) clearInterval(this.newsTimer);
    const settings = getSettings();
    this.newsTimer = setInterval(() => {
      this.runNewsScan().catch(() => {});
    }, settings.newsIntervalSec * 1000);
  }

  private scheduleDailyReportLoop() {
    if (this.dailyReportTimer) clearInterval(this.dailyReportTimer);
    this.dailyReportTimer = setInterval(async () => {
      const settings = getSettings();
      if (!settings.telegramNotifyDaily) return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const todayKey = now.toISOString().slice(0, 10);
      if (hhmm === settings.dailyReportTime && this.lastDailyReportDate !== todayKey) {
        this.lastDailyReportDate = todayKey;
        const stats = this.getTodayStats();
        const spot = getPaperAccount('spot');
        const msg =
          `📅 *OXINVO Günlük Hesabat (${todayKey})*\n\n` +
          `• Bugünkü analizlər: ${stats.todayAnalyses}\n` +
          `• Bugünkü siqnallar: ${stats.todaySignals}\n` +
          `• Uğurlu: ${stats.wonSignals} | Uğursuz: ${stats.lostSignals}\n` +
          `• Spot Virtual Balans: ${spot.currentBalance.toFixed(2)} USDT`;
        for (const u of telegramService.getAllowlist().filter((a) => a.isActive)) {
          await telegramService.sendToUser(u.telegramId, msg, 'daily_report');
        }
      }
    }, 30000);
  }

  public async runMarketScan() {
    try {
      await binanceService.scanTopPairs();
    } catch (err) {
      writeSystemLog('WARN', 'MarketScanner', `Bazar skanı alınmadı: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async runNewsScan() {
    try {
      await newsService.scanNewsAndSentiment();
    } catch (err) {
      writeSystemLog('WARN', 'NewsScanner', `Xəbər skanı alınmadı: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async runFullAnalysisCycle(targetTimeframe?: Timeframe): Promise<{
    analyzedCount: number;
    signalsCreated: number;
    timeframe: Timeframe;
  }> {
    if (this.isAnalyzingNow) {
      return { analyzedCount: 0, signalsCreated: 0, timeframe: targetTimeframe || '15m' };
    }
    this.isAnalyzingNow = true;
    this.lastAnalysisError = null;
    const settings = getSettings();
    const timeframe: Timeframe = targetTimeframe || settings.activeTimeframes[0] || '15m';
    let analyzedCount = 0;
    let signalsCreated = 0;

    try {
      let coins = binanceService.getCachedMarketCoins();
      if (coins.length === 0) {
        coins = await binanceService.scanTopPairs();
      }
      // Analyze top watchlist + top liquid coins (up to 15 per cycle to respect Binance rate limits)
      const watchSet = new Set(settings.watchlist.map((s) => s.toUpperCase()));
      const prioritized = [
        ...coins.filter((c) => watchSet.has(c.symbol)),
        ...coins.filter((c) => !watchSet.has(c.symbol)),
      ].slice(0, 15);

      for (const coin of prioritized) {
        try {
          const res = await analyzeSymbolAndMaybeEmitSignal(coin.symbol, timeframe);
          analyzedCount++;
          if (res.signal) signalsCreated++;
        } catch (err) {
          this.lastAnalysisError = `${coin.symbol}: ${err instanceof Error ? err.message : String(err)}`;
        }
      }

      this.lastAnalysisAt = new Date().toISOString();
      writeSystemLog(
        'INFO',
        'TechnicalEngine',
        `Analiz tamamlandı (${timeframe}): ${analyzedCount} coin yoxlanıldı, ${signalsCreated} yeni siqnal.`
      );
      return { analyzedCount, signalsCreated, timeframe };
    } catch (err) {
      this.lastAnalysisError = err instanceof Error ? err.message : String(err);
      writeSystemLog('ERROR', 'TechnicalEngine', `Analiz xətası: ${this.lastAnalysisError}`);
      throw err;
    } finally {
      this.isAnalyzingNow = false;
    }
  }

  public getTodayStats() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const dayIso = startOfDay.toISOString();

    const todaySignalsRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM signals WHERE created_at >= ?`)
      .get(dayIso) as { cnt: number };
    const todayAnalysesRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM market_snapshots WHERE analyzed_at >= ?`)
      .get(dayIso) as { cnt: number };
    const wonRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM signals WHERE status IN ('TP1 Hit', 'TP2 Hit', 'TP3 Hit')`)
      .get() as { cnt: number };
    const lostRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM signals WHERE status = 'Stop Loss Hit'`)
      .get() as { cnt: number };
    const activeSignals = getActiveSignals().length;

    const spot = getPaperAccount('spot');
    const futures = getPaperAccount('futures');
    const dailyTradesRow = db
      .prepare(`SELECT COALESCE(SUM(pnl_usdt), 0) as total FROM paper_trades WHERE status = 'CLOSED' AND closed_at >= ?`)
      .get(dayIso) as { total: number };

    return {
      todaySignals: todaySignalsRow.cnt,
      todayAnalyses: todayAnalysesRow.cnt,
      activeSignals,
      wonSignals: wonRow.cnt,
      lostSignals: lostRow.cnt,
      virtualBalanceUsdt: Number((spot.currentBalance + futures.currentBalance).toFixed(2)),
      spotBalanceUsdt: Number(spot.currentBalance.toFixed(2)),
      futuresBalanceUsdt: Number(futures.currentBalance.toFixed(2)),
      dailyPnlUsdt: Number(Number(dailyTradesRow.total || 0).toFixed(2)),
    };
  }

  public getModuleHealthList(): ModuleHealth[] {
    const settings = getSettings();
    const py = aiEngine.getWorkerHealth();
    const memUsedMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
    const totalMemMb = Math.round(os.totalmem() / (1024 * 1024));

    let dbOk = true;
    try {
      db.prepare(`SELECT 1`).get();
    } catch {
      dbOk = false;
    }

    return [
      {
        key: 'backend',
        name: 'Backend Server',
        status: 'online',
        detail: `Node ${process.version} · RAM ${memUsedMb}MB / ${totalMemMb}MB`,
        lastHeartbeat: new Date().toISOString(),
        lastError: null,
      },
      {
        key: 'database',
        name: 'SQLite Database',
        status: dbOk ? 'online' : 'offline',
        detail: dbOk ? 'WAL rejimi aktiv · Lokal saxlama' : 'Database bağlantısı xətası',
        lastHeartbeat: new Date().toISOString(),
        lastError: dbOk ? null : 'SQLite oxunmadı',
      },
      {
        key: 'binance_api',
        name: 'Binance Public API',
        status: binanceService.status.restStatus,
        detail: `${binanceService.status.trackedCount} USDT cütlüyü izlənilir`,
        lastHeartbeat: binanceService.status.lastRestSuccessAt,
        lastError: binanceService.status.lastError,
      },
      {
        key: 'websocket',
        name: 'Binance WebSocket',
        status: binanceService.status.wsStatus,
        detail: binanceService.status.wsStatus === 'online' ? 'Canlı qiymət axını aktivdir' : 'Yenidən qoşulma gözlənilir',
        lastHeartbeat: binanceService.status.lastWsMessageAt,
        lastError: binanceService.status.lastError,
      },
      {
        key: 'telegram',
        name: 'Telegram Bot',
        status: !telegramService.status.configured
          ? 'not_configured'
          : telegramService.status.connected
            ? 'online'
            : 'offline',
        detail: telegramService.status.configured
          ? telegramService.status.botUsername
            ? `@${telegramService.status.botUsername} (Long Polling)`
            : 'Token yoxlanılır'
          : 'TELEGRAM_BOT_TOKEN konfiqurasiya edilməyib',
        lastHeartbeat: telegramService.status.lastPollAt,
        lastError: telegramService.status.lastError,
      },
      {
        key: 'technical_engine',
        name: 'Technical Analysis Engine',
        status: this.analysisRunning ? 'online' : 'offline',
        detail: this.analysisRunning ? 'RSI, MACD, EMA, ATR, BB, ADX aktiv' : 'Dayandırılıb',
        lastHeartbeat: this.lastAnalysisAt,
        lastError: this.lastAnalysisError,
      },
      {
        key: 'news_scanner',
        name: 'News Scanner',
        status: newsService.state.status,
        detail: newsService.state.fearGreed
          ? `Fear & Greed: ${newsService.state.fearGreed.value} (${newsService.state.fearGreed.classification})`
          : 'RSS və bazar sentimenti skaneri',
        lastHeartbeat: newsService.state.lastScanAt,
        lastError: newsService.state.lastError,
      },
      {
        key: 'ai_engine',
        name: 'AI Engine',
        status:
          settings.aiProvider === 'none'
            ? 'not_configured'
            : process.env.GEMINI_API_KEY || process.env.OLLAMA_BASE_URL
              ? 'online'
              : 'not_configured',
        detail:
          settings.aiProvider === 'none'
            ? 'Xarici AI seçilməyib (Texniki analiz müstəqil işləyir)'
            : `Aktiv provayder: ${settings.aiProvider}`,
        lastHeartbeat: this.lastAnalysisAt,
        lastError: null,
      },
      {
        key: 'python_worker',
        name: 'Python ML Worker',
        status: py.online ? 'online' : 'offline',
        detail: py.online ? 'Python ML mühərriki əlçatandır' : 'Python worker əlçatan deyil',
        lastHeartbeat: new Date().toISOString(),
        lastError: py.lastError,
      },
      {
        key: 'paper_trading',
        name: 'Paper Trading',
        status: settings.paperTradingEnabled ? 'online' : 'offline',
        detail: settings.paperTradingEnabled ? 'Spot & Futures simulyasiyası aktiv' : 'Deaktiv edilib',
        lastHeartbeat: new Date().toISOString(),
        lastError: null,
      },
    ];
  }

  public getSystemTelemetry() {
    const cpuTimes = os.cpus().map((cpu) => cpu.times);
    const idleMs = cpuTimes.reduce((sum, times) => sum + times.idle, 0);
    const totalMs = cpuTimes.reduce((sum, times) => sum + Object.values(times).reduce((a, b) => a + b, 0), 0);
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const previous = this.cpuSample;
    this.cpuSample = { idleMs, totalMs };
    const elapsed = previous ? totalMs - previous.totalMs : 0;
    const cpuPct = previous && elapsed > 0 ? Math.max(0, Math.min(100, Math.round(100 * (1 - (idleMs - previous.idleMs) / elapsed)))) : null;
    return {
      cpuUsagePct: cpuPct,
      ramUsedMb: Math.round(usedMem / (1024 * 1024)),
      ramTotalMb: Math.round(totalMem / (1024 * 1024)),
      ramUsagePct: Math.round((usedMem / totalMem) * 100),
      processRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      uptimeSec: Math.floor((Date.now() - this.startedAtMs) / 1000),
    };
  }
}

export const scheduler = new RuntimeScheduler();

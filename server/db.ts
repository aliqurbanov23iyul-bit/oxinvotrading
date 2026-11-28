import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import type { SystemSettings } from '../shared/types';

export const DATA_DIR = path.resolve(process.env.OXINVO_DATA_DIR || path.join(process.cwd(), 'data'));
export const BACKUP_DIR = path.resolve(DATA_DIR, 'backups');
export const MODELS_DIR = path.resolve(DATA_DIR, 'models');
export const DB_PATH = path.resolve(DATA_DIR, 'oxinvo.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });
fs.mkdirSync(MODELS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export const DEFAULT_SETTINGS: SystemSettings = {
  coinCount: 60,
  watchlist: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'AVAXUSDT', 'LINKUSDT'],
  scannerIntervalSec: 60,
  analysisIntervalSec: 300,
  newsIntervalSec: 600,
  activeStrategies: ['multi_indicator_v1'],
  activeTimeframes: ['5m', '15m', '1h'],
  aiProvider: 'none',
  riskLevel: 'Orta',
  minRiskReward: 1.5,
  maxOpenTrades: 3,
  capitalPerTradeUsdt: 10,
  maxDailyLossUsdt: 6,
  telegramNotifySignals: true,
  telegramNotifyTpSl: true,
  telegramNotifyDaily: true,
  paperTradingEnabled: true,
  dailyReportTime: '21:00',
  emergencyStop: false,
};

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      username TEXT NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      ip TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      last_attempt_at INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_allowlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_id TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      username TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_connected INTEGER NOT NULL DEFAULT 0,
      last_seen_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_id TEXT NOT NULL,
      direction TEXT NOT NULL,
      message_type TEXT NOT NULL,
      content TEXT NOT NULL,
      status TEXT NOT NULL,
      error TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS market_snapshots (
      symbol TEXT PRIMARY KEY,
      base_asset TEXT NOT NULL,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      change_24h REAL NOT NULL,
      volume_24h REAL NOT NULL,
      high_24h REAL NOT NULL,
      low_24h REAL NOT NULL,
      volatility REAL NOT NULL,
      trend TEXT NOT NULL,
      rsi_14 REAL,
      macd_line REAL,
      macd_signal REAL,
      macd_hist REAL,
      ema_20 REAL,
      ema_50 REAL,
      atr_14 REAL,
      bb_upper REAL,
      bb_lower REAL,
      adx_14 REAL,
      support_level REAL,
      resistance_level REAL,
      timeframe TEXT NOT NULL DEFAULT '15m',
      analyzed_at TEXT,
      source TEXT NOT NULL DEFAULT 'binance'
    );

    CREATE TABLE IF NOT EXISTS news_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      source TEXT NOT NULL,
      url TEXT NOT NULL,
      published_at TEXT NOT NULL,
      analyzed_at TEXT NOT NULL,
      sentiment TEXT NOT NULL,
      sentiment_score REAL NOT NULL,
      category TEXT NOT NULL,
      summary TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_decisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      symbol TEXT NOT NULL,
      timeframe TEXT NOT NULL,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      decision TEXT NOT NULL,
      reasoning TEXT NOT NULL,
      raw_response TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS signals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      signal_uid TEXT NOT NULL UNIQUE,
      symbol TEXT NOT NULL,
      direction TEXT NOT NULL,
      entry_price REAL NOT NULL,
      entry_low REAL NOT NULL,
      entry_high REAL NOT NULL,
      tp1 REAL NOT NULL,
      tp2 REAL NOT NULL,
      tp3 REAL NOT NULL,
      sl REAL NOT NULL,
      risk_reward REAL NOT NULL,
      timeframe TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL,
      exit_price REAL,
      pnl_pct REAL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      closed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS signal_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      signal_uid TEXT NOT NULL,
      event_type TEXT NOT NULL,
      price REAL NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS paper_accounts (
      mode TEXT PRIMARY KEY,
      initial_balance REAL NOT NULL DEFAULT 30,
      current_balance REAL NOT NULL DEFAULT 30,
      locked_margin REAL NOT NULL DEFAULT 0,
      realized_pnl REAL NOT NULL DEFAULT 0,
      total_trades INTEGER NOT NULL DEFAULT 0,
      winning_trades INTEGER NOT NULL DEFAULT 0,
      losing_trades INTEGER NOT NULL DEFAULT 0,
      peak_balance REAL NOT NULL DEFAULT 30,
      max_drawdown_pct REAL NOT NULL DEFAULT 0,
      leverage_enabled INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS paper_trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      signal_uid TEXT,
      mode TEXT NOT NULL,
      symbol TEXT NOT NULL,
      direction TEXT NOT NULL,
      entry_price REAL NOT NULL,
      exit_price REAL,
      quantity REAL NOT NULL,
      notional_usdt REAL NOT NULL,
      fee_usdt REAL NOT NULL,
      slippage_usdt REAL NOT NULL,
      tp1 REAL NOT NULL,
      tp2 REAL NOT NULL,
      tp3 REAL NOT NULL,
      sl REAL NOT NULL,
      tp1_hit INTEGER NOT NULL DEFAULT 0,
      tp2_hit INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      pnl_usdt REAL NOT NULL DEFAULT 0,
      pnl_pct REAL NOT NULL DEFAULT 0,
      opened_at TEXT NOT NULL,
      closed_at TEXT,
      close_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS equity_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      balance REAL NOT NULL,
      equity REAL NOT NULL,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL,
      module TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ml_models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_type TEXT NOT NULL UNIQUE,
      version TEXT NOT NULL,
      status TEXT NOT NULL,
      accuracy REAL,
      precision_score REAL,
      sample_count INTEGER NOT NULL DEFAULT 0,
      features_json TEXT,
      trained_at TEXT,
      artifact_path TEXT,
      notes TEXT
    );
  `);

  const now = new Date().toISOString();

  // Initialize default settings if missing
  const upsertSetting = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`
  );
  upsertSetting.run('system_settings', JSON.stringify(DEFAULT_SETTINGS), now);

  // Initialize Spot & Futures Paper Accounts (30 USDT default, leverage disabled)
  const insertPaperAccount = db.prepare(`
    INSERT OR IGNORE INTO paper_accounts (
      mode, initial_balance, current_balance, locked_margin, realized_pnl,
      total_trades, winning_trades, losing_trades, peak_balance, max_drawdown_pct,
      leverage_enabled, updated_at
    ) VALUES (?, 30, 30, 0, 0, 0, 0, 0, 30, 0, 0, ?)
  `);
  insertPaperAccount.run('spot', now);
  insertPaperAccount.run('futures', now);

  const equityCount = db.prepare(`SELECT COUNT(*) as cnt FROM equity_history`).get() as { cnt: number };
  if (equityCount.cnt === 0) {
    const insEq = db.prepare(`INSERT INTO equity_history (mode, balance, equity, recorded_at) VALUES (?, 30, 30, ?)`);
    insEq.run('spot', now);
    insEq.run('futures', now);
  }

  // Initialize ML model catalog (untrained until real Python worker trains them)
  const insertModel = db.prepare(`
    INSERT OR IGNORE INTO ml_models (model_type, version, status, sample_count, notes)
    VALUES (?, 'v0', 'untrained', 0, ?)
  `);
  insertModel.run('xgboost', 'Təlim edilməyib — tarixi məlumatlarla təlim gözləyir.');
  insertModel.run('lightgbm', 'Təlim edilməyib — tarixi məlumatlarla təlim gözləyir.');
  insertModel.run('random_forest', 'Təlim edilməyib — tarixi məlumatlarla təlim gözləyir.');
}

export function writeSystemLog(level: 'INFO' | 'WARN' | 'ERROR', module: string, message: string) {
  const safeMsg = message.replace(/(bot\d+:[A-Za-z0-9_-]+|AIza[A-Za-z0-9_-]+)/g, '[REDACTED]');
  const stmt = db.prepare(`INSERT INTO system_logs (level, module, message, created_at) VALUES (?, ?, ?, ?)`);
  stmt.run(level, module, safeMsg.slice(0, 1000), new Date().toISOString());
}

export function getSettings(): SystemSettings {
  const row = db.prepare(`SELECT value FROM settings WHERE key = 'system_settings'`).get() as
    | { value: string }
    | undefined;
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.value) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial: Partial<SystemSettings>): SystemSettings {
  const current = getSettings();
  const merged: SystemSettings = { ...current, ...partial };
  merged.coinCount = Math.max(10, Math.min(100, Number(merged.coinCount) || 60));
  merged.minRiskReward = Math.max(1.0, Math.min(10, Number(merged.minRiskReward) || 1.5));
  merged.maxOpenTrades = Math.max(1, Math.min(20, Number(merged.maxOpenTrades) || 3));
  merged.capitalPerTradeUsdt = Math.max(5, Number(merged.capitalPerTradeUsdt) || 10);
  merged.maxDailyLossUsdt = Math.max(1, Number(merged.maxDailyLossUsdt) || 6);
  merged.scannerIntervalSec = Math.max(15, Number(merged.scannerIntervalSec) || 60);
  merged.analysisIntervalSec = Math.max(60, Number(merged.analysisIntervalSec) || 300);
  merged.newsIntervalSec = Math.max(120, Number(merged.newsIntervalSec) || 600);

  db.prepare(`INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('system_settings', ?, ?)`).run(
    JSON.stringify(merged),
    new Date().toISOString()
  );
  return merged;
}

export async function createDatabaseBackup(): Promise<{ filename: string; sizeBytes: number; createdAt: string }> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `oxinvo-backup-${stamp}.db`;
  const destPath = path.resolve(BACKUP_DIR, filename);
  if (!destPath.startsWith(BACKUP_DIR + path.sep)) {
    throw new Error('Invalid backup path');
  }
  await backup(db, destPath);
  const stat = fs.statSync(destPath);
  writeSystemLog('INFO', 'Database', `Ehtiyat nüsxə yaradıldı: ${filename}`);
  return { filename, sizeBytes: stat.size, createdAt: new Date().toISOString() };
}

export function listDatabaseBackups(): { filename: string; sizeBytes: number; createdAt: string }[] {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.db') && /^[a-zA-Z0-9._-]+$/.test(f));
  return files
    .map((filename) => {
      const fullPath = path.resolve(BACKUP_DIR, filename);
      const stat = fs.statSync(fullPath);
      return {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function restoreDatabaseBackup(filename: string): void {
  if (!/^[a-zA-Z0-9._-]+\.db$/.test(filename)) {
    throw new Error('Yanlış fayl adı formatı.');
  }
  const sourcePath = path.resolve(BACKUP_DIR, filename);
  if (!sourcePath.startsWith(BACKUP_DIR + path.sep) || !fs.existsSync(sourcePath)) {
    throw new Error('Ehtiyat nüsxə faylı tapılmadı.');
  }
  // Copy tables safely via ATTACH so WAL handle stays consistent
  const escaped = sourcePath.replace(/'/g, "''");
  db.exec(`ATTACH DATABASE '${escaped}' AS restore_src;`);
  try {
    const tables = [
      'settings',
      'telegram_allowlist',
      'telegram_messages',
      'signals',
      'signal_events',
      'paper_accounts',
      'paper_trades',
      'equity_history',
      'ml_models',
    ];
    db.exec('BEGIN IMMEDIATE;');
    for (const tbl of tables) {
      db.exec(`DELETE FROM main.${tbl};`);
      db.exec(`INSERT INTO main.${tbl} SELECT * FROM restore_src.${tbl};`);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('DETACH DATABASE restore_src;');
  }
  writeSystemLog('WARN', 'Database', `Verilənlər bazası bərpa edildi: ${filename}`);
}

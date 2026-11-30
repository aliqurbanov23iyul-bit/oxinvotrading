import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function database(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    transaction(db,()=>migrate(db));
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function migrate(db) {
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 2) throw new Error('Database schema is newer than this application');
  if (!version) {
    db.exec(`
      CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
      CREATE TABLE admin (id INTEGER PRIMARY KEY CHECK(id=1), username TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE TABLE sessions (id TEXT PRIMARY KEY, csrf TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE login_attempts (id INTEGER PRIMARY KEY, ip TEXT NOT NULL, ok INTEGER NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX login_window ON login_attempts(ip, at);
      CREATE TABLE logs (id INTEGER PRIMARY KEY, level TEXT NOT NULL, message TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE analyses (id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE snapshots (symbol TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE signals (id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, direction TEXT NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL, expires INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE INDEX signal_symbol ON signals(symbol, at DESC);
      CREATE TABLE account (id INTEGER PRIMARY KEY CHECK(id=1), balance REAL NOT NULL);
      INSERT INTO account VALUES (1,30);
      CREATE TABLE positions (id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, direction TEXT NOT NULL, entry REAL NOT NULL, qty REAL NOT NULL, margin REAL NOT NULL, fee REAL NOT NULL, stop REAL NOT NULL, target REAL NOT NULL, opened INTEGER NOT NULL, exit REAL, closed INTEGER, pnl REAL, reason TEXT);
      CREATE INDEX positions_open ON positions(closed, symbol);
      CREATE TABLE equity (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, balance REAL NOT NULL, equity REAL NOT NULL);
      INSERT INTO equity(at,balance,equity) VALUES (unixepoch()*1000,30,30);
      CREATE TABLE news (url TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE notifications (id INTEGER PRIMARY KEY, event TEXT NOT NULL, chat TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL, UNIQUE(event,chat));
      CREATE TABLE backtests (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL);
    `);
  }
  if (version < 2) {
    db.exec('ALTER TABLE positions ADD COLUMN tracked_until INTEGER NOT NULL DEFAULT 0; PRAGMA user_version=2;');
  }
}

export function transaction(db, operation) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export async function saveBackup(db, folder) {
  mkdirSync(folder, { recursive: true });
  const name = 'oxinvo-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite';
  await backup(db, join(folder, name));
  const entries = readdirSync(folder).filter(file => /^oxinvo-.*\.sqlite$/.test(file)).sort();
  for (const old of entries.slice(0, -14)) unlinkSync(join(folder, old));
  return name;
}

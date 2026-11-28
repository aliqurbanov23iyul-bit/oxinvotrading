import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, writeSystemLog } from './db';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const SESSION_SHORT_MS = 12 * 60 * 60 * 1000;
const SESSION_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
export const COOKIE_NAME = 'oxinvo_session';

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  if (!password || !storedHash || !salt) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

export function isSetupNeeded(): boolean {
  if (process.env.ADMIN_PASSWORD_HASH && process.env.ADMIN_USERNAME) {
    return false;
  }
  const count = db.prepare(`SELECT COUNT(*) as cnt FROM admin_users`).get() as { cnt: number };
  return count.cnt === 0;
}

export function setupFirstAdmin(username: string, password: string): { userId: number; username: string } {
  if (!isSetupNeeded()) {
    throw new Error('Administrator hesabı artıq mövcuddur.');
  }
  const cleanUser = username.trim();
  if (cleanUser.length < 3 || cleanUser.length > 32 || !/^[a-zA-Z0-9._-]+$/.test(cleanUser)) {
    throw new Error('İstifadəçi adı 3-32 simvol arasında və yalnız hərf/rəqəm olmalıdır.');
  }
  if (password.length < 8) {
    throw new Error('Şifrə ən azı 8 simvoldan ibarət olmalıdır.');
  }
  const { hash, salt } = hashPassword(password);
  const now = new Date().toISOString();
  const result = db
    .prepare(`INSERT INTO admin_users (username, password_hash, salt, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`)
    .run(cleanUser, hash, salt, now, now);
  writeSystemLog('INFO', 'Auth', `İlkin administrator hesabı yaradıldı: ${cleanUser}`);
  return { userId: Number(result.lastInsertRowid), username: cleanUser };
}

export function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const row = db
    .prepare(`SELECT attempts, locked_until FROM login_attempts WHERE ip = ?`)
    .get(ip) as { attempts: number; locked_until: number } | undefined;
  const now = Date.now();
  if (row && row.locked_until > now) {
    return { allowed: false, retryAfterSec: Math.ceil((row.locked_until - now) / 1000) };
  }
  return { allowed: true };
}

export function recordLoginFailure(ip: string): void {
  const now = Date.now();
  const row = db
    .prepare(`SELECT attempts, locked_until FROM login_attempts WHERE ip = ?`)
    .get(ip) as { attempts: number; locked_until: number } | undefined;
  const prevAttempts = row && row.locked_until <= now ? row.attempts : 0;
  const nextAttempts = prevAttempts + 1;
  const lockedUntil = nextAttempts >= MAX_FAILED_ATTEMPTS ? now + LOCK_DURATION_MS : 0;
  db.prepare(
    `INSERT OR REPLACE INTO login_attempts (ip, attempts, locked_until, last_attempt_at) VALUES (?, ?, ?, ?)`
  ).run(ip, nextAttempts, lockedUntil, now);
}

export function clearLoginFailures(ip: string): void {
  db.prepare(`DELETE FROM login_attempts WHERE ip = ?`).run(ip);
}

export function authenticateCredentials(username: string, password: string): { userId: number; username: string } | null {
  // Env override takes precedence when configured
  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (envUser && envHash) {
    // Expect format scrypt$<salt>$<hash>
    const parts = envHash.split('$');
    if (parts.length === 3 && parts[0] === 'scrypt' && username.trim() === envUser) {
      if (verifyPassword(password, parts[2], parts[1])) {
        return { userId: 0, username: envUser };
      }
    }
    return null;
  }

  const user = db
    .prepare(`SELECT id, username, password_hash, salt FROM admin_users WHERE username = ?`)
    .get(username.trim()) as
    | { id: number; username: string; password_hash: string; salt: string }
    | undefined;
  if (!user) return null;
  if (!verifyPassword(password, user.password_hash, user.salt)) return null;
  return { userId: user.id, username: user.username };
}

export function createSession(userId: number, username: string, rememberMe: boolean): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = Date.now();
  const expiresAt = new Date(now + (rememberMe ? SESSION_REMEMBER_MS : SESSION_SHORT_MS)).toISOString();
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, username, remember_me, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(tokenHash, userId, username, rememberMe ? 1 : 0, expiresAt, new Date(now).toISOString());
  return { token, expiresAt };
}

export function revokeSession(token: string) {
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(hashToken(token));
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

export function extractSessionToken(req: Request): { token: string | null; viaCookie: boolean } {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return { token: auth.slice(7).trim(), viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[COOKIE_NAME]) {
    return { token: cookies[COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export function verifySessionToken(token: string): { userId: number; username: string; rememberMe: boolean } | null {
  if (!token) return null;
  const row = db
    .prepare(`SELECT user_id, username, remember_me, expires_at FROM sessions WHERE token_hash = ?`)
    .get(hashToken(token)) as
    | { user_id: number; username: string; remember_me: number; expires_at: string }
    | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    revokeSession(token);
    return null;
  }
  return { userId: row.user_id, username: row.username, rememberMe: row.remember_me === 1 };
}

export interface AuthedRequest extends Request {
  adminUser?: { userId: number; username: string };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const { token, viaCookie } = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Giriş tələb olunur.' });
    return;
  }

  // CSRF check for cookie-authenticated state-changing requests
  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const hasCustomHeader = req.headers['x-requested-with'] === 'OXINVO';
    const origin = req.headers.origin;
    const expectedHost = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    let originMatches = false;
    if (origin && expectedHost) {
      try {
        originMatches = new URL(origin).host === expectedHost;
      } catch {
        originMatches = false;
      }
    }
    if (!hasCustomHeader && !originMatches) {
      res.status(403).json({ error: 'Sorğu mənşəyi təsdiqlənmədi.' });
      return;
    }
  }

  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sessiya bitib və ya etibarsızdır.' });
    return;
  }

  req.adminUser = { userId: session.userId, username: session.username };
  next();
}

export function setRememberCookie(res: Response, token: string, expiresAt: string) {
  const maxAgeSec = Math.max(60, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearRememberCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export { getClientIp };

import * as crypto from 'node:crypto';
const { createHash, randomBytes, timingSafeEqual } = crypto;
const { argon2Sync } = crypto as typeof crypto & {
  argon2Sync(algorithm: 'argon2id', options: {
    memory: number; passes: number; parallelism: number; tagLength: number; message: string; nonce: Buffer;
  }): Buffer;
};
import type { NextFunction, Request, Response } from 'express';
import { db } from './db';

const LOCK_DURATION_MS = 15 * 60 * 1000;
const SESSION_SHORT_MS = 12 * 60 * 60 * 1000;
const SESSION_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
const COOKIE_NAME = 'oxinvo_session';
const SECURE_COOKIE_NAME = '__Host-oxinvo_session';
const ARGON_OPTIONS = { memory: 65536, passes: 3, parallelism: 1, tagLength: 32 };

export function hashPassword(password: string, nonce = randomBytes(16)): string {
  const hash = argon2Sync('argon2id', { ...ARGON_OPTIONS, message: password, nonce });
  return `argon2id$${nonce.toString('hex')}$${hash.toString('hex')}`;
}

export function validateAuthConfiguration() {
  if (!/^[\w.-]{3,32}$/.test(process.env.ADMIN_USERNAME ?? '') ||
      !/^argon2id\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(process.env.ADMIN_PASSWORD_HASH ?? '')) {
    throw new Error('Set ADMIN_USERNAME and a valid ADMIN_PASSWORD_HASH in the local environment.');
  }
}

export function authenticateCredentials(username: string, password: string): string | null {
  const [, salt] = process.env.ADMIN_PASSWORD_HASH!.split('$');
  const actual = hashPassword(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(Buffer.from(actual), Buffer.from(process.env.ADMIN_PASSWORD_HASH!)) &&
    username === process.env.ADMIN_USERNAME ? username : null;
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

// Limit both clients and the single administrator account.
export function loginBuckets(req: Request) {
  const connectingIp = req.get('cf-connecting-ip');
  return ['admin:global', `client:${connectingIp || req.socket.remoteAddress || 'unknown'}`];
}

export function checkRateLimit(buckets: string[]) {
  const now = Date.now();
  const lookup = db.prepare('SELECT locked_until FROM login_attempts WHERE ip = ?');
  return Math.max(0, ...buckets.map((key) => {
    const row = lookup.get(key) as { locked_until: number } | undefined;
    return Math.ceil(((row?.locked_until ?? 0) - now) / 1000);
  }));
}

export function recordLoginFailure(buckets: string[]) {
  const now = Date.now();
  db.prepare('DELETE FROM login_attempts WHERE last_attempt_at <= ? AND locked_until <= ?')
    .run(now - LOCK_DURATION_MS, now);
  const lookup = db.prepare('SELECT attempts FROM login_attempts WHERE ip = ?');
  const save = db.prepare('INSERT OR REPLACE INTO login_attempts VALUES (?, ?, ?, ?)');
  for (const key of buckets) {
    const row = lookup.get(key) as { attempts: number } | undefined;
    const attempts = (row?.attempts ?? 0) + 1;
    save.run(key, attempts, attempts >= (key === 'admin:global' ? 20 : 5) ? now + LOCK_DURATION_MS : 0, now);
  }
}

export function clearLoginFailures(buckets: string[]) {
  for (const key of buckets) db.prepare('DELETE FROM login_attempts WHERE ip = ?').run(key);
}

export function protectMutation(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.get('origin');
  const allowed = new Set([
    `http://127.0.0.1:${process.env.PORT ?? 3000}`,
    `http://localhost:${process.env.PORT ?? 3000}`,
    ...(process.env.APP_ORIGINS ?? '').split(',').map((value) => value.trim()),
  ]);
  if (!origin || !allowed.has(origin) || req.get('x-requested-with') !== 'OXINVO') {
    res.status(403).json({ error: 'Sorğunun mənbəyi təsdiqlənmədi.' });
    return;
  }
  next();
}

function cookieOptions(req: Request) {
  const secure = req.secure || Boolean(req.get('origin')?.startsWith('https://'));
  return { name: secure ? SECURE_COOKIE_NAME : COOKIE_NAME, secure };
}

export function createSession(req: Request, res: Response, username: string, remember: boolean) {
  const token = randomBytes(32).toString('hex');
  const now = new Date();
  const duration = remember ? SESSION_REMEMBER_MS : SESSION_SHORT_MS;
  const expiresAt = new Date(now.getTime() + duration).toISOString();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());
  db.prepare('INSERT INTO sessions (token_hash, user_id, username, remember_me, expires_at, created_at) VALUES (?, 0, ?, ?, ?, ?)')
    .run(hashToken(token), username, Number(remember), expiresAt, now.toISOString());
  const { name, secure } = cookieOptions(req);
  res.cookie(name, token, { path: '/', httpOnly: true, secure, sameSite: 'strict', ...(remember ? { maxAge: duration } : {}) });
  return expiresAt;
}

export function extractSessionToken(req: Request) {
  const cookies = (req.get('cookie') ?? '').split(';').map((part) => part.trim());
  for (const name of [SECURE_COOKIE_NAME, COOKIE_NAME]) {
    const token = cookies.find((part) => part.startsWith(name + '='))?.slice(name.length + 1);
    if (token && /^[a-f0-9]{64}$/.test(token)) return token;
  }
  return null;
}

export function revokeSession(token: string) {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}

export function clearSessionCookies(res: Response) {
  res.clearCookie(COOKIE_NAME, { path: '/', httpOnly: true, sameSite: 'strict' });
  res.clearCookie(SECURE_COOKIE_NAME, { path: '/', httpOnly: true, secure: true, sameSite: 'strict' });
}

export function verifySessionToken(token: string | null) {
  if (!token) return null;
  return db.prepare('SELECT username FROM sessions WHERE token_hash = ? AND username = ? AND expires_at > ?')
    .get(hashToken(token), process.env.ADMIN_USERNAME!, new Date().toISOString()) as { username: string } | undefined;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (verifySessionToken(extractSessionToken(req))) return next();
  res.status(401).json({ error: 'Giriş tələb olunur.' });
}

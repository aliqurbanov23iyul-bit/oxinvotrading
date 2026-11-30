import { argon2Sync, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { transaction } from './db.mjs';
import { loginBody, passwordBody } from './validation.mjs';

const cookie = 'oxinvo_session';
const hashToken = value => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const lifetime = 8 * 60 * 60 * 1000;

export function passwordHash(password) {
  const nonce = randomBytes(16);
  const tag = argon2Sync('argon2id', { message: Buffer.from(password), nonce, parallelism: 1, memory: 65536, passes: 3, tagLength: 32 });
  return ['','argon2id','v=19','m=65536,t=3,p=1',nonce.toString('base64url').replace(/_/g,'/').replace(/-/g,'+'),tag.toString('base64').replace(/=+$/,'')].join('$');
}

export function verify(password, encoded) {
  const params = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(encoded);
  if (!params || typeof password !== 'string' || password.length > 256) return false;
  const [, memory, passes, parallelism, salt, digest] = params;
  if (+memory > 262144 || +passes > 10 || +parallelism > 8) return false;
  const expected = Buffer.from(digest, 'base64');
  try {
    const actual = argon2Sync('argon2id', { message: Buffer.from(password), nonce: Buffer.from(salt,'base64'), parallelism: +parallelism, memory: +memory, passes: +passes, tagLength: expected.length });
    return timingSafeEqual(actual, expected);
  } catch { return false; }
}

export function auth(app, db, config) {
  if (config.ADMIN_USERNAME && config.ADMIN_PASSWORD_HASH) {
    db.prepare('INSERT OR IGNORE INTO admin VALUES(1,?,?)').run(config.ADMIN_USERNAME, config.ADMIN_PASSWORD_HASH);
  }
  const hosts = new Set((config.APP_ORIGINS || 'http://127.0.0.1:3000,https://oxinvo.com').split(',').map(x => x.trim()));
  const secure = req => req.hostname === 'oxinvo.com' || req.get('origin') === 'https://oxinvo.com' || req.secure;
  const cookieOptions = req => ({ httpOnly: true, sameSite: 'strict', secure: secure(req), path: '/' });
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control','no-store');
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && !hosts.has(req.get('origin'))) return res.status(403).json({error:'Invalid origin'});
    const value = req.get('cookie')?.split(/; */).find(x => x.startsWith(cookie + '='))?.split('=')[1];
    if (value && /^[\w-]{43}$/.test(value)) {
      req.session = db.prepare('SELECT * FROM sessions WHERE id=? AND expires>?').get(hashToken(value), Date.now());
    }
    next();
  });
  app.get('/api/auth/status', (req,res) => res.json({authenticated: Boolean(req.session), csrf: req.session?.csrf, configured: Boolean(db.prepare('SELECT 1 FROM admin').get())}));
  app.post('/api/auth/login', (req,res) => {
    const now = Date.now();
    const claimedIp=req.get('cf-connecting-ip');
    const proxied=req.hostname==='oxinvo.com'&&req.get('x-forwarded-proto')==='https'&&isIP(claimedIp||'');
    const ip=proxied?claimedIp:req.ip;
    db.prepare('DELETE FROM login_attempts WHERE at<?').run(now-7*86400000);
    const failures = db.prepare('SELECT count(*) n, count(CASE WHEN ip=? THEN 1 END) own FROM login_attempts WHERE ok=0 AND at>?').get(ip,now-15*60000);
    if (failures.own >= 7 || failures.n >= 40) return res.status(429).json({error:'Too many attempts'});
    const admin = db.prepare('SELECT * FROM admin').get();
    if (!admin) return res.status(503).json({error:'Administrator credentials are missing'});
    const input=loginBody.safeParse(req.body);
    if(!input.success) return res.status(400).json({error:'Invalid login input'});
    const ok = verify(input.data.password, admin.hash) && input.data.username === admin.username;
    db.prepare('INSERT INTO login_attempts(ip,ok,at) VALUES(?,?,?)').run(ip, Number(ok), now);
    if (!ok) return res.status(401).json({error:'Invalid credentials'});
    const value = token();
    const csrf = token();
    transaction(db, () => {
      db.prepare('DELETE FROM sessions WHERE expires<=? OR id=?').run(now,req.session?.id ?? '');
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hashToken(value),csrf,now+lifetime);
    });
    res.cookie(cookie,value,{...cookieOptions(req),maxAge:lifetime}).json({authenticated:true,csrf});
  });
  app.use('/api', (req,res,next) => {
    if (!req.session) return res.status(401).json({error:'Authentication required'});
    if (!['GET','HEAD'].includes(req.method) && req.get('x-csrf-token') !== req.session.csrf) return res.status(403).json({error:'Invalid CSRF token'});
    next();
  });
  app.post('/api/auth/logout',(req,res) => {
    db.prepare('DELETE FROM sessions WHERE id=?').run(req.session.id);
    res.clearCookie(cookie,cookieOptions(req)).json({ok:true});
  });
  app.post('/api/auth/password',(req,res) => {
    const input=passwordBody.safeParse(req.body);
    if(!input.success) return res.status(400).json({error:'Use 12 to 256 characters for the new password'});
    const {oldPassword,newPassword}=input.data;
    if (!verify(oldPassword,db.prepare('SELECT hash FROM admin').get().hash)) return res.status(401).json({error:'Invalid current password'});
    transaction(db, () => {
      db.prepare('UPDATE admin SET hash=?').run(passwordHash(newPassword));
      db.exec('DELETE FROM sessions');
    });
    res.clearCookie(cookie,cookieOptions(req)).json({ok:true});
  });
}

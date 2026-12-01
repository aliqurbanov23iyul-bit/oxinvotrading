import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Duplex } from 'node:stream';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/main.mjs';
import { database, saveBackup, transaction } from '../server/db.mjs';
import { verify, passwordHash } from '../server/auth.mjs';
import { assess, ema, indicators, rsi } from '../server/analysis.mjs';
import { exitPrice, paper, profit, simulate, sizing } from '../server/paper.mjs';
import { telegram, telegramAllowed } from '../server/integrations.mjs';

const origin='http://127.0.0.1:3000';
function request(app,path,{method='GET',body,headers={}}={}) {
  return new Promise((resolve,reject)=>{
    const chunks=[];
    const socket=new Duplex({read(){},write(chunk,_encoding,callback){chunks.push(Buffer.from(chunk));callback();}});
    const server=createServer(app);
    socket.setTimeout=()=>socket; Object.defineProperty(socket, 'remoteAddress', {value:'127.0.0.1'});
    socket.on('error',reject);
    const timeout=setTimeout(()=>reject(new Error('HTTP request timed out')),4000);
    socket.on('finish',()=>{
      clearTimeout(timeout);
      const raw=Buffer.concat(chunks).toString('utf8');
      const at=raw.indexOf('\r\n\r\n');
      const head=raw.slice(0,at),content=raw.slice(at+4);
      const length=Number(/^content-length: (\d+)/im.exec(head)?.[1]);
      const text=Number.isFinite(length)?Buffer.from(content).subarray(0,length).toString():content;
      resolve({status:Number(head.split(' ')[1]),head,text,json:()=>JSON.parse(text),cookie:/^set-cookie: ([^;]+)/im.exec(head)?.[1]});
    });
    const input=body===undefined?'':JSON.stringify(body);
    const entries={host:'127.0.0.1:3000',connection:'close',...(input?{'content-type':'application/json','content-length':Buffer.byteLength(input)}:{}),...headers};
    server.emit('connection',socket);
    socket.push(method+' '+path+' HTTP/1.1\r\n'+Object.entries(entries).map(([key,value])=>key+': '+value).join('\r\n')+'\r\n\r\n'+input);
  });
}
const password='test-'+randomBytes(24).toString('hex');
const hash=passwordHash(password);
const openApp=(overrides={})=>createApp({jobs:false,dbPath:':memory:',overrides:{
  ADMIN_USERNAME:'test-admin',ADMIN_PASSWORD_HASH:hash,APP_ORIGINS:origin,
  TELEGRAM_BOT_TOKEN:'',TELEGRAM_ALLOWED_IDS:'',...overrides
}});
async function login(app,host='127.0.0.1:3000') {
  return request(app,'/api/auth/login',{method:'POST',body:{username:'test-admin',password},headers:{origin,host}});
}
test('Argon2id accepts the right password and rejects altered credentials',()=>{
  assert.match(hash,/^\$argon2id\$/);assert.equal(verify(password,hash),true);assert.equal(verify(password+'!',hash),false);
});
test('HTTP health response, same-origin SPA and private paths',async t=>{
  const x=openApp();t.after(()=>x.close());
  const response=await request(x.app,'/api/health');
  assert.equal(response.status,200);assert.deepEqual(response.json(),{status:'online'});
  assert.match(response.head,/x-content-type-options: nosniff/i);
  assert.match(response.head,/x-frame-options: DENY/i);
  assert.doesNotMatch(response.head,/strict-transport-security:/i);
  const https=(await request(x.app,'/api/health',{headers:{host:'oxinvo.com'}})).head;
  assert.match(https,/strict-transport-security: max-age=31536000/i);
  assert.equal((await request(x.app,'/api/auth/status')).json().configured,true);
  assert.equal((await request(x.app,'/api/system/status')).status,401);
  assert.equal((await request(x.app,'/.env')).status,404);
  assert.equal((await request(x.app,'/data/oxinvo.sqlite')).status,404);
  const home=await request(x.app,'/');
  assert.equal(home.status,200);assert.match(home.text,/OXINVO/);assert.match(home.head,/content-security-policy:/i);
  assert.doesNotMatch(home.head,/upgrade-insecure-requests/i);
});
test('Public markets returns live ticker fields without an admin session', async t => {
  const tickerTime=Date.now();
  const calls=[];
  t.mock.method(globalThis,'fetch',async address=>{
    const url=new URL(address);
    calls.push(url.pathname);
    if(url.pathname.endsWith('/exchangeInfo')){
      return Response.json({symbols:[
        {symbol:'BTCUSDT',quoteAsset:'USDT',status:'TRADING',isSpotTradingAllowed:true},
        {symbol:'ETHUSDT',quoteAsset:'USDT',status:'TRADING',isSpotTradingAllowed:true}
      ]});
    }
    if(url.pathname.endsWith('/ticker/24hr')){
      return Response.json([{symbol:'BTCUSDT',lastPrice:'90000',priceChangePercent:'1.5',quoteVolume:'19000000',closeTime:tickerTime}]);
    }
    return new Response(null,{status:404});
  });
  const x=openApp();
  t.after(()=>x.close());
  const result=await request(x.app,'/api/public/markets');
  assert.equal(result.status,200);
  assert.deepEqual(result.json(),{rows:[{symbol:'BTCUSDT',price:90000,change:1.5,volume:19000000,time:tickerTime}]});
  assert.deepEqual(calls,['/api/v3/exchangeInfo','/api/v3/ticker/24hr']);
});

test('Virtual starting balance is optional and preserves existing account history',async t=>{
  const x=openApp();t.after(()=>x.close());
  const anonymous=await request(x.app,'/api/paper/start',{method:'POST',body:{balance:100},headers:{origin}});
  assert.equal(anonymous.status,401);
  const db=database(':memory:');t.after(()=>db.close());
  const account=paper(db,{quote:async()=>({price:100})},()=>({fee:.001,slippage:0,risk:.01,dailyLoss:1.5}));
  db.prepare('INSERT INTO equity(at,balance,equity) VALUES(?,?,?)').run(42,30,30);
  assert.equal((await account.snapshot()).balance,30);
  assert.throws(()=>account.start(2.001),/Invalid virtual starting balance/);
  assert.deepEqual(account.start(125.75),{balance:125.75});
  const state=await account.snapshot();
  assert.equal(state.canChooseStartingBalance,false);
  assert.equal(state.equityCurve.find(point=>point.at===42)?.equity,30);
  assert.throws(()=>account.start(100),/existing virtual trading history/);
  const oldDb=database(':memory:');t.after(()=>oldDb.close());
  const oldAccount=paper(oldDb,{quote:async()=>({price:100})},()=>({fee:.001,slippage:0,risk:.01,dailyLoss:1.5}));
  await oldAccount.open('BTCUSDT','LONG',95,110);
  assert.throws(()=>oldAccount.start(100),/existing virtual trading history/);
  assert.equal((await oldAccount.snapshot()).open.length,1);
});
test('Authentication, origin and CSRF, session expiration, logout and cookie scopes',async t=>{
  const x=openApp();t.after(()=>x.close());
  const attempt={method:'POST',body:{username:'test-admin',password:'wrong'},headers:{origin}};
  assert.equal((await request(x.app,'/api/auth/login',attempt)).status,401);
  assert.equal((await request(x.app,'/api/auth/login',{...attempt,headers:{origin:'https://example.org'}})).status,403);
  const logged=await login(x.app);
  assert.equal(logged.status,200);assert.match(logged.head,/HttpOnly; SameSite=Strict/);assert.doesNotMatch(logged.head,/; Secure/);
  const outside=await login(x.app,'oxinvo.com');assert.match(outside.head,/; Secure/);
  const headers={cookie:logged.cookie,origin,'x-csrf-token':logged.json().csrf};
  assert.equal((await request(x.app,'/api/paper',{headers})).json().balance,30);
  assert.equal((await request(x.app,'/api/paper/reset',{method:'POST',headers:{cookie:logged.cookie,origin},body:{confirm:'RESET'}})).status,403);
  assert.equal((await request(x.app,'/api/paper/reset',{method:'POST',headers,body:{confirm:'RESET'}})).status,200);
  assert.equal((await request(x.app,'/api/not-a-route',{headers})).status,404);
  assert.equal((await request(x.app,'/api/auth/logout',{method:'POST',headers})).status,200);
  assert.equal((await request(x.app,'/api/paper',{headers})).status,401);
  const second=await login(x.app);
  x.db.exec('UPDATE sessions SET expires=0');
  assert.equal((await request(x.app,'/api/paper',{headers:{cookie:second.cookie}})).status,401);
});
test('The seventh failed login blocks further attempts',async t=>{
  const x=openApp();t.after(()=>x.close());
  const attempt={method:'POST',body:{username:'test-admin',password:'wrong'},headers:{origin}};
  for(let i=0;i<7;i++) assert.equal((await request(x.app,'/api/auth/login',attempt)).status,401);
  assert.equal((await login(x.app)).status,429);
});
test('SQLite migration, persistence and a consistent backup',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'oxinvo-test-')), path=join(dir,'store.sqlite');
  try {
    const a=database(path);a.exec('UPDATE account SET balance=28 WHERE id=1');a.close();
    const b=database(path);assert.equal(b.prepare('SELECT balance FROM account').get().balance,28);
    const backupName=await saveBackup(b,dir);b.close();
    const c=database(join(dir,backupName));assert.equal(c.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.equal(c.prepare('SELECT balance FROM account').get().balance,28);c.close();
  } finally {rmSync(dir,{recursive:true,force:true});}
});
const base=Date.UTC(2025,0,1);
function bars(count,step=900000,sign=1) {
  return Array.from({length:count},(_,i)=>{const close=300+sign*(i*.3+Math.sin(i/4)*2);return {time:base+i*step,end:base+(i+1)*step-1,open:close-.15,close,high:close+.5,low:close-.5,volume:100+i%17};});
}
test('Technical indicators are deterministic and stale or future candles are ignored',()=>{
  assert.equal(ema([1,2,3,4],3),3);
  assert.equal(rsi(Array.from({length:20},(_,i)=>i)).at(-1),100);
  assert.equal(indicators(bars(199)),null);
  const rows=bars(230);
  const values=indicators(rows);
  assert.equal(values.trend,'up');assert.ok(values.atr>0&&values.adx>=0&&values.adx<=100);
  const options={now:rows.at(-1).end+1,minimum:40};
  const result=assess(rows,rows,'15m',options);
  assert.equal(result.direction,'LONG');assert.ok(result.targets[0]>result.entry&&result.stop<result.entry);
  assert.equal(assess(rows,rows,'15m',{...options,now:options.now+3600000}).direction,'WAIT');
  const future={...rows.at(-1),end:options.now+60000,close:999999};
  assert.deepEqual(assess([...rows,future],rows,'15m',options),result);
});
test('Paper trading sizing, fees, short PnL and stop-first execution',()=>{
  assert.equal(sizing({balance:30,entry:100,stop:95,risk:.01,fee:0,slippage:0}),.06);
  assert.deepEqual(exitPrice({direction:'LONG',stop:95,target:110},{low:90,high:120,open:92}),[92,'Stop Loss Hit']);
  assert.deepEqual(profit({direction:'SHORT',entry:100,qty:1,fee:0},95,0,0),{exit:95,pnl:5});
});
test('Virtual position lifecycle uses quote input, settles once and preserves margin accounting',async t=>{
  const db=database(':memory:');t.after(()=>db.close());
  let mark=100, closedCandles=[];
  const market={quote:async()=>({price:mark}),candles:async()=>closedCandles};
  const trading=paper(db,market,()=>({fee:0,slippage:0,risk:.01,dailyLoss:1.5}));
  const position=await trading.open('BTCUSDT','LONG',95,110);
  await assert.rejects(trading.open('BTCUSDT','LONG',95,110),/already exists/);
  assert.equal((await trading.snapshot()).balance,24);
  mark=112;closedCandles=[{open:105,high:112,low:102,end:Date.now()+60000}];await trading.track();
  const state=await trading.snapshot(true);
  assert.equal(state.balance,30.6);assert.equal(state.open.length,0);assert.equal(state.wins,1);
  await assert.rejects(trading.close(position.id),/not found/);
  trading.reset();assert.equal((await trading.snapshot()).balance,30);
});
test('Historical simulation skips warm-up and is prefix-causal',()=>{
  const rows=bars(460);
  rows.forEach((r,i)=>r.volume=i%4===0?180:80);
  const params={start:rows[250].time,timeframe:'15m',balance:30,fee:.001,slippage:.0005,risk:.01,strategy:'standard'};
  const result=simulate(rows,rows,params);
  const tail=simulate(rows.slice(0,400),rows.slice(0,400),params);
  assert.equal(result.equityCurve.length,210);assert.deepEqual(result.equityCurve.slice(0,149),tail.equityCurve.slice(0,149));
  assert.ok(result.trades.length>0);
  assert.ok(result.trades.every(p=>p.opened>=params.start&&p.closed>=p.opened));
});
test('Telegram authorization requires private chat and both IDs',()=>{
  const message={chat:{id:500,type:'private'},from:{id:500}};
  assert.equal(telegramAllowed(message,['500']),true);
  assert.equal(telegramAllowed(message,['501']),false);
  assert.equal(telegramAllowed({...message,chat:{id:501,type:'private'}},['500']),false);
  assert.equal(telegramAllowed({...message,chat:{id:500,type:'group'}},['500']),false);
});

test('Zod validates auth, SQL resource IDs and managed Telegram settings',async t=>{
  const x=openApp({TELEGRAM_ALLOWED_IDS:'500'});t.after(()=>x.close());
  const bad=await request(x.app,'/api/auth/login',{method:'POST',headers:{origin},body:{username:{value:'test-admin'},password}});
  assert.equal(bad.status,400);
  const logged=await login(x.app);
  const headers={cookie:logged.cookie,origin,'x-csrf-token':logged.json().csrf};
  assert.equal((await request(x.app,'/api/telegram/send-test',{method:'POST',headers:{origin}})).status,401);
  assert.equal((await request(x.app,'/api/telegram/send-test',{method:'POST',headers:{origin,cookie:logged.cookie}})).status,403);
  assert.equal((await request(x.app,'/api/signals/1e3/cancel',{method:'POST',headers})).status,400);
  const settings=(await request(x.app,'/api/settings',{headers})).json();
  assert.equal(settings.telegramIdsManaged,true);
  assert.equal((await request(x.app,'/api/settings',{method:'PUT',headers,body:{...settings,telegramIds:['0']}})).status,400);
  const put=await request(x.app,'/api/settings',{method:'PUT',headers,body:{...settings,telegramIds:['600'],theme:'light'}});
  assert.equal(put.status,200);
  assert.deepEqual(put.json().telegramIds,['500']);
  assert.equal(put.json().theme,'light');
  assert.equal((await request(x.app,'/api/market/chart?symbol=BTCUSDT&symbol=ETHUSDT&timeframe=15m',{headers})).status,400);
});

test('SQLite transactions roll back after errors and enforce foreign keys',()=>{
  const db=database(':memory:');
  try {
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
    assert.throws(()=>transaction(db,()=>{
      db.exec('UPDATE account SET balance=1 WHERE id=1');
      throw new Error('rollback test');
    }),/rollback test/);
    assert.equal(db.prepare('SELECT balance FROM account').get().balance,30);
  } finally {db.close();}
});

test('Telegram validates upstream responses and sends tests only to the configured recipient',async t=>{
  const db=database(':memory:');t.after(()=>db.close());
  const fakeToken='123456789:'+randomBytes(24).toString('base64url');
  let sent,fail=false;
  const bot=telegram(db,{TELEGRAM_BOT_TOKEN:fakeToken},()=>({telegramIds:['500']}),{},{
    fetcher:async(url,options)=>{
      if(fail) throw new Error('network failure at '+url);
      if(url.endsWith('/getMe'))return Response.json({ok:true,result:{username:'example_bot',private:'ignored'}});
      sent=JSON.parse(options.body);
      return Response.json({ok:true,result:{message_id:1}});
    }
  });
  assert.deepEqual(await bot.test(),{username:'example_bot'});
  assert.deepEqual(await bot.sendTest(),{delivered:true});
  assert.equal(sent.chat_id,'500');
  await assert.rejects(bot.sendTest(),/Wait before/);
  fail=true;
  await assert.rejects(bot.test(),error=>error.message==='Telegram network unavailable'&&!error.message.includes(fakeToken));
  assert.equal(telegramAllowed({chat:{id:501,type:'private'},from:{id:500}},['500','501']),false);
});

test('Council routes are private, reject missing CSRF and keep Paper Trading untouched',async t=>{
  const x=openApp();t.after(()=>x.close());
  assert.equal((await request(x.app,'/api/ai/config')).status,401);
  const session=await login(x.app);
  const headers={origin,cookie:session.cookie,'x-csrf-token':session.json().csrf};
  const call=(path,method,body)=>request(x.app,path,{method,body,headers});
  const config=(await call('/api/ai/config','GET')).json();
  assert.deepEqual(config.models,[]);
  const noCsrf=await request(x.app,'/api/system/scanner',{method:'PUT',headers:{origin,cookie:session.cookie},body:{enabled:false}});
  assert.equal(noCsrf.status,403);
  assert.equal((await call('/api/ai/reports','POST',{symbol:'BTCUSDT',timeframe:'15m',mode:'UNKNOWN'})).status,400);
  assert.deepEqual((await call('/api/ai/reports','GET')).json(),[]);
  const before=(await call('/api/paper','GET')).json();
  assert.equal((await call('/api/system/scanner','PUT',{enabled:false})).json().enabled,false);
  assert.deepEqual((await call('/api/paper','GET')).json(),before);
});
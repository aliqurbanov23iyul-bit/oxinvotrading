import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp} from '../server/main.mjs';
import {passwordHash} from '../server/auth.mjs';

const live='http://127.0.0.1:3000';
let isolated, server;
try {
  const health=await fetch(live+'/api/health',{signal:AbortSignal.timeout(5000)});
  assert.equal(health.status,200);
  assert.equal((await health.json()).status,'online');
  console.log('PASS existing Windows HTTP 200');

  const password=randomBytes(24).toString('hex');
  isolated=createApp({
    dbPath:':memory:',jobs:false,
    overrides:{ADMIN_USERNAME:'live-probe',ADMIN_PASSWORD_HASH:passwordHash(password),APP_ORIGINS:live,TELEGRAM_BOT_TOKEN:'',TELEGRAM_ALLOWED_IDS:''}
  });
  server=isolated.app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/api';
  let session,csrf;
  async function request(path,method='GET',body) {
    const response=await fetch(base+path,{
      method,
      headers:{Origin:live,'Content-Type':'application/json',...(session?{Cookie:session,'X-CSRF-Token':csrf}:{})},
      body:body===undefined?undefined:JSON.stringify(body),
      signal:AbortSignal.timeout(45000)
    });
    const data=await response.json();
    assert.ok(response.ok,path+' HTTP '+response.status+' '+(data.error||''));
    return {data,response};
  }
  const logged=await request('/auth/login','POST',{username:'live-probe',password});
  session=logged.response.headers.get('set-cookie').split(';',1)[0];
  csrf=logged.data.csrf;
  assert.equal((await request('/auth/status')).data.authenticated,true);
  console.log('PASS administrator HTTP login with an isolated test account');
  const settings=(await request('/settings')).data;
  await request('/settings','PUT',{...settings,symbols:['BTCUSDT'],timeframes:['15m']});
  const market={symbol:'BTCUSDT',timeframe:'15m'};
  const chart=(await request('/market/chart?'+new URLSearchParams(market))).data;
  assert.ok(chart.candles.length>=200);
  assert.ok(chart.quote.price>0);
  console.log('PASS Binance BTCUSDT candles and market quote');
  const analysis=(await request('/analyses','POST',market)).data;
  assert.ok(analysis.fresh&&analysis.values&&Number.isFinite(analysis.score));
  assert.ok(['LONG','SHORT','WAIT'].includes(analysis.direction));
  console.log('PASS live AI analysis',analysis.direction,'score',analysis.score);
  await request('/market/scan','POST');
  let scan;
  for(let i=0;i<45;i++){
    scan=(await request('/market/scanner')).data;
    if(scan.scanner.status!=='scanning')break;
    await delay(500);
  }
  assert.equal(scan.scanner.status,'online');
  assert.ok(scan.snapshots.some(row=>row.symbol===market.symbol));
  assert.equal(scan.scanner.progress,1);
  const signals=(await request('/signals')).data;
  console.log('PASS live signal scan, signals recorded:',signals.length);
  const starting=(await request('/paper')).data;
  assert.equal(starting.balance,30);
  const opening=(await request('/paper','POST',{
    symbol:market.symbol,direction:'LONG',stop:chart.quote.price*.95,target:chart.quote.price*1.05
  })).data;
  assert.ok(opening.id&&opening.qty>0);
  const open=(await request('/paper')).data;
  assert.equal(open.open.length,1);
  assert.ok(open.balance<30);
  const closed=(await request('/paper/'+opening.id+'/close','POST')).data;
  const summary=(await request('/paper')).data;
  assert.equal(summary.open.length,0);
  assert.equal(summary.total,1);
  assert.ok(Number.isFinite(closed.pnl)&&Math.abs(summary.balance-(30+closed.pnl))<1e-8);
  console.log('PASS live-quote Paper Trading open and close using an isolated 30 USDT account');
} catch(error) {
  console.error('FAIL live verification:',error.cause?.code||error.message);
  process.exitCode=1;
} finally {
  if(server) await new Promise(resolve=>server.close(resolve));
  isolated?.close();
}

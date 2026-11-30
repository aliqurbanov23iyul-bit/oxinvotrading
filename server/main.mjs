import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { auth } from './auth.mjs';
import { database, saveBackup } from './db.mjs';
import { assess, higherFrame } from './analysis.mjs';
import { createMarket, defaults, validSymbol, frames } from './market.mjs';
import { paper, runBacktest } from './paper.mjs';
import { telegram, refreshNews, newsSources } from './integrations.mjs';
import { explain, supportedProviders } from './providers.mjs';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const fromFile=path=>existsSync(path)?parseEnv(readFileSync(path,'utf8')):{};
const old=fromFile(resolve(root,'../current-signal-bot/.env'));
const config={ADMIN_USERNAME:old.ADMIN_USERNAME,ADMIN_PASSWORD_HASH:old.ADMIN_PASSWORD_HASH,TELEGRAM_BOT_TOKEN:old.TELEGRAM_BOT_TOKEN,...fromFile(resolve(root,'.env')),...process.env};
const baseSettings={theme:'dark',language:'az',enabled:true,interval:300,symbols:defaults,timeframes:['15m','1h'],minimum:70,
  risk:.01,dailyLoss:1.5,fee:.001,slippage:.0005,telegramIds:(config.TELEGRAM_ALLOWED_IDS||'').split(',').map(x=>x.trim()).filter(x=>/^\d{1,16}$/.test(x)),newsSources,
  notifications:{signals:true,system:true,reports:true,market:true},provider:'local'};
const getNumber=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
const validSettings=s=>s&&['dark','light'].includes(s.theme)&&['az','en'].includes(s.language)&&typeof s.enabled==='boolean'&&Number.isInteger(s.interval)&&getNumber(s.interval,60,86400)&&
  Array.isArray(s.symbols)&&s.symbols.length>0&&s.symbols.length<=500&&s.symbols.every(validSymbol)&&Array.isArray(s.timeframes)&&s.timeframes.length>0&&s.timeframes.every(f=>Object.hasOwn(frames,f))&&
  getNumber(s.minimum,0,100)&&getNumber(s.risk,.001,.1)&&getNumber(s.dailyLoss,.01,30)&&getNumber(s.fee,0,.05)&&getNumber(s.slippage,0,.05)&&
  Array.isArray(s.telegramIds)&&s.telegramIds.length<=50&&s.telegramIds.every(id=>typeof id==='string'&&/^\d{1,16}$/.test(id))&&
  Array.isArray(s.newsSources)&&s.newsSources.every(source=>newsSources.includes(source))&&['signals','system','reports','market'].every(k=>typeof s.notifications?.[k]==='boolean')&&supportedProviders.includes(s.provider);
const json=rows=>rows.map(({data,...row})=>({...JSON.parse(data),...row}));
const serviceError=error=>/Binance (unavailable|rate limit)/.test(error.message)?503:400;
const fmt=n=>n===null||n===undefined?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:8});
const formatSignal=s=>['OXINVO • '+s.symbol+' '+s.direction,'Entry '+fmt(s.entry),'SL '+fmt(s.stop),'TP '+s.targets?.map(fmt).join(' / '),'Analysis score '+s.score+' · '+s.timeframe+' · '+s.risk].join('\n');

export function createApp({dbPath=resolve(root,'data/oxinvo.sqlite'),overrides={},jobs=true}={}) {
  const cfg={...config,...overrides};
  const db=database(dbPath);
  const settings=()=>({...baseSettings,...JSON.parse(db.prepare('SELECT body FROM settings').get()?.body||'{}')});
  const saveSettings=s=>db.prepare('INSERT INTO settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').run(JSON.stringify(s));
  const log=(level,message)=>db.prepare('INSERT INTO logs(level,message,at) VALUES(?,?,?)').run(level,message,Date.now());
  const market=createMarket(log), trading=paper(db,market,settings);
  const scanner={status:'waiting',last:null,error:null,next:null,progress:0,total:0};
  let news={}, fear=null, scanning=false, tracking=false, nextScan=0, closed=false;
  const reads=()=>json(db.prepare('SELECT * FROM signals ORDER BY at DESC LIMIT 5000').all());
  const queryNews=()=>json(db.prepare('SELECT * FROM news ORDER BY at DESC LIMIT 100').all());
  const alerts=()=>db.prepare('SELECT event,at,status FROM notifications ORDER BY at DESC LIMIT 60').all();
  const snapshots=()=>json(db.prepare('SELECT * FROM snapshots ORDER BY symbol').all());
  const status=()=>({database:db.prepare('PRAGMA quick_check(1)').get().quick_check,market:market.state,telegram:bot.state,scanner,
    analysis:'local rules',news,fear,now:Date.now(),pid:process.pid});
  async function analyze(symbol,timeframe,withExplanation=false) {
    const [bars,confirm]=await Promise.all([market.candles(symbol,timeframe),market.candles(symbol,higherFrame(timeframe))]);
    const topic={BTCUSDT:'Bitcoin',ETHUSDT:'Ethereum'}[symbol]||'Altcoins';
    const related=queryNews().filter(row=>row.category===topic&&Date.now()-row.at<86400000);
    const sentiment=related.length?related.reduce((n,x)=>n+x.sentiment,0)/related.length:0;
    const result={...assess(bars,confirm,timeframe,{minimum:settings().minimum,sentiment}),symbol};
    if(withExplanation) Object.assign(result,await explain(settings().provider,result,cfg));
    db.prepare('INSERT INTO analyses(symbol,at,data) VALUES(?,?,?)').run(symbol,result.at,JSON.stringify(result));
    return result;
  }
  const analyses=()=>json(db.prepare('SELECT * FROM analyses ORDER BY id DESC LIMIT 30').all());
  async function scan() {
    if(scanning) return;
    scanning=true;
    const s=settings(), now=Date.now();
    Object.assign(scanner,{status:'scanning',progress:0,total:s.symbols.length*s.timeframes.length,error:null});
    try {
      await market.get('ping',10);
      for(const symbol of s.symbols) {
        if(closed) break;
        try {
          const quote=await market.quote(symbol);
          db.prepare('INSERT INTO snapshots VALUES(?,?,?) ON CONFLICT(symbol) DO UPDATE SET at=excluded.at,data=excluded.data').run(symbol,quote.time,JSON.stringify(quote));
          if(s.notifications.market&&Math.abs(quote.change)>=10) void bot.notify('volatility:'+symbol+':'+Math.floor(now/86400000),symbol+' 24h move '+fmt(quote.change)+'%');
          for(const timeframe of s.timeframes) {
            const result=await analyze(symbol,timeframe);
            scanner.progress++;
            if(result.direction==='WAIT'||result.stop<=0||result.targets.some(x=>x<=0)) continue;
            const previous=db.prepare("SELECT 1 FROM signals WHERE symbol=? AND direction=? AND json_extract(data,'$.timeframe')=? AND (at>? OR (status IN ('Pending','Active','TP1 Hit','TP2 Hit') AND expires>?))").get(symbol,result.direction,timeframe,now-Math.max(s.interval*1000,frames[timeframe]),now);
            if(previous) continue;
            const id=db.prepare("INSERT INTO signals(symbol,direction,status,at,expires,data) VALUES(?,?,'Pending',?,?,?)").run(symbol,result.direction,result.at,result.expires,JSON.stringify(result)).lastInsertRowid;
            if(s.notifications.signals) void bot.notify('signal:'+id,formatSignal(result));
          }
          await new Promise(r=>setTimeout(r,125));
        } catch(error) {scanner.error=error.message;if(error.message.includes('rate limit')) break;}
      }
      scanner.status=scanner.error?'degraded':'online';
      scanner.last=Date.now();
    } catch(error) {
      Object.assign(scanner,{status:'unavailable',error:error.message,last:Date.now()});
      log('warn',error.message);
      if(s.notifications.system) void bot.notify('scanner:'+Math.floor(now/3600000),'OXINVO: '+error.message);
    } finally {
      scanning=false;
      nextScan=Date.now()+s.interval*1000;
      scanner.next=nextScan;
    }
  }

  async function track() {
    if(tracking) return;
    tracking=true;
    try {
      await trading.track();
      const active=json(db.prepare("SELECT * FROM signals WHERE status IN ('Pending','Active','TP1 Hit','TP2 Hit')").all());
      const update=db.prepare('UPDATE signals SET status=? WHERE id=? AND status=?');
      for(const row of active) {
        let next=row.status;
        if(Date.now()>=row.expires) {
          next='Expired';
          const data={...row,finalResult:row.status.startsWith('TP')?row.status:'Expired'};
          db.prepare('UPDATE signals SET status=?,data=? WHERE id=? AND status=?').run(next,JSON.stringify(data),row.id,row.status);
          continue;
        }
        const quote=await market.quote(row.symbol).catch(()=>null);
        if(!quote) continue;
        const price=quote.price, long=row.direction==='LONG';
        if(row.status==='Pending') {
          if(price>=row.entryZone[0]&&price<=row.entryZone[1]) next='Active';
        } else if(long?price<=row.stop:price>=row.stop) next='Stop Loss Hit';
        else {
          const hit=row.targets.filter(x=>long?price>=x:price<=x).length;
          const prior=Number(row.status[2])||0;
          if(hit>prior) next='TP'+hit+' Hit';
        }
        if(next!==row.status&&update.run(next,row.id,row.status).changes&&settings().notifications.signals) void bot.notify('signal:'+row.id+':'+next,row.symbol+' '+row.direction+' · '+next+' · '+fmt(price));
      }
      await trading.snapshot(true);
    } finally {tracking=false;}
  }
  const setEnabled=enabled=>{saveSettings({...settings(),enabled}); if(enabled) nextScan=0; else if(!scanning) scanner.status='paused';};
  const resolveSymbol=s=>{const symbol=(s||'BTCUSDT').toUpperCase().replace('/','');if(!validSymbol(symbol)) throw new Error('Invalid USDT pair');return symbol;};
  const commands={
    start:()=> 'OXINVO • Private market terminal\n'+Object.keys(commands).map(k=>'/'+k).join(' '),
    help:()=>commands.start(),
    status:()=>JSON.stringify(status(),null,2),
    price:async arg=>{const q=await market.quote(resolveSymbol(arg));return q.symbol+' '+fmt(q.price)+' USDT';},
    analyze:async arg=>formatSignal(await analyze(resolveSymbol(arg),'15m')),
    signals:()=>reads().slice(0,5).map(formatSignal).join('\n\n')||'No signals',
    market:()=>snapshots().slice(0,12).map(q=>q.symbol+' '+fmt(q.price)+' ('+fmt(q.change)+'%)').join('\n')||'No market snapshots',
    balance:async()=>fmt((await trading.snapshot()).balance)+' virtual USDT',
    positions:async()=> (await trading.snapshot()).open.map(x=>x.symbol+' '+x.direction+' @ '+fmt(x.entry)).join('\n')||'No open positions',
    history:async()=> (await trading.snapshot()).trades.slice(0,10).map(x=>x.symbol+' '+fmt(x.pnl)+' USDT').join('\n')||'No closed positions',
    pnl:async()=>{const p=await trading.snapshot();return 'Daily '+fmt(p.dailyPnl)+' · Total '+fmt(p.net)+' virtual USDT';},
    settings:()=>settings().symbols.join(', ')+' · Every '+settings().interval+'s',
    pause:()=>{setEnabled(false);return 'Scanner paused';},resume:()=>{setEnabled(true);return 'Scanner resumed';}
  };
  const bot=telegram(db,cfg,settings,commands);
  const app=express();
  app.disable('x-powered-by');
  app.use((req,res,next)=>{
    res.set({'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Cross-Origin-Opener-Policy':'same-origin'});
    if(req.get('host')==='oxinvo.com') res.set('Strict-Transport-Security','max-age=31536000');
    next();
  });
  app.use(express.json({limit:'32kb'}));
  app.get('/api/health',(_req,res)=>{res.set('Cache-Control','no-store');const ok=db.prepare('SELECT 1 AS ok').get().ok===1;res.status(ok?200:503).json({status:ok?'online':'offline'});});
  auth(app,db,cfg);
  const route=(method,path,handler)=>app[method]('/api'+path,async(req,res,next)=>{
    try {res.json(await handler(req));} catch(error) {if(error.code?.startsWith('ERR_SQLITE')) return next(error);res.status(serviceError(error)).json({error:error.message});}
  });
  const inputSymbol=s=>{if(!validSymbol(s)) throw new Error('Invalid USDT pair');return s;};
  const inputFrame=f=>{if(!Object.hasOwn(frames,f)) throw new Error('Invalid timeframe');return f;};
  const id=n=>{const value=Number(n);if(!Number.isSafeInteger(value)||value<1) throw new Error('Invalid ID');return value;};
  route('get','/system/status',status);
  route('get','/system/logs',()=>db.prepare('SELECT level,message,at FROM logs ORDER BY id DESC LIMIT 100').all());
  route('get','/dashboard',async()=>({system:status(),paper:await trading.snapshot(),signals:reads().slice(0,60),analyses:analyses().slice(0,6),notifications:alerts().slice(0,6),logs:db.prepare('SELECT level,message,at FROM logs ORDER BY id DESC LIMIT 6').all(),quotes:await Promise.allSettled(defaults.slice(0,2).map(market.quote))}));
  route('get','/market/pairs',market.pairs);
  route('get','/market/scanner',()=>({scanner,snapshots:snapshots()}));
  route('post','/market/scan',()=>{if(!scanning) void scan();return scanner;});
  route('get','/market/chart',async req=>{
    const symbol=inputSymbol(req.query.symbol), timeframe=inputFrame(req.query.timeframe);
    const [candles,quote,depth,derivatives]=await Promise.all([market.candles(symbol,timeframe),market.quote(symbol).catch(()=>null),market.depth(symbol).catch(()=>null),market.derivatives(symbol)]);
    return {candles,quote,depth,derivatives,signals:reads().filter(row=>row.symbol===symbol&&row.timeframe===timeframe)};
  });
  route('get','/analyses',analyses);
  route('post','/analyses',req=>analyze(inputSymbol(req.body.symbol),inputFrame(req.body.timeframe),true));
  route('get','/signals',reads);
  route('post','/signals/:id/cancel',req=>({ok:Boolean(db.prepare("UPDATE signals SET status='Cancelled' WHERE id=? AND status IN ('Pending','Active','TP1 Hit','TP2 Hit')").run(id(req.params.id)).changes)}));
  route('get','/paper',()=>trading.snapshot());
  route('post','/paper',async req=>{
    const {symbol,direction,stop,target}=req.body;
    if(!['LONG','SHORT'].includes(direction)||!getNumber(stop,Number.MIN_VALUE,1e9)||!getNumber(target,Number.MIN_VALUE,1e9)) throw new Error('Invalid simulation order');
    const result=await trading.open(inputSymbol(symbol),direction,stop,target);
    await trading.snapshot(true);
    return result;
  });
  route('post','/paper/:id/close',async req=>{const result=await trading.close(id(req.params.id));await trading.snapshot(true);return result;});
  route('post','/paper/reset',req=>{if(req.body.confirm!=='RESET') throw new Error('Confirmation required');trading.reset();return {ok:true};});
  route('get','/news',()=>({sources:news,articles:queryNews()}));
  route('post','/news/refresh',async()=>{news=await refreshNews(db,settings().newsSources);return {sources:news,articles:queryNews()};});
  route('get','/telegram',()=>({state:bot.state,notifications:alerts(),allowed:settings().telegramIds,commands:Object.keys(commands)}));
  route('post','/telegram/test',bot.test);
  route('get','/settings',()=>({...settings(),availableNews:newsSources}));
  route('put','/settings',req=>{
    if(!validSettings(req.body)) throw new Error('Invalid settings');
    const s=Object.fromEntries(Object.keys(baseSettings).map(key=>[key,Array.isArray(req.body[key])?[...new Set(req.body[key])]:req.body[key]]));
    saveSettings(s);nextScan=0;return s;
  });
  route('post','/system/backup',async()=>({name:await saveBackup(db,resolve(root,'backups'))}));
  route('get','/backtests',()=>json(db.prepare("SELECT id,at,json_remove(data,'$.trades','$.equityCurve') data FROM backtests ORDER BY id DESC LIMIT 30").all()));
  route('get','/backtests/:id',req=>{const row=db.prepare('SELECT data FROM backtests WHERE id=?').get(id(req.params.id));if(!row) throw new Error('Backtest not found');return JSON.parse(row.data);});
  let backtesting=false;
  route('post','/backtests',async req=>{
    const {symbol,timeframe,strategy,start,end,balance,risk,fee,slippage}=req.body;
    inputSymbol(symbol);inputFrame(timeframe);
    if(!['standard','strict'].includes(strategy)||!getNumber(balance,1,1e7)||!getNumber(risk,.001,.1)||!getNumber(fee,0,.05)||!getNumber(slippage,0,.05)||!getNumber(start,1483228800000,Date.now())||!getNumber(end,start+frames[timeframe],Date.now()+86400000)) throw new Error('Invalid backtest parameters');
    if(backtesting) throw new Error('A backtest is already running');
    backtesting=true;
    try {
      const parameters={symbol,timeframe,strategy,start,end,balance,risk,fee,slippage};
      const result={...await runBacktest(market,parameters),parameters};
      db.prepare('INSERT INTO backtests(at,data) VALUES(?,?)').run(Date.now(),JSON.stringify(result));
      return result;
    } finally {backtesting=false;}
  });
  app.use('/api',(_req,res)=>res.status(404).json({error:'API route not found'}));
  const dist=resolve(root,'dist');
  app.use(express.static(dist,{index:false,dotfiles:'deny'}));
  app.get('*',(req,res)=>{if(req.path.includes('.')||!existsSync(resolve(dist,'index.html'))) return res.sendStatus(404);res.sendFile(resolve(dist,'index.html'));});
  app.use((error,_req,res,_next)=>{
    if(error.status===400||error.status===413) return res.status(error.status).json({error:'Invalid request body'});
    log('error','HTTP request failed ('+(error.code||'internal')+')');
    res.status(500).json({error:'Internal error'});
  });
  const timers=[];
  const periodic=(fn,ms)=>{const run=()=>{if(!closed) void Promise.resolve().then(fn).catch(()=>{if(!closed) log('warn','Background task failed');});};run();timers.push(setInterval(run,ms));};
  if(jobs) {
    market.connect();bot.start();
    periodic(()=>{if(settings().enabled&&Date.now()>=nextScan) return scan();if(!settings().enabled&&!scanning) scanner.status='paused';},5000);
    periodic(track,30000);
    periodic(async()=>{news=await refreshNews(db,settings().newsSources);},900000);
    periodic(async()=>{const reply=await fetch('https://api.alternative.me/fng/?limit=1',{signal:AbortSignal.timeout(6500)});
      if(reply.ok){const info=(await reply.json()).data?.[0];if(getNumber(Number(info?.value),0,100)) fear={value:Number(info.value),at:Number(info.timestamp)*1000};}},3600000);
    periodic(()=>saveBackup(db,resolve(root,'backups')),86400000);
    periodic(async()=>{
      const now=new Date(), date=now.toISOString().slice(0,10);
      if(!settings().notifications.reports||now.getUTCHours()!==0) return;
      const report=await commands.pnl();
      await bot.notify('daily:'+date,'OXINVO daily · '+report);
      if(now.getUTCDay()===1) {
        const total=db.prepare('SELECT coalesce(sum(pnl),0) AS pnl FROM positions WHERE closed>=?').get(Date.now()-7*86400000).pnl;
        await bot.notify('weekly:'+date,'OXINVO weekly · '+fmt(total)+' virtual USDT');
      }
    },60000);
    log('info','OXINVO started');
    if(settings().notifications.system) void bot.notify('startup:'+Date.now(),'OXINVO backend started.');
  }
  return {app,db,close(){closed=true;for(const timer of timers) clearInterval(timer);bot.stop();market.stop();db.close();}};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const app=createApp({jobs:process.env.OXINVO_MIGRATE_ONLY!=='1'});
  if(process.env.OXINVO_MIGRATE_ONLY==='1') {
    console.log('SQLite integrity:',app.db.prepare('PRAGMA quick_check').get().quick_check);
    app.close();
  } else {
    const server=app.app.listen(3000,'127.0.0.1',()=>console.log('OXINVO listening on 127.0.0.1:3000'));
    server.on('error',error=>{console.error('Listen failed:',error.code);app.close();process.exit(1);});
    function stop(){server.close(()=>{app.close();process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();}
    process.on('SIGINT',stop);process.on('SIGTERM',stop);process.on('message',message=>{if(message==='shutdown') stop();});
  }
}

import express from 'express';
import {marketQuery} from './universe.mjs';
import {aiRoutes,aiService} from './ai-routes.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { secureHeaders } from './security.mjs';
import { backtestBody, marketSelection, paperOrder, resetPaper, resourceId, settingsBody, telegramId, validated } from './validation.mjs';
import { auth } from './auth.mjs';
import { database, saveBackup } from './db.mjs';
import { structureTools, returnCorrelation } from './market-intelligence.mjs';
import { assess, higherFrame } from './analysis.mjs';
import { createMarket, defaults, validSymbol, frames } from './market.mjs';
import { paper, runBacktest } from './paper.mjs';
import { telegram, refreshNews, newsSources } from './integrations.mjs';
import { explain } from './providers.mjs';
import { createTelegramUi, signalCard } from './telegram-ui.mjs';
import { desktopControl, instanceId } from './desktop-control.mjs';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const fromFile=path=>existsSync(path)?parseEnv(readFileSync(path,'utf8')):{};
const old=fromFile(resolve(root,'../current-signal-bot/.env'));
const localTelegram=process.env.LOCALAPPDATA?fromFile(resolve(process.env.LOCALAPPDATA,'OXINVO','telegram.env')):{};
const config={ADMIN_USERNAME:old.ADMIN_USERNAME,ADMIN_PASSWORD_HASH:old.ADMIN_PASSWORD_HASH,TELEGRAM_BOT_TOKEN:old.TELEGRAM_BOT_TOKEN,...fromFile(resolve(root,'.env')),...localTelegram,...process.env};
const baseSettings={theme:'dark',language:'az',enabled:true,interval:300,symbols:defaults,timeframes:['15m','1h'],minimum:70,
  risk:.01,dailyLoss:1.5,fee:.001,slippage:.0005,telegramIds:[],telegramLanguage:'az',newsSources,
  notifications:{signals:true,system:true,reports:false,market:false},provider:'local'};
const getNumber=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
const unique = values => [...new Set(values)];
function configuredTelegramIds(value) {
  if(value === undefined) return null;
  const ids=unique(value.split(',').map(x=>x.trim()).filter(Boolean));
  if(ids.length>50 || ids.some(id=>!telegramId.safeParse(id).success)) throw new Error('Invalid Telegram allowlist configuration');
  return ids;
}
const json=rows=>rows.map(({data,...row})=>({...JSON.parse(data),...row}));
const serviceError=error=>/Binance (unavailable|rate limit)/.test(error.message)?503:400;
const fmt=n=>n===null||n===undefined?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:8});

export function createApp({dbPath=resolve(root,'data/oxinvo.sqlite'),overrides={},jobs=true}={}) {
  const cfg={...config,...overrides};
  const managedIds=configuredTelegramIds(cfg.TELEGRAM_ALLOWED_IDS);
  const db=database(dbPath);
  const storedSettings=()=>({...baseSettings,...JSON.parse(db.prepare('SELECT body FROM settings').get()?.body||'{}')});
  const settings=()=>{
    const stored=storedSettings();
    return {...stored,telegramIds:managedIds??stored.telegramIds.filter(id=>telegramId.safeParse(id).success)};
  };
  const settingsView=()=>({...settings(),availableNews:newsSources,telegramIdsManaged:managedIds!==null});
  const saveSettings=s=>{
    const persisted=managedIds===null?s:{...s,telegramIds:storedSettings().telegramIds};
    db.prepare('INSERT INTO settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').run(JSON.stringify(persisted));
  };
  const log=(level,message)=>db.prepare('INSERT INTO logs(level,message,at) VALUES(?,?,?)').run(level,message,Date.now());
  const market=createMarket(), trading=paper(db,market,settings);
  const scanner={status:'waiting',last:null,error:null,next:null,progress:0,total:0};
  let news={}, fear=null, scanning=false, tracking=false, nextScan=0, closed=false, scannerFailures=0, scanCursor=0;
  const reads=()=>json(db.prepare('SELECT * FROM signals ORDER BY at DESC LIMIT 5000').all());
  const queryNews=()=>json(db.prepare('SELECT * FROM news ORDER BY at DESC LIMIT 100').all());
  const alerts=()=>db.prepare('SELECT event,at,status FROM notifications ORDER BY at DESC LIMIT 60').all();
  const snapshots=()=>json(db.prepare('SELECT * FROM snapshots ORDER BY symbol').all());
  const status=()=>({database:db.prepare('PRAGMA quick_check(1)').get().quick_check,market:market.state,telegram:bot.state,scanner,
    analysis:'OXINVO AI',news,fear,now:Date.now(),pid:process.pid});
  async function analyze(symbol,timeframe,withExplanation=false,knownQuote=null,withStructure=false) {
    const [bars,confirm,quote]=await Promise.all([market.candles(symbol,timeframe),market.candles(symbol,higherFrame(timeframe)),knownQuote??(withExplanation?market.quote(symbol).catch(()=>null):null)]);
    const topic={BTCUSDT:'Bitcoin',ETHUSDT:'Ethereum'}[symbol];
    const base=symbol.slice(0,-4);
    const newsAt=Date.now();
    const related=queryNews().filter(row=>row.at<=newsAt&&newsAt-row.at<86400000&&
      (row.category===topic||row.title.toUpperCase().split(/[^A-Z0-9]+/).includes(base)));
    const sentiment=related.length?related.reduce((n,x)=>n+x.sentiment,0)/related.length:0;
    const result={...assess(bars,confirm,timeframe,{minimum:settings().minimum,sentiment,newsCount:related.length}),symbol,quoteAt:quote?.time??null,quotePrice:quote?.price??null};
    if(withExplanation||withStructure)result.structure=structureTools(bars);
    Object.assign(result,await explain(withExplanation?settings().provider:'local',result,cfg));
    db.prepare('INSERT INTO analyses(symbol,at,data) VALUES(?,?,?)').run(symbol,result.at,JSON.stringify(result));
    return result;
  }
  const analyses=()=>json(db.prepare('SELECT * FROM analyses ORDER BY id DESC LIMIT 30').all());
  async function scan(manual=false) {
    if(scanning||(!manual&&!settings().enabled)) return;
    scanning=true;
    const s=settings(), now=Date.now();
    const symbols=s.symbols.slice(scanCursor%s.symbols.length).concat(s.symbols.slice(0,scanCursor%s.symbols.length));
    let completed=0, throttled=false;
    Object.assign(scanner,{status:'scanning',progress:0,total:s.symbols.length*s.timeframes.length,error:null});
    try {
      await market.get('ping',10);
      for(const symbol of symbols) {
        if(closed||(!manual&&!settings().enabled)) break;
        if(market.state.weightAt&&Date.now()-market.state.weightAt<60000&&market.state.usedWeight>=900){
          throttled=true; scanner.error='Binance request weight guard'; break;
        }
        try {
          const quote=await market.quote(symbol);
          if(closed||(!manual&&!settings().enabled)) break;
          db.prepare('INSERT INTO snapshots VALUES(?,?,?) ON CONFLICT(symbol) DO UPDATE SET at=excluded.at,data=excluded.data').run(symbol,quote.time,JSON.stringify(quote));
          if(s.notifications.market&&Math.abs(quote.change)>=10) void bot.notify('volatility:'+symbol+':'+Math.floor(now/86400000),lang=>symbol+(lang==='en'?' 24h move ':' · 24 saatlıq dəyişmə ')+fmt(quote.change)+'%');
          for(const timeframe of s.timeframes) {
            if(closed||(!manual&&!settings().enabled)) break;
            const result=await analyze(symbol,timeframe,false,quote);
            if(closed||(!manual&&!settings().enabled)) break;
            scanner.progress++;
            if((manual&&!settings().enabled)||result.direction==='WAIT'||result.stop<=0||result.targets.some(x=>x<=0)) continue;
            const previous=db.prepare("SELECT 1 FROM signals WHERE symbol=? AND direction=? AND json_extract(data,'$.timeframe')=? AND (at>? OR (status IN ('Pending','Active','TP1 Hit','TP2 Hit') AND expires>?))").get(symbol,result.direction,timeframe,now-Math.max(s.interval*1000,frames[timeframe]),now);
            if(previous) continue;
            const id=db.prepare("INSERT INTO signals(symbol,direction,status,at,expires,data) VALUES(?,?,'Pending',?,?,?)").run(symbol,result.direction,result.at,result.expires,JSON.stringify(result)).lastInsertRowid;
            if(s.notifications.signals&&result.score>=Math.max(80,s.minimum)) void bot.notify('signal:'+id,lang=>signalCard(result,lang));
          }
          await new Promise(r=>setTimeout(r,symbols.length>20?275:125));
        } catch(error) {scanner.error=error.message;if(error.message.includes('rate limit')){throttled=true;break;}}
        completed++;
      }
      scannerFailures=0;
      scanner.status=!settings().enabled?'paused':scanner.error?'degraded':'online';
      scanner.last=Date.now();
    } catch(error) {
      Object.assign(scanner,{status:'unavailable',error:error.message,last:Date.now()});
      log('warn',error.message);
      if(++scannerFailures===3&&s.notifications.system&&settings().enabled) void bot.notify('scanner:'+Math.floor(now/3600000),lang=>lang==='en'?'OXINVO · Scanner failed three consecutive market checks.':'OXINVO · Skaner ardıcıl üç bazar yoxlamasından keçmədi.');
    } finally {
      scanning=false;
      scanCursor=(scanCursor+completed)%s.symbols.length;
      const windowEnds=market.state.weightAt?market.state.weightAt+60000:0;
      nextScan=Math.max(Date.now()+(throttled?5000:s.interval*1000),market.state.retryAt??0,throttled?windowEnds:0);
      scanner.next=nextScan;
    }
  }

  async function track() {
    if(tracking) return;
    tracking=true;
    try {
      await trading.track();
      const active=json(db.prepare("SELECT * FROM signals WHERE status IN ('Pending','Active','TP1 Hit','TP2 Hit')").all());
      const update=db.prepare('UPDATE signals SET status=?,data=? WHERE id=? AND status=?');
      for(const row of active) {
        let next=row.status;
        if(Date.now()>=row.expires) {
          next='Expired';
          const data={...row,finalResult:row.status.startsWith('TP')?row.status:'Expired',
            expiryReason:row.status==='Pending'?'entry_not_observed':'target_not_completed'};
          update.run(next,JSON.stringify(data),row.id,row.status);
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
        const observed=next==='Active'?{entryObservedAt:quote.time,entryObservedPrice:price}:
          {outcomeObservedAt:quote.time,outcomeObservedPrice:price};
        if(next!==row.status&&update.run(next,JSON.stringify({...row,...observed}),row.id,row.status).changes&&['TP3 Hit','Stop Loss Hit'].includes(next)&&
          row.score>=Math.max(80,settings().minimum)&&settings().enabled&&settings().notifications.signals) {
          void bot.notify('signal:'+row.id+':'+next,lang=>row.symbol+' '+row.direction+' · '+
            (lang==='en'?next:next==='TP3 Hit'?'Üçüncü hədəfə çatdı':'Stop səviyyəsinə çatdı')+' · '+fmt(price));
        }
      }
      await trading.snapshot(true);
    } finally {tracking=false;}
  }
  const setEnabled=enabled=>{
    const s=settings();
    if(s.enabled!==enabled)saveSettings({...s,enabled});
    if(enabled){nextScan=0;if(!scanning)scanner.status='waiting';}
    else scanner.status='paused';
  };
  const resolveSymbol=s=>{const symbol=(s||'BTCUSDT').toUpperCase().replace('/','');if(!validSymbol(symbol)) throw new Error('Invalid USDT pair');return symbol;};
  const ai=aiService({db,profile:process.env.LOCALAPPDATA,key:cfg.OXINVO_AI_MASTER_KEY,analyze,queryNews,market,settings});
  const telegramUi=createTelegramUi({
    settings,status,snapshots,signals:reads,news:queryNews,quote:market.quote,ai,
    analyze:symbol=>analyze(symbol,'15m',true),paper:()=>trading.snapshot(),symbol:resolveSymbol,setEnabled,
    update:changes=>saveSettings({...settings(),...changes})
  });
  const {commands}=telegramUi;
  const bot=telegram(db,cfg,settings,commands,telegramUi);
  const app=express();
  app.disable('x-powered-by');
  app.use(secureHeaders);
  app.use(express.json({limit:'32kb'}));
  app.get('/api/health',(_req,res)=>{
    res.set('Cache-Control','no-store');
    if(cfg.OXINVO_RUNTIME_INSTANCE) res.set('X-Oxinvo-Instance',cfg.OXINVO_RUNTIME_INSTANCE);
    const ok=db.prepare('SELECT 1 AS ok').get().ok===1;
    res.status(ok?200:503).json({status:ok?'online':'offline'});
  });
  app.get('/api/public/markets',async(_req,res)=>{
    try{
      const result=await market.overview();
      const now=Date.now();
      const rows=result.rows.filter(q=>validSymbol(q.symbol)&&[q.price,q.change,q.volume,q.time].every(Number.isFinite)&&
        q.price>0&&q.volume>=0&&q.time>=now-60000&&q.time<=now+5000).slice(0,14)
        .map(({symbol,price,change,volume,time})=>({symbol,price,change,volume,time}));
      res.set('Cache-Control','public, max-age=10');
      return res.json({rows});
    }catch{return res.status(503).json({error:'Live Binance feed unavailable'});}
  });
  auth(app,db,cfg);
  const route=(method,path,handler)=>app[method]('/api'+path,async(req,res,next)=>{
    try {res.json(await handler(req));} catch(error) {if(error.code?.startsWith('ERR_SQLITE')) return next(error);res.status(serviceError(error)).json({error:error.message});}
  });
  aiRoutes({service:ai,route,setEnabled,settings});
  const id=value=>validated(resourceId,value,'Invalid ID');
  route('get','/system/status',status);
  route('get','/system/logs',()=>db.prepare('SELECT level,message,at FROM logs ORDER BY id DESC LIMIT 100').all());
  route('get','/dashboard',async()=>({system:status(),paper:await trading.snapshot(),signals:reads().slice(0,60),analyses:analyses().slice(0,6),notifications:alerts().slice(0,6),logs:db.prepare('SELECT level,message,at FROM logs ORDER BY id DESC LIMIT 6').all(),quotes:await Promise.allSettled(defaults.slice(0,2).map(market.quote))}));
  route('get','/market/pairs',market.pairs);
  route('get','/market/overview',req=>{
    if(req.query.watch===undefined)return market.overview();
    if(typeof req.query.watch!=='string'||req.query.watch.length>980)throw Error('Invalid watchlist');
    const watched=req.query.watch.split(',').filter(Boolean);
    if(watched.length>60||!watched.every(validSymbol))throw Error('Invalid watchlist');
    return market.overview(watched);
  });
  route('get','/market/spark',async req=>{
    const {symbol}=validated(marketSelection,{symbol:req.query.symbol,timeframe:'1h'},'Invalid market selection');
    const candles=await market.candles(symbol,'1h',{limit:25});
    return candles.slice(-24).map(row=>row.close);
  });
  route('get','/market/scanner',()=>({scanner,snapshots:snapshots()}));
  route('post','/market/scan',()=>{if(!scanning&&Date.now()>=(market.state.retryAt??0)) void scan(true);return scanner;});
  route('get','/market/chart',async req=>{
    const {symbol,timeframe}=validated(marketSelection,marketQuery(req.query),'Invalid market selection');
    const [candles,quote,depth,derivatives,longShort,btc]=await Promise.all([
      market.candles(symbol,timeframe),market.quote(symbol).catch(()=>null),market.depth(symbol).catch(()=>null),market.derivatives(symbol),
      market.longShortRatio(symbol),symbol==='BTCUSDT'?null:market.candles('BTCUSDT',timeframe).catch(()=>null)
    ]);
    const intelligence={structure:structureTools(candles),btcCorrelation:btc?returnCorrelation(candles,btc):null,longShort};
    return {candles,quote,depth,derivatives,intelligence,signals:reads().filter(row=>row.symbol===symbol&&row.timeframe===timeframe)};
  });
  route('get','/analyses',analyses);
  route('post','/analyses',req=>{
    const {symbol,timeframe}=validated(marketSelection,req.body,'Invalid market selection');
    return analyze(symbol,timeframe,true);
  });
  route('get','/signals',reads);
  route('post','/signals/:id/cancel',req=>({ok:Boolean(db.prepare("UPDATE signals SET status='Cancelled' WHERE id=? AND status IN ('Pending','Active','TP1 Hit','TP2 Hit')").run(id(req.params.id)).changes)}));
  route('get','/paper',()=>trading.snapshot());
  route('post','/paper/start',req=>trading.start(req.body?.balance));
  route('post','/paper',async req=>{
    const {symbol,direction,stop,target}=validated(paperOrder,req.body,'Invalid simulation order');
    const result=await trading.open(symbol,direction,stop,target);
    await trading.snapshot(true);
    return result;
  });
  route('post','/paper/:id/close',async req=>{const result=await trading.close(id(req.params.id));await trading.snapshot(true);return result;});
  route('post','/paper/reset',req=>{validated(resetPaper,req.body,'Confirmation required');trading.reset();return {ok:true};});
  route('get','/news',()=>({sources:news,articles:queryNews()}));
  route('post','/news/refresh',async()=>{news=await refreshNews(db,settings().newsSources);return {sources:news,articles:queryNews()};});
  route('get','/telegram',()=>({state:bot.state,notifications:alerts(),allowed:settings().telegramIds,commands:Object.keys(commands)}));
  route('post','/telegram/test',bot.test);
  route('post','/telegram/send-test',bot.sendTest);
  route('get','/settings',settingsView);
  route('put','/settings',req=>{
    const body=validated(settingsBody,req.body,'Invalid settings');
    const next=Object.fromEntries(Object.entries(body).map(([key,value])=>[key,Array.isArray(value)?unique(value):value]));
    saveSettings({...next,telegramLanguage:settings().telegramLanguage});nextScan=0;return settingsView();
  });
  route('post','/system/backup',async()=>({name:await saveBackup(db,resolve(root,'backups'))}));
  route('get','/backtests',()=>json(db.prepare("SELECT id,at,json_remove(data,'$.trades','$.equityCurve') data FROM backtests ORDER BY id DESC LIMIT 30").all()));
  route('get','/backtests/:id',req=>{const row=db.prepare('SELECT data FROM backtests WHERE id=?').get(id(req.params.id));if(!row) throw new Error('Backtest not found');return JSON.parse(row.data);});
  let backtesting=false;
  route('post','/backtests',async req=>{
    const parameters=validated(backtestBody,req.body,'Invalid backtest parameters');
    if(backtesting) throw new Error('A backtest is already running');
    backtesting=true;
    try {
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
  let desktop;
  function enableDesktop() {
    const local=cfg.LOCALAPPDATA, instance=cfg.OXINVO_RUNTIME_INSTANCE;
    if(!local||!instanceId.test(instance??'')||desktop)return;
    let lastError=0;
    desktop=desktopControl({
      folder:resolve(local,'OXINVO','Control',instance),setEnabled,
      status:()=>{
        const current=settings();
        return {instance,backend:'online',scanner:scanner.status,enabled:current.enabled,
          telegram:bot.state.status,binanceRest:market.state.rest,binanceSocket:market.state.socket,
          news,newsCount:current.newsSources.length,ai:'online',sqlite:db.prepare('SELECT 1 AS ok').get().ok===1?'online':'unavailable'};
      },
      onError:code=>{if(Date.now()-lastError>60000){lastError=Date.now();log('warn','Desktop control unavailable ('+code+')');}}
    });
  }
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
      const report=await trading.snapshot();
      await bot.notify('daily:'+date,lang=>(lang==='en'?'OXINVO · Daily PnL ':'OXINVO · Günlük PnL ')+fmt(report.dailyPnl)+' USDT');
      if(now.getUTCDay()===1) {
        const total=db.prepare('SELECT coalesce(sum(pnl),0) AS pnl FROM positions WHERE closed>=?').get(Date.now()-7*86400000).pnl;
        await bot.notify('weekly:'+date,lang=>(lang==='en'?'OXINVO · Weekly PnL ':'OXINVO · Həftəlik PnL ')+fmt(total)+' USDT');
      }
    },60000);
    log('info','OXINVO started');

  }
  return {app,db,enableDesktop,close(){closed=true;desktop?.close();for(const timer of timers) clearInterval(timer);bot.stop();market.stop();db.close();}};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const app=createApp({jobs:process.env.OXINVO_MIGRATE_ONLY!=='1'});
  if(process.env.OXINVO_MIGRATE_ONLY==='1') {
    console.log('SQLite integrity:',app.db.prepare('PRAGMA quick_check').get().quick_check);
    app.close();
  } else {
    const server=app.app.listen(3000,'127.0.0.1',()=>{try{app.enableDesktop();}catch{console.error('OXINVO desktop control directory unavailable');}console.log('OXINVO listening on 127.0.0.1:3000');});
    server.on('error',error=>{console.error('Listen failed:',error.code);app.close();process.exit(1);});
    function stop(){server.close(()=>{app.close();process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();}
    process.on('SIGINT',stop);process.on('SIGTERM',stop);process.on('message',message=>{if(message==='shutdown') stop();});
  }
}

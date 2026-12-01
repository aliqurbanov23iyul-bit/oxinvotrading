import {z} from 'zod';
import {createCouncil} from './council.mjs';
import {modes,riskGate} from './ai-review.mjs';
import {marketSelection,validated} from './validation.mjs';
import {sizing} from './paper.mjs';

const request=marketSelection.extend({mode:z.enum(modes)});
const chat=marketSelection.extend({messages:z.array(z.strictObject({
  role:z.enum(['user','assistant']), content:z.string().trim().min(1).max(3200)
})).min(1).max(7).refine(items=>items.at(-1)?.role==='user')});
const scanner=z.strictObject({enabled:z.boolean()});

export function localKeyRequest(req) {
  return req.get('host')==='127.0.0.1:3000'&&req.get('origin')==='http://127.0.0.1:3000'&&
    ['127.0.0.1','::ffff:127.0.0.1','::1'].includes(req.socket.remoteAddress)&&!req.get('cf-connecting-ip')&&!req.get('cf-ray');
}

export function aiService({db,profile,key,analyze,queryNews,market:source,settings}) {
  const engine=createCouncil(db,{profile,key});
  let running=false;
  let activity=null;
  const signalHistory=db.prepare('SELECT status,count(*) count FROM signals WHERE symbol=? AND at>=? GROUP BY status LIMIT 12');
  const backtests=db.prepare(`SELECT at,json_object('winRate',json_extract(data,'$.winRate'),
    'trades',json_extract(data,'$.total'),'profitFactor',json_extract(data,'$.profitFactor'),
    'maxDrawdown',json_extract(data,'$.maxDrawdown'),'interval',json_extract(data,'$.parameters.timeframe')) metrics
    FROM backtests WHERE json_extract(data,'$.parameters.symbol')=? ORDER BY at DESC LIMIT 3`);
  const positions=db.prepare('SELECT count(*) trades, sum(pnl) pnl FROM positions WHERE symbol=? AND closed IS NOT NULL');
  async function run(input,action,lang) {
    if(running)throw Error('AI analizi gedir. Bitdikdən sonra yenidən cəhd et.');
    running=true;
    try {
      const {symbol,timeframe}=input, now=Date.now();
      const token=symbol.slice(0,-4), category={BTC:'Bitcoin',ETH:'Ethereum'}[token];
      const news=queryNews().filter(row=>row.at>=now-86400000&&row.at<=now&&
        (row.category===category||row.source==='Federal Reserve'||row.title.toUpperCase().split(/[^A-Z0-9]+/).includes(token)))
        .slice(0,8).map(row=>({title:row.title,source:row.source,at:row.at,sentiment:row.sentiment,
          excerpt:row.excerpt,reliability:row.reliability,impact:row.impact,url:row.url}));
      const [market,derivatives,quote]=await Promise.all([
        analyze(symbol,timeframe,false,null,true).catch(()=>({fresh:false,direction:'WAIT',reasons:['Binance məlumatı hazırda alınmır.']})),
        source.derivatives(symbol).catch(()=>null),
        source.quote(symbol).catch(()=>null)
      ]);
      const quoteFresh=quote&&Number.isFinite(quote.time)&&Date.now()-quote.time<30000&&quote.time<=Date.now()+5000;
      market.fresh=Boolean(market.fresh&&quoteFresh);
      if(quoteFresh){market.quoteAt=quote.time;market.quotePrice=quote.price;}
      const gate=riskGate(market), prefs=settings();
      const balance=db.prepare('SELECT balance FROM account WHERE id=1').get()?.balance;
      const paperSize=gate.direction==='WAIT'?null:sizing({balance,entry:market.entry,stop:market.stop,risk:prefs.risk,fee:prefs.fee,slippage:prefs.slippage});
      const history=signalHistory.all(symbol,now-30*86400000);
      const tested=backtests.all(symbol).map(row=>({at:row.at,metrics:row.metrics?JSON.parse(row.metrics):null}));
      return await action({symbol,timeframe,market,news,lang,
        tools:{derivatives,indicators:market.values,sentiment:market.news,signals:history,backtests:tested.slice(0,1),
          structure:market.structure?{bias:market.structure.bias,asOf:market.structure.asOf,
            breaks:market.structure.breaks.slice(-2),liquidityZones:market.structure.liquidityZones.slice(-4)}:null},
        localRisk:{paper:positions.get(symbol),paperSize,history,backtests:tested}});
    }finally{running=false;}
  }
  return {engine,progress:()=>activity,report:(input,lang)=>run(input,async context=>{
    activity={symbol:input.symbol,timeframe:input.timeframe,running:true,roles:Object.create(null)};
    try{return await engine.counsel(input.mode,{...context,onProgress:(role,stage)=>{activity.roles[role]=stage;}});}
    finally{activity.running=false;}
  },lang),
    chat:(input,lang)=>run(input,context=>engine.chat(context,input.messages),lang)};
}

export function aiRoutes({service,route,setEnabled,settings}) {
  const {engine}=service, language=()=>settings().language;
  route('get','/ai/config',()=>engine.config());
  route('get','/ai/catalog',()=>engine.catalog());
  route('get','/ai/metrics',()=>engine.metrics());
  route('get','/ai/progress',()=>service.progress());
  route('post','/ai/probe',req=>engine.probe(req.body));
  route('put','/ai/model',req=>engine.saveModel(req.body??{}));
  route('post','/ai/warm',req=>engine.warm(req.body));
  route('put','/ai/key',req=>{
    if(!localKeyRequest(req))throw Error('Save API keys on the local Windows backend at http://127.0.0.1:3000.');
    return engine.setKey(req.body);
  });
  route('put','/ai/assignment',req=>engine.assign(req.body));
  route('get','/ai/reports',()=>engine.history());
  route('post','/ai/reports',req=>service.report(validated(request,req.body,'Analiz parametrləri yanlışdır.'),language()));
  route('post','/ai/chat',req=>service.chat(validated(chat,req.body,'Söhbət məzmunu yanlışdır.'),language()));
  route('put','/system/scanner',req=>{
    setEnabled(validated(scanner,req.body).enabled);
    return {enabled:settings().enabled};
  });
}

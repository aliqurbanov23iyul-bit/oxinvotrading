import {z} from 'zod';
import {createCouncil} from './council.mjs';
import {marketSelection,validated} from './validation.mjs';

const request=marketSelection.extend({mode:z.enum(['FAST','SMART','COUNCIL'])});
const chat=marketSelection.extend({messages:z.array(z.strictObject({
  role:z.enum(['user','assistant']), content:z.string().trim().min(1).max(3200)
})).min(1).max(7).refine(items=>items.at(-1)?.role==='user')});
const scanner=z.strictObject({enabled:z.boolean()});

export function aiRoutes({db,profile,key,route,analyze,queryNews,setEnabled,settings}) {
  const engine=createCouncil(db,{profile,key});
  let running=false;
  async function run(input,action) {
    if(running)throw Error('AI analizi gedir. Bitdikdən sonra yenidən cəhd et.');
    running=true;
    try {
      const {symbol,timeframe}=input;
      const token=symbol.slice(0,-4);
      const category={BTC:'Bitcoin',ETH:'Ethereum'}[token];
      const since=Date.now()-86400000;
      const news=queryNews().filter(row=>row.at>=since&&row.at<=Date.now()&&
        (row.category===category||row.title.toUpperCase().split(/[^A-Z0-9]+/).includes(token)))
        .slice(0,8).map(row=>({title:row.title,source:row.source,at:row.at,sentiment:row.sentiment}));
      const market=await analyze(symbol,timeframe).catch(()=>{
        return {fresh:false,direction:'WAIT',reasons:['Binance məlumatı hazırda alınmır.']};
      });
      return await action({symbol,timeframe,market,news});
    }finally{running=false;}
  }
  route('get','/ai/config',()=>engine.config());
  route('put','/ai/model',req=>engine.saveModel(req.body??{}));
  route('post','/ai/warm',req=>engine.warm(req.body));
  route('put','/ai/key',req=>engine.setKey(req.body));
  route('put','/ai/assignment',req=>engine.assign(req.body));
  route('get','/ai/reports',()=>engine.history());
  route('post','/ai/reports',req=>{
    const input=validated(request,req.body,'Analiz parametrləri yanlışdır.');
    return run(input,context=>engine.counsel(input.mode,context));
  });
  route('post','/ai/chat',req=>{
    const input=validated(chat,req.body,'Söhbət məzmunu yanlışdır.');
    return run(input,context=>engine.chat(context,input.messages));
  });
  route('put','/system/scanner',req=>{
    setEnabled(validated(scanner,req.body).enabled);
    return {enabled:settings().enabled};
  });
}


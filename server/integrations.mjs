import { z } from 'zod';
import { telegramText } from './telegram-ui.mjs';

const sources={
  CoinDesk:'https://www.coindesk.com/arc/outboundfeeds/rss/',
  Cointelegraph:'https://cointelegraph.com/rss',
  Decrypt:'https://decrypt.co/feed',
  'Federal Reserve':'https://www.federalreserve.gov/feeds/press_monetary.xml'
};
export const newsSources=Object.keys(sources);
const positive=/\b(rally|surge|adoption|approved|approval|gains|record high|inflows)\b/i;
const negative=/\b(hack|exploit|crash|fraud|lawsuit|liquidations|outflows|falls|plunge)\b/i;
function decode(value) {
  return value.replace(/^<!\[CDATA\[|\]\]>$/g,'').replace(/&(?:amp|lt|gt|quot|apos|#39);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'"})[x]).trim();
}
const normalizedHeadline=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const plainSummary=value=>value.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,500);
export async function refreshNews(db,selected,fetcher=fetch) {
  const add=db.prepare('INSERT OR IGNORE INTO news VALUES(?,?,?)');
  const duplicate=db.prepare(`SELECT 1 FROM news WHERE json_extract(data,'$.headlineKey')=? OR lower(json_extract(data,'$.title'))=lower(?) LIMIT 1`);
  const feeds=await Promise.allSettled(selected.map(async name=>{
    if(!Object.hasOwn(sources,name))throw Error('Unknown news source');
    const res=await fetcher(sources[name],{signal:AbortSignal.timeout(8500)});
    if(!res.ok) throw new Error('HTTP '+res.status);
    const xml=await res.text();
    if(!/<(?:rss|rdf:RDF)\b/i.test(xml)) throw new Error('Invalid RSS response');
    for(const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
      const field=key=>decode(new RegExp('<'+key+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+key+'>','i').exec(match[1])?.[1]?.trim()||'');
      const title=field('title'), url=URL.parse(field('link')), time=Date.parse(field('pubDate'));
      if(!title||!url||url.protocol!=='https:'||!Number.isFinite(time)) continue;
      const category=[[/hack|exploit|breach/i,'Security incidents'],[/regulat|sec |legislation|law/i,'Regulation'],[/inflation|interest rate|federal reserve/i,'Macroeconomic news'],[/etf|institution|treasury/i,'Institutional investments'],[/exchange|binance|coinbase/i,'Exchange news'],[/bitcoin|\bbtc\b/i,'Bitcoin'],[/ethereum|\beth\b/i,'Ethereum']].find(([pattern])=>pattern.test(title))?.[1]||'Altcoins';
      if(time>Date.now()+5*60000||time<Date.now()-30*86400000)continue;
      const excerpt=plainSummary(field('description'));
      const headlineKey=normalizedHeadline(title);
      const sentiment=positive.test(title)===negative.test(title)?0:positive.test(title)?1:-1;
      const reliability=name==='Federal Reserve'?'primary':'publisher';
      const impact=category==='Macroeconomic news'||category==='Regulation'||category==='Security incidents'||reliability==='primary'?'monitor':'context';
      if(headlineKey&&!duplicate.get(headlineKey,title)) {
        url.hash=''; url.search='';
        add.run(url.href,time,JSON.stringify({title,source:name,category:reliability==='primary'?'Macroeconomic news':category,sentiment,excerpt,headlineKey,reliability,impact}));
      }
    }
    return name;
  }));
  db.prepare('DELETE FROM news WHERE at<?').run(Date.now()-30*86400000);
  return Object.fromEntries(selected.map((name,i)=>[name,feeds[i].status==='fulfilled'?'online':(feeds[i].reason?.cause?.code||feeds[i].reason?.message||'unavailable')]));
}
const telegramResponse=z.object({ok:z.literal(true),result:z.unknown()});
const telegramBot=z.object({username:z.string().min(1).max(32)});
const telegramUpdates=z.array(z.object({update_id:z.int().nonnegative(),message:z.unknown().optional(),callback_query:z.unknown().optional()}));
const telegramMessage=z.object({message_id:z.int().positive()});
const telegramErrorCode=error=>['ENOTFOUND','EAI_AGAIN','EACCES','ECONNREFUSED','ECONNRESET','ETIMEDOUT'].includes(error?.cause?.code)?error.cause.code:null;
export function telegramAllowed(message,ids) {
  const userId=message?.from?.id;
  return message?.chat?.type==='private' && !message?.from?.is_bot &&
    Number.isSafeInteger(userId) && userId>0 && message.chat.id===userId && ids.includes(String(userId));
}
export function telegram(db,config,settings,commands,{fetcher=fetch,callback,commandMenu=[],error:renderError,plain}={}) {
  const state={status:config.TELEGRAM_BOT_TOKEN?'waiting':'unconfigured',last:null,error:null};
  const token=config.TELEGRAM_BOT_TOKEN;
  let active=false, stopped=false, offset=0, controller, timer, lastTest=0;
  async function api(method,body,schema,timeout=12000) {
    if(!token || !/^\d{5,16}:[A-Za-z0-9_-]{20,100}$/.test(token)) throw new Error('Telegram token is missing or invalid');
    let response;
    try {
      const signal=controller?AbortSignal.any([controller.signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout);
      response=await fetcher('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
    } catch(error) {
      const code=telegramErrorCode(error);
      throw new Error(code?'Telegram network '+code:'Telegram network unavailable');
    }
    if(!response.ok) {
      const body=await response.json().catch(()=>null);
      if(method==='editMessageText'&&response.status===400&&String(body?.description).includes('message is not modified'))return null;
      throw new Error('Telegram HTTP '+response.status);
    }
    const data=telegramResponse.safeParse(await response.json().catch(()=>null));
    const result=data.success&&schema.safeParse(data.data.result);
    if(!result||!result.success) throw new Error('Telegram returned an invalid response');
    return result.data;
  }
  const render=message=>({
    text:telegramText(message),parse_mode:'HTML',link_preview_options:{is_disabled:true},
    ...(message?.keyboard?{reply_markup:{inline_keyboard:message.keyboard}}:{})
  });
  const send=(chat,message)=>api('sendMessage',{chat_id:chat,...render(message)},telegramMessage);
  async function handle(update) {
    const query=update.callback_query;
    if(query) {
      const context={from:query.from,chat:query.message?.chat};
      if(!callback||!telegramAllowed(context,settings().telegramIds)||typeof query.data!=='string'||typeof query.id!=='string')return;
      await api('answerCallbackQuery',{callback_query_id:query.id},z.literal(true)).catch(()=>{});
      const output=await callback(query.data).catch(()=>renderError?.()??'Sorğu tamamlanmadı.');
      if(!output||!active||!telegramAllowed(context,settings().telegramIds))return;
      const chat=String(context.chat.id);
      if(Number.isSafeInteger(query.message?.message_id)){
        try{
          await api('editMessageText',{chat_id:chat,message_id:query.message.message_id,...render(output)},z.union([telegramMessage,z.literal(true)]));
          return;
        }catch(error){if(error.message!=='Telegram HTTP 400')throw error;}
      }
      await send(chat,output);
      return;
    }
    const message=update.message;
    if(!telegramAllowed(message,settings().telegramIds)||typeof message.text!=='string')return;
    const text=message.text.trim();
    const match=/^\/([a-z_]+)(?:@([a-z0-9_]+))?(?:\s+([\s\S]+))?$/i.exec(text);
    const key=match?.[1].toLowerCase();
    if(key&&(!Object.hasOwn(commands,key)||(match[2]&&state.username&&match[2].toLowerCase()!==state.username.toLowerCase())))return;
    if(!key&&(text.startsWith('/')||!plain||!text))return;
    let output;
    const full=['ask','fast','smart','council','auto'].includes(key);
    try {output=key?await commands[key](full?match[3]:match[3]?.split(/\s+/)[0]):await plain(text);}
    catch {output=renderError?.()??'Sorğu tamamlanmadı.';}
    if(output&&active&&telegramAllowed(message,settings().telegramIds))await send(String(message.chat.id),output);
  }
  async function poll() {
    if(!active)return;
    try {
      const updates=await api('getUpdates',{offset,timeout:20,allowed_updates:['message','callback_query']},telegramUpdates,27000);
      Object.assign(state,{status:'online',last:Date.now(),error:null});
      for(const update of updates.sort((a,b)=>a.update_id-b.update_id)) {
        if(!active||update.update_id<offset)continue;
        offset=update.update_id+1;
        try {await handle(update);}
        catch(error){if(active)state.error=error.message;}
      }
    } catch(error) {
      if(active) Object.assign(state,{status:'unavailable',error:error.message});
    }
    if(active) timer=setTimeout(poll,state.status==='online'?100:8000);
  }
  return {
    state,
    start(){
      if(!token||active||stopped)return;
      controller=new AbortController();active=true;
      void api('getMe',{},telegramBot).then(bot=>{state.username=bot.username;}).catch(()=>{});
      if(commandMenu.length)void api('setMyCommands',{commands:commandMenu},z.literal(true)).then(()=>{state.menu='registered';}).catch(()=>{state.menu='unavailable';});
      void poll();
    },
    stop(){stopped=true;active=false;clearTimeout(timer);controller?.abort();},
    async notify(event,message) {
      if(!token||stopped) return;
      for(const chat of settings().telegramIds) {
        if(stopped) return;
        const result=db.prepare("INSERT OR IGNORE INTO notifications(event,chat,at,status) VALUES(?,?,?,'queued')").run(event,chat,Date.now());
        if(!result.changes) continue;
        let status='delivered';
        try {await send(chat,typeof message==='function'?message(settings().telegramLanguage??'az'):message);}
        catch {status='failed';}
        if(!stopped) db.prepare('UPDATE notifications SET status=? WHERE event=? AND chat=?').run(status,event,chat);
      }
    },
    test(){return api('getMe',{},telegramBot);},
    async sendTest() {
      const [recipient]=settings().telegramIds;
      if(!recipient) throw new Error('Telegram allowlist is empty');
      if(Date.now()-lastTest<15000) throw new Error('Wait before sending another Telegram test message');
      lastTest=Date.now();
      await send(recipient,'OXINVO · Telegram çatdırılma sınağı.');
      return {delivered:true};
    }
  };
}

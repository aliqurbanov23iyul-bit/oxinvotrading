const sources={
  CoinDesk:'https://www.coindesk.com/arc/outboundfeeds/rss/',
  Cointelegraph:'https://cointelegraph.com/rss',
  Decrypt:'https://decrypt.co/feed'
};
export const newsSources=Object.keys(sources);
const positive=/\b(rally|surge|adoption|approved|approval|gains|record high|inflows)\b/i;
const negative=/\b(hack|exploit|crash|fraud|lawsuit|liquidations|outflows|falls|plunge)\b/i;
function decode(value) {
  return value.replace(/^<!\[CDATA\[|\]\]>$/g,'').replace(/&(?:amp|lt|gt|quot|apos|#39);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'"})[x]).trim();
}
export async function refreshNews(db,selected) {
  const add=db.prepare('INSERT OR IGNORE INTO news VALUES(?,?,?)');
  const feeds=await Promise.allSettled(selected.map(async name=>{
    const res=await fetch(sources[name],{signal:AbortSignal.timeout(8500)});
    if(!res.ok) throw new Error('HTTP '+res.status);
    const xml=await res.text();
    if(!/<(?:rss|rdf:RDF)\b/i.test(xml)) throw new Error('Invalid RSS response');
    for(const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
      const field=key=>decode(new RegExp('<'+key+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+key+'>','i').exec(match[1])?.[1]?.trim()||'');
      const title=field('title'), url=URL.parse(field('link')), time=Date.parse(field('pubDate'));
      if(!title||!url||url.protocol!=='https:'||!Number.isFinite(time)) continue;
      const category=[[/hack|exploit|breach/i,'Security incidents'],[/regulat|sec |legislation|law/i,'Regulation'],[/inflation|interest rate|federal reserve/i,'Macroeconomic news'],[/etf|institution|treasury/i,'Institutional investments'],[/exchange|binance|coinbase/i,'Exchange news'],[/bitcoin|\bbtc\b/i,'Bitcoin'],[/ethereum|\beth\b/i,'Ethereum']].find(([pattern])=>pattern.test(title))?.[1]||'Altcoins';
      const sentiment=positive.test(title)===negative.test(title)?0:positive.test(title)?1:-1;
      if(!db.prepare("SELECT 1 FROM news WHERE lower(json_extract(data,'$.title'))=lower(?) LIMIT 1").get(title)) {
        url.hash=''; url.search='';
        add.run(url.href,time,JSON.stringify({title,source:name,category,sentiment}));
      }
    }
    return name;
  }));
  db.prepare('DELETE FROM news WHERE at<?').run(Date.now()-30*86400000);
  return Object.fromEntries(selected.map((name,i)=>[name,feeds[i].status==='fulfilled'?'online':(feeds[i].reason?.cause?.code||feeds[i].reason?.message||'unavailable')]));
}
export function telegramAllowed(message,ids) {
  return message?.chat?.type==='private' && !message?.from?.is_bot && ids.includes(String(message?.from?.id)) && ids.includes(String(message?.chat?.id));
}
export function telegram(db,config,settings,commands) {
  const state={status:config.TELEGRAM_BOT_TOKEN?'waiting':'unconfigured',last:null,error:null};
  const token=config.TELEGRAM_BOT_TOKEN;
  let active=false, offset=0, controller, timer;
  async function api(method,body,timeout=12000) {
    if(!token || !/^\d+:[A-Za-z0-9_-]+$/.test(token)) throw new Error('Telegram token is missing or invalid');
    const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller?AbortSignal.any([controller.signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout)});
    if(!response.ok) throw new Error('Telegram HTTP '+response.status);
    const data=await response.json();
    if(!data.ok) throw new Error('Telegram request failed');
    return data.result;
  }
  const send=(chat,text)=>api('sendMessage',{chat_id:chat,text:String(text).slice(0,3900),link_preview_options:{is_disabled:true}});
  async function poll() {
    if(!active) return;
    try {
      const updates=await api('getUpdates',{offset,timeout:20,allowed_updates:['message']},27000);
      Object.assign(state,{status:'online',last:Date.now(),error:null});
      for(const update of updates) {
        offset=update.update_id+1;
        const message=update.message;
        if(!telegramAllowed(message,settings().telegramIds)||typeof message.text!=='string') continue;
        const [command,arg]=message.text.trim().split(/\s+/,2);
        const key=command.split('@')[0].slice(1);
        if(command.startsWith('/')&&Object.hasOwn(commands,key)) {
          let output;
          try {output=await commands[key](arg);}
          catch {output='Request unavailable. Check OXINVO system status.';}
          await send(String(message.chat.id),output);
        }
      }
    } catch(error) {
      if(active) Object.assign(state,{status:'unavailable',error:error.cause?.code||(/Telegram HTTP \d+/.test(error.message)?error.message:'Connection error')});
    }
    if(active) timer=setTimeout(poll,state.status==='online'?100:8000);
  }
  return {
    state,
    start(){if(token){controller=new AbortController(); active=true; void poll();}},
    stop(){active=false; clearTimeout(timer); controller?.abort();},
    async notify(event,message) {
      if(!token) return;
      for(const chat of settings().telegramIds) {
        const result=db.prepare("INSERT OR IGNORE INTO notifications(event,chat,at,status) VALUES(?,?,?,'queued')").run(event,chat,Date.now());
        if(!result.changes) continue;
        let status='delivered';
        try {await send(chat,message);}
        catch {status='failed';}
        db.prepare('UPDATE notifications SET status=? WHERE event=? AND chat=?').run(status,event,chat);
      }
    },
    async test(){const bot=await api('getMe',{});return {username:bot.username};}
  };
}

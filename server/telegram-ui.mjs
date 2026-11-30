export const escapeHtml=value=>String(value??'—').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
export const limitText=(value,max)=>Array.from(String(value??'')).slice(0,max).join('');
const tag=(text,name='b')=>'<'+name+'>'+escapeHtml(text)+'</'+name+'>';
const amount=value=>Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:8}):'—';
const date=value=>Number.isFinite(value)?new Intl.DateTimeFormat('az-AZ',{timeZone:'Asia/Baku',dateStyle:'short',timeStyle:'short'}).format(value):'—';
const word=(lang,az,en)=>lang==='en'?en:az;
const pick=(lang,pairs)=>Object.fromEntries(Object.entries(pairs).map(([k,[az,en]])=>[k,word(lang,az,en)]));
const findDirection=(lang,direction)=>direction==='WAIT'?word(lang,'GÖZLƏ','WAIT'):direction;
const trend=(lang,value)=>pick(lang,{up:['yüksəliş','up'],down:['eniş','down'],range:['yan hərəkət','sideways']})[value]??'—';
const labels={
  ema:['EMA tendensiyası','EMA trend'],higher:['Yuxarı interval','Higher timeframe'],adx:['ADX trend gücü','ADX trend strength'],
  macd:['MACD momentumu','MACD momentum'],rsi:['RSI diapazonu','RSI range'],volume:['Həcm təsdiqi','Volume confirmation'],
  structure:['Bazar strukturu','Market structure'],atr:['ATR volatilliyi','ATR volatility'],news:['Xəbər başlıqları','News headlines']
};
export const payload=(lines,keyboard)=>({html:lines.join('\n'),keyboard});
export function telegramText(message) {
  const html=typeof message==='string'?escapeHtml(message):message?.html;
  if(typeof html!=='string')return escapeHtml('Cavab əlçatan deyil.');
  if(html.length<=3900)return html;
  // Never split an HTML tag or entity. Oversized generated responses fall back to safe text.
  const plain=html.replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt|quot|#39);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"})[x]);
  return escapeHtml(limitText(plain,620))+'…';
}

export function signalCard(result,lang='az') {
  const t=(az,en)=>word(lang,az,en);
  const v=result.values??{}, e=result.evidence??[];
  const evidenceNames=pick(lang,labels);
  const describe=state=>e.filter(item=>item.state===state).map(item=>lang==='en'?evidenceNames[item.id]:item.text).join(' ');
  const invalidation=(result.invalidation??[]).map(item=>{
    if(item.kind==='stop')return t('Qiymət stop səviyyəsinə çatarsa: ','Price reaches the stop: ')+amount(item.price);
    if(item.kind==='expiry')return t('Siqnalın vaxtı bitərsə','The signal expires');
    if(item.kind==='trend')return t('Yuxarı interval trendi təsdiqləməzsə','Higher timeframe stops confirming');
    if(item.kind==='stale')return t('Məlumat köhnələrsə','Data becomes stale');
    return t('Bal həddi və trend təsdiqi yenidən tələb olunur','Score threshold and trend confirmation are required');
  }).join(' · ');
  const levels=result.direction==='WAIT'?[]:[
    '⌖ '+t('Giriş zonası','Entry zone')+' '+tag(result.entryZone?.map(amount).join(' – ')??amount(result.entry)),
    '⛔ SL '+tag(amount(result.stop))+'    ⚖ R:R '+tag(Number.isFinite(result.rr)?'1:'+result.rr:'—'),
    '🎯 '+(result.targets??[]).map((n,i)=>'TP'+(i+1)+' '+tag(amount(n))).join('  ·  ')
  ];
  return payload([
    '🧠 '+tag(result.symbol+' · '+findDirection(lang,result.direction)),
    '⏱ '+escapeHtml(result.timeframe)+'   ·   '+t('Analiz balı','Analysis score')+' '+tag(result.score+'/100'),
    '💱 '+t('Son bağlanış','Last close')+' '+tag(amount(v.price??result.entry))+' USDT',
    ...(Number.isFinite(result.quotePrice)?['📡 '+t('Canlı qiymət','Live quote')+' '+tag(amount(result.quotePrice))+' USDT']:[]),
    ...levels,
    '📐 RSI '+amount(v.rsi)+' · MACD '+amount(v.macd)+' · ADX '+amount(v.adx),
    '📊 EMA 21/50/200 '+[21,50,200].map(p=>amount(v.ema?.[p])).join(' / ')+' · ATR '+amount(v.atr)+' · '+t('Həcm','Volume')+' ×'+amount(v.volumeRatio),
    '🧱 '+t('Dəstək','Support')+' '+amount(v.support)+' · '+t('Müqavimət','Resistance')+' '+amount(v.resistance)+' · '+t('Struktur','Structure')+' '+trend(lang,v.structure),
    '📉 '+t('Risk','Risk')+' '+(pick(lang,{low:['aşağı','low'],medium:['orta','medium'],high:['yüksək','high']})[result.risk]??'—')+' · ATR '+amount(v.volatility)+'%',
    ...(result.trends??[]).map(row=>'↳ '+escapeHtml(row.timeframe)+' '+trend(lang,row.trend)+' · '+date(row.closedAt)+' · '+(row.fresh?t('təzə','fresh'):t('köhnə','stale'))),
    '📰 '+t('Başlıq əhvalı','Headline sentiment')+' '+amount(result.news?.score)+' · '+t('Mənbə yazısı','Headlines')+' '+amount(result.news?.count),
    '',
    '✅ '+tag(t('Lehinə','Supporting'))+' '+escapeHtml(describe('support')|| (lang==='az'?result.reasons?.join(' '):'') ||'—'),
    '⚠️ '+tag(t('Əleyhinə','Opposing'))+' '+escapeHtml(describe('oppose')||'—'),
    ...(describe('neutral')?['• '+escapeHtml(describe('neutral'))]:[]),
    '🧭 '+tag(t('Şərtlər','Conditions'))+' '+escapeHtml(invalidation||t('Aktual məlumat və trend təsdiqi gözlənilir.','Waiting for fresh data and trend confirmation.')),
    ...(result.providerNote&&lang==='az'?['💬 '+escapeHtml(limitText(result.providerNote,320))]:[]),
    '',
    '🗓 '+t('Analiz','Analyzed')+' '+date(result.at)+' · '+t('Bitir','Expires')+' '+date(result.direction==='WAIT'?null:result.expires),
    '🕒 '+t('Son bazar məlumatı','Last market data')+' '+date(result.quoteAt??result.dataAt)+' (Baku)'
  ]);
}

const commandsText={
  start:['Əsas menyunu aç','Open the main menu'],market:['Bazar icmalı','Market overview'],analyze:['Cütü təhlil et: /analyze BTCUSDT','Analyze a pair: /analyze BTCUSDT'],
  signals:['Aktiv siqnalları aç','View active signals'],balance:['Virtual balans və PnL','Virtual balance and PnL'],
  price:['Canlı qiymət: /price BTCUSDT','Live price: /price BTCUSDT'],news:['Son kripto xəbərləri','Latest crypto news'],
  status:['Sistem vəziyyəti','System status'],settings:['Dil və bildirişlər','Language and notifications'],help:['Əmrlərin izahı','Command guide'],
  positions:['Açıq virtual mövqelər','Open paper positions'],history:['Son virtual əməliyyatlar','Recent virtual trades'],pnl:['Virtual PnL','Virtual PnL'],
  pause:['Skanı dayandır','Pause scan'],resume:['Skanı davam etdir','Resume scan'],
  fast:['Sürətli AI analizi','Fast AI analysis'],smart:['İki mərhələli yoxlama','Two-stage analysis'],council:['AI şurası','AI council'],auto:['Avtomatik AI rejimi','Automatic AI mode'],ask:['AI-yə sual ver','Ask AI']
};

export function createTelegramUi(deps) {
  const language=()=>deps.settings().telegramLanguage??'az';
  const t=(az,en)=>word(language(),az,en);
  const btn=(text,callback_data)=>({text,callback_data});
  const homeButton=()=>[btn(t('↩ Əsas menyu','↩ Main menu'),'start')];
  const menu=()=>[
    [btn(t('📊 Bazar analizi','📊 Market Analysis'),'market'),btn(t('🧠 AI analizi','🧠 AI Analysis'),'analyze')],
    [btn(t('🎯 Ticarət siqnalları','🎯 Trading Signals'),'signals'),btn(t('💼 Virtual ticarət','💼 Paper Trading'),'balance')],
    [btn(t('📈 Canlı qiymətlər','📈 Live Prices'),'price'),btn(t('📰 Kripto xəbərləri','📰 Crypto News'),'news')],
    [btn(t('📋 Sistem statusu','📋 System Status'),'status'),btn(t('⚙️ Ayarlar','⚙️ Settings'),'settings')]
  ];
  const screen=(title,lines,rows=[])=>payload([tag(title),'',...lines],[...rows,homeButton()]);
  const categories={signals:['Yeni siqnallar','New signals'],system:['Kritik sistem','Critical system'],reports:['PnL hesabatı','PnL reports'],market:['Kəskin bazar hərəkəti','Large market moves']};
  const quotes=key=>deps.settings().symbols.slice(0,5).map(symbol=>[btn(symbol,key+':'+symbol)]);
  const settings=()=>{
    const s=deps.settings();
    return screen(t('⚙️ Ayarlar','⚙️ Settings'),[
      t('Dili, skaneri və bildirişləri idarə et.','Manage language, scanner and notifications.'),
      t('Analiz izahı: ','Explanation: ')+tag(s.provider==='ollama'?'Ollama':t('yerli qaydalar','local rules'))
    ],[
      [btn('🇦🇿 Azərbaycan','lang:az'),btn('🇬🇧 English','lang:en')],
      [btn(s.enabled?t('⏸ Skanı dayandır','⏸ Pause scan'):t('▶️ Skanı aç','▶️ Resume scan'),s.enabled?'pause':'resume')],
      [btn(s.provider==='ollama'?t('Qaydalara keç','Use local rules'):t('Ollama aktiv et','Enable Ollama'),'provider')],
      ...Object.entries(categories).map(([key,text])=>[btn((s.notifications[key]?'🔔 ':'🔕 ')+t(...text),'notify:'+key)])
    ]);
  };
  const amountLine=(name,n)=>escapeHtml(name)+' '+tag(amount(n))+' USDT';
  const aiReport=mode=>async text=>{
    if(!deps.ai)return null;
    const [pair,frame='15m']=String(text??'BTCUSDT').trim().split(/\s+/);
    if(!['1m','5m','15m','30m','1h','4h','1d'].includes(frame))throw Error('Invalid timeframe');
    const result=await deps.ai.report({symbol:deps.symbol(pair),timeframe:frame,mode},language());
    return screen('🧠 '+result.symbol+' · '+result.mode,[
      tag(result.decision.direction)+' · '+escapeHtml(result.timeframe),
      ...result.notes.map(note=>'• '+tag(note.label)+' · '+escapeHtml(limitText(note.text,120))),
      tag(result.conclusion.model??t('Yerli qaydalar','Local rules')),
      escapeHtml(limitText(result.conclusion.text,650))
    ]);
  };
  const ask=async text=>{
    if(!deps.ai||!String(text??'').trim())return null;
    const content=limitText(text,1200);
    const pair=content.match(/\b[A-Z0-9]{2,16}USDT\b/i)?.[0];
    const result=await deps.ai.chat({symbol:deps.symbol(pair),timeframe:'15m',messages:[{role:'user',content}]},language());
    return screen('💬 OXINVO AI',[tag(result.model??t('Yerli qaydalar','Local rules')),escapeHtml(limitText(result.text,1600))]);
  };
  const commands={
    ...(deps.ai?{fast:aiReport('FAST'),smart:aiReport('SMART'),council:aiReport('COUNCIL'),auto:aiReport('AUTO'),ask}:{}),
    start:()=>payload(['✦ '+tag('OXINVO · AI Trading Assistant'),'',t('Canlı bazarı izlə, texniki analizi oxu və strategiyanı virtual hesabda sına.','Follow the live market, read technical analysis and test strategies with paper trading.')],menu()),
    help:()=>screen(t('📖 Əmrlər','📖 Commands'),Object.entries(pick(language(),commandsText)).filter(([key])=>Object.hasOwn(commands,key)).map(([key,text])=>tag('/'+key,'code')+' · '+escapeHtml(text))),
    status:()=>{
      const s=deps.status();
      const states=pick(language(),{online:['işləyir','online'],waiting:['gözləyir','waiting'],connecting:['qoşulur','connecting'],unavailable:['əlçatan deyil','unavailable'],unconfigured:['qurulmayıb','unconfigured'],degraded:['məhdud','degraded'],paused:['dayanıb','paused'],scanning:['skan edir','scanning'],ok:['sağlam','healthy']});
      return screen(t('📋 Sistem statusu','📋 System status'),[
        '• Backend '+tag(t('işləyir','online')),
        ...[['Binance REST',s.market.rest],['Binance WebSocket',s.market.socket],['SQLite',s.database],['Telegram',s.telegram.status],[t('Skaner','Scanner'),s.scanner.status]].map(([name,value])=>'• '+escapeHtml(name)+' '+tag(states[value]??value)),
        '🕒 '+date(s.now)+' (Baku)'
      ]);
    },
    market:()=>{
      const rows=deps.snapshots().slice(0,6);
      return screen(t('📊 Bazar icmalı','📊 Market overview'),rows.length?rows.map(q=>tag(q.symbol)+' '+amount(q.price)+' USDT · '+amount(q.change)+'% · '+date(q.at)): [t('Skanerin məlumatı hələ yoxdur.','No scanner snapshots yet.')],[[btn(t('Canlı qiymətlər','Live prices'),'price')]]);
    },
    price:async arg=>{
      if(!arg)return screen(t('📈 Canlı qiymətlər','📈 Live prices'),[t('Cüt seç.','Choose a pair.')],quotes('price'));
      const q=await deps.quote(deps.symbol(arg));
      return screen('📈 '+q.symbol,[amountLine(t('Qiymət','Price'),q.price),'24s / 24h '+tag(amount(q.change)+'%'),'🕒 '+date(q.time)+' (Baku)'],[[btn(t('AI analizi','AI analysis'),'analyze:'+q.symbol)]]);
    },
    analyze:async arg=>{
      if(!arg)return screen(t('🧠 AI analizi','🧠 AI analysis'),[t('Cüt seç. Standart interval 15 dəqiqədir.','Choose a pair. The default interval is 15 minutes.')],quotes('analyze'));
      const result=await deps.analyze(deps.symbol(arg));
      return {...signalCard(result,language()),keyboard:[[btn(t('↻ Yenilə','↻ Refresh'),'analyze:'+result.symbol)],homeButton()]};
    },
    signals:()=>{
      const rows=deps.signals().filter(s=>s.expires>Date.now()&&['Pending','Active','TP1 Hit','TP2 Hit'].includes(s.status)).slice(0,5);
      return screen(t('🎯 Aktiv siqnallar','🎯 Active signals'),rows.length?rows.map(s=>'◆ '+tag(s.symbol+' · '+s.direction)+' · '+escapeHtml(s.timeframe)+' · '+tag(s.score+'/100')+'\n   '+t('Giriş','Entry')+' '+amount(s.entry)+' · SL '+amount(s.stop)+' · TP1 '+amount(s.targets?.[0])):[t('Aktiv siqnal yoxdur.','No active signals.')],
        rows.map(s=>[btn(s.symbol+' · '+s.direction,'signal:'+s.id)]));
    },
    balance:async()=>{
      const p=await deps.paper();
      return screen(t('💼 Virtual ticarət','💼 Paper trading'),[
        amountLine(t('Sərbəst balans','Available balance'),p.balance),amountLine(t('Kapital','Equity'),p.equity),
        amountLine(t('Günlük PnL','Daily PnL'),p.dailyPnl),amountLine(t('Ümumi PnL','Total PnL'),p.net),
        t('Açıq mövqelər','Open positions')+' '+tag(p.open.length)
      ],[[btn(t('Mövqelər','Positions'),'positions'),btn(t('Tarixçə','History'),'history')]]);
    },
    positions:async()=>screen(t('💼 Açıq mövqelər','💼 Open positions'),(await deps.paper()).open.slice(0,8).map(x=>tag(x.symbol+' '+x.direction)+' · '+amount(x.entry)).concat([t('Əməliyyatlar virtualdır.','Positions are simulated.')])),
    history:async()=>screen(t('📜 Virtual tarixçə','📜 Paper history'),(await deps.paper()).trades.slice(0,8).map(x=>tag(x.symbol)+' · '+amount(x.pnl)+' USDT').concat([t('Əməliyyatlar virtualdır.','Trades are simulated.')])),
    pnl:async()=>commands.balance(),
    news:()=>screen(t('📰 Son kripto xəbərləri','📰 Latest crypto news'),deps.news().slice(0,5).map(row=>{
      const title=escapeHtml(limitText(row.title,140));
      const url=URL.parse(row.url);
      const link=url?.protocol==='https:' ? '<a href="'+escapeHtml(url.href)+'">'+title+'</a>':title;
      return link+'\n'+escapeHtml(row.source)+' · '+date(row.at)+' · '+(row.sentiment>0?t('müsbət','positive'):row.sentiment<0?t('mənfi','negative'):t('neytral','neutral'));
    }).concat([t('Əhval xəbər başlıqlarından hesablanır.','Sentiment is derived from headlines.')])),
    settings,
    pause:()=>{deps.setEnabled(false);return settings();},
    resume:()=>{deps.setEnabled(true);return settings();}
  };
  const callback=async data=>{
    const [key,arg,...extra]=String(data).split(':');
    if(extra.length)return null;
    if(key==='lang'&&['az','en'].includes(arg)){deps.update({telegramLanguage:arg});return settings();}
    if(key==='provider'&&arg===undefined){deps.update({provider:deps.settings().provider==='ollama'?'local':'ollama'});return settings();}
    if(key==='notify'&&Object.hasOwn(categories,arg)){
      const current=deps.settings().notifications;
      deps.update({notifications:{...current,[arg]:!current[arg]}});return settings();
    }
    if(key==='signal'&&/^[1-9]\d*$/.test(arg)){
      const result=deps.signals().find(row=>String(row.id)===arg);
      return result?{...signalCard(result,language()),keyboard:[homeButton()]}:screen(t('Siqnal tapılmadı','Signal no longer available'),[]);
    }
    if(Object.hasOwn(commands,key)&&(!arg||['analyze','price'].includes(key)))return commands[key](arg);
    return null;
  };
  return {commands,callback,plain:deps.ai?ask:undefined,commandMenu:Object.entries(pick('az',commandsText)).filter(([key])=>Object.hasOwn(commands,key)).map(([command,description])=>({command,description})),
    error:()=>screen(t('Sorğu tamamlanmadı','Request failed'),[t('Cütü və sistem statusunu yoxla.','Check the symbol and system status.')])};
}

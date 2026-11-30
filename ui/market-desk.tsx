import React,{useEffect,useId,useRef,useState} from 'react';
import {ArrowDownRight,ArrowUpRight,ChevronDown,ChartNoAxesCombined,Search,Star} from 'lucide-react';
import {api,ApiError,Badge,Card,Chart,frames,price,fmt,date,color} from './shared';

type Translate=(en:string,az:string)=>string;
const assetNames:Record<string,string>={BTC:'Bitcoin',ETH:'Ethereum',SOL:'Solana',BNB:'BNB',XRP:'XRP',DOGE:'Dogecoin',ADA:'Cardano',AVAX:'Avalanche',LINK:'Chainlink',DOT:'Polkadot',LTC:'Litecoin',TRX:'TRON',TON:'Toncoin',SUI:'Sui',NEAR:'NEAR Protocol',APT:'Aptos',ARB:'Arbitrum',OP:'Optimism',ATOM:'Cosmos',UNI:'Uniswap',AAVE:'Aave',FIL:'Filecoin',ICP:'Internet Computer',INJ:'Injective',SEI:'Sei',TIA:'Celestia',HBAR:'Hedera',XLM:'Stellar',BCH:'Bitcoin Cash',PEPE:'Pepe',SHIB:'Shiba Inu',RENDER:'Render',FET:'Artificial Superintelligence Alliance',POL:'Polygon',ETC:'Ethereum Classic',ALGO:'Algorand',WLD:'Worldcoin',ONDO:'Ondo',JUP:'Jupiter',PYTH:'Pyth Network'};
export const baseOf=(symbol:string)=>symbol.endsWith('USDT')?symbol.slice(0,-4):symbol;
const displayName=(symbol:string)=>assetNames[baseOf(symbol)]??baseOf(symbol);

export function CoinIcon({symbol}:{symbol:string}){
 const base=baseOf(symbol);
 const [source,setSource]=useState(0);
 const sources=['https://bin.bnbstatic.com/static/assets/logos/'+base+'.png','https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/svg/color/'+base.toLowerCase()+'.svg'];
 return <span className="coin-mark" aria-hidden="true">{source<sources.length?<img src={sources[source]} alt="" loading="lazy" referrerPolicy="no-referrer" onError={()=>setSource(v=>v+1)}/>:base.slice(0,2)}</span>;
}

export function PairPicker({symbol,change,pairs,t}:{symbol:string;change:(s:string)=>void;pairs:string[];t:Translate}){
 const id=useId(), [open,setOpen]=useState(false),[search,setSearch]=useState('');
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   if(!open)return;
   const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};
   document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);
 },[open]);
 const matches=pairs.filter(s=>(s+' '+displayName(s)).toLowerCase().includes(search.toLowerCase())).slice(0,80);
 return <div className="pair-picker" ref={root} onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);root.current?.querySelector('button')?.focus();}}}>
  <button className="pair-trigger" type="button" aria-expanded={open} aria-controls={id} aria-label={t('Select trading pair','Ticarət cütünü seç')} onClick={()=>{setOpen(!open);setSearch('');}}><CoinIcon key={symbol} symbol={symbol}/><span><b>{baseOf(symbol)} / USDT</b><small>{displayName(symbol)}</small></span><ChevronDown size={15}/></button>
  {open&&<div className="pair-popup" id={id}><input autoFocus value={search} placeholder={t('Search coins…','Koin axtar…')} aria-label={t('Search coins','Koin axtar')} onChange={e=>setSearch(e.target.value)} /><div className="pair-options">{matches.map(pair=><button type="button" key={pair} aria-pressed={symbol===pair} onClick={()=>{change(pair);setOpen(false);root.current?.querySelector('button')?.focus();}}><CoinIcon symbol={pair}/><span><b>{baseOf(pair)}</b><small>{displayName(pair)}</small></span></button>)}{!matches.length&&<p>{t('No matching active pairs','Uyğun aktiv cüt tapılmadı')}</p>}</div></div>}
 </div>;
}

export function usePairs() {
 const [pairs,setPairs]=useState<string[]>([]);
 useEffect(()=>{let active=true;api('/market/pairs').then(value=>{if(active)setPairs(value);}).catch(()=>{});return()=>{active=false;};},[]);
 return pairs;
}
const curves=new Map<string,{at:number;values:number[]}>();
function Spark({symbol,change,t}:{symbol:string;change:number;t:Translate}){
 const element=useRef<HTMLSpanElement>(null), [on,setOn]=useState(false),[values,setValues]=useState<number[]>([]);
 useEffect(()=>{
   const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setOn(true);observer.disconnect();}},{rootMargin:'10px'});
   if(element.current)observer.observe(element.current);
   return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
   if(!on)return;
   let active=true;
   const fetchCurve=()=>{const old=curves.get(symbol);if(old&&Date.now()-old.at<120000){setValues(old.values);return;}
   api('/market/spark?'+new URLSearchParams({symbol})).then(result=>{if(Array.isArray(result)&&result.every(Number.isFinite)){curves.set(symbol,{at:Date.now(),values:result});if(active)setValues(result);}}).catch(()=>{});};
   const initial=setTimeout(fetchCurve,Math.floor(Math.random()*850)),refresh=setInterval(fetchCurve,120000);
   return()=>{active=false;clearTimeout(initial);clearInterval(refresh);};
 },[symbol,on]);
 const min=Math.min(...values),max=Math.max(...values),range=max-min;
 const points=values.map((v,i)=>[1+i*104/(values.length-1),range?27-(v-min)*23/range:14].join(',')).join(' ');
 return <span ref={element} className={'mini-chart '+(change<0?'neg':'pos')}>{values.length>=2?<svg viewBox="0 0 107 30" role="img" aria-label={t('Last 24 hourly closes','Son 24 saatın bağlanış qiymətləri')}><polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>:<span>—</span>}</span>;
}

function useWatchlist(){
 const [items,setItems]=useState<string[]>(()=>{try{const v=JSON.parse(localStorage.getItem('ox-watchlist')||'[]');return Array.isArray(v)?v.filter(s=>typeof s==='string'):[];}catch{return [];}});
 const toggle=(s:string)=>setItems(old=>{const next=old.includes(s)?old.filter(x=>x!==s):[...old.slice(-59),s];localStorage.setItem('ox-watchlist',JSON.stringify(next));return next;});
 return {items,toggle};
}
const formatPct=(n:number)=>Number.isFinite(n)?(n>=0?'+':'')+fmt(n)+'%':'—';
const compact=(n:number)=>Number.isFinite(n)?Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:2}).format(n):'—';
type Quote={symbol:string;price:number;change:number;volume:number;time:number};
export function LiveDesk({watch,t,expire}:{watch:boolean;t:Translate;expire:()=>void}){
 const [rows,setRows]=useState<Quote[]|null>(null),[error,setError]=useState(''),[search,setSearch]=useState(''),[sort,setSort]=useState('featured');
 const {items,toggle}=useWatchlist();
 useEffect(()=>{
   let active=true,busy=false;
   const load=async()=>{if(busy||document.hidden)return;busy=true;try{const query=watch?'?'+new URLSearchParams({watch:items.join(',')}):'';const data=await api('/market/overview'+query);if(active){setRows(data.rows);setError('');}}catch(e){if(active){if(e instanceof ApiError&&e.status===401)expire();else setError(e.message);}}finally{busy=false;}};
   void load();const id=setInterval(load,15000);return()=>{active=false;clearInterval(id);};
 },[watch,watch?items.join(','):'']);
 const shown=(rows??[]).filter(q=>(!watch||items.includes(q.symbol))&&(q.symbol+' '+displayName(q.symbol)).toLowerCase().includes(search.toLowerCase()));
 if(sort!=='featured')shown.sort((a,b)=>(Number.isFinite(b[sort])?b[sort]:-Infinity)-(Number.isFinite(a[sort])?a[sort]:-Infinity));
 const updated=Math.max(0,...shown.map(q=>q.time||0));
 return <div className="panels">
 <div className="desk-toolbar"><label className="desk-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} aria-label={t('Search markets','Bazarları axtar')} placeholder={t('Coin name or symbol','Koin adı və ya simvolu')}/></label>
 <select value={sort} onChange={e=>setSort(e.target.value)} aria-label={t('Sort markets','Bazarları sırala')}><option value="featured">{t('Featured','Seçilmiş bazarlar')}</option><option value="change">{t('Top 24h gainers','24s üzrə artım')}</option><option value="volume">{t('Highest volume','Ən yüksək həcm')}</option></select><small>{updated?t('Updated ','Yenilənib ')+date(updated):'Binance Spot'}</small></div>
 {error&&<p className="error" role="alert">{error}{rows?t(' · Showing last received values',' · Son alınmış dəyərlər göstərilir'):''}</p>}
 {!rows&&!error&&<div className="skeleton" role="status" aria-label={t('Loading markets','Bazarlar yüklənir')}/>}
 {rows&&<Card title={watch?t('Saved in this browser','Bu brauzerdə saxlanılanlar'):t('Binance USDT markets','Binance USDT bazarları')} action={<span className="muted">{shown.length} {t('pairs','cüt')}</span>}><div className="table desk-table"><table><thead><tr><th aria-label={t('Watchlist','İzləmə siyahısı')}/><th>{t('Asset','Aktiv')}</th><th>{t('Price','Qiymət')}</th><th>24h</th><th>{t('24h volume','24s həcm')}</th><th>{t('Last 24h','Son 24s')}</th><th/></tr></thead><tbody>{shown.map(q=><tr key={q.symbol}><td><button className={'icon-button '+(items.includes(q.symbol)?'starred':'')} aria-pressed={items.includes(q.symbol)} aria-label={t('Watch ','İzlə ')+baseOf(q.symbol)} onClick={()=>toggle(q.symbol)}><Star size={17} fill={items.includes(q.symbol)?'currentColor':'none'}/></button></td><td><a className="coin-cell" href={'#market?symbol='+q.symbol}><CoinIcon symbol={q.symbol}/><span><b>{baseOf(q.symbol)}</b><small>{displayName(q.symbol)}</small></span></a></td><td>{price(q.price)} {Number.isFinite(q.price)&&<small>USDT</small>}</td><td className={Number.isFinite(q.change)?color(q.change):''}>{Number.isFinite(q.change)&&(q.change>=0?<ArrowUpRight size={13}/>:<ArrowDownRight size={13}/>)} {formatPct(q.change)}</td><td>{compact(q.volume)}</td><td><Spark symbol={q.symbol} change={q.change} t={t}/></td><td><a className="desk-link" href={'#market?symbol='+q.symbol}><ChartNoAxesCombined size={15}/>{t('Analyze','Analiz et')}</a></td></tr>)}</tbody></table>{!shown.length&&<div className="desk-empty"><p>{watch?t('No tracked coins match. Add a star from Live Market.','Uyğun favorit yoxdur. Canlı bazardan ulduzla əlavə et.'):t('No matching markets','Uyğun bazar yoxdur')}</p>{watch&&<a href="#live">{t('Open Live Market','Canlı bazarı aç')} ↗</a>}</div>}</div></Card>}
 </div>;
}

export function MarketDetail({initial,t,expire}:{initial:string;t:Translate;expire:()=>void}){
 const [symbol,setSymbol]=useState(initial),[frame,setFrame]=useState('15m'),[market,setMarket]=useState<any>(null),[news,setNews]=useState<any[]>([]),[error,setError]=useState(''),[analysis,setAnalysis]=useState<any>(null),[running,setRunning]=useState(false);
 const pairs=usePairs(), {items,toggle}=useWatchlist();
 useEffect(()=>setSymbol(initial),[initial]);
 useEffect(()=>{let active=true;api('/news').then(v=>{if(active)setNews(v.articles);}).catch(()=>{});return()=>{active=false;};},[]);
 useEffect(()=>{
  setMarket(null);setAnalysis(null);setError('');setRunning(false);
  let active=true,busy=false;
  const load=async()=>{if(busy)return;busy=true;try{const v=await api('/market/chart?'+new URLSearchParams({symbol,timeframe:frame}));if(active){setMarket(v);setError('');}}catch(e){if(active){if(e instanceof ApiError&&e.status===401)expire();else setError(e.message);}}finally{busy=false;}};
  void load();const id=setInterval(load,16000);return()=>{active=false;clearInterval(id);};
 },[symbol,frame]);
 const selection=useRef('');selection.current=symbol+frame;
 async function analyze(){
   const key=symbol+frame;setRunning(true);
   try{const value=await api('/analyses','POST',{symbol,timeframe:frame});if(selection.current===key)setAnalysis(value);}
   catch(e){if(selection.current===key)setError(e.message);}finally{if(selection.current===key)setRunning(false);}
 }
 const name=displayName(symbol),base=baseOf(symbol);
 const related=news.filter(n=>n.category===name||n.title.toUpperCase().split(/[^A-Z0-9]+/).includes(base)||(name!==base&&n.title.toLowerCase().includes(name.toLowerCase()))).slice(0,5);
 return <div className="panels"><Card title={t('Trading pair','Ticarət cütü')}><div className="desk-toolbar"><PairPicker symbol={symbol} change={setSymbol} pairs={pairs} t={t}/><div className="time-pills" aria-label={t('Timeframe','Zaman intervalı')}>{frames.map(f=><button key={f} type="button" aria-pressed={frame===f} onClick={()=>setFrame(f)}>{f}</button>)}</div><button className={items.includes(symbol)?'starred':''} aria-pressed={items.includes(symbol)} aria-label={t('Toggle watchlist','Favoritə əlavə et və ya çıxar')} onClick={()=>toggle(symbol)}><Star size={17}/></button><a className="desk-link" href="#live">{t('All markets','Bütün bazarlar')} ↗</a></div></Card>
 {error&&<p className="error" role="alert">{error}</p>}{!market&&!error&&<div className="skeleton" role="status" aria-label={t('Loading chart','Qrafik yüklənir')}/>}
 {market&&<Card title={name+' / USDT'} action={<strong>{price(market.quote?.price)} USDT</strong>}><div className="chips"><span>24h {formatPct(market.quote?.change)}</span><span>{t('Volume','Həcm')} {compact(market.quote?.volume)} USDT</span><span>{t('Last quote','Son qiymət')} {date(market.quote?.time)}</span></div>{market.candles.length?<Chart key={symbol+frame} rows={market.candles} candles signals={market.signals}/>:<p>{t('No closed candles available','Bağlanmış şamlar əlçatan deyil')}</p>}</Card>}
 <div className="split"><Card title={t('Technical and AI analysis','Texniki və AI analizi')} action={<button className="primary" disabled={running||!market} onClick={()=>void analyze()}>{running?t('Analyzing…','Analiz gedir…'):t('Run analysis','Analiz et')}</button>}>{analysis?<><div className="row"><Badge value={analysis.direction}/><strong>{analysis.score}/100</strong><span>{date(analysis.dataAt)}</span></div><div className="chips">{['rsi','adx','atr','macd','volumeRatio'].map(k=><span key={k}>{k.toUpperCase()} {fmt(analysis.values?.[k],4)}</span>)}</div><ul>{(analysis.reasons??[]).map(line=><li key={line}>{line}</li>)}</ul>{analysis.providerNote&&<p>{analysis.providerNote}</p>}<p>{t('Entry / Stop / Targets','Giriş / Stop / Hədəflər')} · {price(analysis.entry)} / {price(analysis.stop)} / {analysis.targets?.map(price).join(', ')||'—'}</p></>:<p>{t('Use closed Binance candles to check trend, momentum and risk.','Trend, impuls və riski bağlanmış Binance şamları ilə yoxla.')}</p>}</Card><Card title={t('Related headlines','Əlaqəli xəbərlər')}>{related.length?related.map(row=><p className="news-line" key={row.url}><a href={row.url} target="_blank" rel="noreferrer">{row.title} ↗</a><small>{row.source} · {date(row.at)}</small></p>):<p>{t('No matching headlines available.','Uyğun xəbər başlığı yoxdur.')}</p>}</Card></div>
 </div>;
}

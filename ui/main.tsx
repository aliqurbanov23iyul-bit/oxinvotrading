import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {motion,useReducedMotion} from 'framer-motion';
import {Activity,Aperture,ArrowRight,ArrowUpRight,BookOpen,CandlestickChart,ChartNoAxesCombined,CircleHelp,Cpu,Database,Globe2,History,LayoutDashboard,LockKeyhole,LogOut,Menu,MessageCircle,Moon,Newspaper,Radio,Send,Settings,ShieldCheck,Sparkles,Star,Sun,Wallet,X} from 'lucide-react';
import {api,ApiError,Field} from './shared';
import {Pages} from './pages';
import {AIHub} from './hub';
import {Academy} from './academy';
import {CoinIcon,LiveDesk,MarketDetail} from './market-desk';
import './style.css';
import './redesign.css';

const groups=[
 ['Overview','İcmal',[
  ['dashboard','Dashboard','İdarəetmə paneli',LayoutDashboard],['getting-started','Getting Started','İlk addımlar',CircleHelp]
 ]],['Market','Bazar',[
  ['live','Live Market','Canlı bazar',Activity],['market','Market Analysis','Bazar analizi',CandlestickChart],['scanner','Market Scanner','Bazar skaneri',Radio],['watchlist','Watchlist','İzləmə siyahısı',Star]
 ]],['Intelligence','Analitika',[
  ['analysis','AI Analysis','AI analizi',Sparkles],['council','AI Council','AI şurası',Cpu],['ai-chat','AI Chat','AI söhbəti',MessageCircle],['signals','Trading Signals','Ticarət siqnalları',ChartNoAxesCombined],['news','Crypto News','Kripto xəbərləri',Newspaper]
 ]],['Trading','Ticarət',[
  ['paper','Paper Trading','Virtual ticarət',Wallet],['portfolio','Portfolio','Portfel',ChartNoAxesCombined],['history','Trading History','Ticarət tarixçəsi',History],['backtest','Backtesting','Tarixi sınaq',History]
 ]],['Academy','Akademiya',[
  ['crypto','What is crypto?','Kriptovalyuta nədir?',BookOpen],['binance','Binance Guide','Binance bələdçisi',BookOpen],['trading','Learn to Trade','Ticarəti öyrən',CandlestickChart],['risk','Risk Management','Risk idarəetməsi',ShieldCheck],['glossary','Glossary','Terminlər lüğəti',BookOpen]
 ]],['Management','İdarəetmə',[
  ['ai-management','AI Management','AI idarəetməsi',Cpu],['telegram','Telegram Bot','Telegram botu',Send],['system','System Control','Sistem idarəetməsi',Database],['logs','Logs','Sistem jurnalı',History],['settings','Settings','Ayarlar',Settings]
 ]]
] as const;
const nav=groups.flatMap(g=>[...g[2]]);
const academy=['getting-started','crypto','binance','trading','risk','glossary'];
const hub=['council','ai-chat','ai-management','system'];
const read=()=>{
 const [page,query]=location.hash.slice(1).split('?');
 const symbol=new URLSearchParams(query).get('symbol')??'';
 return {page:page==='performance'?'portfolio':page,pair:/^[A-Z0-9]{2,16}USDT$/.test(symbol)?symbol:'BTCUSDT'};
};
type Translate=(en:string,az:string)=>string;
const Brand=()=> <span className="brand"><span><Aperture size={22}/></span><strong>OXINVO</strong></span>;

function App(){
 const reduce=useReducedMotion();
 const [route,setRoute]=useState(read),[session,setSession]=useState<any>(null),[online,setOnline]=useState<boolean|null>(null),[settings,setSettings]=useState<any>(null),[drawer,setDrawer]=useState(false);
 const [lang,setLang]=useState(localStorage.getItem('ox-lang')||'az'),[theme,setTheme]=useState(localStorage.getItem('ox-theme')||'dark');
 const [error,setError]=useState(''),[pending,setPending]=useState(false),[toast,setToast]=useState('');
 const t:Translate=(en,az)=>lang==='az'?az:en;
 useEffect(()=>{
  const check=()=>void fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(4400)}).then(async r=>setOnline(r.ok&&(await r.json()).status==='online')).catch(()=>setOnline(false));
  check();const timer=setInterval(check,6000);
  const changed=()=>{setRoute(read());setDrawer(false);window.scrollTo(0,0);};
  window.addEventListener('hashchange',changed);return()=>{clearInterval(timer);window.removeEventListener('hashchange',changed);};
 },[]);
 useEffect(()=>{if(online===true)void api('/auth/status').then(setSession).catch(e=>setError(e.message));},[online]);
 useEffect(()=>{if(session?.authenticated)void api('/settings').then(savePrefs).catch(e=>setToast(e.message));},[session?.authenticated]);
 useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(''),4300);return()=>clearTimeout(id);},[toast]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;document.documentElement.lang=lang;localStorage.setItem('ox-theme',theme);localStorage.setItem('ox-lang',lang);},[lang,theme]);
 useEffect(()=>{if(!drawer)return;const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setDrawer(false);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[drawer]);
 function savePrefs(next){setSettings(next);setLang(next.language);setTheme(next.theme);}
 function expire(){setSession({authenticated:false,configured:true});setSettings(null);}
 async function preferences(key){
  const v=key==='theme'?(theme==='dark'?'light':'dark'):(lang==='az'?'en':'az');
  if(!settings){if(key==='theme')setTheme(v);else setLang(v);return;}
  try{savePrefs(await api('/settings','PUT',{...settings,[key]:v}));}catch(e){if(e instanceof ApiError&&e.status===401)expire();else setToast(e.message);}
 }
 async function login(e){
  e.preventDefault();const fields=new FormData(e.currentTarget);setPending(true);setError('');
  try{setSession(await api('/auth/login','POST',{username:fields.get('username'),password:fields.get('password')}));if(route.page==='signin')location.hash='dashboard';}catch(err){setError(err.message);}finally{setPending(false);}
 }
 const modeSwitch=<><button className="top-icon" onClick={()=>void preferences('theme')} aria-label={t('Change theme','Mövzunu dəyiş')}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button><button className="top-icon" onClick={()=>void preferences('language')} aria-label={t('Change language','Dili dəyiş')}><Globe2 size={16}/>{lang==='az'?'EN':'AZ'}</button></>;
 const status=<span className={'connection '+(online===true?'connected':online===false?'disconnected':'')} role="status"><i/>{online===null?t('Checking','Yoxlanır'):online?t('System online','Sistem onlayn'):'OFFLINE'}</span>;
 const publicAcademy=route.page==='academy'||route.page.startsWith('learn-');
 const privatePage=nav.find(([id])=>id===route.page);
 const loginPage=route.page==='signin'||Boolean(privatePage&&!session?.authenticated);
 if(!privatePage||loginPage){
  const learn=academy.includes(route.page.slice(6))?route.page.slice(6):'getting-started';
  return <div className="public-site"><header className="public-header"><a href="#" aria-label="OXINVO"><Brand/></a><div className="public-actions"><a href="#academy"><BookOpen size={17}/>{t('Academy','Akademiya')}</a>{modeSwitch}<a className="desk-link public-signin" href={session?.authenticated?'#dashboard':'#signin'}><LockKeyhole size={16}/>{session?.authenticated?t('Dashboard','Panel'):t('Sign in','Daxil ol')}</a></div></header>
  {loginPage?<main className="public-login"><section className="login-intro"><span className="intro-mark"><ShieldCheck size={26}/></span><h1>{t('Return to your trading workspace.','Ticarət panelinə qayıt.')}</h1><p>{t('Monitor live markets, review analysis and manage your virtual portfolio.','Canlı bazarı izlə, analizi yoxla və virtual portfelini idarə et.')}</p>{status}</section><motion.section className="login-panel card" initial={reduce?false:{opacity:0,y:6}} animate={{opacity:1,y:0}}><h2>{t('Administrator sign in','Administrator girişi')}</h2><form onSubmit={login}><Field label={t('Username','İstifadəçi adı')}><input name="username" autoComplete="username" required/></Field><Field label={t('Password','Şifrə')}><input name="password" type="password" autoComplete="current-password" required/></Field>{error&&<p className="error" role="alert">{error}</p>}{session?.configured===false&&<p className="error">{t('Administrator credentials are missing','Administrator məlumatları qurulmayıb')}</p>}<button className="primary" disabled={pending||!session||online!==true}>{t('Sign in','Daxil ol')} <ArrowRight size={17}/></button></form><a href="#">{t('Back to home','Ana səhifəyə qayıt')}</a></motion.section></main>
  :publicAcademy?<main className="public-academy"><div className="page-heading"><h1>{t('OXINVO Academy','OXINVO Akademiya')}</h1></div><div className="academy-tabs">{nav.filter(([id])=>academy.includes(id)).map(([id,en,az])=><a aria-current={learn===id?'page':undefined} href={'#learn-'+id} key={id}>{t(en,az)}</a>)}</div><Academy page={learn} t={t} publicView/></main>
  :<main><section className="public-hero"><div className="hero-copy"><h1>{t('Read the market. Practice your next move.','Bazarı oxu. Növbəti addımını məşq et.')}</h1><p>{t('Live Binance markets, explainable analysis and a paper portfolio in one workspace. Learn the basics before you make your first virtual trade.','Canlı Binance bazarı, izah olunan analiz və virtual portfel bir paneldə. İlk virtual əməliyyatından əvvəl əsasları öyrən.')}</p><div className="hero-actions"><a className="primary desk-link" href={session?.authenticated?'#dashboard':'#signin'}>{t('Open workspace','Paneli aç')} <ArrowRight size={19}/></a><a className="desk-link" href="#academy">{t('Start learning','Öyrənməyə başla')} <BookOpen size={17}/></a></div>{status}</div>
   <div className="hero-visual" aria-hidden="true"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="orbit orbit-c"/><div className="hero-core"><Aperture size={77} strokeWidth={1}/></div>{['BTC','ETH','SOL','BNB'].map((coin,i)=><span className={'orbit-coin coin-'+i} key={coin}><CoinIcon symbol={coin}/></span>)}</div></section>
   <section className="public-features">{[[CandlestickChart,'Market analysis','Bazar analizi','Follow price, volume and closed candles.','Qiyməti, həcmi və bağlanmış şamları izlə.'],[Wallet,'Paper Trading','Virtual ticarət','Practice entry, stop and target with virtual funds.','Giriş, stop və hədəfi virtual vəsaitlə məşq et.'],[BookOpen,'Academy','Akademiya','Learn deposits, order types and risk at your pace.','Depozit, sifariş növləri və riski öz tempində öyrən.']].map(([Icon,en,az,enText,azText])=>{const Feature=Icon as typeof BookOpen;return <article key={String(en)}><Feature size={23}/><h2>{t(String(en),String(az))}</h2><p>{t(String(enText),String(azText))}</p></article>;})}</section></main>}
  <footer className="public-footer"><Brand/><span>{t('Market education and virtual trading','Bazar təlimi və virtual ticarət')}</span><a href="#academy">{t('Academy','Akademiya')} <ArrowUpRight size={15}/></a></footer></div>;
 }
 const page=privatePage?.[0]??'dashboard';
 const active=nav.find(([id])=>id===page)??nav[0];
 const group=groups.find(item=>item[2].some(item=>item[0]===page))??groups[0];
 const title=t(active[1],active[2]);
 return <div className={'app terminal '+(drawer?'drawer-open':'')}>
  {drawer&&<button className="drawer-overlay" aria-label={t('Close navigation','Menyunu bağla')} onClick={()=>setDrawer(false)}/>}
  <aside className="terminal-sidebar"><div className="terminal-sidehead"><a href="#dashboard"><Brand/></a><button className="top-icon mobile-menu" aria-label={t('Close navigation','Menyunu bağla')} onClick={()=>setDrawer(false)}><X size={20}/></button></div><nav aria-label={t('Main navigation','Əsas naviqasiya')}>{groups.map(([en,az,entries])=><div className="nav-group" key={en}><h2>{t(en,az)}</h2>{entries.map(([id,enLabel,azLabel,Icon]:typeof nav[number])=><a key={id} href={'#'+id} aria-current={page===id?'page':undefined} onClick={()=>setDrawer(false)}><Icon size={16}/><span>{t(enLabel,azLabel)}</span></a>)}</div>)}</nav><button className="logout" onClick={async()=>{try{await api('/auth/logout','POST');expire();location.hash='';}catch(e){setToast(e.message);}}}><LogOut size={16}/><span>{t('Sign out','Çıxış')}</span></button></aside>
  <main className="workspace"><header className="topbar"><button className="top-icon mobile-menu" aria-expanded={drawer} aria-label={t('Open navigation','Menyunu aç')} onClick={()=>setDrawer(!drawer)}><Menu size={19}/></button><div className="crumb"><span>{t(group[0],group[1])}</span><span>/</span><strong>{title}</strong></div><div className="top-actions">{status}{modeSwitch}</div></header>
   <div className="content"><div className="page-heading"><h1>{title}</h1>{page==='dashboard'&&<a className="desk-link" href="#getting-started">{t('Getting Started','İlk addımlar')} <ArrowUpRight size={16}/></a>}</div>
    <motion.div key={page} initial={reduce?false:{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:.17}}>
    {academy.includes(page)?<Academy page={page} t={t}/>:page==='live'||page==='watchlist'?<LiveDesk watch={page==='watchlist'} t={t} expire={expire}/>:page==='market'?<MarketDetail initial={route.pair} t={t} expire={expire}/>:hub.includes(page)?<AIHub page={page} expire={expire} t={t}/>:<Pages page={page} t={t} settings={settings} online={online} savePrefs={savePrefs} toast={setToast} expire={expire}/>}
    </motion.div>
   </div>
  </main>{toast&&<div className="toast" role="status">{toast}<button className="top-icon" aria-label={t('Dismiss','Bağla')} onClick={()=>setToast('')}><X size={16}/></button></div>}
 </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);

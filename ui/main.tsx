import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {motion,useReducedMotion} from 'framer-motion';
import {Activity,Aperture,ArrowUpRight,BarChart3,CandlestickChart,Database,Globe2,History,LayoutDashboard,LockKeyhole,LogOut,Menu,Moon,Newspaper,Radio,Send,Settings,Sparkles,Sun,Wallet} from 'lucide-react';
import {api,ApiError,Badge,Field} from './shared';
import {Pages} from './pages';
import {AIHub} from './hub';
import './style.css';
const nav=[
 ['dashboard','Dashboard','İcmal',LayoutDashboard],['scanner','Market Scanner','Bazar skaneri',Radio],['market','Live Market','Bazar analizi',CandlestickChart],['council','AI Council','AI Şurası',Sparkles],['ai-chat','AI Chat','AI söhbəti',Aperture],['ai-management','AI Management','AI idarəetməsi',Settings],['system','System Control','Sistem idarəetməsi',Database],['analysis','AI Analysis','AI analizi',Sparkles],['signals','Trading Signals','Ticarət siqnalları',Activity],['paper','Paper Trading','Virtual ticarət',Wallet],['backtest','Backtesting','Tarixi sınaq',History],['news','News Intelligence','Kripto xəbərləri',Newspaper],['telegram','Telegram Management','Telegram botu',Send],['performance','Performance','Nəticələr',BarChart3],['logs','System Logs','Sistem jurnalı',Database],['settings','Settings','Ayarlar',Settings]
] as const;
const current=()=>nav.find(([id])=>location.hash==='#'+id)?.[0]||'dashboard';
function App(){
 const reduce=useReducedMotion();
 const [page,setPage]=useState<string>(current),[session,setSession]=useState<any>(null),[online,setOnline]=useState<boolean|null>(null),[settings,setSettings]=useState<any>(null),[collapsed,setCollapsed]=useState(false);
 const [lang,setLang]=useState(localStorage.getItem('ox-lang')||'az'),[theme,setTheme]=useState(localStorage.getItem('ox-theme')||'dark');
 const [error,setError]=useState(''),[pending,setPending]=useState(false),[toast,setToast]=useState('');
 const t=(en:string,az:string)=>lang==='az'?az:en;
 useEffect(()=>{const reload=()=>{void fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(4500)}).then(async r=>setOnline(r.ok&&(await r.json()).status==='online')).catch(()=>setOnline(false));};reload();const interval=setInterval(reload,5000);
   const handler=()=>setPage(current());window.addEventListener('hashchange',handler);return()=>{clearInterval(interval);window.removeEventListener('hashchange',handler);};},[]);
 useEffect(()=>{if(online===true)void api('/auth/status').then(s=>{setSession(s);setError('');}).catch(e=>setError(e.message));},[online]);
 useEffect(()=>{if(session?.authenticated) api('/settings').then(savePrefs).catch(e=>setError(e.message));},[session?.authenticated]);
 useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(''),4000);return()=>clearTimeout(id);},[toast]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;document.documentElement.lang=lang;localStorage.setItem('ox-theme',theme);localStorage.setItem('ox-lang',lang);},[lang,theme]);
 function savePrefs(s){setSettings(s);setLang(s.language);setTheme(s.theme);}
 const expire=()=>{setSession({authenticated:false,configured:true});setSettings(null);};
 async function preferences(key){const v=key==='theme'?(theme==='dark'?'light':'dark'):(lang==='az'?'en':'az');if(!settings){if(key==='theme')setTheme(v);else setLang(v);return;}try{savePrefs(await api('/settings','PUT',{...settings,[key]:v}));}catch(e){if(e instanceof ApiError&&e.status===401) expire();else setToast(e.message);}}
 const login=async e=>{e.preventDefault();const fields=new FormData(e.currentTarget);setPending(true);setError('');try{setSession(await api('/auth/login','POST',{username:fields.get('username'),password:fields.get('password')}));}catch(err){setError(err.message);}finally{setPending(false);}};
 const brand=<div className="brand"><span><Aperture size={25}/></span><strong>OXINVO</strong></div>;
 const status=<Badge value={online===null?t('Checking','Yoxlanır'):online?t('online','Onlayn'):'OFFLINE'}/>;
 const language=<button onClick={()=>void preferences('language')} aria-label={t('Change language','Dili dəyiş')}><Globe2 size={16}/>{lang==='az'?'EN':'AZ'}</button>;
 if(!session?.authenticated)return <main className="login"><div className="rings" aria-hidden="true"><i/><i/><i/></div><motion.section className="login-card" initial={reduce?false:{opacity:0,y:10}} animate={{opacity:1,y:0}}>{brand}<h1>{t('Administrator login','Administrator girişi')}</h1><p>{t('Private trading terminal','Şəxsi ticarət terminalı')}</p><form onSubmit={login}><Field label={t('Username','İstifadəçi adı')}><input name="username" autoComplete="username" required/></Field><Field label={t('Password','Şifrə')}><input name="password" type="password" autoComplete="current-password" required/></Field>{error&&<p className="error" role="alert">{error}</p>}{session?.configured===false&&<p className="error">{t('Administrator credentials are missing','Administrator məlumatları qurulmayıb')}</p>}<button className="primary" disabled={pending||!session||online!==true}><LockKeyhole size={17}/>{t('Sign in','Daxil ol')}<ArrowUpRight size={17}/></button></form><footer>{status}{language}</footer></motion.section></main>;
 const active=nav.find(([id])=>id===page)||nav[0];
 const title=t(active[1],active[2]);
 return <div className={'app '+(collapsed?'compact':'')}><aside>{brand}<nav aria-label={t('Main navigation','Əsas naviqasiya')}>{nav.map(([id,en,az,Icon])=><a key={id} href={'#'+id} title={t(en,az)} aria-current={page===id?'page':undefined}><Icon size={18}/><span>{t(en,az)}</span></a>)}</nav><button className="logout" title={t('Sign out','Çıxış')} onClick={async()=>{try{await api('/auth/logout','POST');expire();}catch(e){setToast(e.message);}}}><LogOut size={18}/><span>{t('Sign out','Çıxış')}</span></button></aside><main className="workspace">
 <header className="topbar"><button aria-label={t('Toggle sidebar','Menyunu yığ və ya aç')} onClick={()=>setCollapsed(!collapsed)}><Menu size={20}/></button><span>{title}</span><div className="top-actions">{status}<button aria-label={t('Change theme','Mövzunu dəyiş')} onClick={()=>void preferences('theme')}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button>{language}</div></header>
 <div className="content"><h1>{title}</h1><motion.div key={page} initial={reduce?false:{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:.16}}>{['council','ai-chat','ai-management','system'].includes(page)?<AIHub page={page} expire={expire}/>:<Pages page={page} t={t} settings={settings} online={online} savePrefs={savePrefs} toast={setToast} expire={expire}/>}</motion.div></div></main>{toast&&<div className="toast" role="status">{toast}</div>}</div>;
}
createRoot(document.getElementById('root')!).render(<App/>);

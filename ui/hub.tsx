import React,{useEffect,useState} from 'react';
import {ArrowUpRight,BrainCircuit,Cpu,RefreshCw,ShieldCheck} from 'lucide-react';
import {api,ApiError,Badge,Card,date,Field,frames,price} from './shared';
import './hub.css';

type Note={role:string;label:string;source:string;model:string|null;text:string};
type Report={id:number;symbol:string;timeframe:string;mode:string;created:number;market:any;conclusion:Note;notes:Note[];news:{title:string;source:string;at:number}[]};
type Model={id:number;provider:string;model:string;enabled:number;priority:number;daily_limit:number;used:number;warm:string|null};
type Config={models:Model[];roles:Record<string,string>;assignments:Record<string,number>;keys:{openrouter:boolean}};
type Message={role:'user'|'assistant';content:string};
type Props={page:string;expire:()=>void};

function ModelForm({model,submit,busy}:{model?:Model;submit:(data:unknown)=>void;busy:boolean}){
 const [provider,setProvider]=useState(model?.provider??'openrouter');
 return <form className="hub-fields hub-model" onSubmit={e=>{
  e.preventDefault();const data=new FormData(e.currentTarget);
  submit({...(model?{id:model.id}:{}),provider,model:data.get('model'),priority:Number(data.get('priority')),limit:Number(data.get('limit')),enabled:data.has('enabled')});
 }}>
  <Field label="Provayder"><select value={provider} onChange={e=>setProvider(e.target.value)}><option value="openrouter">OpenRouter</option><option value="ollama">Ollama</option></select></Field>
  <Field label="Model"><input name="model" key={provider} defaultValue={model?.provider===provider?model.model:provider==='openrouter'?'openrouter/free':''} maxLength={150} required/></Field>
  <Field label="Prioritet"><input name="priority" type="number" min="1" max="100" defaultValue={model?.priority??10} required/></Field>
  <Field label={'Gündəlik limit'+(model?' · '+model.used+' istifadə edilib':'')}><input name="limit" type="number" min="1" max="1000" defaultValue={model?.daily_limit??20} required/></Field>
  <label className="hub-check"><input type="checkbox" name="enabled" defaultChecked={model?Boolean(model.enabled):true}/> Aktiv</label>
  <button className="primary" disabled={busy}>{model?'Yadda saxla':'Model əlavə et'}</button>
 </form>;
}
function Agent({note}:{note:Note}){
 return <article className="hub-agent"><header><strong>{note.label}</strong><small>{note.model??'Lokal qaydalar'}</small></header><p>{note.text}</p></article>;
}
function ReportView({report}:{report:Report}){
 const m=report.market;
 return <div className="hub-stack"><Card title={report.symbol+' · '+report.timeframe} action={<Badge value={m.direction??'WAIT'}/>}>
  <div className="hub-meta">{report.mode} · {date(report.created)} · {m.fresh?'Aktual şamlar təsdiqlənib':'Aktual Binance şamları təsdiqlənməyib'}</div>
  <div className="hub-risk"><ShieldCheck size={19}/><div><strong>Deterministik analiz</strong><p>Bal {m.score??'–'} · Giriş {Array.isArray(m.entryZone)?m.entryZone.map(price).join(' – '):price(m.entry)} · Stop {price(m.stop)} · Hədəflər {Array.isArray(m.targets)?m.targets.map(price).join(' / '):'–'}</p>{m.reasons?.map((item:string,i:number)=><p key={i}>{item}</p>)}</div></div>
  <Agent note={report.conclusion}/>
 </Card>{report.notes.length>0&&<Card title="Agentlərin qeydləri"><div className="hub-agents">{report.notes.map(note=><Agent key={note.role} note={note}/>)}</div></Card>}
 {report.news.length>0&&<Card title="İstinad edilən son xəbərlər">{report.news.map((n,i)=><p key={i}>{n.title} <small> · {n.source} · {date(n.at)}</small></p>)}</Card>}</div>;
}

export function AIHub({page,expire}:Props){
 const [symbol,setSymbol]=useState('BTCUSDT'),[timeframe,setTimeframe]=useState('15m'),[mode,setMode]=useState('FAST');
 const [history,setHistory]=useState<Report[]>([]),[report,setReport]=useState<Report|null>(null),[config,setConfig]=useState<Config|null>(null);
 const [messages,setMessages]=useState<Message[]>([]),[question,setQuestion]=useState(''),[source,setSource]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[scanning,setScanning]=useState<boolean|null>(null),[status,setStatus]=useState<Record<string,any>|null>(null);
 const fail=(e:unknown)=>{if(e instanceof ApiError&&e.status===401)expire();else setError(e instanceof Error?e.message:'Sorğu alınmadı.');};
 async function run(action:()=>Promise<void>){setBusy(true);setError('');try{await action();}catch(e){fail(e);}finally{setBusy(false);}}
 async function refreshSystem(){
  const [s,p]=await Promise.all([api('/system/status'),api('/settings')]);setStatus(s);setScanning(p.enabled);
 }
 useEffect(()=>{
  if(page==='ai-management')void api('/ai/config').then(setConfig).catch(fail);
  if(page==='council')void api('/ai/reports').then(setHistory).catch(fail);
  if(page==='system')void refreshSystem().catch(fail);
 },[page]);
 useEffect(()=>{
  if(page!=='ai-management'||!config?.models.some(model=>model.warm==='warming'))return;
  const timer=setInterval(()=>void api('/ai/config').then(setConfig).catch(fail),3000);
  return ()=>clearInterval(timer);
 },[page,config]);
 const selection=<div className="hub-fields">
  <Field label="Binance cütü"><input value={symbol} onChange={e=>setSymbol(e.target.value.toUpperCase())} pattern="[A-Z0-9]+USDT" required aria-label="Binance cütü"/></Field>
  <Field label="Zaman intervalı"><select value={timeframe} onChange={e=>setTimeframe(e.target.value)}>{frames.map(frame=><option key={frame}>{frame}</option>)}</select></Field>
 </div>;
 const errorMessage=error&&<p role="alert" className="error">{error}</p>;
 if(page==='ai-management'){
  const save=(kind:string,data:unknown)=>void run(async()=>setConfig(await api('/ai/'+kind,'PUT',data)));
  return <div className="hub-stack">{errorMessage}{!config&&<p role="status">Model parametrləri yüklənir…</p>}{config&&<>
   <Card title="Model və istifadə limitləri">
    <p>Model seçimi prioritet sırasına görə aparılır. Gündəlik limitlər UTC gecə yarısı yenilənir.</p>
    {config.models.map(model=><div key={model.id}><ModelForm model={model} submit={data=>save('model',data)} busy={busy}/>
      {model.provider==='ollama'&&Boolean(model.enabled)&&<div className="hub-fields"><button type="button" disabled={busy||config.models.some(item=>item.warm==='warming')} onClick={()=>void run(async()=>setConfig(await api('/ai/warm','POST',{id:model.id})))}>Lokal modeli hazırla</button>{model.warm&&<Badge value={model.warm==='warming'?'Yüklənir':model.warm==='ready'?'Model yükləndi':'Yükləmə alınmadı'}/>}</div>}
    </div>)}
    <ModelForm submit={data=>save('model',data)} busy={busy}/>
   </Card>
   <Card title="OpenRouter açarı" action={<Badge value={config.keys.openrouter?'Konfiqurasiya edilib':'Açar yoxdur'}/>}>
    <form className="hub-fields" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const key=new FormData(form).get('apiKey');form.reset();save('key',{key});}}>
     <Field label="API açarı"><input name="apiKey" type="password" autoComplete="off" minLength={24} maxLength={300} required/></Field>
     <button className="primary" disabled={busy}>Açarı yadda saxla</button>
     {config.keys.openrouter&&<button type="button" onClick={()=>save('key',{key:null})} disabled={busy}>Açarı sil</button>}
    </form>
   </Card>
   <Card title="Agent təyinatları"><div className="hub-fields">{Object.entries(config.roles).map(([role,label])=>
    <Field key={role} label={label}><select disabled={busy} value={config.assignments[role]??''} onChange={e=>save('assignment',{role,id:Number(e.target.value)||null})}><option value="">Prioritet sırası</option>{config.models.map(model=><option key={model.id} value={model.id} disabled={!model.enabled}>{model.model}</option>)}</select></Field>)}</div></Card>
  </>}</div>;
 }
 if(page==='system')return <div className="hub-stack">{errorMessage}<Card title="Skaner idarəetməsi" action={<button type="button" disabled={busy} onClick={()=>void run(refreshSystem)}><RefreshCw size={16}/> Yenilə</button>}>
  <div className="hub-fields"><Badge value={scanning===null?'Yoxlanır':scanning?'Aktiv':'Pauzada'}/><button className="primary" disabled={busy||scanning===null} onClick={()=>void run(async()=>{const result=await api('/system/scanner','PUT',{enabled:!scanning});setScanning(result.enabled);await refreshSystem();})}>{scanning?'PAUSE':'RESUME'}</button></div>
  <p>Windows Control Center qısayolundan lokal START, STOP və RESTART əməliyyatlarını idarə et.</p>
 </Card>{status&&<Card title="Sistem vəziyyəti"><div className="hub-fields"><Badge value={"SQLite · "+status.database}/><Badge value={"Binance · "+(status.market?.status??status.market?.rest??"—")}/><Badge value={"Telegram · "+(status.telegram?.status??"—")}/><Badge value={"Xəbər mənbələri · "+(status.news?Object.values(status.news).filter(value=>value==="online").length+"/"+Object.keys(status.news).length:"—")}/></div><div className="hub-links">{[['dashboard','Dashboard'],['logs','Sistem jurnalı'],['settings','Ayarlar'],['telegram','Telegram'],['news','Xəbər axını']].map(([id,label])=><a key={id} href={'#'+id}>{label}<ArrowUpRight size={16}/></a>)}</div></Card>}</div>;
 if(page==='ai-chat')return <div className="hub-stack">{errorMessage}<Card title="Bazar söhbəti" action={<Cpu size={19}/>}>
  <div className="hub-dialog" role="log" aria-live="polite">{messages.length===0&&<p>Binance cütü seç və trend, risk və ya xəbər konteksti barədə sual ver.</p>}{messages.map((msg,i)=><article key={i} className={'hub-message '+msg.role}><strong>{msg.role==='user'?'Sən':'OXINVO'}</strong><p>{msg.content}</p></article>)}</div>
  {source&&<div className="hub-meta">Son cavabın mənbəyi · {source}</div>}
  <form onSubmit={e=>{e.preventDefault();const next:Message[]=[...messages.slice(-6),{role:'user',content:question.trim()}];if(!question.trim())return;void run(async()=>{const note:Note=await api('/ai/chat','POST',{symbol,timeframe,messages:next});setMessages([...next,{role:'assistant',content:note.text}]);setQuestion('');setSource(note.model??'Lokal bazar xülasəsi');});}}>
   {selection}<Field label="Sual"><textarea maxLength={1600} value={question} onChange={e=>setQuestion(e.target.value)} required/></Field><button className="primary" disabled={busy||!question.trim()}>{busy?'Cavab hazırlanır…':'Göndər'}</button> <button type="button" disabled={busy||messages.length===0} onClick={()=>{setMessages([]);setSource('');}}>Söhbəti təmizlə</button>
  </form></Card></div>;
 return <div className="hub-stack">{errorMessage}<Card title="Yeni AI Council hesabatı" action={<BrainCircuit size={22}/>}>
  <form onSubmit={e=>{e.preventDefault();void run(async()=>{const result:Report=await api('/ai/reports','POST',{symbol,timeframe,mode});setReport(result);setHistory(old=>[result,...old].slice(0,20));});}}>
   {selection}
   <div className="hub-modes" aria-label="Analiz rejimi">{[['FAST','Lokal qaydalar'],['SMART','Direktor xülasəsi'],['COUNCIL','Beş agentin icmalı']].map(([value,label])=><button type="button" key={value} aria-pressed={mode===value} onClick={()=>setMode(value)}><strong>{value}</strong><small>{label}</small></button>)}</div>
   <button className="primary" disabled={busy}>{busy?'Hesabat hazırlanır…':'Analiz et'}</button>
  </form>
 </Card>{report&&<ReportView report={report}/>}{history.length>0&&<Card title="Son hesabatlar"><div className="hub-links">{history.map(item=><button key={item.id} type="button" onClick={()=>setReport(item)}>{item.symbol} · {item.timeframe} · {item.mode} · {date(item.created)}</button>)}</div></Card>}</div>;
}


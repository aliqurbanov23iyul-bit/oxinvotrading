import React,{useEffect,useState} from 'react';
import {api,Badge,Card,date,Field,fmt,Table} from './shared';
type T=(en:string,az:string)=>string;
export type Provider={name:string;label:string;paidBlocked:boolean;pricing?:string};
type Catalog={state:string;models:{id:string;prompt:number|null;completion:number|null;context:number|null}[];at?:number;ms?:number;http?:number;freeTier?:boolean|null;limit?:number|null;remaining?:number|null};
type Totals={model:string;provider:string;requests:number;success:number;errors:number;latency:number;input:number|null;output:number|null;knownCost:number|null;unknownCost:number};
type Metrics={models:Totals[];recent:{provider:string;model:string;role:string;at:number;ms:number;status:string;input:number|null;output:number|null;cost:number|null}[]};

export function AiOperations({providers,keys,save,busy,onError,t}:{providers:Provider[];keys:Record<string,boolean>;save:(data:unknown)=>void;busy:boolean;onError:(e:unknown)=>void;t:T}){
 const [catalog,setCatalog]=useState<Record<string,Catalog>>({}),[metrics,setMetrics]=useState<Metrics|null>(null),[checking,setChecking]=useState(''),[picked,setPicked]=useState('');
 const local=location.origin==='http://127.0.0.1:3000';
 const refresh=async()=>{const [c,m]=await Promise.all([api('/ai/catalog'),api('/ai/metrics')]);setCatalog(c);setMetrics(m);};
 useEffect(()=>{void refresh().catch(onError);},[]);
 const usd=(n:number|null)=>n===null?'—':'$'+fmt(n,8);
 const empty=t('No recorded model requests','Model sorğusu qeydə alınmayıb');
 const active=catalog[picked];
 async function probe(provider:string){
   setChecking(provider);
   try{const result=await api('/ai/probe','POST',{provider});setCatalog(old=>({...old,[provider]:result}));setPicked(provider);}
   catch(e){onError(e);}finally{setChecking('');}
 }
 return <>
  <Card title={t('Provider status and catalogs','Provayder vəziyyəti və model siyahıları')}>
   <p>{t('Catalog checks use read-only provider requests. “Verified” describes key or local service access. Billing-restricted providers cannot generate completions.','Model siyahısı yalnız oxu sorğusu ilə yoxlanır. «Təsdiqlənib» açarın və ya lokal servisin işlədiyini bildirir. Ödəniş icazəsi tələb edən provayderlər analiz yaratmır.')}</p>
   <Table columns={[t('Provider','Provayder'),t('Access','Giriş'),t('Completion policy','Sorğu qaydası'),t('Catalog check','Kataloq yoxlaması'),'']} rows={providers.map(p=>{
    const status=catalog[p.name];
    return [p.label,keys[p.name]||p.name==='ollama'?t('Configured','Konfiqurasiya edilib'):t('No key','Açar yoxdur'),
     p.paidBlocked?t('Approval required','Təsdiq tələb olunur'):p.name==='openrouter'?t('Zero-price routes only','Yalnız sıfır qiymətli modellər'):t('Installed locally','Lokal modellər'),
     status?.state==='verified'?t('Verified','Təsdiqlənib')+' · '+status.ms+' ms':status?.state==='failed'?t('Failed','Xəta')+' '+(status.http??''):t('Pending check','Yoxlanmayıb'),
     <button type="button" disabled={Boolean(checking)||(!keys[p.name]&&p.name!=='ollama')} onClick={()=>void probe(p.name)}>{checking===p.name?t('Checking…','Yoxlanır…'):t('Verify','Yoxla')}</button>];
   })}/>
   {Object.keys(catalog).length>0&&<div className="row">{providers.filter(p=>catalog[p.name]).map(p=><button type="button" key={p.name} aria-pressed={picked===p.name} onClick={()=>setPicked(p.name)}>{p.label}</button>)}</div>}
   {active&&<><p>{t('Available models','Əlçatan modellər')} {active.models.length}{active.at?' · '+date(active.at):''}{active.limit!==null&&active.limit!==undefined?' · '+t('Provider balance limit','Provayder balans həddi')+' '+usd(active.limit):''}{active.remaining!==null&&active.remaining!==undefined?' · '+t('Remaining','Qalan')+' '+usd(active.remaining):''}</p>
   {providers.find(p=>p.name===picked)?.pricing&&<a className="desk-link" href={providers.find(p=>p.name===picked)?.pricing} target="_blank" rel="noreferrer">{t('Official model pricing','Rəsmi model qiymətləri')} ↗</a>}
   <Table columns={[t('Model','Model'),t('Context','Kontekst'),t('Input / token','Giriş / token'),t('Output / token','Çıxış / token')]} rows={active.models.map(m=>[m.id,m.context??'—',usd(m.prompt),usd(m.completion)])}/></>}
  </Card>
  {local?<Card title={t('Local API credentials','Lokal API açarları')}>
   <form className="hub-fields" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const values=new FormData(form);const remove=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='remove';const key=String(values.get('key')??'').trim();if(!remove&&key.length<12)return;save({provider:values.get('provider'),key:remove?null:key});form.reset();}}>
    <Field label={t('Provider','Provayder')}><select name="provider">{providers.filter(p=>p.name!=='ollama').map(p=><option key={p.name} value={p.name}>{p.label}</option>)}</select></Field>
    <Field label={t('API key','API açarı')}><input name="key" type="password" autoComplete="off" maxLength={400}/></Field>
    <button className="primary" disabled={busy}>{t('Save encrypted key','Açarı şifrəli saxla')}</button><button type="submit" value="remove" disabled={busy}>{t('Remove selected key','Seçilmiş açarı sil')}</button>
   </form>
  </Card>:<Card title={t('API credentials','API açarları')}><p>{t('Save or rotate keys on the Windows host. This site displays configuration status only.','Açarları Windows kompüterində saxla və yenilə. Bu saytda yalnız konfiqurasiya vəziyyəti göstərilir.')}</p><a className="desk-link" href="http://127.0.0.1:3000/#ai-management">{t('Open local settings','Lokal parametrləri aç')} ↗</a></Card>}
  <Card title={t('AI Performance','AI performansı')} action={<button type="button" onClick={()=>void refresh().catch(onError)}>{t('Refresh','Yenilə')}</button>}>
   <p>{t('Last 30 days. Success means a model delivered usable text. These figures do not measure trading returns.','Son 30 gün. Uğur modelin istifadəyə yararlı mətn qaytarmasıdır. Bu göstəricilər ticarət gəlirini ölçmür.')}</p>
   <Table empty={empty} columns={[t('Model','Model'),t('Requests','Sorğular'),t('Success','Uğurlu'),t('Errors','Xətalar'),t('Average time','Orta vaxt')]} rows={(metrics?.models??[]).map(m=>[m.provider+' · '+m.model,m.requests,m.success,m.errors,m.latency+' ms'])}/>
  </Card>
  <Card title={t('AI Usage','AI istifadəsi')}>
   <Table empty={empty} columns={[t('Model','Model'),t('Input tokens','Giriş tokenləri'),t('Output tokens','Çıxış tokenləri'),t('Reported cost','Hesabatlanan xərc'),t('Calls without cost data','Xərc məlumatı olmayan sorğular')]} rows={(metrics?.models??[]).map(m=>[m.provider+' · '+m.model,m.input??'—',m.output??'—',usd(m.knownCost),m.unknownCost])}/>
   <Table empty={empty} columns={[t('Time','Vaxt'),t('Role','Rol'),t('Status','Vəziyyət'),t('Time spent','Müddət')]} rows={(metrics?.recent??[]).map(m=>[date(m.at),m.role,<Badge value={m.status}/>,m.ms+' ms'])}/>
  </Card>
 </>;
}

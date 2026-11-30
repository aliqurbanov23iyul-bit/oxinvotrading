const fragment=location.hash.slice(1);
if(/^[A-Za-z0-9_-]{43}$/.test(fragment)){
  sessionStorage.setItem('oxinvo-control-key',fragment);
  history.replaceState(null,'',location.pathname);
}
const session=sessionStorage.getItem('oxinvo-control-key')||'';
const buttons=[...document.querySelectorAll('[data-action]')];
const feedback=document.querySelector('#feedback'),log=document.querySelector('#log');
const names={online:'İşləyir',offline:'Dayanıb',waiting:'Başlayır',connecting:'Qoşulur',unverified:'Başqa proses',paused:'Fasilədə',scanning:'Skan edir',unavailable:'Əlçatan deyil',unconfigured:'Qurulmayıb',degraded:'Məhdud',ok:'İşləyir'};
const actions={start:'Start',stop:'Stop',pause:'Pause',resume:'Resume',restart:'Restart'};
let csrf='',active=false,loading=false;
function status(name,value,text){
  const target=document.querySelector('[data-status="'+name+'"]');
  target.textContent=text||names[value]||'Məlumat yoxdur';
  target.dataset.tone=['online','scanning','ok'].includes(value)?'good':['offline','unavailable'].includes(value)?'bad':value?'warning':'';
}
function report(text,error=false){feedback.textContent=text;feedback.dataset.tone=error?'error':'';}
async function refresh(){
  if(loading)return;
  loading=true;
  try {
    const response=await fetch('/api/state',{headers:{'X-Oxinvo-Session':session}});
    if(!response.ok)throw new Error((await response.json()).error);
    const state=await response.json();
    csrf=state.csrf;
    for(const key of ['backend','scanner','telegram','sqlite','ai'])status(key,state[key]);
    const links=[state.binanceRest,state.binanceSocket];
    status('binance',links.every(x=>x==='online')?'online':links.includes('online')?'degraded':state.binanceRest,
      links.some(Boolean)?'REST '+(names[links[0]]||'—')+' · WS '+(names[links[1]]||'—'):'');
    const count=Object.values(state.news||{}).filter(x=>x==='online').length;
    status('news',count>0?'online':state.bridge?'waiting':'',state.newsCount?count+'/'+state.newsCount+' mənbə':'');
    log.textContent=state.log||'Hələ jurnal yoxdur.';
    for(const button of buttons){
      const name=button.dataset.action;
      button.disabled=active||state.pending||
        (name==='start'&&state.backend!=='offline')||
        (name==='stop'&&['offline','unverified'].includes(state.backend))||
        (name==='restart'&&state.backend==='unverified')||
        (name==='pause'&&(!state.bridge||!state.enabled))||
        (name==='resume'&&(!state.bridge||state.enabled));
    }
    if(!active&&!feedback.dataset.used)report(state.backend==='online'&&!state.bridge?'Skaner düymələrini aktivləşdirmək üçün bir dəfə Restart seç.':'Lokal idarəetmə hazırdır.');
  }catch(error) {report(error.message||'Control Center cavab vermir.',true);for(const button of buttons)button.disabled=true;}
  finally{loading=false;}
}
for(const button of buttons){
  button.disabled=true;
  button.addEventListener('click',async()=>{
    if(active||!csrf)return;
    active=true;feedback.dataset.used='1';
    for(const item of buttons)item.disabled=true;
    const action=button.dataset.action;
    report(actions[action]+' icra olunur…');
    try {
      const response=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-Oxinvo-Control':csrf,'X-Oxinvo-Session':session},body:JSON.stringify({action})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error);
      report(actions[action]+' tamamlandı.');
    }catch(error){report(error.message,true);}
    finally{active=false;void refresh();}
  });
}
void refresh();
setInterval(refresh,1800);

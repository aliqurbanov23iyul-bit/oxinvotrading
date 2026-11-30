import {createServer} from 'node:http';
import {createServer as tcpServer} from 'node:net';
import {spawn} from 'node:child_process';
import {randomUUID,randomBytes} from 'node:crypto';
import {appendFileSync,closeSync,copyFileSync,existsSync,mkdirSync,openSync,readFileSync,readSync,renameSync,statSync,unlinkSync,writeFileSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {instanceId} from '../server/desktop-control.mjs';

const source=fileURLToPath(import.meta.url);
const root=resolve(dirname(source),'..');
const desktopFile='OXINVO Control Center.lnk';
const port=3001;
const origin='http://127.0.0.1:'+port;
const host='127.0.0.1:'+port;
const operations=new Set(['start','stop','restart','pause','resume']);
const proof='oxinvo-control-center-v1';

function readJson(path) {
  try {return JSON.parse(readFileSync(path,'utf8'));} catch {return null;}
}
function available(pid) {
  if(!Number.isSafeInteger(pid)||pid<=0)return false;
  try {process.kill(pid,0);return true;}catch(error){return error.code==='EPERM';}
}
function recentLog(file) {
  let fd;
  try {
    fd=openSync(file,'r');
    const end=statSync(file).size,length=Math.min(end,10000);
    const buffer=Buffer.alloc(length);
    const bytes=readSync(fd,buffer,0,length,end-length);
    return buffer.subarray(0,bytes).toString('utf8')
      .replace(/\b\d{5,16}:[A-Za-z0-9_-]{20,100}\b|(^\s*\w*(?:TOKEN|PASSWORD|SECRET|API_KEY)\s*[:=]).*$/gmi,'[gizli]');
  } catch {return '';} finally {if(fd!==undefined)closeSync(fd);}
}
function assertFree() {
  return new Promise((accept,reject)=>{
    const socket=tcpServer();
    socket.once('error',()=>reject(new Error('3000 portu başqa prosesdədir.')));
    socket.listen({port:3000,host:'127.0.0.1',exclusive:true},()=>socket.close(error=>error?reject(error):accept()));
  });
}
async function health() {
  try {
    const response=await fetch('http://127.0.0.1:3000/api/health',{redirect:'error',signal:AbortSignal.timeout(1100)});
    return {ok:response.ok,instance:response.headers.get('X-Oxinvo-Instance')};
  } catch {return null;}
}

export function createRuntime({directory=root,profile=process.env.LOCALAPPDATA,probe=health,alive=available,launch,checkPort=assertFree}={}) {
  const runtime=join(directory,'runtime');
  const statePath=join(runtime,'state.json');
  const pidPath=join(runtime,'supervisor.pid');
  const stopPath=join(runtime,'stop');
  const pid=()=>{try{return Number(readFileSync(pidPath,'utf8'));}catch{return 0;}};
  const snapshot=()=>{
    const value=readJson(statePath);
    return value&&instanceId.test(value.instance)&&pid()===value.supervisorPid?value:null;
  };
  const bridge=state=>state&&profile?join(profile,'OXINVO','Control',state.instance):null;
  const bridgeStatus=state=>{
    const dir=bridge(state);
    const status=dir&&readJson(join(dir,'status.json'));
    return status?.instance===state?.instance&&Number.isFinite(status?.at)&&Math.abs(Date.now()-status.at)<6000?status:null;
  };
  const matches=(state,report)=>Boolean(state&&report?.ok&&report.instance===state.instance);
  async function start() {
    const current=snapshot(), report=await probe();
    if(matches(current,report))return;
    if(report||alive(pid()))throw new Error('Başqa proses işləyir və ya OXINVO artıq başlayır.');
    if(!existsSync(join(directory,'dist','index.html')))throw new Error('OXINVO veb faylları tapılmadı.');
    await checkPort();
    mkdirSync(runtime,{recursive:true});
    if(launch)await launch();
    else {
      const child=spawn(process.execPath,[join(directory,'scripts','supervisor.mjs')],{cwd:directory,detached:true,windowsHide:true,stdio:'ignore'});
      await new Promise((accept,reject)=>{child.once('spawn',accept);child.once('error',reject);});
      child.unref();
    }
    for(let i=0;i<44;i++){
      if(matches(snapshot(),await probe()))return;
      await delay(300);
    }
    throw new Error('OXINVO lokal HTTP yoxlamasına cavab vermədi.');
  }
  async function stop() {
    const current=snapshot(),report=await probe();
    if(report&&!matches(current,report))throw new Error('3000 portundakı proses OXINVO kimi təsdiqlənmədi.');
    if(!current||!alive(current.supervisorPid)) {
      if(report||alive(pid()))throw new Error('OXINVO prosesinin sahibi təsdiqlənmədi.');
      return;
    }
    if(snapshot()?.instance!==current.instance)throw new Error('OXINVO prosesi dəyişib. Yenidən yoxla.');
    writeFileSync(stopPath,'');
    for(let i=0;i<55;i++){
      if(!alive(current.supervisorPid)&&snapshot()?.instance!==current.instance&&!(await probe()))return;
      await delay(250);
    }
    throw new Error('OXINVO dayandırılmanı tamamlamadı.');
  }
  async function scan(action) {
    const current=snapshot(),folder=bridge(current);
    if(!folder||!bridgeStatus(current))throw new Error('Skaner idarəetməsi üçün OXINVO-nu bir dəfə yenidən başlat.');
    const requestId=randomUUID().replaceAll('-','');
    const file=join(folder,'cmd-'+requestId+'.json'),reply=join(folder,'reply-'+requestId+'.json');
    writeFileSync(file+'.tmp',JSON.stringify({action,at:Date.now()}));
    renameSync(file+'.tmp',file);
    try {
      for(let i=0;i<40;i++){
        const answer=readJson(reply);
        if(answer?.ok)return;
        if(answer||snapshot()?.instance!==current.instance)break;
        await delay(150);
      }
      throw new Error('Skaner əmrini təsdiqləmədi.');
    } finally {
      for(const path of [file,reply])try{unlinkSync(path);}catch{ /* The backend expires remaining replies. */ }
    }
  }
  return {
    async action(action) {
      switch(action) {
        case 'start': return start();
        case 'stop': return stop();
        case 'restart': await stop();return start();
        case 'pause': case 'resume': return scan(action);
        default: throw new Error('Əməliyyat tanınmadı.');
      }
    },
    async status() {
      const state=snapshot(),report=await probe();
      const local=matches(state,report),data=local?bridgeStatus(state):null;
      return {backend:local?'online':report?'unverified':alive(pid())?'waiting':'offline',bridge:Boolean(data),
        scanner:data?.scanner,enabled:data?.enabled,telegram:data?.telegram,binanceRest:data?.binanceRest,
        binanceSocket:data?.binanceSocket,newsCount:data?.newsCount,news:data?.news,sqlite:data?.sqlite,ai:data?.ai,
        log:recentLog(join(runtime,'backend.log'))};
    }
  };
}
const assetPaths={'/':['index.html','text/html'],'/control.css':['control.css','text/css'],'/control.js':['control.js','text/javascript']};
export function createCenter(runtime,{expectedHost=host,expectedOrigin=origin,session}={}) {
  const csrf=randomBytes(24).toString('base64url');
  let pending=false;
  const assets=Object.fromEntries(Object.entries(assetPaths).map(([route,[file,type]])=>[route,{type,body:readFileSync(join(dirname(source),'web',file))}]));
  function reply(res,code,data) {
    res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));
  }
  return async function(req,res) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if(req.headers.host!==expectedHost)return reply(res,403,{error:'Lokal ünvan tələb olunur.'});
    const route=req.url;
    if(req.method==='GET'&&Object.hasOwn(assets,route)){
      const asset=assets[route];
      return res.writeHead(200,{'Content-Type':asset.type+'; charset=utf-8'}).end(asset.body);
    }
    if(req.method==='GET'&&route==='/api/launch-check')return reply(res,200,{name:proof});
    if(!session||req.headers['x-oxinvo-session']!==session)return reply(res,403,{error:'Paneli OXINVO masaüstü qısayolundan aç.'});
    if(req.method==='GET'&&route==='/api/state')return reply(res,200,{...await runtime.status(),csrf,pending});
    if(req.method!=='POST'||route!=='/api/action')return reply(res,404,{error:'Səhifə tapılmadı.'});
    if(req.headers.origin!==expectedOrigin||req.headers['x-oxinvo-control']!==csrf||req.headers['content-type']!=='application/json')
      return reply(res,403,{error:'Lokal idarəetmə sorğusu rədd edildi.'});
    if(pending)return reply(res,409,{error:'OXINVO əməliyyatı icra olunur.'});
    let body='',action;
    try {
      for await(const chunk of req){body+=chunk;if(body.length>128)return reply(res,413,{error:'Sorğu həddi aşıldı.'});}
      action=JSON.parse(body).action;
    }catch{return reply(res,400,{error:'Yanlış sorğu.'});}
    if(!operations.has(action))return reply(res,400,{error:'Əməliyyat tanınmadı.'});
    if(pending)return reply(res,409,{error:'OXINVO əməliyyatı icra olunur.'});
    pending=true;
    try{await runtime.action(action);reply(res,200,{ok:true});}
    catch(error){reply(res,409,{error:error.message});}
    finally{pending=false;}
  };
}

async function checkCenter() {
  try {
    const response=await fetch(origin+'/api/launch-check',{redirect:'error',signal:AbortSignal.timeout(650)});
    return response.ok&&(await response.json()).name===proof;
  } catch {return false;}
}
function installDesktop() {
  const windows=process.env.USERPROFILE;
  if(!windows)return;
  const desktopDir=process.argv.find(arg=>arg.startsWith('--desktop='))?.slice(10);
  const file=join(root,desktopFile);
  if(desktopDir&&existsSync(desktopDir)&&existsSync(file))copyFileSync(file,join(desktopDir,basename(file)));
}
function accessKey() {
  const profile=process.env.LOCALAPPDATA;
  if(!profile)throw new Error('Windows LOCALAPPDATA tapılmadı.');
  const directory=join(profile,'OXINVO');
  const file=join(directory,'control-web.key');
  mkdirSync(directory,{recursive:true,mode:0o700});
  try {writeFileSync(file,randomBytes(32).toString('base64url'),{flag:'wx',mode:0o600});}
  catch(error){if(error.code!=='EEXIST')throw error;}
  const key=readFileSync(file,'utf8').trim();
  if(!/^[A-Za-z0-9_-]{43}$/.test(key))throw new Error('Lokal Control Center açarı etibarsızdır.');
  return key;
}
async function run() {
  const session=accessKey();
  if(process.argv.includes('--serve')){
    const handle=createCenter(createRuntime(),{session});
    const server=createServer((req,res)=>{void handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end();});});
    server.listen({port,host:'127.0.0.1',exclusive:true});
    return;
  }
  if(!await checkCenter()){
    const processHandle=spawn(process.execPath,[source,'--serve'],{cwd:root,detached:true,windowsHide:true,stdio:'ignore'});
    await new Promise((accept,reject)=>{processHandle.once('spawn',accept);processHandle.once('error',reject);});
    processHandle.unref();
    for(let i=0;i<24&&!await checkCenter();i++)await delay(200);
  }
  if(!await checkCenter())throw new Error('Lokal Control Center 3001 portunda açılmadı.');
  try{installDesktop();}catch{ /* The panel works from either shortcut location. */ }
  const system=join(process.env.WINDIR||'C:/Windows','System32');
  const url=origin+'/#'+session;
  // START uses the user's default browser association. The URL is composed only of fixed text and a validated base64url key.
  const opener=spawn(join(system,'cmd.exe'),['/d','/c','start','""','"'+url+'"'],{
    windowsHide:true,windowsVerbatimArguments:true,stdio:'ignore'
  });
  await new Promise((accept,reject)=>{
    opener.once('error',reject);
    opener.once('exit',code=>code===0?accept():reject(new Error('Windows standart brauzeri aça bilmədi.')));
  });
}

if(process.argv[1]&&resolve(process.argv[1])===source)void run().catch(error=>{
  mkdirSync(join(root,'runtime'),{recursive:true});
  appendFileSync(join(root,'runtime','web-center.log'),String(error.message)+'\n');
  process.exitCode=1;
});

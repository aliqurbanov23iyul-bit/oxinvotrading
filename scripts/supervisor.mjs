import { fork } from 'node:child_process';
import { mkdirSync, openSync, closeSync, readFileSync, writeFileSync, unlinkSync, existsSync, appendFileSync } from 'node:fs';
import { resolve,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const directory=resolve(root,'runtime');
mkdirSync(directory,{recursive:true});
const lock=resolve(directory,'supervisor.pid'), stop=resolve(directory,'stop'), info=resolve(directory,'state.json'), output=resolve(directory,'backend.log');
function alive(pid){if(!Number.isSafeInteger(pid)||pid<=0)return false;try{process.kill(pid,0);return true;}catch(e){return e.code==='EPERM';}}
const remove=path=>{try{unlinkSync(path);}catch(error){if(error.code!=='ENOENT')throw error;}};
let fd;
try {fd=openSync(lock,'wx');} catch(error) {
  if(error.code!=='EEXIST')throw error;
  const pid=Number(readFileSync(lock,'utf8'));
  if(!pid||alive(pid)){console.error('OXINVO supervisor already running or starting');process.exit(2);}
  remove(lock);fd=openSync(lock,'wx');
}
writeFileSync(fd,String(process.pid));closeSync(fd);
remove(stop);
const logfile=openSync(output,'a');
let child,retry,stopping=false;
function finish(){clearInterval(control);clearTimeout(retry);remove(info);remove(stop);remove(lock);closeSync(logfile);process.exit(0);}
function stopChild(){if(stopping)return;stopping=true;clearTimeout(retry);if(child?.connected)child.send('shutdown');else if(!child)finish();}
function spawn(){
  if(stopping)return;
  child=fork(resolve(root,'server/main.mjs'),[],{cwd:root,stdio:['ignore',logfile,logfile,'ipc'],windowsHide:true});
  writeFileSync(info,JSON.stringify({supervisorPid:process.pid,backendPid:child.pid}));
  child.on('exit',(code,signal)=>{
    appendFileSync(output,new Date().toISOString()+' backend exit '+code+' '+(signal||'')+'\n');
    child=null;
    if(stopping) finish();else retry=setTimeout(spawn,2500);
  });
}
const control=setInterval(()=>{if(existsSync(stop))stopChild();},300);
process.on('SIGINT',stopChild);process.on('SIGTERM',stopChild);
spawn();

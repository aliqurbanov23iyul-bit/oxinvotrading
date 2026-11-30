import {mkdirSync,readdirSync,readFileSync,renameSync,writeFileSync,unlinkSync,statSync} from 'node:fs';
import {join} from 'node:path';

const commandFile=/^cmd-([0-9a-f]{32})\.json$/;
const replyFile=/^reply-[0-9a-f]{32}\.json$/;
export const instanceId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function atomic(file,value){
  const temporary=file+'.tmp';
  writeFileSync(temporary,JSON.stringify(value),{encoding:'utf8',mode:0o600});
  renameSync(temporary,file);
}

export function desktopControl({folder,status,setEnabled,onError}){
  mkdirSync(folder,{recursive:true,mode:0o700});
  function tick(){
    try {
      const now=Date.now();
      for(const name of readdirSync(folder)){
        const path=join(folder,name), match=commandFile.exec(name);
        if(!match){
          if(replyFile.test(name)&&now-statSync(path).mtimeMs>60000)unlinkSync(path);
          continue;
        }
        let request;
        try {
          if(statSync(path).size<1024)request=JSON.parse(readFileSync(path,'utf8'));
        }catch { /* An invalid request has no effect. */ }
        unlinkSync(path);
        const ok=request&&Number.isSafeInteger(request.at)&&Math.abs(now-request.at)<30000&&
          ['pause','resume'].includes(request.action);
        if(ok)setEnabled(request.action==='resume');
        atomic(join(folder,'reply-'+match[1]+'.json'),{ok:Boolean(ok)});
      }
      atomic(join(folder,'status.json'),{...status(),at:now});
    }catch(error){onError?.(error.code||'desktop IPC');}
  }
  const timer=setInterval(tick,1000);
  tick();
  return {tick,close(){clearInterval(timer);}};
}

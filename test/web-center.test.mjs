import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,rmSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {createCenter,createRuntime} from '../control/web-center.mjs';
import {desktopControl} from '../server/desktop-control.mjs';

function temporary(t) {
  const base=resolve(tmpdir()),folder=mkdtempSync(join(base,'oxinvo-web-test-'));
  t.after(()=>{if(resolve(folder).startsWith(base+sep))rmSync(folder,{recursive:true,force:true});});
  return folder;
}
test('Web center serves its real page and enforces host, origin and CSRF over a Windows pipe',async t=>{
  const folder=temporary(t),actions=[];
  const address=process.platform==='win32'?'\\\\.\\pipe\\oxinvo-center-'+randomUUID():join(folder,'center.sock');
  const api=createCenter({status:async()=>({backend:'online'}),action:async action=>{actions.push(action);}},{session:'owner-test-key'});
  const server=createServer(api);
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(address,ok);});
  t.after(()=>new Promise(ok=>server.close(ok)));
  function get(path,{host='127.0.0.1:3001',method='GET',origin,csrf,action,session='owner-test-key'}={}) {
    return new Promise((ok,fail)=>{
      const body=action?JSON.stringify({action}):null;
      const headers={Host:host,...(session?{'X-Oxinvo-Session':session}:{}),...(origin?{Origin:origin}:{}),...(csrf?{'X-Oxinvo-Control':csrf}:{}),...(body?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}:{})};
      const req=request({socketPath:address,path,method,headers},res=>{
        let content='';
        res.on('data',c=>{content+=c;});
        res.on('end',()=>ok({status:res.statusCode,content}));
      });
      req.once('error',fail);
      req.end(body);
    });
  }
  const page=await get('/');
  assert.match(page.content,/Control Center/);
  assert.equal((await get('/api/state',{host:'external.example'})).status,403);
  assert.equal((await get('/api/state',{session:''})).status,403);
  const csrf=JSON.parse((await get('/api/state')).content).csrf;
  assert.equal((await get('/api/action',{method:'POST',origin:'https://external.example',csrf,action:'stop'})).status,403);
  assert.equal((await get('/api/action',{method:'POST',origin:'http://127.0.0.1:3001',action:'stop'})).status,403);
  for(const action of ['start','stop','pause','resume','restart']){
    assert.equal((await get('/api/action',{method:'POST',origin:'http://127.0.0.1:3001',csrf,action})).status,200);
  }
  assert.deepEqual(actions,['start','stop','pause','resume','restart']);
});
test('Backend controls keep the local web process available while operating the existing supervisor',async t=>{
  const folder=temporary(t),runtime=join(folder,'runtime'),dist=join(folder,'dist');
  const stateFile=join(runtime,'state.json'),pidFile=join(runtime,'supervisor.pid'),stopFile=join(runtime,'stop');
  const instance=randomUUID(),privateFolder=join(folder,'OXINVO','Control',instance);
  mkdirSync(runtime);mkdirSync(dist);writeFileSync(join(dist,'index.html'),'ready');
  let online=false,enabled=true,launches=0;
  const bridge=desktopControl({folder:privateFolder,status:()=>({instance,enabled}),setEnabled:value=>{enabled=value;}});
  t.after(()=>bridge.close());
  const controller=createRuntime({
    directory:folder,profile:folder,checkPort:async()=>{},
    launch:async()=>{launches++;online=true;writeFileSync(pidFile,'12345');writeFileSync(stateFile,JSON.stringify({supervisorPid:12345,instance}));},
    probe:async()=>online?{ok:true,instance}:null,
    alive:pid=>{
      if(online&&existsSync(stopFile)){
        online=false;
        for(const file of [stopFile,stateFile,pidFile])unlinkSync(file);
      }
      return online&&pid===12345;
    }
  });
  await controller.action('start');
  await controller.action('start');
  assert.equal(launches,1);
  await controller.action('pause');
  assert.equal((await controller.status()).enabled,false);
  await controller.action('resume');
  assert.equal((await controller.status()).enabled,true);
  await controller.action('restart');
  assert.equal(launches,2);
  await controller.action('stop');
  assert.equal((await controller.status()).backend,'offline');
});

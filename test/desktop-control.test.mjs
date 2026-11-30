import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {desktopControl} from '../server/desktop-control.mjs';
import {createApp} from '../server/main.mjs';

const instance='35717ecf-10fe-4811-ad35-b0d264215404';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
function temporary(t) {
  const base=resolve(tmpdir());
  const folder=mkdtempSync(join(base,'oxinvo-control-test-'));
  t.after(()=>{if(resolve(folder).startsWith(base+sep))rmSync(folder,{recursive:true,force:true});});
  return folder;
}
test('Desktop control accepts fresh pause/resume and rejects stale or unsupported commands',t=>{
  const folder=temporary(t);
  let enabled=true;
  const bridge=desktopControl({folder,status:()=>({enabled}),setEnabled:value=>{enabled=value;}});
  t.after(()=>bridge.close());
  const id='a'.repeat(32);
  const send=(action,at=Date.now())=>{
    writeFileSync(join(folder,'cmd-'+id+'.json'),JSON.stringify({action,at}));
    bridge.tick();
    return read(join(folder,'reply-'+id+'.json')).ok;
  };
  assert.equal(send('pause'),true);
  assert.equal(read(join(folder,'status.json')).enabled,false);
  assert.equal(send('resume',Date.now()-31000),false);
  assert.equal(send('other'),false);
  assert.equal(enabled,false);
  assert.equal(send('resume'),true);
  assert.equal(enabled,true);
});

test('Desktop channel reflects actual backend and SQLite status without web credentials',t=>{
  const folder=temporary(t);
  mkdirSync(join(folder,'OXINVO','Control',instance),{recursive:true});
  const app=createApp({dbPath:':memory:',jobs:false,overrides:{LOCALAPPDATA:folder,OXINVO_RUNTIME_INSTANCE:instance,TELEGRAM_BOT_TOKEN:'',TELEGRAM_ALLOWED_IDS:''}});
  t.after(()=>app.close());
  app.enableDesktop();
  const snapshot=read(join(folder,'OXINVO','Control',instance,'status.json'));
  assert.equal(snapshot.backend,'online');
  assert.equal(snapshot.sqlite,'online');
  assert.equal(snapshot.telegram,'unconfigured');
  assert.equal(snapshot.instance,instance);
  assert.equal(snapshot.enabled,true);
  assert.equal(Object.hasOwn(snapshot,'token'),false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {database} from '../server/db.mjs';
import {createCouncil} from '../server/council.mjs';
import {gateway} from '../api/gateway.js';

const context={symbol:'BTCUSDT',timeframe:'15m',market:{fresh:true,direction:'SHORT',score:91,entry:90,stop:100,targets:[70,60,50]},news:[]};
const model=(name,priority=1,limit=3)=>({provider:'openrouter',model:name,enabled:true,priority,limit});
const secret='test-key_abcdefghijklmnopqrstuvwxyz';
const options={key:'f'.repeat(64)};
const response=(content,status=200)=>new Response(JSON.stringify(content),{status,headers:{'content-type':'application/json'}});
const completion=text=>response({choices:[{message:{content:text}}]});

test('FAST preserves deterministic levels and the report reads back from SQLite',async t=>{
  const db=database(':memory:');t.after(()=>db.close());
  const c=createCouncil(db,{fetcher:()=>assert.fail('FAST called a provider')});
  c.saveModel(model('openrouter/free'));
  const report=await c.counsel('FAST',context);
  assert.deepEqual(report.market,context.market);
  assert.equal(report.conclusion.source,'local');
  assert.equal(c.history()[0].id,report.id);
});

test('Free routing, encrypted keys, fallback after 429 and durable daily model limits',async t=>{
 const db=database(':memory:');t.after(()=>db.close());
 const requests=[];
 const fetcher=async(_url,init)=>{
  const body=JSON.parse(init.body); requests.push(body);
  assert.equal(init.headers.Authorization,'Bearer '+secret);
  assert.deepEqual(body.provider.max_price,{prompt:0,completion:0,request:0});
  assert.equal(body.provider.data_collection,'deny');
  return body.model==='demo/first:free'?response({},429):completion('Təsdiqi gözlə.');
 };
 const c=createCouncil(db,{...options,fetcher});
 assert.throws(()=>c.saveModel(model('demo/paid')));
 assert.throws(()=>c.saveModel({...model('model:latest-cloud'),provider:'ollama'}));
 c.setKey({key:secret});
 assert.equal(c.config().keys.openrouter,true);
 assert.ok(!JSON.stringify(c.config()).includes(secret));
 assert.ok(!db.prepare('SELECT encrypted FROM ai_keys').get().encrypted.includes(secret));
 c.saveModel(model('demo/first:free',1));c.saveModel(model('demo/second:free',2,1));
 assert.equal((await c.counsel('FAST',context)).conclusion.model,'demo/second:free');
 const again=createCouncil(db,{...options,fetcher});
 assert.equal((await again.counsel('FAST',context)).conclusion.source,'local');
 assert.equal(requests.length,2);
});

test('Risk sees the scenarios and critique, and director sees the risk review',async t=>{
 const db=database(':memory:');t.after(()=>db.close());
 const seen=[];
 const c=createCouncil(db,{...options,fetcher:async(_url,init)=>{
   const body=JSON.parse(init.body);
   const input=JSON.parse(body.messages[1].content);
   seen.push(input.peers.map(p=>p.role));
   return completion('Yekun üçün trendi yenidən təsdiqlə.');
 }});
 c.setKey({key:secret});c.saveModel(model('openrouter/free',1,6));
 const report=await c.counsel('COUNCIL',context);
 assert.deepEqual(report.notes.map(n=>n.role),['technical','news','strategy','bull','bear','critic','risk']);
 assert.deepEqual(seen.at(-2),['technical','news','strategy','bull','bear','critic']);
 assert.deepEqual(seen.at(-1),['technical','news','strategy','bull','bear','critic','risk']);
 assert.deepEqual(report.market,context.market);
});

function result() {
 return {headers:{},code:0,body:null,setHeader(key,value){this.headers[key]=value;},
  status(code){this.code=code;return this;},json(body){this.body=body;return this;},
  send(body){this.body=body;return this;},end(){return this;}};
}
test('Vercel API forwards the session and CSRF only to the tunnel and preserves Secure Set-Cookie',async()=>{
 const handle=gateway(async(url,options)=>{
  assert.equal(url.href,'https://api.oxinvo.com/api/auth/login');
  assert.equal(options.headers.cookie,'oxinvo_session=test');
  assert.equal(options.headers.origin,'https://oxinvo.com');
  assert.equal(options.headers['x-csrf-token'],'example');
  assert.equal(options.headers['x-requested-with'],'OXINVO');
  assert.equal(options.headers['cf-connecting-ip'],undefined);
  assert.deepEqual(JSON.parse(options.body),{username:'admin'});
  return new Response('{"authenticated":true}',{headers:{'content-type':'application/json','set-cookie':'oxinvo_session=test; Secure; HttpOnly; SameSite=Strict'}});
 });
 const r=result();
 await handle({url:'/api/gateway?__oxinvo_route=auth%2Flogin',method:'POST',headers:{'content-type':'application/json',cookie:'oxinvo_session=test',
  origin:'https://oxinvo.com','x-requested-with':'OXINVO','x-csrf-token':'example','cf-connecting-ip':'1.2.3.4'},body:{username:'admin'}},r);
 assert.equal(r.code,200);assert.match(r.headers['Set-Cookie'][0],/Secure; HttpOnly; SameSite=Strict/);
});
test('Vercel API reports offline for Cloudflare errors and rejects non-API paths and oversized input',async()=>{
 const handle=gateway(async()=>new Response('tunnel unavailable',{status:502}));
 const out=result();
 await handle({url:'/api/health',method:'GET',headers:{}},out);
 assert.equal(out.code,503);assert.equal(out.body.status,'offline');
 const path=result();await handle({url:'/api/../.env',method:'GET',headers:{}},path);assert.equal(path.code,404);
 const large=result();await handle({url:'/api/ai/chat',method:'POST',headers:{'content-type':'application/json'},body:'a'.repeat(32769)},large);assert.equal(large.code,413);
});


test('Ollama returns a local model explanation and rejects invented numerical levels',async t=>{
 const db=database(':memory:');t.after(()=>db.close());
 const installed='qwen2.5-coder:7b';
 let content='Trend təsdiqlənib, risk nəzarətini saxla.';
 const c=createCouncil(db,{fetcher:async(url)=>{
   if(url.endsWith('/api/tags'))return response({models:[{name:installed,digest:'local',size:1024}]});
   assert.match(url,/^http:\/\/127\.0\.0\.1:11434\/api\/chat$/);
   return response({message:{content:JSON.stringify({text:content})}});
 }});
 c.saveModel({provider:'ollama',model:installed,enabled:true,priority:1,limit:2});
 assert.equal((await c.counsel('FAST',context)).conclusion.model,installed);
 content='Giriş 999 USDT.';
 const report=await c.counsel('FAST',context);
 assert.equal(report.conclusion.source,'local');
 assert.deepEqual(report.market,context.market);
});
test('Only installed Ollama models can warm up and preparation runs in the background',async t=>{
 const db=database(':memory:');t.after(()=>db.close());
 const installed='qwen2.5-coder:7b';
 let ready;
 const preload=new Promise(resolve=>{ready=resolve;});
 const c=createCouncil(db,{fetcher:async(url,options)=>{
   if(url.endsWith('/api/tags'))return response({models:[{name:installed,digest:'local',size:1024}]});
   assert.equal(url,'http://127.0.0.1:11434/api/generate');
   assert.equal(JSON.parse(options.body).keep_alive,'5m');
   return preload;
 }});
 c.saveModel({provider:'ollama',model:installed,enabled:true,priority:1,limit:2});
 c.saveModel(model('openrouter/free'));
 await assert.rejects(c.warm({id:2}));
 const initial=await c.warm({id:1});
 assert.equal(initial.models[0].warm,'warming');
 ready(response({done:true}));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.config().models[0].warm,'ready');
 assert.equal(c.config().models[0].used,0);
});
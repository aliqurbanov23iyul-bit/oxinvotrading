import test from 'node:test';
import assert from 'node:assert/strict';
import {database} from '../server/db.mjs';
import {createCouncil} from '../server/council.mjs';
import {riskGate,selectMode} from '../server/ai-review.mjs';
import {localKeyRequest} from '../server/ai-routes.mjs';
import {gateway} from '../api/gateway.js';
import {createTelegramUi} from '../server/telegram-ui.mjs';

const market={fresh:true,direction:'LONG',entry:100,stop:95,targets:[110,120,130],risk:'medium'};
const context={market,symbol:'BTCUSDT',timeframe:'15m',news:[]};
const secret='test-credential-providers';
const model=(name,provider='openrouter',enabled=true)=>({provider,model:name,enabled,priority:1,limit:30});
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});}

test('Decision gate rejects stale data, backwards levels and weak reward',()=>{
 assert.equal(riskGate(market).direction,'LONG');
 assert.equal(riskGate({...market,fresh:false}).reason,'STALE_MARKET');
 assert.equal(riskGate({...market,stop:101}).reason,'INVALID_LEVELS');
 assert.equal(riskGate({...market,targets:[101,102,103]}).reason,'RISK_REWARD_TOO_LOW');
 assert.equal(selectMode('AUTO',market,1),'FAST');
 assert.equal(selectMode('AUTO',market,2),'SMART');
 assert.equal(selectMode('AUTO',market,4),'COUNCIL');
});

test('SMART uses two different models, stores real counts, and skips AI entirely for stale data',async t=>{
 const db=database(':memory:');t.after(()=>db.close());
 const requests=[];
 const c=createCouncil(db,{key:'0'.repeat(64),fetcher:async(_url,options)=>{
  requests.push(JSON.parse(options.body).model);
  return json({choices:[{message:{content:'Trend və həcm eyni istiqaməti göstərir.'}}],usage:{prompt_tokens:50,completion_tokens:10,cost:0}});
 }});
 c.setKey({provider:'openrouter',key:secret});
 c.saveModel(model('demo/first:free'));c.saveModel(model('demo/second:free'));
 const report=await c.counsel('SMART',context);
 assert.notEqual(report.notes[0].model,report.conclusion.model);
 assert.equal(report.decision.direction,'LONG');
 assert.equal(c.metrics().models.length,2);
 assert.equal(c.metrics().models[0].input,50);
 assert.equal(c.metrics().models[0].knownCost,0);
 const stale=await c.counsel('COUNCIL',{...context,market:{...market,fresh:false}});
 assert.equal(stale.decision.direction,'WAIT');
 assert.equal(stale.notes.length,7);
 assert.equal(requests.length,2);
});

test('DeepSeek, Mistral, NVIDIA and OpenAI are tested with catalogs only and require approval for completions',async t=>{
 const db=database(':memory:');t.after(()=>db.close());
 const requests=[];
 const c=createCouncil(db,{key:'0'.repeat(64),fetcher:async(url,options)=>{
   requests.push(url);
   assert.equal(options.headers.Authorization,'Bearer '+secret);
   assert.equal(options.method,undefined);
   return json({data:[{id:'demo/model',pricing:{prompt:'0.0001',completion:'0.0002'}}]});
 }});
 for(const name of ['deepseek','mistral','nvidia','openai']){
  c.setKey({provider:name,key:secret});
  assert.throws(()=>c.saveModel(model('demo/model',name)),/billing approval/);
  const check=await c.probe({provider:name});
  assert.equal(check.state,'verified');
  assert.equal(check.models[0].prompt,0.0001);
  assert.equal(c.config().keys[name],true);
 }
 assert.equal(requests.length,4);
 assert.equal(JSON.stringify(c.config()).includes(secret),false);
 await c.counsel('FAST',context);
 assert.equal(requests.length,4);
});

test('Key mutation accepts loopback only and Vercel rejects route variants before forwarding',async()=>{
 const headers={host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'};
 const req={get:name=>headers[name],socket:{remoteAddress:'127.0.0.1'}};
 assert.equal(localKeyRequest(req),true);
 headers['cf-ray']='tunnel';
 assert.equal(localKeyRequest(req),false);
 const res={code:0,setHeader(){},status(code){this.code=code;return this;},json(){return this;}};
 await gateway(()=>assert.fail('Secret was forwarded'))({method:'PUT',url:'/API/AI/KEY/',headers:{},body:{key:secret}},res);
 assert.equal(res.code,403);
});

test('Telegram sends reports and an ordinary question to the same AI API service',async()=>{
 const calls=[];
 const ui=createTelegramUi({settings:()=>({telegramLanguage:'az'}),symbol:value=>value?.toUpperCase()??'BTCUSDT',ai:{
  report:async (input)=>{calls.push(input);return {...input,decision:{direction:'WAIT'},notes:[],conclusion:{model:null,text:'<gözlə>'}};},
  chat:async (input)=>{calls.push(input);return {model:null,text:'<cavab>'};}
 }});
 assert.match((await ui.commands.council('ETHUSDT 1h')).html,/&lt;gözlə&gt;/);
 assert.match((await ui.plain('ethusdt nə edir?')).html,/&lt;cavab&gt;/);
 assert.equal(calls[0].mode,'COUNCIL');
 assert.equal(calls[0].timeframe,'1h');
 assert.equal(calls[1].symbol,'ETHUSDT');
});

test('Structured note accepts known symbol and indicator references, rejects fabricated prices and malformed JSON',async()=>{
 const {decodeNote}=await import('../server/ai-note.mjs');
 const ctx={symbol:'BTCUSDT',timeframe:'15m',structured:true};
 assert.equal(decodeNote('{"text":"BTCUSDT 15m EMA 200 follows momentum."}',ctx).status,'ok');
 assert.equal(decodeNote('{"text":"Buy at 999 USDT."}',ctx).status,'ungrounded_number');
 assert.equal(decodeNote('{"text":"unfinished',ctx).status,'invalid_json');
 assert.equal(decodeNote('{"text":"A note","target":999}',ctx).status,'invalid_schema');
});

test('Gemini probes its model endpoint without publishing the stored key',async t=>{
 const db=database(':memory:');t.after(()=>db.close());
 const c=createCouncil(db,{key:'0'.repeat(64),fetcher:async(url,opts)=>{
  assert.match(url,/generativelanguage\.googleapis\.com\/v1beta\/models/);
  assert.equal(opts.headers['x-goog-api-key'],secret);
  assert.equal(opts.headers.Authorization,undefined);
  return json({models:[{name:'models/gemini-test',inputTokenLimit:4096}]});
 }});
 c.setKey({provider:'gemini',key:secret});
 assert.throws(()=>c.saveModel(model('gemini-test','gemini')),/billing approval/);
 assert.deepEqual((await c.probe({provider:'gemini'})).models,[{id:'gemini-test',prompt:null,completion:null,context:4096}]);
 assert.equal(JSON.stringify(c.config()).includes(secret),false);
});

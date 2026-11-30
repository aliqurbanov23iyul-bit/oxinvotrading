import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseEnv} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {explain} from '../server/providers.mjs';

function readEnv(path) {return path&&existsSync(path)?parseEnv(readFileSync(path,'utf8')):{};}
const local=process.env.LOCALAPPDATA;
const config={...readEnv('.env'),...readEnv(local&&join(local,'OXINVO','telegram.env')),...process.env};
const token=config.TELEGRAM_BOT_TOKEN;
const [recipient]=String(config.TELEGRAM_ALLOWED_IDS??'').split(',').map(x=>x.trim()).filter(Boolean);
async function api(method,body={}) {
  let response;
  try {
    response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)
    });
  } catch {throw new Error('Telegram şəbəkəsi əlçatan deyil');}
  if(!response.ok)throw new Error('Telegram '+method+' HTTP '+response.status);
  const data=await response.json();
  if(!data.ok)throw new Error('Telegram '+method+' uğursuz oldu');
  return data.result;
}
try {
  assert.ok(/^\d{5,16}:[A-Za-z0-9_-]{20,100}$/.test(token??''),'Telegram tokeni qurulmayıb');
  assert.ok(/^[1-9]\d{0,15}$/.test(recipient??''),'Telegram allowlist qurulmayıb');
  const identity=await api('getMe');
  assert.ok(identity.is_bot&&identity.username);
  console.log('PASS Telegram getMe');
  let commands=[];
  for(let i=0;i<3;i++) {
    commands=await api('getMyCommands');
    if(['start','analyze','help','news','settings'].every(key=>commands.some(row=>row.command===key)))break;
    await delay(500);
  }
  assert.ok(['start','analyze','help','news','settings'].every(key=>commands.some(row=>row.command===key)),'Menyu hələ qeydiyyatdan keçməyib');
  console.log('PASS Telegram bot commands menu');
  const result=await api('sendMessage',{chat_id:recipient,parse_mode:'HTML',text:'<b>OXINVO · Çatdırılma sınağı</b>\nYeni Telegram menyusunu açmaq üçün /start yaz.'});
  assert.ok(result.message_id&&String(result.chat.id)===recipient);
  console.log('PASS real Telegram delivery to configured private account');
  const report=await explain('ollama',{direction:'WAIT',score:0,evidence:[{id:'adx',state:'oppose',weight:10,text:'Trend gücü zəifdir.'}]},config);
  console.log(report.explanationSource==='ollama'?'PASS local Ollama structured explanation':'Ollama unavailable; PASS rule-based fallback');
} catch(error) {
  console.error('FAIL Telegram verification:',error.message);
  process.exitCode=1;
}

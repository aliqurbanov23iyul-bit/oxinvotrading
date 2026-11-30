import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {database} from '../server/db.mjs';
import {telegram} from '../server/integrations.mjs';
import {assess} from '../server/analysis.mjs';
import {explain} from '../server/providers.mjs';
import {createTelegramUi, escapeHtml, telegramText, signalCard} from '../server/telegram-ui.mjs';

const now=1_800_000_000_000;
function candles(interval,end=now-500) {
  return Array.from({length:250},(_,i)=>{
    const close=100+i/10;
    return {time:end-(250-i)*interval,end:end-(249-i)*interval,open:close-.1,close,high:close+.3,low:close-.3,volume:i===249?140:100};
  });
}
test('Analysis contains separate timeframe ages, scoring evidence and invalidation',()=>{
  const fresh=assess(candles(900000),candles(3600000),'15m',{now,minimum:60,newsCount:2,sentiment:-.5});
  assert.equal(fresh.direction,'LONG');
  assert.equal(fresh.evidence.find(x=>x.id==='news').state,'oppose');
  assert.equal(fresh.score,fresh.evidence.filter(x=>x.state==='support').reduce((sum,x)=>sum+x.weight,0));
  assert.ok(fresh.invalidation.some(x=>x.kind==='stop'&&x.price===fresh.stop));
  assert.deepEqual(fresh.trends.map(row=>row.timeframe),['15m','1h']);
  const stale=assess(candles(900000),candles(3600000,now-7200000),'15m',{now});
  assert.equal(stale.direction,'WAIT');
  assert.equal(stale.trends[1].fresh,false);
});

test('Ollama may choose trusted evidence IDs only; malformed output falls back',async()=>{
  const result={direction:'LONG',score:80,evidence:[{id:'adx',state:'support',weight:10,text:'ADX trendi təsdiqləyir.'}]};
  for(const [body,expected] of [[{focus:['adx']},'ollama'],[{focus:['adx'],price:999999},'rules'],[{focus:['invented']},'rules']]){
    const answer=await explain('ollama',result,{OXINVO_OLLAMA_MODEL:'qwen2.5:3b'},{fetcher:async()=>Response.json({response:JSON.stringify(body)})});
    assert.equal(answer.providerNote,result.evidence[0].text);
    assert.equal(answer.explanationSource,expected);
    assert.equal(Object.hasOwn(answer,'direction'),false);
  }
});

test('Telegram escapes titles and dynamic symbols and keeps bounded HTML',async()=>{
  const result={symbol:'<ETH&>',direction:'LONG',timeframe:'15m',score:81,values:{price:100},entryZone:[98,101],stop:95,targets:[110,115,120],rr:2};
  const card=signalCard(result);
  assert.match(card.html,/&lt;ETH&amp;&gt;/);
  assert.match(card.html,/TP3.*120/);
  assert.equal(escapeHtml('<&"'), '&lt;&amp;&quot;');
  const oversized=telegramText({html:'<b>'+('&lt;'.repeat(5000))+'</b>'});
  assert.ok(oversized.length<=3900&&!oversized.includes('<'));
  const deps={settings:()=>({symbols:['BTCUSDT'],notifications:{signals:true},enabled:true}),update:()=>{},news:()=>[{title:'<Test>',url:'javascript:alert(1)',source:'<Source>'}]};
  const ui=createTelegramUi(deps);
  assert.equal(ui.commands.start().keyboard.flat().length,8);
  const news=ui.commands.news().html;
  assert.match(news,/&lt;Test&gt;/);
  assert.doesNotMatch(news,/javascript|<a /);
});

test('Bot commands and private callback polling acknowledge and edit only allowed chats',async t=>{
  const db=database(':memory:');
  const events=[];
  const token='123456789:'+randomBytes(24).toString('base64url');
  const message={chat:{id:500,type:'private'},from:{id:500},text:'/start',message_id:8};
  const cb={id:'allowed',from:{id:500},data:'settings',message};
  const batch=[
    {update_id:7,message:{...message,from:{id:501}}},
    {update_id:8,message},
    {update_id:9,callback_query:{...cb,id:'group',message:{...message,chat:{id:-5,type:'group'}}}},
    {update_id:10,callback_query:cb}
  ];
  let polled=false;
  let observed;
  const editSeen=new Promise(resolve=>{observed=resolve;});
  const bot=telegram(db,{TELEGRAM_BOT_TOKEN:token},()=>({telegramIds:['500']}),{
    start:()=>({html:'<b>Welcome</b>',keyboard:[[{text:'Settings',callback_data:'settings'}]]})
  },{
    callback:async()=>({html:'<b>Settings</b>'}),commandMenu:[{command:'start',description:'Welcome'}],
    fetcher:async(url,options)=>{
      const method=url.split('/').at(-1), body=JSON.parse(options.body);events.push({method,body});
      if(method==='getMe')return Response.json({ok:true,result:{username:'example_bot'}});
      if(method==='getUpdates'){const data=polled?[]:batch;polled=true;return Response.json({ok:true,result:data});}
      if(method==='answerCallbackQuery'||method==='setMyCommands')return Response.json({ok:true,result:true});
      if(method==='editMessageText')observed();
      return Response.json({ok:true,result:{message_id:8}});
    }
  });
  t.after(()=>{bot.stop();db.close();});
  bot.start();
  let timer;
  try {await Promise.race([editSeen,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Callback never edited')),1000);})]);}
  finally{clearTimeout(timer);}
  assert.equal(bot.state.status,'online');
  assert.equal((await bot.test()).username,'example_bot');
  assert.ok(events.some(x=>x.method==='setMyCommands'));
  assert.equal(events.filter(x=>x.method==='answerCallbackQuery').length,1);
  assert.equal(events.find(x=>x.method==='answerCallbackQuery').body.callback_query_id,'allowed');
  assert.equal(events.filter(x=>x.method==='sendMessage').length,1);
  assert.equal(events.find(x=>x.method==='sendMessage').body.parse_mode,'HTML');
  assert.equal(events.find(x=>x.method==='editMessageText').body.chat_id,'500');
  await bot.notify('signal:one','deterministic notice');
  await bot.notify('signal:one','duplicate blocked');
  assert.equal(events.filter(x=>x.method==='sendMessage').length,2);
  assert.equal(db.prepare('SELECT count(*) AS total FROM notifications').get().total,1);
});

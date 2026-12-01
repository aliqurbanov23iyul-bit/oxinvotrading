import test from 'node:test';
import assert from 'node:assert/strict';
import {database} from '../server/db.mjs';
import {createMarket} from '../server/market.mjs';
import {structureTools,returnCorrelation} from '../server/market-intelligence.mjs';
import {refreshNews} from '../server/integrations.mjs';
import {decodeNote,decodeIndicators} from '../server/ai-note.mjs';
import {statistics} from '../server/paper.mjs';

const sample=(time,close,volume=5)=>({time,open:close-.2,close,low:close-1,high:close+1,end:time+59,volume});

test('Structure uses closed candles, confirms pivots before breaks and preserves mapped volume',()=>{
  const closes=[12,13,15,13,12,11,10,12,13,16.5,18,17,16,14,13,8,7,8];
  const rows=closes.map((price,i)=>sample(i*60,price));
  rows[7]={...rows[7],open:13};
  const result=structureTools(rows,1100);
  assert.ok(result.breaks.some(b=>b.kind==='BOS'&&b.direction==='LONG'&&b.level===16));
  assert.ok(result.breaks.some(b=>b.kind==='CHOCH'&&b.direction==='SHORT'));
  assert.ok(result.orderBlocks.some(b=>b.direction==='LONG'&&b.confirmedAt>b.at));
  assert.ok(result.gaps.some(g=>g.direction==='SHORT'&&g.low<g.high));
  assert.equal(result.volumeProfile.bins.reduce((sum,b)=>sum+b.volume,0),rows.length*5);
  assert.deepEqual(structureTools([...rows,sample(1140,1000)],1100),result);
});

test('Liquidity zones require repeated confirmed swing prices',()=>{
  const rows=[10,11,14,11,10,9,11,14,11,10,9,10,11,14,11,10,9,10].map((price,i)=>sample(i*60,price));
  assert.ok(structureTools(rows,1100).liquidityZones.some(r=>r.side==='high'&&r.price===15&&r.touches>=2));
});

test('BTC correlation aligns timestamps and rejects constant returns',()=>{
  const rows=Array.from({length:24},(_,i)=>sample(i*60,100+i*i+Math.sin(i)));
  const reference=rows.map(r=>({...r,close:r.close*2}));
  const result=returnCorrelation(rows,reference);
  assert.ok(result.value>.999999);
  assert.equal(result.samples,23);
  assert.equal(returnCorrelation(rows,reference.map(r=>({...r,close:40}))),null);
  assert.equal(returnCorrelation(rows,reference.slice(0,5)),null);
});

test('Market reports exchange weight and obeys Retry-After without hopping hosts',async t=>{
  let requests=0;
  const market=createMarket(async()=>{
    requests++;
    return new Response('{}',{status:429,headers:{'retry-after':'75','x-mbx-used-weight-1m':'901'}});
  });
  t.after(()=>market.stop());
  await assert.rejects(market.get('ping'),/rate limit/);
  await assert.rejects(market.get('ticker/24hr'),/cooldown/);
  assert.equal(requests,1);
  assert.equal(market.state.usedWeight,901);
  assert.ok(market.state.retryAt-Date.now()>70000);
});

test('Futures long-short ratio matches the requested symbol and freshness window',async t=>{
  const at=Date.now(), calls=[];
  const market=createMarket(async url=>{
    calls.push(url);
    return Response.json([{symbol:'BTCUSDT',timestamp:at,longShortRatio:'1.42'}]);
  });
  t.after(()=>market.stop());
  assert.deepEqual(await market.longShortRatio('BTCUSDT'),{value:1.42,at,period:'15m'});
  assert.equal(await market.longShortRatio('ETHUSDT'),null);
  assert.ok(calls.every(url=>url.startsWith('https://fapi.binance.com/futures/data/globalLongShortAccountRatio?')));
});

test('RSS excerpts are bounded plain text and syndicated headlines deduplicate',async t=>{
  const db=database(':memory:');
  t.after(()=>db.close());
  const date=new Date().toUTCString();
  const fetcher=async url=>{
    const title=url.includes('coindesk')?'Bitcoin rally — market update':'Bitcoin rally: market update';
    const body='<rss><channel><item><title>'+title+'</title><link>https://example.org/'+(url.includes('coindesk')?'one':'two')+'</link>'+
      '<pubDate>'+date+'</pubDate><description><![CDATA[<p>Market update from the source.</p>]]></description></item></channel></rss>';
    return new Response(body);
  };
  const feeds=await refreshNews(db,['CoinDesk','Decrypt'],fetcher);
  assert.deepEqual(feeds,{CoinDesk:'online',Decrypt:'online'});
  const stored=db.prepare('SELECT data FROM news').all();
  assert.equal(stored.length,1);
  const item=JSON.parse(stored[0].data);
  assert.equal(item.excerpt,'Market update from the source.');
  assert.equal(item.reliability,'publisher');
  assert.equal(item.sentiment,1);
});

test('AI accepts fenced JSON and known indicators but rejects invented prices',()=>{
  const fence=String.fromCharCode(96).repeat(3);
  const result=decodeNote(fence+'json\n{"text":"EMA 21/50 and RSI 14 confirm the existing trend."}\n'+fence,{structured:true});
  assert.equal(result.status,'ok');
  assert.equal(decodeNote('{"text":"Target is 85000 USDT"}',{structured:true}).status,'ungrounded_number');
  assert.equal(decodeNote('{"text":"incomplete"',{structured:true}).status,'invalid_json');
});

test('Trade metrics report expectancy, planned reward to risk and closing outcomes',()=>{
  const trades=[
    {entry:100,stop:95,target:110,pnl:7,reason:'Take Profit Hit'},
    {entry:100,stop:105,target:90,pnl:-4,reason:'Stop Loss Hit'}
  ];
  const s=statistics(trades,[{equity:100},{equity:107},{equity:103}]);
  assert.equal(s.winRate,50);
  assert.equal(s.profitFactor,1.75);
  assert.equal(s.expectancy,1.5);
  assert.equal(s.averagePlannedRR,2);
  assert.deepEqual(s.outcomes,{takeProfit:1,stopLoss:1,other:0});
  assert.equal(statistics([],[]).expectancy,null);
});

test('Structured inference rejects valid JSON that misrepresents closed-candle indicators',()=>{
  const facts={emaFast:20,emaSlow:19,rsi:51,macdHistogram:-3};
  assert.equal(decodeIndicators('{"ema":"bullish","rsi":"neutral","macd":"bearish"}',facts,'en').status,'ok');
  assert.equal(decodeIndicators('{"ema":"bullish","rsi":"neutral","macd":"neutral"}',facts).status,'indicator_mismatch');
  assert.equal(decodeIndicators('{"ema":"bullish","rsi":"neutral","macd":"bearish","trade":"buy"}',facts).status,'invalid_schema');
});

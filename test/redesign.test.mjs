import test from 'node:test';
import assert from 'node:assert/strict';
import {createMarket} from '../server/market.mjs';
import {featuredBases,featuredPairs,marketQuery} from '../server/universe.mjs';
import {marketSelection} from '../server/validation.mjs';
import {gateway} from '../api/gateway.js';

const reply=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
const symbols=featuredBases.map(asset=>asset+'USDT');
const exchange=symbol=>({symbol,quoteAsset:'USDT',status:'TRADING',isSpotTradingAllowed:true});

test('Active spot catalog supports featured markets, dynamic replacement and a validated watchlist',async t=>{
 const active=[...symbols.slice(1),...Array.from({length:10},(_,i)=>'EXTRA'+i+'USDT')];
 const market=createMarket(async address=>{
  const path=new URL(address);
  if(path.pathname.endsWith('/exchangeInfo'))return reply({symbols:[...active.map(exchange),{...exchange('BTCUSDT'),status:'BREAK'},{...exchange('WETHUSDT'),quoteAsset:'ETH'},{...exchange('FUTURESUSDT'),isSpotTradingAllowed:false}]});
  if(path.pathname.endsWith('/ticker/24hr'))return reply(JSON.parse(path.searchParams.get('symbols')).map(symbol=>({symbol,lastPrice:'5',priceChangePercent:'2',quoteVolume:'20',closeTime:1234})));
  assert.fail(path.pathname);
 });
 t.after(()=>market.stop());
 const data=await market.overview();
 assert.ok(data.rows.length>=36);
 assert.ok(data.rows.every(row=>active.includes(row.symbol)&&row.volume===20));
 assert.deepEqual((await market.overview(['BTCUSDT','EXTRA8USDT'])).rows.map(row=>row.symbol),['EXTRA8USDT']);
 assert.equal(featuredPairs(active.slice(0,5)).length,5);
});

test('Market selection accepts only the symbol and timeframe values from a forwarded request',()=>{
 assert.deepEqual(marketSelection.parse(marketQuery({symbol:'BTCUSDT',timeframe:'15m',path:'market/chart'})),{symbol:'BTCUSDT',timeframe:'15m'});
 assert.equal(marketSelection.safeParse(marketQuery({symbol:['BTCUSDT','ETHUSDT'],timeframe:'15m'})).success,false);
 assert.equal(marketSelection.safeParse(marketQuery({symbol:'BTCUSDT',timeframe:'2m'})).success,false);
});

test('Gateway recovers market values from Vercel query and excludes route metadata',async()=>{
 const forward=gateway(async url=>{
  assert.equal(url.href,'https://api.oxinvo.com/api/market/chart?symbol=BTCUSDT&timeframe=15m');
  return reply({candles:[]});
 });
 const res={code:0,setHeader(){},status(code){this.code=code;return this;},send(){return this;},json(){return this;}};
 await forward({method:'GET',url:'/api/gateway?path=market%2Fchart',query:{__oxinvo_route:'market/chart',symbol:'BTCUSDT',timeframe:'15m'},headers:{}},res);
 assert.equal(res.code,200);
});

test('Gateway uses the configured Windows API origin and rejects unexpected upstreams', async () => {
 const request={method:'GET',url:'/api/health',headers:{}};
 const response=()=>({code:0,setHeader(){},status(code){this.code=code;return this;},send(){return this;},json(){return this;}});
 const allowed=response();
 await gateway(async url=>{
  assert.equal(url.href,'https://api.oxinvo.com/api/health');
  return reply({status:'online'});
 },{upstream:'https://api.oxinvo.com/'})(request,allowed);
 assert.equal(allowed.code,200);

 let upstreamCalls=0;
 for(const upstream of ['', 'http://api.oxinvo.com','https://example.com','https://api.oxinvo.com/api/']){
  const denied=response();
  await gateway(async()=>{upstreamCalls++;return reply({status:'online'});},{upstream})(request,denied);
  assert.equal(denied.code,503);
 }
 assert.equal(upstreamCalls,0);
});

test('Preview forwards health reads and blocks production backend writes', async () => {
 const response=()=>({code:0,setHeader(){},status(code){this.code=code;return this;},send(){return this;},json(){return this;}});
 const calls=[];
 const handle=gateway(async url=>{
  calls.push(url.pathname);
  return reply({status:'online'});
 },{preview:true,upstream:'https://api.oxinvo.com'});
 const health=response();
 await handle({method:'GET',url:'/api/health',headers:{}},health);
 assert.equal(health.code,200);
 for(const url of ['/api/auth/login','/api/paper/start','/api/ai/reports']){
  const write=response();
  await handle({method:'POST',url,headers:{'content-type':'application/json'},body:{}},write);
  assert.equal(write.code,403);
 }
 assert.deepEqual(calls,['/api/health']);
});

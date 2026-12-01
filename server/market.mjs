import {featuredPairs} from './universe.mjs';
const rest = ['https://data-api.binance.vision','https://api.binance.com'];
const frames = {'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000};
export { frames };
export const validSymbol = symbol => typeof symbol === 'string' && /^[A-Z0-9]{2,16}USDT$/.test(symbol);
export const defaults = ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT'];
const positive = n => Number.isFinite(n) && n > 0;

export function createMarket(fetcher=fetch) {
  const state = { rest:'waiting', socket:'waiting', last:null, error:null, usedWeight:null, weightAt:null, retryAt:null };
  const cache = new Map(), quotes = new Map(), active = new Map();
  let blocked = 0, socket, retry, heartbeat, failures = 0, stopped = false, preferred = 0;
  async function get(path, seconds = 15) {
    const entry = cache.get(path);
    if (entry?.expires > Date.now()) return entry.data;
    if (active.has(path)) return active.get(path);
    if (blocked > Date.now()) throw new Error('Binance rate limit cooldown');
    const request = (async () => {
      for (const index of [preferred,1-preferred]) {
        try {
          const response = await fetcher(rest[index] + '/api/v3/' + path,{signal:AbortSignal.timeout(7500)});
          const used=response.headers.get('x-mbx-used-weight-1m');
          if(used!==null&&/^\d+$/.test(used)){state.usedWeight=Number(used);state.weightAt=Date.now();}
          if ([418,429].includes(response.status)) {
            blocked = Date.now() + Math.max(60, Number(response.headers.get('retry-after')) || 0)*1000;
            state.retryAt=blocked;
            throw new Error('Binance rate limit HTTP ' + response.status);
          }
          if (!response.ok) throw new Error('Binance HTTP ' + response.status);
          const data = await response.json();
          preferred=index;
          Object.assign(state,{rest:'online',last:Date.now(),error:null,retryAt:null});
          if(cache.size>=500) cache.delete(cache.keys().next().value);
          cache.set(path,{data,expires:Date.now()+seconds*1000});
          return data;
        } catch(error) {
          Object.assign(state,{rest:'unavailable',error:error.cause?.code || error.message});
          if(blocked > Date.now()) break;
        }
      }
      throw new Error('Binance unavailable (' + state.error + ')');
    })();
    active.set(path,request);
    try {return await request;} finally {active.delete(path);}
  }
  const quote = async symbol => {
    const live = quotes.get(symbol);
    if (live && Date.now()-live.time<15000) return live;
    const data = await get('ticker/24hr?symbol='+symbol,5);
    if(data.symbol!==symbol || !positive(+data.lastPrice) || !Number.isFinite(+data.priceChangePercent) || !Number.isFinite(+data.quoteVolume)) throw new Error('Invalid Binance ticker');
    return {symbol, price:+data.lastPrice, change:+data.priceChangePercent, volume:+data.quoteVolume, time:Date.now()};
  };
  async function candles(symbol, timeframe, options={}) {
    if (!validSymbol(symbol) || !Object.hasOwn(frames,timeframe)) throw new Error('Invalid market or timeframe');
    const query = new URLSearchParams({symbol,interval:timeframe,limit:String(options.limit||250)});
    if (options.start !== undefined) query.set('startTime',String(options.start));
    if (options.end !== undefined) query.set('endTime',String(options.end));
    const rows = await get('klines?'+query,15);
    if (!Array.isArray(rows)) throw new Error('Invalid Binance candles');
    return rows.map(row => {
      const [time,open,high,low,close,volume,end] = row.map(Number);
      if (![time,open,high,low,close,volume,end].every(Number.isFinite) || ![open,high,low,close].every(positive) || high < Math.max(open,close) || low > Math.min(open,close) || volume < 0) throw new Error('Invalid OHLCV values');
      return {time,open,high,low,close,volume,end};
    }).filter(row=>row.end<Date.now()).sort((a,b)=>a.time-b.time);
  }
  async function overview(watched=null) {
    const active=await pairs();
    const symbols=watched?active.filter(symbol=>watched.includes(symbol)):featuredPairs(active);
    if(!symbols.length)return {active,rows:[]};
    const params=new URLSearchParams({symbols:JSON.stringify(symbols)});
    const data=await get('ticker/24hr?'+params,12);
    if(!Array.isArray(data))throw Error('Invalid Binance ticker array');
    const seen=new Map(data.map(row=>[row.symbol,row]));
    return {active,rows:symbols.map(symbol=>{
      const row=seen.get(symbol), live=quotes.get(symbol);
      if(live&&Date.now()-live.time<15000)return live;
      if(!row||!positive(+row.lastPrice)||!Number.isFinite(+row.priceChangePercent)||!Number.isFinite(+row.quoteVolume))return {symbol};
      return {symbol,price:+row.lastPrice,change:+row.priceChangePercent,volume:+row.quoteVolume,time:Number.isFinite(row.closeTime)?row.closeTime:null};
    })};
  }
  async function pairs() {
    const data=await get('exchangeInfo?permissions=SPOT',900);
    if(!Array.isArray(data.symbols))throw Error('Invalid Binance exchangeInfo');
    return data.symbols.filter(x=>x.quoteAsset==='USDT'&&validSymbol(x.symbol)&&x.status==='TRADING'&&x.isSpotTradingAllowed).map(x=>x.symbol);
  }
  function connect() {
    if(stopped) return;
    state.socket='connecting';
    socket = new WebSocket((failures%2 ? 'wss://stream.binance.com:9443' : 'wss://data-stream.binance.vision')+'/ws/!miniTicker@arr');
    socket.onmessage = event => {
      try {
        const rows = JSON.parse(event.data);
        for(const row of rows) {
          const {s:symbol,c:price,o:open,q:volume,E:time}=row;
          if(validSymbol(symbol) && positive(+price) && positive(+open) && Number.isFinite(+volume) && Number.isFinite(time) && Date.now()-time<15000) {
            quotes.set(symbol,{symbol,price:+price,change:(price/open-1)*100,volume:+volume,time});
            state.socket='online';
            state.socketLast=Date.now();
            failures=0;
          }
        }
      } catch {state.socket='invalid data';}
    };
    socket.onerror = () => {state.socket='unavailable';};
    socket.onclose = () => {
      clearInterval(heartbeat);
      state.socket='unavailable';
      if(!stopped) retry=setTimeout(connect,Math.min(60000,1000*2**Math.min(++failures,6)));
    };
    const started=Date.now();
    heartbeat=setInterval(()=>{if(Date.now()-Math.max(started,state.socketLast||0)>60000) socket.close();},10000);
  }
  return {
    state, get, quote, candles, connect, overview,
    stop(){stopped=true; clearTimeout(retry); clearInterval(heartbeat); socket?.close();},
    pairs,
    async longShortRatio(symbol){
      if(!validSymbol(symbol))return null;
      try{
        const res=await fetcher('https://fapi.binance.com/futures/data/globalLongShortAccountRatio?'+new URLSearchParams({symbol,period:'15m',limit:'1'}),{signal:AbortSignal.timeout(4000)});
        if(!res.ok)return null;
        const row=(await res.json())?.[0], value=Number(row?.longShortRatio), at=row?.timestamp;
        return row?.symbol===symbol&&positive(value)&&Number.isFinite(at)&&at<=Date.now()+5000&&Date.now()-at<45*60000?{value,at,period:'15m'}:null;
      }catch{return null;}
    },
    depth:symbol=>get('depth?symbol='+symbol+'&limit=10',5),
    async derivatives(symbol) {
      const ask=async(path,key)=>{
        try {
          const reply=await fetcher('https://fapi.binance.com/fapi/v1/'+path+'?symbol='+symbol,{signal:AbortSignal.timeout(4000)});
          if(!reply.ok) return null;
          const data=await reply.json(), value=Number(data[key]);
          return data.symbol===symbol&&data[key]!==null&&Number.isFinite(value)?value:null;
        } catch {return null;}
      };
      const [funding,openInterest]=await Promise.all([ask('premiumIndex','lastFundingRate'),ask('openInterest','openInterest')]);
      return {funding,openInterest};
    },
    async history(symbol,timeframe,start,end) {
      const interval=frames[timeframe];
      if (!interval || !Number.isFinite(start) || !Number.isFinite(end) || end<=start || end-start>interval*10000) throw new Error('Select a range of at most 10,000 candles');
      const rows=[];
      for (let cursor=start;cursor<end;) {
        const batch=await candles(symbol,timeframe,{start:cursor,end,limit:1000});
        rows.push(...batch);
        if (batch.length<1000) break;
        cursor=batch.at(-1).time+interval;
      }
      return rows;
    }
  };
}

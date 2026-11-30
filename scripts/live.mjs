const results=await Promise.all([
  fetch('https://data-api.binance.vision/api/v3/ticker/price?symbol=BTCUSDT',{signal:AbortSignal.timeout(8000)}).then(async r=>{
    if(!r.ok)throw new Error('HTTP '+r.status);const value=await r.json();if(value.symbol!=='BTCUSDT'||!(+value.price>0)) throw new Error('Invalid ticker');return 'PASS HTTP '+r.status;
  }).catch(error=>'FAIL '+(error.cause?.code||error.message)),
  new Promise(resolve=>{
    const socket=new WebSocket('wss://data-stream.binance.vision/ws/btcusdt@miniTicker');
    const timer=setTimeout(()=>{socket.close();resolve('FAIL timeout');},10000);
    socket.onmessage=e=>{const row=JSON.parse(e.data);if(row.s==='BTCUSDT'&&+row.c>0){clearTimeout(timer);socket.close();resolve('PASS live miniTicker');}};
    socket.onerror=e=>{clearTimeout(timer);socket.close();resolve('FAIL '+(e.message||'socket connection error'));};
  }),
  fetch('https://api.telegram.org',{signal:AbortSignal.timeout(8000)}).then(r=>'Reachable HTTP '+r.status).catch(e=>'FAIL '+(e.cause?.code||e.message))
]);
for(const [index,name] of ['Binance REST','Binance WebSocket','Telegram network'].entries())console.log(name+': '+results[index]);
if(results.some(x=>x.startsWith('FAIL')))process.exitCode=1;

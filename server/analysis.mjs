import { frames } from './market.mjs';

export const mean = values => values.reduce((a,b)=>a+b,0)/values.length;
const tail = (values,n) => values.slice(-n);
const last = values => values.at(-1);
export function smooth(values, period, alpha = 2/(period+1)) {
  if(values.length<period) return [];
  const out=[mean(values.slice(0,period))];
  for(const value of values.slice(period)) out.push(last(out)+(value-last(out))*alpha);
  return out;
}
export const ema = (values,period) => last(smooth(values,period));
const wilder = (values,period) => smooth(values,period,1/period);
export function rsi(values) {
  const deltas=values.slice(1).map((value,i)=>value-values[i]);
  const gains=wilder(deltas.map(value=>Math.max(value,0)),14);
  const losses=wilder(deltas.map(value=>Math.max(-value,0)),14);
  return gains.map((gain,i)=>losses[i] ? 100-100/(1+gain/losses[i]) : gain ? 100 : 50);
}

export function indicators(candles) {
  if(candles.length<200) return null;
  const closes=candles.map(c=>c.close);
  const price=last(closes);
  const ets=Object.fromEntries([9,21,50,200].map(p=>[p,ema(closes,p)]));
  const macdFast=smooth(closes,12);
  const macdSeries=smooth(closes,26).map((value,i)=>macdFast[i+14]-value);
  const momentum=last(macdSeries)-ema(macdSeries,9);
  const recent=tail(closes,20);
  const sma=mean(recent);
  const dev=Math.sqrt(mean(recent.map(x=>(x-sma)**2)));
  const changes=candles.slice(1).map((row,i)=>{
    const up=row.high-candles[i].high, down=candles[i].low-row.low;
    return {tr:Math.max(row.high-row.low,Math.abs(row.high-candles[i].close),Math.abs(row.low-candles[i].close)),
      plus:up>down&&up>0?up:0,minus:down>up&&down>0?down:0};
  });
  const trs=wilder(changes.map(x=>x.tr),14);
  const plus=wilder(changes.map(x=>x.plus),14), minus=wilder(changes.map(x=>x.minus),14);
  const adx=last(wilder(trs.map((_,i)=>plus[i]+minus[i]?100*Math.abs(plus[i]-minus[i])/(plus[i]+minus[i]):0),14));
  const relative=rsi(closes), rsiWindow=tail(relative,14);
  const range=Math.max(...rsiWindow)-Math.min(...rsiWindow);
  const swings=tail(candles.slice(0,-1),30);
  const prior=swings.slice(0,15), newer=swings.slice(15);
  const low=rows=>Math.min(...rows.map(row=>row.low)), high=rows=>Math.max(...rows.map(row=>row.high));
  const structure=high(newer)>high(prior)&&low(newer)>low(prior)?'up':high(newer)<high(prior)&&low(newer)<low(prior)?'down':'range';
  const session=candles.filter(c=>Math.floor(c.time/86400000)===Math.floor(last(candles).time/86400000));
  const totalVolume=session.reduce((sum,c)=>sum+c.volume,0);
  const baseline=mean(tail(candles.slice(0,-1),20).map(c=>c.volume));
  return {price,ema:ets, rsi:last(relative),macd:last(macdSeries), macdSignal:ema(macdSeries,9),momentum,
    sma,bollinger:[sma-2*dev,sma+2*dev],atr:last(trs),adx,
    vwap:totalVolume?session.reduce((sum,c)=>sum+(c.high+c.low+c.close)*c.volume/3,0)/totalVolume:null,
    stochasticRsi:range?100*(last(relative)-Math.min(...rsiWindow))/range:50,
    volumeRatio:baseline?last(candles).volume/baseline:null,support:low(swings),resistance:high(swings),structure,
    trend:ets[21]>ets[50]&&price>ets[200]?'up':ets[21]<ets[50]&&price<ets[200]?'down':'range',
    volatility:last(trs)/price*100};
}

export const higherFrame = timeframe => ({'1m':'5m','5m':'15m','15m':'1h','30m':'1h','1h':'4h','4h':'1d','1d':'1d'})[timeframe];

export function assess(candles, confirmation, timeframe, {now=Date.now(),minimum=70,sentiment=0,newsCount=0}={}) {
  const local=candles.filter(c=>c.end<now), higher=confirmation.filter(c=>c.end<now);
  const values=indicators(local), confirm=indicators(higher);
  const makeFrame=(name,rows,data)=>{
    const closedAt=last(rows)?.end??null;
    return {timeframe:name,trend:data?.trend??null,structure:data?.structure??null,closedAt,ageMs:closedAt===null?null:now-closedAt,
      fresh:closedAt!==null&&now-closedAt<frames[name]*2&&Boolean(data)};
  };
  const trends=[makeFrame(timeframe,local,values),makeFrame(higherFrame(timeframe),higher,confirm)];
  const fresh=trends.every(row=>row.fresh);
  const base={timeframe,fresh,at:now,dataAt:trends[0].closedAt,trends,values,news:{score:sentiment,count:newsCount}};
  if(!fresh) return {...base,direction:'WAIT',score:0,reasons:['Məlumat köhnədir və ya bağlanmış şamlar kifayət etmir.'],evidence:[],invalidation:[]};
  const sign=values.trend==='up'?1:values.trend==='down'?-1:0;
  const trend=sign===1?'up':'down';
  const tests=[
    ['ema',sign!==0,25,'EMA trend istiqamətini təsdiqləyir.','EMA sıralaması aydın istiqamət göstərmir.'],
    ['higher',sign!==0&&confirm.trend===trend,20,'Yuxarı interval əsas trendi təsdiqləyir.','Yuxarı interval əsas istiqaməti təsdiqləmir.'],
    ['adx',values.adx>=20,10,'ADX trend gücünü təsdiqləyir.','ADX üzrə trend zəifdir.'],
    ['macd',sign*values.momentum>0,10,'MACD momentumu istiqamətlə üst-üstə düşür.','MACD momentumu istiqaməti dəstəkləmir.'],
    ['rsi',sign===1?values.rsi>=50&&values.rsi<=72:values.rsi<=50&&values.rsi>=28,10,'RSI istiqamətə uyğun diapazondadır.','RSI təsdiqi zəifdir və ya göstərici ifrat zonadadır.'],
    ['volume',values.volumeRatio>=1.05,8,'Həcm son şamların ortalamasından yüksəkdir.','Həcm hərəkəti təsdiqləmir.'],
    ['structure',values.structure===trend,7,'Maksimum və minimumlar trend istiqamətində dəyişir.','Bazar strukturu əsas istiqaməti təsdiqləmir.'],
    ['atr',values.volatility>0&&values.volatility<6,5,'ATR üzrə volatillik bal həddi daxilindədir.','ATR üzrə volatillik bal həddindən kənardadır.'],
    ['news',sign*sentiment>0,5,'Son xəbərlərin başlıq əhvalı istiqaməti dəstəkləyir.','Son xəbərlərin başlıq əhvalı istiqamətin əleyhinədir.']
  ];
  const evidence=tests.map(([id,ok,weight,yes,no])=>{
    const neutral=id==='news'&&!ok&&sign*sentiment===0;
    return {id,weight,state:ok?'support':neutral?'neutral':'oppose',
      text:ok?yes:neutral?(newsCount?'Xəbər başlıqlarında aydın istiqamət yoxdur.':'Son 24 saatda uyğun xəbər başlığı tapılmadı.'):no};
  });
  const score=evidence.reduce((sum,item)=>sum+(item.state==='support'?item.weight:0),0);
  const entry=values.price, risk=values.atr*1.6;
  const direction=sign&&risk>0&&tests[1][1]&&score>=minimum?sign===1?'LONG':'SHORT':'WAIT';
  const stop=entry-sign*risk;
  return {...base,direction,score,expires:now+frames[timeframe]*4,entry,
    entryZone:[entry-risk*.15,entry+risk*.15],stop,targets:[2,3,4].map(n=>entry+sign*risk*n),rr:2,
    risk:values.volatility>3?'high':values.volatility>1?'medium':'low',
    reasons:evidence.filter(item=>item.state==='support').map(item=>item.text),evidence,
    invalidation:direction==='WAIT'?[{kind:'confirmation',minimum}]:[{kind:'stop',price:stop},{kind:'expiry'},{kind:'trend'},{kind:'stale'}]};
}

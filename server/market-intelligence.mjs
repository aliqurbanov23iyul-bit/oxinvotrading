const mean = values => values.reduce((total, value) => total + value, 0) / values.length;

function pivot(rows, i, field, compare) {
  return compare(rows[i][field], rows[i-2][field]) && compare(rows[i][field], rows[i-1][field]) &&
    compare(rows[i][field], rows[i+1][field]) && compare(rows[i][field], rows[i+2][field]);
}

export function structureTools(candles, now=Date.now()) {
  const rows=candles.filter(row=>row.end<now).slice(-120);
  if(rows.length<12)return null;
  const swings={high:[],low:[]}, gaps=[], breaks=[], blocks=[];
  let bias=null, brokenHigh=null, brokenLow=null;
  for(let i=2;i<rows.length;i++){
    const row=rows[i], first=rows[i-2], before=rows[i-1];
    const center=i-2;
    if(center>=2){
      if(pivot(rows,center,'high',(a,b)=>a>b))swings.high.push({price:rows[center].high,at:rows[center].time,index:center});
      if(pivot(rows,center,'low',(a,b)=>a<b))swings.low.push({price:rows[center].low,at:rows[center].time,index:center});
    }
    for(const gap of gaps)if(!gap.filledAt&&row.low<=gap.low&&gap.direction==='LONG')gap.filledAt=row.end;
    for(const gap of gaps)if(!gap.filledAt&&row.high>=gap.high&&gap.direction==='SHORT')gap.filledAt=row.end;
    if(row.low>first.high)gaps.push({direction:'LONG',low:first.high,high:row.low,at:row.end});
    if(row.high<first.low)gaps.push({direction:'SHORT',low:row.high,high:first.low,at:row.end});
    const high=swings.high.at(-1), low=swings.low.at(-1);
    const up=high&&high.at!==brokenHigh&&before.close<=high.price&&row.close>high.price;
    const down=low&&low.at!==brokenLow&&before.close>=low.price&&row.close<low.price;
    if(!up&&!down)continue;
    const direction=up?'LONG':'SHORT', level=up?high:low;
    if(up)brokenHigh=high.at;
    else brokenLow=low.at;
    breaks.push({kind:bias&&bias!==direction?'CHOCH':'BOS',direction,level:level.price,at:row.end});
    bias=direction;
    const lastOpposite=rows.slice(Math.max(level.index,i-10),i).findLast(c=>up?c.close<c.open:c.close>c.open);
    if(lastOpposite)blocks.push({direction,low:lastOpposite.low,high:lastOpposite.high,at:lastOpposite.time,confirmedAt:row.end});
  }
  const last=rows.at(-1), ranges=swings.high.concat(swings.low).slice(-30);
  const tolerance=mean(rows.slice(-14).map(r=>r.high-r.low))*.18;
  const liquidity=[];
  for(const side of ['high','low']){
    const groups=[];
    for(const {price} of swings[side].slice(-12)){
      const match=groups.find(g=>Math.abs(g.price-price)<=tolerance);
      if(match){match.price=(match.price*match.touches+price)/(match.touches+1);match.touches++;}
      else groups.push({side,price,touches:1});
    }
    liquidity.push(...groups.filter(g=>g.touches>=2));
  }
  const lo=Math.min(...rows.map(r=>r.low)), hi=Math.max(...rows.map(r=>r.high));
  const width=(hi-lo)/16;
  const bins=width>0?Array.from({length:16},(_,i)=>({from:lo+i*width,to:lo+(i+1)*width,volume:0})):[];
  for(const row of rows){
    if(!bins.length)break;
    const offset=Math.floor(((row.high+row.low+row.close)/3-lo)/width);
    bins[Math.max(0,Math.min(bins.length-1,offset))].volume+=row.volume;
  }
  const peak=bins.reduce((best,row)=>!best||row.volume>best.volume?row:best,null);
  return {asOf:last.end,bias,breaks:breaks.slice(-8),gaps:gaps.filter(g=>!g.filledAt).slice(-8),
    orderBlocks:blocks.slice(-5),liquidityZones:liquidity.slice(-10),swingCount:ranges.length,
    volumeProfile:{method:'candle-typical-price-proxy',bins,pointOfControl:peak?(peak.from+peak.to)/2:null}};
}

export function returnCorrelation(left,right,limit=61) {
  const quotes=new Map(right.map(row=>[row.time,row.close]));
  const pairs=left.filter(row=>quotes.has(row.time)).slice(-limit);
  if(pairs.length<12)return null;
  const x=[],y=[];
  for(let i=1;i<pairs.length;i++){
    const prev=pairs[i-1], next=pairs[i];
    if(i>1&&next.time-prev.time!==prev.time-pairs[i-2].time)continue;
    x.push(Math.log(next.close/prev.close));
    y.push(Math.log(quotes.get(next.time)/quotes.get(prev.time)));
  }
  if(x.length<11||!x.concat(y).every(Number.isFinite))return null;
  const mx=mean(x), my=mean(y);
  let cov=0, vx=0, vy=0;
  for(let i=0;i<x.length;i++){
    const a=x[i]-mx, b=y[i]-my;
    cov+=a*b;vx+=a*a;vy+=b*b;
  }
  return vx>0&&vy>0?{value:Math.max(-1,Math.min(1,cov/Math.sqrt(vx*vy))),samples:x.length}:null;
}

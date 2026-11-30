import React,{useState} from 'react';
import {Maximize2,Minimize2} from 'lucide-react';
let csrf='';
export class ApiError extends Error {constructor(message:string,public status:number){super(message);}}
export async function api(path:string,method='GET',data?:unknown) {
  const r=await fetch('/api'+path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:data===undefined?undefined:JSON.stringify(data)});
  const payload=await r.json().catch(()=>({error:'Invalid response'}));
  if(!r.ok) throw new ApiError(payload.error||'HTTP '+r.status,r.status);
  if(payload.csrf) csrf=payload.csrf;
  return payload;
}
export const frames=['1m','5m','15m','30m','1h','4h','1d'];
export const fmt=(n:any,digits=2)=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString(undefined,{maximumFractionDigits:digits}):'—';
export const price=(n:any)=>fmt(n,8);
export const date=(n:number)=>n?new Date(n).toLocaleString():'—';
export const color=(n:number)=>n<0?'neg':'pos';
export function Card({title,children,action=null}:{title:React.ReactNode;children:React.ReactNode;action?:React.ReactNode}){return <section className="card"><header><h2>{title}</h2>{action}</header>{children}</section>;}
export function Field({label,children}){return <label><span>{label}</span>{children}</label>;}
export function Table({columns,rows,empty='—'}){return <div className="table"><table><thead><tr>{columns.map((c,i)=><th key={i}>{c}</th>)}</tr></thead><tbody>{rows.length?rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v??'—'}</td>)}</tr>):<tr><td colSpan={columns.length} className="empty">{empty}</td></tr>}</tbody></table></div>;}
export function Stat({label,value,sub='',tone=''}){return <article className="stat"><span>{label}</span><strong className={tone}>{value}</strong><small>{sub}</small></article>;}
export function Badge({value}){return <span className={'badge '+(['online','ok','LONG'].includes(value)?'pos':['offline','unavailable','SHORT'].includes(value)?'neg':'')}>{value||'—'}</span>;}
export function Chart({rows,candles=false,signals=[]}:{rows:any[];candles?:boolean;signals?:any[]}) {
  const [count,setCount]=useState(80),[offset,setOffset]=useState(0),[cross,setCross]=useState<number|null>(null),[ema,setEma]=useState(true),[volume,setVolume]=useState(true),[full,setFull]=useState(false);
  if(!rows?.length)return <div className="empty">—</div>;
  const end=Math.max(Math.min(count,rows.length),rows.length-offset);
  const data=candles?rows.slice(Math.max(0,end-count),end):rows.slice(-900);
  const w=900,h=296,pad=36,bottom=candles&&volume?225:260;
  const stops=candles&&ema&&signals.length?[signals[0].entry,signals[0].stop,...signals[0].targets].filter(x=>x>0):[];
  const lows=data.map(r=>candles?r.low:r.equity),highs=data.map(r=>candles?r.high:r.equity);
  if(candles&&ema){const lookback=rows.slice(Math.max(0,end-count-30),Math.max(0,end-count));if(lookback.length)stops.push(Math.min(...lookback.map(r=>r.low)),Math.max(...lookback.map(r=>r.high)));}
  const lo=Math.min(...lows,...stops),hi=Math.max(...highs,...stops),spread=hi-lo||Math.max(1,hi*.01);
  const x=i=>pad+i*(w-2*pad)/Math.max(1,data.length-1),y=v=>15+(hi+spread*.04-v)/(spread*1.08)*(bottom-18);
  const vols=Math.max(1,...data.map(r=>r.volume||0)),candleWidth=Math.max(1,Math.min(12,560/data.length)),selected=data[cross??data.length-1];
  const smooth=candles&&ema?[9,21,50,200].map(p=>{let average=0;return rows.map((r,i)=>average=i?average+(r.close-average)*2/(p+1):r.close).slice(Math.max(0,end-count),end);}):[];
  const equity=data.map((r,i)=>x(i)+','+y(r.equity)).join(' ');
  return <div className={'chart '+(full?'full':'')}><div className="row chart-tools"><span>{candles&&selected?'O '+price(selected.open)+' · H '+price(selected.high)+' · L '+price(selected.low)+' · C '+price(selected.close):fmt(selected?.equity)+' USDT'}</span>{candles&&<><button onClick={()=>setEma(!ema)} aria-pressed={ema}>EMA / Levels</button><button onClick={()=>setVolume(!volume)} aria-pressed={volume}>VOL</button><button aria-label="Zoom in" onClick={()=>setCount(n=>Math.max(15,n-15))}>+</button><button aria-label="Zoom out" onClick={()=>setCount(n=>Math.min(rows.length,n+15))}>−</button><button aria-label="Older candles" onClick={()=>setOffset(n=>Math.min(Math.max(0,rows.length-count),n+10))}>‹</button><button aria-label="Newer candles" onClick={()=>setOffset(n=>Math.max(0,n-10))}>›</button></>}<button aria-label="Toggle fullscreen" onClick={()=>setFull(!full)}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button></div><svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={candles?'Candlestick chart':'Equity curve'} onMouseLeave={()=>setCross(null)} onMouseMove={e=>{const r=e.currentTarget.getBoundingClientRect();setCross(Math.max(0,Math.min(data.length-1,Math.round(((e.clientX-r.left)/r.width*w-pad)*(data.length-1)/(w-2*pad)))));}}>
    {[0,1,2,3,4,5].map(i=>{const n=lo+i*spread/5;return <g key={i}><line className="gridline" x1={pad} x2={w-pad} y1={y(n)} y2={y(n)}/><text x={w-pad+3} y={y(n)+4}>{fmt(n,3)}</text></g>;})}
    {candles?data.map((r,i)=>{const c=r.close>=r.open?'#31d9a2':'#f57c92';return <g key={r.time}><line x1={x(i)} x2={x(i)} y1={y(r.low)} y2={y(r.high)} stroke={c}/><rect x={x(i)-candleWidth/2} y={Math.min(y(r.open),y(r.close))} height={Math.max(1,Math.abs(y(r.close)-y(r.open)))} width={candleWidth} fill={c}/>{volume&&<rect x={x(i)-candleWidth/2} y={290-r.volume/vols*55} width={candleWidth} height={r.volume/vols*55} opacity=".45" fill={c}/>}</g>;}):<><polygon points={x(0)+','+bottom+' '+equity+' '+x(data.length-1)+','+bottom} fill="#31d9a218"/><polyline points={equity} fill="none" stroke="#31d9a2" strokeWidth="2"/><circle cx={x(data.length-1)} cy={y(data.at(-1).equity)} r="3" fill="#31d9a2"/></>}
    {smooth.map((r,i)=><polyline key={i} points={r.map((n,j)=>x(j)+','+y(n)).join(' ')} fill="none" stroke={['#fbcc71','#75a7f7','#c992fc','#79d8e8'][i]}/>)}
    {stops.map((n,i)=><line key={i} x1={pad} x2={w-pad} y1={y(n)} y2={y(n)} stroke={i===1?'#f57c92':'#75a7f7'} strokeDasharray="5 5"/>)}
    {candles&&signals.map(s=>{const i=data.findIndex(r=>r.end>=s.at);return i<0||s.at<data[0].time?null:<circle key={s.id} cx={x(i)} cy={y(data[i].close)} r="4" fill={s.direction==='LONG'?'#31d9a2':'#f57c92'}/>;})}
    {cross!==null&&selected&&<g><line className="cross" x1={x(cross)} x2={x(cross)} y1="0" y2={h}/><circle cx={x(cross)} cy={y(candles?selected.close:selected.equity)} r="4" fill="#78d4ba"/></g>}
  </svg></div>;
}

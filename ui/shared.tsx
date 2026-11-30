import React from 'react';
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
export function Badge({value}){return <span className={'badge '+(['online','Onlayn','ok','LONG','Aktiv'].includes(value)?'pos':['offline','OFFLINE','unavailable','SHORT'].includes(value)?'neg':'')}>{value||'—'}</span>;}

const LazyChart=React.lazy(()=>import('./chart'));
export function Chart(props:React.ComponentProps<typeof LazyChart>) {
  return <React.Suspense fallback={<div className="trading-chart"/>}><LazyChart {...props}/></React.Suspense>;
}

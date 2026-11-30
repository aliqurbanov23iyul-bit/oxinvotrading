import React, {useEffect,useRef,useState} from 'react';
import {Maximize2,Minimize2} from 'lucide-react';
import {
  AreaSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries,
  createChart, createSeriesMarkers, type IChartApi, type IPriceLine, type ISeriesApi,
  type ISeriesMarkersPluginApi, type SeriesMarker, type Time, type UTCTimestamp
} from 'lightweight-charts';
import {fmt,price} from './shared';

type Candle = {time:number;end:number;open:number;high:number;low:number;close:number;volume:number};
type EquityPoint = {at:number;equity:number};
type Signal = {at:number;direction:'LONG'|'SHORT';entry:number;stop:number;targets:number[]};
type ChartProps = {rows:Candle[];candles:true;signals?:Signal[]} | {rows:EquityPoint[];candles?:false;signals?:never};
type MarketSeries = {
  bars:ISeriesApi<'Candlestick'>; volume:ISeriesApi<'Histogram'>;
  averages:ISeriesApi<'Line'>[]; marks:ISeriesMarkersPluginApi<Time>; levels:IPriceLine[];
};
const periods=[9,21,50,200];
const colors=['#efb45f','#709fff','#c08ff5','#52bcd1'];
const up='#29ab86',down='#ed647c';
const seconds=(milliseconds:number)=>Math.floor(milliseconds/1000) as UTCTimestamp;

function themeOptions(container:HTMLElement) {
  const style=getComputedStyle(container);
  const background=style.getPropertyValue('--panel').trim()||'#101722';
  const textColor=style.getPropertyValue('--muted').trim()||'#a1afc1';
  const gridColor=style.getPropertyValue('--line').trim()||'#233045';
  return {
    layout:{background:{type:ColorType.Solid,color:background},textColor,attributionLogo:true},
    grid:{vertLines:{color:gridColor},horzLines:{color:gridColor}},
    rightPriceScale:{borderColor:gridColor},
    timeScale:{borderColor:gridColor,timeVisible:true,secondsVisible:false},
  };
}

export default function Chart(props:ChartProps) {
  const host=useRef<HTMLDivElement>(null);
  const chart=useRef<IChartApi|null>(null);
  const market=useRef<MarketSeries|null>(null);
  const equity=useRef<ISeriesApi<'Area'>|null>(null);
  const details=useRef(new Map<Time,Candle|EquityPoint>());
  const fitted=useRef(false);
  const [selected,setSelected]=useState<Candle|EquityPoint|null>(null);
  const [ema,setEma]=useState(true),[volume,setVolume]=useState(true),[full,setFull]=useState(false);
  const isMarket=props.candles===true;

  useEffect(()=>{
    const container=host.current;
    if(!container)return;
    const api=createChart(container,{
      ...themeOptions(container),autoSize:true,crosshair:{mode:CrosshairMode.Normal},
      localization:{locale:document.documentElement.lang||'en'}
    });
    chart.current=api;
    fitted.current=false;
    if(isMarket){
      const bars=api.addSeries(CandlestickSeries,{upColor:up,downColor:down,borderVisible:false,wickUpColor:up,wickDownColor:down});
      const volumeSeries=api.addSeries(HistogramSeries,{priceScaleId:'',priceFormat:{type:'volume'},lastValueVisible:false,priceLineVisible:false});
      volumeSeries.priceScale().applyOptions({scaleMargins:{top:.8,bottom:0}});
      const averages=colors.map(color=>api.addSeries(LineSeries,{color,lineWidth:1,priceLineVisible:false,lastValueVisible:false}));
      market.current={bars,volume:volumeSeries,averages,marks:createSeriesMarkers(bars,[]),levels:[]};
    } else {
      equity.current=api.addSeries(AreaSeries,{lineColor:up,topColor:'#29ab8655',bottomColor:'#29ab8608',lineWidth:2});
    }
    api.subscribeCrosshairMove(({time})=>setSelected(time===undefined?null:details.current.get(time)??null));
    const theme=new MutationObserver(()=>api.applyOptions(themeOptions(container)));
    theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    return ()=>{
      theme.disconnect();
      api.remove();
      chart.current=null;market.current=null;equity.current=null;
    };
  },[isMarket]);

  useEffect(()=>{
    if(props.candles){
      const series=market.current;
      if(!series)return;
      const byTime=new Map(props.rows.map(row=>[seconds(row.time),row]));
      const bars=[...byTime].sort(([a],[b])=>a-b);
      details.current=byTime;
      series.bars.setData(bars.map(([time,row])=>({time,open:row.open,high:row.high,low:row.low,close:row.close})));
      series.volume.setData(bars.map(([time,row])=>({time,value:row.volume,color:row.close>=row.open?'#29ab8655':'#ed647c55'})));
      periods.forEach((period,i)=>{
        let average=0;
        series.averages[i].setData(bars.map(([time,row],index)=>{
          average=index?average+(row.close-average)*2/(period+1):row.close;
          return {time,value:average};
        }));
      });
      const markers:SeriesMarker<Time>[]=[];
      for(const signal of props.signals??[]){
        const matched=bars.find(([,bar])=>bar.time<=signal.at&&signal.at<=bar.end);
        if(!matched)continue;
        const long=signal.direction==='LONG';
        markers.push({time:matched[0],position:long?'belowBar':'aboveBar',shape:long?'arrowUp':'arrowDown',color:long?up:down,text:signal.direction});
      }
      markers.sort((a,b)=>Number(a.time)-Number(b.time));
      series.marks.setMarkers(markers);
    } else {
      const points=new Map(props.rows.map(row=>[seconds(row.at),row]));
      details.current=points;
      equity.current?.setData([...points].sort(([a],[b])=>a-b).map(([time,row])=>({time,value:row.equity})));
    }
    if(!fitted.current&&props.rows.length){
      chart.current?.timeScale().fitContent();
      fitted.current=true;
    }
  },[props.rows,props.signals,props.candles]);

  useEffect(()=>{
    const series=market.current;
    if(!series)return;
    series.volume.applyOptions({visible:volume});
    for(const average of series.averages) average.applyOptions({visible:ema});
    for(const level of series.levels) series.bars.removePriceLine(level);
    series.levels=[];
    if(!ema||!props.candles)return;
    const recent=props.rows.slice(-40,-1);
    const latest=props.signals?.[0];
    const levels=recent.length?[
      {title:'Support',price:Math.min(...recent.map(row=>row.low)),color:'#5aa690'},
      {title:'Resistance',price:Math.max(...recent.map(row=>row.high)),color:'#be8c5b'},
    ]:[];
    if(latest)levels.push({title:'Entry',price:latest.entry,color:'#709fff'},{title:'SL',price:latest.stop,color:down},
      ...latest.targets.map((target,i)=>({title:'TP'+(i+1),price:target,color:up})));
    series.levels=levels.filter(line=>Number.isFinite(line.price)&&line.price>0).map(line=>series.bars.createPriceLine({...line,lineWidth:1,axisLabelVisible:true}));
  },[ema,volume,props.candles,props.rows,props.signals]);

  const current=selected??props.rows.at(-1);
  const text=current&&('close' in current
    ? 'O '+price(current.open)+' · H '+price(current.high)+' · L '+price(current.low)+' · C '+price(current.close)
    : fmt(current.equity)+' USDT');
  return <div className={'chart '+(full?'full':'')}>
    <div className="row chart-tools">
      <span>{text||'—'}</span>
      {isMarket&&<>
        <button onClick={()=>setEma(!ema)} aria-pressed={ema}>EMA / Levels</button>
        <button onClick={()=>setVolume(!volume)} aria-pressed={volume}>VOL</button>
      </>}
      <button onClick={()=>chart.current?.timeScale().fitContent()}>Fit</button>
      <button aria-label={full?'Exit fullscreen':'Fullscreen chart'} onClick={()=>setFull(!full)}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>
      <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView Lightweight Charts</a>
    </div>
    <div className="trading-chart" ref={host} role="img" aria-label={isMarket?'Candlestick chart':'Equity curve'} />
  </div>;
}

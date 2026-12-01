import { transaction } from './db.mjs';
import { assess, higherFrame } from './analysis.mjs';
import { frames } from './market.mjs';

const signed = direction => direction==='LONG'?1:-1;
export function sizing({balance,entry,stop,risk,fee,slippage}) {
  const gap=Math.abs(entry-stop)+entry*(2*fee+2*slippage);
  if(gap<=0) throw new Error('Stop distance must be positive');
  return Math.min(balance*risk/gap,balance/(entry*(1+fee)));
}
export function exitPrice(position,candle) {
  const long=position.direction==='LONG';
  if(long?candle.low<=position.stop:candle.high>=position.stop) return [long?Math.min(position.stop,candle.open):Math.max(position.stop,candle.open),'Stop Loss Hit'];
  if(long?candle.high>=position.target:candle.low<=position.target) return [position.target,'Take Profit Hit'];
  return null;
}
export function profit(position,price,fee,slippage) {
  const exit=price*(1-signed(position.direction)*slippage);
  return {exit,pnl:(exit-position.entry)*signed(position.direction)*position.qty-position.fee-exit*position.qty*fee};
}
export function statistics(trades,curve) {
  const winners=trades.filter(x=>x.pnl>0);
  const losers=trades.filter(x=>x.pnl<0);
  const sum=list=>list.reduce((total,x)=>total+x.pnl,0);
  let high=0, maxDrawdown=0;
  for(const row of curve) {
    high=Math.max(high,row.equity);
    if(high>0) maxDrawdown=Math.max(maxDrawdown,(high-row.equity)/high*100);
  }
  const net=sum(trades), planned=trades.flatMap(trade=>{
    const risk=Math.abs(trade.entry-trade.stop), reward=Math.abs(trade.target-trade.entry);
    return Number.isFinite(risk)&&risk>0&&Number.isFinite(reward)?[reward/risk]:[];
  });
  const outcomes=trades.reduce((counts,row)=>{
    if(row.reason==='Stop Loss Hit')counts.stopLoss++;
    else if(row.reason==='Take Profit Hit')counts.takeProfit++;
    else counts.other++;
    return counts;
  },{takeProfit:0,stopLoss:0,other:0});
  return {total:trades.length,wins:winners.length,losses:losers.length,net,winRate:trades.length?winners.length/trades.length*100:0,
    profitFactor:losers.length?sum(winners)/-sum(losers):null,maxDrawdown,outcomes,
    expectancy:trades.length?net/trades.length:null,averagePlannedRR:planned.length?planned.reduce((a,b)=>a+b,0)/planned.length:null};
}
export function paper(db,market,settings) {
  db.exec('CREATE TABLE IF NOT EXISTS paper_start (id INTEGER PRIMARY KEY CHECK(id=1), balance REAL NOT NULL)');
  const hasStart=db.prepare('SELECT 1 FROM paper_start WHERE id=1');
  const hasTrades=db.prepare('SELECT 1 FROM positions LIMIT 1');
  const canChooseStartingBalance=()=>!hasStart.get()&&!hasTrades.get();
  const balance=()=>db.prepare('SELECT balance FROM account WHERE id=1').get().balance;
  const openPositions=()=>db.prepare('SELECT * FROM positions WHERE closed IS NULL ORDER BY id').all();
  const history=()=>db.prepare('SELECT * FROM positions WHERE closed IS NOT NULL ORDER BY closed DESC').all();
  const curve=()=>db.prepare('SELECT at,balance,equity FROM equity ORDER BY id').all();
  const dailyPnl=()=>db.prepare('SELECT coalesce(sum(pnl),0) pnl FROM positions WHERE closed>=?').get(Math.floor(Date.now()/86400000)*86400000).pnl;
  async function snapshot(record=false) {
    const open=await Promise.all(openPositions().map(async position=>{
      try {
        const quote=await market.quote(position.symbol);
        return {...position,mark:quote.price,unrealized:profit(position,quote.price,settings().fee,settings().slippage).pnl};
      } catch {return {...position,mark:null,unrealized:null};}
    }));
    const cash=balance(), missing=open.some(x=>x.mark===null), reserved=open.reduce((n,x)=>n+x.margin+x.fee,0);
    const equity=missing?null:cash+reserved+open.reduce((n,x)=>n+x.unrealized,0);
    if(record&&equity!==null) db.prepare('INSERT INTO equity(at,balance,equity) VALUES(?,?,?)').run(Date.now(),cash,equity);
    const trades=history(), equityCurve=curve();
    return {balance:cash,equity,open,trades,equityCurve,canChooseStartingBalance:canChooseStartingBalance(),dailyPnl:dailyPnl(),...statistics(trades,equityCurve)};
  }
  function closeAt(id,price,reason) {
    const {fee,slippage}=settings();
    return transaction(db,()=>{
      const position=db.prepare('SELECT * FROM positions WHERE id=? AND closed IS NULL').get(id);
      if(!position) throw new Error('Open position not found');
      const {exit,pnl}=profit(position,price,fee,slippage);
      db.prepare('UPDATE positions SET exit=?,closed=?,pnl=?,reason=? WHERE id=?').run(exit,Date.now(),pnl,reason,id);
      db.prepare('UPDATE account SET balance=balance+? WHERE id=1').run(position.margin+position.fee+pnl);
      return {id,exit,pnl};
    });
  }
  return {
    snapshot,
    start(amount){
      if(typeof amount!=='number'||!Number.isFinite(amount)||amount<1||amount>1000000||Math.abs(amount*100-Math.round(amount*100))>0.000001)throw Error('Invalid virtual starting balance');
      return transaction(db,()=>{
        if(!canChooseStartingBalance())throw Error('An existing virtual trading history or starting balance must be preserved');
        db.prepare('INSERT INTO paper_start VALUES(1,?)').run(amount);
        db.prepare('UPDATE account SET balance=? WHERE id=1').run(amount);
        db.prepare('INSERT INTO equity(at,balance,equity) VALUES(?,?,?)').run(Date.now(),amount,amount);
        return {balance:amount};
      });
    },
    async open(symbol,direction,stop,target) {
      const quote=await market.quote(symbol);
      const {risk,dailyLoss,fee,slippage}=settings();
      const sign=signed(direction), entry=quote.price*(1+sign*slippage);
      if(!(sign*(entry-stop)>0&&sign*(target-entry)>0&&stop>0&&target>0)) throw new Error('Stop and target must surround the entry');
      return transaction(db,()=>{
        if(dailyPnl()<=-dailyLoss) throw new Error('Daily paper loss limit reached');
        if(db.prepare('SELECT 1 FROM positions WHERE symbol=? AND closed IS NULL').get(symbol)) throw new Error('An open position already exists for this pair');
        const cash=balance();
        if(cash<=0.0001) throw new Error('Insufficient virtual balance');
        const qty=sizing({balance:cash,entry,stop,risk,fee,slippage});
        const margin=entry*qty, cost=margin*fee;
        const result=db.prepare('INSERT INTO positions(symbol,direction,entry,qty,margin,fee,stop,target,opened) VALUES(?,?,?,?,?,?,?,?,?)').run(symbol,direction,entry,qty,margin,cost,stop,target,Date.now());
        db.prepare('UPDATE account SET balance=balance-? WHERE id=1').run(margin+cost);
        return {id:Number(result.lastInsertRowid),entry,qty};
      });
    },
    async close(id) {
      const position=db.prepare('SELECT symbol FROM positions WHERE id=? AND closed IS NULL').get(id);
      if(!position) throw new Error('Open position not found');
      return closeAt(id,(await market.quote(position.symbol)).price,'Manual close');
    },
    async track() {
      for(const position of openPositions()) {
        const start=Math.max(Math.ceil(position.opened/60000)*60000,position.tracked_until+1);
        const candles=await market.candles(position.symbol,'1m',{start,limit:1000}).catch(()=>[]);
        for(const candle of candles) {
          const exit=exitPrice(position,candle);
          if(exit) {
            if(db.prepare('SELECT 1 FROM positions WHERE id=? AND closed IS NULL').get(position.id)) closeAt(position.id,...exit);
            break;
          }
        }
        const observed=candles.at(-1)?.end;
        if(observed) db.prepare('UPDATE positions SET tracked_until=? WHERE id=? AND closed IS NULL AND tracked_until<?').run(observed,position.id,observed);
      }
    },
    reset() {
      transaction(db,()=>db.exec('DELETE FROM positions; DELETE FROM equity; UPDATE account SET balance=30 WHERE id=1; INSERT INTO equity(at,balance,equity) VALUES(unixepoch()*1000,30,30);'));
    }
  };
}
export function simulate(candles,confirmation,params) {
  const trades=[], curve=[];
  let cash=params.balance, position=null, pending=null, higher=0;
  for(let i=0;i<candles.length;i++) {
    const candle=candles[i];
    while(higher<confirmation.length && confirmation[higher].end<=candle.end) higher++;
    if(candle.time<params.start) continue;
    if(pending&&!position&&cash>0) {
      const direction=pending.direction, sign=signed(direction);
      const entry=candle.open*(1+sign*params.slippage);
      const stop=entry-sign*pending.distance, target=entry+sign*pending.distance*2;
      if(stop>0&&target>0) {
        const qty=sizing({balance:cash,entry,stop,risk:params.risk,fee:params.fee,slippage:params.slippage});
        position={direction,entry,stop,target,qty,fee:entry*qty*params.fee,opened:candle.time};
      }
      pending=null;
    }
    if(position) {
      const exit=exitPrice(position,candle) ?? (i===candles.length-1?[candle.close,'End of range']:null);
      if(exit) {
        const result=profit(position,exit[0],params.fee,params.slippage);
        trades.push({...position,...result,reason:exit[1],closed:candle.end});
        cash+=result.pnl;
        position=null;
      }
    }
    curve.push({at:candle.end,equity:cash+(position?profit(position,candle.close,params.fee,params.slippage).pnl:0)});
    if(!position&&i>=199) {
      const rows=candles.slice(i-249<0?0:i-249,i+1);
      const result=assess(rows,confirmation.slice(Math.max(0,higher-250),higher),params.timeframe,{now:candle.end+1,minimum:params.strategy==='strict'?85:70});
      if(result.direction!=='WAIT') pending={direction:result.direction,distance:Math.abs(result.entry-result.stop)};
    }
  }
  return {...statistics(trades,[{equity:params.balance},...curve]),balance:cash,trades,equityCurve:curve};
}
export async function runBacktest(market,params) {
  const frame=higherFrame(params.timeframe);
  const [bars,confirmation]=await Promise.all([
    market.history(params.symbol,params.timeframe,params.start-250*frames[params.timeframe],params.end),
    market.history(params.symbol,frame,params.start-250*frames[frame],params.end)
  ]);
  if(!bars.some(row=>row.time>=params.start)) throw new Error('No closed candles in selected dates');
  return simulate(bars,confirmation,params);
}

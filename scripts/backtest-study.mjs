import {createMarket} from '../server/market.mjs';
import {runBacktest} from '../server/paper.mjs';

const [reference,holdout,end]=process.argv.slice(2).map(date=>Date.parse(date));
if(!(reference<holdout&&holdout<end&&end<=Date.now())){
  console.error('Usage: node scripts/backtest-study.mjs <reference-start UTC> <holdout-start UTC> <end UTC>');
  process.exitCode=1;
}else{
  const market=createMarket(), results=[];
  try{
    for(const symbol of ['BTCUSDT','ETHUSDT','SOLUSDT']){
      for(const timeframe of ['15m','1h']){
        for(const [period,start,finish] of [['reference',reference,holdout],['holdout',holdout,end]]){
          const {trades,equityCurve,...metrics}=await runBacktest(market,{
            symbol,timeframe,start,end:finish-1,strategy:'standard',
            balance:1000,fee:.001,slippage:.0005,risk:.01
          });
          results.push({symbol,timeframe,period,start:new Date(start).toISOString(),end:new Date(finish).toISOString(),
            ...metrics,observations:equityCurve.length,filledTrades:trades.length});
        }
      }
    }
    console.log(JSON.stringify({source:'Binance Spot klines',results},null,2));
  }finally{market.stop();}
}

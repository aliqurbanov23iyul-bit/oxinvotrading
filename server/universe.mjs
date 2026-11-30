export const featuredBases='BTC ETH SOL BNB XRP DOGE ADA AVAX LINK DOT LTC TRX TON SUI NEAR APT ARB OP ATOM UNI AAVE FIL ICP INJ SEI TIA HBAR XLM BCH PEPE SHIB RENDER FET POL ETC ALGO WLD ONDO JUP PYTH'.split(' ');

export function featuredPairs(active, minimum=36) {
  const available=new Set(active);
  const selected=new Set(featuredBases.map(base=>base+'USDT').filter(pair=>available.has(pair)));
  for(const pair of active){
    if(selected.size>=minimum)break;
    selected.add(pair);
  }
  return [...selected];
}

export function marketQuery(query) {
  return {symbol:query.symbol,timeframe:query.timeframe};
}

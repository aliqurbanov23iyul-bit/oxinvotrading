import {z} from 'zod';

const response=z.strictObject({text:z.string().trim().min(1).max(800)});
export const noteFormat={type:'object',properties:{text:{type:'string',minLength:1,maxLength:800}},required:['text'],additionalProperties:false};

const bias=['bullish','bearish','neutral'];
const bands=['overbought','oversold','neutral'];
const indicatorSchema=z.strictObject({ema:z.enum(bias),rsi:z.enum(bands),macd:z.enum(bias)});
export const indicatorFormat={type:'object',properties:{ema:{type:'string',enum:bias},
  rsi:{type:'string',enum:bands},macd:{type:'string',enum:bias}},required:['ema','rsi','macd'],additionalProperties:false};
const indicatorBias=value=>value>0?'bullish':value<0?'bearish':'neutral';

export function indicatorEvidence(values){
  const data={emaFast:values?.ema?.[21],emaSlow:values?.ema?.[50],rsi:values?.rsi,macdHistogram:values?.momentum};
  return Object.values(data).every(Number.isFinite)?data:null;
}

export function decodeIndicators(value,indicators,lang='az'){
  if(typeof value!=='string'||!value.trim())return {status:'empty'};
  let payload;
  try{payload=JSON.parse(value.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1'));}catch{return {status:'invalid_json'};}
  const parsed=indicatorSchema.safeParse(payload);
  if(!parsed.success)return {status:'invalid_schema'};
  const verified={ema:indicatorBias(indicators.emaFast-indicators.emaSlow),
    rsi:indicators.rsi>70?'overbought':indicators.rsi<30?'oversold':'neutral',macd:indicatorBias(indicators.macdHistogram)};
  if(Object.keys(verified).some(name=>parsed.data[name]!==verified[name]))return {status:'indicator_mismatch'};
  const az={bullish:'yüksəliş',bearish:'eniş',neutral:'neytral',overbought:'həddindən artıq alış',oversold:'həddindən artıq satış'};
  const label=term=>lang==='en'?term:az[term];
  return {status:'ok',text:'EMA '+label(verified.ema)+' · RSI '+label(verified.rsi)+' · MACD '+label(verified.macd)+'.'};
}

export function decodeNote(value,{symbol,timeframe,structured=false}={}){
  if(typeof value!=='string'||!value.trim())return {status:'empty'};
  const raw=value.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1');
  let text=raw;
  if(structured||raw.startsWith('{')){
    try{
      const parsed=response.safeParse(JSON.parse(raw));
      if(!parsed.success)return {status:'invalid_schema'};
      text=parsed.data.text;
    }catch{return {status:'invalid_json'};}
  }
  if(text.length>800)return {status:'invalid_schema'};
  let check=text;
  for(const reference of [symbol,timeframe])if(reference)check=check.replaceAll(reference,'');
  check=check.replace(/\bEMA(?:[- /]\s*(?:9|21|50|200)\b)+/gi,'')
    .replace(/\b(?:RSI|ADX|ATR)[- ]?14\b|\bTP[1-3]\b/gi,'');
  if(/[\p{N}]/u.test(check))return {status:'ungrounded_number'};
  return {status:'ok',text};
}

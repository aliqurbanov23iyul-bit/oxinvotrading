import {z} from 'zod';

const response=z.strictObject({text:z.string().trim().min(1).max(800)});
export const noteFormat={type:'object',properties:{text:{type:'string',minLength:1,maxLength:800}},required:['text'],additionalProperties:false};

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

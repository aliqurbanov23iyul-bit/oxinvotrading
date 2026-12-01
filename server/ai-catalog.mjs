export const providers=Object.freeze({
  gemini:{label:'Gemini',url:'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',keyHeader:'x-goog-api-key',paid:true,pricing:'https://ai.google.dev/gemini-api/docs/pricing'},
  deepseek:{label:'DeepSeek',url:'https://api.deepseek.com/models',paid:true,pricing:'https://api-docs.deepseek.com/quick_start/pricing'},
  mistral:{label:'Mistral AI',url:'https://api.mistral.ai/v1/models',paid:true,pricing:'https://docs.mistral.ai/inference/pricing'},
  openrouter:{label:'OpenRouter',url:'https://openrouter.ai/api/v1/key',pricing:'https://openrouter.ai/models'},
  nvidia:{label:'NVIDIA NIM',url:'https://integrate.api.nvidia.com/v1/models',paid:true,pricing:'https://build.nvidia.com/explore/discover'},
  openai:{label:'OpenAI',url:'https://api.openai.com/v1/models',paid:true,pricing:'https://openai.com/api/pricing/'},
  ollama:{label:'Ollama',url:'http://127.0.0.1:11434/api/tags'}
});
export const modelId=/^[a-z0-9][a-z0-9._:/-]{0,149}$/i;
export const freeRouter=/^(?:openrouter\/free|[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*:free)$/i;
export const safeCount=value=>Number.isSafeInteger(value)&&value>=0?value:null;

const numberOrNull=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
export function summarizeCatalog(provider,result,catalog) {
  const items=['ollama','gemini'].includes(provider)?result.models:provider==='openrouter'?catalog?.data:result.data;
  if(!Array.isArray(items)||(provider==='openrouter'&&(!result.data||typeof result.data!=='object')))throw Error('Unexpected catalog');
  const models=items.flatMap(row=>{
    const id=provider==='ollama'?row?.name:provider==='gemini'?row?.name?.replace(/^models\//,''):row?.id;
    if(typeof id!=='string'||!modelId.test(id))return [];
    if(provider==='ollama'&&(row.remote_host||row.remote_model||!row.digest||!(row.size>0)))return [];
    const cost=key=>{
      const value=row.pricing?.[key];
      if((value===null||value===undefined)||value==='')return null;
      return numberOrNull(Number(value));
    };
    return [{id,prompt:cost('prompt'),completion:cost('completion'),context:safeCount(row.context_length??row.inputTokenLimit)}];
  }).slice(0,300);
  const key=result.data;
  return {models,limit:provider==='openrouter'?numberOrNull(key.limit):null,remaining:provider==='openrouter'?numberOrNull(key.limit_remaining):null,
    freeTier:provider==='openrouter'&&typeof key.is_free_tier==='boolean'?key.is_free_tier:null};
}

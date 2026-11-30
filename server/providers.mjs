import {z} from 'zod';

export const supportedProviders=['local','ollama'];
const knownModels=['qwen2.5:3b','qwen2.5:3b-instruct','qwen2.5:1.5b','qwen2.5-coder:7b'];
const validModel=/^[A-Za-z0-9][A-Za-z0-9:._/-]{0,127}$/;
let discovery;
async function installedModel(fetcher) {
  if(discovery?.until>Date.now())return discovery.promise;
  const promise=(async()=>{
    const response=await fetcher('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(1500)});
    if(!response.ok)throw new Error('Model siyahısı əlçatan deyil');
    const tags=z.object({models:z.array(z.object({name:z.string()}))}).parse(await response.json());
    return knownModels.find(model=>tags.models.some(tag=>tag.name===model));
  })();
  discovery={until:Date.now()+60000,promise};
  return promise;
}

export async function explain(provider,result,config,{fetcher=fetch}={}) {
  const evidence=result.evidence??[];
  const fallback={providerNote:evidence.filter(item=>item.state!=='neutral').slice(0,3).map(item=>item.text).join(' ')||result.reasons?.join(' ')||'',explanationSource:'rules'};
  if(provider!=='ollama'||!evidence.length)return fallback;
  try {
    const model=config.OXINVO_OLLAMA_MODEL||await installedModel(fetcher);
    if(!model||!validModel.test(model))return {...fallback,providerError:'Uyğun lokal model tapılmadı'};
    const schema={type:'object',properties:{focus:{type:'array',items:{type:'string',enum:evidence.map(item=>item.id)},minItems:1,maxItems:4}},required:['focus'],additionalProperties:false};
    const response=await fetcher('http://127.0.0.1:11434/api/generate',{
      method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),
      body:JSON.stringify({model,stream:false,format:schema,keep_alive:0,options:{temperature:0,num_ctx:1024,num_predict:70},
        prompt:'Select the most informative existing evidence IDs. Prefer both supporting and opposing evidence when available. Return only JSON. '+JSON.stringify({direction:result.direction,score:result.score,evidence:evidence.map(({id,state,weight})=>({id,state,weight}))})})
    });
    if(!response.ok)throw new Error('Ollama əlçatan deyil');
    const body=z.object({response:z.string().max(3000)}).parse(await response.json());
    const selection=z.strictObject({focus:z.array(z.enum(evidence.map(item=>item.id))).min(1).max(4)}).parse(JSON.parse(body.response));
    const texts=[...new Set(selection.focus)].map(id=>evidence.find(item=>item.id===id).text);
    return {providerNote:texts.join(' '),explanationSource:'ollama',explanationModel:model};
  } catch {
    return {...fallback,providerError:'Lokal model cavab vermədi və ya cavab yoxlamadan keçmədi'};
  }
}

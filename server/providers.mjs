const providers={
  local:async()=>null,
  ollama:async(result,model)=>{
    const response=await fetch('http://127.0.0.1:11434/api/generate',{
      method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
      body:JSON.stringify({model,stream:false,options:{num_predict:120},prompt:'Summarize this completed OXINVO rule-engine analysis in at most 3 sentences. Do not change the direction, score, targets, or numbers. Do not give trade advice. Data: '+JSON.stringify(result)})
    });
    if(!response.ok) throw new Error('Ollama HTTP '+response.status);
    const note=(await response.json()).response;
    if(typeof note!=='string'||!note.trim())throw new Error('Ollama returned no explanation');
    return note.trim().slice(0,1300);
  }
};
export const supportedProviders=Object.keys(providers);
export async function explain(provider,result,config) {
  const model=config.OXINVO_OLLAMA_MODEL;
  if(provider==='local') return {};
  if(!model||!/^[A-Za-z0-9][A-Za-z0-9:._/-]{0,127}$/.test(model)) return {providerError:'Set OXINVO_OLLAMA_MODEL for local explanations'};
  try {return {providerNote:await providers[provider](result,model)};}
  catch (error) {return {providerError:error.cause?.code||error.message};}
}

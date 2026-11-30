export const modes=['FAST','SMART','COUNCIL','AUTO'];
export const roles={
  director:'Baş direktor',technical:'Texniki analitik',news:'Xəbər analitiki',bull:'Yüksəliş analitiki',
  bear:'Eniş analitiki',strategy:'Strategiya analitiki',risk:'Risk meneceri',critic:'Tənqidçi',chat:'AI Chat'
};
export const roleRules={
  technical:'İndikator, həcm və müxtəlif intervallardakı trendi müqayisə et.',
  news:'Başlıqları və sentimenti qiymətləndir. Başlıqdan kənar hadisə uydurma.',
  bull:'Yüksəliş ssenarisini və onu etibarsız edən müşahidəni göstər.',
  bear:'Eniş ssenarisini və onu etibarsız edən müşahidəni göstər.',
  strategy:'Tarixi nəticələr və baza ssenariləri ilə uyğunluğu izah et.',
  risk:'Stop, hədəflər və mövqe riski barədə ziddiyyətləri göstər.',
  critic:'Əvvəlki qeydlərdə çatışmayan dəlil və ziddiyyəti tap.',
  director:'Qarşı arqumentləri və risk etirazlarını yekunlaşdır.',
  chat:'Suala təqdim olunan faktlara əsaslanaraq cavab ver.'
};

export function riskGate(market){
  if(!market?.fresh)return {direction:'WAIT',reason:'STALE_MARKET'};
  if(!['LONG','SHORT'].includes(market.direction))return {direction:'WAIT',reason:'NO_SIGNAL'};
  const sign=market.direction==='LONG'?1:-1;
  const levels=[market.entry,market.stop,...(market.targets??[])];
  if(levels.length!==5||levels.some(n=>!Number.isFinite(n)||n<=0)||sign*(market.entry-market.stop)<=0||
    market.targets.some((target,i)=>sign*(target-(i?market.targets[i-1]:market.entry))<=0)){
    return {direction:'WAIT',reason:'INVALID_LEVELS'};
  }
  const perUnit=Math.abs(market.entry-market.stop);
  const rr=Math.abs(market.targets[0]-market.entry)/perUnit;
  if(rr<1)return {direction:'WAIT',reason:'RISK_REWARD_TOO_LOW'};
  return {direction:market.direction,reason:'DETERMINISTIC_LEVELS_VALID',perUnit,rr};
}

export function selectMode(requested,market,external){
  if(requested!=='AUTO')return requested;
  if(!market.fresh||external<2)return 'FAST';
  if(external>=4&&(['medium','high'].includes(market.risk)||(market.evidence??[]).some(item=>item.id==='news'&&item.state==='oppose')))return 'COUNCIL';
  return 'SMART';
}

export async function debate(mode,run,deadline){
  if(mode==='FAST')return {notes:[],conclusion:await run('director',[],deadline)};
  if(mode==='SMART'){
    const first=await run('technical',[],deadline-6500);
    const conclusion=await run('director',[first],deadline,{exclude:first.modelId});
    return {notes:[first],conclusion};
  }
  const notes=await Promise.all(['technical','news','strategy'].map(role=>run(role,[],deadline-18000)));
  const scenarios=await Promise.all(['bull','bear'].map(role=>run(role,notes,deadline-11300)));
  notes.push(...scenarios);
  notes.push(await run('critic',notes,deadline-7600));
  notes.push(await run('risk',notes,deadline-3500));
  return {notes,conclusion:await run('director',notes,deadline)};
}

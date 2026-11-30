import React,{useState} from 'react';
import {ArrowRight,BookOpen,Check,CircleHelp,GraduationCap} from 'lucide-react';
import {Card,Field,fmt} from './shared';

type T=(en:string,az:string)=>string;
type Text=[string,string];
const official={
 start:'https://www.binance.com/en/support/faq/detail/c780097f75dd450a82d17f1e84153276',
 deposit:'https://www.binance.com/en/support/faq/detail/115003764971',
 spot:'https://www.binance.com/en/support/faq/detail/12cba755d6334ad98ced0b66ddde66ec',
 futures:'https://www.binance.com/en/support/faq/detail/7ba80e1b406f40a0a140a84b3a10c387'
};
type Lesson={title:Text;steps:Text[];source?:string};
const lessons:Record<string,Lesson[]>={
 crypto:[
 {title:['Cryptocurrency and blockchain','Kriptovalyuta və blokçeyn'],steps:[['A blockchain records transactions in a ledger shared across a network.','Blokçeyn əməliyyatları şəbəkə üzrə paylaşılmış bir reyestrdə qeyd edir.'],['Bitcoin uses the ticker BTC. An exchange pairs BTC with another asset so users can trade between them.','Bitcoin-in simvolu BTC-dir. Birja onu başqa aktivlə cütləşdirir ki, istifadəçilər onları mübadilə edə bilsinlər.'],['In BTC/USDT, the price shows how many units of USDT one BTC costs. USDT is designed to track the US dollar, and its market value can deviate.','BTC/USDT qiyməti bir BTC üçün neçə USDT lazım olduğunu göstərir. USDT ABŞ dollarını izləmək üçün yaradılıb və bazar dəyəri dollarla fərqlənə bilər.']]}],
 binance:[
 {title:['Open and verify an account','Hesab yarat və təsdiqlə'],source:official.start,steps:[['Open the official Binance app or website. Choose Sign Up and register with an available method.','Rəsmi Binance tətbiqini və ya saytını aç. Qeydiyyatı seç və əlçatan üsulla hesab yarat.'],['Open identity verification. Select your country and follow the requested document and face verification steps. Requirements depend on where you live.','Şəxsiyyət təsdiqini aç. Ölkəni seç və sənəd və üz təsdiqi addımlarına əməl et. Tələblər yaşadığın ölkədən asılıdır.'],['Enable two-factor authentication and check the deposit methods offered in your account.','İki mərhələli təsdiqi aktivləşdir və hesabında mövcud depozit üsullarını yoxla.']]},
 {title:['How crypto deposits work','Kripto depoziti necə işləyir'],source:official.deposit,steps:[['In Binance choose Deposit, then Deposit Crypto. Select the exact asset you want to receive.','Binance-də Depozit, sonra Kripto depoziti seç. Qəbul edəcəyin aktivi dəqiq seç.'],['Choose the network supported at both ends. Verify the address and any required memo or tag before sending. A network mismatch can cause loss.','Hər iki tərəfin dəstəklədiyi eyni şəbəkəni seç. Göndərişdən əvvəl ünvanı və tələb olunan memo və ya tag-ı yoxla. Yanlış şəbəkə vəsait itkisinə səbəb ola bilər.'],['Binance credits the deposit after its network confirmations. Check the transaction history in Binance.','Şəbəkə təsdiqlərindən sonra depozit Binance hesabına düşür. Əməliyyat tarixçəsini Binance-də yoxla.']]}],
 trading:[
 {title:['Spot, Futures, LONG and SHORT','Spot, Futures, LONG və SHORT'],source:official.futures,steps:[['Spot exchanges one asset for another. Futures uses a contract whose value follows an underlying asset.','Spot bir aktivi digəri ilə dəyişir. Futures əsas aktivin qiymətini izləyən müqavilədən istifadə edir.'],['A LONG position benefits if price rises. A SHORT position benefits if price falls. Both can lose in the opposite direction.','LONG mövqeyi qiymət qalxdıqda, SHORT isə düşdükdə faydalanır. Əks hərəkətdə hər ikisi zərər edə bilər.']]},
 {title:['Orders, entry, stop and target','Sifarişlər, giriş, stop və hədəf'],source:official.spot,steps:[['A market order fills at available prices. A limit order specifies an acceptable price and may stay unfilled.','Market sifarişi mövcud qiymətlərlə icra olunur. Limit sifarişində məqbul qiymət seçilir və sifariş icra olunmaya bilər.'],['Entry Price is the actual fill price. On the exchange choose an available stop or TP/SL order, then enter its trigger price and any required limit price, side and quantity.','Entry Price sifarişin icra olunduğu qiymətdir. Birjada mövcud stop və ya TP/SL sifarişini seç, sonra trigger qiymətini və tələb olunan limit qiymətini, istiqaməti və miqdarı daxil et.'],['A Stop Loss aims to limit loss and a Take Profit aims to take gains. Gaps, fees and slippage can change the actual result.','Stop Loss zərəri məhdudlaşdırmağa, Take Profit isə qazancı götürməyə yönəlir. Qiymət sıçrayışları, komissiya və sürüşmə faktiki nəticəni dəyişə bilər.']]},
 {title:['Read an OXINVO signal','OXINVO siqnalını oxu'],steps:[['Check the symbol, direction, timeframe and when the signal expires.','Cütü, istiqaməti, zaman intervalını və siqnalın bitmə vaxtını yoxla.'],['Compare entry zone, stop, targets and the evidence against the signal. Practice with a Paper Trading position.','Giriş zonasını, stopu, hədəfləri və siqnalın əleyhinə sübutları müqayisə et. Virtual mövqe ilə məşq et.']]}],
 risk:[
 {title:['Leverage and liquidation','Leverage və likvidasiya'],source:official.futures,steps:[['Leverage increases exposure relative to collateral. It amplifies gains and losses.','Kredit çiyni təminata nisbətən mövqe həcmini artırır. Həm qazancı, həm də zərəri böyüdür.'],['The exchange can liquidate a leveraged position when collateral no longer covers maintenance requirements.','Təminat tələb olunan minimuma çatmadıqda birja kredit çiyinli mövqeyi məcburi bağlaya bilər.'],['Check stop distance and position size before opening a virtual trade. A tight stop does not guarantee the exit price.','Virtual mövqedən əvvəl stop məsafəsini və mövqe həcmini yoxla. Yaxın stop çıxış qiymətinə zəmanət vermir.']]}]
};
const terms:[string,Text][]=[
 ['USDT',['A stablecoin designed to track the US dollar.','ABŞ dollarını izləmək üçün yaradılmış stabilkoin.']],
 ['Entry',['The price at which the position opens.','Mövqenin açıldığı qiymət.']],
 ['Stop Loss',['A trigger meant to limit the loss.','Zərəri məhdudlaşdırmaq üçün trigger səviyyəsi.']],
 ['Take Profit',['An exit triggered at a profit target.','Mənfəət hədəfində işə düşən çıxış.']],
 ['Spread',['The gap between best bid and best ask.','Ən yaxşı alış və satış qiymətləri arasındakı fərq.']],
 ['Liquidity',['How easily an asset trades with limited price impact.','Qiymətə az təsir etməklə aktivin alınıb-satılma asanlığı.']],
 ['Slippage',['The gap between expected and actual execution prices.','Gözlənən və faktiki icra qiymətləri arasındakı fərq.']],
 ['PnL',['Profit and loss for a position or account.','Mövqenin və ya hesabın mənfəəti və zərəri.']],
 ['Liquidation',['Forced close when futures collateral fails to meet requirements.','Futures təminatı tələbi ödəmədikdə mövqenin məcburi bağlanması.']]
];
function Simulator({t}:{t:T}){
 const [entry,setEntry]=useState('100'),[stop,setStop]=useState('95'),[target,setTarget]=useState('110'),[side,setSide]=useState('LONG');
 const e=Number(entry), s=Number(stop), p=Number(target), sign=side==='LONG'?1:-1;
 const valid=e>0&&p>0&&s>0&&sign*(e-s)>0&&sign*(p-e)>0;
 return <Card title={t('Practice risk and reward','Risk və hədəfi məşq et')} action={<CircleHelp size={18}/>}><p>{t('Educational example with one hypothetical unit. This form does not open a position.','Bir şərti vahidlə təlim nümunəsi. Bu forma mövqe açmır.')}</p><div className="hub-fields">{[[t('Entry','Giriş'),entry,setEntry],['Stop Loss',stop,setStop],['Take Profit',target,setTarget]].map(([label,value,update])=><Field key={String(label)} label={label}><input type="number" min="0" step="any" value={String(value)} onChange={event=>(update as (s:string)=>void)(event.target.value)}/></Field>)}<Field label={t('Side','İstiqamət')}><select value={side} onChange={e=>setSide(e.target.value)}><option>LONG</option><option>SHORT</option></select></Field></div>
 {valid?<div className="sim-results"><span>{t('Risk per unit','Vahid üzrə risk')} <strong>{fmt(Math.abs(e-s))} USDT</strong></span><span>R/R <strong>1 : {fmt(Math.abs(p-e)/Math.abs(e-s))}</strong></span></div>:<p role="status">{t('Set the stop and target on opposite sides of entry for this direction.','Bu istiqamət üçün stop və hədəfi girişin fərqli tərəflərinə yerləşdir.')}</p>}</Card>;
}
export function Academy({page,t,publicView=false}:{page:string;t:T;publicView?:boolean}){
 const [checks,setChecks]=useState<string[]>([]);
 const link=(target:string)=>publicView?'#signin':'#'+target;
 if(page==='glossary')return <Card title={t('Trading terms','Ticarət terminləri')}><div className="glossary">{terms.map(([term,explanation])=><details key={term}><summary>{term} <CircleHelp size={15}/></summary><p>{t(...explanation)}</p></details>)}</div></Card>;
 if(page==='getting-started')return <div className="panels"><div className="lesson-hero"><GraduationCap size={25}/><h2>{t('From first chart to a paper position','İlk qrafikdən virtual mövqeyə')}</h2><p>{t('Use the starter balance to learn the workflow. Deposits and withdrawals are handled in Binance.','İlkin virtual balansla iş qaydasını öyrən. Depozit və çıxarış Binance-də aparılır.')}</p></div><div className="guide-grid">{[
  ['live',t('Choose a market','Bazar seç'),t('Find a coin and open its chart.','Koini tap və qrafikini aç.')],
  ['market',t('Read an analysis','Analizi oxu'),t('Pick a timeframe and compare risk with the trend.','Zaman intervalını seç və riski trendlə müqayisə et.')],
  ['paper',t('Practice with virtual funds','Virtual pulla məşq et'),t('Use Paper Trading to set your stop and target.','Paper Trading-də stop və hədəfi təyin et.')],
  ['system',t('Control the scanner','Skaneri idarə et'),t('Pause or resume from the web panel. Windows Control Center handles START, STOP and RESTART on the host.','Veb panelindən fasilə ver və ya bərpa et. START, STOP və RESTART üçün kompüterdə Windows Control Center-i aç.')]
 ].map(([path,title,desc],i)=><Card key={path} title={<span className="step-title"><span>{String(i+1).padStart(2,'0')}</span>{title}</span>}><p>{desc}</p><a className="desk-link" href={link(path)}>{publicView?t('Open private panel','Şəxsi paneli aç'):t('Open section','Bölməni aç')} <ArrowRight size={15}/></a></Card>)}</div></div>;
 const selected=lessons[page]??lessons.crypto;
 return <div className="panels">
 {selected.map((chapter,i)=><Card key={chapter.title[0]} title={t(...chapter.title)} action={<BookOpen size={18}/>}><ol className="steps">{chapter.steps.map((step,j)=>{const key=i+':'+j;return <li key={key}><button type="button" className="step-mark" aria-pressed={checks.includes(key)} aria-label={t('Mark complete','Tamamlandı kimi qeyd et')+' '+(j+1)} onClick={()=>setChecks(old=>old.includes(key)?old.filter(x=>x!==key):[...old,key])}>{checks.includes(key)?<Check size={16}/>:j+1}</button><span>{t(...step)}</span></li>;})}</ol>{chapter.source&&<a className="desk-link" href={chapter.source} target="_blank" rel="noreferrer">{t('Official Binance guide','Rəsmi Binance təlimatı')} ↗</a>}</Card>)}
 {(page==='risk'||page==='trading')&&<Simulator t={t}/>}
 </div>;
}

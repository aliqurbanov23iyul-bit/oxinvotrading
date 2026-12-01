const backendOrigin='https://api.oxinvo.com';

function configuredOrigin(value) {
  try {
    const url=new URL(value);
    if(url.origin===backendOrigin&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash)return url.origin;
  }catch{}
  return null;
}
const methods=new Set(['GET','HEAD','POST','PUT','DELETE','PATCH']);
const inbound=['cookie','origin','content-type','x-requested-with','x-csrf-token'];
const outbound=['content-type','retry-after','www-authenticate'];

function offline(res) {
  return res.status(503).json({status:'offline',error:'Lokal OXINVO backend hazırda əlçatmazdır.'});
}

export function gateway(fetcher=fetch,{
  preview=process.env.VERCEL_ENV==='preview',
  upstream=process.env.API_UPSTREAM_URL??(process.env.VERCEL_ENV==='production'?'':backendOrigin)
}={}) {
  const origin=configuredOrigin(upstream);
  return async function handle(req,res) {
    res.setHeader('Cache-Control','no-store, private');
    const url=new URL(req.url,'https://oxinvo.com');
    const rawRoute=req.query?.__oxinvo_route;
    const captured=url.searchParams.getAll('__oxinvo_route').at(-1)??(Array.isArray(rawRoute)?rawRoute.at(-1):rawRoute);
    const path=url.pathname==='/api/gateway'&&captured?'/api/'+captured:url.pathname;
    url.searchParams.delete('__oxinvo_route');
    const params=path==='/api/market/chart'?['symbol','timeframe']:path==='/api/market/spark'?['symbol']:null;
    if(params){
      const clean=new URLSearchParams();
      for(const key of params){
        const fromUrl=url.searchParams.getAll(key);
        const fallback=req.query?.[key];
        const values=fromUrl.length?fromUrl:Array.isArray(fallback)?fallback:[fallback];
        for(const value of values)if(typeof value==='string')clean.append(key,value);
      }
      url.search=clean.toString();
    }
    if(!/^\/api(?:\/[a-z0-9_-]+)+\/?$/i.test(path))return res.status(404).json({error:'API route not found'});
    if(/^\/api\/ai\/key\/?$/i.test(path))return res.status(403).json({error:'Configure API keys on the local Windows backend.'});
    if(!methods.has(req.method))return res.status(405).json({error:'Method not allowed'});
    if(preview&&!['GET','HEAD'].includes(req.method))return res.status(403).json({error:'Preview is read-only against the production Windows backend.'});
    if(!origin)return offline(res);
    const headers={accept:'application/json'};
    for(const key of inbound)if(typeof req.headers[key]==='string')headers[key]=req.headers[key];
    const write=!['GET','HEAD'].includes(req.method);
    if(write&&req.body!==undefined&&!headers['content-type']?.toLowerCase().startsWith('application/json')) {
      return res.status(415).json({error:'Expected application/json'});
    }
    const body=write&&req.body!==undefined?(typeof req.body==='string'?req.body:JSON.stringify(req.body)):undefined;
    if(body&&Buffer.byteLength(body)>32768)return res.status(413).json({error:'Request too large'});
    try {
      const response=await fetcher(new URL(path+url.search,origin),{
        method:req.method,headers,body,redirect:'manual',
        signal:AbortSignal.timeout(path==='/api/health'?3500:55000)
      });
      if(req.method==='HEAD'&&response.ok)return res.status(response.status).end();
      if(response.status>=500||!response.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return offline(res);
      const payload=await response.text();
      for(const key of outbound)if(response.headers.get(key))res.setHeader(key,response.headers.get(key));
      const cookies=response.headers.getSetCookie();
      if(cookies.length)res.setHeader('Set-Cookie',cookies);
      return res.status(response.status).send(payload);
    }catch{return offline(res);}
  };
}
export default gateway();


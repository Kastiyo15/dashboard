// Shared transport primitives, not a universal sync engine or token manager.
export async function fetchJson(url,{timeout=15000,maxBytes=65536,fetcher=globalThis.fetch,signal,...options}={}) {
  const controller=new AbortController();
  const abort=()=>controller.abort(signal?.reason);
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(()=>controller.abort(),timeout);
  try {
    const r=await fetcher(url,{...options,signal:controller.signal});
    if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;e.retryAfter=r.headers?.get('retry-after');throw e;}
    // Limit during reading; do not trust Content-Length alone.
    if(!r.body?.getReader) throw new Error('Streaming response unavailable');
    const reader=r.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0,raw='';
    try {while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw new Error('Response too large');raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}
    catch(e){try {await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
    return JSON.parse(raw);
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export function backoff(attempt,{base=1000,cap=60000,random=Math.random}={}) {
  const exponent=Math.min(30,Math.max(0,Math.trunc(attempt)||0));
  const limit=Math.min(cap,base*2**exponent);
  return Math.round(limit*(0.5+0.5*Math.min(1,Math.max(0,random()))));
}

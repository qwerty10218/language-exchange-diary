import {CODE, MAX_BATCH, PAGE_SIZE, USERNAME, syncAccount, validSyncEvent} from '../src/sync-protocol.mjs';

const ENDPOINT='/v1/progress';
const MAX_BYTES=300000;
async function readRequest(request) {
  const reader=request.body?.getReader();
  if(!reader) throw new Error('Missing body');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0, body='';
  for(;;) {
    const {done,value}=await reader.read();
    if(done) return JSON.parse(body+decoder.decode());
    bytes+=value.byteLength;
    if(bytes>MAX_BYTES){await reader.cancel();throw new Error('Request too large');}
    body+=decoder.decode(value,{stream:true});
  }
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    const origin=request.headers.get('Origin');
    const origins=env.ALLOWED_ORIGINS.split(',');
    const headers={'Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
    if(origin&&origins.includes(origin)){
      headers['Access-Control-Allow-Origin']=origin;
      headers['Access-Control-Allow-Headers']='Authorization, Content-Type';
      headers['Access-Control-Allow-Methods']='POST, OPTIONS';
    }
    const reply=(body,status=200)=>Response.json(body,{status,headers});
    if(url.pathname!==ENDPOINT||url.search) return reply({error:'not_found'},404);
    if(origin&&!origins.includes(origin)) return reply({error:'origin'},403);
    if(request.method==='OPTIONS') return new Response(null,{status:204,headers});
    if(request.method!=='POST') return reply({error:'method'},405);
    const code=request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{48})$/)?.[1];
    if(!code||!CODE.test(code)) return reply({error:'invalid_sync_code'},401);
    let body;
    try {body=await readRequest(request);} catch {return reply({error:'invalid_body'},400);}
    if(!body||typeof body.username!=="string"||!USERNAME.test(body.username)||typeof body.create!=="boolean"||!Number.isSafeInteger(body.cursor)||body.cursor<0||
      !Array.isArray(body.events)||body.events.length>MAX_BATCH||!body.events.every(validSyncEvent)){
      return reply({error:'invalid_progress'},400);
    }
    const account=await syncAccount(body.username,code);
    try {
      if(!body.create||!body.events.some(e=>e.type==='baseline')){
        const known=await env.PROGRESS.prepare('SELECT 1 FROM progress_event WHERE account=? LIMIT 1').bind(account).first();
        if(!known)return reply({error:'account_not_found'},404);
      }
      const statements=body.events.map(e=>env.PROGRESS.prepare(
        'INSERT INTO progress_event (account,event_id,payload) VALUES (?,?,?) ON CONFLICT(account,event_id) DO NOTHING'
      ).bind(account,e.id,JSON.stringify(e)));
      statements.push(env.PROGRESS.prepare(
        'SELECT seq,payload FROM progress_event WHERE account=? AND seq>? ORDER BY seq LIMIT ?'
      ).bind(account,body.cursor,PAGE_SIZE+1));
      const rows=(await env.PROGRESS.batch(statements)).at(-1).results;
      const page=rows.slice(0,PAGE_SIZE);
      return reply({events:page.map(r=>JSON.parse(r.payload)),cursor:page.at(-1)?.seq??body.cursor,more:rows.length>PAGE_SIZE});
    } catch {
      return reply({error:'storage_unavailable'},503);
    }
  }
};

import {awardActivity, defaultGameState, localDateKey, rolloverDay, shiftDateKey} from './game-state.mjs';
import {gradeWord} from './quiz-model.mjs';
import {CODE, MAX_BATCH, USERNAME, syncAccount, validSyncEvent} from './sync-protocol.mjs';

export const LINK_KEY='language-exchange-diary:sync-link:v1';
export const CODE_KEY='language-exchange-diary:sync-code:v1';
const INBOX_KEY='language-exchange-diary:sync-inbox:v1';
const QUEUE='language-exchange-diary:sync-event:v1:';

export function generateSyncCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
}

function save(storage,key,value) {
  storage.setItem(key,JSON.stringify(value));
}

export function getSyncLink(storage) {
  const link=JSON.parse(storage.getItem(LINK_KEY) ?? 'null');
  if(link===null)return null;
  if(!USERNAME.test(link.username)||!/^[0-9a-f]{64}$/.test(link.account)||!validSyncEvent(link.baseline)||
    link.baseline.type!=='baseline') throw Error('invalid_local');
  return link;
}

export async function linkProgress(storage,username,code,records,game,cards) {
  username=username.trim().toLowerCase();
  code=code.trim().toLowerCase();
  if(!USERNAME.test(username)||!CODE.test(code)) throw Error('invalid_credentials');
  const account=await syncAccount(username,code);
  const current=getSyncLink(storage);
  if(current) {
    if(current.account!==account) throw Error('different_account');
    return current;
  }
  const {prefs,dailyGoalXp,version,...progress}=game;
  const baseline={id:crypto.randomUUID(),at:Date.now(),type:'baseline',records,game:progress,cards};
  if(!validSyncEvent(baseline))throw Error('invalid_local');
  const link={username,account,baseline};
  save(storage,LINK_KEY,link);
  return link;
}

export function queueProgress(storage,data) {
  if(!getSyncLink(storage)) return false;
  recordProgressEvent(storage,data);
  return true;
}

export function recordProgressEvent(storage,data) {
  const event={...data,id:crypto.randomUUID()};
  if(!validSyncEvent(event)) throw Error('invalid_local');
  save(storage,QUEUE+event.id,event);
  return true;
}

function getInbox(storage,link) {
  const inbox=JSON.parse(storage.getItem(INBOX_KEY)??'null');
  if(!inbox)return {account:link.account,cursor:0,events:[]};
  if(inbox.account!==link.account||!Number.isSafeInteger(inbox.cursor)||inbox.cursor<0||!Array.isArray(inbox.events)) {
    throw Error('invalid_local');
  }
  return inbox;
}
const unique=events=>[...new Map(events.map(event=>[event.id,event])).values()];
function pending(storage,link,inbox) {
  const seen=new Set(inbox.events.map(e=>e.id));
  const events=link.baseline?[link.baseline]:[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(key?.startsWith(QUEUE)){
      const event=JSON.parse(storage.getItem(key));
      if(!validSyncEvent(event)||key!==QUEUE+event.id)throw Error('invalid_local');
      events.push(event);
    }
  }
  return events.filter(event=>!seen.has(event.id));
}

async function sendProgress(send,endpoint,code,body) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
    return await send(endpoint,{
      method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal,
      headers:{'Content-Type':'application/json',...(code?{Authorization:'Bearer '+code}:{})},
      body:JSON.stringify(body),
    });
  }catch{
    throw Error('remote_unavailable');
  }finally{
    clearTimeout(timer);
  }
}

export async function checkSyncAccount(endpoint,rawUsername,rawCode) {
  const username=rawUsername.trim().toLowerCase();
  const code=rawCode.trim().toLowerCase();
  if(!USERNAME.test(username)||!CODE.test(code))throw Error('invalid_credentials');
  const response=await sendProgress(fetch,endpoint,code,{username,cursor:0,events:[],create:false});
  if(!response.ok)throw Error(response.status===404?'invalid_credentials':'remote_unavailable');
}
export async function exchangeProgress({storage,link,code,endpoint,send=fetch}) {
  if(await syncAccount(link.username,code)!==link.account) throw Error('invalid_credentials');
  return exchange(storage,link,(cursor,events)=>sendProgress(send,endpoint,code,{
    username:link.username,cursor,events,create:events.some(event=>event.type==='baseline'),
  }));
}

export function profileEndpoint(configured) {
  return configured ? new URL('/v2/profile',configured).href : null;
}

export async function findProfile(endpoint,username,create=false,send=fetch) {
  const response=await sendProgress(send,endpoint,null,{action:create?'create':'lookup',username});
  if(!response.ok)throw Error('remote_unavailable');
  const result=await response.json();
  if(result.username!==username||typeof result.exists!=='boolean')throw Error('invalid_response');
  return result.exists;
}

export function exchangeProfile({storage,username,endpoint,send=fetch}) {
  return exchange(storage,{account:username},(cursor,events)=>sendProgress(send,endpoint,null,{
    action:'sync',username,cursor,events,
  }));
}

async function exchange(storage,link,request) {
  for(let attempt=0;attempt<100;attempt++){
    const inbox=getInbox(storage,link);
    const batch=pending(storage,link,inbox).slice(0,MAX_BATCH);
    const response=await request(inbox.cursor,batch);
    if(!response.ok)throw Error('remote_unavailable');
    const page=await response.json();
    if(!Array.isArray(page.events)||!page.events.every(validSyncEvent)||!Number.isSafeInteger(page.cursor)||
      page.cursor<inbox.cursor||typeof page.more!=='boolean'||(page.more&&page.cursor===inbox.cursor))throw Error('invalid_response');
    const latest=getInbox(storage,link);
    const events=unique([...page.events,...latest.events]);
    const next={account:link.account,cursor:Math.max(page.cursor,latest.cursor),events};
    save(storage,INBOX_KEY,next);
    for(const event of page.events)storage.removeItem(QUEUE+event.id);
    const left=pending(storage,link,next);
    if(!page.more&&!left.length)return events;
    if(!page.more&&left.some(e=>batch.some(b=>b.id===e.id)))throw Error('missing_confirmation');
  }
  throw Error('more_pending');
}

const maxCounts=(a,b)=>Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,Math.max(a[k]??0,b[k]??0)]));
function mergeRecord(a,b) {
  if(!a)return b;
  const latest=(b.lastPracticed??-1)>(a.lastPracticed??-1)?b:a;
  const sameDate=a.lastPracticed!==null && b.lastPracticed!==null &&
    new Date(a.lastPracticed).toDateString()===new Date(b.lastPracticed).toDateString();
  const safer=sameDate && a.streak!==b.streak ? (a.streak<b.streak?a:b) : latest;
  const merged={...safer,correct:Math.max(a.correct,b.correct),wrong:Math.max(a.wrong,b.wrong),
    lastPracticed:latest.lastPracticed};
  if(a.hangulErrors||b.hangulErrors)merged.hangulErrors=maxCounts(a.hangulErrors??{},b.hangulErrors??{});
  return merged;
}

function mergeGame(a,b) {
  const latest=b.todayDate>a.todayDate?b:a;
  const history=[...new Set([...a.history,...b.history])].sort().slice(-30);
  const last=history.at(-1)??null;
  let streak=last?1:0;
  for(let i=history.length-1;i>0&&shiftDateKey(history[i],-1)===history[i-1];i--)streak++;
  for(const state of [a,b]) if(last===state.lastActiveDate)streak=Math.max(streak,state.streak);
  return {...a,todayDate:latest.todayDate,todayXp:a.todayDate===b.todayDate?Math.max(a.todayXp,b.todayXp):latest.todayXp,
    todayQuests:a.todayDate===b.todayDate?maxCounts(a.todayQuests,b.todayQuests):latest.todayQuests,
    totalXp:Math.max(a.totalXp,b.totalXp),writingCounts:maxCounts(a.writingCounts,b.writingCounts),
    history,lastActiveDate:last,streak,bestStreak:Math.max(streak,a.bestStreak,b.bestStreak)};
}

export function projectProgress(events,currentGame,now=Date.now()) {
  const ordered=unique(events).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
  let records={},cards={},game={...defaultGameState(ordered[0]?.at??now),prefs:currentGame.prefs,dailyGoalXp:currentGame.dailyGoalXp};
  for(const event of ordered.filter(e=>e.type==='baseline')) {
    for(const [id,r] of Object.entries(event.records))records[id]=mergeRecord(records[id],r);
    cards={...cards,...event.cards};
    game=mergeGame(game,event.game);
  }
  for(const event of ordered){
    if(event.type==='grade'){
      const original=records[event.word];
      if(original?.lastPracticed!=null&&event.at<original.lastPracticed){
        records[event.word]={...original,correct:original.correct+Number(event.correct),wrong:original.wrong+Number(!event.correct)};
      } else records=gradeWord(records,event.word,event.correct,event.at);
      if(event.errors.length){
        const errors={...records[event.word].hangulErrors};
        for(const glyph of new Set(event.errors))errors[glyph]=(errors[glyph]??0)+1;
        records[event.word]={...records[event.word],hangulErrors:errors};
      }
    } else if(event.type==='card'){
      cards[event.word]=event.status;
    } else if(event.type==='activity'){
      if(game.todayDate>localDateKey(event.at)){
        const day=game.todayDate,quests=game.todayQuests,xp=game.todayXp;
        const updated=awardActivity(game,event,event.at);
        const history=[...new Set([...game.history,...updated.history])].sort().slice(-30);
        game=mergeGame({...updated,todayDate:day,todayQuests:quests,todayXp:xp,history},game);
      } else game=awardActivity(game,event,event.at);
    }
  }
  return {records,cards,game:rolloverDay(game,now)};
}

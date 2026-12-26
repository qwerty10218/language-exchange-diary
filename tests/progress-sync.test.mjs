import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultGameState, localDateKey} from '../src/game-state.mjs';
import {gradeWord} from '../src/quiz-model.mjs';
import {exchangeProgress, generateSyncCode, linkProgress, projectProgress, queueProgress} from '../src/progress-sync.mjs';
import {validSyncEvent} from '../src/sync-protocol.mjs';

class Device {
  values=new Map();
  get length(){return this.values.size;}
  key(index){return [...this.values.keys()][index]??null;}
  getItem(key){return this.values.get(key)??null;}
  setItem(key,value){this.values.set(key,String(value));}
  removeItem(key){this.values.delete(key);}
}

const sendTo = remote => async (_url,request)=>{
  const body=JSON.parse(request.body);
  for(const event of body.events) if(!remote.some(e=>e.id===event.id))remote.push(event);
  const events=remote.slice(body.cursor,body.cursor+1);
  return Response.json({events,cursor:body.cursor+events.length,more:remote.length>body.cursor+events.length});
};
const date = day => new Date(2026,11,day,12).getTime();
const grade=(at,correct=true)=>({type:'grade',word:'ko-injeong',at,correct,errors:correct?[]:['정','ㅇ']});
const activity=at=>({type:'activity',at,xp:15,rounds:1,correct:1,strokes:0,writingId:null});

test('retry after committed response loss, two devices, direct evidence and check-in deduplication',async()=>{
 const a=new Device(),b=new Device(),cloud=[];
 const code=generateSyncCode(),game=defaultGameState(date(26));
 const legacy=gradeWord({},'ja-miru',true,date(24));
 const aLink=await linkProgress(a,'qa_learner',code,legacy,game,{});
 const bLink=await linkProgress(b,'qa_learner',code,{},game,{});
 const sync=(storage,link,send)=>exchangeProgress({storage,link,code,endpoint:'https://example.invalid',send});
 const send=sendTo(cloud);
 queueProgress(a,grade(date(26)));
 await assert.rejects(sync(a,aLink,async(...args)=>{await send(...args);throw Error('lost response');}));
 queueProgress(b,grade(date(26)+1000));
 queueProgress(a,activity(date(26)));
 queueProgress(b,activity(date(26)+1000));
 queueProgress(b,grade(date(27)));
 queueProgress(b,grade(date(27)+1000,false));
 queueProgress(b,{type:'card',word:'ja-miru',at:date(27),status:'forgotten'});
 const [eventsA,eventsB]=await Promise.all([sync(a,aLink,send),sync(b,bLink,send)]);
 assert.equal(new Set(cloud.map(e=>e.id)).size,cloud.length);
 const received=await sync(a,aLink,send);
 assert.ok(received.length>=eventsA.length&&received.length>=eventsB.length);
 const result=projectProgress(received,game,date(27)+2000);
 assert.equal(result.records['ja-miru'].correct,1);
 assert.equal(result.records['ko-injeong'].correct,3);
 assert.equal(result.records['ko-injeong'].wrong,1);
 assert.equal(result.records['ko-injeong'].streak,0);
 assert.equal(localDateKey(result.records['ko-injeong'].nextReview),localDateKey(date(28)));
 assert.deepEqual(result.records['ko-injeong'].hangulErrors,{'정':1,'ㅇ':1});
 assert.deepEqual(result.game.history,[localDateKey(date(26))]);
 assert.equal(result.game.totalXp,30);
 assert.equal(result.cards['ja-miru'],'forgotten');
 await assert.rejects(linkProgress(a,'other_learner',generateSyncCode(),{},game,{}),/different_account/);
});

test('replayed same-day correct answers advance at most once',()=>{
 const first={...grade(date(26)),id:crypto.randomUUID()};
 const same={...grade(date(26)+1000),id:crypto.randomUUID()};
 const next={...grade(date(27)+1000),id:crypto.randomUUID()};
 const game=defaultGameState(date(26));
 const result=projectProgress([next,first,same,first],game,date(27)+1100).records['ko-injeong'];
 assert.equal(result.streak,2);
 assert.equal(result.correct,3);
 assert.equal(localDateKey(result.nextReview),localDateKey(date(30)));
 assert.equal(validSyncEvent({...first,typed:'actual typed content'}),false);
});

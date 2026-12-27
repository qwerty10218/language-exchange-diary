import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProfileName,profileStorage} from '../src/study-profile.mjs';
import {exchangeProfile,findProfile,recordProgressEvent} from '../src/progress-sync.mjs';
import {projectProgress} from '../src/progress-sync.mjs';
import {defaultGameState} from '../src/game-state.mjs';

test('practice storage partitions names while guest never reads or writes the persistent store',()=>{
  const root=profileStorage(null,null);
  root.setItem('legacy','kept');
  const guest=profileStorage(root,null);
  const a=profileStorage(root,'gary'), b=profileStorage(root,'friend');
  assert.equal(normalizeProfileName(' Ｇａｒｙ '),'gary');
  assert.equal(normalizeProfileName('a:b'),null);
  assert.equal(normalizeProfileName('a'),null);
  assert.equal(normalizeProfileName('private@email.test'),null);
  guest.setItem('practice','volatile');
  a.setItem('practice','gary');
  b.setItem('practice','friend');
  assert.equal(a.getItem('practice'),'gary');
  assert.equal(b.getItem('practice'),'friend');
  assert.equal(guest.getItem('practice'),'volatile');
  assert.equal(profileStorage(root,null).getItem('practice'),null);
  assert.equal(root.getItem('practice'),null);
  assert.equal(a.getItem('legacy'),null);
  assert.equal(root.getItem('legacy'),'kept');
  assert.deepEqual([a.length,a.key(0),a.key(1)],[1,'practice',null]);
});

test('unprotected profile transport never forwards code or a legacy baseline and retries idempotently',async()=>{
  const a=profileStorage(null,null), b=profileStorage(null,null);
  const alias='test-user', date=Date.now(), rows=new Map();
  let created=false;
  const request=async (_url,options)=>{
    assert.equal(options.headers.Authorization,undefined);
    const payload=JSON.parse(options.body);
    assert.equal(payload.username,alias);
    if(payload.action==='lookup')return Response.json({username:alias,exists:created});
    if(payload.action==='create'){created=true;return Response.json({username:alias,exists:true});}
    for(const event of payload.events){assert.notEqual(event.type,'baseline');rows.set(event.id,event);}
    const events=[...rows.values()].slice(payload.cursor);
    return Response.json({events,cursor:payload.cursor+events.length,more:false});
  };
  const endpoint='https://example.invalid';
  assert.equal(await findProfile(endpoint,alias,false,request),false);
  assert.equal(created,false);
  assert.equal(await findProfile(endpoint,alias,true,request),true);
  recordProgressEvent(a,{type:'activity',at:date,rounds:1,correct:0,strokes:0,xp:10,writingId:'word:ko-injeong'});
  const sync=(storage,send=request)=>exchangeProfile({storage,username:alias,endpoint,send});
  await assert.rejects(sync(a,async(...args)=>{await request(...args);throw Error('lost reply');}));
  await sync(a);
  const result=projectProgress(await sync(b),defaultGameState(date),date);
  assert.equal(result.game.todayQuests.rounds,1);
  assert.equal(result.game.writingCounts['word:ko-injeong'],1);
  assert.equal(rows.size,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {points} from './path-samples.mjs';
import {createSwipeStroke} from '../src/swipe-stroke.mjs';
import {createScreenStroke} from '../src/screen-tracing.mjs';
import {composeSyllable} from '../src/hangul-blocks.mjs';
const characters=JSON.parse(fs.readFileSync(new URL('../data/writing-index.json',import.meta.url))).characters;
const space=side=>({toScreen:p=>({x:p.x*side/1024,y:p.y*side/1024}),contains:p=>p.x>=-100&&p.x<=1124&&p.y>=-100&&p.y<=1124});
function gesture(paths,index,input,side=280){
 const trace=createSwipeStroke(paths,index,space(side));trace.start(input[0]);input.slice(1).forEach(p=>trace.add(p));return trace.finish();
}
test('all available kana and hangul strokes accept one ordinary gesture, no wait',()=>{
 for(const c of characters.filter(c=>c.technicalStatus==='passed')){
  const paths=c.paths.map(points);
  for(let i=0;i<paths.length;i++)assert.equal(gesture(paths,i,paths[i]).ok,true,`${c.display}/${i}`);
 }
});
test('お second stroke accepts rapid sparse samples and realistic finger drift',()=>{
 const paths=characters.find(c=>c.display==='お').paths.map(points),path=paths[1];
 let passed=0,total=0;
 for(const side of [260,280,330,390])for(const count of [6,8,12,20,32])for(const offset of [0,8,15,22,30]){
  const input=Array.from({length:count},(_,i)=>{
   const j=Math.round(i*(path.length-1)/(count-1)),q=path[j],a=path[Math.max(0,j-2)],b=path[Math.min(path.length-1,j+2)],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);
   return{x:q.x-dy/l*offset*1024/side,y:q.y+dx/l*offset*1024/side};
  });
  const result=gesture(paths,1,input,side);total++;passed+=Number(result.ok);
  // Six samples + very large offset can erase the loop's shape entirely.
  // The other 96 normal/fast gestures must all pass; keep these four
  // deliberately extreme cases in the report rather than silently dropping them.
  const extreme=count===6&&((side===260&&offset===22)||([260,280,330].includes(side)&&offset===30));
  if(!extreme)assert.equal(result.ok,true,`${side}/${count}/${offset}`);
  else assert.equal(result.ok,false,`${side}/${count}/${offset} erased loop`);

 }
 assert.equal(passed,96);console.log({phoneMatrix:{passed,total,extremeRejected:total-passed}});
});
test('reject taps, wrong stroke, reverse, clear shortcut, incomplete and cancel',()=>{
 const paths=characters.find(c=>c.display==='お').paths.map(points),p=paths[1];
 for(const input of [p.slice(0,Math.floor(p.length*.4)),[p[0],p.at(-1)],p.slice().reverse(),paths[0],paths[2],Array.from({length:20},()=>p[0]),[...p.slice(0,Math.floor(p.length*.25)),...p.slice(Math.floor(p.length*.7))]]){
  assert.equal(gesture(paths,1,input).ok,false,`gesture ${input.length} start ${JSON.stringify(input[0])}`);
 }
 const t=createSwipeStroke(paths,1,space(280));t.start(p[0]);p.slice(1).forEach(q=>t.add(q));t.cancel();assert.equal(t.finish().ok,false);
});
test('a quick straight swipe can consist of only down and up, no dwell or charge',()=>{
 const p=[{x:200,y:500},{x:800,y:500}];
 assert.equal(gesture([p],0,p).ok,true);
 assert.equal(gesture([p],0,[p[0],{x:240,y:500}]).ok,false);
});

const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/o-stroke-2-touch-replay.json',import.meta.url)));
const fixtureSpace={...space(fixture.canvasPx),canvasPx:fixture.canvasPx};
function replay(make,input){
 const t=make(fixture.strokes,fixture.strokeIndex,fixtureSpace);let previous=0;
 t.start(input[0]);
 for(const p of input.slice(1)){
  t.add(p);assert.ok(t.progress>=previous-1e-9,'progress must not move backwards');previous=t.progress;
 }
 const result=t.finish();return {result,metrics:t.diagnostics};
}
test('recorded browser touch samples: normal and quick pass, scribble fails; old quick failure reproduced',()=>{
 const normal=replay(createSwipeStroke,fixture.normal.samples),fast=replay(createSwipeStroke,fixture.fast.samples),bad=replay(createSwipeStroke,fixture.scribble.samples);
 assert.equal(normal.result.ok,true);assert.equal(fast.result.ok,true);assert.equal(bad.result.ok,false);
 assert.ok(normal.metrics.coverage>=.85&&fast.metrics.coverage>=.85);
 const old=createScreenStroke(fixture.strokes,1,fixtureSpace);old.start(fixture.fast.samples[0]);fixture.fast.samples.slice(1).forEach(p=>old.add(p));
 assert.equal(old.finish().ok,false);assert.match(old.result.reason,/軌跡不連續/);
 // Same geometric trace, 16ms spacing: old bridge still locks at the
 // crossing. Thus the rejection is not attributable only to a long pause.
 const retimed=createScreenStroke(fixture.strokes,1,fixtureSpace),fast16=fixture.fast.samples.map((p,i)=>({...p,time:i*16}));
 retimed.start(fast16[0]);fast16.slice(1).forEach(p=>retimed.add(p));
 assert.equal(retimed.finish().ok,false);assert.ok(retimed.progress>.25&&retimed.progress<.4);
 console.log({recorded:{normal:normal.metrics.coverage,fast:fast.metrics.coverage,scribble:bad.metrics.coverage,beforeFast:old.result.reason}});
});
test('recorded o gesture can be replayed fast, slow, with two pauses and brief departure/rejoin',()=>{
 for(const interval of [16,120,600]){
  const r=replay(createSwipeStroke,fixture.fast.samples.map((p,i)=>({...p,time:i*interval})));
  assert.equal(r.result.ok,true,JSON.stringify(r));
 }
 const raw=fixture.normal.samples,paused=raw.flatMap((p,i)=>[p,...([5,12].includes(i)?[{...p,time:p.time+2500},{...p,time:p.time+5000}]:[])]).map((p,i)=>({...p,time:i*1000}));
 assert.equal(replay(createSwipeStroke,paused).result.ok,true);
 // Excursion is intentionally outside the scaled corridor, then returns to
 // the same point and continues. It earns no coverage but is not fatal.
 const i=8,p=raw[i],d=90*1024/fixture.canvasPx;
 const candidates=[{x:p.x-d,y:p.y},{x:p.x+d,y:p.y},{x:p.x,y:p.y-d},{x:p.x,y:p.y+d}];
 const nearest=q=>Math.min(...fixture.strokes[1].map(r=>Math.hypot(q.x-r.x,q.y-r.y)));
 const outside=candidates.sort((a,b)=>nearest(b)-nearest(a))[0];
 const moved=[...raw.slice(0,i+1),outside,p,...raw.slice(i+1)];
 const excursion=replay(createSwipeStroke,moved);
 assert.equal(excursion.result.ok,true,JSON.stringify(excursion));
 assert.ok(excursion.metrics.offRatio>0&&excursion.metrics.offRatio<=.25,JSON.stringify(excursion.metrics));
 console.log({excursion:{coverage:excursion.metrics.coverage,offRatio:excursion.metrics.offRatio}});
});
test('crossing and loop kana あ ぬ め る を: normal and sparse forward gestures pass, half and reverse reject',()=>{
 for(const glyph of ['あ','ぬ','め','る','を']){
  const paths=characters.find(c=>c.display===glyph).paths.map(points);
  for(let i=0;i<paths.length;i++){
   const p=paths[i];
   const input=Array.from({length:20},(_,j)=>p[Math.round(j*(p.length-1)/19)]);
   assert.equal(gesture(paths,i,p,338).ok,true,`${glyph}/${i} normal`);
   assert.equal(gesture(paths,i,input,338).ok,true,`${glyph}/${i} fast`);
   assert.equal(gesture(paths,i,p.slice(0,Math.floor(p.length/2)),338).ok,false,`${glyph}/${i} half`);
   assert.equal(gesture(paths,i,p.slice().reverse(),338).ok,false,`${glyph}/${i} reverse`);
  }
 }
});

test('85% coverage and near endpoint are both required; waiting alone never advances',()=>{
 const path=Array.from({length:101},(_,i)=>({x:100+i*8,y:512}));
 const t=createSwipeStroke([path],0,{...space(390),canvasPx:390});
 t.start(path[0]);for(let i=0;i<20;i++)t.add({...path[0],time:i*500});
 assert.equal(t.progress,0);assert.equal(t.readyToRelease,false);
 for(const p of path.slice(1,85))t.add(p);
 assert.ok(t.coverage<.85);assert.equal(t.readyToRelease,false);
 for(const p of path.slice(85,88))t.add(p);
 assert.ok(t.coverage>=.85);assert.equal(t.finish().ok,true);
});

test('all 330 available basic strokes reject reverse, half and wrong next stroke',()=>{
 let count=0;
 for(const c of characters.filter(c=>c.technicalStatus==='passed')){
  const paths=c.paths.map(points);
  for(let i=0;i<paths.length;i++){
   count++;const p=paths[i];
   assert.equal(gesture(paths,i,p.slice().reverse(),338).ok,false,`${c.display}/${i} reverse`);
   assert.equal(gesture(paths,i,p.slice(0,Math.max(2,Math.floor(p.length/2))),338).ok,false,`${c.display}/${i} half`);
   if(paths.length>1)assert.equal(gesture(paths,i,paths[(i+1)%paths.length],338).ok,false,`${c.display}/${i} wrong order`);
  }
 }
 assert.equal(count,330);
});

test('all 153 available Hangul syllable blocks accept 822 genuine strokes and reject half, reversed and wrong order',()=>{
 const report=JSON.parse(fs.readFileSync(new URL('../data/hangul-block-qa.json',import.meta.url))).characters;
 let count=0;
 for(const block of report){
  const paths=composeSyllable(block.display,characters).paths.map(points);
  for(let i=0;i<paths.length;i++){
   count++;const p=paths[i];
   assert.equal(gesture(paths,i,p,338).ok,true,`${block.display}/${i} normal`);
   assert.equal(gesture(paths,i,p.slice().reverse(),338).ok,false,`${block.display}/${i} reverse`);
   assert.equal(gesture(paths,i,p.slice(0,Math.max(2,Math.floor(p.length/2))),338).ok,false,`${block.display}/${i} half`);
   if(paths.length>1)assert.equal(gesture(paths,i,paths[(i+1)%paths.length],338).ok,false,`${block.display}/${i} wrong order`);
  }
 }
 assert.equal(report.length,153);assert.equal(count,822);
});

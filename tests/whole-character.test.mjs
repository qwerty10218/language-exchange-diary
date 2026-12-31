import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {points} from './path-samples.mjs';
import {judgeCharacter,prepareCharacterTemplate,createFixedFillTracker,judgeLooseStroke} from '../src/whole-character.mjs';
import {composeSyllable} from '../src/hangul-blocks.mjs';
const chars=JSON.parse(fs.readFileSync(new URL('../data/writing-index.json',import.meta.url))).characters.filter(c=>c.technicalStatus==='passed');
const blocks=JSON.parse(fs.readFileSync(new URL('../data/hangul-block-qa.json',import.meta.url))).characters.filter(c=>c.technicalStatus==='passed').map(c=>composeSyllable(c.display,chars));
const references=[...chars,...blocks].map(c=>({display:c.display,category:c.category,paths:c.paths.map(points),template:prepareCharacterTemplate(c.paths.map(points))}));
const lookup=display=>references.find(c=>c.display===display);
const candidates=c=>references.filter(other=>other.category===c.category&&other.display!==c.display&&other.paths.length===c.paths.length);
const judge=(c,strokes)=>judgeCharacter(strokes,c.template,candidates(c));
function sloppy(paths,{sx=.78,sy=.92,tx=94,ty=-45,wobble=22,skip=5}={}){
 return paths.map((p,i)=>p.filter((_,j)=>j%skip===0||j===p.length-1).map((q,j)=>({x:(q.x-512)*sx+512+tx+Math.sin(j*.71+i*1.9)*wobble,y:(q.y-512)*sy+512+ty+Math.cos(j*.48+i*.73)*wobble})));
}
test('all 132 base glyphs and 153 supported Hangul blocks accept complete correct ink',()=>{
 for(const c of references)assert.equal(judge(c,c.paths).ok,true,c.display);
});
test('お and curved kana accept whole normal, smaller offset and intentionally sloppy writing',()=>{
 for(const display of ['お','あ','ぬ','め','る','を']){
  const c=lookup(display);
  for(const variant of [{},{sx:.61,sy:.67,tx:130,ty:80,wobble:18,skip:7},{sx:1.01,sy:.83,tx:-52,ty:84,wobble:30,skip:4}]){
   const result=judge(c,sloppy(c.paths,variant));assert.ok(result.ok,`${display} ${JSON.stringify(result)}`);
  }
 }
});
test('clear missing, wrong, reverse and extra strokes produce specific feedback',()=>{
 const c=lookup('お');
 assert.equal(judge(c,c.paths.slice(0,-1)).code,'missing');
 assert.equal(judge(c,[...c.paths,c.paths[0]]).code,'extra');
 assert.equal(judge(c,[c.paths[0],c.paths[1].slice().reverse(),c.paths[2]]).code,'direction');
 for(const other of ['あ','を','さ','シ','ㅗ'])assert.equal(judge(c,lookup(other).paths).ok,false,other);
});
test('confusable characters are rejected, including same-count similar glyphs',()=>{
 for(const [target,wrong] of [['あ','お'],['お','あ'],['さ','き'],['た','な'],['ぬ','め'],['る','ろ'],['シ','ツ'],['ソ','ン'],['ㅗ','ㅜ'],['ㅏ','ㅓ'],['ㅡ','ㅣ'],['라','마'],['우','오']]){
  assert.equal(judge(lookup(target),lookup(wrong).paths).ok,false,`${target} <- ${wrong}`);
 }
});
test('sloppy Hangul letters and blocks are still accepted',()=>{
 for(const display of ['ㅗ','ㅏ','ㅇ','라','면','우','동','심','하','다']){
  const c=lookup(display);assert.ok(judge(c,sloppy(c.paths)).ok,display);
 }
});
test('sloppy wrong glyphs stay distinguishable from the expected character',()=>{
  for(const [target,wrong] of [['あ','お'],['お','あ'],['さ','き'],['た','な'],['ぬ','め'],['め','ぬ'],['る','ろ'],['ろ','る'],['シ','ツ'],['ツ','シ'],['ソ','ン'],['ン','ソ'],['ㅏ','ㅓ'],['ㅓ','ㅏ'],['ㅗ','ㅜ'],['ㅜ','ㅗ'],['라','마'],['오','우']]){
   for(const variant of [{},{sx:.65,sy:.82,tx:120,ty:40,wobble:25,skip:8}]){
    const result=judge(lookup(target),sloppy(lookup(wrong).paths,variant));
    assert.equal(result.ok,false,`${target} <- ${wrong} ${JSON.stringify(result)}`);
   }
  }
});
test('length is categorical: clearly directional straight strokes at 30–40% length pass',()=>{
 for(const [glyph,index] of [['ㅗ',1],['ㅏ',0],['ㅜ',0],['ㅓ',0]]){
   const c=lookup(glyph),target=c.paths[index],first=target[0];
   for(const scale of [.30,.40]){
     const shortened=target.map(p=>({x:first.x+(p.x-first.x)*scale,y:first.y+(p.y-first.y)*scale}));
     const ink=c.paths.map((p,i)=>i===index?shortened:p);
     const correct=judge(c,ink);
     assert.ok(correct.ok,`${glyph} shortened ${scale}: ${JSON.stringify(correct)}`);
     const reverse=judge(c,ink.map((p,i)=>i===index?[...p].reverse():p));
     assert.equal(reverse.code,'direction',`${glyph} reversed short ${scale}: ${JSON.stringify(reverse)}`);
   }
   const tap=judge(c,c.paths.map((p,i)=>i===index?[first,{x:first.x+1,y:first.y+1}]:p));
   assert.equal(tap.ok,false,`${glyph} tap`);
 }
});
test('short and long stroke categories still reject swapped dot/long strokes, a tap, and opposing direction',()=>{
 const c=lookup('シ'),start=c.paths[0][0],longStroke=c.paths[2],longStart=longStroke[0];
 const substituted=c.paths.map((p,i)=>i===0?longStroke.map(q=>({x:start.x+q.x-longStart.x,y:start.y+q.y-longStart.y})):p);
 assert.equal(judge(c,substituted).ok,false,'long curved stroke substituted for short mark');
 const tiny=c.paths.map((p,i)=>i===2?[p[0],{x:p[0].x+2,y:p[0].y+3}]:p);
 assert.equal(judge(c,tiny).code,'short','long stroke replaced with a tiny dot');
 const single=lookup('ㅣ'),first=single.paths[0][0];
 assert.equal(judge(single,[[first,{x:first.x,y:first.y+12}]]).ok,false,'single-stroke tap');
 assert.equal(judge(single,[single.paths[0].slice().reverse()]).code,'direction');
});

test('fixed visual fill follows straight, corner, curve and crossing strokes continuously at 20/40/60/80%',()=>{
 for(const [glyph,index] of [['ㅣ',0],['く',0],['お',1],['ㅇ',0],['シ',2]]){
  const c=lookup(glyph),ref=c.paths[index],tracker=createFixedFillTracker(ref,ref[0]);
  for(let j=1;j<=20;j++){const p=ref[Math.round((ref.length-1)*j/20)];const before=tracker.progress;tracker.add(p);assert.ok(tracker.progress>=before);if(j%4===0)assert.ok(Math.abs(tracker.progress-j/20)<.045,`${glyph}: ${tracker.progress}`);}
 }
});
test('visual fill cannot jump at a crossing, or advance without movement; release judge independent',()=>{
 const c=lookup('お'),ref=c.paths[1],tracker=createFixedFillTracker(ref,ref[0]);const total=ref.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-ref[i].x,p.y-ref[i].y),0);
 const q=ref[Math.floor(ref.length*.2)];tracker.add(q);const before=tracker.progress;tracker.add(q);assert.equal(tracker.progress,before);
 // Coarse diagonal event over the returning loop never jumps more than movement allows.
 const next=ref[Math.floor(ref.length*.82)],distance=Math.hypot(next.x-q.x,next.y-q.y);tracker.add(next);assert.ok(tracker.progress-before<=1.28*distance/total+.002);
 const v=lookup('ㅣ'),p=v.paths[0],first=p[0],partial=p.map(q=>({x:first.x+.3*(q.x-first.x),y:first.y+.3*(q.y-first.y)}));
 const visual=createFixedFillTracker(p,first);partial.forEach(q=>visual.add(q));assert.ok(visual.progress<.4);assert.ok(judgeLooseStroke(partial,v.paths,0).ok);assert.equal(judgeLooseStroke([...partial].reverse(),v.paths,0).ok,false);
});

test('loose release rejects omitted bends and loop chords while allowing smaller/rounded shape and incomplete circle',()=>{
 for(const [glyph,index] of [['く',0],['ㄹ',0],['お',1],['ㅇ',0]]){
  const c=lookup(glyph),p=c.paths[index],subsets=[[p[0],p.at(-1)],p.slice(0,Math.ceil(p.length*.5)),[...p.slice(0,Math.ceil(p.length*.25)),...p.slice(Math.floor(p.length*.75))]];
  for(const raw of subsets)assert.equal(judgeLooseStroke(raw,c.paths,index).ok,false,`${glyph} shortcut`);
  // Retain a genuine shorter/rounded pen shape, including a 270–300 degree circle.
  for(const fraction of [.75,.833])assert.ok(judgeLooseStroke(p.slice(0,Math.ceil(p.length*fraction)),c.paths,index).ok,`${glyph} shortened tail`);
  const origin=p[0],smaller=p.map(q=>({x:origin.x+.30*(q.x-origin.x),y:origin.y+.30*(q.y-origin.y)}));assert.ok(judgeLooseStroke(smaller,c.paths,index).ok,`${glyph} smaller full shape`);
  const sparse=p.filter((_,i)=>i%Math.max(1,Math.floor(p.length/24))===0||i===p.length-1),rounded=sparse.map((q,i)=>{if(i===0||i===sparse.length-1)return q;return{x:(sparse[i-1].x+2*q.x+sparse[i+1].x)/4,y:(sparse[i-1].y+2*q.y+sparse[i+1].y)/4}});assert.ok(judgeLooseStroke(rounded,c.paths,index).ok,`${glyph} rounded`);
 }
});
test('ㅎ and 한/험 family top diagonal accepts sparse short directional marks, rejects reversal, dots and jitter',()=>{
 for(const glyph of ['ㅎ','한','험','형','함']){
  // 한 is composed directly from the unchanged official ㅎ constituent; it is
  // not necessary to insert this syllable into a different vocabulary pool.
  const c=lookup(glyph)??{paths:composeSyllable(glyph,chars).paths.map(points)},p=c.paths[0],first=p[0];
  for(const scale of [.12,.18,.25,.30])for(const sparse of [[p[0],p.at(-1)],[p[0],p[Math.floor(p.length/2)],p.at(-1)]]){
   const raw=sparse.map(q=>({x:first.x+71+(q.x-first.x)*scale,y:first.y-44+(q.y-first.y)*scale}));
   assert.ok(judgeLooseStroke(raw,c.paths,0).ok,`${glyph}: ${scale} sparse ${raw.length}`);assert.equal(judgeLooseStroke([...raw].reverse(),c.paths,0).ok,false,`${glyph} reverse`);
  }
  for(const raw of [[first],[first,{x:first.x+1,y:first.y+1}],[first,{x:first.x+5,y:first.y+5},first]])assert.equal(judgeLooseStroke(raw,c.paths,0).ok,false,`${glyph} tap or jitter`);
 }
});
test('full supported stroke matrix retains v3-style tolerances including short shape, wobble and left/right skew',()=>{
 for(const c of references)for(let i=0;i<c.paths.length;i++)for(const [sx,sy,wobble,skew] of [[1,1,0,0],[.3,.3,0,0],[.78,.92,12,0],[.61,.67,18,0],[1.01,.83,16,0],[.8,.9,0,.18],[.8,.9,0,-.18]]){
  const p=c.paths[i],raw=p.filter((_,j)=>j%4===0||j===p.length-1).map((q,j)=>({x:(q.x-512)*sx+(q.y-512)*skew+512+94+Math.sin(j*.71+i*1.9)*wobble,y:(q.y-512)*sy+512-45+Math.cos(j*.48+i*.73)*wobble}));
  const result=judgeLooseStroke(raw,c.paths,i);assert.ok(result.ok,`${c.display} ${i} ${sx}/${sy}/${wobble}/${skew}: ${result.reason}`);
 }
});

test('fixed-fill early right-to-down-left corner keeps moving without jumping, and full strokes stay on reference',()=>{
 for(const [glyph,index] of [['ㅉ',0],['ㅉ',2],['ㅈ',0],['주',0],['ス',0]]){
  const c=lookup(glyph),ref=c.paths[index];
  for(const scale of [1,.9,.65,.4]){
   const tracker=createFixedFillTracker(ref,ref[0]),total=ref.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-ref[i].x,p.y-ref[i].y),0);let previous=ref[0],last=0;
   for(let j=1;j<=40;j++){const p=ref[Math.round((ref.length-1)*j/40)],raw={x:ref[0].x+(p.x-ref[0].x)*scale,y:ref[0].y+(p.y-ref[0].y)*scale};tracker.add(raw);const progress=tracker.progress;assert.ok(progress>=last);assert.ok(progress-last<=1.28*Math.hypot(raw.x-previous.x,raw.y-previous.y)/total+.002);if(scale===1)assert.ok(Math.abs(progress-j/40)<.04,`${glyph} exact ${j}: ${progress}`);if(scale===.65&&j>=20)assert.ok(progress-last>.004,`${glyph} stalled after corner ${j}`);last=progress;previous=raw;}
   if(scale===.65)assert.ok(tracker.progress>.68&&tracker.progress<.9,`${glyph} short shape fill ${tracker.progress}`);
  }
 }
});


// Exact private V5 published tracker used only in isolated regression comparison.
function publishedV5Tracker(reference,start){
 const h=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function fe(e,t){let n=e.filter((t,n)=>n===0||h(t,e[n-1])>.001),r=[0];for(let e=1;e<n.length;e++)r.push(r[e-1]+h(n[e-1],n[e]));let i=r.at(-1)||1,a=n[0]??t,o={x:t.x-a.x,y:t.y-a.y},s=0,c={...t},l=0,u=n.reduce((e,t,r)=>t.x>n[e].x?r:e,0),d=n[u],f=n.at(-1),p=r[u]??0,m=d&&a?{x:d.x-a.x,y:d.y-a.y}:{x:0,y:0},g=d&&f?{x:f.x-d.x,y:f.y-d.y}:{x:0,y:0},_=Math.hypot(m.x,m.y),v=Math.hypot(g.x,g.y),y=p/i>.14&&p/i<.64&&m.x>0&&Math.abs(m.y)<m.x*.52&&_>p*.86&&g.x<0&&g.y>0&&v>(i-p)*.72,b=!1,x=e=>{e=Math.max(0,Math.min(i,e));let t=0,o=r.length-1;for(;o-t>1;){let n=t+o>>1;r[n]<=e?t=n:o=n}let s=n[t],c=n[Math.min(t+1,n.length-1)]??s;if(!s)return a;let l=(e-r[t])/(r[Math.min(t+1,r.length-1)]-r[t]||1);return{x:s.x+(c.x-s.x)*l,y:s.y+(c.y-s.y)*l}},S=Array.from({length:22},(e,t)=>.25+t*.05).flatMap(e=>[-.25,0,.25].map(t=>({scale:e,shear:t,phase:0,error:0,weight:0,initialDot:0,initialWeight:0,badRun:0,rejected:!1}))),C=0,ee=!1,w=(e,n)=>{C+=n;let r=e.x-c.x,o=e.y-c.y,s=!1;for(let c of S){if(c.rejected)continue;let l=c.scale,u=c.shear,d=c.phase,f=d+Math.hypot(r-u*o,o)/l;if(c.phase=f,d>=i||f>i*1.035){c.rejected=!0;continue}let p=x(d),m=x(f),g=(m.x-p.x+u*(m.y-p.y))*l,_=(m.y-p.y)*l,v=Math.hypot(g,_);if(v<n*.12)continue;let y=(r*g+o*_)/(n*v),b={x:t.x+(m.x-a.x+u*(m.y-a.y))*l,y:t.y+(m.y-a.y)*l},S=Math.max(9,i*l*.06),C=h(e,b)/S;c.error+=n*(Math.min(5,C)+(1-y)*.75),c.weight+=n,d<i*.1&&(c.initialDot+=n*y,c.initialWeight+=n),y<.05||C>1.7?c.badRun+=n:c.badRun=Math.max(0,c.badRun-n),c.badRun>Math.max(8,i*l*.055)?c.rejected=!0:y>.5&&C<.9&&c.error/c.weight<.8&&c.initialDot/c.initialWeight>.45&&(s=!0)}return s},T=e=>{let t=h(c,e);if(t<.01)return;let a={x:e.x-o.x,y:e.y-o.y},u=Math.min(i,s+t*1.28),d=Math.min(i,u+12),f=Math.max(0,s-10);for(;l+1<r.length-1&&r[l+1]<f;)l++;let m=s,_=1/0;for(let e=l;e+1<n.length&&r[e]<=d;e++){let t=n[e],i=n[e+1],o=r[e+1]-r[e];if(o<=0||r[e+1]<f)continue;let c=Math.max(0,(f-r[e])/o),l=Math.min(1,(d-r[e])/o),u=i.x-t.x,p=i.y-t.y,g=Math.max(c,Math.min(l,((a.x-t.x)*u+(a.y-t.y)*p)/(o*o))),v=r[e]+g*o,y=h(a,{x:t.x+g*u,y:t.y+g*p})+.035*Math.abs(v-s);y<_&&(_=y,m=v)}let x=l;for(;x+1<r.length-1&&r[x+1]<s;)x++;let S=n[x],T=n[x+1],E=0;if(S&&T){let t=h(S,T);t>0&&(E=Math.max(0,((e.x-c.x)*(T.x-S.x)+(e.y-c.y)*(T.y-S.y))/t)*.65)}if(y&&v>0){let n=e.x-c.x,r=e.y-c.y,a=(n*g.x+r*g.y)/(v*t);!b&&s>=p*.22&&s<p-Math.max(t*2,i*.025)&&m-s<t*.3&&n<-.04*t&&r>.22*t&&a>.45&&(b=!0),b&&a>.25&&r>0&&n<t*.12&&(E=Math.max(E,t*1.18))}let te=w(e,t);te&&s>=Math.min(8,i*.04)&&C>i*.04&&m-s<t*.6&&E<t*.6&&s<C*1.02&&(E=Math.max(E,Math.min(t*1.08,C*1.04-s)),ee=!0),ee&&!te&&(m=s,E=0),s=Math.min(u,Math.max(s,m,s+E)),c={...e}};return{get progress(){return Math.min(1,s/i)},add(e){if(!Number.isFinite(e.x)||!Number.isFinite(e.y))return;let t={...c},n=h(t,e),r=Math.max(1,Math.ceil(n/8));for(let n=1;n<=r;n++)T({x:t.x+(e.x-t.x)*n/r,y:t.y+(e.y-t.y)*n/r})}}}
 return fe(reference,start);
}
function compareV5(ref,raw,label){
 const actual=createFixedFillTracker(ref,raw[0]),expected=publishedV5Tracker(ref,raw[0]);
 let prior=0;
 const total=ref.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-ref[i].x,p.y-ref[i].y),0)||1;
 for(let i=1;i<raw.length;i++){
  actual.add(raw[i]);expected.add(raw[i]);
  assert.ok(Math.abs(actual.progress-expected.progress)<1e-11,label+' at '+i);
  assert.ok(actual.progress>=prior,label+' reverse');
  assert.ok(actual.progress-prior<=1.28*Math.hypot(raw[i].x-raw[i-1].x,raw[i].y-raw[i-1].y)/total+.002,label+' movement cap');
  prior=actual.progress;
 }
}
test('restored V5 matches published reference on all supported stroke paths and six size/shear variants',()=>{
 let n=0;
 for(const c of references)for(const [i,ref] of c.paths.entries())for(const [scale,shear] of [[1,0],[.65,0],[.4,0],[.6,.25],[.75,-.25],[.9,0]]){
  const a=ref[0];const raw=ref.filter((_,j)=>j%3===0||j===ref.length-1).map(q=>({x:a.x+77+(q.x-a.x+shear*(q.y-a.y))*scale,y:a.y-35+(q.y-a.y)*scale}));
  compareV5(ref,raw,c.display+'/'+i+'/'+scale+'/'+shear);n++;
 }
 assert.equal(n,6912);
});
test('V5 equivalence on dense bends, circles, crossings and stationary events',()=>{
 for(const [glyph,index] of [['ㅁ',0],['ㄴ',0],['ㄹ',0],['ㅉ',0],['ㅇ',0],['お',1],['ㅎ',0]]){
  const c=lookup(glyph),ref=c.paths[index],a=ref[0];
  const raw=ref.flatMap(q=>{const z={x:a.x+(q.x-a.x)*.55,y:a.y+(q.y-a.y)*.55};return [z,z]});
  compareV5(ref,raw,glyph);
 }
});
test('V5 equivalence for backward, wrong shape, skip corners and coarse events',()=>{
 for(const [glyph,index] of [['ㅁ',0],['ㄹ',0],['ㅇ',0],['お',1],['シ',2]]){
  const c=lookup(glyph),ref=c.paths[index];
  for(const raw of [[...ref].reverse(),[ref[0],ref.at(-1)],ref.filter((_,i)=>i%12===0||i===ref.length-1),[ref[0],ref[0],{x:ref[0].x+70,y:ref[0].y-80},ref[0]]])compareV5(ref,raw,glyph);
 }
});

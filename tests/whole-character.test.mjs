import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {points} from './path-samples.mjs';
import {judgeCharacter,prepareCharacterTemplate} from '../src/whole-character.mjs';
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

import fs from 'node:fs';
import {points} from '../tests/path-samples.mjs';
import {judgeCharacter,prepareCharacterTemplate} from '../src/whole-character.mjs';
import {composeSyllable} from '../src/hangul-blocks.mjs';
const chars=JSON.parse(fs.readFileSync('./data/writing-index.json')).characters.filter(c=>c.technicalStatus==='passed');
const blocks=JSON.parse(fs.readFileSync('./data/hangul-block-qa.json')).characters.filter(c=>c.technicalStatus==='passed').map(c=>composeSyllable(c.display,chars));
const refs=[...chars,...blocks].map(c=>({display:c.display,category:c.category,paths:c.paths.map(points),template:prepareCharacterTemplate(c.paths.map(points))}));
const stats={};const errs=[],sloppyFails=[];
for(const c of refs){
 const s=stats[c.category]??={wrong:0,rejected:0,sloppy:0,sloppyAccepted:0};
 const rivals=refs.filter(other=>other.category===c.category&&other.display!==c.display&&other.paths.length===c.paths.length);
 for(const other of rivals){
  const r=judgeCharacter(other.paths,c.template,[other]);s.wrong++;s.rejected+=+!r.ok;if(r.ok)errs.push([c.display,other.display,+r.score.toFixed(4)]);
 }
 const input=c.paths.map((p,i)=>p.filter((_,j)=>j%5===0||j===p.length-1).map((q,j)=>({x:(q.x-512)*.78+512+94+Math.sin(j*.71+i*1.9)*22,y:(q.y-512)*.92+512-45+Math.cos(j*.48+i*.73)*22})));
 const r=judgeCharacter(input,c.template,rivals);s.sloppy++;s.sloppyAccepted+=+r.ok;if(!r.ok)sloppyFails.push([c.display,r.code,r.score,r.matched]);
}
console.log(JSON.stringify({stats,errs,sloppyFails},null,2));
if(errs.length||sloppyFails.length)process.exitCode=1;

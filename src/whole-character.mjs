// Whole-character template recognition. Nothing is judged until submit.
// Match an ordered sequence of strokes, normalizing the *whole* glyph (never
// each stroke separately for position). No screen-coordinate track or timing.
import {distance,resample} from './stroke-engine.mjs';

const SAMPLES=32;
const pathLength=p=>p.slice(1).reduce((n,q,i)=>n+distance(q,p[i]),0);
function normalize(strokes){
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const stroke of strokes)for(const p of stroke){
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return null;
    minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);
  }
  const width=maxX-minX,height=maxY-minY,scale=Math.max(width,height);
  if(!Number.isFinite(scale)||scale<12)return null;
  // Keep relative positions and orientation but remove whole-glyph translation
  // and size. A bounded aspect-ratio adjustment is applied during comparison.
  const center={x:(minX+maxX)/2,y:(minY+maxY)/2};
  return {width:width/scale,height:height/scale,scale,
    strokes:strokes.map(stroke=>{
      const normalized=stroke.map(p=>({x:(p.x-center.x)/scale,y:(p.y-center.y)/scale}));
      // resample() expects length >= 1; resampling in original units avoids that
      // condition with unit-sized normalized strokes.
      const samples=resample(stroke,SAMPLES).map(p=>({x:(p.x-center.x)/scale,y:(p.y-center.y)/scale}));
      return {samples,length:pathLength(normalized)};
    })};
}
const capped=n=>Math.max(.66,Math.min(1.5,n));
function adapted(actual,target){
  // Allow moderately wider/narrower handwriting, not arbitrary stretching of
  // a horizontal line into a vertical one. Uniform scaling already handled.
  const sx=capped(target.width/Math.max(.06,actual.width)),sy=capped(target.height/Math.max(.06,actual.height));
  return actual.strokes.map(s=>{
    const samples=s.samples.map(p=>({x:p.x*sx,y:p.y*sy}));
    return {samples,length:pathLength(samples)};
  });
}
const center=p=>({x:p.reduce((a,b)=>a+b.x,0)/p.length,y:p.reduce((a,b)=>a+b.y,0)/p.length});
function dtw(a,b){
  let row=new Float64Array(b.length+1).fill(Infinity);row[0]=0;
  for(let i=1;i<=a.length;i++){
    const next=new Float64Array(b.length+1).fill(Infinity);
    for(let j=1;j<=b.length;j++){
      const d=distance(a[i-1],b[j-1]);
      next[j]=d+Math.min(row[j-1],row[j]+.012,next[j-1]+.012);
    }
    row=next;
  }
  return row[b.length]/Math.max(a.length,b.length);
}
function metrics(a,b){
  if(!a.samples.length||!b.samples.length)return {cost:Infinity,ratio:0,reversed:false,local:Infinity,end:Infinity};
  const p=a.samples,q=b.samples;
  const f=dtw(p,q),endpoint=(distance(p[0],q[0])+distance(p.at(-1),q.at(-1)))/2;
  const ap=center(p),bp=center(q),localP=p.map(t=>({x:t.x-ap.x,y:t.y-ap.y})),localQ=q.map(t=>({x:t.x-bp.x,y:t.y-bp.y}));
  const forward=dtw(localP,localQ),reverse=dtw([...localP].reverse(),localQ);
  const ratio=a.length/Math.max(.001,b.length);
  // Center only for the directional diagnostic: comparing the whole-glyph
  // coordinates above preserves the stroke's relative position.
  const reversed=reverse+.018*Math.max(.25,Math.min(1,b.length))<forward*.65
    && forward>Math.min(.045,b.length*.22);
  return {cost:f+.22*endpoint+.11*Math.min(.5,Math.abs(Math.log(Math.max(.02,ratio)))) ,
    local:forward,end:endpoint,ratio,reversed};
}
function compare(actual,target){
  const a=adapted(actual,target);
  const details=a.map((s,i)=>metrics(s,target.strokes[i]));
  return {details,score:details.reduce((sum,m)=>sum+m.cost,0)/details.length};
}
const fail=(code,reason,extra={})=>({ok:false,code,reason,...extra});
export function prepareCharacterTemplate(strokes){return normalize(strokes);}
export function judgeCharacter(strokes,reference,alternatives=[]){
  const target=Array.isArray(reference)?normalize(reference):reference;
  if(!target)return fail('reference','這個字的參考筆畫資料不足，請改練其他字。');
  const expected=target.strokes.length,actualCount=strokes.length;
  if(actualCount<expected)return fail('missing',`少了 ${expected-actualCount} 筆：這個字應有 ${expected} 筆，目前 ${actualCount} 筆。`);
  if(actualCount>expected)return fail('extra',`多了 ${actualCount-expected} 筆：這個字應有 ${expected} 筆，目前 ${actualCount} 筆。`);
  const actual=normalize(strokes);
  if(!actual)return fail('empty','筆跡太短，請寫出完整的字。');
  const result=compare(actual,target), {details,score}=result;
  for(let i=0;i<details.length;i++){
    const m=details[i];
    if(m.reversed)return fail('direction',`第 ${i+1} 筆方向相反，請從另一端開始。`,{stroke:i+1,score});
    if(m.ratio<.32)return fail('short',`第 ${i+1} 筆太短，請寫完整。`,{stroke:i+1,score});
    if(m.ratio>2.2)return fail('long',`第 ${i+1} 筆畫得太長或多繞了一圈，請確認字形。`,{stroke:i+1,score});
  }
  // The nearest materially better template distinguishes other letters even
  // when their strokes look broadly similar. Equivalent variants and noisy
  // ties don't fail the target. Only compare same-count templates.
  let best=null;
  for(const candidate of alternatives){
    const other=candidate.template;
    if(!other||other.strokes.length!==expected)continue;
    const match=compare(actual,other);
    if(match.details.some(m=>m.reversed||m.ratio<.32||m.ratio>2.2))continue;
    if(!best||match.score<best.score)best={...match,display:candidate.display};
  }
  if(best&&score-best.score>.035&&best.score<score*.65&&best.score<.16)
    return fail('other',`整體字形較像「${best.display}」，請確認各筆的相對位置與方向。`,{score,matched:best.display});
  const bad=details.findIndex(m=>m.cost>.31||m.end>.35);
  if(bad>=0||score>.19){
    const i=bad>=0?bad:details.reduce((worst,m,i)=>m.cost>details[worst].cost?i:worst,0);
    return fail('shape',`第 ${i+1} 筆的形狀或相對位置差異較大，請對照整字或觀看筆順。`,{stroke:i+1,score});
  }
  return {ok:true,code:'accepted',reason:'整字辨識通過！',score};
}

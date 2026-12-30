// Whole-character recognition. Nothing is judged before the final stroke release.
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
  if(!Number.isFinite(scale)||scale<20)return null;
  // Keep relative positions and orientation but remove whole-glyph translation
  // and size. A bounded aspect-ratio adjustment is applied during comparison.
  const center={x:(minX+maxX)/2,y:(minY+maxY)/2};
  return {width:width/scale,height:height/scale,scale,center,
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
function metrics(a,b,maxA,maxB,canShorten){
  if(!a.samples.length||!b.samples.length)return {cost:Infinity,ratio:0,reversed:false,tooShort:true,tooLong:false,local:Infinity,end:Infinity};
  const p=a.samples,q=b.samples;
  const f=dtw(p,q),endpoint=(distance(p[0],q[0])+distance(p.at(-1),q.at(-1)))/2;
  const ap=center(p),bp=center(q);
  const localP=p.map(t=>({x:(t.x-ap.x)/Math.max(.001,a.length),y:(t.y-ap.y)/Math.max(.001,a.length)}));
  const localQ=q.map(t=>({x:(t.x-bp.x)/Math.max(.001,b.length),y:(t.y-bp.y)/Math.max(.001,b.length)}));
  const forward=dtw(localP,localQ),reverse=dtw([...localP].reverse(),localQ);
  const ratio=a.length/Math.max(.001,b.length);
  // Independent size normalization is for gross stroke type and direction
  // only. The character score below still uses whole-glyph relative placement.
  const reversed=reverse+.025<forward*.65&&forward>.095;
  const tinyReference=b.length<.20&&b.length/maxB<.24;
  const tinyActual=a.length<.10&&a.length/maxA<.13;
  // A stroke can be one third of the demonstrated length yet still be a
  // distinct long mark. Reject long strokes reduced to tiny taps/slivers,
  // rather than requiring any fixed percentage of the sample trajectory.
  // Very tiny reference marks may stay tiny; they still require actual motion.
  const tooShort=(!tinyReference&&tinyActual)||(tinyReference&&a.length<.012);
  const tooLong=(tinyReference&&a.length/maxA>.54&&a.length>.28&&ratio>2)
    ||(ratio>3.1&&a.length>maxA*.40);
  const position=Math.min(...q.map(t=>distance(ap,t)));
  const lengthPenalty=.085*Math.min(.5,Math.abs(Math.log(Math.max(.02,ratio))));
  const regular=f+.16*endpoint+lengthPenalty;
  // For a clearly shorter but recognizable stroke, directional/shape type
  // and relative location are decisive; endpoint or path coverage is not.
  const shortened=canShorten&&ratio<.68&&!tooShort&&!reversed&&forward<.15&&position<.28;
  const relaxed=.50*position+.36*forward+.025*Math.min(1,Math.abs(Math.log(Math.max(.02,ratio))));
  return {cost:shortened?Math.min(regular,relaxed):regular,
    local:forward,end:endpoint,ratio,reversed,tooShort,tooLong,shortened};
}
function compare(actual,target){
  const fit=a=>{
    const maxA=Math.max(.001,...a.map(s=>s.length)),maxB=Math.max(.001,...target.strokes.map(s=>s.length));
    const details=a.map((s,i)=>metrics(s,target.strokes[i],maxA,maxB,target.strokes.length>1));
    return {details,score:details.reduce((sum,m)=>sum+m.cost,0)/details.length};
  };
  const normalized=fit(adapted(actual,target));
  if(target.strokes.length===1)return normalized;
  // A short individual stroke can shrink the glyph bounds far more than
  // intended and distort the normalized position of all the other strokes.
  // The learner also sees a hollow reference in the same canvas; try a
  // canvas-relative alignment without any obligation to stay on its outline.
  const scale=actual.scale/target.scale,dx=(actual.center.x-target.center.x)/target.scale,dy=(actual.center.y-target.center.y)/target.scale;
  const canvas=fit(actual.strokes.map(s=>{const samples=s.samples.map(p=>({x:p.x*scale+dx,y:p.y*scale+dy}));return {samples,length:pathLength(samples)};}));
  return canvas.score<normalized.score?canvas:normalized;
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
  const tap=strokes.findIndex(p=>pathLength(p)<8);
  if(tap>=0)return fail('short',`第 ${tap+1} 筆像點一下，請寫成有方向的筆畫。`,{stroke:tap+1});
  const result=compare(actual,target), {details,score}=result;
  for(let i=0;i<details.length;i++){
    const m=details[i];
    if(m.reversed)return fail('direction',`第 ${i+1} 筆方向相反，請從另一端開始。`,{stroke:i+1,score});
    if(m.tooShort)return fail('short',`第 ${i+1} 筆像點一下，請寫成有方向的筆畫。`,{stroke:i+1,score});
    if(m.tooLong)return fail('long',`第 ${i+1} 筆應較短，或多繞了筆畫，請確認長短與方向。`,{stroke:i+1,score});
  }
  // The nearest materially better template distinguishes other letters even
  // when their strokes look broadly similar. Equivalent variants and noisy
  // ties don't fail the target. Only compare same-count templates.
  let best=null;
  for(const candidate of alternatives){
    const other=candidate.template;
    if(!other||other.strokes.length!==expected)continue;
    const match=compare(actual,other);
    if(match.details.some(m=>m.reversed||m.tooShort||m.tooLong))continue;
    if(!best||match.score<best.score)best={...match,display:candidate.display};
  }
  if(best&&((best.score<.006&&score-best.score>.009)||(score-best.score>.035&&best.score<score*.65&&best.score<.16)))
    return fail('other',`整體字形較像「${best.display}」，請確認各筆的相對位置與方向。`,{score,matched:best.display});
  const bad=details.findIndex(m=>m.cost>.31||(!m.shortened&&m.end>.42));
  if(bad>=0||score>.19){
    const i=bad>=0?bad:details.reduce((worst,m,i)=>m.cost>details[worst].cost?i:worst,0);
    return fail('shape',`第 ${i+1} 筆的形狀或相對位置差異較大，請對照整字或觀看筆順。`,{stroke:i+1,score});
  }
  return {ok:true,code:'accepted',reason:'整字辨識通過！',score};
}

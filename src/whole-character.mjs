// Whole-character recognition. Nothing is judged before the final stroke release.
// Match an ordered sequence of strokes, normalizing the *whole* glyph (never
// each stroke separately for position). No screen-coordinate track or timing.
import {distance,resample} from './stroke-engine.mjs';

const SAMPLES=32;
const pathLength=p=>p.slice(1).reduce((n,q,i)=>n+distance(q,p[i]),0);
function normalize(strokes,minimumExtent=20){
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const stroke of strokes)for(const p of stroke){
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return null;
    minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);
  }
  const width=maxX-minX,height=maxY-minY,scale=Math.max(width,height);
  if(!Number.isFinite(scale)||scale<minimumExtent)return null;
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

// Scale-independent shape structure. Only clearly closed, winding or sharply
// bent reference types enable these checks. No covered-arc or length threshold.
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const deg=x=>x*180/Math.PI;
function looseStrokeStructure(p){const len=pathLength(p),q=resample(p,48),chord=distance(p[0],p.at(-1));if(len<1||q.length<48)return null;const ratio=chord/len;const bend=chord>len*.1?Math.max(...q.map(x=>Math.abs((p.at(-1).x-p[0].x)*(x.y-p[0].y)-(p.at(-1).y-p[0].y)*(x.x-p[0].x))/chord))/len:0;
 let signed=0,absolute=0;const dirs=[];for(let i=0;i+4<q.length;i+=4)dirs.push(angle(q[i],q[i+4]));dirs.push(angle(q[44],q[47]));for(let i=1;i<dirs.length;i++){let d=deg(delta(dirs[i-1],dirs[i]));signed+=d;absolute+=Math.abs(d);}
 const first=angle(q[0],q[12]),last=angle(q[35],q[47]),separation=Math.abs(deg(delta(first,last)));let firstFrac=0,lastFrac=0,union=0;for(let j=1;j<q.length;j++){const d=angle(q[j-1],q[j]),f=Math.abs(deg(delta(first,d)))<=26,l=Math.abs(deg(delta(last,d)))<=26;firstFrac+=f;lastFrac+=l;union+=f||l;}
 const window=14;let flat=0;for(let i=0;i+window<q.length;i++){const run=q.slice(i,i+window+1);flat=Math.max(flat,distance(q[i],q[i+window])/Math.max(.01,pathLength(run)));}
 return {ratio,bend,signed,absolute,separation,first,last,firstFrac:firstFrac/47,lastFrac:lastFrac/47,union:union/47,flat,q};}
function directionCoverage(actual,target,tolerance=34){let first=0,last=0,union=0;const q=actual.q;for(let j=1;j<q.length;j++){const d=angle(q[j-1],q[j]),f=Math.abs(deg(delta(target.first,d)))<=tolerance,l=Math.abs(deg(delta(target.last,d)))<=tolerance;first+=f;last+=l;union+=f||l;}return{first:first/47,last:last/47,union:union/47}}
function checkLooseStructure(p,r){const a=looseStrokeStructure(p),b=looseStrokeStructure(r);if(!a||!b)return null;
 if(b.ratio<.16&&Math.abs(b.signed)>200){if(a.ratio>.36)return 'closed';if(b.flat<.93&&a.flat>.982)return 'round';}
 if(b.ratio>=.16&&Math.abs(b.signed)>240&&Math.abs(b.signed)>b.absolute*.70){if(Math.sign(a.signed)!==Math.sign(b.signed)||Math.abs(a.signed)<Math.abs(b.signed)*.60)return 'winding';}
 if(b.ratio>.55&&b.ratio<.94&&b.separation>=45&&b.bend>.12&&b.union>.87&&Math.min(b.firstFrac,b.lastFrac)>.18){const c=directionCoverage(a,b);if(a.ratio>b.ratio+.025&&(c.first<b.firstFrac*.32||c.last<b.lastFrac*.32||(a.bend<b.bend*.80&&directionCoverage(a,b,12).union<directionCoverage(b,b,12).union*.72)))return 'bend';}
 return null;}

// Original guided UI grades on release, not along a sampled track. Independent
// translation/scale normalisation makes orientation and gross stroke type decisive.
export function judgeLooseStroke(raw, refs, index, prior=[]){
  const ref=refs[index],length=pathLength(raw),referenceLength=pathLength(ref??[]),maxRef=Math.max(...refs.map(pathLength));
  const short=referenceLength<maxRef*.24;
  if(raw.length<2||length<(short?8:30))return fail('short','這一筆太短，請寫出有方向的筆畫。');
  if(short&&length>Math.max(135,referenceLength*3.5))return fail('long','這一筆應較短，請確認點與長筆的區別。');
  // Short reference marks (such as ㅎ's top diagonal) have a real 8-unit
  // movement minimum, instead of also accidentally requiring a 20-unit box.
  if(short&&distance(raw[0],raw.at(-1))<6)return fail('short','這一筆仍像點一下，請帶出短筆的方向。');
  const actual=normalize([raw],short?6:20),target=normalize([ref],short?6:20);
  if(!actual||!target)return fail('short','這一筆太短，請寫出有方向的筆畫。');
  const m=metrics(actual.strokes[0],target.strokes[0],actual.strokes[0].length,target.strokes[0].length,false);
  if(m.reversed)return fail('direction','方向相反，請從另一端開始。');
  if(m.local>.21)return fail('shape','筆畫的方向、轉折或類型不符，請再試一次。');
  const structure=checkLooseStructure(raw,ref);
  if(structure==='closed'||structure==='round')return fail('shape','這筆應留有圓弧，不要用直線跨越或只畫半圈。');
  if(structure==='winding')return fail('shape','這一筆少了繞轉，請保留原來的迴圈方向。');
  if(structure==='bend')return fail('shape','這一筆少了轉折，請保留兩段方向，不要直接切過轉角。');
  return {ok:true,code:'accepted',reason:'這一筆完成！'};
}

// Display only: project interpolated finger samples onto a bounded, forward
// reference-arc window. Recognition never reads this visual tracker.
// V5: exact recovered owner-approved preview 80549e2 visual tracker.
export function createFixedFillTracker(e,t){let n=e.filter((t,n)=>n===0||distance(t,e[n-1])>.001),r=[0];for(let e=1;e<n.length;e++)r.push(r[e-1]+distance(n[e-1],n[e]));let i=r.at(-1)||1,a=n[0]??t,o={x:t.x-a.x,y:t.y-a.y},s=0,c={...t},l=0,u=n.reduce((e,t,r)=>t.x>n[e].x?r:e,0),d=n[u],f=n.at(-1),p=r[u]??0,m=d&&a?{x:d.x-a.x,y:d.y-a.y}:{x:0,y:0},g=d&&f?{x:f.x-d.x,y:f.y-d.y}:{x:0,y:0},_=Math.hypot(m.x,m.y),v=Math.hypot(g.x,g.y),y=p/i>.14&&p/i<.64&&m.x>0&&Math.abs(m.y)<m.x*.52&&_>p*.86&&g.x<0&&g.y>0&&v>(i-p)*.72,b=!1,x=e=>{e=Math.max(0,Math.min(i,e));let t=0,o=r.length-1;for(;o-t>1;){let n=t+o>>1;r[n]<=e?t=n:o=n}let s=n[t],c=n[Math.min(t+1,n.length-1)]??s;if(!s)return a;let l=(e-r[t])/(r[Math.min(t+1,r.length-1)]-r[t]||1);return{x:s.x+(c.x-s.x)*l,y:s.y+(c.y-s.y)*l}},S=Array.from({length:22},(e,t)=>.25+t*.05).flatMap(e=>[-.25,0,.25].map(t=>({scale:e,shear:t,phase:0,error:0,weight:0,initialDot:0,initialWeight:0,badRun:0,rejected:!1}))),C=0,ee=!1,w=(e,n)=>{C+=n;let r=e.x-c.x,o=e.y-c.y,s=!1;for(let c of S){if(c.rejected)continue;let l=c.scale,u=c.shear,d=c.phase,f=d+Math.hypot(r-u*o,o)/l;if(c.phase=f,d>=i||f>i*1.035){c.rejected=!0;continue}let p=x(d),m=x(f),g=(m.x-p.x+u*(m.y-p.y))*l,_=(m.y-p.y)*l,v=Math.hypot(g,_);if(v<n*.12)continue;let y=(r*g+o*_)/(n*v),b={x:t.x+(m.x-a.x+u*(m.y-a.y))*l,y:t.y+(m.y-a.y)*l},S=Math.max(9,i*l*.06),C=distance(e,b)/S;c.error+=n*(Math.min(5,C)+(1-y)*.75),c.weight+=n,d<i*.1&&(c.initialDot+=n*y,c.initialWeight+=n),y<.05||C>1.7?c.badRun+=n:c.badRun=Math.max(0,c.badRun-n),c.badRun>Math.max(8,i*l*.055)?c.rejected=!0:y>.5&&C<.9&&c.error/c.weight<.8&&c.initialDot/c.initialWeight>.45&&(s=!0)}return s},T=e=>{let t=distance(c,e);if(t<.01)return;let a={x:e.x-o.x,y:e.y-o.y},u=Math.min(i,s+t*1.28),d=Math.min(i,u+12),f=Math.max(0,s-10);for(;l+1<r.length-1&&r[l+1]<f;)l++;let m=s,_=1/0;for(let e=l;e+1<n.length&&r[e]<=d;e++){let t=n[e],i=n[e+1],o=r[e+1]-r[e];if(o<=0||r[e+1]<f)continue;let c=Math.max(0,(f-r[e])/o),l=Math.min(1,(d-r[e])/o),u=i.x-t.x,p=i.y-t.y,g=Math.max(c,Math.min(l,((a.x-t.x)*u+(a.y-t.y)*p)/(o*o))),v=r[e]+g*o,y=distance(a,{x:t.x+g*u,y:t.y+g*p})+.035*Math.abs(v-s);y<_&&(_=y,m=v)}let x=l;for(;x+1<r.length-1&&r[x+1]<s;)x++;let S=n[x],T=n[x+1],E=0;if(S&&T){let t=distance(S,T);t>0&&(E=Math.max(0,((e.x-c.x)*(T.x-S.x)+(e.y-c.y)*(T.y-S.y))/t)*.65)}if(y&&v>0){let n=e.x-c.x,r=e.y-c.y,a=(n*g.x+r*g.y)/(v*t);!b&&s>=p*.22&&s<p-Math.max(t*2,i*.025)&&m-s<t*.3&&n<-.04*t&&r>.22*t&&a>.45&&(b=!0),b&&a>.25&&r>0&&n<t*.12&&(E=Math.max(E,t*1.18))}let te=w(e,t);te&&s>=Math.min(8,i*.04)&&C>i*.04&&m-s<t*.6&&E<t*.6&&s<C*1.02&&(E=Math.max(E,Math.min(t*1.08,C*1.04-s)),ee=!0),ee&&!te&&(m=s,E=0),s=Math.min(u,Math.max(s,m,s+E)),c={...e}};return{get progress(){return Math.min(1,s/i)},add(e){if(!Number.isFinite(e.x)||!Number.isFinite(e.y))return;let t={...c},n=distance(t,e),r=Math.max(1,Math.ceil(n/8));for(let n=1;n<=r;n++)T({x:t.x+(e.x-t.x)*n/r,y:t.y+(e.y-t.y)*n/r})}}}

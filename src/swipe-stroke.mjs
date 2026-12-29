// Everyday guided handwriting: a monotone, local arc matcher in CSS pixels.
// Every actual gesture is retained until release. Irregular event spacing is
// interpolated; brief excursions freeze coverage rather than invalidate it.
import {distance,resample} from './stroke-engine.mjs';
const totalLength=points=>points.slice(1).reduce((sum,p,i)=>sum+distance(points[i],p),0);

export function createSwipeStroke(strokes,index,space){
  const paths=strokes.map(path=>path.map(space.toScreen)),expected=paths[index];
  const length=totalLength(expected),samples=resample(expected,Math.max(2,Math.ceil(length/2)+1));
  const step=length/(samples.length-1);
  const canvas=space.canvasPx??distance(space.toScreen({x:0,y:0}),space.toScreen({x:1024,y:0}));
  // Actual ink is 8 CSS px; allow at least 2.5 ink widths and scale with
  // the canvas instead of device pixels. No increase on later strokes.
  const radius=Math.max(20,canvas*.15),endRadius=Math.max(20,Math.min(radius*1.2,length*.24+10));
  const maxOffRatio=.25;
  let raw=[],matched=[],costs=new Float64Array(samples.length).fill(Infinity),travel=0,offTravel=0,peak=0,lastMatch=0,lastGap=0,interpolated=0;
  const stroke={
    phase:'waiting',progress:0,invalid:'',recovering:false,result:{ok:false,reason:'尚未書寫。'},
    start(rawPoint){
      this.phase='drawing';const p=space.toScreen(rawPoint);raw=[{...p,time:rawPoint.time}];
      costs[0]=distance(p,samples[0])**2;
      lastGap=distance(p,samples[0]);matched=[samples[0]];
      if(!space.contains(rawPoint)||lastGap>radius+12)this.invalid='筆順不符，請從亮起的起點開始。';
      else if(paths.some((path,j)=>j!==index&&distance(p,path[0])+12<lastGap&&distance(p,path[0])<8))this.invalid='請依照目前的筆順。';
    },
    add(rawPoint){
      if(this.phase!=='drawing')return;
      const p={...space.toScreen(rawPoint),time:rawPoint.time},prev=raw.at(-1),gap=distance(prev,p);
      raw.push(p);
      if(gap<.01||this.invalid)return;
      // A long interval is not an error. Work with arc-local, evenly spaced
      // samples and allow the alignment to bend instead of jumping branches.
      const count=Math.max(1,Math.ceil(gap/3)),ds=gap/count;
      for(let n=1;n<=count;n++){
        const q={x:prev.x+(p.x-prev.x)*n/count,y:prev.y+(p.y-prev.y)*n/count};
        travel+=ds;interpolated++;
        const next=new Float64Array(samples.length).fill(Infinity);
        const advance=Math.max(1,Math.ceil(ds*3.4/step));
        let best=Infinity,bestIndex=-1,nearest=Infinity;
        // Dynamic programming, monotone j and bounded forward advance.
        // Keep competing local branches until later points disambiguate.
        for(let j=0;j<samples.length;j++){
          let parent=Infinity;
          for(let k=Math.max(0,j-advance);k<=j;k++)parent=Math.min(parent,costs[k]);
          if(!Number.isFinite(parent))continue;
          const d=distance(q,samples[j]);nearest=Math.min(nearest,d);
          if(d>radius)continue;
          next[j]=parent+d*d;
          if(next[j]<best){best=next[j];bestIndex=j;}
        }
        lastGap=nearest;
        if(bestIndex<0){
          offTravel+=ds;this.recovering=true;
          // Stay at the same candidate positions until the user returns.
          // Excursions never earn route coverage.
          continue;
        }
        // Normalise costs, prune unlikely alternatives, and retain a local
        // band. Jumps through an intersection cannot skip an arc segment.
        for(let j=0;j<next.length;j++){
          if(Number.isFinite(next[j]))next[j]-=best;
        }
        costs=next;lastMatch=bestIndex;matched.push(samples[bestIndex]);lastGap=distance(q,samples[bestIndex]);
        peak=Math.max(peak,bestIndex);
        this.progress=Math.max(this.progress,peak/(samples.length-1));
        this.recovering=false;
      }
    },
    get coverage(){
      // Coverage is the furthest actually matched local arc, not time held.
      // Current near-end candidate is required as well on release.
      return peak/(samples.length-1);
    },
    get offRatio(){return travel?offTravel/travel:0;},
    reason(){
      if(this.invalid)return this.invalid;
      if(travel<Math.max(6,length*.52)||raw.length<2)return '筆畫太短，請完整滑過這一筆。';
      if(this.coverage<.85)return '尚未沿完整筆畫描寫，請沿箭頭再試。';
      const last=raw.at(-1),end=distance(last,samples.at(-1));
      if(end>endRadius)return '尚未接近這一筆的末端。';
      if(this.offRatio>maxOffRatio||travel>length*1.9)return '整筆偏離較多，請依照筆畫方向描寫。';
      // Reject a reversed closed loop or wrong stroke using ordered shape
      // evidence as a secondary check, never a single noisy position.
      const a=resample(raw,32),b=resample(expected,32);
      if(!a.length)return '筆畫太短，請完整滑過這一筆。';
      const err=target=>a.reduce((sum,p,i)=>sum+distance(p,target[i]),0)/a.length;
      if(err([...b].reverse())+radius*.35<err(b))return '方向相反，請沿箭頭前進。';
      if(paths.some((path,j)=>j!==index&&err(resample(path,32))+radius*.4<err(b)))return '請依照目前標示的筆順。';
      if(raw.length<3&&length>distance(expected[0],expected.at(-1))*1.25)return '請沿完整的曲線描寫。';
      return '';
    },
    get readyToRelease(){return this.phase==='drawing'&&raw.length>0&&distance(raw.at(-1),samples.at(-1))<=endRadius&&!this.reason();},
    get endpoint(){return {distance:raw.length?distance(raw.at(-1),samples.at(-1)):Infinity,ready:this.readyToRelease,verified:this.readyToRelease};},
    finish(){const reason=this.reason();this.result={ok:!reason,reason:reason||'這一筆完成！'};this.phase=reason?'rejected':'accepted';if(!reason)this.progress=1;return this.result;},
    cancel(){this.invalid='書寫已取消。';this.phase='rejected';this.result={ok:false,reason:this.invalid};},
    afterAnimation(last=false){if(this.phase==='accepted')this.phase=last?'completed':'waiting';},
    get diagnostics(){return {progress:this.progress,coverage:this.coverage,offRatio:this.offRatio,offDistance:offTravel,rawTravel:travel,observed:raw.length,interpolated,radiusPx:radius,endpointRadiusPx:endRadius,corridorGap:lastGap,screenPoint:raw.at(-1),matchedPoint:samples[lastMatch],recovering:this.recovering,invalid:this.invalid,reason:this.reason()};},
    get replay(){return {rawPoints:raw.map(p=>({...p})),matchedPoints:matched.map(p=>({...p}))};}
  };
  return stroke;
}

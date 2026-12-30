import React,{useEffect,useId,useRef,useState} from 'react';
import {useChinese} from './Chinese';
import {writingCharacters,canPractice} from './writing';
import type {WritingCharacter} from './writing';
import {screenToSvg,insideSquare} from './stroke-engine.mjs';
import {judgeCharacter,prepareCharacterTemplate} from './whole-character.mjs';
import {composeSyllable} from './hangul-blocks.mjs';
import blockQA from '../data/hangul-block-qa.json';
import {playCharacterComplete,playWrong} from './sound-fx.mjs';
import type {WritingSnapshot} from './Phase0';
import './guided-writing.css';

type Point={x:number;y:number};
type PracticePhase='waiting'|'drawing'|'rejected'|'completed';
// A brief quiet interval only reminds the learner about missing strokes.
// Correct full characters are evaluated on release, without a timer.
const MISSING_HINT_MS=2200;
const OUTLINE_WIDTH=88,OUTLINE_INTERIOR=76;
type Props={character:WritingCharacter;visible:boolean;snapshot?:WritingSnapshot;onSnapshot?:(value:WritingSnapshot)=>void;onComplete?:()=>void};
const pathFrom=(points:Point[])=>points.map((p,i)=>`${i?'L':'M'}${p.x},${p.y}`).join(' ');
const templates=new Map<string,ReturnType<typeof prepareCharacterTemplate>>();
function template(c:WritingCharacter){
  if(templates.has(c.id))return templates.get(c.id)!;
  const strokes=c.paths.map(d=>{
    const p=document.createElementNS('http://www.w3.org/2000/svg','path');
    p.setAttribute('d',d);
    const length=p.getTotalLength();
    const n=Math.max(16,Math.ceil(length/5));
    return Array.from({length:n+1},(_,i)=>{const q=p.getPointAtLength(length*i/n);return{x:q.x,y:q.y};});
  });
  const prepared=prepareCharacterTemplate(strokes);templates.set(c.id,prepared);return prepared;
}
let syllables:WritingCharacter[]|undefined;
function alternatives(c:WritingCharacter){
  // Same language/category and stroke count; Japanese kana aren't compared
  // against identical katakana/hiragana or Korean marks from another lesson.
  if(c.category==='ko_syllable'&&!syllables)syllables=blockQA.characters.filter(s=>s.technicalStatus==='passed').flatMap(s=>{const result=composeSyllable(s.display,writingCharacters);return result?[result as WritingCharacter]:[];});
  return (c.category==='ko_syllable'?syllables??[]:writingCharacters.filter(canPractice))
    .filter(other=>other.category===c.category&&other.display!==c.display&&other.paths.length===c.paths.length)
    .map(other=>({display:other.display,template:template(other)}));
}
export default function WholeCharacterWriting({character,visible,snapshot,onSnapshot,onComplete}:Props){
  const {t}=useChinese(),id=useId();
  const [strokes,setStrokes]=useState<Point[][]>(()=>snapshot?.rawInk?.map(p=>p.map(q=>({x:q.x,y:q.y})))??[]);
  const [live,setLive]=useState<Point[]>([]);
  const [phase,setPhase]=useState<PracticePhase>(snapshot?.phase==='completed'?'completed':'waiting');
  const [message,setMessage]=useState(snapshot?.phase==='completed'?'整字辨識通過！':'');
  const [demo,setDemo]=useState(false),[step,setStep]=useState(0),[replay,setReplay]=useState(0);
  const [foreground,setForeground]=useState(()=>typeof document==='undefined'||!document.hidden);
  const svg=useRef<SVGSVGElement>(null),active=useRef<{id:number;points:Point[];width:number;scale:number;previousPhase:PracticePhase;previousMessage:string}|null>(null),frame=useRef<number|undefined>(undefined);
  const raw=useRef(strokes);
  const completeCallback=useRef(onComplete),snapshotCallback=useRef(onSnapshot),completed=useRef(false);
  completeCallback.current=onComplete;snapshotCallback.current=onSnapshot;
  const cancelFrame=()=>{if(frame.current!==undefined)cancelAnimationFrame(frame.current);frame.current=undefined;};
  const cancel=()=>{
    const pointer=active.current;active.current=null;cancelFrame();setLive([]);
    if(pointer){try{svg.current?.releasePointerCapture(pointer.id);}catch{}setPhase(pointer.previousPhase);setMessage(pointer.previousMessage);}
  };
  useEffect(()=>{snapshotCallback.current?.({ink:strokes.map(pathFrom),rawInk:strokes.map(p=>p.map(q=>({...q}))),mode:'free',phase:phase==='completed'?'completed':'waiting',message,demo:false,step:0,paused:false,showAnswer:true});},[strokes,phase,message]);
  useEffect(()=>{
    if(phase!=='completed'||!visible||!foreground||completed.current)return;
    const timer=window.setTimeout(()=>{if(completed.current)return;completed.current=true;completeCallback.current?.();},400);
    return()=>window.clearTimeout(timer);
  },[phase,visible,foreground]);
  useEffect(()=>{
    const update=()=>{setForeground(!document.hidden);if(document.hidden){cancel();setDemo(false);}};
    const resize=()=>{const current=active.current;if(current&&svg.current&&(Math.abs(current.width-svg.current.getBoundingClientRect().width)>8||Math.abs(current.scale-(window.visualViewport?.scale??1))>.03))cancel();};
    document.addEventListener('visibilitychange',update);window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);
    return()=>{cancelFrame();document.removeEventListener('visibilitychange',update);window.removeEventListener('resize',resize);window.visualViewport?.removeEventListener('resize',resize);};
  },[]);
  useEffect(()=>{if(!visible){cancel();setDemo(false);}},[visible]);
  useEffect(()=>{
    // Daily mixed challenge loads Phase0 itself, not the standalone writing
    // screen. Bring the actual input surface into the mobile viewport when
    // this character appears; never scroll during a gesture.
    if(!visible||!svg.current?.closest('.challenge-write-card')||window.innerWidth>700)return;
    const initial=requestAnimationFrame(()=>{if(!active.current)svg.current?.scrollIntoView({block:'center',behavior:'instant'});});
    return()=>cancelAnimationFrame(initial);
  },[visible,character.id]);

  useEffect(()=>{
    if(!visible||!foreground||demo||phase!=='waiting'||!strokes.length||strokes.length>=character.paths.length)return;
    const timer=window.setTimeout(()=>{if(!active.current)setMessage(`少了 ${character.paths.length-strokes.length} 筆，在原本的字上接著寫就好。`);},MISSING_HINT_MS);
    return()=>window.clearTimeout(timer);
  },[strokes,phase,visible,foreground,demo,character.paths.length]);
  useEffect(()=>{
    if(!demo||!visible||!foreground)return;
    const timer=window.setTimeout(()=>{if(step+1<character.paths.length)setStep(s=>s+1);else setDemo(false);},850);
    return()=>window.clearTimeout(timer);
  },[demo,step,replay,visible,foreground,character]);
  const refresh=()=>{if(frame.current!==undefined)return;frame.current=requestAnimationFrame(()=>{frame.current=undefined;if(active.current)setLive([...active.current.points]);});};
  const append=(e:React.PointerEvent<SVGSVGElement>)=>{
    const current=active.current;if(!current||current.id!==e.pointerId)return;
    const events=e.nativeEvent.getCoalescedEvents?.()??[],last=events.at(-1);
    for(const sample of last?.clientX===e.clientX&&last.clientY===e.clientY?events:[...events,e]){
      const p=screenToSvg(e.currentTarget,sample.clientX,sample.clientY);if(!p)continue;
      // Capture outside-frame samples clipped to the visible square. The
      // whole-glyph recognition still checks shape, but a tiny overshoot isn't
      // a per-stroke error and doesn't reset previous ink.
      const q={x:Math.max(0,Math.min(1024,p.x)),y:Math.max(0,Math.min(1024,p.y))},previous=current.points.at(-1)!;
      if(Math.hypot(previous.x-q.x,previous.y-q.y)>.5)current.points.push(q);
    }
    refresh();
  };
  const evaluateWhole=(next:Point[][])=>{
    if(next.length<character.paths.length){setPhase('waiting');setMessage('');return;}
    const result=judgeCharacter(next,template(character),alternatives(character));
    setMessage(result.reason);setPhase(result.ok?'completed':'rejected');
    if(result.ok)playCharacterComplete();else playWrong();
  };
  const updateInk=(next:Point[][])=>{
    raw.current=next;setStrokes(next);
    evaluateWhole(next);
  };
  const reset=()=>{cancel();setDemo(false);raw.current=[];setStrokes([]);setPhase('waiting');setMessage('');};

  return <section className="guided-letter whole-character">
    <section className="card" aria-label={t('整字書寫練習')}>
      <div className="guided-instructions">
        <p id={id+'-canvas-help'}>{t('沿空心字書寫，寫完自動前進。')}</p>
        <button className="guided-replay" disabled={phase==='completed'} onClick={()=>{cancel();setStep(0);setReplay(v=>v+1);setDemo(true);}}>{t('看筆順')}</button>
      </div>
      <svg ref={svg} className="writing whole-writing" role="img" viewBox="0 0 1024 1024" preserveAspectRatio="xMidYMid meet" data-phase={phase} data-demo={demo} aria-label={t`${character.display} 書寫區`} aria-describedby={id+'-canvas-help'} onDragStart={e=>e.preventDefault()}
        onPointerDown={e=>{
          if(active.current){cancel();return;}
          if(demo||phase==='completed'||e.button!==0||!e.isPrimary)return;
          const p=screenToSvg(e.currentTarget,e.clientX,e.clientY);if(!p||!insideSquare(p))return;
          e.preventDefault();active.current={id:e.pointerId,points:[p],width:e.currentTarget.getBoundingClientRect().width,scale:window.visualViewport?.scale??1,previousPhase:phase,previousMessage:message};
          setPhase('drawing');setMessage('');setLive([p]);try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
        }}
        onPointerMove={e=>{if(e.pointerType==='mouse'&&e.buttons===0){if(active.current?.id===e.pointerId)cancel();return;}append(e);}}
        onPointerUp={e=>{
          const current=active.current;if(!current||current.id!==e.pointerId)return;
          append(e);active.current=null;cancelFrame();setLive([]);try{e.currentTarget.releasePointerCapture(e.pointerId);}catch{}
          // Keep real ink. Evaluate immediately only when the complete stroke
          // count has been reached; never grade individual intermediate lifts.
          updateInk([...raw.current,[...current.points]]);
        }}
        onPointerCancel={e=>{if(active.current?.id===e.pointerId)cancel();}} onLostPointerCapture={e=>{if(active.current?.id===e.pointerId)cancel();}}>
        <defs>
          <clipPath id={id+'-clip'}><rect width="1024" height="1024"/></clipPath>
          {/* Subtract the entire interior union from the entire outer union.
              At touching/crossing strokes this removes internal contour seams. */}
          <mask id={id+'-outline-mask'} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024" className="whole-outline-mask">
            <rect width="1024" height="1024" fill="white"/>
            <g fill="none" stroke="black" strokeWidth={OUTLINE_INTERIOR} strokeLinecap="round" strokeLinejoin="round">{character.paths.map((d,i)=><path key={i} d={d}/>)}</g>
          </mask>
        </defs>
        <g clipPath={`url(#${id}-clip)`}>
          <g className="whole-reference" aria-hidden="true" mask={`url(#${id}-outline-mask)`}>{character.paths.map((d,i)=><path key={i} d={d} className="guide" style={{strokeWidth:OUTLINE_WIDTH}}/>)}</g>
          <g className="whole-user-ink">{strokes.map((p,i)=><path key={i} className="ink completed-ink" data-stroke-index={i} d={pathFrom(p.length===1?[p[0],p[0]]:p)}/>)}
          <path className="ink live-ink" d={pathFrom(live.length===1?[live[0],live[0]]:live)}/></g>
          {demo&&character.paths.slice(0,step+1).map((d,i)=><path key={replay+'-'+i} d={d} pathLength="1" className={i===step?'demo animated':'demo'} style={{animationDuration:'850ms',strokeWidth:6,vectorEffect:'non-scaling-stroke'}}/>)}
        </g>
      </svg>
      <div className="buttons whole-controls">
        <button disabled={!strokes.length||phase==='completed'||phase==='drawing'||demo} onClick={()=>updateInk(raw.current.slice(0,-1))}>{t('退回一筆')}</button>
        <button disabled={phase==='completed'||phase==='drawing'} onClick={reset}>{t('清除')}</button>
      </div>
      <p role="status" aria-live={phase==='drawing'?'off':'polite'} className="feedback whole-feedback" data-result={phase==='rejected'?'incorrect':phase==='completed'?'correct':undefined}>{demo?t`筆順示範 ${step+1}／${character.paths.length}`:t(message)}</p>
    </section>
    <footer><details><summary>{t('筆順來源與練習限制')}</summary><p>{character.components?character.components.map((part,i)=><React.Fragment key={i}><span lang="ko">{part.display}</span>：{part.creator} · {part.license} · <a href={part.source??undefined}>{t('固定版本來源')}</a><br/></React.Fragment>):<>{t('當前字元素材：')}{character.creator} · {character.license} · <a href={character.source??undefined}>{t('固定版本來源')}</a></>}{t('。原曲線與來源、授權、修改說明見 ')}<a href={`${import.meta.env.BASE_URL}strokes/catalog/`}>{t('字元資料及來源頁')}</a>。</p><p>{t('整字辨識使用參考筆畫的幾何比對，不是經教師驗證的通用手寫模型；僅供練習。')}</p>{character.components&&<p>{t('字塊由既有筆畫縮放與定位組成；組合筆畫採 ')}<a href={`${import.meta.env.BASE_URL}strokes/sources/CC-BY-SA-4.0.txt`}>CC BY-SA 4.0</a>{t('，各原作者與授權如上。字形與筆順仍待教師確認。')}</p>}</details></footer>
  </section>;
}

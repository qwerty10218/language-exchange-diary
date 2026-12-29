// Opt-in local diagnostics. Phase0 calls this only in Vite DEV with
// ?writingDebug=1. Nothing is persisted or uploaded. The canvas overlay is DEV-only.
export function recordWritingDiagnostic(target,event,svg,details={}){
  const rect=svg?.getBoundingClientRect(),matrix=svg?.getScreenCTM();
  const rows=target.__writingDebug??(target.__writingDebug=[]);
  const row={time:performance.now(),event,svgRect:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null,
    svgMatrix:matrix?{a:matrix.a,b:matrix.b,c:matrix.c,d:matrix.d,e:matrix.e,f:matrix.f}:null,...details};
  rows.push(row);
  // Keep the entire current/last gesture even when the rolling diagnostics
  // ring passes 1000 entries. Explicit DEV mode only; never persisted.
  if(event==='pointerdown')target.__writingGesture=[];
  if(target.__writingGesture)target.__writingGesture.push(row);
  if(event==='finish'||event==='cancel'){target.__writingLastGesture=target.__writingGesture??[];target.__writingGesture=null;}
  if(rows.length>1000)rows.splice(0,rows.length-1000);
}

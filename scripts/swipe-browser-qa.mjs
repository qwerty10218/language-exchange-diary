import assert from 'node:assert/strict';

// Verify everyday one-swipe practice on the actual navigation route; use
// native touch input on Chromium mobile, mouse on WebKit/desktop.
export async function swipeBrowserQA(page,base,name,output){
  const results=[];
  for(const [glyph,lang] of [['お','ja'],['ㅗ','ko']]){
    await page.goto(base+'#alphabet');
    await page.locator('.language-tabs button').nth(lang==='ja'?1:0).click();
    await page.getByRole('button',{name:new RegExp('^'+glyph+'，')}).click();
    await page.getByRole('button',{name:'進入書寫練習',exact:true}).click();
    const svg=page.locator('.writing:visible');await svg.waitFor();
    const count=await svg.locator('.guide').count();
    assert.equal(await page.locator('.writing-live-bar:visible').count(),0);
    const touch=name.startsWith('chromium')&&await page.evaluate(()=>navigator.maxTouchPoints>0);
    const cdp=touch?await page.context().newCDPSession(page):null;
    const gesture=async(index,{short=false,reverse=false,wrong=false,cancel=false,offset=0}={})=>{
      await svg.evaluate(s=>s.scrollIntoView({block:'center',behavior:'instant'}));
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const before=await svg.boundingBox();
      const points=await svg.evaluate((s,{index,short,offset})=>{
        const path=s.querySelectorAll('.guide')[index],l=path.getTotalLength(),m=s.getScreenCTM(),n=index===1?12:5;
        return Array.from({length:n},(_,i)=>{
          const at=l*i/(n-1)*(short?.25:1),p=path.getPointAtLength(at),a=path.getPointAtLength(Math.max(0,at-3)),b=path.getPointAtLength(Math.min(l,at+3)),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
          return{x:m.a*p.x+m.c*p.y+m.e-dy/d*offset,y:m.b*p.x+m.d*p.y+m.f+dx/d*offset};
        });
      },{index:wrong?(index+1)%count:index,short,offset});
      if(reverse)points.reverse();
      if(cdp){
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...points[0],id:1}]});
        for(const p of points.slice(1))await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,id:1}]});
      }else{
        await page.mouse.move(points[0].x,points[0].y);await page.mouse.down();
        for(const p of points.slice(1))await page.mouse.move(p.x,p.y);
      }
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.match(await svg.locator('.finger-ink').getAttribute('d'),/L/,'Ink follows pointer during the gesture');
      if(glyph==='お'&&index===1&&!short&&!reverse&&!wrong&&!cancel)await page.screenshot({path:output+'/'+name+'-swipe-o.png'});
      if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
      else {if(cancel)await svg.evaluate(s=>s.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,bubbles:true})));await page.mouse.up();}
      await page.waitForFunction(()=>{const s=[...document.querySelectorAll('.writing')].find(x=>x.getBoundingClientRect().width);return !s||!['drawing','validating'].includes(s.dataset.phase);});
      const rejected=short||reverse||wrong||cancel;
      if(index<count-1||rejected){
        assert.equal(await svg.locator('.completed-ink').count(),rejected?index:index+1,await page.locator('.feedback:visible').innerText());
        const after=await svg.boundingBox();assert.ok(Math.abs(after.y-before.y)<1);
      }else await page.waitForSelector('.guided-finish:visible');
    };
    for(const options of [{short:true},{reverse:true},{wrong:true},{cancel:true}])await gesture(0,options);
    for(let i=0;i<count;i++)await gesture(i,{offset:glyph==='お'&&i===1?18:0});
    if(cdp)await cdp.detach();
    results.push({glyph,strokes:count,oneSwipe:true,rejected:4,input:touch?'touch':'mouse'});
  }
  return results;
}

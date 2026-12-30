import assert from 'node:assert/strict';

// Use native touch in a mobile Chromium context and native mouse elsewhere.
export async function drawWholeStroke(page,svg,index,{touch=null,sloppy=false,reverse=false,short=false,shorten=1,cancel=false,outcome}={}){
  await svg.evaluate(s=>s.scrollIntoView({block:'center',behavior:'instant'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const before=await svg.boundingBox(), prior=await svg.locator('.completed-ink').count(),count=await svg.locator('.guide').count();
  const glyph=await svg.getAttribute('aria-label');
  const points=await svg.evaluate((s,{index,short,shorten,sloppy})=>{
    const path=s.querySelectorAll('.guide')[index],length=path.getTotalLength(),m=s.getScreenCTM(),n=sloppy?18:28,first=path.getPointAtLength(0);
    return Array.from({length:n},(_,i)=>{
      const p=path.getPointAtLength(length*i/(n-1)*(short?.24:1));
      const x=first.x+(p.x-first.x)*shorten,y=first.y+(p.y-first.y)*shorten;
      const q=sloppy?{x:(x-512)*.77+512+90+Math.sin(i*.72+index)*25,y:(y-512)*.88+512-38+Math.cos(i*.6+index)*25}:{x,y};
      return{x:m.a*q.x+m.c*q.y+m.e,y:m.b*q.x+m.d*q.y+m.f};
    });
  },{index,short,shorten,sloppy});
  if(reverse)points.reverse();
  if(touch){
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...points[0],id:1}]});
    for(const p of points.slice(1))await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,id:1}]});
  }else{
    await page.mouse.move(points[0].x,points[0].y);await page.mouse.down();
    for(const p of points.slice(1))await page.mouse.move(p.x,p.y);
  }
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.match(await svg.locator('.live-ink').getAttribute('d'),/L/,'Live ink follows the pointer');
  if(touch)await touch.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
  else{if(cancel)await svg.evaluate(s=>s.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,bubbles:true})));await page.mouse.up();}
  const expected=outcome??(cancel||prior+1<count?'waiting':'completed');
  await page.waitForFunction(({glyph,expected})=>{
    const s=[...document.querySelectorAll('.writing')].find(e=>e.getBoundingClientRect().width);
    return expected==='completed'&&(!s||s.getAttribute('aria-label')!==glyph)||s?.dataset.phase===expected;
  },{glyph,expected});
  if(expected==='completed')return; // May have already moved to the next quiz step.
  assert.equal(await svg.locator('.completed-ink').count(),prior+(cancel?0:1),'Raw ink must stay until the full character is recognized');
  assert.equal(await svg.locator('.writing-track,.active-route,.writing-start,.writing-head,.writing-endpoint-ready').count(),0);
  assert.equal(await svg.getAttribute('data-phase'),expected,'No per-stroke adjudication');
  const after=await svg.boundingBox();assert.ok(Math.abs(after.y-before.y)<1,'Canvas must remain stable within a gesture');
}
export async function wholeWritingBrowserQA(page,base,name,output){
  const results=[];
  const isTouch=await page.evaluate(()=>navigator.maxTouchPoints>0)&&/^(chromium|chrome|edge)/.test(name);
  const touch=isTouch?await page.context().newCDPSession(page):null;
  const open=async(glyph,lang)=>{
    await page.goto(base+'#alphabet');await page.locator('.language-tabs button').nth(lang==='ja'?1:0).click();
    await page.getByRole('button',{name:new RegExp('^'+glyph+'，')}).click();
    await page.getByRole('button',{name:'進入書寫練習',exact:true}).click();
    const svg=page.locator('.writing:visible');await svg.waitFor();return svg;
  };
  const clear=()=>page.locator('.whole-controls:visible').getByRole('button',{name:'清除',exact:true}).click();
  for(const [glyph,lang] of [['お','ja'],['ㅗ','ko']]){
    const svg=await open(glyph,lang),count=await svg.locator('.guide').count();
    assert.equal(await page.locator('.writing-live-bar:visible').count(),0);
    assert.equal(await page.locator('.whole-controls:visible').getByRole('button',{name:'檢查',exact:true}).count(),0);
    assert.equal(await svg.locator('.whole-reference .guide').count(),count);
    assert.equal(await svg.locator('mask .guide').count(),0);
    assert.match(await svg.locator('.whole-reference').getAttribute('mask'),/outline-mask/);
    assert.equal(await svg.locator('mask g path').count(),count);
    await page.screenshot({path:output+'/'+name+'-outline-'+glyph+'.png'});
    await page.locator('.guided-letter:visible').getByRole('button',{name:'看筆順',exact:true}).click();
    await svg.locator('.animated').waitFor({state:'attached'});
    assert.equal(await svg.locator('.completed-ink').count(),0);
    await page.waitForFunction(()=>[...document.querySelectorAll('.writing')].find(s=>s.getBoundingClientRect().width)?.dataset.demo==='false');
    await drawWholeStroke(page,svg,0,{touch,cancel:true});assert.equal(await svg.locator('.completed-ink').count(),0);
    for(let i=0;i<count-1;i++)await drawWholeStroke(page,svg,i,{touch});
    assert.equal(await page.locator('.whole-feedback:visible').getAttribute('data-result'),null);
    assert.equal(await svg.getAttribute('data-phase'),'waiting');
    await page.locator('.whole-feedback:visible').filter({hasText:'少了 1 筆'}).waitFor();
    assert.equal(await svg.locator('.completed-ink').count(),count-1);
    const partialInk=await svg.locator('.completed-ink').first().getAttribute('d');
    // The separate replay must not erase completed raw ink.
    await page.locator('.guided-letter:visible').getByRole('button',{name:'看筆順',exact:true}).click();
    await svg.locator('.animated').waitFor({state:'attached'});
    await page.waitForFunction(()=>[...document.querySelectorAll('.writing')].find(s=>s.getBoundingClientRect().width)?.dataset.demo==='false');
    assert.equal(await svg.locator('.completed-ink').first().getAttribute('d'),partialInk);
    await drawWholeStroke(page,svg,count-1,{touch});await page.waitForSelector('.guided-finish:visible');
    await page.getByRole('button',{name:'再練一次',exact:true}).click();await svg.waitFor();
    for(let i=0;i<count;i++)await drawWholeStroke(page,svg,i,{touch,reverse:i===0,outcome:i===count-1?'rejected':undefined});
    assert.match(await page.locator('.whole-feedback:visible').innerText(),/方向相反/);
    await drawWholeStroke(page,svg,0,{touch,outcome:'rejected'});assert.match(await page.locator('.whole-feedback:visible').innerText(),/多了 1 筆/);await clear();
    for(let i=0;i<count;i++)await drawWholeStroke(page,svg,0,{touch,outcome:i===count-1?'rejected':undefined});
    assert.equal(await svg.getAttribute('data-phase'),'rejected');await clear();
    for(let i=0;i<count;i++)await drawWholeStroke(page,svg,i,{touch,sloppy:true});
    await page.waitForSelector('.guided-finish:visible');
    if(glyph==='ㅗ'){
      await page.getByRole('button',{name:'再練一次',exact:true}).click();await svg.waitFor();
      await drawWholeStroke(page,svg,0,{touch});
      await drawWholeStroke(page,svg,1,{touch,shorten:.30});
      await page.waitForSelector('.guided-finish:visible');
    }
    results.push({glyph,strokes:count,normal:'automatic pass',sloppy:'automatic pass',missing:'quiet hint, resumed and passed',reverse:'reject',wrong:'reject',extra:'reject',shortened:glyph==='ㅗ'?'30% pass':undefined,demoPreserves:true,cancelPreserves:true,input:touch?'native touch':'mouse'});
  }
  if(touch)await touch.detach();
  return results;
}

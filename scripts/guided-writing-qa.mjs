import assert from 'node:assert/strict';
import {drawWholeStroke} from './whole-writing-browser-qa.mjs';
// Run in a regular desktop context too; viewport width alone does not change
// Playwright's isMobile flag or the browser's input configuration.
export async function guidedWritingLayoutQA(page,base,name,output){
  // A second navigation to the same loaded document races input delivery in WebKit.
  if(page.url()!==base+'#library')await page.goto(base+'#library');
  await page.waitForSelector('.entry-card');await page.locator('#word-search').fill('なに');await page.waitForFunction(()=>document.querySelectorAll('.entry-word-link').length===1,null,{timeout:5000});await page.locator('.entry-word-link').click();await page.getByRole('button',{name:'練習這個詞',exact:true}).click();await page.waitForSelector('.writing:visible');
  for(const width of [320,375,390,430,768,1440])for(const [mode,colorScheme] of [['hant','light'],['hans','dark']]){
    await page.setViewportSize({width,height:900});await page.emulateMedia({colorScheme,reducedMotion:'reduce'});await page.locator('.script-switch button').nth(mode==='hans'?1:0).click();
    assert.equal(await page.locator('.guided-session:visible h1').innerText(),'なに');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    for(const target of await page.locator('.guided-session:visible button:visible,.guided-session:visible summary').all()){
      const box=await target.boundingBox();assert.ok(box.width>=44&&box.height>=44);
    }
    if(width===390||width===1440)await page.screenshot({path:`${output}/${name}-word-writing-${width}-${mode}.png`,fullPage:true});
  }
  await page.locator('.script-switch button').first().click();
  await page.getByRole('button',{name:'看筆順',exact:true}).click();await page.waitForSelector('.writing:visible .animated');
  // Restarting a replay must leave a single demonstration, not a second timer.
  await page.getByRole('button',{name:'看筆順',exact:true}).click();
  assert.equal(await page.locator('.writing:visible .animated').count(),1);
  await page.locator('nav a[href="#alphabet"]').click();await page.locator('nav a[href="#writing"]').click();
  assert.match(await page.locator('.guided-session:visible .guided-progress').innerText(),/1／2/);
  await guidedWritingReturnQA(page,base);
}
export async function guidedWritingReturnQA(page,base){
  await page.goto(base+'#library');await page.locator('.script-switch button').first().click();await page.locator('.language-tabs button').last().click();
  await page.locator('#word-search').fill('なに');await page.locator('.entry-word-link').click();await page.getByRole('button',{name:'練習這個詞',exact:true}).click();
  assert.equal(await page.locator('.guided-session:visible h1').getAttribute('lang'),'ja');
  await page.locator('nav a[href="#library"]').click();await page.locator('.language-tabs button').first().click();
  await page.locator('.letter-filter-toggle').click();await page.getByRole('button',{name:'篩選包含 ㅁ 的單字',exact:true}).click();
  await page.locator('nav a[href="#writing"]').click();await page.getByRole('button',{name:'← 返回單字',exact:true}).click();
  await page.locator('.word-detail > button').first().click();
  assert.equal(await page.locator('.language-tabs button').last().getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.active-letter-filter').count(),0,'Returning to a Japanese session clears an incompatible Korean filter');
  assert.equal(await page.locator('#word-search').inputValue(),'なに');
}
export async function guidedWritingQA(page,base,name,output){
  const nav=async target=>{await page.locator(`nav a[href="#${target}"]`).click();};
  const open=async(text,ko=false)=>{
    await nav('library');await page.locator('.language-tabs button').nth(ko?0:1).click();
    await page.locator('#word-search').fill(text);await page.locator('.entry-word-link').filter({has:page.locator('.entry-original',{hasText:new RegExp(`^${text}$`)})}).click();
    await page.getByRole('button',{name:'練習這個詞',exact:true}).click();await page.waitForSelector('.writing:visible');
  };
  const canvas=()=>page.locator('.writing:visible');
  const current=()=>canvas().getAttribute('aria-label');
  const stroke=async(index,options={})=>drawWholeStroke(page,canvas(),index,options);
  const check=()=>page.locator('.whole-controls:visible').getByRole('button',{name:'檢查',exact:true}).click();
  const clear=()=>page.locator('.whole-controls:visible').getByRole('button',{name:'清除',exact:true}).click();
  const finish=async()=>{
    const step=await page.locator('.guided-session:visible .guided-progress').innerText();
    const count=await canvas().locator('.guide').count(),written=await canvas().locator('.completed-ink').count();
    for(let i=written;i<count;i++)await stroke(i);
    await check();
    await page.waitForFunction(step=>document.querySelector('[data-active-writing] .guided-progress')?.innerText!==step,step);
  };
  await page.goto(base+'#library');await open('なに');assert.match(await current(),/^な /);
  await stroke(0,{cancel:true});assert.equal(await canvas().locator('.completed-ink').count(),0);
  await stroke(0);await check();assert.match(await page.locator('.whole-feedback:visible').innerText(),/少了/);await clear();
  await stroke(0);await canvas().locator('.completed-ink').first().waitFor({state:'attached'});
  await nav('alphabet');await page.locator('.alphabet-grid button').filter({hasText:'あ'}).first().click();await page.getByRole('button',{name:'進入書寫練習',exact:true}).click();await open('なに');assert.equal(await canvas().locator('.completed-ink').count(),1);
  await finish();assert.match(await current(),/^に /);
  await finish();assert.match(await page.locator('.guided-finish:visible').innerText(),/練習完成/);
  await page.getByRole('button',{name:'再練一次',exact:true}).click();assert.match(await current(),/^な /);
  for(const width of [320,375,390,430,768,1440]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.screenshot({path:`${output}/${name}-guided-${width}.png`});
  }
  await page.setViewportSize({width:390,height:900});
  await open('라면',true);await stroke(0,{cancel:true});assert.equal(await canvas().locator('.completed-ink').count(),0);for(const letter of ['라','면']){assert.ok((await current()).startsWith(letter+' '));await finish();}
  assert.ok(await page.locator('.guided-finish:visible').count());
  await open('우동',true);for(const letter of ['우','동']){assert.ok((await current()).startsWith(letter+' '));await finish();}
  await open('심심하다',true);for(const letter of ['심','심','하','다']){assert.ok((await current()).startsWith(letter+' '));await finish();}
  await open('美しい');assert.match(await page.locator('.guided-session:visible > .notice').innerText(),/部分字母尚未開放/);
  assert.doesNotMatch(await current(),/^う /);
  await nav('alphabet');await page.locator('.language-tabs button').last().click();
  await page.locator('.alphabet-grid button').filter({hasText:'あ'}).first().click();
  await page.getByRole('button',{name:'進入書寫練習',exact:true}).click();await finish();assert.ok(await page.locator('.guided-finish:visible').count());
}

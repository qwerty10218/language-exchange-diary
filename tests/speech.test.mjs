import {statSync} from 'node:fs';
import clips from '../data/ko-speech-clips.json' with {type:'json'};
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpeechPlayer,preferredVoice,entrySpeechText,speechLocale,bundledSpeechURL} from '../src/speech.mjs';
const voice=(lang,name='System',extra={})=>({lang,name,voiceURI:`${lang}-${name}`,localService:true,...extra});
function setup(voices=[]) {
  const events=new EventTarget(),document=new EventTarget();document.hidden=false;
  const engine=new EventTarget();engine.getVoices=()=>voices;engine.calls=[];engine.cancel=()=>{};engine.speak=u=>engine.calls.push(u);
  const env={speechSynthesis:engine,SpeechSynthesisUtterance:class{constructor(text){this.text=text;}},document,addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)};
  const player=createSpeechPlayer(()=>env),unsubscribe=player.subscribe(()=>{});
  return {player,engine,events,document,unsubscribe,setVoices:next=>{voices=next;engine.dispatchEvent(new Event('voiceschanged'));}};
}
test('日韓語音嚴格配對，優先 enhanced 聲音且允許使用者選擇，不退回英文',()=>{
  const voices=[voice('en-US'),voice('ja_JP'),voice('ja-JP','Enhanced'),voice('ko-KR')];
  assert.equal(preferredVoice(voices,'ja').name,'Enhanced');
  assert.equal(preferredVoice(voices,'ko').lang,'ko-KR');
  assert.equal(preferredVoice([voice('en-US')],'ja'),null);
  assert.equal(preferredVoice(voices,'ja',voices[1].voiceURI),voices[1]);
  assert.equal(speechLocale('ko'),'ko-KR');
});
test('朗讀使用詞庫假名或韓文原文，不使用中文或朋友記音',()=>{
  assert.equal(entrySpeechText({language:'ja',text:'傘',reading:'かさ',personal_mnemonic:'卡撒'}),'かさ');
  assert.equal(entrySpeechText({language:'ko',text:'우유',reading:null,personal_mnemonic:'嗚呦'}),'우유');
  assert.equal(entrySpeechText({language:'ko',text:'牛奶',reading:null}),'');
  assert.equal(entrySpeechText({language:'ja',text:'sushi',reading:null}),'');
});
test('聲音延後載入，沒有自動播放；一次只讀一段，過期事件不會干擾下一段',()=>{
  const s=setup();
  try {
    assert.equal(s.engine.calls.length,0);s.player.play('a','かさ','ja');assert.equal(s.player.getSnapshot().status,'error');
    s.setVoices([voice('ja-JP'),voice('ko-KR')]);s.player.play('a','かさ','ja');
    const old=s.engine.calls[0];assert.equal(old.text,'かさ');assert.equal(old.lang,'ja-JP');assert.equal(old.rate,1);
    old.onstart();assert.equal(s.player.getSnapshot().status,'speaking');
    s.player.play('b','우유','ko','',.8);const current=s.engine.calls[1];assert.equal(current.lang,'ko-KR');assert.equal(current.rate,.8);
    old.onerror();assert.equal(s.player.getSnapshot().owner,'b');
    s.player.stop('a');assert.equal(s.player.getSnapshot().owner,'b');
    current.onstart();current.onend();assert.equal(s.player.getSnapshot().owner,null);
  }finally{s.unsubscribe();}
});
test('換頁、背景、卸載停止朗讀；一個控制項卸載不移除其他控制項的換頁保護',()=>{
  const s=setup([voice('ja-JP')]);const unsubscribe2=s.player.subscribe(()=>{});s.unsubscribe();
  try {
    s.player.play('a','あ','ja');s.events.dispatchEvent(new Event('hashchange'));assert.equal(s.player.getSnapshot().owner,null);
    s.player.play('b','い','ja');s.document.hidden=true;s.document.dispatchEvent(new Event('visibilitychange'));assert.equal(s.player.getSnapshot().owner,null);
    s.player.play('c','う','ja');s.engine.calls.at(-1).onerror();assert.equal(s.player.getSnapshot().status,'error');
  }finally{unsubscribe2();}
  assert.equal(s.player.getSnapshot().owner,null);
});
test('不支援 Speech API 的環境可安全載入',()=>{
  const player=createSpeechPlayer(()=>null),unsubscribe=player.subscribe(()=>{});
  assert.equal(player.getSnapshot().supported,false);player.play('a','あ','ja');assert.equal(player.getSnapshot().status,'error');unsubscribe();
});

test('閒置時不無故呼叫 cancel()，且當首選語音無 onstart 即結束時自動切換備援語音或提示視窗限制',()=>{
  let cancelCount=0;
  const s=setup([voice('ja-JP','Microsoft Ayumi'),voice('ja-JP','Microsoft Haruka',{default:true})]);
  s.engine.cancel=()=>{cancelCount++;};
  try {
    s.player.play('a','かさ','ja');
    assert.equal(cancelCount,0,'Idle play must not call cancel() right before speak()');
    assert.equal(s.engine.calls[0].voice.name,'Microsoft Haruka');
    // Simulate silent 0ms end without onstart on first candidate -> automatically retries second voice
    s.engine.calls[0].onend();
    assert.equal(s.engine.calls.length,2);
    assert.equal(s.engine.calls[1].voice.name,'Microsoft Ayumi');
    // Simulate embedded webview dropping all voices without onstart -> surfaces clear error message
    s.engine.calls[1].onend();
    assert.equal(s.player.getSnapshot().status,'error');
    assert.match(s.player.getSnapshot().message,/預覽視窗|瀏覽器/);
  } finally {
    s.unsubscribe();
  }
});


test('站內韓文備用清單可對應到有效音檔，不接受未收錄文字',()=>{
  for (const text of ['안녕하세요','인정','기역','인']) assert.ok(Object.hasOwn(clips,text));
  for (const text of Object.keys(clips)) {
    const url = bundledSpeechURL(text,'ko','/');
    assert.ok(url, text);
    assert.ok(statSync(new URL('../public'+url,import.meta.url)).size>100, text);
  }
  assert.equal(bundledSpeechURL('우유','ja'),null);
  assert.equal(bundledSpeechURL('private user note','ko'),null);
});

test('韓文備用音檔等待真實播放事件，可切題停止，並提示點擊解鎖', async ()=>{
  let media;
  class Audio extends EventTarget {
    constructor(){super();media=this;}
    pause(){this.paused=true;}
    play(){this.paused=false;return this.blocked?Promise.reject(new DOMException('Blocked','NotAllowedError')):Promise.resolve();}
  }
  const player=createSpeechPlayer(()=>({Audio}));
  const unsubscribe=player.subscribe(()=>{});
  try {
    player.play('one','우유','ko','',.8);
    assert.equal(player.getSnapshot().status,'loading');
    assert.equal(media.playbackRate,.8);
    media.dispatchEvent(new Event('playing'));
    assert.equal(player.getSnapshot().status,'speaking');
    player.stop('one');
    assert.equal(media.paused,true);
    player.play('two','인정','ko');
    assert.equal(player.getSnapshot().owner,'two');
    media.dispatchEvent(new Event('ended'));
    assert.equal(player.getSnapshot().status,'idle');
    media.blocked=true;
    player.play('three','인정','ko');
    await Promise.resolve();
    assert.equal(player.getSnapshot().status,'error');
    assert.match(player.getSnapshot().message,/請點播放/);
    player.play('four','這不是韓文','ko');
    assert.match(player.getSnapshot().message,/沒有備用音檔/);
  } finally {
    unsubscribe();
  }
});

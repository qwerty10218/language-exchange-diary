import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {exchangeProfile,findProfile,profileEndpoint,projectProgress,recordProgressEvent} from './progress-sync.mjs';
import {normalizeProfileName} from './study-profile.mjs';
import {EMPTY_SPEECH,preferredVoice,speechPlayer} from './speech.mjs';
import type {Language} from './types';

export function previewSpeech() {
  const language:Language=preferredVoice(speechPlayer.getSnapshot().voices,'ja')?'ja':'ko';
  speechPlayer.play('welcome-audio',language==='ja'?'こんにちは':'안녕하세요',language);
}

export const endpoint=profileEndpoint(import.meta.env.VITE_PROGRESS_SYNC_URL);
type Translate=(text:string)=>string;
type SyncState=ReturnType<typeof projectProgress>;
type PracticeStore=ReturnType<typeof import('./study-profile.mjs').profileStorage>;

export function useProgressSync(username:string|null,storage:PracticeStore,read:()=>SyncState,apply:(next:SyncState)=>boolean,readOnly:boolean) {
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const active=useRef(false), failed=useRef(false), mounted=useRef(false);
  const timer=useRef<number|undefined>(undefined);
  const latest=useRef({read,apply,readOnly});
  latest.current={read,apply,readOnly};
  const refresh=useCallback(async ()=>{
    if(!endpoint||!username||active.current||latest.current.readOnly||failed.current)return;
    active.current=true;
    setBusy(true);
    try{
      const events=await exchangeProfile({storage,username,endpoint});
      if(!mounted.current)return;
      if(failed.current||!latest.current.apply(projectProgress(events,latest.current.read().game)))throw Error('local_storage');
      setMessage('進度已同步。');
    } catch {
      if(mounted.current)setMessage('同步未完成。可繼續練習，恢復連線後會重試。');
    } finally {
      active.current=false;
      if(mounted.current)setBusy(false);
    }
  },[storage,username]);
  const defer=useCallback(()=>{
    if(timer.current!==undefined)window.clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>void refresh(),600);
  },[refresh]);
  useEffect(()=>{
    mounted.current=true;
    if(!endpoint||!username)return;
    void refresh();
    const onResume=()=>{if(document.visibilityState==='visible')defer();};
    const onVisibility=()=>{if(document.visibilityState==='visible')defer();};
    window.addEventListener('online',onResume);
    window.addEventListener('focus',onResume);
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>{
      mounted.current=false;
      window.removeEventListener('online',onResume);
      window.removeEventListener('focus',onResume);
      document.removeEventListener('visibilitychange',onVisibility);
      if(timer.current!==undefined)window.clearTimeout(timer.current);
    };
  },[username,refresh,defer]);
  const queue=(data:Parameters<typeof recordProgressEvent>[1])=>{
    if(!username||readOnly)return;
    try{
      recordProgressEvent(storage,data);
      defer();
    } catch {
      failed.current=true;
      setMessage('此裝置無法保存同步佇列，已暫停同步。');
    }
  };
  return {busy,message,refresh,queue};
}

export function WelcomeGate({name,profileOpen,closeProfile,selectProfile,signOut,sound,setSound,t}:{
  name:string|null;profileOpen:boolean;closeProfile:()=>void;
  selectProfile:(name:string)=>Promise<void>;signOut:()=>void;
  sound:boolean|null;setSound:(value:boolean,remember:boolean)=>void;t:Translate;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [input,setInput]=useState('');
  const [confirm,setConfirm]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [remember,setRemember]=useState(false);
  const open=profileOpen||sound===null;
  const speech=useSyncExternalStore(speechPlayer.subscribe,speechPlayer.getSnapshot,()=>EMPTY_SPEECH);
  useEffect(()=>{
    const modal=dialog.current;
    if(open&&!modal?.open)modal?.showModal();
    if(!open&&modal?.open)modal.close();
  },[open]);
  useEffect(()=>{if(!profileOpen){setConfirm(null);setInput('');setError('');}},[profileOpen]);
  const continueWith=async (username:string,create=false)=>{
    if(!endpoint||busy)return;
    setBusy(true);
    setError('');
    try{
      const exists=await findProfile(endpoint,username,create);
      if(exists){await selectProfile(username);setConfirm(null);setInput('');}
      else setConfirm(username);
    }catch{setError('目前無法讀取練習紀錄，請稍後重試。');}
    finally{setBusy(false);}
  };
  return <>
    <dialog ref={dialog} className="profile-dialog" aria-labelledby="profile-title" onCancel={e=>{
      e.preventDefault();
      if(!busy&&profileOpen)closeProfile();
    }}>
      <header>
        <h2 id="profile-title">{t(profileOpen?'開始練習':'這次要開啟聲音嗎？')}</h2>
        {profileOpen&&<button className="profile-close" type="button" aria-label={t(name?'關閉':'訪客練習')} disabled={busy} onClick={closeProfile}>×</button>}
      </header>
      {sound===null&&<section className="profile-sound">
        {profileOpen&&<p>{t('這次要開啟聲音嗎？')}</p>}
        <fieldset className="sound-memory">
          <legend>{t('套用至')}</legend>
          <label><input type="radio" name="sound-memory" checked={!remember} onChange={()=>setRemember(false)}/> {t('僅此次')}</label>
          <label><input type="radio" name="sound-memory" checked={remember} onChange={()=>setRemember(true)}/> {t('記住選擇')}</label>
        </fieldset>
        <div className="profile-actions">
          <button type="button" className="primary-button" onClick={()=>setSound(true,remember)}>{t('開啟聲音')}</button>
          <button type="button" onClick={()=>setSound(false,remember)}>{t('關閉聲音')}</button>
        </div>
      </section>}
      {profileOpen&&endpoint&&<section className="profile-name">
        {name&&<p>{t('目前使用中')} · <strong>{name}</strong></p>}
        {confirm?<div>
          <p>{t('找不到練習紀錄。要為這個名稱建立新紀錄嗎？')} <strong>{confirm}</strong></p>
          <div className="profile-actions">
            <button type="button" className="primary-button" disabled={busy} onClick={()=>void continueWith(confirm,true)}>{t('建立紀錄')}</button>
            <button type="button" disabled={busy} onClick={()=>setConfirm(null)}>{t('取消')}</button>
          </div>
        </div>:<form onSubmit={e=>{
          e.preventDefault();
          const normalized=normalizeProfileName(input);
          if(normalized)void continueWith(normalized);
          else setError('請輸入 3–32 個英文字母、數字、底線或連字號，開頭須為字母或數字。');
        }}>
          <label>{t('使用者名稱')} <input value={input} onChange={e=>{setInput(e.target.value);setError('');}}
            placeholder="gary" autoComplete="username" spellCheck={false} maxLength={64} required disabled={busy}/></label>
          <div className="profile-actions">
            <button type="submit" className="primary-button" disabled={busy}>{t('繼續')}</button>
            {name?<button type="button" disabled={busy} onClick={signOut}>{t('登出')}</button>
              :<button type="button" disabled={busy} onClick={closeProfile}>{t('以訪客練習')}</button>}
          </div>
        </form>}
        <p className="device-note">{t('知道名稱的人可讀寫該名稱的練習紀錄。請勿使用私人資料。訪客練習不保存，舊進度不會匯入。')}</p>
        {busy&&<p role="status">{t('讀取紀錄中…')}</p>}
        {error&&<p role="alert">{t(error)}</p>}
      </section>}
    </dialog>
    {sound===true&&speech.owner==='welcome-audio'&&speech.message&&<p className="speech-start-note" role="status">{t(speech.message)} {t('可點題旁的發音鍵重試。')}</p>}
  </>;
}

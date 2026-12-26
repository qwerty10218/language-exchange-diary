import {useCallback, useEffect, useRef, useState} from 'react';
import {CODE_KEY, exchangeProgress, generateSyncCode, getSyncLink, checkSyncAccount, linkProgress, projectProgress, queueProgress} from './progress-sync.mjs';
type UiTranslate=(text:string)=>string;

const endpoint=import.meta.env.VITE_PROGRESS_SYNC_URL as string|undefined;
type SyncState=ReturnType<typeof projectProgress>;
type Link=NonNullable<ReturnType<typeof getSyncLink>>;

export function useProgressSync(read:()=>SyncState,apply:(next:SyncState)=>boolean,readOnly:boolean) {
  const [link,setLink]=useState<Link|null>(()=>{
    try{return getSyncLink(localStorage);}catch{return null;}
  });
  const [code,setCode]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const active=useRef(false), failed=useRef(false);
  const timer=useRef<number|undefined>(undefined);
  const latest=useRef({read,apply,readOnly,link,code});
  latest.current={read,apply,readOnly,link,code};
  const refresh=useCallback(async (target?:Link,secret?:string)=>{
    const state=latest.current;
    const account=target??state.link;
    const key=secret??state.code;
    if(!endpoint||!account||!key||active.current||state.readOnly||failed.current)return;
    active.current=true;
    setBusy(true);
    try{
      const events=await exchangeProgress({storage:localStorage,link:account,code:key,endpoint});
      if(failed.current||!latest.current.apply(projectProgress(events,latest.current.read().game)))throw Error('local_storage');
      setMessage('已同步並讀回進度。');
    } catch {
      setMessage('同步未完成。進度仍保留在這台裝置，連線後可重試。');
    } finally {
      active.current=false;
      setBusy(false);
    }
  },[]);
  const defer=useCallback(()=>{
    if(timer.current!==undefined)window.clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>void refresh(),850);
  },[refresh]);
  useEffect(()=>{
    if(!endpoint||!link)return;
    try{
      const saved=sessionStorage.getItem(CODE_KEY);
      if(saved){setCode(saved);void refresh(link,saved);}
    } catch {/* Manual unlock remains available. */}
  },[link,refresh]);
  useEffect(()=>{
    if(!code)return;
    const onResume=()=>{if(document.visibilityState==='visible')defer();};
    window.addEventListener('online',onResume);
    window.addEventListener('focus',onResume);
    return ()=>{
      window.removeEventListener('online',onResume);
      window.removeEventListener('focus',onResume);
      if(timer.current!==undefined)window.clearTimeout(timer.current);
    };
  },[code,defer]);
  const connect=async (username:string,secret:string,create:boolean)=>{
    if(!endpoint||readOnly||active.current)return;
    try{
      if(!create&&!latest.current.link)await checkSyncAccount(endpoint,username,secret);
      const {records,game,cards}=latest.current.read();
      const linked=await linkProgress(localStorage,username,secret,records,game,cards);
      setLink(linked);
      const key=secret.trim().toLowerCase();
      setCode(key);
      try{sessionStorage.setItem(CODE_KEY,key);}catch{/* Keep the code only in memory if needed. */}
      await refresh(linked,key);
    } catch (error) {
      const reason=error instanceof Error?error.message:'';
      setMessage(reason==='different_account'
        ?'本瀏覽器已連結其他同步資料，請使用另一個瀏覽器設定檔。'
                :reason==='remote_unavailable'
          ?'目前無法連到同步服務，請稍後重試。'
          :'無法連結。請核對使用者名稱及 48 碼同步碼。');
    }
  };
  const queue=(data:Parameters<typeof queueProgress>[1])=>{
    if(readOnly)return;
    try{
      if(queueProgress(localStorage,data))defer();
    } catch {
      failed.current=true;
      setMessage('此裝置無法保存同步佇列，已暫停同步。');
    }
  };
  const pause=()=>{
    if(active.current)return;
    try{sessionStorage.removeItem(CODE_KEY);}catch{/* Session reset still clears the in-memory code. */}
    setCode('');
    setMessage('已暫停連線。這台裝置仍可練習，重新連結後會補傳。');
  };
  const copyCode=async()=>{
    if(code)await navigator.clipboard.writeText(code);
  };
  return {enabled:!!endpoint,link,busy,message,connected:!!code,readOnly,connect,refresh,pause,queue,copyCode};
}

export function ProgressSyncSettings({sync,t}:{sync:ReturnType<typeof useProgressSync>;t:UiTranslate}) {
  const [username,setUsername]=useState('');
  const [code,setCode]=useState('');
  const [generated,setGenerated]=useState(false);
  const [copied,setCopied]=useState(false);
  if(!sync.enabled)return null;
  return <details className="home-settings">
    <summary>{t('跨裝置同步')}</summary>
    <p>{t('同步單字複習、打卡與手寫完成進度。進行中的題目保留在原裝置。')}</p>
    {sync.readOnly?<p>{t('此裝置的原始進度無法讀取，同步已停用。')}</p>:sync.connected
      ?<div className="sync-actions">
        <strong>{sync.link?.username}</strong>
        <button type="button" onClick={()=>void sync.refresh()} disabled={sync.busy}>{t('立即同步')}</button>
        <button type="button" onClick={async()=>{
          try{await sync.copyCode();setCopied(true);}catch{setCopied(false);}
        }}>{t(copied?'已複製':'複製同步碼')}</button>
        <button type="button" onClick={sync.pause} disabled={sync.busy}>{t('暫停連線')}</button>
      </div>
      :<form className="sync-form" onSubmit={e=>{e.preventDefault();void sync.connect(sync.link?.username??username,code,generated);}}>
        <label>{t('使用者名稱')} <input value={sync.link?.username??username}
          onChange={e=>setUsername(e.target.value)} readOnly={!!sync.link} required maxLength={32}
          pattern="[A-Za-z0-9][A-Za-z0-9_\-]{2,31}" autoComplete="off" spellCheck={false}/></label>
        <label>{t('同步碼')} <input value={code} onChange={e=>{setCode(e.target.value);setCopied(false);}}
          type={generated?'text':'password'} required minLength={48} maxLength={48}
          pattern="[A-Fa-f0-9]{48}" autoComplete="off" spellCheck={false}/></label>
        <p>{t('在另一裝置輸入同一名稱和同步碼。請私下保存同步碼，以便重新連線。')}</p>
        {generated&&<button type="button" onClick={async ()=>{
          try{await navigator.clipboard.writeText(code);setCopied(true);}catch{setCopied(false);}
        }}>{t(copied?'已複製':'複製同步碼')}</button>}
        {!sync.link&&!generated&&<button type="button" onClick={()=>{setCode(generateSyncCode());setGenerated(true);}}>{t('產生同步碼')}</button>}
        <button type="submit" className="primary-button" disabled={sync.busy}>{t('連結並同步')}</button>
      </form>}
    <p role="status">{t(sync.busy?'同步中…':sync.message)}</p>
  </details>;
}

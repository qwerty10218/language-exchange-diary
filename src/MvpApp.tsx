import {ChineseContext,useChinese} from './Chinese';
import type {ChineseScript} from './Chinese';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import jaEntries from '../data/ja.entries.json';
import koEntries from '../data/ko.entries.json';
import Review from './Review';
import Alphabet from './Alphabet';
import Quiz from './Quiz';
import DailyChallenge from './DailyChallenge';
import ThemeControl from './ThemeControl';
import {endpoint,previewSpeech,useProgressSync,WelcomeGate} from './ProgressSync';
import {exchangeProfile,projectProgress} from './progress-sync.mjs';
import {normalizeProfileName,PROFILE_KEY,profileStorage} from './study-profile.mjs';
import PwaBanner from './PwaBanner';
import SpeechButton,{AutoSpeechContext,SpeechAvailability} from './SpeechButton';
import {entrySpeechText,speechPlayer} from './speech.mjs';
import {loadScript,saveScript} from './zh-script.mjs';
import {sortAndFilterWords} from './word-sort.mjs';
import {filterByLetter} from './word-letter-filter.mjs';
import LetterFilter from './LetterFilter';

import { gradeWord, hangulMistakes, learningState, loadLearning, saveLearning } from './quiz-model.mjs';
import { wordLetters } from './word-letters.mjs';
import { loadProgress, recordReview, saveProgress, searchEntries } from './learning.mjs';
import { awardActivity, dailyQuestList, loadGameState, saveGameState, setGamePrefs, weekStamps } from './game-state.mjs';
import { writingCharacters, canPractice } from './writing';
import { setFeedbackPrefs } from './sound-fx.mjs';
import type { Entry, Language } from './types';
import './mvp.css';

const GuidedWriting = lazy(() => import('./GuidedWriting'));
const WritingHub = lazy(() => import('./WritingHub'));
const WritingLab = import.meta.env.DEV ? lazy(() => import('./WritingLab')) : null;
const entries: Record<Language, Entry[]> = { ja: jaEntries as Entry[], ko: koEntries as Entry[] };
type Page = 'home' | 'library' | 'word' | 'alphabet' | 'review' | 'challenge' | 'flashcards' | 'writing' | 'lab';
const pages: {id: Page; label: string; icon: 'home' | 'book' | 'grid' | 'cards' | 'pen'}[] = [
  {id:'home',label:'首頁',icon:'home'}, {id:'library',label:'單字',icon:'book'},
  {id:'alphabet',label:'字母',icon:'grid'}, {id:'review',label:'測驗',icon:'cards'},
  {id:'writing',label:'寫字',icon:'pen'},
];
const labels = { ko: '朋友教我的韓文', ja: '我教朋友的日文' };
function currentPage(): Page {
  const hash = window.location.hash.slice(1);
  return pages.some(p => p.id === hash) || hash === 'flashcards' || hash === 'word' || hash === 'challenge' || (import.meta.env.DEV && hash === 'lab') ? hash as Page : 'home';
}
function Icon({name}: {name: 'home' | 'book' | 'grid' | 'cards' | 'pen' | 'search'}) {
  const paths = {
    home: 'M3 10 12 3l9 7v10h-6v-6H9v6H3Z',
    book: 'M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-3-1-6-2-10 1Zm0 0v15',
    grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    cards: 'M7 4h14v17H7ZM3 17V1h14',
    pen: 'm4 16-1 5 5-1L21 7l-4-4Zm0 0 4 4M14 6l4 4',
    search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 6 6',
  };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
function EntryCard({entry,state,onOpen}:{entry:Entry;state:'new'|'practicing'|'mastered'|'due';onOpen:(entry:Entry)=>void}) {
  const {t}=useChinese();
  const badge = state === 'mastered' ? '★' : state === 'due' ? '●' : '';
  const badgeLabel = state === 'mastered' ? t('已掌握') : state === 'due' ? t('待複習') : '';
  return <article className="entry-card compact-word">
    <button className="entry-word-link" data-word-id={entry.id} onClick={()=>onOpen(entry)}>
      <span className="entry-summary-text">
        <span className="entry-original" lang={entry.language}>
          {entry.text}
          {badge && <span className={`mastery-dot is-${state}`} title={badgeLabel} aria-label={badgeLabel}> {badge}</span>}
        </span>
        <span className="entry-meaning">{t(entry.meaning_zh||'詞義待確認')}</span>
      </span>
      <span className="word-table-hint" aria-hidden="true">›</span>
    </button>
    <SpeechButton text={entrySpeechText(entry)} language={entry.language} label={entry.text} compact/>
  </article>;
}
function WordDetail({entry,onBack,onLetters,onPractice}:{entry:Entry;onBack:()=>void;onLetters:()=>void;onPractice:()=>void}){
  const {t,note}=useChinese();
  return <section className="word-detail notebook-panel" aria-label={t("單字詳細資料")}>
    <button className="text-button" onClick={onBack}>{t("← 返回單字表")}</button>
    <h2 lang={entry.language}>{entry.text}</h2><p className="word-detail-meaning">{t(entry.meaning_zh||'詞義待確認')}</p>
    <SpeechButton text={entrySpeechText(entry)} language={entry.language} label={entry.text} automatic/>
    <dl className="word-detail-fields">
      {entry.reading&&<><dt>{t("假名讀音")}</dt><dd lang={entry.language}>{entry.reading}</dd></>}
      {entry.romaji&&<><dt>{t("標準羅馬字")}</dt><dd data-preserve-script="true">{entry.romaji}</dd></>}
      {entry.personal_mnemonic&&<><dt>{t("朋友的記音")}</dt><dd data-preserve-script="true">{entry.personal_mnemonic}</dd></>}
      {entry.notes&&<><dt>{t("學習筆記")}</dt><dd>{note(entry.notes)}</dd></>}
    </dl>
    {entry.examples.length>0&&<section className="word-examples"><h3>{t("例句")}</h3>{entry.examples.map((example,i)=><div key={i}><p lang={entry.language}>{example.text}</p>{example.reading&&<p lang={entry.language}>{example.reading}</p>}<p>{t(example.meaning_zh)}</p></div>)}</section>}
    <div className="word-detail-actions">
      <button className="primary-button" onClick={onPractice}>{t("練習這個詞")}</button>
      <button className="secondary-button" onClick={onLetters}>{t("查看這個詞的字母 ›")}</button>
    </div>
    <p className="device-note">{t("合成語音並非真人錄音；原文、讀音與個人記音不會因中文顯示模式改變。")}</p>
  </section>;
}
const SOUND_KEY='language-exchange-diary:sound-choice:v1';

export default function MvpApp() {
  const [script,setScript]=useState<ChineseScript>(()=>loadScript());
  const changeScript=(mode:ChineseScript)=>{saveScript(mode);setScript(mode);};
  useEffect(()=>{document.documentElement.lang=script==='hans'?'zh-Hans':'zh-Hant';},[script]);
  return <ChineseContext value={script}><StudyEntrance chineseScript={script} changeScript={changeScript}/></ChineseContext>;
}

type ScriptProps={chineseScript:ChineseScript;changeScript:(mode:ChineseScript)=>void};
function StudyEntrance(props:ScriptProps) {
  const {t}=useChinese();
  const [username,setUsername]=useState<string|null>(()=>{
    try{const name=localStorage.getItem(PROFILE_KEY);return endpoint&&name?normalizeProfileName(name):null;}
    catch{return null;}
  });
  const [profileOpen,setProfileOpen]=useState(!!endpoint&&!username);
  useEffect(()=>{
    const change=(event:StorageEvent)=>{
      if(event.key!==PROFILE_KEY)return;
      const next=event.newValue?normalizeProfileName(event.newValue):null;
      setUsername(next);
      setProfileOpen(!!endpoint&&!next);
    };
    if(endpoint)window.addEventListener('storage',change);
    return ()=>window.removeEventListener('storage',change);
  },[]);
  const [sound,setSound]=useState<boolean|null>(()=>{
    try{const value=localStorage.getItem(SOUND_KEY);return value==='on'?true:value==='off'?false:null;}
    catch{return null;}
  });
  const [remembered,setRemembered]=useState(sound!==null);
  const chooseSound=(enabled:boolean,remember:boolean,test=true)=>{
    if(!enabled)speechPlayer.stop();
    else if(test)previewSpeech();
    setSound(enabled);
    try{
      if(remember)localStorage.setItem(SOUND_KEY,enabled?'on':'off');
      else localStorage.removeItem(SOUND_KEY);
      setRemembered(remember);
    }catch{setRemembered(false);}
  };
  const selectProfile=async (name:string)=>{
    if(!endpoint)return;
    const store=profileStorage(localStorage,name);
    const game=loadGameState(()=>store);
    if(game.readOnly||loadLearning(()=>store).readOnly||loadProgress(()=>store).error)throw Error('local_storage');
    const events=await exchangeProfile({storage:store,username:name,endpoint});
    const next=projectProgress(events,game.state);
    if(saveLearning(()=>store,next.records)||saveGameState(()=>store,next.game)||saveProgress(()=>store,next.cards)){
      throw Error('local_storage');
    }
    localStorage.setItem(PROFILE_KEY,name);
    setUsername(name);
    setProfileOpen(false);
  };
  const signOut=()=>{
    try{localStorage.removeItem(PROFILE_KEY);}catch{return;}
    setUsername(null);
    setProfileOpen(true);
  };
  return <>
    <WelcomeGate name={username} profileOpen={profileOpen} closeProfile={()=>setProfileOpen(false)}
      selectProfile={selectProfile} signOut={signOut} sound={sound} setSound={chooseSound} t={t}/>
    <MvpContent key={username??'@guest'} {...props} username={username} openProfile={()=>setProfileOpen(true)}
      autoSpeech={sound===true} remembered={remembered} chooseSound={chooseSound}/>
  </>;
}

function MvpContent({chineseScript,changeScript,username,openProfile,autoSpeech,remembered,chooseSound}:ScriptProps&{
  username:string|null;openProfile:()=>void;autoSpeech:boolean;remembered:boolean;
  chooseSound:(value:boolean,remember:boolean,test?:boolean)=>void;
}) {
  const practiceStore=useMemo(()=>profileStorage(username?window.localStorage:null,username),[username]);
  const {t}=useChinese();
  const [page, setPage] = useState<Page>(currentPage);
  const [sortOrder,setSortOrder]=useState<'original'|'recent'|'alphabet'>('original');
  const [selectedLetter,setSelectedLetter]=useState<string|null>(null);
  const [writingId, setWritingId] = useState('ko-a');
  const [writingStarted,setWritingStarted]=useState(()=>currentPage()==='writing');
  const [writingWord,setWritingWord]=useState<Entry|undefined>();
  const [writingKeys,setWritingKeys]=useState<string[]>([]);
  const writingKey=writingWord?`word:${writingWord.id}`:`letter:${writingId}`;
  const openWriting = (id: string) => { setWritingStarted(true);setWritingWord(undefined);setWritingId(id);setWritingKeys(keys=>keys.includes(`letter:${id}`)?keys:[...keys,`letter:${id}`]); window.location.hash='writing'; setPage('writing'); };
  const openWordWriting = (word: Entry) => { setWritingStarted(true);setWritingWord(word);setWritingKeys(keys=>keys.includes(`word:${word.id}`)?keys:[...keys,`word:${word.id}`]); window.location.hash='writing'; setPage('writing'); };
  const [language, setLanguage] = useState<Language>(() => {
    try { const target=currentPage();return (target==='challenge'||target==='review') && practiceStore.getItem('language-exchange-diary:'+target+'-lang')==='ko' ? 'ko' : 'ja'; }
    catch { return 'ja'; }
  });
  const switchLanguage=(lang:Language)=>{if(lang!==language){setLanguage(lang);setSelectedLetter(null);}};
  useLayoutEffect(()=>{speechPlayer.stop();},[page,language]);
  useEffect(()=>{
    if(page!=='challenge' && page!=='review') return;
    try {practiceStore.setItem('language-exchange-diary:'+page+'-lang',language);} catch {/* No effect on this visit. */}
  },[page,language]);
  const [queries, setQueries] = useState({ko:'',ja:''});
  const [selectedWords,setSelectedWords]=useState<Record<Language,string|null>>({ko:null,ja:null});
  const wordOrigins=useRef<Record<Language,{page:'library';scroll:number}>>({ja:{page:'library',scroll:0},ko:{page:'library',scroll:0}});
  const restoreScroll=useRef<number|null>(null);
  const [initialLearning]=useState(()=>loadLearning(()=>practiceStore));
  const [records,setRecords]=useState(initialLearning.records);
  const recordsRef=useRef(records);
  const [learningError,setLearningError]=useState(initialLearning.error);
  const [initialProgress] = useState(() => loadProgress(() => practiceStore));
  const [progress, setProgress] = useState(initialProgress.progress);
  const cardsRef=useRef(progress);
  const [storageError, setStorageError] = useState(initialProgress.error);
  const [initialGame] = useState(() => loadGameState(() => practiceStore));
  const [gameState, setGameState] = useState(initialGame.state);
  const gameRef = useRef(gameState);
  const sync=useProgressSync(
    username,practiceStore,
    ()=>({records:recordsRef.current,game:gameRef.current,cards:cardsRef.current}),
    next=>{
      const learningWrite=saveLearning(()=>practiceStore,next.records);
      const gameWrite=saveGameState(()=>practiceStore,next.game);
      const cardWrite=saveProgress(()=>practiceStore,next.cards);
      if(learningWrite||gameWrite||cardWrite)return false;
      cardsRef.current=next.cards;
      setProgress(next.cards);
      recordsRef.current=next.records;
      gameRef.current=next.game;
      setRecords(next.records);
      setGameState(next.game);
      return true;
    },
    initialLearning.readOnly||initialGame.readOnly||!!initialProgress.error,
  );
  useEffect(() => { setFeedbackPrefs({...gameState.prefs,sound:gameState.prefs.sound&&autoSpeech}); }, [gameState.prefs,autoSpeech]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const update = () => {if(currentPage()==='library'&&page==='word')restoreScroll.current=wordOrigins.current[language].scroll;setPage(currentPage());};
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, [page,language]);
  useEffect(() => {
    const target=page==='writing'?document.querySelector<HTMLElement>('[data-active-writing] h1'):heading.current;
    target?.setAttribute('tabindex','-1');target?.focus({preventScroll:true});
    if(page==='library'&&selectedWord){document.querySelector<HTMLElement>('[data-word-id="'+selectedWord.id+'"]')?.focus({preventScroll:true});}
  }, [page]);
  useEffect(()=>{
    document.title=t(pages.find(item=>item.id===page)?.label??(page==='word'?'單字詳情':page==='challenge'?'每日闖關':'翻卡複習'))+' · '+t('言語交換日記');
  },[page,chineseScript]);
  useEffect(()=>{
    const position=restoreScroll.current??0;restoreScroll.current=null;
    const frame=window.requestAnimationFrame(()=>window.scrollTo({top:position,behavior:'auto'}));
    return ()=>window.cancelAnimationFrame(frame);
  },[page]);
  const navigate = (target: Page) => { if(target==='writing')setWritingStarted(true);window.location.hash = target; setPage(target); };
  const query = queries[language];
  const selectedWord=entries[language].find(e=>e.id===selectedWords[language])??null;
  const letterLink=selectedWord?wordLetters(selectedWord):null;
  const openWord=(entry:Entry)=>{wordOrigins.current[entry.language]={page:'library',scroll:window.scrollY};setSelectedWords(current=>({...current,[entry.language]:entry.id}));navigate('word');window.scrollTo({top:0,behavior:'auto'});};
  const selectWord=(entry:Entry)=>{setSelectedWords(current=>({...current,[entry.language]:entry.id}));navigate('alphabet');};
  const returnToWord=()=>{const origin=wordOrigins.current[language];restoreScroll.current=origin.scroll;navigate(origin.page);};
  const onGrade=(id:string,correct:boolean,evidence?:{expected:string;typed:string})=>{
    const at=Date.now();
    const next=gradeWord(recordsRef.current,id,correct,at,evidence);recordsRef.current=next;setRecords(next);
    if(!initialLearning.readOnly) setLearningError(saveLearning(()=>practiceStore,next)??initialLearning.error);
    sync.queue({type:'grade',at,word:id,correct,errors:!correct&&evidence&&id.startsWith('ko-')?hangulMistakes(evidence.expected,evidence.typed):[]});
  };
  const onActivity=(delta:{xp?:number;rounds?:number;correct?:number;strokes?:number;writingId?:string|null})=>{
    const at=Date.now();
    const next=awardActivity(gameRef.current,delta,at);
    gameRef.current=next;
    setGameState(next);
    if(!initialGame.readOnly) saveGameState(()=>practiceStore,next);
    sync.queue({type:'activity',at,xp:delta.xp??0,rounds:delta.rounds??0,correct:delta.correct??0,strokes:delta.strokes??0,writingId:delta.writingId??null});
  };
  const togglePref=(key:'sound'|'haptics')=>{
    const next=setGamePrefs(gameRef.current,{[key]:!gameRef.current.prefs[key]});
    gameRef.current=next;
    setGameState(next);
    if(!initialGame.readOnly) saveGameState(()=>practiceStore,next);
  };
  const filtered = useMemo(()=>filterByLetter(sortAndFilterWords(searchEntries(entries[language],query) as Entry[],language,sortOrder),selectedLetter),[language,query,sortOrder,selectedLetter]);
  const resetFilters=()=>{setQueries({...queries,[language]:''});setSelectedLetter(null);setSortOrder('original');};
  const onAnswer = (id: string, status: 'remembered' | 'forgotten') => {
    const next = recordReview(cardsRef.current, id, status);
    cardsRef.current=next;
    setProgress(next);
    if (!initialProgress.error) setStorageError(saveProgress(() => practiceStore, next));
    sync.queue({type:'card',at:Date.now(),word:id,status});
    onActivity({ xp: status === 'remembered' ? 3 : 1, correct: status === 'remembered' ? 1 : 0 });
  };
  const quests = dailyQuestList(gameState);
  const stamps = weekStamps(gameState);
  const xpPercent = Math.min(100, Math.round((gameState.todayXp / Math.max(1, gameState.dailyGoalXp)) * 100));
  const languageTabs = <div className="language-tabs" role="group" aria-label={t("筆記語言")}>{(['ko','ja'] as const).map(lang => <button key={lang} aria-pressed={language === lang} onClick={() => switchLanguage(lang)}><span className="language-stamp" aria-hidden="true">{lang === 'ko' ? '한' : 'あ'}</span><span>{lang === 'ko' ? t('韓文筆記') : t('日文筆記')}<small>{t(labels[lang])}</small></span><span className="tab-count">{entries[lang].length}</span></button>)}</div>;
  const search = <div className="search-block"><label htmlFor="word-search">{t("搜尋")}{language === 'ko' ? t('韓文') : t('日文')}{t("筆記")}</label><div className="search-field"><Icon name="search"/><input id="word-search" type="search" value={query} onChange={e => setQueries({...queries,[language]:e.target.value})} placeholder={t("搜尋原文、中文、讀音或個人記音")} autoComplete="off"/>{query && <button className="clear-search" aria-label={t("清除搜尋")} onClick={() => setQueries({...queries,[language]:''})}>×</button>}</div></div>;
  const filterControls=<LetterFilter key={language} language={language} selected={selectedLetter} onSelect={setSelectedLetter} sort={sortOrder} onSort={setSortOrder} onReset={resetFilters}/>;
  const resultList = <><div className="list-heading"><h2>{query.trim()?t('搜尋結果'):t('全部詞句')}</h2>{(query||selectedLetter||sortOrder!=='original')&&<button className="text-button" onClick={resetFilters}>{t('重設')}</button>}<p role="status">{filtered.length}{t(" 筆")}</p></div>
    <div className="entry-list">{filtered.map((entry:Entry) => <EntryCard key={entry.id} entry={entry} state={learningState(records[entry.id]) as 'new'|'practicing'|'mastered'|'due'} onOpen={openWord}/>)}</div>
    {!filtered.length && <section className="empty-state"><h3>{t("沒有找到這個詞")}</h3><p>{t("可以試著輸入原文、中文或朋友的記音。")}</p><button onClick={resetFilters}>{t('重設搜尋與篩選')}</button></section>}
  </>;
  const activeWritingLang: Language = writingWord ? writingWord.language : (writingId.startsWith('ko-') ? 'ko' : 'ja');
  const nextPracticeCharacter = useMemo(() => {
    const pool = writingCharacters.filter(c => c.language === activeWritingLang && canPractice(c));
    if (!pool.length) return null;
    const currentIdx = pool.findIndex(c => c.id === writingId);
    return pool[(currentIdx + 1) % pool.length];
  }, [activeWritingLang, writingId]);
  return <AutoSpeechContext value={autoSpeech}><div className="mvp-shell">
    <a className="skip-link" href="#main-content" onClick={e=>{e.preventDefault();(page==='writing'?document.querySelector<HTMLElement>('[data-active-writing] h1'):heading.current)?.focus();}}>{t("跳至主要內容")}</a>
    <header className="mvp-topbar"><a className="brand" href="#home" onClick={()=>navigate('home')}><span className="brand-mark" aria-hidden="true">{t("言")}</span><span>{t("言語交換日記")}<small>LANGUAGE EXCHANGE DIARY</small></span></a>
      <div className="script-switch" role="group" aria-label={t("中文顯示")}><button aria-pressed={chineseScript==='hant'} onClick={()=>changeScript('hant')}>{t("繁")}</button><button aria-pressed={chineseScript==='hans'} onClick={()=>changeScript('hans')}>{t("简")}</button></div>
      <nav aria-label={t("主導覽")}>{pages.map(item => <a key={item.id} href={`#${item.id}`} aria-current={page===item.id||(page==='flashcards'||page==='challenge')&&item.id==='review'||page==='word'&&item.id==='library'?'page':undefined} onClick={()=>navigate(item.id)}><Icon name={item.icon}/><span>{t(item.label)}</span></a>)}</nav>
    </header>
    <PwaBanner home={page==='home'}/>
    {(writingStarted||page==='writing') && <div className="phase0-host" id="writing-content" hidden={page!=='writing'}><Suspense fallback={<p role="status">{t("載入書寫練習…")}</p>}>{[...new Set([...writingKeys,writingKey])].map(key=>{const word=key.startsWith('word:')?Object.values(entries).flat().find(e=>e.id===key.slice(5)):undefined;const isActive=key===writingKey;return <div key={key} data-active-writing={isActive?true:undefined} hidden={!isActive}><GuidedWriting entry={word} characterId={key.startsWith('letter:')?key.slice(7):'ko-a'} visible={page==='writing'&&isActive} onUnitCompleted={(unitId,isLast)=>onActivity({xp:isLast?8:4,strokes:1,writingId:unitId})} onNext={!word&&nextPracticeCharacter?()=>openWriting(nextPracticeCharacter.id):undefined} nextLabel={!word&&nextPracticeCharacter?nextPracticeCharacter.display:undefined} hub={isActive?<WritingHub language={activeWritingLang} entries={entries[activeWritingLang]} activeId={writingId} activeWordId={writingWord?.id} writingCounts={gameState.writingCounts} onSwitchLanguage={lang=>openWriting(lang==='ko'?'ko-a':'ja-a-hiragana')} onSelectCharacter={openWriting} onSelectWord={openWordWriting} onOpenAlphabet={()=>{switchLanguage(activeWritingLang);navigate('alphabet');}}/>:undefined} onBack={()=>{if(word){switchLanguage(word.language);setSelectedWords(current=>({...current,[word.language]:word.id}));navigate('word');}else{switchLanguage(key.slice(7).startsWith('ko-')?'ko':'ja');navigate('alphabet');}}}/></div>;})}</Suspense></div>}
    {page==='lab'&&WritingLab&&<Suspense fallback={<p>{t("載入調校室…")}</p>}><WritingLab/></Suspense>}
    <main id="main-content" tabIndex={-1} className="mvp-body" hidden={page==='writing'||page==='lab'}>
      {page==='home'
        ? <section className="simple-home">
            <p className="section-kicker">OUR LITTLE LANGUAGE NOTEBOOK</p>
            <h1 ref={page==='home'?heading:undefined} tabIndex={-1}>{t("今天想學什麼？")}</h1>
            <p>{t("日文與韓文的共同筆記，每天花 3 分鐘闖關、聽發音、描筆順，蓋下今日印章。")}</p>

            <section className="daily-hub notebook-panel" aria-label={t("今日手帳進度")}>
              <div className="daily-hub-header">
                <div>
                  <span className="daily-streak-pill">{gameState.streak > 0 ? t`🔥 連續 ${gameState.streak} 天` : t('🌱 開始今天第一顆印章')}</span>
                  <p className="daily-xp-caption">{t`今日進度 ${gameState.todayXp}／${gameState.dailyGoalXp} XP`}{gameState.todayXp >= gameState.dailyGoalXp ? t(' · 今日目標達成！') : ''}</p>
                </div>
                <div className="daily-lang-quick" role="group" aria-label={t("今日闖關語言")}>
                  <button type="button" aria-pressed={language==='ko'} onClick={()=>switchLanguage('ko')}>{t('韓文')}</button>
                  <button type="button" aria-pressed={language==='ja'} onClick={()=>switchLanguage('ja')}>{t('日文')}</button>
                </div>
              </div>
              <div className="daily-xp-bar" role="progressbar" aria-valuenow={gameState.todayXp} aria-valuemin={0} aria-valuemax={gameState.dailyGoalXp} aria-label={t("今日經驗值進度")}>
                <span style={{width:`${xpPercent}%`}}/>
              </div>
              <div className="week-stamps" aria-label={t("近七天練習印章")}>
                {stamps.map(day=><span key={day.dateKey} className={`stamp-cell${day.stamped?' is-stamped':''}${day.isToday?' is-today':''}`}><span>{day.stamped?'✓':day.weekday}</span><small>{day.isToday?t('今'):day.weekday}</small></span>)}
              </div>
              <button type="button" className="primary-button daily-cta" onClick={()=>navigate('challenge')}>
                <span>▶ {t`開始今日 3 分鐘${language==='ko'?t('韓文'):t('日文')}闖關`}</span>
                <small>{t('快答 · 消消樂 · 手寫')}</small>
              </button>
              <ul className="daily-quests" aria-label={t("今日微任務")}>
                {quests.map(q=><li key={q.id} className={q.done?'is-done':undefined}><span className="quest-check" aria-hidden="true">{q.done?'✓':'○'}</span><span>{t(q.title)}</span><small>{q.current}/{q.target}</small></li>)}
              </ul>
            </section>

            <div className="home-links">
              <button onClick={()=>navigate('library')}><Icon name="book"/><span><strong>{t("查單字")}</strong><small>{t("看意思、朋友記音與整詞發音")}</small></span><span aria-hidden="true">→</span></button>
              <button onClick={()=>navigate('alphabet')}><Icon name="grid"/><span><strong>{t("查字母")}</strong><small>{t("五十音／韓文 40 音與筆順")}</small></span><span aria-hidden="true">→</span></button>
              <button onClick={()=>navigate('writing')}><Icon name="pen"/><span><strong>{t("手寫練習站")}</strong><small>{t("每日推薦字元與韓文音節字塊")}</small></span><span aria-hidden="true">→</span></button>
              <button onClick={()=>navigate('review')}><Icon name="cards"/><span><strong>{t("拼字測驗與翻卡")}</strong><small>{t("錯題加權與間隔複習")}</small></span><span aria-hidden="true">→</span></button>
            </div>
            {endpoint&&<div className="profile-bar"><button type="button" onClick={openProfile}>{username?t("使用者")+ " · "+username:t("登入練習紀錄")}</button>{username&&<><button type="button" onClick={()=>void sync.refresh()} disabled={sync.busy}>{t("立即同步")}</button><span role="status">{t(sync.busy?"同步中…":sync.message)}</span></>}</div>}
            <details className="home-settings"><summary>{t("顯示與互動設定（深淺色／音效／震動）")}</summary>
              <ThemeControl/>
              <button type="button" aria-pressed={autoSpeech} onClick={()=>chooseSound(!autoSpeech,remembered)}>{t(autoSpeech?'自動朗讀：開':'自動朗讀：關')}</button>
              <button type="button" onClick={()=>chooseSound(autoSpeech,!remembered,false)}>{t(remembered?"清除記住的聲音選擇":"記住目前的聲音選擇")}</button>
              <div className="feedback-prefs" role="group" aria-label={t("互動回饋開關")}>
                <button type="button" aria-pressed={gameState.prefs.sound} onClick={()=>togglePref('sound')}>{gameState.prefs.sound?t('🔊 互動音效：開'):t('🔇 互動音效：關')}</button>
                <button type="button" aria-pressed={gameState.prefs.haptics} onClick={()=>togglePref('haptics')}>{gameState.prefs.haptics?t('📳 手機震動：開'):t('📴 手機震動：關')}</button>
              </div>
            </details>
            <p className="device-note">{t("使用名稱可同步練習紀錄。訪客練習不保存。")}</p>
          </section>
        : null}
        <div hidden={page==='home'}>
          <section className="page-intro">
            <h1 ref={page!=='home'?heading:undefined} tabIndex={-1}>{page==='library'?t('單字表'):page==='word'?t('單字詳情'):page==='alphabet'?(language==='ja'?t('五十音表'):t('韓文 40 音表')):page==='challenge'?t('每日混合闖關'):page==='review'?t('拼字測驗'):page==='flashcards'?t('翻卡練習'):t('學習')}</h1>
            <p>{page==='library'?t('搜尋、排序、篩選，點單字看詳細資料。'):page==='word'?t('查看讀音、例句與學習記音。'):page==='alphabet'?t('點字母查看讀音或進入書寫。'):page==='challenge'?t('四選一、消消樂、聽音與手寫輪番上陣，輕鬆拿印章！'):page==='review'?t('看中文，自己拼出日文或韓文。'):t('看原文，想一想它的意思。')}</p>
          </section>
          <section className="focused-workspace">
            {languageTabs}
            {page==='library'&&<>{search}{filterControls}<SpeechAvailability language={language}/>{resultList}</>}
            {page==='word'&&(selectedWord?<WordDetail entry={selectedWord} onBack={returnToWord} onPractice={()=>openWordWriting(selectedWord)} onLetters={()=>selectWord(selectedWord)}/>:<section className="empty-state"><h3>{t("請先選擇單字")}</h3><button onClick={()=>navigate('library')}>{t("回到單字表")}</button></section>)}
            <div hidden={page!=='alphabet'}><Alphabet visible={page==='alphabet'} language={language} onWrite={openWriting} linkedWord={selectedWord} linkedLetters={letterLink} onReturn={selectedWord?()=>navigate('word'):undefined} onQuiz={()=>navigate('review')}/></div>
            {page==='challenge'&&<DailyChallenge storage={practiceStore} key={language} entries={entries[language]} language={language} records={records} streak={gameState.streak} onGrade={onGrade} onActivity={onActivity} onExit={()=>navigate('home')}/>}
            <div hidden={page!=='review'}>
              <div className="challenge-shortcut"><button className="text-button" onClick={()=>navigate('challenge')}>{t("🎮 改玩每日混合闖關 →")}</button></div>
              <div className="mode-switch"><button className="text-button" onClick={()=>navigate('flashcards')}>{t("改用翻卡練習 →")}</button></div>
              {(['ko','ja'] as const).map(lang=><div key={lang} hidden={lang!==language}><Quiz storage={practiceStore} entries={entries[lang]} language={lang} active={page==='review'&&lang===language} records={records} preferredId={selectedWords[lang]} onGrade={onGrade} onLookup={()=>navigate('alphabet')} storageError={learningError} onActivity={onActivity}/></div>)}
            </div>
            <div hidden={page!=='flashcards'}>
              <div className="mode-switch"><button className="text-button" onClick={()=>navigate('review')}>{t("← 回到拼字測驗")}</button></div>
              {storageError&&<p className="storage-warning" role="alert">{t(storageError)}</p>}
              {(['ko','ja'] as const).map(lang=><div key={lang} hidden={lang!==language}><Review active={page==="flashcards"&&lang===language} entries={entries[lang]} language={lang} progress={progress} onAnswer={onAnswer} onBrowse={()=>navigate('library')}/></div>)}
            </div>
          </section>
        </div>
      <footer className="mvp-footer"><span>{t("言語交換日記 · 一起學，一起記。")}</span><p>{t("整詞發音使用裝置合成語音，非真人錄音；詞庫更新後需重新部署才會同步。")} <a href={`${import.meta.env.BASE_URL}licenses/OpenCC-APACHE-2.0.txt`}>{t('繁簡字典：OpenCC 授權')}</a></p></footer>
    </main>
  </div></AutoSpeechContext>;
}

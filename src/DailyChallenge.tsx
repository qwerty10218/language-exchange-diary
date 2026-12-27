import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { buildDailyChallenge } from './challenge-model.mjs';
import { wordWritingUnits } from './writing-units';
import { EMPTY_SPEECH, entrySpeechText, speechPlayer, preferredVoice } from './speech.mjs';
import { playCorrect, playWrong, playCelebration } from './sound-fx.mjs';
import SpeechButton from './SpeechButton';
import { useChinese } from './Chinese';
import type { Entry, Language } from './types';
import type { LearningRecords } from './study-types';
import type { WritingCharacter } from './writing';

const Phase0 = lazy(() => import('./Phase0'));

type ChoiceStep = {
  id: string;
  kind: 'choice' | 'listen';
  direction: 'to_meaning' | 'to_word';
  entry: Entry;
  prompt: string;
  reading: string;
  options: { id: string; label: string; sub: string; correct: boolean }[];
};

type MatchStep = {
  id: string;
  kind: 'match';
  pairs: { id: string; text: string; meaning: string; entry: Entry }[];
  leftOrder: string[];
  rightOrder: string[];
};

type WriteStep = {
  id: string;
  kind: 'write';
  entry: Entry;
  character: WritingCharacter;
};

type ChallengeStep = ChoiceStep | MatchStep | WriteStep;

type Props = {
  storage: Pick<Storage,"getItem"|"setItem">;
  entries: Entry[];
  language: Language;
  records: LearningRecords;
  streak: number;
  onGrade: (id: string, correct: boolean) => void;
  onActivity: (delta: { xp?: number; rounds?: number; correct?: number; strokes?: number; writingId?: string | null }) => void;
  onExit: () => void;
};

export default function DailyChallenge({ storage, entries, language, records, streak, onGrade, onActivity, onExit }: Props) {
  const { t } = useChinese();
  const key = 'language-exchange-diary:challenge:v1:' + language;
  const speechState = useSyncExternalStore(speechPlayer.subscribe, speechPlayer.getSnapshot, () => EMPTY_SPEECH);
  const speechAvailable = Boolean(speechState.supported && preferredVoice(speechState.voices, language));
  const buildRound = () => buildDailyChallenge(entries, language, records, {
    speechAvailable,
    writableUnitForEntry: (entry: Entry) => wordWritingUnits(entry).supported[0] ?? null,
  }) as ChallengeStep[];
  const signature = JSON.stringify(entries.map(entry => [entry.id, entry.text, entry.meaning_zh, entry.reading]));
  const [loaded] = useState(() => {
    try {
      const raw = storage.getItem(key);
      if (raw === null) return { snapshot: null, blocked: false };
      const data = JSON.parse(raw);
      if (!data || data.version !== 1) return { snapshot: null, blocked: true };
      if (data.signature !== signature) return { snapshot: null, blocked: false };
      const ids = new Set(entries.map(entry => entry.id));
      const validStep = (step: ChallengeStep) => {
        if (!step || typeof step.id !== 'string') return false;
        if (step.kind === 'match') return Array.isArray(step.pairs) && step.pairs.every(pair => ids.has(pair.id))
          && Array.isArray(step.leftOrder) && Array.isArray(step.rightOrder);
        if (!('entry' in step) || !ids.has(step.entry?.id)) return false;
        if (step.kind === 'write') return Boolean(step.character?.paths?.length);
        return (step.kind === 'choice' || step.kind === 'listen') && Array.isArray(step.options)
          && step.options.length === 4 && step.options.every(option => ids.has(option.id));
      };
      if (!Array.isArray(data.steps) || !data.steps.length || data.steps.length > 6 ||
          !data.steps.every(validStep) || !Number.isInteger(data.index) ||
          data.index < 0 || data.index >= data.steps.length ||
          !['combo','peakCombo','xpEarned','correctCount','answeredCount'].every(k => Number.isSafeInteger(data[k]) && data[k] >= 0) ||
          typeof data.stepDone !== 'boolean' || typeof data.roundFinished !== 'boolean' ||
          !Array.isArray(data.matchedIds)) return { snapshot: null, blocked: true };
      return { snapshot: data, blocked: false };
    } catch { return { snapshot: null, blocked: true }; }
  });
  const saved = loaded.snapshot;
  const [resumeError, setResumeError] = useState(loaded.blocked);
  const [steps, setSteps] = useState<ChallengeStep[]>(() => saved?.steps ?? buildRound());
  const [index, setIndex] = useState<number>(saved?.index ?? 0);
  const [combo, setCombo] = useState<number>(saved?.combo ?? 0);
  const [peakCombo, setPeakCombo] = useState<number>(saved?.peakCombo ?? 0);
  const [xpEarned, setXpEarned] = useState<number>(saved?.xpEarned ?? 0);
  const [correctCount, setCorrectCount] = useState<number>(saved?.correctCount ?? 0);
  const [answeredCount, setAnsweredCount] = useState<number>(saved?.answeredCount ?? 0);
  const [selectedOption, setSelectedOption] = useState<string | null>(saved?.selectedOption ?? null);
  const [stepDone, setStepDone] = useState<boolean>(saved?.stepDone ?? false);
  const [stepCorrect, setStepCorrect] = useState<boolean | null>(saved?.stepCorrect ?? null);
  const [pickedLeft, setPickedLeft] = useState<string | null>(null);
  const [pickedRight, setPickedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>(saved?.matchedIds ?? []);
  const [mismatchFlash, setMismatchFlash] = useState<string | null>(null);
  const [roundFinished, setRoundFinished] = useState<boolean>(saved?.roundFinished ?? false);
  const finished = useRef(roundFinished);

  useEffect(() => {
    if (!steps.length || loaded.blocked) return;
    try {
      storage.setItem(key, JSON.stringify({
        version: 1, signature, steps, index, combo, peakCombo, xpEarned, correctCount,
        answeredCount, selectedOption, stepDone, stepCorrect, matchedIds, roundFinished,
      }));
      storage.setItem('language-exchange-diary:challenge-lang', language);
    } catch { setResumeError(true); }
  }, [key, language, signature, steps, index, combo, peakCombo, xpEarned, correctCount, answeredCount,
    selectedOption, stepDone, stepCorrect, matchedIds, roundFinished, loaded.blocked]);

  const step = steps[index];
  const [matchSpeech,setMatchSpeech]=useState<{stepId:string;wordId:string}|null>(null);
  const matchEntry=step?.kind==='match'?entries.find(entry=>entry.id===(matchSpeech?.stepId===step.id?matchSpeech.wordId:step.leftOrder[0])):undefined;

  const resetStepUi = () => {
    setSelectedOption(null);
    setStepDone(false);
    setStepCorrect(null);
    setPickedLeft(null);
    setPickedRight(null);
    setMatchedIds([]);
    setMismatchFlash(null);
  };

  const restart = () => {
    setSteps(buildRound());
    finished.current = false;
    resetStepUi();
    setIndex(0);
    setCombo(0);
    setPeakCombo(0);
    setXpEarned(0);
    setCorrectCount(0);
    setAnsweredCount(0);
    setRoundFinished(false);
  };

  const advance = () => {
    if (finished.current) return;
    if (index + 1 >= steps.length) {
      finished.current = true;
      const finishBonus = 15;
      setXpEarned(x => x + finishBonus);
      setRoundFinished(true);
      onActivity({ xp: finishBonus, rounds: answeredCount > 0 ? 1 : 0 });
      playCelebration();
      return;
    }
    resetStepUi();
    setIndex(i => i + 1);
  };

  const handleChoice = (option: ChoiceStep['options'][number]) => {
    if (stepDone || !step || (step.kind !== 'choice' && step.kind !== 'listen')) return;
    setSelectedOption(option.id);
    setStepDone(true);
    setStepCorrect(option.correct);
    setAnsweredCount(c => c + 1);
    onGrade(step.entry.id, option.correct);
    if (option.correct) {
      const nextCombo = combo + 1;
      const gain = 5 + (nextCombo >= 3 ? 2 : 0);
      setCombo(nextCombo);
      setPeakCombo(p => Math.max(p, nextCombo));
      setCorrectCount(c => c + 1);
      setXpEarned(x => x + gain);
      onActivity({ xp: gain, correct: 1 });
      playCorrect(nextCombo);
    } else {
      setCombo(0);
      playWrong();
    }
  };

  const tryMatchPair = (leftId: string, rightId: string, matchStep: MatchStep) => {
    if (leftId === rightId) {
      const nextMatched = [...matchedIds, leftId];
      setMatchedIds(nextMatched);
      setPickedLeft(null);
      setPickedRight(null);
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setPeakCombo(p => Math.max(p, nextCombo));
      setXpEarned(x => x + 3);
      onActivity({ xp: 3, correct: 1 });
      playCorrect(nextCombo);
      if (nextMatched.length >= matchStep.pairs.length) {
        setStepDone(true);
        setStepCorrect(true);
        setCorrectCount(c => c + 1);
        setAnsweredCount(c => c + 1);
      }
    } else {
      setMismatchFlash(`${leftId}:${rightId}`);
      setCombo(0);
      playWrong();
      window.setTimeout(() => {
        setPickedLeft(null);
        setPickedRight(null);
        setMismatchFlash(null);
      }, 420);
    }
  };

  const pickLeft = (id: string, matchStep: MatchStep) => {
    if (matchedIds.includes(id) || mismatchFlash) return;
    setPickedLeft(id);
    if (pickedRight) tryMatchPair(id, pickedRight, matchStep);
  };

  const pickRight = (id: string, matchStep: MatchStep) => {
    if (matchedIds.includes(id) || mismatchFlash) return;
    setPickedRight(id);
    if (pickedLeft) tryMatchPair(pickedLeft, id, matchStep);
  };

  if (!steps.length) {
    return (
      <section className="notebook-panel challenge-panel">
        <h2>{t('目前詞條數不足，無法開啟混合闖關')}</h2>
        <button className="primary-button" onClick={onExit}>{t('回到首頁')}</button>
      </section>
    );
  }

  if (roundFinished) {
    const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 100;
    return (
      <section className="notebook-panel challenge-summary" aria-live="polite">
        <div className="finish-mark" aria-hidden="true">★</div>
        <p className="section-kicker">DAILY CHALLENGE COMPLETE</p>
        <h2>{t('太棒了！完成今日一輪闖關')}</h2>
        <div className="challenge-metrics">
          <span><strong>+{xpEarned}</strong>{t('獲得 XP')}</span>
          <span><strong>{accuracy}%</strong>{t('本輪準確率')}</span>
          <span><strong>{peakCombo}</strong>{t('最高連擊')}</span>
          <span><strong>{Math.max(1, streak)}</strong>{t('連續天數')}</span>
        </div>
        <p className="muted">{t('這份紀錄會儲存在本機手帳，明天再花 3 分鐘蓋下新印章！')}</p>
        <div className="review-actions">
          <button className="primary-button" onClick={restart}>{t('再闖一關 →')}</button>
          <button onClick={onExit}>{t('回到今日手帳')}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="challenge-panel" aria-label={t('每日混合闖關')}>
      {resumeError && <p role="status">{t('目前無法儲存續練進度。')}</p>}
      <div className="challenge-hud">
        <button type="button" className="text-button" onClick={onExit}>{t('← 暫停練習')}</button>
        <div className="challenge-progress-track" role="progressbar" aria-valuenow={index + (stepDone ? 1 : 0)} aria-valuemin={0} aria-valuemax={steps.length} aria-label={t('闖關進度')}>
          <span style={{ width: `${Math.round(((index + (stepDone ? 1 : 0)) / steps.length) * 100)}%` }} />
        </div>
        <span className="challenge-xp-pill">+{xpEarned} XP</span>
        {combo >= 2 && <span className="challenge-combo-pill" aria-live="polite">{t`🔥 ${combo} 連擊`}</span>}
      </div>

      {step && (step.kind === 'choice' || step.kind === 'listen') && (
        <section className={`notebook-panel challenge-card${stepDone ? (stepCorrect ? ' answer-correct' : ' answer-wrong') : ''}`}>
          <p className="section-kicker">
            {step.kind === 'listen'
              ? t('聽音辨詞 · 裝置合成語音')
              : step.direction === 'to_meaning'
                ? t('四選一快答 · 選出中文意思')
                : t('四選一快答 · 選出對應原文')}
          </p>
          {step.kind === 'listen' ? (
            <div className="challenge-listen-box">
              <SpeechButton key={step.id} text={entrySpeechText(step.entry)} language={language} label={t('聽題目')} compact automatic />
              <p className="muted">{t('點擊聽發音，選出正確的意思')}</p>
            </div>
          ) : (
            <>
              <h2 className="challenge-prompt" lang={step.direction === 'to_meaning' ? language : undefined}>
                {step.direction === 'to_meaning' ? step.prompt : t(step.prompt)}
              </h2>
              {step.reading && <p className="challenge-reading" lang={language}>{step.reading}</p>}
              <SpeechButton key={step.id} text={entrySpeechText(step.entry)} language={language} label={t("本題發音")} compact automatic/>
            </>
          )}

          <div className="challenge-options">
            {step.options.map(opt => {
              const isSelected = selectedOption === opt.id;
              const stateClass = stepDone
                ? opt.correct
                  ? ' is-correct'
                  : isSelected
                    ? ' is-wrong'
                    : ''
                : '';
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`challenge-option${stateClass}`}
                  disabled={stepDone}
                  onClick={() => handleChoice(opt)}
                >
                  <span lang={step.direction === 'to_word' ? language : undefined}>
                    {step.direction === 'to_word' ? opt.label : t(opt.label)}
                  </span>
                  {opt.sub && <small lang={language}>{opt.sub}</small>}
                </button>
              );
            })}
          </div>

          {stepDone && (
            <div className="quiz-feedback" role="status">
              <h3>{stepCorrect ? t('✓ 答對了！節奏很好') : t('✕ 差一點，記住這個提示')}</h3>
              <p>
                <strong lang={language}>{step.entry.text}</strong> · {t(step.entry.meaning_zh || '')}
              </p>
              {step.entry.personal_mnemonic && (
                <p>{t('朋友的記音：')}<span data-preserve-script="true">{step.entry.personal_mnemonic}</span></p>
              )}
              <div className="quiz-actions">
                <button type="button" className="primary-button" onClick={advance}>
                  {index + 1 >= steps.length ? t('查看通關結果 →') : t('下一題 →')}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {step && step.kind === 'match' && (
        <section className={`notebook-panel challenge-card${stepDone ? ' answer-correct' : ''}`}>
          <p className="section-kicker">{t('字義配對消消樂 · 點兩兩配對')}</p>
          <p className="muted">{t`已配對 ${matchedIds.length}／${step.pairs.length} 組`}</p>
          {matchEntry&&<SpeechButton key={step.id} text={entrySpeechText(matchEntry)} language={language} label={t("配對詞語發音")} compact automatic/>}
          <div className="match-columns">
            <div className="match-col">
              {step.leftOrder.map(id => {
                const pair = step.pairs.find(p => p.id === id)!;
                const matched = matchedIds.includes(id);
                const selected = pickedLeft === id;
                const wrong = mismatchFlash?.startsWith(`${id}:`);
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={matched}
                    aria-pressed={selected}
                    className={`match-tile${matched ? ' is-matched' : ''}${wrong ? ' is-wrong' : ''}`}
                    lang={language}
                    onClick={() => {setMatchSpeech({stepId:step.id,wordId:id});pickLeft(id, step);}}
                  >
                    {matched ? '✓ ' : ''}{pair.text}
                  </button>
                );
              })}
            </div>
            <div className="match-col">
              {step.rightOrder.map(id => {
                const pair = step.pairs.find(p => p.id === id)!;
                const matched = matchedIds.includes(id);
                const selected = pickedRight === id;
                const wrong = mismatchFlash?.endsWith(`:${id}`);
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={matched}
                    aria-pressed={selected}
                    className={`match-tile${matched ? ' is-matched' : ''}${wrong ? ' is-wrong' : ''}`}
                    onClick={() => pickRight(id, step)}
                  >
                    {matched ? '✓ ' : ''}{t(pair.meaning)}
                  </button>
                );
              })}
            </div>
          </div>
          {stepDone && (
            <div className="quiz-feedback" role="status">
              <h3>{t('✓ 全部配對消除！')}</h3>
              <button type="button" className="primary-button" onClick={advance}>
                {index + 1 >= steps.length ? t('查看通關結果 →') : t('繼續下一題 →')}
              </button>
            </div>
          )}
        </section>
      )}

      {step && step.kind === 'write' && (
        <section className="notebook-panel challenge-card challenge-write-card">
          <div className="challenge-write-head">
            <div>
              <p className="section-kicker">{t('手寫挑戰 · 動手記更牢')}</p>
              <h2>
                <span lang={language}>{step.character.display}</span>
                <small> · {t('來自')} <span lang={language}>{step.entry.text}</span>（{t(step.entry.meaning_zh || '')}）</small>
              </h2>
            </div>
            <button type="button" className="text-button" onClick={advance}>{t('略過手寫 →')}</button>
          </div>
          <SpeechButton key={step.id} text={step.character.reading||entrySpeechText(step.entry)} language={language} label={step.character.display} compact automatic/>
          <Suspense fallback={<p role="status">{t('載入書寫畫布…')}</p>}>
            <Phase0
              key={step.id}
              practiceCharacter={step.character}
              initialCharacterId={step.character.id}
              visible
              onComplete={() => {
                const gain = 10;
                setXpEarned(x => x + gain);
                setCorrectCount(c => c + 1);
                setAnsweredCount(c => c + 1);
                onActivity({ xp: gain, strokes: 1, writingId: step.character.id });
                advance();
              }}
            />
          </Suspense>
        </section>
      )}
    </section>
  );
}

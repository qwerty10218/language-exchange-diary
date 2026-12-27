export const MAX_BATCH = 20;
export const PAGE_SIZE = 200;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const USERNAME = /^[a-z0-9][a-z0-9_-]{2,31}$/;
export const CODE = /^[0-9a-f]{48}$/;
export const DAY = /^20\d\d-\d\d-\d\d$/;
const word = /^(ja|ko)-[a-z0-9-]{1,100}$/;
const ink = /^[\u3040-\u30ff\u3131-\u318e\uac00-\ud7a3a-z0-9-]{1,100}$/u;
const hangul = /^[ㄱ-ㅣ가-힣]$/u;
const integer = (n, max=10000000) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const time = n => integer(n, 4102444800000);
const only = (o, keys) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k=>keys.includes(k));
const counters = (o, pattern, max) => only(o, Object.keys(o ?? {})) && Object.entries(o).length<=max &&
  Object.entries(o).every(([k,n])=>pattern.test(k)&&integer(n));
const quest = q => only(q,['rounds','correct','strokes']) && ['rounds','correct','strokes'].every(k=>integer(q[k]));
const record = r => only(r,['correct','wrong','streak','lastPracticed','nextReview','state','legacyReview','hangulErrors']) &&
  ['correct','wrong','streak'].every(k=>integer(r[k])) && r.streak<=r.correct &&
  [r.lastPracticed,r.nextReview].every(n=>n===null||time(n)) &&
  ['new','practicing','mastered','due'].includes(r.state) &&
  (r.legacyReview===undefined||['remembered','forgotten'].includes(r.legacyReview)) &&
  (r.hangulErrors===undefined||counters(r.hangulErrors,hangul,500));
const game = g => only(g,['todayDate','todayXp','totalXp','history','streak','bestStreak','lastActiveDate','todayQuests','writingCounts']) &&
  DAY.test(g.todayDate) && [g.todayXp,g.totalXp,g.streak,g.bestStreak].every(n=>integer(n)) &&
  (g.lastActiveDate===null||DAY.test(g.lastActiveDate)) && Array.isArray(g.history) && g.history.length<=30 &&
  g.history.every(d=>DAY.test(d)) && quest(g.todayQuests) && counters(g.writingCounts,ink,1000);
export function validSyncEvent(e) {
  if (!e || typeof e !== 'object' || !UUID.test(e.id) || !time(e.at)) return false;
  switch(e.type) {
    case 'baseline': return only(e,['id','at','type','records','game','cards']) &&
      only(e.records,Object.keys(e.records??{})) && Object.entries(e.records).length<=1000 &&
      Object.entries(e.records).every(([id,r])=>word.test(id)&&record(r)) && game(e.game) &&
      only(e.cards,Object.keys(e.cards??{})) && Object.entries(e.cards).length<=1000 &&
      Object.entries(e.cards).every(([id,v])=>word.test(id)&&['remembered','forgotten'].includes(v));
    case 'card': return only(e,['id','at','type','word','status']) &&
      word.test(e.word) && ['remembered','forgotten'].includes(e.status);
    case 'grade': return only(e,['id','at','type','word','correct','errors']) && word.test(e.word) &&
      typeof e.correct==='boolean' && Array.isArray(e.errors) && e.errors.length<=80 &&
      e.errors.every(x=>hangul.test(x)) && (!e.errors.length||(!e.correct&&e.word.startsWith('ko-')));
    case 'activity': return only(e,['id','at','type','xp','rounds','correct','strokes','writingId']) &&
      ['xp','rounds','correct','strokes'].every(k=>integer(e[k],1000)) &&
      (e.writingId===null||ink.test(e.writingId)||(typeof e.writingId==="string"&&e.writingId.startsWith("word:")&&word.test(e.writingId.slice(5))));
    default: return false;
  }
}
export async function syncAccount(username,code) {
  const material=new TextEncoder().encode('diary-progress:v1:'+username+':'+code);
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',material));
  return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
}

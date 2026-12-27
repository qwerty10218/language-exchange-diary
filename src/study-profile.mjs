import {USERNAME} from './sync-protocol.mjs';

export const PROFILE_KEY = 'language-exchange-diary:active-profile:v1';
const prefix = 'language-exchange-diary:profile:v1:';

export function normalizeProfileName(value) {
  const username = value.normalize('NFKC').trim().toLowerCase();
  return USERNAME.test(username) ? username : null;
}

// The null profile is a tab-local guest workspace. It never opens persistent storage.
export function profileStorage(store, username) {
  if (username === null) {
    const values = new Map();
    return {
      get length() { return values.size; },
      key(index) { return [...values.keys()][index] ?? null; },
      getItem(key) { return values.get(key) ?? null; },
      setItem(key, value) { values.set(key, value); },
      removeItem(key) { values.delete(key); },
    };
  }
  if (normalizeProfileName(username) !== username) throw Error('invalid_profile');
  const scoped = prefix + username + ':';
  const keys = () => Array.from({length:store.length}, (_,i)=>store.key(i))
    .filter(key=>key?.startsWith(scoped)).map(key=>key.slice(scoped.length));
  return {
    get length() { return keys().length; },
    key(index) { return keys()[index] ?? null; },
    getItem(key) { return store.getItem(scoped+key); },
    setItem(key,value) { store.setItem(scoped+key,value); },
    removeItem(key) { store.removeItem(scoped+key); },
  };
}

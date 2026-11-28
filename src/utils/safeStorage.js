/**
 * Crash-proof localStorage helpers shared by every tool.
 *
 * - Storage can be missing or throw (private mode, blocked site data, quota).
 * - Saved JSON can be corrupt or come from an older version of a tool.
 * Neither case may crash the app: reads fall back to defaults, writes report failure.
 */

export const APP_STORAGE_PREFIX = 'shakti_tools_';

function getStore() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Empty value of the same shape as `template` ('' for strings, 0 for numbers, …). */
function blankLike(template) {
  if (Array.isArray(template)) return [];
  if (isPlainObject(template)) {
    const out = {};
    for (const k of Object.keys(template)) out[k] = blankLike(template[k]);
    return out;
  }
  if (typeof template === 'number') return 0;
  if (typeof template === 'boolean') return false;
  return '';
}

/**
 * Overlay `saved` on `defaults` so every field the current code expects exists.
 * - objects: merged key by key (extra saved keys are kept)
 * - arrays: saved array wins; if the default array holds objects, saved entries that
 *   are not objects are dropped and missing fields are filled with blanks
 * - primitives: a saved string/number/boolean wins (inputs store numbers as strings);
 *   anything else (object, null, undefined) falls back to the default
 */
export function mergeWithDefaults(defaults, saved) {
  if (isPlainObject(defaults)) {
    if (!isPlainObject(saved)) return structuredCloneSafe(defaults);
    const out = { ...saved };
    for (const k of Object.keys(defaults)) out[k] = mergeWithDefaults(defaults[k], saved[k]);
    return out;
  }
  if (Array.isArray(defaults)) {
    if (!Array.isArray(saved)) return structuredCloneSafe(defaults);
    const template = defaults.find(isPlainObject);
    if (!template) return saved;
    const blank = blankLike(template);
    return saved.filter(isPlainObject).map((item) => mergeWithDefaults(blank, item));
  }
  if (['string', 'number', 'boolean'].includes(typeof saved)) {
    if (typeof saved === 'number' && !Number.isFinite(saved)) return defaults;
    return saved;
  }
  return defaults;
}

function structuredCloneSafe(v) {
  return v === undefined ? v : JSON.parse(JSON.stringify(v));
}

/** Read JSON; corrupt values are removed and `fallback` (deep-copied) is returned. */
export function loadJSON(key, fallback) {
  const store = getStore();
  if (!store) return structuredCloneSafe(fallback);
  let raw;
  try {
    raw = store.getItem(key);
  } catch {
    return structuredCloneSafe(fallback);
  }
  if (raw === null || raw === undefined) return structuredCloneSafe(fallback);
  try {
    return mergeWithDefaults(fallback, JSON.parse(raw));
  } catch {
    removeKey(key);
    return structuredCloneSafe(fallback);
  }
}

/** @returns {boolean} true when the value was written */
export function saveJSON(key, value) {
  const store = getStore();
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getString(key, fallback = '') {
  const store = getStore();
  try {
    const v = store?.getItem(key);
    return v === null || v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

export function setString(key, value) {
  try {
    getStore()?.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key) {
  try {
    getStore()?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Remove every key this app owns (all tools). Returns how many keys were removed. */
export function clearAllAppData() {
  const store = getStore();
  if (!store) return 0;
  let keys = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && k.startsWith(APP_STORAGE_PREFIX)) keys.push(k);
    }
  } catch {
    keys = [];
  }
  keys.forEach(removeKey);
  return keys.length;
}

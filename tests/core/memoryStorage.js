/** Minimal in-memory localStorage for node tests. `throwOn` makes chosen methods throw. */
export function installMemoryStorage({ throwOn = [] } = {}) {
  const map = new Map();
  const maybeThrow = (name) => {
    if (throwOn.includes(name)) {
      const e = new Error(`${name} blocked`);
      e.name = 'SecurityError';
      throw e;
    }
  };
  const store = {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => { maybeThrow('getItem'); return map.has(k) ? map.get(k) : null; },
    setItem: (k, v) => { maybeThrow('setItem'); map.set(k, String(v)); },
    removeItem: (k) => { maybeThrow('removeItem'); map.delete(k); },
    clear: () => map.clear()
  };
  globalThis.localStorage = store;
  return store;
}

export function uninstallStorage() {
  delete globalThis.localStorage;
}

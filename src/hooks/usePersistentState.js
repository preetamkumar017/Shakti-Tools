import { useCallback, useEffect, useState } from 'react';
import { loadJSON, removeKey, saveJSON } from '../utils/safeStorage.js';

/**
 * useState that is saved to localStorage under `key`.
 * Corrupt or old-shape saved data never crashes the tool: it is merged over
 * `makeDefaults()` (called lazily so dates are computed when the tool opens).
 *
 * @returns {[any, Function, Function]} [value, setValue, clearSaved]
 *   clearSaved() deletes the saved copy and resets the value to fresh defaults.
 */
export function usePersistentState(key, makeDefaults) {
  const [value, setValue] = useState(() => loadJSON(key, makeDefaults()));

  useEffect(() => {
    saveJSON(key, value);
  }, [key, value]);

  const clearSaved = useCallback(() => {
    removeKey(key);
    setValue(makeDefaults());
  }, [key, makeDefaults]);

  return [value, setValue, clearSaved];
}

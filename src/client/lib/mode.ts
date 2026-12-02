import { useCallback, useState } from 'react';
import type { Mode } from '../../shared/api';
import { isMode } from '../../shared/api';

const STORAGE_KEY = 'whos-lying:mode';

/** The viewer's last chosen mode; new players start in easy mode. */
const load = (): Mode => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isMode(saved)) return saved;
  } catch {
    // storage unavailable
  }
  return 'easy';
};

export const useMode = (): [Mode, (mode: Mode) => void] => {
  const [mode, setModeState] = useState<Mode>(load);
  const setMode = useCallback((next: Mode) => {
    setModeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore: the choice still applies for this visit
    }
  }, []);
  return [mode, setMode];
};

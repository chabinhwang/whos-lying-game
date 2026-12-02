import type { ItemContent, Mode, Pattern } from '../../shared/api';
import { isMode, isPattern } from '../../shared/api';

/**
 * Progress of a signed-out player, kept in the browser until they log in so
 * it can be moved to the server. Only game data is stored, keyed by post id.
 */
export type LocalProgress = {
  gutVote: string | null;
  opened: string[];
  items: Record<string, ItemContent>;
  startedAt: number | null;
  pick: { mode: Mode; commentId: string; evidenceId: string | null; pattern: Pattern | null } | null;
};

const key = (postId: string) => `whos-lying:progress:${postId}`;

export const emptyLocal = (): LocalProgress => ({ gutVote: null, opened: [], items: {}, startedAt: null, pick: null });

export const loadLocal = (postId: string): LocalProgress | null => {
  try {
    const raw = localStorage.getItem(key(postId));
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const gutVote = 'gutVote' in v && typeof v.gutVote === 'string' ? v.gutVote : null;
    const opened = 'opened' in v && Array.isArray(v.opened) ? v.opened.filter((x): x is string => typeof x === 'string') : [];
    const items: Record<string, ItemContent> = {};
    if ('items' in v && typeof v.items === 'object' && v.items !== null) {
      for (const [id, item] of Object.entries(v.items)) {
        if (typeof item === 'object' && item !== null && 'type' in item) items[id] = item;
      }
    }
    const startedAt = 'startedAt' in v && typeof v.startedAt === 'number' ? v.startedAt : null;
    let pick: LocalProgress['pick'] = null;
    if ('pick' in v && typeof v.pick === 'object' && v.pick !== null) {
      const p = v.pick;
      const commentId = 'commentId' in p && typeof p.commentId === 'string' ? p.commentId : null;
      const evidenceId = 'evidenceId' in p && typeof p.evidenceId === 'string' ? p.evidenceId : null;
      const pattern = 'pattern' in p && isPattern(p.pattern) ? p.pattern : null;
      const mode = 'mode' in p && isMode(p.mode) ? p.mode : 'detective';
      if (commentId && (mode === 'easy' || evidenceId)) pick = { mode, commentId, evidenceId, pattern };
    }
    return { gutVote, opened, items, startedAt, pick };
  } catch {
    return null;
  }
};

export const saveLocal = (postId: string, progress: LocalProgress): void => {
  try {
    localStorage.setItem(key(postId), JSON.stringify(progress));
  } catch {
    // Storage can be unavailable (private mode); the game still works for this visit.
  }
};

export const clearLocal = (postId: string): void => {
  try {
    localStorage.removeItem(key(postId));
  } catch {
    // ignore
  }
};

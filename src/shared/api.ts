/**
 * Types and helpers shared by the client and the server.
 *
 * Nothing sent before a submission may carry an answer: the initial case
 * view has no profile entries, source text, edit history or verdicts. Those
 * travel one item at a time through `/api/look`, and the answer only inside
 * `ResultView` after a submission.
 */

export const GAME_NAME = "Who's Lying?";
export const BOARD_NAME = 'Maplewood Board';
/** Upper bound for a look count arriving from outside (share links). Opening itself has no limit. */
export const MAX_LOOK_COUNT = 99;

/** Easy: pick the liar. Detective: pick the liar and the proof (and the kind of lie on hard cases). */
export const MODES = ['easy', 'detective'] as const;
export type Mode = (typeof MODES)[number];
export const isMode = (value: unknown): value is Mode => typeof value === 'string' && MODES.some((m) => m === value);

export const LANGS = ['en', 'ko', 'ja', 'zh'] as const;
export type Lang = (typeof LANGS)[number];
/** Text in every supported language. */
export type LText = Record<Lang, string>;

export const isLang = (value: unknown): value is Lang =>
  typeof value === 'string' && LANGS.some((l) => l === value);

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const PATTERNS = [
  'stale-repost',
  'cropped-screenshot',
  'recycled-post',
  'edited-after-votes',
  'borrowed-claim',
  'context-stripped',
] as const;
export type Pattern = (typeof PATTERNS)[number];

export const isPattern = (value: unknown): value is Pattern =>
  typeof value === 'string' && PATTERNS.some((p) => p === value);

export type SourceKind = 'notice' | 'screenshot' | 'flyer' | 'photo';
export type ItemType = 'profile' | 'source' | 'edits';

/** Item ids look like `profile:street.watch`, `source:s1`, `edits:c1`. */
export const itemId = (type: ItemType, key: string) => `${type}:${key}`;
export const parseItemId = (id: string): { type: ItemType; key: string } | null => {
  const [type, ...rest] = id.split(':');
  const key = rest.join(':');
  if (!key || (type !== 'profile' && type !== 'source' && type !== 'edits')) return null;
  return { type, key };
};

// ---------------------------------------------------------------- case view

export type SourceRef = { id: string; kind: SourceKind; title: LText };

export type PublicComment = {
  id: string;
  author: string;
  time: string;
  editedAt: string | null;
  body: LText;
  /** Seed votes plus gut votes of signed-in players, at load time. */
  votes: number;
  source: SourceRef | null;
};

export type PublicCase = {
  id: string;
  number: number;
  difficulty: Difficulty;
  /** 0 = Sunday ... 6 = Saturday, from the post's creation day (UTC). */
  weekday: number;
  question: LText;
  post: { author: string; time: string; title: LText; body: LText; source: SourceRef | null };
  /** Sorted by votes at load time; the order does not change while playing. */
  comments: PublicComment[];
  /** Authors whose profile can be opened. */
  profiles: string[];
};

// ---------------------------------------------------------------- opened items

export type ProfileEntry = {
  id: string;
  time: string;
  where: LText;
  body: LText;
  source: SourceRef | null;
  /** null for today's case; otherwise the earlier case it comes from. */
  fromCase: number | null;
};

export type ItemContent =
  | { type: 'profile'; id: string; author: string; bio: LText; entries: ProfileEntry[] }
  | {
      type: 'source';
      id: string;
      sourceId: string;
      kind: SourceKind;
      author: string;
      time: string;
      title: LText;
      body: LText;
    }
  | {
      type: 'edits';
      id: string;
      commentId: string;
      author: string;
      editedAt: string;
      versions: { id: string; time: string; body: LText }[];
      current: LText;
    };

/** A piece of evidence that can be picked on submit. */
export type EvidenceEntry = {
  id: string;
  from: ItemType;
  author: string;
  time: string;
  text: LText;
};

/** Everything in the opened items that can be submitted as evidence, by time. */
export const evidenceFromItems = (items: ItemContent[]): EvidenceEntry[] => {
  const out: EvidenceEntry[] = [];
  for (const item of items) {
    if (item.type === 'profile') {
      for (const e of item.entries) {
        if (e.fromCase === null) {
          out.push({ id: e.id, from: 'profile', author: item.author, time: e.time, text: e.body });
        }
      }
    } else if (item.type === 'source') {
      out.push({ id: item.sourceId, from: 'source', author: item.author, time: item.time, text: item.body });
    } else {
      for (const v of item.versions) {
        out.push({ id: v.id, from: 'edits', author: item.author, time: v.time, text: v.body });
      }
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
};

export type Progress = {
  gutVote: string | null;
  /** Opened item ids in the order they were opened. */
  opened: string[];
  items: Record<string, ItemContent>;
  startedAt: number | null;
};

// ---------------------------------------------------------------- results

export type Verdict = 'solved' | 'partial' | 'failed' | 'perfect';
export const VERDICTS: readonly Verdict[] = ['perfect', 'solved', 'partial', 'failed'];

export type TimelineEntry = {
  id: string;
  kind: 'source' | 'comment' | 'profile' | 'edit';
  time: string;
  author: string;
  text: LText;
};

export type CaseStats = {
  /** Signed-in players whose submission was counted. */
  participants: number;
  verdicts: Record<Verdict, number>;
  looksTotal: number;
  /** Signed-in players who cast a gut vote, and the votes per comment. */
  gutTotal: number;
  gutCounts: Record<string, number>;
  gutOnLiar: number;
};

export type ResultView = {
  mode: Mode;
  number: number;
  weekday: number;
  difficulty: Difficulty;
  verdict: Verdict;
  /** evidenceId is null in easy mode. */
  pick: { commentId: string; evidenceId: string | null; pattern: Pattern | null };
  answer: { commentId: string; evidenceIds: string[]; pattern: Pattern };
  commentCorrect: boolean;
  /** null in easy mode, where no proof is picked. */
  evidenceCorrect: boolean | null;
  patternCorrect: boolean | null;
  gutVote: string | null;
  opened: string[];
  looks: number;
  durationSec: number | null;
  decoys: { commentId: string; reason: string; note: LText }[];
  explanation: LText;
  timeline: TimelineEntry[];
  teaser: LText;
  counted: boolean;
  /** A replay after the first result: judged, never stored or counted. */
  practice: boolean;
  stats: CaseStats;
};

export type StreakView = { current: number; perfect: number };

export type ArchiveEntry = { postId: string; number: number; title: LText; day: string; url: string | null };

// ---------------------------------------------------------------- requests / responses

export type InitData = {
  game: PublicCase;
  demo: { nextCaseId: string | null } | null;
  user: { loggedIn: boolean; username: string | null };
  progress: Progress;
  result: ResultView | null;
  streak: StreakView | null;
};

export type SplashData = {
  number: number;
  difficulty: Difficulty;
  weekday: number;
  title: LText;
  question: LText;
  played: { verdict: Verdict; looks: number; mode: Mode } | null;
  streak: StreakView | null;
};

/** Progress a signed-out player kept in the browser, sent along when needed. */
export type OfflineProgress = { gutVote: string | null; opened: string[]; startedAt: number | null };

export type GutRequest = { commentId: string };
export type GutData = { gutVote: string; votes: number };
export type LookRequest = { itemId: string; offline?: OfflineProgress };
export type LookData = { item: ItemContent; opened: string[] };
export type SubmitRequest = {
  mode?: Mode;
  commentId: string;
  /** Required in detective mode. */
  evidenceId?: string;
  pattern?: Pattern | null;
  offline?: OfflineProgress;
};
export type SubmitData = { result: ResultView; streak: StreakView | null };
export type PracticeSubmitData = { result: ResultView };

export type ApiErrorCode =
  | 'NO_POST'
  | 'NO_CASE'
  | 'BAD_REQUEST'
  | 'NOT_REACHABLE'
  | 'ALREADY_SUBMITTED'
  | 'SERVER_ERROR';

export type ApiOk<T> = { ok: true; data: T };
export type ApiError = { ok: false; error: { code: ApiErrorCode; message: string } };
export type ApiResponse<T> = ApiOk<T> | ApiError;

// ---------------------------------------------------------------- share

/** Data attached to a share link. Untrusted on the receiving side. */
export type ShareData = { verdict: Verdict; looks: number; mode?: Mode };

export const parseShareData = (raw: string | undefined): ShareData | null => {
  if (!raw || raw.length > 80) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const verdict = 'verdict' in value ? value.verdict : undefined;
    const looks = 'looks' in value ? value.looks : undefined;
    const known = VERDICTS.find((v) => v === verdict);
    if (!known || typeof looks !== 'number' || !Number.isInteger(looks)) return null;
    if (looks < 0 || looks > MAX_LOOK_COUNT) return null;
    const mode = 'mode' in value && isMode(value.mode) ? value.mode : undefined;
    return mode ? { verdict: known, looks, mode } : { verdict: known, looks };
  } catch {
    return null;
  }
};

const LOOK_ICON: Record<ItemType, string> = { profile: '👤', source: '📄', edits: '✏️' };
const VERDICT_ICON: Record<Verdict, string> = { solved: '✅', partial: '🟨', failed: '❌', perfect: '🌟' };

/** The emoji line of the share card. Never reveals who the liar is. */
export const shareMarks = (result: Pick<ResultView, 'gutVote' | 'answer' | 'opened' | 'verdict'>) => {
  const gut =
    result.gutVote === null ? '' : `🗳️${result.gutVote === result.answer.commentId ? '❌' : '✅'}  `;
  const looks = result.opened
    .map((id) => {
      const parsed = parseItemId(id);
      return parsed ? LOOK_ICON[parsed.type] : '';
    })
    .join('');
  return `${gut}${looks || '—'} → ${VERDICT_ICON[result.verdict]}`;
};

export const formatDuration = (sec: number | null): string | null => {
  if (sec === null) return null;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

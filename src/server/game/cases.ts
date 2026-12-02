import type {
  Difficulty,
  ItemContent,
  LText,
  Pattern,
  ProfileEntry,
  PublicCase,
  SourceKind,
  SourceRef,
  TimelineEntry,
} from '../../shared/api';
import { DIFFICULTIES, LANGS, PATTERNS, itemId, parseItemId } from '../../shared/api';
import case001 from '../cases/case-001.json';
import case002 from '../cases/case-002.json';
import case003 from '../cases/case-003.json';
import case004 from '../cases/case-004.json';
import case005 from '../cases/case-005.json';
import case006 from '../cases/case-006.json';
import case007 from '../cases/case-007.json';
import case008 from '../cases/case-008.json';
import case009 from '../cases/case-009.json';
import case010 from '../cases/case-010.json';
import case011 from '../cases/case-011.json';
import case012 from '../cases/case-012.json';
import case013 from '../cases/case-013.json';
import case014 from '../cases/case-014.json';
import characters from '../cases/characters.json';

// ---------------------------------------------------------------- types

export type CaseComment = {
  id: string;
  author: string;
  time: string;
  editedAt?: string;
  body: LText;
  seedVotes: number;
  sourceId?: string;
  edits?: { id: string; time: string; before: LText }[];
};

export type CaseProfileEntry = { id: string; time: string; where: LText; body: LText; sourceId?: string };

export type CaseSource = {
  id: string;
  kind: SourceKind;
  author: string;
  time: string;
  title: LText;
  body: LText;
};

export type CaseFile = {
  id: string;
  difficulty: Difficulty;
  question: LText;
  post: { author: string; time: string; title: LText; body: LText; sourceId?: string };
  comments: CaseComment[];
  profiles: Record<string, CaseProfileEntry[]>;
  sources: CaseSource[];
  answer: { commentId: string; evidenceIds: string[]; pattern: Pattern };
  decoys: { commentId: string; reason: string; consistentWith?: string; note: LText }[];
  explanation: LText;
  timeline: string[];
  teaser: LText;
};

export type GameCase = CaseFile & { number: number };

export const OFFICIAL_AUTHOR = 'board.keeper';

export const LIMITS = {
  question: 160,
  title: 90,
  postBody: 280,
  comment: 280,
  profileBody: 240,
  where: 60,
  sourceTitle: 70,
  sourceBody: 320,
  note: 260,
  explanation: 600,
  teaser: 90,
  minComments: 3,
  maxComments: 5,
  minLooksToEvidence: 1,
  maxLooksToEvidence: 3,
} as const;

const NICKNAME = /^[a-z]+(\.[a-z]+)+$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SOURCE_KINDS: readonly SourceKind[] = ['notice', 'screenshot', 'flyer', 'photo'];
const DECOY_REASONS = ['honest-mistake', 'guess', 'true-minority'];
const LINK_PATTERNS = [/https?:\/\//i, /www\./i, /(^|[^\p{L}\p{N}])u\//iu, /(^|[^\p{L}\p{N}])r\//iu];
const BANNED_TOPICS = [
  'election', 'vote for', 'politic', 'covid', 'vaccine', 'virus', 'hospital', 'earthquake',
  'flood', 'wildfire', 'shooting', 'stabbing', 'robbery', 'murder', 'church', 'mosque',
  'temple', 'reddit', 'snoo',
];
/** Rule 4: clues and explanations must not lean on vote ranking. */
const RANKING_PHRASES = [
  'most upvoted', 'top comment', 'highest vote', 'most votes', 'fewest votes', 'least upvoted',
  'top-voted', 'most popular comment',
];

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// ---------------------------------------------------------------- validation

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (o: Raw, k: string): string | undefined => {
  const v = o[k];
  return typeof v === 'string' ? v : undefined;
};

/**
 * Validates one raw case and returns every problem found (rules 1-6 of the
 * plan). An empty array means the case can be published.
 */
export const validateCase = (raw: unknown): string[] => {
  const errors: string[] = [];
  if (!isObj(raw)) return ['case is not an object'];
  const where = str(raw, 'id') ?? '(no id)';
  const push = (m: string) => errors.push(`${where}: ${m}`);

  if (!/^case-\d{3}$/.test(where)) push('id must look like case-001');
  if (!DIFFICULTIES.some((d) => d === raw.difficulty)) push('difficulty must be easy, medium or hard');

  const checkText = (label: string, value: unknown, max: number) => {
    if (!isObj(value)) {
      push(`${label} must have text in ${LANGS.join(', ')}`);
      return;
    }
    for (const lang of LANGS) {
      const text = value[lang];
      if (typeof text !== 'string' || text.trim() === '') {
        push(`${label} is missing ${lang}`);
        continue;
      }
      if (text.length > max) push(`${label} (${lang}) is ${text.length} chars (max ${max})`);
      for (const p of LINK_PATTERNS) if (p.test(text)) push(`${label} (${lang}) contains a link or u/ r/ reference`);
      if (lang === 'en') {
        const lower = text.toLowerCase();
        for (const w of BANNED_TOPICS) if (lower.includes(w)) push(`${label} mentions banned topic "${w}"`);
        for (const w of RANKING_PHRASES) if (lower.includes(w)) push(`${label} leans on vote ranking ("${w}")`);
      }
    }
  };
  const checkAuthor = (label: string, value: unknown) => {
    if (typeof value !== 'string' || !NICKNAME.test(value)) push(`${label} author must be lowercase words joined by dots`);
  };
  const checkTime = (label: string, value: unknown) => {
    if (typeof value !== 'string' || !TIME.test(value)) push(`${label} time must be HH:MM`);
  };

  checkText('question', raw.question, LIMITS.question);
  checkText('explanation', raw.explanation, LIMITS.explanation);
  checkText('teaser', raw.teaser, LIMITS.teaser);

  // --- sources
  const sources = new Map<string, Raw>();
  if (!Array.isArray(raw.sources)) push('sources must be an array');
  else
    raw.sources.forEach((s: unknown, i) => {
      if (!isObj(s) || !str(s, 'id')) return push(`source #${i + 1} needs an id`);
      const id = str(s, 'id')!;
      if (sources.has(id)) push(`source id ${id} is duplicated`);
      sources.set(id, s);
      if (!SOURCE_KINDS.some((k) => k === s.kind)) push(`source ${id} has an unknown kind`);
      checkAuthor(`source ${id}`, s.author);
      checkTime(`source ${id}`, s.time);
      checkText(`source ${id} title`, s.title, LIMITS.sourceTitle);
      checkText(`source ${id} body`, s.body, LIMITS.sourceBody);
    });
  const checkSourceRef = (label: string, value: unknown) => {
    if (value !== undefined && (typeof value !== 'string' || !sources.has(value))) push(`${label} points to a missing source`);
  };

  // --- post
  const post = raw.post;
  if (!isObj(post)) push('post is missing');
  else {
    checkAuthor('post', post.author);
    checkTime('post', post.time);
    checkText('post title', post.title, LIMITS.title);
    checkText('post body', post.body, LIMITS.postBody);
    checkSourceRef('post', post.sourceId);
  }

  // --- comments
  const comments = new Map<string, Raw>();
  const edits = new Map<string, { time: string; commentId: string }>();
  if (!Array.isArray(raw.comments)) push('comments must be an array');
  else {
    if (raw.comments.length < LIMITS.minComments || raw.comments.length > LIMITS.maxComments) {
      push(`needs ${LIMITS.minComments}-${LIMITS.maxComments} comments`);
    }
    raw.comments.forEach((c: unknown, i) => {
      const label = `comment #${i + 1}`;
      if (!isObj(c) || !str(c, 'id') || !/^c\d+$/.test(str(c, 'id')!)) return push(`${label} id must look like c1`);
      const id = str(c, 'id')!;
      if (comments.has(id)) push(`comment id ${id} is duplicated`);
      comments.set(id, c);
      checkAuthor(label, c.author);
      if (c.author === OFFICIAL_AUTHOR) push(`${label} is by ${OFFICIAL_AUTHOR}, who only writes sources`);
      checkTime(label, c.time);
      checkText(`${label} body`, c.body, LIMITS.comment);
      if (typeof c.seedVotes !== 'number' || !Number.isInteger(c.seedVotes) || c.seedVotes < 0) {
        push(`${label} seedVotes must be a whole number`);
      }
      checkSourceRef(label, c.sourceId);
      if (c.edits !== undefined) {
        if (!Array.isArray(c.edits) || c.edits.length === 0) push(`${label} edits must be a non-empty array`);
        else {
          checkTime(`${label} editedAt`, c.editedAt);
          c.edits.forEach((e: unknown, j) => {
            if (!isObj(e) || !str(e, 'id') || !/^e\d+$/.test(str(e, 'id')!)) return push(`${label} edit #${j + 1} id must look like e1`);
            checkTime(`${label} edit ${str(e, 'id')}`, e.time);
            checkText(`${label} edit ${str(e, 'id')}`, e.before, LIMITS.comment);
            edits.set(str(e, 'id')!, { time: str(e, 'time') ?? '00:00', commentId: id });
          });
        }
      } else if (c.editedAt !== undefined) push(`${label} has editedAt but no edits`);
    });
  }

  // --- profiles
  const profileEntries = new Map<string, { time: string; author: string; sourceId?: string }>();
  if (!isObj(raw.profiles)) push('profiles must be an object');
  else
    for (const [author, entries] of Object.entries(raw.profiles)) {
      checkAuthor(`profile ${author}`, author);
      if (author === OFFICIAL_AUTHOR) push(`${OFFICIAL_AUTHOR} has no profile`);
      if (!Array.isArray(entries)) {
        push(`profile ${author} must be an array`);
        continue;
      }
      entries.forEach((e: unknown, j) => {
        if (!isObj(e) || !str(e, 'id') || !/^p\d+$/.test(str(e, 'id')!)) return push(`profile ${author} entry #${j + 1} id must look like p1`);
        const id = str(e, 'id')!;
        if (profileEntries.has(id)) push(`profile entry ${id} is duplicated`);
        checkTime(`profile entry ${id}`, e.time);
        checkText(`profile entry ${id} where`, e.where, LIMITS.where);
        checkText(`profile entry ${id} body`, e.body, LIMITS.profileBody);
        checkSourceRef(`profile entry ${id}`, e.sourceId);
        profileEntries.set(id, { time: str(e, 'time') ?? '00:00', author, sourceId: str(e, 'sourceId') });
      });
    }

  const timeOf = (id: string): string | undefined =>
    str(sources.get(id) ?? {}, 'time') ??
    profileEntries.get(id)?.time ??
    edits.get(id)?.time ??
    (comments.has(id) ? (str(comments.get(id)!, 'editedAt') ?? str(comments.get(id)!, 'time')) : undefined);

  // --- answer (rules 1-3)
  const answer = raw.answer;
  if (!isObj(answer)) push('answer is missing');
  else {
    const culprit = comments.get(str(answer, 'commentId') ?? '');
    if (!culprit) push('answer comment does not exist');
    if (!PATTERNS.some((p) => p === answer.pattern)) push('answer pattern is unknown');
    const evidence = Array.isArray(answer.evidenceIds) ? answer.evidenceIds : [];
    if (evidence.length === 0) push('answer needs at least one evidence id');
    const culpritTime = culprit ? (str(culprit, 'editedAt') ?? str(culprit, 'time') ?? '00:00') : '00:00';
    for (const ev of evidence) {
      const t = typeof ev === 'string' ? timeOf(ev) : undefined;
      if (typeof ev !== 'string' || (!sources.has(ev) && !profileEntries.has(ev) && !edits.has(ev))) {
        push(`evidence ${String(ev)} is not a source, profile entry or edit`);
      } else if (t && toMinutes(t) >= toMinutes(culpritTime)) {
        push(`evidence ${ev} (${t}) must come before the culprit's comment (${culpritTime})`); // rule 1
      }
    }
    // rule 3: minimum looks from the start screen to any evidence.
    if (evidence.length > 0 && culprit && isObj(post)) {
      const start: string[] = [];
      const suspects = [str(post, 'author') ?? '', ...[...comments.values()].map((c) => str(c, 'author') ?? '')];
      for (const a of new Set(suspects)) if (a && a !== OFFICIAL_AUTHOR) start.push(itemId('profile', a));
      const postSource = str(post, 'sourceId');
      if (postSource) start.push(itemId('source', postSource));
      for (const [cid, c] of comments) {
        const sid = str(c, 'sourceId');
        if (sid) start.push(itemId('source', sid));
        if (Array.isArray(c.edits)) start.push(itemId('edits', cid));
      }
      const min = minLooksToEvidence(
        start,
        evidence.filter((e): e is string => typeof e === 'string'),
        profileEntries,
        edits
      );
      if (min < LIMITS.minLooksToEvidence || min > LIMITS.maxLooksToEvidence) {
        push(`evidence needs ${min === Infinity ? 'unreachable' : min} looks (allowed ${LIMITS.minLooksToEvidence}-${LIMITS.maxLooksToEvidence})`);
      }
    }
    // rule 2: decoys
    if (!Array.isArray(raw.decoys)) push('decoys must be an array');
    else
      raw.decoys.forEach((d: unknown, i) => {
        if (!isObj(d)) return push(`decoy #${i + 1} is not an object`);
        const cid = str(d, 'commentId') ?? '';
        if (!comments.has(cid)) push(`decoy ${cid} does not exist`);
        if (cid === str(answer, 'commentId')) push('the culprit cannot also be a decoy');
        if (!DECOY_REASONS.includes(str(d, 'reason') ?? '')) push(`decoy ${cid} reason must be ${DECOY_REASONS.join(', ')}`);
        checkText(`decoy ${cid} note`, d.note, LIMITS.note);
        if (d.reason === 'honest-mistake') {
          const src = str(d, 'consistentWith');
          const srcTime = src ? str(sources.get(src) ?? {}, 'time') : undefined;
          const cTime = str(comments.get(cid) ?? {}, 'time');
          if (!srcTime) push(`honest-mistake decoy ${cid} must name the source it matched`);
          else if (cTime && toMinutes(srcTime) > toMinutes(cTime)) {
            push(`honest-mistake decoy ${cid} matches a source posted after it`);
          }
        }
      });
  }

  // --- timeline: known ids, in time order
  if (!Array.isArray(raw.timeline) || raw.timeline.length === 0) push('timeline must list ids');
  else {
    let last = -1;
    for (const id of raw.timeline) {
      const t = typeof id === 'string' ? timeOf(id) : undefined;
      if (!t) push(`timeline id ${String(id)} is unknown`);
      else if (toMinutes(t) < last) push(`timeline is out of order at ${String(id)}`);
      else last = toMinutes(t);
    }
  }

  // --- profiles must exist for every suspect
  if (isObj(raw.profiles) && isObj(post)) {
    const authors = new Set([String(post.author), ...[...comments.values()].map((c) => String(c.author))]);
    for (const a of authors) if (a !== OFFICIAL_AUTHOR && !(a in raw.profiles)) push(`author ${a} has no profile`);
  }
  return errors;
};

/** Breadth-first search over openable items; each opened item costs one look. */
const minLooksToEvidence = (
  start: string[],
  evidence: string[],
  profileEntries: Map<string, { author: string; sourceId?: string | undefined }>,
  edits: Map<string, { commentId: string }>
): number => {
  const reveals = (item: string): { evidence: string[]; next: string[] } => {
    const parsed = parseItemId(item);
    if (!parsed) return { evidence: [], next: [] };
    if (parsed.type === 'source') return { evidence: [parsed.key], next: [] };
    if (parsed.type === 'edits') {
      return { evidence: [...edits].filter(([, e]) => e.commentId === parsed.key).map(([id]) => id), next: [] };
    }
    const entries = [...profileEntries].filter(([, e]) => e.author === parsed.key);
    return {
      evidence: entries.map(([id]) => id),
      next: entries.flatMap(([, e]) => (e.sourceId ? [itemId('source', e.sourceId)] : [])),
    };
  };
  let frontier = start.map((id) => ({ id, depth: 1 }));
  const seen = new Set(start);
  while (frontier.length > 0) {
    const nextFrontier: typeof frontier = [];
    for (const { id, depth } of frontier) {
      const r = reveals(id);
      if (r.evidence.some((e) => evidence.includes(e))) return depth;
      for (const n of r.next) {
        if (!seen.has(n)) {
          seen.add(n);
          nextFrontier.push({ id: n, depth: depth + 1 });
        }
      }
    }
    frontier = nextFrontier;
  }
  return Infinity;
};

/** Rule 7: queue-level checks across all cases in publishing order. */
export const validateQueue = (cases: readonly CaseFile[]): string[] => {
  const errors: string[] = [];
  const culprits = cases.map((c) => c.comments.find((x) => x.id === c.answer.commentId)?.author ?? '');
  for (let i = 0; i < culprits.length; i++) {
    const window = culprits.slice(i, i + 7);
    const counts = new Map<string, number>();
    for (const a of window) counts.set(a, (counts.get(a) ?? 0) + 1);
    for (const [a, n] of counts) if (n > 2) errors.push(`queue: ${a} is the culprit ${n} times in cases ${i + 1}-${i + window.length}`);
  }
  if (cases.length >= 3) {
    const topIsCulprit = cases.filter((c) => {
      const top = [...c.comments].sort((a, b) => b.seedVotes - a.seedVotes)[0];
      return top?.id === c.answer.commentId;
    }).length;
    if (topIsCulprit * 3 > cases.length) {
      errors.push(`queue: the top seed-voted comment is the culprit in ${topIsCulprit} of ${cases.length} cases (max 1/3)`);
    }
  }
  return errors;
};

// ---------------------------------------------------------------- registry

export const RAW_CASE_FILES: unknown[] = [
  case001, case002, case003, case004, case005, case006, case007,
  case008, case009, case010, case011, case012, case013, case014,
];

const parseCase = (raw: unknown, index: number): GameCase => {
  const errors = validateCase(raw);
  if (errors.length > 0) throw new Error(errors.join('\n'));
  // validateCase has checked every field this assignment relies on.
  const file: CaseFile = JSON.parse(JSON.stringify(raw));
  return { ...file, number: index + 1 };
};

/** All cases in publishing order. Case number = position + 1. */
export const CASES: readonly GameCase[] = RAW_CASE_FILES.map(parseCase);
{
  const queueErrors = validateQueue(CASES);
  if (queueErrors.length > 0) throw new Error(queueErrors.join('\n'));
}

export const DEMO_CASE_ID = 'case-001';

export const findCase = (id: string): GameCase | undefined => CASES.find((c) => c.id === id);

const CHARACTER_BIOS: Record<string, LText> = characters;
const FALLBACK_BIO: LText = { en: 'A Maplewood neighbor.', ko: '메이플우드 주민.', ja: 'メープルウッドの住人。', zh: '枫木镇居民。' };

// ---------------------------------------------------------------- views

const sourceRef = (game: GameCase, id: string | undefined): SourceRef | null => {
  const s = id ? game.sources.find((x) => x.id === id) : undefined;
  return s ? { id: s.id, kind: s.kind, title: s.title } : null;
};

export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

/** The case as shown before investigating: no profile text, sources, edits or answer. */
export const toPublicCase = (game: GameCase, day: string, gutCounts: Record<string, number>): PublicCase => {
  const comments = game.comments
    .map((c, index) => ({
      index,
      view: {
        id: c.id,
        author: c.author,
        time: c.time,
        editedAt: c.editedAt ?? null,
        body: c.body,
        votes: c.seedVotes + (gutCounts[c.id] ?? 0),
        source: sourceRef(game, c.sourceId),
      },
    }))
    .sort((a, b) => b.view.votes - a.view.votes || a.index - b.index)
    .map((x) => x.view);
  return {
    id: game.id,
    number: game.number,
    difficulty: game.difficulty,
    weekday: weekdayOf(day),
    question: game.question,
    post: { ...game.post, source: sourceRef(game, game.post.sourceId) },
    comments,
    profiles: Object.keys(game.profiles),
  };
};

/** Items a player may open given what they have opened so far. */
export const reachableItems = (game: GameCase, opened: readonly string[]): Set<string> => {
  const items = new Set<string>();
  for (const author of Object.keys(game.profiles)) items.add(itemId('profile', author));
  if (game.post.sourceId) items.add(itemId('source', game.post.sourceId));
  for (const c of game.comments) {
    if (c.sourceId) items.add(itemId('source', c.sourceId));
    if (c.edits) items.add(itemId('edits', c.id));
  }
  for (const id of opened) {
    const parsed = parseItemId(id);
    if (parsed?.type !== 'profile') continue;
    for (const e of game.profiles[parsed.key] ?? []) if (e.sourceId) items.add(itemId('source', e.sourceId));
  }
  return items;
};

const MAX_PROFILE_ENTRIES = 5;

export const itemContent = (game: GameCase, id: string): ItemContent | null => {
  const parsed = parseItemId(id);
  if (!parsed) return null;
  if (parsed.type === 'profile') {
    const own = game.profiles[parsed.key];
    if (!own) return null;
    const current: ProfileEntry[] = [...own]
      .sort((a, b) => b.time.localeCompare(a.time))
      .map((e) => ({ id: e.id, time: e.time, where: e.where, body: e.body, source: sourceRef(game, e.sourceId), fromCase: null }));
    // Character history: what this character wrote in earlier cases.
    const history: ProfileEntry[] = CASES.filter((c) => c.number < game.number)
      .sort((a, b) => b.number - a.number)
      .flatMap((c) =>
        [...(c.profiles[parsed.key] ?? [])]
          .sort((a, b) => b.time.localeCompare(a.time))
          .map((e) => ({ id: `${c.id}:${e.id}`, time: e.time, where: e.where, body: e.body, source: null, fromCase: c.number }))
      );
    return {
      type: 'profile',
      id,
      author: parsed.key,
      bio: CHARACTER_BIOS[parsed.key] ?? FALLBACK_BIO,
      entries: [...current, ...history].slice(0, Math.max(MAX_PROFILE_ENTRIES, current.length)),
    };
  }
  if (parsed.type === 'source') {
    const s = game.sources.find((x) => x.id === parsed.key);
    return s ? { type: 'source', id, sourceId: s.id, kind: s.kind, author: s.author, time: s.time, title: s.title, body: s.body } : null;
  }
  const c = game.comments.find((x) => x.id === parsed.key);
  if (!c?.edits || !c.editedAt) return null;
  return {
    type: 'edits',
    id,
    commentId: c.id,
    author: c.author,
    editedAt: c.editedAt,
    versions: c.edits.map((e) => ({ id: e.id, time: e.time, body: e.before })),
    current: c.body,
  };
};

export const resolveTimeline = (game: GameCase): TimelineEntry[] =>
  game.timeline.flatMap((id): TimelineEntry[] => {
    const s = game.sources.find((x) => x.id === id);
    if (s) return [{ id, kind: 'source', time: s.time, author: s.author, text: s.title }];
    const c = game.comments.find((x) => x.id === id);
    if (c) return [{ id, kind: 'comment', time: c.editedAt ?? c.time, author: c.author, text: c.body }];
    for (const [author, entries] of Object.entries(game.profiles)) {
      const e = entries.find((x) => x.id === id);
      if (e) return [{ id, kind: 'profile', time: e.time, author, text: e.body }];
    }
    for (const cm of game.comments) {
      const e = cm.edits?.find((x) => x.id === id);
      if (e) return [{ id, kind: 'edit', time: e.time, author: cm.author, text: e.before }];
    }
    return [];
  });

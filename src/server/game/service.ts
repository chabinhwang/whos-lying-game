import type {
  ArchiveEntry,
  CaseStats,
  Difficulty,
  ItemContent,
  OfflineProgress,
  Mode,
  Pattern,
  Progress,
  ResultView,
  StreakView,
  Verdict,
} from '../../shared/api';
import { evidenceFromItems, isMode, isPattern, VERDICTS } from '../../shared/api';
import {
  CASES,
  findCase,
  itemContent,
  reachableItems,
  resolveTimeline,
  weekdayOf,
  type GameCase,
} from './cases';
import { currentStreak, markPlayed, toDay } from './streak';
import { keys, USER_TTL_SECONDS, type RedisLike } from './store';

export type PostKind = 'daily' | 'demo';
export type PostMeta = { caseId: string; day: string; kind: PostKind };
type LoadedPostMeta = PostMeta & { demoRound: boolean };

export class GameError extends Error {
  constructor(
    readonly code: 'NO_CASE' | 'BAD_REQUEST' | 'NOT_REACHABLE' | 'ALREADY_SUBMITTED',
    message: string
  ) {
    super(message);
  }
}

type StoredSubmission = {
  mode: Mode;
  commentId: string;
  /** null in easy mode. */
  evidenceId: string | null;
  pattern: Pattern | null;
  gutVote: string | null;
  opened: string[];
  durationSec: number | null;
  verdict: Verdict;
};

const MAX_DURATION_SEC = 3 * 60 * 60;
const DEMO_ROUND_SEPARATOR = ':demo:';

// ---------------------------------------------------------------- posts

export const registerPost = async (redis: RedisLike, postId: string, meta: PostMeta): Promise<void> => {
  await redis.hSet(keys.post(postId), { ...meta });
  if (meta.kind === 'daily') {
    await redis.hSet(keys.dailyPosts, { [postId]: JSON.stringify({ caseId: meta.caseId, day: meta.day }) });
  }
};

/** Scope the demo round's progress and votes under its real Reddit post. */
export const demoRoundPostId = (postId: string, caseId: string): string => {
  if (!/^case-\d{3}$/.test(caseId)) throw new GameError('BAD_REQUEST', 'Unknown demo case.');
  return `${postId}${DEMO_ROUND_SEPARATOR}${caseId}`;
};

export const getPostMeta = async (redis: RedisLike, postId: string): Promise<LoadedPostMeta | null> => {
  const [baseId = postId, demoCaseId] = postId.split(DEMO_ROUND_SEPARATOR);
  const raw = await redis.hGetAll(keys.post(baseId));
  if (!raw.caseId || !raw.day) return null;
  const kind = raw.kind === 'demo' ? 'demo' : 'daily';
  if (demoCaseId && (kind !== 'demo' || demoCaseId === raw.caseId)) return null;
  return { caseId: demoCaseId ?? raw.caseId, day: raw.day, kind, demoRound: demoCaseId !== undefined };
};

export const loadPost = async (redis: RedisLike, postId: string): Promise<{ game: GameCase; meta: LoadedPostMeta }> => {
  const meta = await getPostMeta(redis, postId);
  const game = meta ? findCase(meta.caseId) : undefined;
  if (!meta || !game) throw new GameError('NO_CASE', 'This post has no case attached.');
  return { game, meta };
};

const WEEKDAY_DIFFICULTY: Difficulty[] = ['easy', 'easy', 'easy', 'medium', 'medium', 'hard', 'medium'];

/**
 * Reserves the case for a daily post on `day`: the first unpublished case
 * whose difficulty matches the weekday, else the first unpublished case.
 * Returns null when every case has been published.
 */
export const nextDailyCase = async (redis: RedisLike, day: string): Promise<GameCase | null> => {
  const target = WEEKDAY_DIFFICULTY[weekdayOf(day)];
  const used = await redis.hGetAll(keys.dailyUsed);
  const unused = CASES.filter((c) => !used[c.id]);
  const ordered = [...unused.filter((c) => c.difficulty === target), ...unused.filter((c) => c.difficulty !== target)];
  for (const game of ordered) {
    if ((await redis.hSetNX(keys.dailyUsed, game.id, 'reserved')) === 1) return game;
  }
  return null;
};

export const markDailyPosted = async (redis: RedisLike, caseId: string, postId: string) => {
  await redis.hSet(keys.dailyUsed, { [caseId]: postId });
};

export const getArchive = async (
  redis: RedisLike,
  currentPostId: string,
  url: (postId: string) => string | null
): Promise<ArchiveEntry[]> => {
  const raw = await redis.hGetAll(keys.dailyPosts);
  const entries: ArchiveEntry[] = [];
  for (const [postId, json] of Object.entries(raw)) {
    if (postId === currentPostId) continue;
    try {
      const value: unknown = JSON.parse(json);
      if (typeof value !== 'object' || value === null) continue;
      const caseId = 'caseId' in value && typeof value.caseId === 'string' ? value.caseId : '';
      const day = 'day' in value && typeof value.day === 'string' ? value.day : '';
      const game = findCase(caseId);
      if (game) entries.push({ postId, number: game.number, title: game.post.title, day, url: url(postId) });
    } catch {
      // skip broken rows
    }
  }
  return entries.sort((a, b) => b.day.localeCompare(a.day)).slice(0, 14);
};

// ---------------------------------------------------------------- stats

/** Verdict counters are kept per mode; easy-mode fields carry this prefix. Gut votes are shared. */
const statPrefix = (mode: Mode) => (mode === 'easy' ? 'e:' : '');

const readStats = async (redis: RedisLike, postId: string, game: GameCase, mode: Mode = 'detective'): Promise<CaseStats> => {
  const raw = await redis.hGetAll(keys.stats(postId));
  const num = (f: string) => Math.max(0, Number(raw[f] ?? '0') || 0);
  const pre = statPrefix(mode);
  const verdicts: Record<Verdict, number> = { perfect: 0, solved: 0, partial: 0, failed: 0 };
  for (const v of VERDICTS) verdicts[v] = num(`${pre}v:${v}`);
  const gutCounts: Record<string, number> = {};
  for (const c of game.comments) gutCounts[c.id] = num(`gut:${c.id}`);
  return {
    participants: num(`${pre}n`),
    verdicts,
    looksTotal: num(`${pre}looks`),
    gutTotal: num('gutn'),
    gutCounts,
    gutOnLiar: num('gutliar'),
  };
};

export const getGutCounts = async (redis: RedisLike, postId: string, game: GameCase) =>
  (await readStats(redis, postId, game)).gutCounts;

// ---------------------------------------------------------------- progress

const readProgressRaw = async (redis: RedisLike, postId: string, userId: string) => {
  const raw = await redis.hGetAll(keys.progress(postId, userId));
  const opened = Object.entries(raw)
    .filter(([k]) => k.startsWith('o:'))
    .sort((a, b) => Number(a[1]) - Number(b[1]))
    .map(([k]) => k.slice(2));
  return {
    gutVote: raw.gut ?? null,
    opened,
    startedAt: raw.startedAt ? Number(raw.startedAt) : null,
  };
};

const withItems = (game: GameCase, base: Omit<Progress, 'items'>): Progress => {
  const items: Record<string, ItemContent> = {};
  for (const id of base.opened) {
    const content = itemContent(game, id);
    if (content) items[id] = content;
  }
  return { ...base, items };
};

export const getProgress = async (
  redis: RedisLike,
  postId: string,
  userId: string | undefined,
  game: GameCase
): Promise<Progress> => {
  if (!userId) return { gutVote: null, opened: [], items: {}, startedAt: null };
  return withItems(game, await readProgressRaw(redis, postId, userId));
};

/** Checks a signed-out player's browser-kept progress and drops anything impossible. */
const cleanOffline = (game: GameCase, offline: OfflineProgress | undefined): Omit<Progress, 'items'> => {
  const opened: string[] = [];
  for (const id of offline?.opened ?? []) {
    if (typeof id === 'string' && !opened.includes(id) && reachableItems(game, opened).has(id)) opened.push(id);
  }
  const gut = offline?.gutVote;
  return {
    gutVote: typeof gut === 'string' && game.comments.some((c) => c.id === gut) ? gut : null,
    opened,
    startedAt: typeof offline?.startedAt === 'number' ? offline.startedAt : null,
  };
};

const touch = async (redis: RedisLike, postId: string, userId: string, now: number) => {
  const key = keys.progress(postId, userId);
  await redis.hSetNX(key, 'startedAt', String(now));
  await redis.expire(key, USER_TTL_SECONDS);
};

const hasSubmitted = async (redis: RedisLike, postId: string, userId: string) =>
  Boolean(await redis.hGet(keys.submissions(postId), userId));

/** Records the gut vote once. Signed-out votes are not counted. */
export const castGutVote = async (
  redis: RedisLike,
  postId: string,
  userId: string | undefined,
  commentId: unknown,
  now: number
): Promise<{ gutVote: string; votes: number }> => {
  const { game } = await loadPost(redis, postId);
  const comment = game.comments.find((c) => c.id === commentId);
  if (!comment) throw new GameError('BAD_REQUEST', 'unknown comment');
  if (!userId) return { gutVote: comment.id, votes: comment.seedVotes };

  const key = keys.progress(postId, userId);
  if ((await redis.hSetNX(key, 'gut', comment.id)) === 1) {
    const stats = keys.stats(postId);
    await redis.hIncrBy(stats, `gut:${comment.id}`, 1);
    await redis.hIncrBy(stats, 'gutn', 1);
    if (comment.id === game.answer.commentId) await redis.hIncrBy(stats, 'gutliar', 1);
  }
  await touch(redis, postId, userId, now);
  const gutVote = (await redis.hGet(key, 'gut')) ?? comment.id;
  const counts = await getGutCounts(redis, postId, game);
  const voted = game.comments.find((c) => c.id === gutVote) ?? comment;
  return { gutVote, votes: voted.seedVotes + (counts[voted.id] ?? 0) };
};

/**
 * Opens one item. Each new item adds one to the look count (no limit);
 * re-opening is free. Content is only ever sent through here, one item at a time.
 */
export const look = async (
  redis: RedisLike,
  postId: string,
  userId: string | undefined,
  rawItemId: unknown,
  offline: OfflineProgress | undefined,
  now: number
): Promise<{ item: ItemContent; opened: string[] }> => {
  const { game } = await loadPost(redis, postId);
  if (typeof rawItemId !== 'string') throw new GameError('BAD_REQUEST', 'itemId is required');
  const id = rawItemId;

  if (!userId) {
    const progress = cleanOffline(game, offline);
    return openFor(game, progress.opened, id, (opened) => opened);
  }

  const key = keys.progress(postId, userId);
  const current = await readProgressRaw(redis, postId, userId);
  if (current.opened.includes(id)) {
    const item = itemContent(game, id);
    if (!item) throw new GameError('BAD_REQUEST', 'unknown item');
    return { item, opened: current.opened };
  }
  if (await hasSubmitted(redis, postId, userId)) {
    throw new GameError('ALREADY_SUBMITTED', 'This case is already submitted.');
  }
  if (!reachableItems(game, current.opened).has(id) || !itemContent(game, id)) {
    throw new GameError('NOT_REACHABLE', 'That item cannot be opened yet.');
  }
  // Reserve the item first, then number it, so two parallel requests count it once.
  if ((await redis.hSetNX(key, `o:${id}`, '0')) === 1) {
    const position = await redis.hIncrBy(key, 'looks', 1);
    await redis.hSet(key, { [`o:${id}`]: String(position) });
  }
  await touch(redis, postId, userId, now);
  const after = await readProgressRaw(redis, postId, userId);
  const item = itemContent(game, id);
  if (!item) throw new GameError('BAD_REQUEST', 'unknown item');
  return { item, opened: after.opened };
};

const openFor = (
  game: GameCase,
  opened: string[],
  id: string,
  done: (opened: string[]) => string[]
): { item: ItemContent; opened: string[] } => {
  const item = itemContent(game, id);
  if (!item) throw new GameError('BAD_REQUEST', 'unknown item');
  if (opened.includes(id)) return { item, opened: done(opened) };
  if (!reachableItems(game, opened).has(id)) throw new GameError('NOT_REACHABLE', 'That item cannot be opened yet.');
  return { item, opened: done([...opened, id]) };
};

// ---------------------------------------------------------------- judging

export const judge = (
  game: GameCase,
  pick: { mode: Mode; commentId: string; evidenceId: string | null; pattern: Pattern | null }
): { verdict: Verdict; commentCorrect: boolean; evidenceCorrect: boolean | null; patternCorrect: boolean | null } => {
  const commentCorrect = pick.commentId === game.answer.commentId;
  if (pick.mode === 'easy') {
    return { verdict: commentCorrect ? 'solved' : 'failed', commentCorrect, evidenceCorrect: null, patternCorrect: null };
  }
  const evidenceCorrect = commentCorrect && pick.evidenceId !== null && game.answer.evidenceIds.includes(pick.evidenceId);
  const patternCorrect = game.difficulty === 'hard' ? pick.pattern === game.answer.pattern : null;
  let verdict: Verdict = 'failed';
  if (commentCorrect) verdict = evidenceCorrect ? 'solved' : 'partial';
  if (verdict === 'solved' && patternCorrect === true) verdict = 'perfect';
  return { verdict, commentCorrect, evidenceCorrect, patternCorrect };
};

const buildResult = async (
  redis: RedisLike,
  postId: string,
  game: GameCase,
  meta: PostMeta,
  sub: StoredSubmission,
  counted: boolean,
  practice = false
): Promise<ResultView> => {
  const verdict = judge(game, sub);
  return {
    mode: sub.mode,
    number: game.number,
    weekday: weekdayOf(meta.day),
    difficulty: game.difficulty,
    verdict: verdict.verdict,
    pick: { commentId: sub.commentId, evidenceId: sub.evidenceId, pattern: sub.pattern },
    answer: { ...game.answer, evidenceIds: [...game.answer.evidenceIds] },
    commentCorrect: verdict.commentCorrect,
    evidenceCorrect: verdict.evidenceCorrect,
    patternCorrect: verdict.patternCorrect,
    gutVote: sub.gutVote,
    opened: sub.opened,
    looks: sub.opened.length,
    durationSec: sub.durationSec,
    decoys: game.decoys.map((d) => ({ commentId: d.commentId, reason: d.reason, note: d.note })),
    explanation: game.explanation,
    timeline: resolveTimeline(game),
    teaser: game.teaser,
    counted,
    practice,
    stats: await readStats(redis, postId, game, sub.mode),
  };
};

const parseStored = (raw: string | undefined): StoredSubmission | null => {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const get = (k: string): unknown => (k in v ? Reflect.get(v, k) : undefined);
    const commentId = get('commentId');
    const evidenceId = get('evidenceId');
    const pattern = get('pattern');
    const gutVote = get('gutVote');
    const opened = get('opened');
    const durationSec = get('durationSec');
    const verdict = VERDICTS.find((x) => x === get('verdict'));
    const rawMode = get('mode');
    const mode: Mode = isMode(rawMode) ? rawMode : 'detective';
    if (typeof commentId !== 'string' || !verdict) return null;
    if (mode === 'detective' && typeof evidenceId !== 'string') return null;
    return {
      mode,
      commentId,
      evidenceId: typeof evidenceId === 'string' ? evidenceId : null,
      pattern: isPattern(pattern) ? pattern : null,
      gutVote: typeof gutVote === 'string' ? gutVote : null,
      opened: Array.isArray(opened) ? opened.filter((x): x is string => typeof x === 'string') : [],
      durationSec: typeof durationSec === 'number' ? durationSec : null,
      verdict,
    };
  } catch {
    return null;
  }
};

export const getResult = async (
  redis: RedisLike,
  postId: string,
  userId: string | undefined
): Promise<ResultView | null> => {
  if (!userId) return null;
  const { game, meta } = await loadPost(redis, postId);
  const stored = parseStored(await redis.hGet(keys.submissions(postId), userId));
  return stored ? buildResult(redis, postId, game, meta, stored, true) : null;
};

export const getStreak = async (redis: RedisLike, userId: string | undefined, now: Date): Promise<StreakView | null> => {
  if (!userId) return null;
  const [current, perfect] = await Promise.all([
    currentStreak(redis, userId, toDay(now)),
    redis.hGet(keys.user(userId), 'perfect'),
  ]);
  return { current, perfect: Number(perfect ?? '0') || 0 };
};

/**
 * Judges a submission. Signed-in players are stored once per post and a
 * repeat returns the first result. Signed-out players get a result that is
 * neither stored nor counted. A signed-in player with no server progress may
 * bring browser-kept progress (after logging in); it is checked and adopted.
 */
export const submit = async (
  redis: RedisLike,
  postId: string,
  userId: string | undefined,
  body: Record<string, unknown>,
  now: number,
  practice = false
): Promise<ResultView> => {
  const { game, meta } = await loadPost(redis, postId);
  const mode: Mode = body.mode === 'easy' ? 'easy' : 'detective';
  const commentId = body.commentId;
  const evidenceId = mode === 'detective' ? body.evidenceId : null;
  const pattern = mode === 'detective' ? body.pattern : null;
  const offline = parseOffline(body.offline);
  if (typeof commentId !== 'string' || !game.comments.some((c) => c.id === commentId)) {
    throw new GameError('BAD_REQUEST', 'pick a comment');
  }
  if (mode === 'detective' && typeof evidenceId !== 'string') throw new GameError('BAD_REQUEST', 'pick a piece of evidence');
  if (mode === 'detective' && game.difficulty === 'hard' && !isPattern(pattern)) {
    throw new GameError('BAD_REQUEST', 'pick the kind of lie');
  }

  if (userId) {
    const existing = parseStored(await redis.hGet(keys.submissions(postId), userId));
    if (existing) return buildResult(redis, postId, game, meta, existing, true);
  }

  let progress = userId ? await readProgressRaw(redis, postId, userId) : cleanOffline(game, offline);
  if (userId && progress.opened.length === 0 && progress.gutVote === null && offline) {
    progress = await adoptOffline(redis, postId, userId, game, offline, now);
  }

  const items = progress.opened.map((id) => itemContent(game, id)).filter((x): x is ItemContent => x !== null);
  if (typeof evidenceId === 'string' && !evidenceFromItems(items).some((e) => e.id === evidenceId)) {
    throw new GameError('BAD_REQUEST', 'evidence must come from an item you opened');
  }

  // After login the browser may remember an earlier start than the server's replay.
  const browserStart = userId && offline?.startedAt !== null && offline?.startedAt !== undefined ? offline.startedAt : null;
  const startedAt =
    progress.startedAt !== null && browserStart !== null ? Math.min(progress.startedAt, browserStart) : progress.startedAt;
  const durationSec =
    startedAt !== null && startedAt <= now ? Math.min(MAX_DURATION_SEC, Math.round((now - startedAt) / 1000)) : null;
  const pick = {
    mode,
    commentId,
    evidenceId: typeof evidenceId === 'string' ? evidenceId : null,
    pattern: game.difficulty === 'hard' && isPattern(pattern) ? pattern : null,
  };
  const { verdict } = judge(game, pick);
  const record: StoredSubmission = { ...pick, gutVote: progress.gutVote, opened: progress.opened, durationSec, verdict };

  if (!userId) return buildResult(redis, postId, game, meta, record, false, practice);

  const subKey = keys.submissions(postId);
  if ((await redis.hSetNX(subKey, userId, JSON.stringify(record))) === 0) {
    const stored = parseStored(await redis.hGet(subKey, userId));
    return buildResult(redis, postId, game, meta, stored ?? record, true);
  }
  await redis.expire(subKey, USER_TTL_SECONDS);
  const stats = keys.stats(postId);
  const pre = statPrefix(mode);
  await redis.hIncrBy(stats, `${pre}n`, 1);
  await redis.hIncrBy(stats, `${pre}v:${verdict}`, 1);
  await redis.hIncrBy(stats, `${pre}looks`, record.opened.length);
  if (!meta.demoRound) {
    if (verdict !== 'failed') await markPlayed(redis, userId, meta.day);
    if (verdict === 'perfect') await redis.hIncrBy(keys.user(userId), 'perfect', 1);
    await redis.expire(keys.user(userId), USER_TTL_SECONDS);
  }
  return buildResult(redis, postId, game, meta, record, true);
};

// ---------------------------------------------------------------- practice

/** Practice opens only after a signed-in player's first result; signed-out play is never stored anyway. */
const requireFirstResult = async (redis: RedisLike, postId: string, userId: string | undefined) => {
  if (userId && !(await hasSubmitted(redis, postId, userId))) {
    throw new GameError('BAD_REQUEST', 'Finish the case before practising.');
  }
};

/** Opens an item for a practice replay. The browser keeps the opened list; nothing is stored. */
export const practiceLook = async (
  redis: RedisLike,
  postId: string,
  userId: string | undefined,
  rawItemId: unknown,
  offline: OfflineProgress | undefined
): Promise<{ item: ItemContent; opened: string[] }> => {
  await requireFirstResult(redis, postId, userId);
  return look(redis, postId, undefined, rawItemId, offline ?? { gutVote: null, opened: [], startedAt: null }, 0);
};

/** Judges a practice replay like a signed-out submission: the first result, stats and streak stay as they were. */
export const practiceSubmit = async (
  redis: RedisLike,
  postId: string,
  userId: string | undefined,
  body: Record<string, unknown>,
  now: number
): Promise<ResultView> => {
  await requireFirstResult(redis, postId, userId);
  return submit(redis, postId, undefined, body, now, true);
};

const parseOffline = (raw: unknown): OfflineProgress | undefined => {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const gut = 'gutVote' in raw ? raw.gutVote : null;
  const opened = 'opened' in raw && Array.isArray(raw.opened) ? raw.opened : [];
  const startedAt = 'startedAt' in raw ? raw.startedAt : null;
  return {
    gutVote: typeof gut === 'string' ? gut : null,
    opened: opened.filter((x): x is string => typeof x === 'string'),
    startedAt: typeof startedAt === 'number' ? startedAt : null,
  };
};

/** Moves checked browser-kept progress into the server record (used after login). */
const adoptOffline = async (
  redis: RedisLike,
  postId: string,
  userId: string,
  game: GameCase,
  offline: OfflineProgress,
  now: number
) => {
  const clean = cleanOffline(game, offline);
  if (clean.gutVote) await castGutVote(redis, postId, userId, clean.gutVote, now);
  const key = keys.progress(postId, userId);
  for (const [i, id] of clean.opened.entries()) await redis.hSet(key, { [`o:${id}`]: String(i + 1) });
  await redis.hSet(key, { looks: String(clean.opened.length) });
  if (clean.startedAt !== null && clean.startedAt <= now) await redis.hSet(key, { startedAt: String(clean.startedAt) });
  await redis.expire(key, USER_TTL_SECONDS);
  return readProgressRaw(redis, postId, userId);
};

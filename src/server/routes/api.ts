import { Hono, type Context } from 'hono';
import type {
  ApiError,
  ApiErrorCode,
  ApiOk,
  ArchiveEntry,
  GutData,
  InitData,
  LookData,
  OfflineProgress,
  PracticeSubmitData,
  SplashData,
  SubmitData,
} from '../../shared/api';
import { CASES, toPublicCase, weekdayOf } from '../game/cases';
import {
  castGutVote,
  demoRoundPostId,
  GameError,
  getArchive,
  getGutCounts,
  getProgress,
  getResult,
  getStreak,
  loadPost,
  look,
  practiceLook,
  practiceSubmit,
  submit,
} from '../game/service';
import type { RedisLike } from '../game/store';

/** Request-scoped values the API needs. Devvit and the local preview each provide them. */
export type ApiDeps = {
  redis: RedisLike;
  postId: () => string | undefined;
  userId: () => string | undefined;
  username: () => Promise<string | undefined>;
  postUrl: (postId: string) => string | null;
  now: () => Date;
};

const STATUS: Record<ApiErrorCode, 400 | 404 | 409 | 500> = {
  NO_POST: 400,
  NO_CASE: 404,
  BAD_REQUEST: 400,
  NOT_REACHABLE: 409,
  ALREADY_SUBMITTED: 409,
  SERVER_ERROR: 500,
};

const fail = (c: Context, code: ApiErrorCode, message: string) =>
  c.json<ApiError>({ ok: false, error: { code, message } }, STATUS[code]);

const ok = <T>(c: Context, data: T) => c.json<ApiOk<T>>({ ok: true, data });

const readJson = async (c: Context): Promise<Record<string, unknown>> => {
  try {
    const body: unknown = await c.req.json();
    if (typeof body === 'object' && body !== null && !Array.isArray(body)) return Object.fromEntries(Object.entries(body));
  } catch {
    // fall through to the empty body
  }
  return {};
};

/** Keeps only the opened list of browser-kept progress; the server re-checks every id. */
const openedOnly = (raw: unknown): OfflineProgress | undefined => {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const opened = 'opened' in raw && Array.isArray(raw.opened) ? raw.opened : [];
  return { gutVote: null, opened: opened.filter((x: unknown): x is string => typeof x === 'string'), startedAt: null };
};

export const createApi = (deps: ApiDeps): Hono => {
  const api = new Hono();

  /** Runs a handler with a post id and maps game errors to the response envelope. */
  const withPost =
    (handler: (c: Context, postId: string) => Promise<Response>) =>
    async (c: Context): Promise<Response> => {
      const postId = deps.postId();
      if (!postId) return fail(c, 'NO_POST', 'Open this game from its post.');
      try {
        const demoCaseId = c.req.query('demoCase');
        return await handler(c, demoCaseId === undefined ? postId : demoRoundPostId(postId, demoCaseId));
      } catch (error) {
        if (error instanceof GameError) return fail(c, error.code, error.message);
        console.error(`API error on ${c.req.path} for ${postId}:`, error);
        return fail(c, 'SERVER_ERROR', 'Something went wrong. Please try again.');
      }
    };

  api.get(
    '/splash',
    withPost(async (c, postId) => {
      const userId = deps.userId();
      const { game, meta } = await loadPost(deps.redis, postId);
      const [result, streak] = await Promise.all([
        getResult(deps.redis, postId, userId),
        getStreak(deps.redis, userId, deps.now()),
      ]);
      return ok<SplashData>(c, {
        number: game.number,
        difficulty: game.difficulty,
        weekday: weekdayOf(meta.day),
        title: game.post.title,
        question: game.question,
        played: result ? { verdict: result.verdict, looks: result.looks, mode: result.mode } : null,
        streak,
      });
    })
  );

  api.get(
    '/init',
    withPost(async (c, postId) => {
      const userId = deps.userId();
      const { game, meta } = await loadPost(deps.redis, postId);
      const [gutCounts, progress, result, streak, username] = await Promise.all([
        getGutCounts(deps.redis, postId, game),
        getProgress(deps.redis, postId, userId, game),
        getResult(deps.redis, postId, userId),
        getStreak(deps.redis, userId, deps.now()),
        userId ? deps.username() : Promise.resolve(undefined),
      ]);
      return ok<InitData>(c, {
        game: toPublicCase(game, meta.day, gutCounts),
        demo: meta.kind === 'demo' ? { nextCaseId: CASES[game.number]?.id ?? null } : null,
        user: { loggedIn: Boolean(userId), username: username ?? null },
        progress,
        result,
        streak,
      });
    })
  );

  api.post(
    '/gut',
    withPost(async (c, postId) => {
      const body = await readJson(c);
      return ok<GutData>(c, await castGutVote(deps.redis, postId, deps.userId(), body.commentId, deps.now().getTime()));
    })
  );

  api.post(
    '/look',
    withPost(async (c, postId) => {
      const body = await readJson(c);
      return ok<LookData>(
        c,
        await look(deps.redis, postId, deps.userId(), body.itemId, openedOnly(body.offline), deps.now().getTime())
      );
    })
  );

  api.post(
    '/submit',
    withPost(async (c, postId) => {
      const body = await readJson(c);
      const userId = deps.userId();
      const result = await submit(deps.redis, postId, userId, body, deps.now().getTime());
      const streak = await getStreak(deps.redis, userId, deps.now());
      return ok<SubmitData>(c, { result, streak });
    })
  );

  api.post(
    '/practice/look',
    withPost(async (c, postId) => {
      const body = await readJson(c);
      return ok<LookData>(
        c,
        await practiceLook(deps.redis, postId, deps.userId(), body.itemId, openedOnly(body.offline))
      );
    })
  );

  api.post(
    '/practice/submit',
    withPost(async (c, postId) => {
      const body = await readJson(c);
      return ok<PracticeSubmitData>(c, {
        result: await practiceSubmit(deps.redis, postId, deps.userId(), body, deps.now().getTime()),
      });
    })
  );

  api.get(
    '/archive',
    withPost(async (c, postId) => ok<ArchiveEntry[]>(c, await getArchive(deps.redis, postId, deps.postUrl)))
  );

  return api;
};

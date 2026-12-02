import type { RedisClient } from '@devvit/web/server';

/**
 * The subset of the Devvit Redis client the game uses. The real client is
 * passed in production; tests and the local preview pass `MemoryRedis`.
 */
export type RedisLike = Pick<
  RedisClient,
  | 'get'
  | 'set'
  | 'del'
  | 'incrBy'
  | 'expire'
  | 'hGet'
  | 'hSet'
  | 'hSetNX'
  | 'hGetAll'
  | 'hDel'
  | 'hIncrBy'
  | 'bitfield'
>;

/** Per-user keys expire after this many seconds without activity. */
export const USER_TTL_SECONDS = 30 * 24 * 60 * 60;

export const keys = {
  /** Hash: caseId, day (YYYY-MM-DD, UTC), kind. */
  post: (postId: string) => `post:${postId}`,
  /** Hash: gut, opened (JSON array), startedAt (ms). */
  progress: (postId: string, userId: string) => `post:${postId}:progress:${userId}`,
  /** Hash: userId -> stored submission JSON. */
  submissions: (postId: string) => `post:${postId}:submissions`,
  /** Hash of counters without user ids: n, v:<verdict>, looks, gutn, gutliar, gut:<commentId>. */
  stats: (postId: string) => `post:${postId}:stats`,
  /** Bitfield: one bit per UTC day of the year (Jan 1 = bit 0). */
  streak: (userId: string, year: number) => `streaks:${userId}:${year}`,
  /** Hash: perfect -> count. */
  user: (userId: string) => `user:${userId}`,
  /** Hash: caseId -> postId for every case the daily job has published. */
  dailyUsed: 'daily:used',
  /** Hash: postId -> JSON { caseId, day } for the archive. */
  dailyPosts: 'daily:posts',
};

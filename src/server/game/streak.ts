import { keys, USER_TTL_SECONDS, type RedisLike } from './store';

/** Streak keys outlive the 30-day user TTL by a few days so a streak can bridge it. */
const STREAK_TTL_SECONDS = USER_TTL_SECONDS + 5 * 24 * 60 * 60;
const CHUNK_BITS = 32;
const CHUNKS = 12; // 384 bits, enough for 366 days.

export const toDay = (date: Date): string => date.toISOString().slice(0, 10);

export const dayOfYear = (day: string): { year: number; index: number } => {
  const year = Number(day.slice(0, 4));
  const start = Date.UTC(year, 0, 1);
  const current = Date.parse(`${day}T00:00:00Z`);
  return { year, index: Math.round((current - start) / 86_400_000) };
};

const daysInYear = (year: number): number =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;

/** Marks the UTC day a puzzle post was created as played. */
export const markPlayed = async (
  redis: RedisLike,
  userId: string,
  postDay: string
): Promise<void> => {
  const { year, index } = dayOfYear(postDay);
  const key = keys.streak(userId, year);
  await redis.bitfield(key, 'set', 'u1', index, 1);
  await redis.expire(key, STREAK_TTL_SECONDS);
};

const readYear = async (redis: RedisLike, userId: string, year: number): Promise<boolean[]> => {
  const key = keys.streak(userId, year);
  const groups = await Promise.all(
    [0, 3, 6, 9].map((start) =>
      redis.bitfield(
        key,
        'get',
        'u32',
        `#${start}`,
        'get',
        'u32',
        `#${start + 1}`,
        'get',
        'u32',
        `#${start + 2}`
      )
    )
  );
  const words = groups.flat();
  const days: boolean[] = [];
  for (let chunk = 0; chunk < CHUNKS; chunk++) {
    const word = words[chunk] ?? 0;
    for (let bit = 0; bit < CHUNK_BITS; bit++) {
      days.push(Math.floor(word / 2 ** (CHUNK_BITS - 1 - bit)) % 2 === 1);
    }
  }
  return days;
};

/**
 * Current streak: consecutive played days ending today, or ending yesterday
 * when today is not played yet. Crosses into the previous year if needed.
 */
export const currentStreak = async (
  redis: RedisLike,
  userId: string,
  today: string
): Promise<number> => {
  const { year, index } = dayOfYear(today);
  const cache = new Map<number, boolean[]>();
  const played = async (y: number, i: number): Promise<boolean> => {
    let days = cache.get(y);
    if (!days) {
      days = await readYear(redis, userId, y);
      cache.set(y, days);
    }
    return days[i] ?? false;
  };

  let y = year;
  let i = index;
  if (!(await played(y, i))) i -= 1;
  let streak = 0;
  for (let guard = 0; guard < 800; guard++) {
    if (i < 0) {
      y -= 1;
      i = daysInYear(y) - 1;
    }
    if (!(await played(y, i))) break;
    streak += 1;
    i -= 1;
  }
  return streak;
};

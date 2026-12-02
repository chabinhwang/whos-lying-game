import { describe, expect, it } from 'vitest';
import { MemoryRedis } from '../memoryRedis';
import { currentStreak, dayOfYear, markPlayed } from '../streak';

const U = 't2_user';

const playDays = async (redis: MemoryRedis, days: string[]) => {
  for (const d of days) await markPlayed(redis, U, d);
};

describe('dayOfYear', () => {
  it('maps Jan 1 to 0 and Dec 31 of a leap year to 365', () => {
    expect(dayOfYear('2026-01-01')).toEqual({ year: 2026, index: 0 });
    expect(dayOfYear('2028-12-31')).toEqual({ year: 2028, index: 365 });
  });
});

describe('currentStreak', () => {
  it('is 0 for a new player', async () => {
    expect(await currentStreak(new MemoryRedis(), U, '2026-11-19')).toBe(0);
  });

  it('counts back from today when today is played', async () => {
    const redis = new MemoryRedis();
    await playDays(redis, ['2026-11-17', '2026-11-18', '2026-11-19']);
    expect(await currentStreak(redis, U, '2026-11-19')).toBe(3);
  });

  it('keeps yesterday\'s streak alive before today is played', async () => {
    const redis = new MemoryRedis();
    await playDays(redis, ['2026-11-17', '2026-11-18']);
    expect(await currentStreak(redis, U, '2026-11-19')).toBe(2);
  });

  it('breaks on a missed day', async () => {
    const redis = new MemoryRedis();
    await playDays(redis, ['2026-11-15', '2026-11-17']);
    expect(await currentStreak(redis, U, '2026-11-19')).toBe(0);
  });

  it('crosses from Dec 31 into Jan 1', async () => {
    const redis = new MemoryRedis();
    await playDays(redis, ['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(await currentStreak(redis, U, '2027-01-01')).toBe(3);
  });

  it('reads bits across 32-bit chunk borders', async () => {
    const redis = new MemoryRedis();
    // Jan 31 (index 30) to Feb 3 (index 33) spans the first word boundary.
    await playDays(redis, ['2026-01-31', '2026-02-01', '2026-02-02', '2026-02-03']);
    expect(await currentStreak(redis, U, '2026-02-03')).toBe(4);
  });

  it('ignores an old post played today', async () => {
    const redis = new MemoryRedis();
    await playDays(redis, ['2026-11-01']);
    expect(await currentStreak(redis, U, '2026-11-19')).toBe(0);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { CASES } from '../cases';
import { MemoryRedis } from '../memoryRedis';
import {
  castGutVote,
  getArchive,
  getProgress,
  getResult,
  getStreak,
  look,
  nextDailyCase,
  practiceLook,
  practiceSubmit,
  registerPost,
  submit,
} from '../service';
import { keys } from '../store';

const easy = CASES.find((c) => c.difficulty === 'easy')!; // case-002
const medium = CASES.find((c) => c.difficulty === 'medium')!; // case-001
const hard = CASES.find((c) => c.difficulty === 'hard')!; // case-003
const POST = 't3_demo';
const NOW = Date.parse('2026-11-20T10:00:00Z');

let redis: MemoryRedis;
beforeEach(async () => {
  redis = new MemoryRedis();
  await registerPost(redis, POST, { caseId: medium.id, day: '2026-11-20', kind: 'demo' });
});

const solveMedium = async (userId: string | undefined, evidence = 'p1', commentId = 'c1') => {
  await castGutVote(redis, POST, userId, 'c2', NOW);
  const opened = await look(redis, POST, userId, 'profile:street.watch', undefined, NOW + 5_000);
  return submit(redis, POST, userId, { commentId, evidenceId: evidence, offline: { gutVote: 'c2', opened: opened.opened, startedAt: NOW } }, NOW + 41_000);
};

describe('looks', () => {
  it('counts each new item once, re-opening is free, and there is no limit', async () => {
    const u = 't2_a';
    const items = [
      'profile:street.watch',
      'profile:night.owl',
      'profile:old.timer',
      'profile:deal.hunter',
      'profile:just.asking',
      'source:s0',
      'source:s1',
    ];
    for (const id of items) await look(redis, POST, u, id, undefined, NOW);
    const again = await look(redis, POST, u, 'profile:street.watch', undefined, NOW);
    expect(again.opened).toEqual(items);
  });

  it('only opens reachable items', async () => {
    await expect(look(redis, POST, 't2_a', 'source:s1', undefined, NOW)).rejects.toMatchObject({ code: 'NOT_REACHABLE' });
    await expect(look(redis, POST, 't2_a', 'profile:board.keeper', undefined, NOW)).rejects.toMatchObject({ code: 'NOT_REACHABLE' });
  });

  it('restores progress with item contents on reload', async () => {
    await look(redis, POST, 't2_a', 'source:s0', undefined, NOW);
    const progress = await getProgress(redis, POST, 't2_a', medium);
    expect(progress.opened).toEqual(['source:s0']);
    expect(progress.items['source:s0']?.type).toBe('source');
    expect(progress.startedAt).toBe(NOW);
  });

  it('signed-out looks follow the browser-kept list without storing anything', async () => {
    const r = await look(redis, POST, undefined, 'source:s0', { gutVote: null, opened: ['profile:night.owl'], startedAt: null }, NOW);
    expect(r.opened).toEqual(['profile:night.owl', 'source:s0']);
    expect(redis.hashes.size).toBe(1); // only the post meta
  });
});

describe('gut vote', () => {
  it('counts once per signed-in player and feeds the displayed votes', async () => {
    const first = await castGutVote(redis, POST, 't2_a', 'c4', NOW);
    const second = await castGutVote(redis, POST, 't2_a', 'c1', NOW);
    expect(first).toEqual({ gutVote: 'c4', votes: 4 });
    expect(second.gutVote).toBe('c4');
    await castGutVote(redis, POST, 't2_b', 'c1', NOW);
    const stats = redis.hashes.get(keys.stats(POST))!;
    expect(stats.get('gutn')).toBe('2');
    expect(stats.get('gutliar')).toBe('1');
  });

  it('signed-out gut votes are not counted', async () => {
    await castGutVote(redis, POST, undefined, 'c1', NOW);
    expect(redis.hashes.get(keys.stats(POST))).toBeUndefined();
  });
});

describe('submit and verdicts', () => {
  it('solved: right comment and decisive evidence, with looks and time', async () => {
    const r = await solveMedium('t2_a');
    expect(r.verdict).toBe('solved');
    expect(r.looks).toBe(1);
    expect(r.durationSec).toBe(41);
    expect(r.counted).toBe(true);
    expect(r.stats.participants).toBe(1);
    expect(r.stats.verdicts.solved).toBe(1);
  });

  it('partial: right comment, evidence that only shows it was wrong', async () => {
    const u = 't2_a';
    await look(redis, POST, u, 'profile:old.timer', undefined, NOW);
    await look(redis, POST, u, 'source:s1', undefined, NOW);
    const r = await submit(redis, POST, u, { commentId: 'c1', evidenceId: 's1' }, NOW);
    expect(r.verdict).toBe('partial');
  });

  it('failed: wrong comment', async () => {
    const r = await solveMedium('t2_a', 'p1', 'c2');
    expect(r.verdict).toBe('failed');
  });

  it('rejects evidence from items that were never opened', async () => {
    await expect(submit(redis, POST, 't2_a', { commentId: 'c1', evidenceId: 'p1' }, NOW)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('stores once: a second submission returns the first result', async () => {
    await solveMedium('t2_a');
    const again = await submit(redis, POST, 't2_a', { commentId: 'c2', evidenceId: 'p1' }, NOW);
    expect(again.verdict).toBe('solved');
    expect(again.stats.participants).toBe(1);
    expect((await getResult(redis, POST, 't2_a'))?.verdict).toBe('solved');
  });

  it('signed-out results are judged but not stored or counted', async () => {
    const r = await solveMedium(undefined);
    expect(r.verdict).toBe('solved');
    expect(r.counted).toBe(false);
    expect(r.stats.participants).toBe(0);
  });

  it('adopts browser-kept progress after login', async () => {
    const r = await submit(
      redis,
      POST,
      't2_new',
      { commentId: 'c1', evidenceId: 'p1', offline: { gutVote: 'c1', opened: ['profile:old.timer', 'source:s1', 'profile:street.watch'], startedAt: NOW - 30_000 } },
      NOW
    );
    expect(r.verdict).toBe('solved');
    expect(r.looks).toBe(3);
    expect(r.gutVote).toBe('c1');
    expect(r.durationSec).toBe(30);
    expect(r.stats.gutOnLiar).toBe(1);
  });

  it('hard cases need the kind of lie, and a right one makes it perfect', async () => {
    await registerPost(redis, 't3_hard', { caseId: hard.id, day: '2026-11-20', kind: 'daily' });
    await look(redis, 't3_hard', 't2_a', 'edits:c1', undefined, NOW);
    await expect(submit(redis, 't3_hard', 't2_a', { commentId: 'c1', evidenceId: 'e1' }, NOW)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    const r = await submit(redis, 't3_hard', 't2_a', { commentId: 'c1', evidenceId: 'e1', pattern: 'edited-after-votes' }, NOW);
    expect(r.verdict).toBe('perfect');
    expect(r.patternCorrect).toBe(true);
    expect((await getStreak(redis, 't2_a', new Date(NOW)))?.perfect).toBe(1);
  });

  it('easy case: the full notice is the proof of the crop', async () => {
    await registerPost(redis, 't3_easy', { caseId: easy.id, day: '2026-11-20', kind: 'daily' });
    await look(redis, 't3_easy', 't2_a', 'source:s2', undefined, NOW);
    const r = await submit(redis, 't3_easy', 't2_a', { commentId: 'c2', evidenceId: 's2' }, NOW);
    expect(r.verdict).toBe('solved');
  });
});

describe('timer after login', () => {
  it('keeps the earlier browser start when progress was replayed', async () => {
    await castGutVote(redis, POST, 't2_late', 'c2', NOW);
    await look(redis, POST, 't2_late', 'profile:street.watch', undefined, NOW);
    const r = await submit(
      redis,
      POST,
      't2_late',
      { commentId: 'c1', evidenceId: 'p1', offline: { gutVote: 'c2', opened: ['profile:street.watch'], startedAt: NOW - 50_000 } },
      NOW + 1_000
    );
    expect(r.durationSec).toBe(51);
  });
});

describe('streak', () => {
  it('continues on solved or partial, not on failed', async () => {
    await registerPost(redis, 't3_d1', { caseId: medium.id, day: '2026-11-19', kind: 'daily' });
    await look(redis, 't3_d1', 't2_a', 'profile:street.watch', undefined, NOW);
    await submit(redis, 't3_d1', 't2_a', { commentId: 'c1', evidenceId: 'p1' }, NOW);
    await solveMedium('t2_a');
    expect((await getStreak(redis, 't2_a', new Date(NOW)))?.current).toBe(2);
    await solveMedium('t2_b', 'p1', 'c2');
    expect((await getStreak(redis, 't2_b', new Date(NOW)))?.current).toBe(0);
  });
});

describe('daily queue and archive', () => {
  it.each(['2026-11-28', '2026-11-30'])('serves two weeks of weekday-matched cases starting on %s', async (firstDay) => {
    const weekdayDifficulty = ['easy', 'easy', 'easy', 'medium', 'medium', 'hard', 'medium'];
    const start = Date.parse(firstDay);
    const picked = new Set<string>();
    const culprits: string[] = [];
    for (let offset = 0; offset < 14; offset++) {
      const day = new Date(start + offset * 86_400_000);
      const game = await nextDailyCase(redis, day.toISOString().slice(0, 10));
      if (!game) throw new Error(`Missing case for ${day.toISOString()}`);
      expect(game.difficulty).toBe(weekdayDifficulty[day.getUTCDay()]);
      picked.add(game.id);

      const culprit = game.comments.find((comment) => comment.id === game.answer.commentId)?.author;
      if (!culprit) throw new Error(`Missing culprit in ${game.id}`);
      culprits.push(culprit);
      expect(culprits.slice(-7).filter((author) => author === culprit).length).toBeLessThanOrEqual(2);
    }
    expect(picked).toEqual(new Set(CASES.map((game) => game.id)));
    expect(await nextDailyCase(redis, '2026-12-14')).toBeNull();
  });

  it('resumes a queue that has used the original three cases and falls back when needed', async () => {
    await redis.hSet(keys.dailyUsed, {
      [medium.id]: 't3_first',
      [easy.id]: 't3_second',
      [hard.id]: 't3_third',
    });

    expect(await nextDailyCase(redis, '2026-12-04')).toMatchObject({ id: 'case-010', difficulty: 'hard' });
    expect(await nextDailyCase(redis, '2026-12-11')).toMatchObject({ id: 'case-004', difficulty: 'easy' });
  });

  it('lists earlier daily posts, newest first, without the current one', async () => {
    await registerPost(redis, 't3_a', { caseId: easy.id, day: '2026-11-18', kind: 'daily' });
    await registerPost(redis, 't3_b', { caseId: hard.id, day: '2026-11-19', kind: 'daily' });
    const list = await getArchive(redis, 't3_b', (id) => `https://example.test/${id}`);
    expect(list.map((e) => e.postId)).toEqual(['t3_a']);
  });
});

describe('practice replay', () => {
  it('is locked for signed-in players until their first submission', async () => {
    await expect(practiceLook(redis, POST, 't2_a', 'profile:street.watch', undefined)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(practiceSubmit(redis, POST, 't2_a', { commentId: 'c1', evidenceId: 'p1' }, NOW)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });

  it('opens items from the browser-kept list without touching stored progress', async () => {
    await solveMedium('t2_a');
    const r = await practiceLook(redis, POST, 't2_a', 'source:s0', { gutVote: null, opened: [], startedAt: null });
    expect(r.opened).toEqual(['source:s0']);
    expect(r.item.type).toBe('source');
    expect((await getProgress(redis, POST, 't2_a', medium)).opened).toEqual(['profile:street.watch']);
    const many = ['profile:street.watch', 'profile:night.owl', 'profile:old.timer', 'profile:deal.hunter', 'source:s0'];
    const more = await practiceLook(redis, POST, 't2_a', 'source:s1', { gutVote: null, opened: many, startedAt: null });
    expect(more.opened).toEqual([...many, 'source:s1']);
  });

  it('judges a replay without changing the first result, stats or streak', async () => {
    await solveMedium('t2_a');
    const before = await getStreak(redis, 't2_a', new Date(NOW));
    const r = await practiceSubmit(
      redis,
      POST,
      't2_a',
      { commentId: 'c2', evidenceId: 'p1', offline: { gutVote: null, opened: ['profile:street.watch'], startedAt: NOW } },
      NOW + 30_000
    );
    expect(r.verdict).toBe('failed');
    expect(r.practice).toBe(true);
    expect(r.counted).toBe(false);
    expect(r.stats.participants).toBe(1);
    expect(r.stats.verdicts.failed).toBe(0);
    const first = await getResult(redis, POST, 't2_a');
    expect(first?.verdict).toBe('solved');
    expect(first?.practice).toBe(false);
    expect(await getStreak(redis, 't2_a', new Date(NOW))).toEqual(before);
  });

  it('signed-out players can practise; nothing is stored', async () => {
    const r = await practiceSubmit(
      redis,
      POST,
      undefined,
      { commentId: 'c1', evidenceId: 'p1', offline: { gutVote: null, opened: ['profile:street.watch'], startedAt: NOW } },
      NOW
    );
    expect(r.verdict).toBe('solved');
    expect(r.practice).toBe(true);
    expect(r.stats.participants).toBe(0);
  });
});

describe('easy mode', () => {
  it('solves by picking the liar alone, with no evidence or pattern', async () => {
    await castGutVote(redis, POST, 't2_a', 'c2', NOW);
    const r = await submit(redis, POST, 't2_a', { mode: 'easy', commentId: 'c1' }, NOW + 20_000);
    expect(r.mode).toBe('easy');
    expect(r.verdict).toBe('solved');
    expect(r.commentCorrect).toBe(true);
    expect(r.evidenceCorrect).toBeNull();
    expect(r.pick.evidenceId).toBeNull();
    expect(r.answer.evidenceIds).toEqual(['p1']);
    expect((await getStreak(redis, 't2_a', new Date(NOW)))?.current).toBe(1);
  });

  it('fails on the wrong comment and never gives partial or perfect', async () => {
    const wrong = await submit(redis, POST, 't2_a', { mode: 'easy', commentId: 'c2' }, NOW);
    expect(wrong.verdict).toBe('failed');
    await registerPost(redis, 't3_hard', { caseId: hard.id, day: '2026-11-20', kind: 'daily' });
    const r = await submit(redis, 't3_hard', 't2_b', { mode: 'easy', commentId: hard.answer.commentId }, NOW);
    expect(r.verdict).toBe('solved');
    expect(r.patternCorrect).toBeNull();
  });

  it('keeps stats per mode, and one official result per player across modes', async () => {
    await submit(redis, POST, 't2_a', { mode: 'easy', commentId: 'c1' }, NOW);
    await solveMedium('t2_b');
    const easyAgain = await submit(redis, POST, 't2_a', { commentId: 'c1', evidenceId: 'p1' }, NOW);
    expect(easyAgain.mode).toBe('easy');
    expect(easyAgain.stats.participants).toBe(1);
    expect(easyAgain.stats.verdicts.solved).toBe(1);
    const detective = await getResult(redis, POST, 't2_b');
    expect(detective?.mode).toBe('detective');
    expect(detective?.stats.participants).toBe(1);
    expect(detective?.stats.gutTotal).toBe(1);
  });

  it('practice can switch modes without touching the first result', async () => {
    await solveMedium('t2_a');
    const r = await practiceSubmit(redis, POST, 't2_a', { mode: 'easy', commentId: 'c1' }, NOW);
    expect(r.mode).toBe('easy');
    expect(r.practice).toBe(true);
    expect(r.stats.participants).toBe(0);
    expect((await getResult(redis, POST, 't2_a'))?.mode).toBe('detective');
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { createApi } from '../../routes/api';
import { MemoryRedis } from '../memoryRedis';
import { registerPost } from '../service';

const DAY = '2026-12-02';
const NOW = new Date(`${DAY}T09:00:00Z`);
let redis: MemoryRedis;

const apiFor = (postId: string, userId?: string) => createApi({
  redis,
  postId: () => postId,
  userId: () => userId,
  username: async () => userId,
  postUrl: () => null,
  now: () => NOW,
});

const post = (api: ReturnType<typeof apiFor>, path: string, body: Record<string, unknown>) =>
  api.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

beforeEach(async () => {
  redis = new MemoryRedis();
  await registerPost(redis, 't3_demo', { caseId: 'case-001', day: DAY, kind: 'demo' });
  await registerPost(redis, 't3_daily', { caseId: 'case-002', day: DAY, kind: 'daily' });
});

describe('demo rounds', () => {
  it('starts at the case attached to the post and stops after the last case', async () => {
    const api = apiFor('t3_demo');
    const cases: [string, string, string | null][] = [
      ['/init', 'case-001', 'case-002'],
      ['/init?demoCase=case-002', 'case-002', 'case-003'],
      ['/init?demoCase=case-014', 'case-014', null],
    ];
    for (const [path, id, nextCaseId] of cases) {
      const res = await api.request(path);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ data: { game: { id }, demo: { nextCaseId }, result: null } });
    }
  });

  it('keeps progress per demo case and leaves the daily record untouched', async () => {
    const api = apiFor('t3_demo', 't2_player');
    const daily = apiFor('t3_daily', 't2_player');
    const case2 = '?demoCase=case-002';
    const case3 = '?demoCase=case-003';
    expect((await post(api, `/look${case2}`, { itemId: 'source:s2' })).status).toBe(200);
    expect(await (await api.request(`/init${case3}`)).json()).toMatchObject({ data: { progress: { opened: [] } } });
    expect((await post(api, `/look${case3}`, { itemId: 'edits:c1' })).status).toBe(200);
    expect(await (await post(api, `/submit${case3}`, {
      commentId: 'c1', evidenceId: 'e1', pattern: 'edited-after-votes',
    })).json()).toMatchObject({ data: { result: { number: 3, verdict: 'perfect' } } });
    expect(await (await api.request(`/init${case3}`)).json()).toMatchObject({ data: { result: { number: 3 } } });
    expect(await (await api.request(`/init${case2}`)).json()).toMatchObject({
      data: { progress: { opened: ['source:s2'] }, result: null },
    });
    expect(await (await api.request('/init')).json()).toMatchObject({ data: { result: null } });
    expect(await (await daily.request('/init')).json()).toMatchObject({
      data: { demo: null, progress: { opened: [] }, result: null, streak: { current: 0, perfect: 0 } },
    });
  });

  it('rejects requests to change a daily post’s case', async () => {
    const daily = apiFor('t3_daily', 't2_player');
    expect((await daily.request('/init?demoCase=case-003')).status).toBe(404);
    expect((await post(daily, '/gut?demoCase=case-003', { commentId: 'c1' })).status).toBe(404);
    expect((await apiFor('t3_demo').request('/init?demoCase=case-001')).status).toBe(404);
    expect((await apiFor('t3_demo').request('/init?demoCase=case-999')).status).toBe(404);
  });
});

import { describe, expect, it } from 'vitest';
import { LANGS } from '../../../shared/api';
import {
  CASES,
  itemContent,
  RAW_CASE_FILES,
  reachableItems,
  toPublicCase,
  validateCase,
  validateQueue,
} from '../cases';

const base = () => JSON.parse(JSON.stringify(RAW_CASE_FILES[0]));

describe('published cases', () => {
  it('all pass the case and queue rules', () => {
    for (const raw of RAW_CASE_FILES) expect(validateCase(raw)).toEqual([]);
    expect(validateQueue(CASES)).toEqual([]);
    const numbers = Array.from({ length: 14 }, (_, i) => i + 1);
    expect(CASES.map((c) => c.number)).toEqual(numbers);
    expect(CASES.map((c) => c.id)).toEqual(numbers.map((number) => `case-${String(number).padStart(3, '0')}`));
  });

  it('cover easy, medium and hard', () => {
    expect(new Set(CASES.map((c) => c.difficulty))).toEqual(new Set(['easy', 'medium', 'hard']));
  });

  it('the public view carries no answers, profile text, sources or edits', () => {
    for (const c of CASES) {
      const json = JSON.stringify(toPublicCase(c, '2026-11-20', {}));
      for (const word of ['answer', 'evidence', 'explanation', 'decoy', 'edits', 'before', 'seedVotes', 'teaser']) {
        expect(json).not.toContain(`"${word}"`);
      }
      for (const s of c.sources) expect(json).not.toContain(s.body.en);
      for (const entries of Object.values(c.profiles)) for (const e of entries) expect(json).not.toContain(e.body.en);
    }
  });

  it('sorts comments by seed plus gut votes', () => {
    const c = CASES[0]!;
    const view = toPublicCase(c, '2026-11-20', { c4: 100 });
    expect(view.comments[0]?.id).toBe('c4');
    expect(view.comments[0]?.votes).toBe(103);
  });
});

describe('validateCase rules', () => {
  it('rule 1: evidence must come before the culprit comment', () => {
    const raw = base();
    raw.profiles['street.watch'][0].time = '18:45';
    expect(validateCase(raw).join()).toContain('must come before');
  });

  it('rule 2: the culprit cannot be a decoy, and honest mistakes need an earlier source', () => {
    const raw = base();
    raw.decoys.push({ commentId: 'c1', reason: 'guess', note: raw.decoys[0].note });
    raw.decoys[0].consistentWith = 's1';
    const errors = validateCase(raw).join();
    expect(errors).toContain('culprit cannot also be a decoy');
    expect(errors).toContain('matches a source posted after it');
  });

  it('rule 3: evidence must be reachable within 1-3 looks', () => {
    const raw = base();
    raw.answer.evidenceIds = ['s9'];
    expect(validateCase(raw).join()).toContain('is not a source');
  });

  it('rule 4: no vote-ranking phrases', () => {
    const raw = base();
    raw.explanation.en = 'The most upvoted comment was the liar.';
    expect(validateCase(raw).join()).toContain('leans on vote ranking');
  });

  it('rule 5: every language is required and length-limited', () => {
    const raw = base();
    delete raw.comments[0].body.ja;
    raw.comments[1].body.zh = 'x'.repeat(281);
    const errors = validateCase(raw).join();
    expect(errors).toContain('missing ja');
    expect(errors).toContain('(zh) is 281 chars');
  });

  it('rule 6: dotted nicknames, no links or banned topics', () => {
    const raw = base();
    raw.comments[0].author = 'streetwatch';
    raw.comments[1].body.en = 'See r/news and https://example.com about the election';
    const errors = validateCase(raw).join();
    expect(errors).toContain('joined by dots');
    expect(errors).toContain('link or u/ r/ reference');
    expect(errors).toContain('banned topic "election"');
  });

  it('rule 7: the top seed-voted comment may be the culprit in at most 1/3 of cases', () => {
    const boosted = CASES.map((c) => ({
      ...c,
      comments: c.comments.map((x) => ({ ...x, seedVotes: x.id === c.answer.commentId ? 999 : x.seedVotes })),
    }));
    expect(validateQueue(boosted).join()).toContain('max 1/3');
  });
});

describe('items', () => {
  it('profile sources unlock only after the profile is opened', () => {
    const c = CASES[0]!;
    const start = reachableItems(c, []);
    expect(start.has('profile:street.watch')).toBe(true);
    expect(start.has('source:s0')).toBe(true);
    expect(start.has('source:s1')).toBe(false);
    expect(reachableItems(c, ['profile:old.timer']).has('source:s1')).toBe(true);
  });

  it('profiles show history from earlier cases, which is never evidence', () => {
    const item = itemContent(CASES[1]!, 'profile:deal.hunter');
    expect(item?.type).toBe('profile');
    if (item?.type !== 'profile') return;
    expect(item.entries[0]?.fromCase).toBeNull();
    expect(item.entries.some((e) => e.fromCase === 1)).toBe(true);
    for (const lang of LANGS) expect(item.bio[lang]).toBeTruthy();
  });
});

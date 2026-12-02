import { reddit, redis } from '@devvit/web/server';
import { GAME_NAME } from '../../shared/api';
import { DEMO_CASE_ID, findCase, type GameCase } from '../game/cases';
import { markDailyPosted, nextDailyCase, registerPost, type PostKind } from '../game/service';
import { toDay } from '../game/streak';

const textFallback = (game: GameCase): string =>
  [
    `**${GAME_NAME} Case #${game.number}: ${game.post.title.en}**`,
    '',
    game.question.en,
    '',
    'Open this post in the Reddit app or on the web to investigate.',
  ].join('\n');

/**
 * Creates the post for a case and pins the post -> case mapping in Redis,
 * so the case never changes for that post. postData only carries what the
 * inline splash needs to render without a request; it never holds answers.
 */
export const createCasePost = async (game: GameCase, kind: PostKind) => {
  const post = await reddit.submitCustomPost({
    title: `${GAME_NAME} #${game.number}: ${game.post.title.en}`,
    entry: 'default',
    postData: { number: game.number, title: game.post.title, difficulty: game.difficulty },
    textFallback: { text: textFallback(game) },
  });
  await registerPost(redis, post.id, { caseId: game.id, day: toDay(post.createdAt), kind });
  return post;
};

export const createDemoPost = async () => {
  const game = findCase(DEMO_CASE_ID);
  if (!game) throw new Error(`Demo case ${DEMO_CASE_ID} is missing`);
  return createCasePost(game, 'demo');
};

/** Publishes the case for today's weekday, or returns null when the queue is empty. */
export const createDailyPost = async () => {
  const game = await nextDailyCase(redis, toDay(new Date()));
  if (!game) return null;
  const post = await createCasePost(game, 'daily');
  await markDailyPosted(redis, game.id, post.id);
  return post;
};

import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

/** Runs at 00:00 UTC every day (see devvit.json). */
scheduler.post('/daily-post', async (c) => {
  try {
    const post = await createDailyPost();
    if (!post) {
      console.warn('Daily post skipped: the case queue is empty.');
      return c.json({ status: 'skipped' }, 200);
    }
    console.info(`Daily post created: ${post.id}`);
    return c.json({ status: 'ok', postId: post.id }, 200);
  } catch (error) {
    console.error('Daily post failed:', error);
    return c.json({ status: 'error' }, 500);
  }
});

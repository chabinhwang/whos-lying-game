import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost, createDemoPost } from '../core/post';

export const menu = new Hono();

const postUrl = (postId: string) =>
  `https://reddit.com/r/${context.subredditName}/comments/${postId}`;

menu.post('/post-daily', async (c) => {
  try {
    const post = await createDailyPost();
    if (!post) {
      return c.json<UiResponse>({ showToast: 'No cases left in the queue.' }, 200);
    }
    return c.json<UiResponse>({ navigateTo: postUrl(post.id) }, 200);
  } catch (error) {
    console.error('Error creating daily post:', error);
    return c.json<UiResponse>({ showToast: 'Failed to create the post.' }, 400);
  }
});

menu.post('/post-demo', async (c) => {
  try {
    const post = await createDemoPost();
    return c.json<UiResponse>({ navigateTo: postUrl(post.id) }, 200);
  } catch (error) {
    console.error('Error creating demo post:', error);
    return c.json<UiResponse>({ showToast: 'Failed to create the post.' }, 400);
  }
});

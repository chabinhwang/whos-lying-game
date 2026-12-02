import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDemoPost } from '../core/post';

export const triggers = new Hono();

/** Installing the app creates the fixed demo post (case #1). */
triggers.post('/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>();
    const post = await createDemoPost();
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Demo post ${post.id} created in ${context.subredditName} (trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error('Error creating demo post on install:', error);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});

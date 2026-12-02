import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { context, createServer, getServerPort, reddit, redis } from '@devvit/web/server';
import { createApi } from './routes/api';
import { menu } from './routes/menu';
import { scheduler } from './routes/scheduler';
import { triggers } from './routes/triggers';

const app = new Hono();
const internal = new Hono();

internal.route('/menu', menu);
internal.route('/scheduler', scheduler);
internal.route('/triggers', triggers);

app.route(
  '/api',
  createApi({
    redis,
    postId: () => context.postId,
    userId: () => context.userId,
    username: async () => (await reddit.getCurrentUsername()) ?? undefined,
    postUrl: (postId) =>
      context.subredditName
        ? `https://www.reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}`
        : null,
    now: () => new Date(),
  })
);
app.route('/internal', internal);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});

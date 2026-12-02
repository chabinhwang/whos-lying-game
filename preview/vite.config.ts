import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { getRequestListener } from '@hono/node-server';
import { Hono } from 'hono';

/**
 * Local preview: serves the real client entries, mounts the real API routes
 * on an in-memory Redis, and wraps everything in a shell that imitates the
 * feed post and the expanded view. Nothing here ships with the app.
 */
const appRoot = path.resolve(import.meta.dirname, '..');
const src = (p: string) => path.join(appRoot, 'src', p);

type PreviewPost = {
  id: string;
  caseId: string;
  number: number;
  title: string;
  titles: Record<string, string>;
  difficulty: string;
  day: string;
  kind: string;
};

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)] as T;

/** One simulated player: a gut vote weighted by votes, a few looks, then an accusation. */
const simulatePlayer = async (m: any, redis: any, postId: string, game: any, userId: string, t0: number) => {
  const weighted = game.comments.flatMap((c: any) => Array(Math.max(1, Math.round(c.seedVotes / 4))).fill(c.id));
  await m.service.castGutVote(redis, postId, userId, pick(weighted), t0);
  const roll = Math.random();
  const opened: string[] = [];
  const open = async (id: string) => {
    try {
      const r = await m.service.look(redis, postId, userId, id, undefined, t0 + 10_000);
      opened.splice(0, opened.length, ...r.opened);
    } catch {
      // unreachable: skip
    }
  };
  const evidence: string = game.answer.evidenceIds[0];
  const evidenceItem = [...m.cases.reachableItems(game, [])].find((id: string) => {
    const content = m.cases.itemContent(game, id);
    return content && m.shared.evidenceFromItems([content]).some((e: any) => e.id === evidence);
  });
  const extras = Math.floor(Math.random() * 3);
  for (let k = 0; k < extras; k++) await open(pick([...m.cases.reachableItems(game, opened)]));
  if (roll < 0.55 && evidenceItem) await open(evidenceItem);
  if (opened.length === 0) await open(pick([...m.cases.reachableItems(game, [])]));
  const items = opened.map((id) => m.cases.itemContent(game, id)).filter(Boolean);
  const entries = m.shared.evidenceFromItems(items).map((e: any) => e.id);
  const solved = roll < 0.55 && entries.includes(evidence);
  const commentId = roll < 0.75 ? game.answer.commentId : pick(game.comments.filter((c: any) => c.id !== game.answer.commentId)).id;
  const evidenceId = solved ? evidence : pick(entries.filter((e: string) => e !== evidence).length ? entries.filter((e: string) => e !== evidence) : entries);
  const pattern = game.difficulty === 'hard' ? (Math.random() < 0.6 ? game.answer.pattern : 'stale-repost') : null;
  const mode = Math.random() < 0.5 ? 'easy' : 'detective';
  await m.service.submit(redis, postId, userId, { mode, commentId, evidenceId, pattern }, t0 + 20_000 + Math.random() * 60_000);
};

const previewApi = (): Plugin => ({
  name: 'whos-lying-preview-api',
  configureServer(server: ViteDevServer) {
    const load = async () => ({
      api: await server.ssrLoadModule(src('server/routes/api.ts')),
      service: await server.ssrLoadModule(src('server/game/service.ts')),
      cases: await server.ssrLoadModule(src('server/game/cases.ts')),
      memory: await server.ssrLoadModule(src('server/game/memoryRedis.ts')),
      streak: await server.ssrLoadModule(src('server/game/streak.ts')),
      shared: await server.ssrLoadModule(src('shared/api.ts')),
    });

    let state: { redis: any; posts: PreviewPost[]; dayOffset: number } | null = null;
    const now = () => new Date(Date.now() + (state?.dayOffset ?? 0) * 86_400_000);

    const addPost = async (m: Awaited<ReturnType<typeof load>>, game: any, kind: string) => {
      if (!state) return null;
      const id = kind === 'demo' ? 't3_demo' : `t3_daily${game.number}_${state.posts.length}`;
      const day = m.streak.toDay(now());
      await m.service.registerPost(state.redis, id, { caseId: game.id, day, kind });
      if (kind === 'daily') await m.service.markDailyPosted(state.redis, game.id, id);
      const post = {
        id,
        caseId: game.id,
        number: game.number,
        title: game.post.title.en,
        titles: game.post.title,
        difficulty: game.difficulty,
        day,
        kind,
      };
      state.posts.push(post);
      return post;
    };

    const reset = async () => {
      const m = await load();
      state = { redis: new m.memory.MemoryRedis(), posts: [], dayOffset: 0 };
      await addPost(m, m.cases.findCase(m.cases.DEMO_CASE_ID), 'demo');
    };

    const cookies = (req: IncomingMessage) =>
      Object.fromEntries(
        (req.headers.cookie ?? '')
          .split(';')
          .map((c) => c.trim().split('='))
          .filter((kv) => kv.length === 2)
      );

    const readBody = async (req: IncomingMessage): Promise<any> => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      try {
        return JSON.parse(Buffer.concat(chunks).toString() || '{}');
      } catch {
        return {};
      }
    };

    const send = (res: ServerResponse, body: unknown, status = 200) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };

    server.middlewares.use(async (req, res, next) => {
      const url = req.url ?? '/';
      try {
        if (!state) await reset();
        if (url === '/' || url.startsWith('/?')) {
          const html = await readFile(path.join(appRoot, 'preview/shell.html'), 'utf8');
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml(url, html));
          return;
        }

        if (url.startsWith('/api/')) {
          const m = await load();
          const c = cookies(req);
          const user: string | undefined = c.wl_user || undefined;
          const app = new Hono().route(
            '/api',
            m.api.createApi({
              redis: state!.redis,
              postId: () => c.wl_post || 't3_demo',
              userId: () => (user ? `t2_${user}` : undefined),
              username: async () => user,
              postUrl: (postId: string) => `/?post=${postId}`,
              now,
            })
          );
          await new Promise((r) => setTimeout(r, 120)); // a little network latency
          await getRequestListener(app.fetch)(req, res);
          return;
        }

        if (url.startsWith('/__preview/')) {
          const m = await load();
          const action = url.slice('/__preview/'.length).split('?')[0];
          const body = req.method === 'POST' ? await readBody(req) : {};
          if (action === 'reset') await reset();
          if (action === 'next-day') {
            state!.dayOffset += 1;
            const game = await m.service.nextDailyCase(state!.redis, m.streak.toDay(now()));
            if (game) await addPost(m, game, 'daily');
          }
          if (action === 'seed') {
            const postId = cookies(req).wl_post || 't3_demo';
            const { game } = await m.service.loadPost(state!.redis, postId);
            const n = Math.min(200, Number(body.count) || 25);
            const seq = Date.now() % 100000;
            const t0 = now().getTime();
            for (let i = 0; i < n; i++) {
              await simulatePlayer(m, state!.redis, postId, game, `t2_bot${seq}_${i}`, t0);
            }
          }
          send(res, {
            posts: state!.posts,
            today: m.streak.toDay(now()),
            dayOffset: state!.dayOffset,
            remaining: m.cases.CASES.length - Object.keys(await state!.redis.hGetAll('daily:used')).length,
          });
          return;
        }
      } catch (error) {
        console.error('[preview]', error);
        send(res, { error: String(error) }, 500);
        return;
      }
      next();
    });
  },
});

export default defineConfig({
  root: src('client'),
  publicDir: false,
  plugins: [react(), tailwind(), previewApi()],
  resolve: {
    alias: [
      { find: '@devvit/web/client', replacement: path.join(appRoot, 'preview/devvit-client-mock.ts') },
    ],
  },
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
});

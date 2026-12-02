/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Serves the Vercel functions in `api/` from `npm run dev`, so the AI review works locally.
 * Server-only keys (ANTHROPIC_API_KEY) come from .env.local into the dev server's process.env;
 * only VITE_-prefixed keys ever reach the browser bundle.
 */
function vercelApi(): Plugin {
  const routes: Record<string, string> = { '/api/review': '/api/review.ts' };
  return {
    name: 'edgebro-vercel-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const [k, v] of Object.entries(env)) process.env[k] ??= v;

      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        const file = routes[path];
        if (!file) return next();
        void (async () => {
          try {
            const mod = (await server.ssrLoadModule(file)) as Record<
              string,
              ((r: Request) => Promise<Response>) | undefined
            >;
            const handler = mod[req.method ?? 'GET'];
            if (!handler) {
              res.statusCode = 405;
              res.end();
              return;
            }
            const response = await handler(await toRequest(req));
            res.statusCode = response.status;
            response.headers.forEach((v, k) => res.setHeader(k, v));
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch (e) {
            server.config.logger.error(String(e instanceof Error ? (e.stack ?? e) : e));
            res.statusCode = 500;
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ error: (e as Error).message }));
          }
        })();
      });
    },
  };
}

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === 'string') headers.set(k, v);
    else if (Array.isArray(v)) headers.set(k, v.join(', '));
  }
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  return new Request(`http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
  });
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), vercelApi()],
  // The main chunk is mostly React + supabase-js + router, which every page needs; pages are split.
  build: { chunkSizeWarningLimit: 700 },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: false,
    exclude: ['node_modules/**', 'e2e/**'],
  },
});

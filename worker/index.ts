import { httpServerHandler } from 'cloudflare:node';
import { createApp } from '../server';

const app = await createApp({ mode: 'worker' });
app.listen(3000);

const handler = httpServerHandler({ port: 3000 }) as {
  fetch: (request: Request, env?: Record<string, unknown>, ctx?: unknown) => Promise<Response> | Response;
};

export default {
  fetch(request: Request, env?: Record<string, unknown>, ctx?: unknown) {
    if (env && typeof env === 'object') {
      (globalThis as { __MUSICKK_WORKER_ENV__?: Record<string, unknown> }).__MUSICKK_WORKER_ENV__ = env;
    }
    return handler.fetch(request, env, ctx);
  },
};

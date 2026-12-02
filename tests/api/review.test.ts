// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST } from '../../api/review.js';

const post = (body: string, auth?: string) =>
  POST(
    new Request('http://localhost/api/review', {
      method: 'POST',
      headers: auth ? { authorization: auth } : {},
      body,
    }),
  );

describe('/api/review', () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'anon';
    process.env.ANTHROPIC_API_KEY = 'test';
  });
  afterEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  it('explains when the Anthropic key is missing', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const r = await post('{}', 'Bearer t');
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({
      error:
        'AI review is not set up: add ANTHROPIC_API_KEY to Vercel (or .env.local when running locally).',
    });
  });

  it('needs a signed-in user and a JSON body', async () => {
    expect((await post('{}')).status).toBe(401);
    expect((await post('nope', 'Bearer t')).status).toBe(400);
  });
});

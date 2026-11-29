// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET, POST } from '../../api/mt5/ingest.js';

const post = (body: string, auth?: string) =>
  POST(
    new Request('http://localhost/api/mt5/ingest', {
      method: 'POST',
      headers: auth ? { authorization: auth } : {},
      body,
    }),
  );

describe('/api/mt5/ingest', () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SECRET_KEY = 'test';
  });
  afterEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
  });

  it('answers a health check', async () => {
    expect((await GET()).status).toBe(200);
  });

  it('refuses requests without a token or with a bad body before touching the database', async () => {
    expect((await post('{"events":[]}')).status).toBe(401);
    expect((await post('nope', 'Bearer t')).status).toBe(400);
    const bad = await post('{"events":"x"}', 'Bearer t');
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'Body needs an "events" array.' });
  });

  it('reports missing server configuration', async () => {
    delete process.env.SUPABASE_SECRET_KEY;
    expect((await post('{"events":[]}', 'Bearer t')).status).toBe(500);
  });
});

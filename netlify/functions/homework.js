import { getStore } from '@netlify/blobs';

const STORE_NAME = 'maths-hub-data';
const KEY = 'homework';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'admin123';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
}

export default async (req) => {
  const store = getStore(STORE_NAME);
  if (req.method === 'GET') {
    const list = (await store.get(KEY, { type: 'json' })) || [];
    // Students only receive teacher-verified homework
    const verified = list.filter((x) => x.verified !== false);
    return json({ ok: true, homework: verified });
  }

  if (req.method === 'POST') {
    const pass = req.headers.get('x-admin-pass') || '';
    if (pass !== ADMIN_PASS) {
      return json({ ok: false, error: 'Unauthorized: Invalid admin password' }, 401);
    }
    try {
      const item = await req.json();
      if (!item || !item.body) return json({ ok: false, error: 'Homework body required' }, 400);
      const list = (await store.get(KEY, { type: 'json' })) || [];
      const entry = {
        id: Date.now().toString(),
        cls: String(item.cls || '10'),
        title: String(item.title || 'Daily Homework').slice(0, 120),
        body: String(item.body).slice(0, 4000),
        date: String(item.date || new Date().toISOString().slice(0, 10)),
        verified: true,
        source: String(item.source || 'admin'),
        verifiedAt: new Date().toISOString()
      };
      list.unshift(entry);
      const trimmed = list.slice(0, 100);
      await store.setJSON(KEY, trimmed);
      return json({ ok: true, homework: trimmed, item: entry }, 201);
    } catch (err) {
      return json({ ok: false, error: err.message }, 500);
    }
  }

  if (req.method === 'DELETE') {
    const pass = req.headers.get('x-admin-pass') || '';
    if (pass !== ADMIN_PASS) return json({ ok: false, error: 'Unauthorized' }, 401);
    const url = new URL(req.url);
    const id = url.searchParams.get('id');
    const list = (await store.get(KEY, { type: 'json' })) || [];
    const next = list.filter((x) => String(x.id) !== String(id));
    await store.setJSON(KEY, next);
    return json({ ok: true, homework: next });
  }

  return json({ ok: false, error: 'Method not allowed' }, 405);
};

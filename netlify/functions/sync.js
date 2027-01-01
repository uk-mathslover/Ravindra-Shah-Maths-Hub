import { getStore } from '@netlify/blobs';

const STORE_NAME = 'maths-hub-data';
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
  const url = new URL(req.url);
  const type = url.searchParams.get('type') || 'all';

  if (req.method === 'GET') {
    const homework = ((await store.get('homework', { type: 'json' })) || []).filter((x) => x.verified !== false);
    const notices = (await store.get('notices', { type: 'json' })) || [];
    const doubts = (await store.get('doubts', { type: 'json' })) || [];
    const teacherMsg = (await store.get('teacherMsg', { type: 'text' })) || '';
    const examDate = (await store.get('examDate', { type: 'text' })) || '';
    const liveClass = (await store.get('liveClass', { type: 'json' })) || null;
    return json({ ok: true, homework, notices, doubts, teacherMsg, examDate, liveClass });
  }

  if (req.method === 'POST') {
    const payload = await req.json().catch(() => ({}));

    if (type === 'doubt') {
      if (!payload.txt) return json({ ok: false, error: 'Question required' }, 400);
      const list = (await store.get('doubts', { type: 'json' })) || [];
      list.unshift({
        id: Date.now().toString(),
        name: String(payload.name || 'Student').slice(0, 60),
        txt: String(payload.txt).slice(0, 1000),
        d: String(payload.d || new Date().toLocaleDateString('hi-IN'))
      });
      await store.setJSON('doubts', list.slice(0, 100));
      return json({ ok: true, doubts: list.slice(0, 100) }, 201);
    }

    const pass = req.headers.get('x-admin-pass') || '';
    if (pass !== ADMIN_PASS) return json({ ok: false, error: 'Unauthorized' }, 401);

    if (type === 'notice') {
      if (!payload.t) return json({ ok: false, error: 'Notice text required' }, 400);
      const list = (await store.get('notices', { type: 'json' })) || [];
      list.unshift({
        id: Date.now().toString(),
        t: String(payload.t).slice(0, 1000),
        d: String(payload.d || new Date().toISOString().slice(0, 10))
      });
      await store.setJSON('notices', list.slice(0, 60));
      return json({ ok: true, notices: list.slice(0, 60) }, 201);
    }

    if (type === 'teacherMsg') {
      await store.set('teacherMsg', String(payload.msg || '').slice(0, 400));
      return json({ ok: true, teacherMsg: String(payload.msg || '').slice(0, 400) });
    }

    if (type === 'examDate') {
      await store.set('examDate', String(payload.date || '').slice(0, 20));
      return json({ ok: true, examDate: String(payload.date || '').slice(0, 20) });
    }

    if (type === 'liveClass') {
      const lc = {
        cls: String(payload.cls || 'Both'),
        topic: String(payload.topic || 'Live Maths Class').slice(0, 160),
        time: String(payload.time || '').slice(0, 60),
        link: String(payload.link || '').slice(0, 400),
        active: Boolean(payload.active)
      };
      await store.setJSON('liveClass', lc);
      return json({ ok: true, liveClass: lc });
    }

    return json({ ok: false, error: 'Unknown type' }, 400);
  }

  return json({ ok: false, error: 'Method not allowed' }, 405);
};

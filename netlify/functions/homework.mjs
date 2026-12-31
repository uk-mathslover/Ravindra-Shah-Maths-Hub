import { getStore } from '@netlify/blobs';

const STORE_NAME = 'rsmh-data';
const HW_KEY = 'homework-list';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function isAdmin(req, bodyPassword = '') {
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected) return false;
  const headerPass = req.headers.get('x-admin-password') || '';
  return (headerPass && headerPass === expected) || (bodyPassword && bodyPassword === expected);
}

export default async (req) => {
  const store = getStore(STORE_NAME);

  if (req.method === 'GET') {
    const homework = (await store.get(HW_KEY, { type: 'json' })) || [];
    return json({ homework });
  }

  if (req.method === 'POST') {
    let body = {};
    try {
      body = await req.json();
    } catch {
      return json({ error: 'अमान्य JSON अनुरोध' }, 400);
    }

    if (body.action === 'auth') {
      if (!process.env.ADMIN_PASSWORD) {
        return json({ error: 'सर्वर पर ADMIN_PASSWORD सेट नहीं है' }, 500);
      }
      if (!isAdmin(req, body.password)) {
        return json({ error: 'गलत पासवर्ड' }, 401);
      }
      return json({ ok: true });
    }

    if (body.action === 'add') {
      if (!isAdmin(req)) {
        return json({ error: 'अनधिकृत पहुँच (Admin लॉगिन करें)' }, 401);
      }
      const item = body.homework;
      if (!item || !item.date || !item.chapter || !item.task) {
        return json({ error: 'सभी ज़रूरी फील्ड भरें' }, 400);
      }
      const current = (await store.get(HW_KEY, { type: 'json' })) || [];
      const updated = [item, ...current];
      await store.setJSON(HW_KEY, updated);
      return json({ ok: true, homework: updated });
    }

    return json({ error: 'अज्ञात action' }, 400);
  }

  return json({ error: 'Method not allowed' }, 405);
};

import { getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';

const STORE_NAME = 'maths-hub-data';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'admin123';

function hashPin(phone, pin) {
  return createHash('sha256').update(`${phone}:${pin}:rs-maths-hub`).digest('hex');
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
}

function safeStudent(s) {
  const { pinHash, ...rest } = s;
  return rest;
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
    // Only return students list when valid admin password header is supplied
    const pass = req.headers.get('x-admin-pass') || '';
    const rawStudents = (await store.get('students', { type: 'json' })) || [];
    const students = pass === ADMIN_PASS ? rawStudents.map(safeStudent) : [];
    return json({ ok: true, homework, notices, doubts, students, teacherMsg, examDate, liveClass });
  }

  if (req.method === 'POST') {
    const payload = await req.json().catch(() => ({}));

    // 1. Student Registration (starts as pending approval)
    if (type === 'register') {
      const name = String(payload.name || '').trim().slice(0, 60);
      const phone = String(payload.phone || '').replace(/\D/g, '');
      const cls = String(payload.cls || '10').slice(0, 10);
      const roll = String(payload.roll || '').trim().slice(0, 30);
      const pin = String(payload.pin || '').trim();
      if (!name) return json({ ok: false, error: 'नाम आवश्यक है।' }, 400);
      if (phone.length < 10) return json({ ok: false, error: 'सही 10 अंकों का फोन नंबर दर्ज करें।' }, 400);
      if (!/^\d{6}$/.test(pin)) return json({ ok: false, error: '6 अंकों का PIN अनिवार्य है।' }, 400);

      const list = (await store.get('students', { type: 'json' })) || [];
      if (list.some((s) => s.phone === phone)) {
        return json({ ok: false, error: 'यह फोन नंबर पहले से पंजीकृत है। कृपया लॉगिन करें।' }, 409);
      }
      const record = {
        id: Date.now().toString(),
        name,
        phone,
        cls,
        roll,
        pinHash: hashPin(phone, pin),
        status: 'pending',
        points: 0,
        done: 0,
        streak: 1,
        personalInbox: [],
        createdAt: new Date().toISOString(),
        lastActive: new Date().toISOString()
      };
      list.unshift(record);
      await store.setJSON('students', list.slice(0, 400));
      return json({ ok: true, status: 'pending', student: safeStudent(record) }, 201);
    }

    // 2. Student Login (requires phone + 6-digit PIN + admin approval)
    if (type === 'studentLogin') {
      const phone = String(payload.phone || '').replace(/\D/g, '');
      const pin = String(payload.pin || '').trim();
      if (phone.length < 10 || !/^\d{6}$/.test(pin)) {
        return json({ ok: false, error: 'सही फोन नंबर और 6 अंकों का PIN दर्ज करें।' }, 400);
      }
      const list = (await store.get('students', { type: 'json' })) || [];
      const stu = list.find((s) => s.phone === phone);
      if (!stu) return json({ ok: false, error: 'यह फोन नंबर पंजीकृत नहीं है। पहले पंजीकरण (Register) करें।' }, 404);
      if (stu.pinHash !== hashPin(phone, pin)) {
        return json({ ok: false, error: 'गलत PIN! कृपया सही 6 अंकों का PIN दर्ज करें।' }, 401);
      }
      if (stu.status !== 'approved') {
        return json({ ok: false, pending: true, error: 'आपका खाता अभी Admin Approval की प्रतीक्षा में है। कृपया शिक्षक से स्वीकृति लें।' }, 403);
      }
      stu.lastActive = new Date().toISOString();
      await store.setJSON('students', list);
      const homework = ((await store.get('homework', { type: 'json' })) || []).filter(
        (h) => h.verified !== false && String(h.cls) === String(stu.cls)
      );
      const doubts = ((await store.get('doubts', { type: 'json' })) || []).filter(
        (d) => d.phone === stu.phone
      );
      return json({ ok: true, student: safeStudent(stu), personalHomework: homework, myDoubts: doubts });
    }

    // 3. Doubt submission (public or attached to student phone)
    if (type === 'doubt') {
      if (!payload.txt) return json({ ok: false, error: 'Question required' }, 400);
      const list = (await store.get('doubts', { type: 'json' })) || [];
      list.unshift({
        id: Date.now().toString(),
        name: String(payload.name || 'Student').slice(0, 60),
        phone: String(payload.phone || '').replace(/\D/g, ''),
        txt: String(payload.txt).slice(0, 1000),
        d: String(payload.d || new Date().toLocaleDateString('hi-IN')),
        reply: ''
      });
      await store.setJSON('doubts', list.slice(0, 150));
      return json({ ok: true, doubts: list.slice(0, 150) }, 201);
    }

    // ---------- ADMIN PROTECTED ACTIONS ----------
    const pass = req.headers.get('x-admin-pass') || '';
    if (pass !== ADMIN_PASS) return json({ ok: false, error: 'Unauthorized' }, 401);

    if (type === 'approveStudent') {
      const phone = String(payload.phone || '').replace(/\D/g, '');
      const status = payload.status === 'blocked' ? 'blocked' : 'approved';
      const list = (await store.get('students', { type: 'json' })) || [];
      const stu = list.find((s) => s.phone === phone);
      if (!stu) return json({ ok: false, error: 'Student not found' }, 404);
      stu.status = status;
      await store.setJSON('students', list);
      return json({ ok: true, students: list.map(safeStudent) });
    }

    if (type === 'sendPersonal') {
      const phone = String(payload.phone || '').replace(/\D/g, '');
      const title = String(payload.title || 'शिक्षक का व्यक्तिगत संदेश').slice(0, 120);
      const body = String(payload.body || '').trim().slice(0, 2000);
      if (!phone || !body) return json({ ok: false, error: 'Phone and message required' }, 400);
      const list = (await store.get('students', { type: 'json' })) || [];
      const stu = list.find((s) => s.phone === phone);
      if (!stu) return json({ ok: false, error: 'Student not found' }, 404);
      if (!Array.isArray(stu.personalInbox)) stu.personalInbox = [];
      stu.personalInbox.unshift({
        id: Date.now().toString(),
        title,
        body,
        date: new Date().toLocaleDateString('hi-IN')
      });
      await store.setJSON('students', list);
      return json({ ok: true, students: list.map(safeStudent) });
    }

    if (type === 'doubtReply') {
      const id = String(payload.id || '');
      const reply = String(payload.reply || '').trim().slice(0, 1200);
      if (!id || !reply) return json({ ok: false, error: 'Doubt id and reply required' }, 400);
      const list = (await store.get('doubts', { type: 'json' })) || [];
      const found = list.find((x) => String(x.id) === id);
      if (!found) return json({ ok: false, error: 'Doubt not found' }, 404);
      found.reply = reply;
      found.repliedAt = new Date().toLocaleDateString('hi-IN');
      await store.setJSON('doubts', list);
      return json({ ok: true, doubts: list });
    }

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

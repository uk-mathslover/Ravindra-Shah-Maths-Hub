import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

const STORE_NAME = 'rsmh-data';
const HW_KEY = 'homework-list';
const STUDENTS_KEY = 'students-list';
const SUBMISSIONS_KEY = 'submissions-list';
const SCHOOL_NAME = 'रा0उ0मा0वि0 बधाण गांव (GHSS Badhan Gaon)';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function getSecret() {
  return process.env.SESSION_SECRET || '';
}

function hashPin(pin) {
  return crypto.createHash('sha256').update(`${pin}:${getSecret()}`).digest('hex');
}

function signToken(payload) {
  const secret = getSecret();
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  const secret = getSecret();
  if (!secret || !token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function isAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD || '';
  const headerPass = req.headers.get('x-admin-password') || '';
  return Boolean(expected && headerPass === expected);
}

function getStudentFromReq(req) {
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  return verifyToken(auth.slice(7));
}

export default async (req) => {
  const store = getStore(STORE_NAME);

  if (req.method === 'GET') {
    const payload = getStudentFromReq(req);
    if (!payload) return json({ error: 'कृपया दोबारा लॉगिन करें' }, 401);

    const students = (await store.get(STUDENTS_KEY, { type: 'json' })) || [];
    const student = students.find(s => s.id === payload.id && s.status === 'approved');
    if (!student) return json({ error: 'खाता सक्रिय नहीं है' }, 401);

    const allHW = (await store.get(HW_KEY, { type: 'json' })) || [];
    const allSubs = (await store.get(SUBMISSIONS_KEY, { type: 'json' })) || [];

    return json({
      student: { id: student.id, name: student.name, class: student.class, school: SCHOOL_NAME },
      homework: allHW.filter(h => h.class === student.class),
      submissions: allSubs.filter(s => s.studentId === student.id)
    });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  let body = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: 'अमान्य JSON अनुरोध' }, 400);
  }

  const action = body.action;

  if (action === 'student-register') {
    const name = String(body.name || '').trim();
    const mobile = String(body.mobile || '').trim();
    const pin = String(body.pin || '').trim();
    const cls = String(body.class || '').trim();

    if (name.length < 3 || !/^[6-9]\d{9}$/.test(mobile) || !/^\d{6}$/.test(pin) || !['कक्षा 9', 'कक्षा 10'].includes(cls)) {
      return json({ error: 'सही नाम, 10 अंकों का मोबाइल नंबर, कक्षा और 6 अंकों का PIN भरें' }, 400);
    }

    const students = (await store.get(STUDENTS_KEY, { type: 'json' })) || [];
    if (students.some(s => s.mobile === mobile)) {
      return json({ error: 'यह मोबाइल नंबर पहले से पंजीकृत है' }, 409);
    }

    const newStudent = {
      id: 'stu_' + Date.now(),
      name,
      mobile,
      class: cls,
      pinHash: hashPin(pin),
      status: 'pending',
      createdAt: new Date().toLocaleString('hi-IN')
    };

    students.unshift(newStudent);
    await store.setJSON(STUDENTS_KEY, students);
    return json({ ok: true, message: 'पंजीकरण भेज दिया गया। शिक्षक की स्वीकृति के बाद लॉगिन कर सकेंगे।' });
  }

  if (action === 'student-login') {
    if (!getSecret()) return json({ error: 'सर्वर पर SESSION_SECRET सेट नहीं है' }, 500);

    const mobile = String(body.mobile || '').trim();
    const pin = String(body.pin || '').trim();
    const students = (await store.get(STUDENTS_KEY, { type: 'json' })) || [];
    const student = students.find(s => s.mobile === mobile && s.pinHash === hashPin(pin));

    if (!student) return json({ error: 'गलत मोबाइल नंबर या PIN' }, 401);
    if (student.status !== 'approved') return json({ error: 'आपका खाता अभी शिक्षक की स्वीकृति के लिए लंबित (pending) है' }, 403);

    const token = signToken({ id: student.id, class: student.class });
    const allHW = (await store.get(HW_KEY, { type: 'json' })) || [];
    const allSubs = (await store.get(SUBMISSIONS_KEY, { type: 'json' })) || [];

    return json({
      token,
      student: { id: student.id, name: student.name, class: student.class, school: SCHOOL_NAME },
      homework: allHW.filter(h => h.class === student.class),
      submissions: allSubs.filter(s => s.studentId === student.id)
    });
  }

  if (action === 'student-submit') {
    const payload = getStudentFromReq(req);
    if (!payload) return json({ error: 'कृपया दोबारा लॉगिन करें' }, 401);

    const students = (await store.get(STUDENTS_KEY, { type: 'json' })) || [];
    const student = students.find(s => s.id === payload.id && s.status === 'approved');
    if (!student) return json({ error: 'खाता सक्रिय नहीं है' }, 401);

    const homeworkId = String(body.homeworkId || '');
    const answer = String(body.answer || '').trim();
    if (!answer) return json({ error: 'उत्तर खाली नहीं हो सकता' }, 400);

    const allHW = (await store.get(HW_KEY, { type: 'json' })) || [];
    const hw = allHW.find(h => String(h.id) === homeworkId);

    const subs = (await store.get(SUBMISSIONS_KEY, { type: 'json' })) || [];
    subs.unshift({
      id: 'sub_' + Date.now(),
      studentId: student.id,
      studentName: student.name,
      class: student.class,
      homeworkId,
      chapter: hw ? hw.chapter : 'होमवर्क',
      answer,
      createdAt: new Date().toLocaleString('hi-IN')
    });

    await store.setJSON(SUBMISSIONS_KEY, subs);
    return json({ ok: true });
  }

  if (action === 'admin-students') {
    if (!isAdmin(req)) return json({ error: 'अनधिकृत पहुँच' }, 401);
    const students = (await store.get(STUDENTS_KEY, { type: 'json' })) || [];
    const safeList = students.map(({ pinHash, ...rest }) => rest);
    return json({ students: safeList });
  }

  if (action === 'admin-approve') {
    if (!isAdmin(req)) return json({ error: 'अनधिकृत पहुँच' }, 401);
    const students = (await store.get(STUDENTS_KEY, { type: 'json' })) || [];
    const target = students.find(s => s.id === body.studentId);
    if (!target) return json({ error: 'विद्यार्थी नहीं मिला' }, 404);
    target.status = 'approved';
    await store.setJSON(STUDENTS_KEY, students);
    return json({ ok: true });
  }

  if (action === 'admin-submissions') {
    if (!isAdmin(req)) return json({ error: 'अनधिकृत पहुँच' }, 401);
    const submissions = (await store.get(SUBMISSIONS_KEY, { type: 'json' })) || [];
    return json({ submissions });
  }

  if (action === 'ai-generate') {
    if (!isAdmin(req)) return json({ error: 'अनधिकृत पहुँच' }, 401);
    const apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey) return json({ error: 'Netlify में GEMINI_API_KEY सेट नहीं है' }, 500);

    const cls = String(body.class || 'कक्षा 10');
    const chapter = String(body.chapter || '').trim();
    const count = Math.min(Math.max(Number(body.count) || 5, 1), 15);
    if (!chapter) return json({ error: 'अध्याय का नाम लिखें' }, 400);

    const prompt = `NCERT ${cls} गणित के अध्याय "${chapter}" पर हिंदी में ${count} अभ्यास प्रश्न बनाइए। प्रश्न सरल, स्पष्ट और विद्यार्थियों के लिए उपयोगी हों। अंत में संक्षिप्त उत्तरमाला न दें, केवल प्रश्न लिखें।`;

    const aiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });

    if (!aiRes.ok) {
      return json({ error: 'AI से उत्तर नहीं मिल पाया (API key या quota जाँचें)' }, 502);
    }

    const aiData = await aiRes.json();
    const text = aiData?.candidates?.[0]?.content?.parts?.[0]?.text || 'कोई उत्तर प्राप्त नहीं हुआ।';
    return json({ text });
  }

  return json({ error: 'अज्ञात action' }, 400);
};

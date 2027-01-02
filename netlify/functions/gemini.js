const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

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
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);

  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    return json({ ok: false, fallback: true, error: 'GEMINI_API_KEY not configured on Netlify' }, 503);
  }

  try {
    const body = await req.json();
    const mode = body.mode || 'tutor';
    const lang = body.lang === 'en' ? 'English' : 'simple Hindi (Devanagari, easy for Class 9-10 students)';
    const parts = [];

    if (mode === 'homework') {
      const cls = String(body.cls || '10');
      const topic = String(body.topic || 'Mixed NCERT revision');
      const prompt = `You are a Mathematics teacher at GHSS Badhan Gaon (Uttarakhand Board / NCERT). Create exactly 3 fresh, accurate Class ${cls} Maths daily homework questions on "${topic}". Provide each question in Hindi first, then English in parentheses on the next line. Keep them clear, printable, and appropriate for school homework. Do not include answers.`;
      parts.push({ text: prompt });
    } else {
      const q = String(body.question || '').trim();
      if (!q && !body.imageBase64) return json({ ok: false, error: 'Question or image required' }, 400);
      const sysPrompt = `You are Ravindra Shah Maths Hub AI Tutor ("Explain Like My Teacher") for Class 9 and 10 NCERT/UBSE students. Answer in ${lang}. Structure strictly as:
1. प्रश्न में क्या पूछा गया है? (What is asked)
2. कौन-सा सूत्र लगेगा? (Formula used)
3. चरणबद्ध हल (Step-by-step solution)
4. उत्तर की जाँच (Final answer check / verification)
Question: ${q || 'Solve the attached maths question photo.'}`;
      parts.push({ text: sysPrompt });
      if (body.imageBase64 && body.mimeType) {
        parts.push({
          inline_data: {
            mime_type: String(body.mimeType),
            data: String(body.imageBase64)
          }
        });
      }
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const apiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 1024 }
      })
    });

    if (!apiRes.ok) {
      const errTxt = await apiRes.text();
      return json({ ok: false, fallback: true, error: 'Gemini API error: ' + errTxt.slice(0, 200) }, 502);
    }

    const data = await apiRes.json();
    const answer = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim();
    if (!answer) return json({ ok: false, fallback: true, error: 'Empty response from Gemini' }, 502);

    return json({ ok: true, mode, answer, model: MODEL });
  } catch (err) {
    return json({ ok: false, fallback: true, error: err.message }, 500);
  }
};

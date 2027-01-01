Ravindra Shah Maths Hub — Complete Netlify + Gemini AI Setup
============================================================

Is ZIP folder me aapki poori website + LIVE Backend + Gemini AI Proxy + Online Live Class ready hai:
  - index.html (4 school photos embedded, 100% Hindi/English, 2 logins: Student + Admin)
  - netlify.toml
  - package.json
  - netlify/functions/homework.js  (Teacher-verified Daily Homework live sync)
  - netlify/functions/sync.js      (Notices, Teacher Message, Doubts, Exam Date, Live Class)
  - netlify/functions/gemini.js    (Secure Gemini AI Tutor + Fresh Homework Drafts)

DEPLOY STEPS:
1. Is ZIP ko unzip karein (purani manifest.json, sw.js aur icons/ bhi isi folder me rakhein).
2. GitHub repo me upload karke apni Netlify site se connect/deploy karein.
3. Netlify Dashboard -> Site settings -> Environment variables me 2 variables add karein:
     ADMIN_PASSWORD  =  (aapka secret Admin password, default: admin123)
     GEMINI_API_KEY  =  (aapki Google AI Studio / Gemini API key)
   Save karke site ko redeploy kar dein.

NOTES:
- GEMINI_API_KEY kabhi bhi HTML me na lagayein — Netlify Function use safe rakhta hai.
- Agar GEMINI_API_KEY abhi set na ho to bhi AI Tutor offline mode me smoothly chalega.
- Admin Panel me "Live Online Class" card se Google Meet / Zoom / Jitsi link publish karein;
  students ko Home page par turant "🎥 Join Live Class" button dikhega!

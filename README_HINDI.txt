RAVINDRA SHAH MATHS HUB — COMPLETE PROJECT
स्कूल: रा0उ0मा0वि0 बधाण गांव (GHSS Badhan Gaon)
कक्षाएँ: 9 और 10

इस पैकेज में:
1. Maths Hub वेबसाइट (fixed index.html)
2. विद्यार्थी पंजीकरण और मोबाइल + 6 अंकों का PIN लॉगिन
3. शिक्षक की स्वीकृति के बाद विद्यार्थी खाता सक्रिय
4. विद्यार्थी को अपनी कक्षा का ऑनलाइन होमवर्क दिखेगा
5. विद्यार्थी उत्तर जमा कर सकता है
6. शिक्षक पैनल में पंजीकृत विद्यार्थियों की सूची और approval
7. Gemini API से शिक्षक के लिए AI homework draft (स्वतः प्रकाशित नहीं)
8. PWA manifest, service worker (safe caching) और app icons — मोबाइल पर install किया जा सकता है
9. Netlify Blobs में ऑनलाइन डेटा (netlify/functions/homework.mjs और portal.mjs)

NETLIFY ENVIRONMENT VARIABLES (Site configuration > Environment variables):
ADMIN_PASSWORD = शिक्षक के लिए नया, मजबूत और गोपनीय पासवर्ड
SESSION_SECRET = कम से कम 32 random अक्षरों/अंकों का secret
GEMINI_API_KEY = वैकल्पिक; AI homework draft के लिए Gemini API key

ADMIN_PASSWORD और SESSION_SECRET किसी विद्यार्थी या सार्वजनिक HTML/JavaScript में न डालें। इन्हें केवल Netlify environment variables में रखें।

DEPLOYMENT:
1. ZIP extract करें।
2. पूरे folder की सामग्री GitHub repository के root में upload/replace करें।
3. GitHub commit करें।
4. Netlify में उसी GitHub repository को connect करें; Build command खाली रखें, Publish directory '.' रहे।
5. ऊपर दिए तीन environment variables जोड़ें। SESSION_SECRET अलग और लंबा रखें।
6. Netlify में redeploy करें।
7. वेबसाइट पर Admin login करके पहले विद्यार्थी registration को approve करें।
8. किसी दूसरे मोबाइल/ब्राउज़र से विद्यार्थी registration और login जाँचें।

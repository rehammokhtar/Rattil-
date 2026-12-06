/* رتّل: العمل بدون إنترنت */
const VERSION = "rattil-v39";
const CORE = ["./", "index.html", "app.js", "tajweed.js", "engine/tilawa.bundle.mjs", "data/quran-ar.json", "data/meta.json", "data/kids.json", "data/huruf.json", "data/kidsenc.json", "data/kidsvid.json", "data/kidsmedia.json", "data/tfa.json", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/qr.svg", "privacy.html"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k.startsWith("rattil-")).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const isCode = url => /\/(index\.html|app\.js|tajweed\.js)$|\/$/.test(url.pathname);
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // تلاوة الشيخ: تُحفظ كل آية بعد أول سماع
  if (url.hostname === "everyayah.com") {
    e.respondWith(caches.open("rattil-audio").then(async c => {
      const key = url.href, hit = await c.match(key);
      if (hit) return hit;
      const res = await fetch(req.url, { mode: "no-cors" });
      try { await c.put(key, res.clone()); } catch {}
      return res;
    }).catch(() => fetch(req)));
    return;
  }
  const sameOrigin = url.origin === self.location.origin;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !fonts) return;
  // صفحات الكود: الشبكة أولًا (لتصل التحديثات)، ثم المخزّن
  if (sameOrigin && isCode(url)) {
    e.respondWith(fetch(req, { cache: "no-cache" }).then(res => { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); return res; }).catch(() => caches.match(req).then(r => r || caches.match("index.html"))));
    return;
  }
  // البيانات والمحرّك والخطوط: المخزّن أولًا
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok || res.type === "opaque") { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
    return res;
  })));
});

/* Zhapto service worker: receives shared screenshots (Android share sheet) and keeps the scanner working offline.
   Screenshots go into this browser's cache only, so the scan page can read them; they are never uploaded. */
const SHELL = "zx-shell-v1";
const OCR = "zx-ocr-v1";
const SHARE = "zx-share";

self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/scan/"]).catch(() => {}))); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, OCR, SHARE].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === "POST" && url.pathname.replace(/\/$/, "") === "/scan/share") {
    e.respondWith((async () => {
      const form = await e.request.formData();
      const files = form.getAll("screenshots").filter((f) => f && typeof f !== "string");
      const cache = await caches.open(SHARE);
      for (const k of await cache.keys()) await cache.delete(k);
      await Promise.all(files.map((f, i) => cache.put(`/shared/${i}-${encodeURIComponent(f.name || "screenshot.png")}`, new Response(f, { headers: { "Content-Type": f.type || "image/png" } }))));
      return Response.redirect(`/scan/?shared=${files.length}`, 303);
    })());
    return;
  }
  if (e.request.method !== "GET") return;
  // the OCR reader and Next's hashed assets never change: cache first
  if (url.pathname.startsWith("/ocr/") || url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.open(OCR).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  // pages: network first, fall back to the cached scanner when offline
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok && url.pathname.startsWith("/scan")) { const copy = r.clone(); caches.open(SHELL).then((c) => c.put("/scan/", copy)); }
      return r;
    })
      .catch(async () => (await caches.match(e.request)) || (await caches.match("/scan/")) || Response.error()));
  }
});

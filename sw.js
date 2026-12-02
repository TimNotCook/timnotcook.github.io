/* 根域 timnotcook.github.io 的离线壳：
   只缓存根入口页。离线打开根域时先拿这份 HTML，再跳 /SAT-Math/；
   后者由 SAT-Math 自己的 Service Worker 接管，已缓存就能进练习。 */
var CACHE = 'timnotcook-root-v2';
var ROOT = '/';

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll([ROOT]).catch(function () {});
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('timnotcook-root-') === 0 && k !== CACHE; }).map(function (k) {
      return caches.delete(k);
    }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode !== 'navigate' || url.pathname !== ROOT) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(ROOT, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(ROOT).then(function (m) {
      return m || new Response('<!doctype html><meta charset="utf-8"><title>离线</title><body style="font:16px system-ui;padding:40px">' +
        '<h1 style="font-size:19px">离线</h1><p>根入口还没有缓存。联网打开一次后再试。</p>' +
        '<p><a href="/SAT-Math/drill.html">直接去练习页</a></p></body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    });
  }));
});

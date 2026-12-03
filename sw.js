/* 根域 timnotcook.github.io 的离线壳：
   只缓存根入口页。离线打开根域时先拿这份 HTML，再跳 /SAT-Math/；
   后者由 SAT-Math 自己的 Service Worker 接管，已缓存就能进练习。 */
var CACHE = 'timnotcook-root-v3';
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
  }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var isRoot = req.mode === 'navigate' && url.pathname === ROOT;
  var isApp = url.pathname.indexOf('/SAT-Math/') === 0;
  if (!isRoot && !isApp) return;
  e.respondWith((isApp ? appFallback(req) : rootFetch(req)));
});

/* 从 SAT-Math 自己的缓存里找同路径资源。根域安装的 PWA 在项目 SW 还没接管时，
   离线请求会先落到这里；找得到就直接回，避免 Safari 只给一片白。 */
function cachedApp(req) {
  return caches.keys().then(function (keys) {
    var app = keys.filter(function (k) { return /^satmath(?:-|$)/.test(k) && k.indexOf('engine') < 0; });
    return app.reduce(function (p, k) {
      return p.then(function (found) {
        if (found) return found;
        return caches.open(k).then(function (c) { return c.match(req, { ignoreSearch: true }); });
      });
    }, Promise.resolve(null)).then(function (m) {
      if (m) return m;
      /* 根路径 /SAT-Math/ 没缓存时，退到练习页；项目页通常会缓存它。 */
      if (req.mode === 'navigate') {
        return caches.match('/SAT-Math/drill.html', { ignoreSearch: true });
      }
      return null;
    });
  }).catch(function () { return null; });
}
function offlineNotice() {
  return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>SAT Math · 离线</title><body style="margin:0;padding:40px 24px;font:16px/1.8 -apple-system,BlinkMacSystemFont,\'PingFang SC\',sans-serif;color:#334155;background:#f8fafc">' +
    '<h1 style="font-size:20px;color:#1a2d5a">SAT Math 还没下载离线包</h1>' +
    '<p>这台设备上还没有完整的离线包。请先联网打开一次，再到「设置 → 离线」点“补全离线包”。</p>' +
    '<p><a href="/SAT-Math/offline.html" style="color:#2563eb">打开离线设置</a> · <a href="/SAT-Math/drill.html" style="color:#2563eb">重试练习页</a></p></body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
function withTimeout(req, ms) {
  /* 必须连 body 一起限时：只等 fetch resolve 时，服务器头回来了但 CSS/JS
     的 body 挂住，浏览器仍会卡在 render-blocking，页面照样白。 */
  return new Promise(function (resolve, reject) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} reject(new Error('timeout')); }, ms);
    fetch(req, { signal: ctrl.signal }).then(function (res) {
      return res.arrayBuffer().then(function (buf) {
        clearTimeout(timer);
        resolve(new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers }));
      });
    }).catch(function (err) {
      clearTimeout(timer); reject(err);
    });
  });
}
function appFallback(req) {
  /* 根域 PWA 的 scope 是 /，会先接管 /SAT-Math/ 的首次导航。
     之前这里是裸 fetch：网络卡住时 Safari 就一直白屏。
     导航优先拿项目缓存，没有缓存再给 4.5 秒上限；素材同样限时。 */
  if (req.mode === 'navigate') {
    return cachedApp(req).then(function (m) {
      if (m) return m;
      return withTimeout(req, 4500).catch(function () { return offlineNotice(); });
    });
  }
  return withTimeout(req, 4000).then(function (res) {
    return res;
  }).catch(function () {
    return cachedApp(req).then(function (m) { return m || new Response('', { status: 504 }); });
  });
}
function rootFetch(req) {
  return fetch(req).then(function (res) {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(ROOT, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(ROOT).then(function (m) {
      return m || offlineNotice();
    });
  });
}

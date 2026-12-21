if (!self.define) {
  let e,
    s = {};
  const a = (a, n) => (
    (a = new URL(a + '.js', n).href),
    s[a] ||
      new Promise((s) => {
        if ('document' in self) {
          const e = document.createElement('script');
          ((e.src = a), (e.onload = s), document.head.appendChild(e));
        } else ((e = a), importScripts(a), s());
      }).then(() => {
        let e = s[a];
        if (!e) throw new Error(`Module ${a} didn’t register its module`);
        return e;
      })
  );
  self.define = (n, i) => {
    const t =
      e ||
      ('document' in self ? document.currentScript.src : '') ||
      location.href;
    if (s[t]) return;
    let c = {};
    const r = (e) => a(e, t),
      o = { module: { uri: t }, exports: c, require: r };
    s[t] = Promise.all(n.map((e) => o[e] || r(e))).then((e) => (i(...e), c));
  };
}
define(['./workbox-4754cb34'], function (e) {
  'use strict';
  (importScripts(),
    self.skipWaiting(),
    e.clientsClaim(),
    e.precacheAndRoute(
      [
        {
          url: '/_next/app-build-manifest.json',
          revision: '6473a284c7b2ac66c004fead935fbe28',
        },
        {
          url: '/_next/static/chunks/175.b98353d1a08ca76e.js',
          revision: 'b98353d1a08ca76e',
        },
        {
          url: '/_next/static/chunks/207-0ab2a5aaa3406fb3.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/230-ebf2d08a8ad9687f.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/439.a99dacc5c790f931.js',
          revision: 'a99dacc5c790f931',
        },
        {
          url: '/_next/static/chunks/472-0385b4f6c9741247.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/807-ebf3b3e643da59c6.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/_not-found-466e2c9429673da3.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/admin/page-44892311d1b39016.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/city/page-548d23fcec28f23d.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/driver/page-ef890ed92ccd0344.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/guard/page-bd85f6de0a26f447.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/layout-4b5df79d301df68f.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/login/page-724b340edfc5acb7.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/owner/page-7325175ac324e02e.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/page-73324c6cc9750a41.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/app/register/page-e193c698445976b5.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/fd9d1056-21aee284c3b285a7.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/framework-c5181c9431ddc45b.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/main-3cad2640cd725d4e.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/main-app-5ca4ef0b950d199e.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/pages/_app-ee276fea40a4b191.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/pages/_error-deeb844d2074b9d8.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/chunks/polyfills-c67a75d1b6f99dc8.js',
          revision: '837c0df77fd5009c9e46d446188ecfd0',
        },
        {
          url: '/_next/static/chunks/webpack-77472ab0175cb58e.js',
          revision: 'wPjBGaSXxM0XTXZq3gkMr',
        },
        {
          url: '/_next/static/css/456a6a412649d83b.css',
          revision: '456a6a412649d83b',
        },
        {
          url: '/_next/static/css/d071dca61fbb01bf.css',
          revision: 'd071dca61fbb01bf',
        },
        {
          url: '/_next/static/media/19cfc7226ec3afaa-s.woff2',
          revision: '9dda5cfc9a46f256d0e131bb535e46f8',
        },
        {
          url: '/_next/static/media/21350d82a1f187e9-s.woff2',
          revision: '4e2553027f1d60eff32898367dd4d541',
        },
        {
          url: '/_next/static/media/8e9860b6e62d6359-s.woff2',
          revision: '01ba6c2a184b8cba08b0d57167664d75',
        },
        {
          url: '/_next/static/media/ba9851c3c22cd980-s.woff2',
          revision: '9e494903d6b0ffec1a1e14d34427d44d',
        },
        {
          url: '/_next/static/media/c5fe6dc8356a8c31-s.woff2',
          revision: '027a89e9ab733a145db70f09b8a18b42',
        },
        {
          url: '/_next/static/media/df0a9ae256c0569c-s.woff2',
          revision: 'd54db44de5ccb18886ece2fda72bdfe0',
        },
        {
          url: '/_next/static/media/e4af272ccee01ff0-s.p.woff2',
          revision: '65850a373e258f1c897a2b3d75eb74de',
        },
        {
          url: '/_next/static/media/layers-2x.9859cd12.png',
          revision: '9859cd12',
        },
        {
          url: '/_next/static/media/layers.ef6db872.png',
          revision: 'ef6db872',
        },
        {
          url: '/_next/static/media/marker-icon.d577052a.png',
          revision: 'd577052a',
        },
        {
          url: '/_next/static/wPjBGaSXxM0XTXZq3gkMr/_buildManifest.js',
          revision: '2d2915de357df47f4d5515321edbc87b',
        },
        {
          url: '/_next/static/wPjBGaSXxM0XTXZq3gkMr/_ssgManifest.js',
          revision: 'b6652df95db52feb4daf4eca35380933',
        },
        {
          url: '/icons/icon-192x192.png',
          revision: '2eb5622129a14d5442c1e51737fd5174',
        },
        {
          url: '/icons/icon-512x512.png',
          revision: '7ffa485d04310951eb259605064ca211',
        },
        {
          url: '/icons/icon-96x96.png',
          revision: '1949447c2d04e0fe1c5a0270e7c5faeb',
        },
        { url: '/manifest.json', revision: '7d7d1e4736e82d181c705deed16585f7' },
      ],
      { ignoreURLParametersMatching: [] }
    ),
    e.cleanupOutdatedCaches(),
    e.registerRoute(
      '/',
      new e.NetworkFirst({
        cacheName: 'start-url',
        plugins: [
          {
            cacheWillUpdate: async ({
              request: e,
              response: s,
              event: a,
              state: n,
            }) =>
              s && 'opaqueredirect' === s.type
                ? new Response(s.body, {
                    status: 200,
                    statusText: 'OK',
                    headers: s.headers,
                  })
                : s,
          },
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /^https:\/\/fonts\.(?:gstatic)\.com\/.*/i,
      new e.CacheFirst({
        cacheName: 'google-fonts-webfonts',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 31536e3 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /^https:\/\/fonts\.(?:googleapis)\.com\/.*/i,
      new e.StaleWhileRevalidate({
        cacheName: 'google-fonts-stylesheets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 604800 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:eot|otf|ttc|ttf|woff|woff2|font.css)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-font-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 604800 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-image-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\/_next\/image\?url=.+$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'next-image',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:mp3|wav|ogg)$/i,
      new e.CacheFirst({
        cacheName: 'static-audio-assets',
        plugins: [
          new e.RangeRequestsPlugin(),
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:mp4)$/i,
      new e.CacheFirst({
        cacheName: 'static-video-assets',
        plugins: [
          new e.RangeRequestsPlugin(),
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:js)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-js-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:css|less)$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'static-style-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\/_next\/data\/.+\/.+\.json$/i,
      new e.StaleWhileRevalidate({
        cacheName: 'next-data',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      /\.(?:json|xml|csv)$/i,
      new e.NetworkFirst({
        cacheName: 'static-data-assets',
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      ({ url: e }) => {
        if (!(self.origin === e.origin)) return !1;
        const s = e.pathname;
        return !s.startsWith('/api/auth/') && !!s.startsWith('/api/');
      },
      new e.NetworkFirst({
        cacheName: 'apis',
        networkTimeoutSeconds: 10,
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      ({ url: e }) => {
        if (!(self.origin === e.origin)) return !1;
        return !e.pathname.startsWith('/api/');
      },
      new e.NetworkFirst({
        cacheName: 'others',
        networkTimeoutSeconds: 10,
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 86400 }),
        ],
      }),
      'GET'
    ),
    e.registerRoute(
      ({ url: e }) => !(self.origin === e.origin),
      new e.NetworkFirst({
        cacheName: 'cross-origin',
        networkTimeoutSeconds: 10,
        plugins: [
          new e.ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 3600 }),
        ],
      }),
      'GET'
    ));
});

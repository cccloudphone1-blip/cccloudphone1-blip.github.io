// Ignore all routes except our own exact, versioned shell assets.
const version = "13.0";
const key = "h0syh0ang-cinema-" + version;
const files = [
  "v12.css",
  "runtime-129.css",
  "main-130.js",
  "api.js",
  "details-126.js",
  "selection.js",
  "collections.js",
  "experiences.js",
  "library.js",
  "motion.js",
  "watch-130.js",
  "source.js",
  "seek-130.js",
  "player-130.js",
  "hls.js",
].map(
  (name) =>
    "/aurora/" +
    name +
    "?v=" +
    (name === "hls.js"
      ? "12.5"
      : name.includes("-130")
        ? version
        : name.includes("-129")
          ? "12.9"
          : "12.6"),
);
const shell = [
  "/index.html",
  "/aurora.webmanifest",
  "/aurora-icon.svg",
  ...files,
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(key)
      .then((c) =>
        c.addAll(shell.map((path) => new Request(path, { cache: "reload" }))),
      ),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("h0syh0ang-cinema-") && k !== key)
          await caches.delete(k);
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const r = e.request,
    url = new URL(r.url);
  if (
    r.method !== "GET" ||
    url.origin !== location.origin ||
    r.headers.has("Range")
  )
    return;
  if (
    r.mode === "navigate" &&
    /^\/(?:index\.html|(?:phim|xem-phim)\/[\w-]+\/?)?$/.test(url.pathname)
  ) {
    e.respondWith(
      fetch(r).catch(async () => (await caches.open(key)).match("/index.html")),
    );
  } else if (
    shell.includes(url.pathname + url.search) &&
    url.pathname !== "/index.html"
  ) {
    e.respondWith(
      caches.open(key).then(async (c) => (await c.match(r)) || fetch(r)),
    );
  }
});

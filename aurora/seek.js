// Limit speculative downloads to the current seek. No service worker or permanent media cache.
export function seekAhead(video, seek, hls, signal) {
  if (
    navigator.connection?.saveData ||
    /2g/.test(navigator.connection?.effectiveType)
  )
    return;
  let hover,
    last = 0;
  const pending = new Map();
  function clear() {
    clearTimeout(hover);
    for (const job of pending.values()) job.abort();
    pending.clear();
  }
  signal.addEventListener("abort", clear, { once: true });
  function warm(time, commit) {
    if (document.hidden || signal.aborted || !Number.isFinite(time)) return;
    for (let n = 0; n < video.buffered.length; n++)
      if (video.buffered.start(n) <= time && video.buffered.end(n) > time)
        return;
    const level = hls.levels[hls.loadLevel >= 0 ? hls.loadLevel : 0];
    const list = level?.details?.fragments;
    if (!list?.length || level.details.live) return;
    const idx = list.findIndex(
      (f) => f.start <= time && time < f.start + f.duration,
    );
    if (idx < 0) return;
    // On commit Hls.js fetches the target. Request the following fragment in parallel.
    const urls = list
      .slice(idx, idx + 2)
      .filter((f) => !f.encrypted && !f.byteRange?.length)
      .map((f) => f.url);
    for (const [url, job] of pending)
      if (!urls.includes(url)) {
        job.abort();
        pending.delete(url);
      }
    for (const url of commit ? urls.slice(1) : urls.slice(0, 1)) {
      const u = new URL(url);
      if (
        u.protocol !== "https:" ||
        !/^p\d+\.streamvsmov\.com$/i.test(u.hostname) ||
        u.search ||
        pending.has(url)
      )
        continue;
      const ctrl = new AbortController();
      pending.set(url, ctrl);
      const timer = setTimeout(() => ctrl.abort(), 13000);
      fetch(url, {
        signal: ctrl.signal,
        credentials: "omit",
        priority: commit ? "auto" : "low",
      })
        .then(async (r) => {
          if (
            !r.ok ||
            !r.body ||
            Number(r.headers.get("Content-Length")) > 6400000
          ) {
            ctrl.abort();
            return;
          }
          const reader = r.body.getReader();
          let size = 0;
          while (size <= 6400000) {
            const chunk = await reader.read();
            if (chunk.done) return;
            size += chunk.value.length;
          }
          ctrl.abort();
        })
        .catch(() => {})
        .finally(() => {
          clearTimeout(timer);
          if (pending.get(url) === ctrl) pending.delete(url);
        });
    }
  }
  seek.addEventListener(
    "pointermove",
    (e) => {
      clearTimeout(hover);
      if (e.pointerType !== "mouse" || e.buttons || Date.now() - last < 1600)
        return;
      const r = seek.getBoundingClientRect(),
        time = ((e.clientX - r.left) / r.width) * video.duration;
      hover = setTimeout(() => {
        last = Date.now();
        warm(time, false);
      }, 320);
    },
    { signal },
  );
  seek.addEventListener("pointerleave", () => clearTimeout(hover), { signal });
  video.addEventListener(
    "seeking",
    () => {
      clearTimeout(hover);
      warm(video.currentTime, true);
    },
    { signal },
  );
}

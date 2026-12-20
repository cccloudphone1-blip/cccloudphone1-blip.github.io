/*
 * Keep at most one pending target. Never store video persistently.
 * Keep the original loader for real requests, retries, and statistics.
 */
// Native range values use the track between the two thumb centres.
// During dragging always use the actual input value, including on touch.
export function pointerTime(slider, x, duration) {
  const { left, width } = slider.getBoundingClientRect();
  const inset = Math.min(8, width / 4);
  return (
    Math.max(0, Math.min(1, (x - left - inset) / (width - 2 * inset))) *
    duration
  );
}

export function createSeekPrefetch(DefaultLoader, signal) {
  const jobs = new Map();
  let targetUrl, expiry, lastDelivered;
  let hls, video, seek, hover;
  let pending,
    last = -Infinity;
  const cancelPending = () => {
    clearTimeout(hover);
    pending = null;
  };
  const enabled =
    !navigator.connection?.saveData &&
    !/2g/.test(navigator.connection?.effectiveType || "");

  function clear() {
    cancelPending();

    clearTimeout(expiry);
    targetUrl = null;
    const old = [...jobs.values()];
    jobs.clear();
    for (const item of old) item.loader.destroy();
  }
  signal.addEventListener("abort", clear, { once: true });

  function eligible(frag) {
    if (!frag || frag.encrypted || frag.byteRange?.length) return false;
    try {
      const u = new URL(frag.url);
      return (
        u.protocol === "https:" &&
        /^p\d+\.streamvsmov\.com$/i.test(u.hostname) &&
        !u.search &&
        !u.username &&
        !u.password
      );
    } catch {
      return false;
    }
  }

  function fragmentAt(time) {
    const level = hls.levels[hls.loadLevel >= 0 ? hls.loadLevel : 0];
    if (!level?.details || level.details.live || !Number.isFinite(time))
      return null;
    const fragments = level.details.fragments;
    let low = 0,
      high = fragments.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (fragments[mid].start <= time) low = mid + 1;
      else high = mid;
    }
    const f = fragments[low - 1];
    return f && time < f.start + f.duration ? f : null;
  }

  // Hls.js sometimes starts one segment before the seek point to find
  // a keyframe. Start the requested segment alongside that specific load.
  // Tying this to the loader avoids guessing a neighbour on every click.
  function overlapTarget(context) {
    const connection = navigator.connection;
    if (
      !enabled ||
      !video?.seeking ||
      hls.levels.length !== 1 ||
      signal.aborted ||
      document.hidden ||
      connection?.saveData ||
      /[23]g/.test(connection?.effectiveType || "") ||
      connection?.downlink < 4 ||
      context.part ||
      context.rangeEnd ||
      !eligible(context.frag) ||
      context.frag.type !== "main"
    )
      return;
    for (let i = 0; i < video.buffered.length; i++) {
      if (
        video.buffered.start(i) <= video.currentTime &&
        video.currentTime < video.buffered.end(i)
      )
        return;
    }
    const target = fragmentAt(video.currentTime);
    const first = context.frag;
    // A click just after the boundary may need the preceding keyframe.
    // Near the end, the next fragment is needed almost immediately.
    const nearStart =
      target &&
      video.currentTime - target.start < Math.min(1, target.duration / 4);
    if (
      target?.url === context.url &&
      !video.paused &&
      !target.gap &&
      (nearStart || target.start + target.duration - video.currentTime < 2)
    ) {
      const adjacent = fragmentAt(
        nearStart ? target.start - 0.01 : target.start + target.duration + 0.01,
      );
      if (
        !eligible(adjacent) ||
        adjacent.gap ||
        adjacent.sn !== first.sn + (nearStart ? -1 : 1) ||
        adjacent.cc !== first.cc ||
        adjacent.level !== first.level ||
        adjacent.url === first.url ||
        adjacent.url === lastDelivered
      )
        return;
      queueMicrotask(() => {
        if (
          signal.aborted ||
          document.hidden ||
          video.paused ||
          jobs.size ||
          fragmentAt(video.currentTime)?.url !== first.url
        )
          return;
        for (let i = 0; i < video.buffered.length; i++) {
          if (
            video.buffered.start(i) <= adjacent.start &&
            video.buffered.end(i) > adjacent.start
          )
            return;
        }
        targetUrl = first.url;
        clearTimeout(expiry);
        expiry = setTimeout(clear, 25000);
        loadFragment(adjacent);
      });
      return;
    }
    if (
      !eligible(target) ||
      target.gap ||
      target.cc !== first.cc ||
      target.level !== first.level ||
      Math.abs(target.sn - first.sn) !== 1 ||
      target.url === context.url ||
      jobs.has(target.url) ||
      target.url === lastDelivered
    )
      return;
    if (targetUrl !== target.url) clear();
    targetUrl = target.url;
    clearTimeout(expiry);
    expiry = setTimeout(clear, 25000);
    loadFragment(target);
  }

  function warm(time) {
    if (
      document.hidden ||
      signal.aborted ||
      video.seeking ||
      navigator.connection?.saveData ||
      /2g/.test(navigator.connection?.effectiveType || "")
    )
      return;
    for (let i = 0; i < video.buffered.length; i++) {
      if (video.buffered.start(i) <= time && time < video.buffered.end(i))
        return;
    }
    const frag = fragmentAt(time);
    if (!eligible(frag) || frag.url === lastDelivered) return;
    if (targetUrl !== frag.url) {
      clear();
      targetUrl = frag.url;
    }
    if (!jobs.has(frag.url)) {
      last = performance.now();
      clearTimeout(expiry);
      expiry = setTimeout(clear, 25000);
      loadFragment(frag);
    }
  }

  function loadFragment(frag) {
    const loader = new DefaultLoader(hls.config);
    const item = {
      url: frag.url,
      loader,
      result: null,
      callback: null,
    };
    jobs.set(item.url, item);
    const policy = hls.config.fragLoadPolicy.default;
    const context = {
      url: frag.url,
      type: "media-fragment",
      responseType: "arraybuffer",
      frag,
      part: null,
    };
    const config = {
      loadPolicy: {
        ...policy,
        maxLoadTimeMs: 20000,
        timeoutRetry: null,
        errorRetry: null,
      },
      timeout: 20000,
      maxRetry: 0,
      retryDelay: 0,
      maxRetryDelay: 0,
    };
    function finished(result) {
      item.result = result;
      item.callback?.(result);
      if (!result && jobs.get(item.url) === item) {
        jobs.delete(item.url);
        loader.destroy();
      }
    }
    loader.load(context, config, {
      onSuccess(response, stats, _, network) {
        finished(
          response.data?.byteLength <= 6400000
            ? { response, stats, network }
            : null,
        );
      },
      onError() {
        finished(null);
      },
      onTimeout() {
        finished(null);
      },
      onAbort() {
        finished(null);
      },
      onProgress(stats) {
        if (stats.loaded > 6400000) loader.abort();
      },
    });
  }

  class FragmentLoader {
    constructor(config) {
      this.normal = new DefaultLoader(config);
      this.stats = this.normal.stats;
      this.context = null;
      this.claimed = null;
      this.callbacks = null;
      this.destroyed = false;
    }
    load(context, config, callbacks) {
      this.context = context;
      this.callbacks = callbacks;
      if (this.destroyed) return;
      const item = jobs.get(context.url);
      // Keep the next request moving when HLS claims the target after a keyframe.
      if (!item || context.url === targetUrl) overlapTarget(context);
      if (
        !enabled ||
        !item ||
        !eligible(context.frag) ||
        context.rangeEnd ||
        context.part ||
        item.url !== context.url
      ) {
        this.normal.load(context, config, {
          ...callbacks,
          onSuccess(...args) {
            if (context.frag?.type === "main") lastDelivered = context.url;
            callbacks.onSuccess(...args);
          },
        });
        return;
      }
      jobs.delete(item.url);
      this.claimed = item;
      const deliver = (result) => {
        if (this.destroyed || this.claimed !== item) return;
        this.claimed = null;
        item.callback = null;
        if (!result) {
          item.loader.destroy();
          this.normal.load(context, config, callbacks);
          return;
        }
        lastDelivered = context.url;
        Object.assign(this.stats, result.stats);
        item.loader.destroy();
        callbacks.onProgress?.(
          this.stats,
          context,
          result.response.data,
          result.network,
        );
        if (this.destroyed) return;
        callbacks.onSuccess(
          result.response,
          this.stats,
          context,
          result.network,
        );
      };
      item.callback = deliver;
      if (item.result) queueMicrotask(() => deliver(item.result));
    }
    abort() {
      if (!this.claimed) {
        this.normal.abort();
        return;
      }
      const item = this.claimed;
      this.claimed = null;
      item.callback = null;
      item.loader.destroy();
      this.stats.aborted = true;
      this.callbacks?.onAbort?.(this.stats, this.context, null);
    }
    destroy() {
      this.destroyed = true;
      if (this.claimed) {
        this.claimed.callback = null;
        this.claimed.loader.destroy();
        this.claimed = null;
      }
      this.normal.destroy();
    }
    getCacheAge() {
      return this.normal.getCacheAge?.() ?? null;
    }
    getResponseHeader(name) {
      return this.normal.getResponseHeader?.(name) ?? null;
    }
  }

  function bind(media, slider, engine) {
    video = media;
    seek = slider;
    hls = engine;
    if (!enabled) return;
    let dragging = false;
    function plan(time, exact) {
      const frag = fragmentAt(time);

      if (!eligible(frag) || (!exact && jobs.has(frag.url))) {
        cancelPending();
        return;
      }
      // Jitter within one media segment must not restart its timer.
      if (pending?.url === frag.url) {
        pending.time = time;
        return;
      }
      cancelPending();
      pending = { url: frag.url, time };
      const cooldown = jobs.has(frag.url)
        ? 0
        : (exact ? 480 : 1500) - (performance.now() - last);
      hover = setTimeout(
        () => {
          const target = pending.time;
          pending = null;
          warm(target);
        },
        Math.max(exact ? 95 : 190, cooldown),
      );
    }
    seek.addEventListener(
      "pointerdown",
      () => {
        dragging = true;
        cancelPending();
      },
      { signal },
    );
    const endDrag = () => {
      dragging = false;

      cancelPending();
    };
    seek.addEventListener("pointerup", endDrag, { signal });
    seek.addEventListener("lostpointercapture", endDrag, { signal });
    seek.addEventListener(
      "pointercancel",
      () => {
        endDrag();
        clear();
      },
      { signal },
    );
    seek.addEventListener(
      "input",
      () => {
        if (dragging) plan(Number(seek.value), true);
      },
      { signal },
    );
    seek.addEventListener(
      "pointermove",
      (e) => {
        if (dragging || e.pointerType !== "mouse" || e.buttons) return;
        plan(pointerTime(seek, e.clientX, video.duration), false);
      },
      { signal },
    );
    seek.addEventListener(
      "pointerleave",
      () => {
        if (!dragging) cancelPending();
      },
      { signal },
    );
    document.addEventListener?.(
      "visibilitychange",
      () => {
        if (document.hidden) clear();
      },
      { signal },
    );
    video.addEventListener(
      "seeking",
      () => {
        cancelPending();

        if (targetUrl && fragmentAt(video.currentTime)?.url !== targetUrl)
          clear();
      },
      { signal },
    );
  }

  return { FragmentLoader, bind };
}

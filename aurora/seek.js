/*
 * A single speculative fragment can be handed to Hls.js on seek.
 * Keep the original loader for real requests, retries, and statistics.
 */
export function createSeekPrefetch(DefaultLoader, signal) {
  let job = null;
  let hls, video, seek, hover;
  let last = 0;
  const enabled =
    !navigator.connection?.saveData &&
    !/2g/.test(navigator.connection?.effectiveType || "");

  function clear() {
    clearTimeout(hover);
    if (!job) return;
    const old = job;
    job = null;
    old.loader.destroy();
  }
  signal.addEventListener("abort", clear, { once: true });

  function eligible(frag) {
    if (!frag || frag.encrypted || frag.byteRange?.length) return false;
    try {
      const u = new URL(frag.url);
      return (
        u.protocol === "https:" &&
        /^p\d+\.streamvsmov\.com$/i.test(u.hostname) &&
        !u.search
      );
    } catch {
      return false;
    }
  }

  function fragmentAt(time) {
    const level = hls.levels[hls.loadLevel >= 0 ? hls.loadLevel : 0];
    if (!level?.details || level.details.live || !Number.isFinite(time))
      return null;
    return level.details.fragments.find(
      (f) => f.start <= time && time < f.start + f.duration,
    );
  }

  function warm(time) {
    if (document.hidden || signal.aborted) return;
    for (let i = 0; i < video.buffered.length; i++) {
      if (video.buffered.start(i) <= time && time < video.buffered.end(i))
        return;
    }
    const frag = fragmentAt(time);
    if (!eligible(frag) || job?.url === frag.url) return;
    clear();
    const loader = new DefaultLoader(hls.config);
    const item = {
      url: frag.url,
      loader,
      result: null,
      callback: null,
      failed: false,
    };
    job = item;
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
      if (result === null && job === item) clear();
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
      const item = job;
      if (
        !enabled ||
        !item ||
        this.destroyed ||
        !eligible(context.frag) ||
        context.rangeEnd ||
        context.part ||
        item.url !== context.url
      ) {
        this.normal.load(context, config, callbacks);
        return;
      }
      job = null;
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
    seek.addEventListener("pointerdown", () => {
      dragging = true;
      clearTimeout(hover);
    }, { signal });
    const endDrag = () => {
      dragging = false;
      clearTimeout(hover);
    };
    seek.addEventListener("pointerup", endDrag, { signal });
    seek.addEventListener("pointercancel", endDrag, { signal });
    // Pointer dragging exposes the exact slider value, including on touch.
    // Wait for a stable position to avoid starting requests for every movement.
    seek.addEventListener("input", () => {
      if (!dragging) return;
      clearTimeout(hover);
      const time = Number(seek.value);
      hover = setTimeout(() => warm(time), 320);
    }, { signal });
    seek.addEventListener(
      "pointermove",
      (e) => {
        clearTimeout(hover);
        if (e.pointerType !== "mouse" || e.buttons || Date.now() - last < 1600)
          return;
        const r = seek.getBoundingClientRect();
        const time = ((e.clientX - r.left) / r.width) * video.duration;
        hover = setTimeout(() => {
          last = Date.now();
          warm(time);
        }, 320);
      },
      { signal },
    );
    seek.addEventListener("pointerleave", () => clearTimeout(hover), {
      signal,
    });
    video.addEventListener(
      "seeking",
      () => {
        clearTimeout(hover);
        if (job && fragmentAt(video.currentTime)?.url !== job.url) clear();
      },
      { signal },
    );
  }

  return { FragmentLoader, bind };
}

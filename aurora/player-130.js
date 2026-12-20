import { createSeekPrefetch, pointerTime } from "./seek-130.js?v=13.0";
import { loadScript } from "./api.js?v=12.6";
let engine;
export function prepareEngine() {
  return (engine ??= loadScript("hls").catch((err) => {
    engine = null;
    throw err;
  }));
}
export function direct(host, ep, { resume, save, next, fallback, poster }) {
  host.innerHTML = `<video playsinline preload="metadata" crossorigin="anonymous"></video><span role="status" class="buffer">Đang tải…</span>
 <div class="controls glass"><input aria-label="Tua" type="range" min="0" max="1" step="0.1" value="0"><div>
 <button aria-label="Phát hoặc dừng" data-action="play">▶</button><output>0:00</output>
 <button data-action="mute">Âm thanh</button><input type="range" aria-label="Âm lượng" min="0" max="1" step=".05" value="1">
 <select aria-label="Chất lượng"><option value="-1">Tự động</option></select>
 <button data-action="cc">CC</button><button data-action="pip">PiP</button>
 <button data-action="full" aria-label="Toàn màn hình">⛶</button><button data-action="next">Tập sau</button></div>
 <div class="captions" hidden><button type="button" data-offset="-0.5">−0,5s</button><output class="offset">0,0s</output><button type="button" data-offset="0.5">+0,5s</button><label>Phụ đề <input type="file" accept=".vtt"></label><select aria-label="Ngôn ngữ"><option value="-1">Tắt</option></select><input type="color" value="#ffffff" aria-label="Màu chữ"><input type="range" min="12" max="44" value="22" aria-label="Cỡ chữ"></div></div>`;
  const $ = (q) => host.querySelector(q),
    v = $("video"),
    bar = $(".controls"),
    seek = $("input"),
    status = $(".buffer"),
    quality = $("select"),
    cc = $(".captions"),
    tracks = $(".captions select");
  if (poster) v.poster = poster;
  v.tabIndex = 0;
  v.focus({ preventScroll: true });
  const events = new AbortController(),
    urls = [];
  let hls,
    timer,
    deadline,
    last = 0,
    failed = false,
    preview;
  function on(target, type, fn) {
    target.addEventListener(type, fn, { signal: events.signal });
  }
  function fail() {
    if (!failed && !events.signal.aborted) {
      failed = true;
      queueMicrotask(fallback);
    }
  }
  function show() {
    bar.classList.remove("idle");
    clearTimeout(timer);
    if (!v.paused)
      timer = setTimeout(() => {
        if (cc.hidden && !v.paused) bar.classList.add("idle");
      }, 3000);
  }
  function waiting() {
    status.hidden = false;
    clearTimeout(deadline);
    deadline = setTimeout(fail, 26000);
  }
  function ready() {
    status.hidden = true;
    clearTimeout(deadline);
  }
  const clock = (x) =>
    Math.floor(x / 60) + ":" + String(Math.floor(x % 60)).padStart(2, "0");
  function sync() {
    if (!Number.isFinite(v.duration)) return;
    seek.max = v.duration;
    if (dragging) return;
    seek.value = v.currentTime;
    $("output").textContent = clock(v.currentTime) + " / " + clock(v.duration);
    if (v.currentTime > 0 && Date.now() - last > 5000) {
      save(v.currentTime, v.duration);
      last = Date.now();
    }
  }
  function toggle() {
    if (v.paused) v.play().catch(show);
    else v.pause();
  }
  function full() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (host.requestFullscreen) host.requestFullscreen().catch(show);
    else v.webkitEnterFullscreen?.();
  }
  const actions = {
    play: toggle,
    mute: () => {
      v.muted = !v.muted;
    },
    full,
    cc: () => {
      cc.hidden = !cc.hidden;
      show();
    },
    pip: async () => {
      try {
        if (document.pictureInPictureElement)
          await document.exitPictureInPicture();
        else await v.requestPictureInPicture();
      } catch {
        show();
      }
    },
    next,
  };
  for (const b of bar.querySelectorAll("button"))
    b.onclick = actions[b.dataset.action];
  $("[data-action=next]").hidden = !next;
  $("[data-action=pip]").hidden = !document.pictureInPictureEnabled;
  $('[aria-label="Âm lượng"]').oninput = (e) => {
    v.volume = +e.target.value;
    v.muted = false;
  };
  v.onvolumechange = () => {
    $("[data-action=mute]").textContent = v.muted ? "Bật tiếng" : "Tắt tiếng";
  };
  let dragging = false;
  seek.onpointerdown = () => {
    dragging = true;
  };
  seek.onpointercancel = () => {
    dragging = false;
    sync();
  };
  on(window, "pointerup", () => {
    dragging = false;
  });
  seek.onchange = () => {
    dragging = false;
    if (Math.abs(v.currentTime - Number(seek.value)) > 0.01)
      v.currentTime = Number(seek.value);
    show();
  };
  seek.oninput = () => {
    if (dragging) {
      $("output").textContent =
        clock(Number(seek.value)) + " / " + clock(v.duration);
      show();
      return;
    }
    if (Math.abs(v.currentTime - Number(seek.value)) > 0.01)
      v.currentTime = Number(seek.value);
    show();
  };
  seek.onpointermove = (e) => {
    const r = seek.getBoundingClientRect(),
      t = dragging
        ? Number(seek.value)
        : pointerTime(seek, e.clientX, Number(seek.max));
    seek.title = clock(t);
    if (preview) {
      const cue = Array.from(preview.track.cues || []).find(
        (c) => c.startTime <= t && t < c.endTime,
      );
      if (cue) {
        const url = new URL(cue.text, ep.preview_vtt);
        if (url.protocol === "https:") previewImage.src = url.href;
        previewImage.hidden = false;
      }
    }
  };
  const previewImage = document.createElement("img");
  previewImage.className = "preview";
  previewImage.hidden = true;
  bar.append(previewImage);
  seek.onpointerleave = () => (previewImage.hidden = true);
  function addTrack(src, label, kind = "subtitles") {
    const t = document.createElement("track");
    t.kind = kind;
    t.label = label;
    t.src = src;
    if (kind !== "metadata")
      t.addEventListener("load", () => shift(t.track), { once: true });
    v.append(t);
    t.track.mode = kind === "metadata" ? "hidden" : "disabled";
    return t;
  }
  if (/^https:\/\//.test(ep.preview_vtt))
    preview = addTrack(ep.preview_vtt, "Preview", "metadata");
  function updateTracks() {
    const active = tracks.value;
    tracks.length = 1;
    Array.from(v.textTracks).forEach((t, i) => {
      if (t.kind !== "metadata")
        tracks.add(new Option(t.label || t.language || "CC", i));
    });
    tracks.value = active;
  }
  on(v.textTracks, "addtrack", updateTracks);
  let activeTrack = null;
  function applyTrack() {
    for (const t of Array.from(v.textTracks)) {
      if (t.kind === "metadata") continue;
      const desired = t === activeTrack ? "showing" : "disabled";
      if (t.mode !== desired) t.mode = desired;
    }
  }
  tracks.onchange = () => {
    activeTrack = v.textTracks[Number(tracks.value || -1)] || null;
    applyTrack();
  };
  on(v.textTracks, "change", applyTrack);
  on(v, "loadedmetadata", applyTrack);
  const times = new WeakMap();
  let offset = 0;
  function shift(track) {
    for (const cue of Array.from(track.cues || [])) {
      if (!times.has(cue)) times.set(cue, [cue.startTime, cue.endTime]);
      const [s, e] = times.get(cue);
      cue.startTime = Math.max(0, s + offset);
      cue.endTime = Math.max(cue.startTime + 1.5, e + offset);
    }
  }
  for (const b of cc.querySelectorAll("[data-offset]"))
    b.onclick = () => {
      offset = Math.max(-60, Math.min(60, offset + Number(b.dataset.offset)));
      $(".offset").textContent = offset.toFixed(1).replace(".", ",") + "s";
      for (const t of Array.from(v.textTracks))
        if (t.kind !== "metadata") shift(t);
    };
  function installVtt(text, label, activate) {
    if (events.signal.aborted || text.length > 5000000) return;
    text = text.replace(/^\uFEFF/, "").trimStart();
    if (!text.startsWith("WEBVTT")) return;
    const url = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
    urls.push(url);
    const t = addTrack(url, label);
    updateTracks();
    if (activate) {
      tracks.value = String(Array.from(v.textTracks).indexOf(t.track));
      tracks.onchange();
    }
  }
  let chosen = false;
  on(tracks, "change", () => {
    chosen = true;
  });
  for (const [i, t] of (Array.isArray(ep.subtitles)
    ? ep.subtitles
    : []
  ).entries()) {
    if (!/^https:\/\//.test(t.src)) continue;
    fetch(t.src, {
      credentials: "omit",
      signal: events.signal,
      priority: "low",
    })
      .then((r) => (r.ok ? r.text() : ""))
      .then((text) => installVtt(text, t.label, !chosen && i === 0 && t.vi))
      .catch(() => {});
  }
  $("input[type=file]").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file || file.size > 5000000) return;
    chosen = true;
    installVtt(await file.text(), file.name, true);
  };
  $("input[type=color]").oninput = (e) =>
    v.style.setProperty("--cc", e.target.value);
  $(".captions input[type=range]").oninput = (e) =>
    v.style.setProperty("--cc-size", e.target.value + "px");
  on(document, "keydown", (e) => {
    if (
      e.target.closest("button,input,select") ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey
    )
      return;
    const fn = {
      ArrowLeft: () => (v.currentTime = Math.max(0, v.currentTime - 10)),
      ArrowRight: () => (v.currentTime += 10),
      " ": toggle,
      k: toggle,
      m: actions.mute,
      f: full,
    }[e.key];
    if (fn) {
      e.preventDefault();
      fn();
      show();
    }
  });
  on(host, "pointermove", show);
  on(host, "pointerdown", show);
  on(host, "focusin", show);
  v.onclick = toggle;
  v.ondblclick = full;
  v.onplaying = () => {
    ready();
    show();
    $("[data-action=play]").textContent = "Ⅱ";
  };
  v.onpause = () => {
    show();
    $("[data-action=play]").textContent = "▶";
    save(v.currentTime, v.duration);
  };
  v.onloadedmetadata = () => {
    if (resume > 0 && resume < v.duration - 8) v.currentTime = resume;
    sync();
    ready();
    v.play().catch(show);
  };
  v.ontimeupdate = sync;
  v.onwaiting = waiting;
  v.oncanplay = ready;
  v.onerror = fail;
  v.onended = () => {
    save(0, v.duration);
    next?.();
  };
  const flush = () => {
    if (v.readyState) save(v.ended ? 0 : v.currentTime, v.duration);
  };
  on(window, "pagehide", flush);
  waiting();
  async function start() {
    quality.hidden = true;
    if (ep.localFile instanceof File) {
      const localURL = URL.createObjectURL(ep.localFile);
      urls.push(localURL);
      v.src = localURL;
      return;
    }
    if (window.MediaSource) {
      await prepareEngine();
      if (events.signal.aborted) return;
      if (Hls.isSupported()) {
        const prefetch = createSeekPrefetch(
          Hls.DefaultConfig.loader,
          events.signal,
        );
        hls = new Hls({
          fLoader: prefetch.FragmentLoader,
          renderTextTracksNatively: !ep.subtitles?.length,
          capLevelToPlayerSize: true,
          // A click in the last 250 ms must not skip ahead and then backtrack.
          maxFragLookUpTolerance: 0.03,
          maxBufferLength: 18,
          maxMaxBufferLength: 36,
          backBufferLength: 30,
          startFragPrefetch: true,
        });
        prefetch.bind(v, seek, hls);
        hls.on(Hls.Events.ERROR, (_, err) => {
          if (err.fatal) fail();
        });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          hls.levels.forEach((l, i) =>
            quality.add(
              new Option(
                l.height
                  ? l.height + "p"
                  : Math.round(l.bitrate / 1000) + " kbps",
                i,
              ),
            ),
          );
          quality.hidden = hls.levels.length < 2;
          quality.onchange = () => (hls.currentLevel = +quality.value);
        });
        hls.loadSource(ep.link_m3u8);
        hls.attachMedia(v);
        return;
      }
    }
    if (v.canPlayType("application/vnd.apple.mpegurl")) v.src = ep.link_m3u8;
    else fail();
  }
  start().catch(fail);
  return () => {
    events.abort();
    clearTimeout(timer);
    clearTimeout(deadline);
    flush();
    v.onpause = v.onwaiting = v.onerror = v.onended = null;
    hls?.destroy();
    v.pause();
    v.removeAttribute("src");
    v.load();
    urls.forEach((u) => URL.revokeObjectURL(u));
  };
}

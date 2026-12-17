import { loadScript } from "./api.js?v=12.3";
let engine;
export function direct(host, ep, { resume, save, next, fallback }) {
  host.innerHTML = `<video playsinline preload="metadata" crossorigin="anonymous"></video><span role="status" class="buffer">Đang tải…</span>
 <div class="controls glass"><input aria-label="Tua" type="range" min="0" max="1" step="0.1" value="0"><div>
 <button aria-label="Phát hoặc dừng" data-action="play">▶</button><output>0:00</output>
 <button data-action="mute">Âm thanh</button><input type="range" aria-label="Âm lượng" min="0" max="1" step=".05" value="1">
 <select aria-label="Chất lượng"><option value="-1">Tự động</option></select>
 <button data-action="cc">CC</button><button data-action="pip">PiP</button>
 <button data-action="full" aria-label="Toàn màn hình">⛶</button><button data-action="next">Tập sau</button></div>
 <div class="captions" hidden><label>Phụ đề <input type="file" accept=".vtt"></label><select aria-label="Ngôn ngữ"><option value="-1">Tắt</option></select><input type="color" value="#ffffff" aria-label="Màu chữ"><input type="range" min="12" max="44" value="22" aria-label="Cỡ chữ"></div></div>`;
  const $ = (q) => host.querySelector(q),
    v = $("video"),
    bar = $(".controls"),
    seek = $("input"),
    status = $(".buffer"),
    quality = $("select"),
    cc = $(".captions"),
    tracks = $(".captions select");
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
    deadline = setTimeout(fail, 15000);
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
  seek.oninput = () => {
    v.currentTime = Number(seek.value);
    show();
  };
  seek.onpointermove = (e) => {
    const r = seek.getBoundingClientRect(),
      t =
        Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) *
        Number(seek.max);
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
  tracks.onchange = () =>
    Array.from(v.textTracks).forEach((t, i) => {
      if (t.kind !== "metadata")
        t.mode = i === +tracks.value ? "showing" : "disabled";
    });
  for (const t of Array.isArray(ep.subtitles) ? ep.subtitles : [])
    if (/^https:\/\//.test(t.src)) addTrack(t.src, t.label);
  $("input[type=file]").onchange = (e) => {
    const f = e.target.files[0];
    if (!f || f.size > 5000000) return;
    const url = URL.createObjectURL(f);
    urls.push(url);
    const t = addTrack(url, f.name);
    updateTracks();
    tracks.value = Array.from(v.textTracks).indexOf(t.track);
    tracks.onchange();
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
      engine ??= loadScript("hls");
      await engine;
      if (events.signal.aborted) return;
      if (Hls.isSupported()) {
        hls = new Hls({ capLevelToPlayerSize: true });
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

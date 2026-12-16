/* player.js — trình phát HLS duy nhất của web.
   Đệm theo chuẩn player VSMov: 30s / tối đa 60s / trần 60MB.
   Watchdog không startLoad khi mới đứng hình (restart đoạn đang tải
   làm vòng quay kéo dài); chỉ nudge qua micro-gap, báo sau 10s,
   startLoad chỉ khi lỗi mạng fatal, có backoff.
   Phụ đề Việt–Trung–Anh, lệch ±0.5s. Không logo, không quảng cáo. */
(function () {
  'use strict';

  var HLS_CONFIG = {
    enableWorker: true,
    startFragPrefetch: true,
    testBandwidth: true,
    progressive: false,
    lowLatencyMode: false,
    maxBufferLength: 30,
    maxMaxBufferLength: 60,
    maxBufferSize: 60 * 1000 * 1000,
    maxBufferHole: 0.5,
    backBufferLength: 30,
    abrEwmaDefaultEstimate: 2500000,
    fragLoadingTimeOut: 20000,
    fragLoadingMaxRetry: 2,
    fragLoadingRetryDelay: 500,
    maxFragLookUpTolerance: 0.25,
    nudgeOffset: 0.1,
    nudgeMaxRetry: 5,
    manifestLoadingTimeOut: 12000,
    manifestLoadingMaxRetry: 4,
    levelLoadingTimeOut: 12000,
    levelLoadingMaxRetry: 4
  };

  function parseTime(s) {
    var m = String(s).trim().match(/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/);
    if (!m) return 0;
    return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4].padEnd(3, '0')) / 1000;
  }
  function parseCues(text) {
    var cues = [], blocks = text.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n\n+/);
    blocks.forEach(function (b) {
      var lines = b.split('\n').filter(Boolean), i = lines.findIndex(function (l) { return l.indexOf('-->') >= 0; });
      if (i < 0) return;
      var t = lines[i].split('-->');
      var body = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim();
      if (body) cues.push({ start: parseTime(t[0]), end: parseTime(t[1]), text: body });
    });
    cues.forEach(function (c, i) { // cue quá ngắn thì kéo dài, không lấn cue sau
      if (c.end - c.start < 1.5) c.end = Math.min(c.start + 1.5, cues[i + 1] ? cues[i + 1].start : c.start + 1.5);
    });
    return cues;
  }

  /* createPlayer(wrapEl, hooks) -> {play, destroy, setSubtitles, setOffset, video}
     hooks: onTime(t), onEnded(), onNotice(msg) */
  function createPlayer(wrap, hooks) {
    hooks = hooks || {};
    wrap.innerHTML = '<video controls playsinline preload="auto"></video>'
      + '<div class="subtitle-layer"></div><div class="player-notice"></div>';
    var video = wrap.querySelector('video');
    var subLayer = wrap.querySelector('.subtitle-layer');
    var noticeEl = wrap.querySelector('.player-notice');
    var hls = null, cues = [], offset = 0, destroyed = false, segUrls = [], segDur = 6;
    var stallSec = 0, lastTime = 0, fatalRetries = 0, subSeq = 0;

    function notice(msg) { noticeEl.textContent = msg || ''; if (hooks.onNotice) hooks.onNotice(msg); }

    var tick = setInterval(function () {
      if (destroyed || video.paused || video.ended) { stallSec = 0; lastTime = video.currentTime; return; }
      if (Math.abs(video.currentTime - lastTime) < 0.05) {
        stallSec++;
        if (stallSec === 3) nudgeGap();
        if (stallSec >= 10) { notice('Máy chủ đang tải chậm, vẫn đang giữ kết nối…'); stallSec = 0; }
      } else { stallSec = 0; if (noticeEl.textContent) notice(''); }
      lastTime = video.currentTime;
    }, 1000);

    function nudgeGap() {
      if (!video.buffered) return;
      for (var i = 0; i < video.buffered.length; i++) {
        var s = video.buffered.start(i);
        if (s > video.currentTime && s - video.currentTime < 0.5) { video.currentTime = s + 0.05; return; }
      }
    }

    video.addEventListener('timeupdate', function () {
      var t = video.currentTime - offset, cur = '';
      for (var i = 0; i < cues.length; i++) {
        if (t >= cues[i].start && t <= cues[i].end) { cur = cues[i].text; break; }
        if (cues[i].start > t) break;
      }
      if (subLayer.textContent !== cur) subLayer.textContent = cur;
      if (hooks.onTime) hooks.onTime(video.currentTime);
    });
    video.addEventListener('seeking', function () {
      notice('Đang tải đoạn phim…');
      if (hls) hls.startLoad(video.currentTime);
      /* Tai song song doan dich + 2 doan ke tiep vao cache trinh duyet:
         mot ket noi bi gioi han toc do, ba ket noi nhanh hon khi tua xa. */
      var idx = Math.floor(video.currentTime / segDur);
      for (var k = 0; k < 3; k++) {
        var u = segUrls[idx + k];
        if (u) fetch(u, { credentials: 'omit' }).then(function (r) { return r.blob(); }).catch(function () {});
      }
    });
    video.addEventListener('playing', function () { if (noticeEl.textContent) notice(''); });
    video.addEventListener('ended', function () { if (hooks.onEnded) hooks.onEnded(); });

    function loadSubtitles(list) {
      var seq = ++subSeq; cues = []; subLayer.textContent = '';
      var first = (list || [])[0];
      if (!first) return Promise.resolve([]);
      return fetch(first.src).then(function (r) { return r.ok ? r.text() : ''; })
        .then(function (text) { if (seq === subSeq && text) cues = parseCues(text); return list; })
        .catch(function () { return list; });
    }

    return {
      video: video,
      play: function (url, startAt, subtitles) {
        fatalRetries = 0; stallSec = 0; notice('');
        loadSubtitles(subtitles || []);
        if (hls) { hls.destroy(); hls = null; }
        var seek = function () { if (startAt > 3) video.currentTime = startAt; video.play().catch(function () {}); };
        if (window.Hls && Hls.isSupported()) {
          hls = new Hls(HLS_CONFIG);
          hls.on(Hls.Events.MANIFEST_PARSED, seek);
          hls.on(Hls.Events.ERROR, function (_e, data) {
            if (destroyed) return;
            if (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR) { nudgeGap(); return; }
            if (!data.fatal) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && fatalRetries < 6) {
              fatalRetries++;
              notice('Luồng tạm gián đoạn, đang nối lại (' + fatalRetries + '/6)…');
              setTimeout(function () { if (!destroyed && hls) hls.startLoad(); },
                Math.min(fatalRetries * 800, 3000));
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
            else notice('Không phát được luồng này, thử máy chủ khác nhé.');
          });
          fetch(url).then(function (r) { return r.text(); }).then(function (txt) {
            segUrls = txt.split(/\n/).filter(function (l) { return /^https?:/.test(l.trim()); })
              .map(function (l) { return l.trim(); });
            var td = txt.match(/#EXT-X-TARGETDURATION:(\d+)/);
            if (td) segDur = +td[1];
          }).catch(function () {});
          hls.loadSource(url); hls.attachMedia(video);
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = url; video.addEventListener('loadedmetadata', seek, { once: true });
        } else notice('Trình duyệt không hỗ trợ phát HLS.');
      },
      setSubtitle: function (sub) { loadSubtitles(sub ? [sub] : []); },
      setOffset: function (v) { offset = v; },
      destroy: function () {
        destroyed = true; clearInterval(tick);
        if (hls) { hls.destroy(); hls = null; }
        video.pause(); video.removeAttribute('src'); video.load();
      }
    };
  }

  window.CinemaPlayer = { create: createPlayer, config: HLS_CONFIG };
})();

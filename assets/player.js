/* player.js — JWPlayer giống hệt cấu hình player VSMov (dịch ngược 16/12/2026):
   autostart, repeat, hlsjsConfig đệm 30s/tối đa 60s/60MB, progressive false.
   Logo để trống (không logo nhà cái), không quảng cáo.
   Phụ đề Việt–Trung–Anh qua tracks của JW, lệch ±0.5s bằng lớp phụ đề riêng. */
(function () {
  'use strict';
  var HLS_CONFIG = {
    enableWorker: true, startFragPrefetch: true, testBandwidth: true,
    progressive: false, lowLatencyMode: false,
    maxBufferLength: 30, maxMaxBufferLength: 60,
    maxBufferSize: 60 * 1000 * 1000, maxBufferHole: 0.5,
    backBufferLength: 30, abrEwmaDefaultEstimate: 2500000,
    fragLoadingTimeOut: 20000, manifestLoadingTimeOut: 12000,
    levelLoadingTimeOut: 12000
  };
  var seq = 0;

  function createPlayer(wrap, hooks) {
    hooks = hooks || {};
    var id = 'jwplayer-' + (++seq);
    wrap.innerHTML = '<div id="' + id + '"></div>'
      + '<div class="subtitle-layer"></div><div class="player-notice"></div>';
    var subLayer = wrap.querySelector('.subtitle-layer');
    var noticeEl = wrap.querySelector('.player-notice');
    var jw = null, cues = [], offset = 0, destroyed = false, segUrls = [], segDur = 6;

    function notice(m) { noticeEl.textContent = m || ''; }
    function parseTime(s) {
      var m = String(s).trim().match(/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/);
      return m ? (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4].padEnd(3, '0')) / 1000 : 0;
    }
    function parseCues(text) {
      var out = [];
      text.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n\n+/).forEach(function (b) {
        var lines = b.split('\n').filter(Boolean);
        var i = lines.findIndex(function (l) { return l.indexOf('-->') >= 0; });
        if (i < 0) return;
        var t = lines[i].split('-->');
        var body = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim();
        if (body) out.push({ start: parseTime(t[0]), end: parseTime(t[1]), text: body });
      });
      out.forEach(function (c, i) {
        if (c.end - c.start < 1.5) c.end = Math.min(c.start + 1.5, out[i + 1] ? out[i + 1].start : c.start + 1.5);
      });
      return out;
    }
    function loadSubtitles(list) {
      cues = []; subLayer.textContent = '';
      var first = (list || [])[0];
      if (!first) return;
      fetch(first.src).then(function (r) { return r.ok ? r.text() : ''; })
        .then(function (t) { if (!destroyed && t) cues = parseCues(t); }).catch(function () {});
    }
    function prefetchAround(time) {
      var idx = Math.floor(time / segDur);
      for (var k = 0; k < 3; k++) {
        var u = segUrls[idx + k];
        if (u) fetch(u, { credentials: 'omit' }).then(function (r) { return r.blob(); }).catch(function () {});
      }
    }

    return {
      get video() { return wrap.querySelector('video'); },
      play: function (url, startAt, subtitles) {
        notice(''); loadSubtitles(subtitles || []);
        fetch(url).then(function (r) { return r.text(); }).then(function (txt) {
          segUrls = txt.split(/\n/).filter(function (l) { return /^https?:/.test(l.trim()); })
            .map(function (l) { return l.trim(); });
          var td = txt.match(/#EXT-X-TARGETDURATION:(\d+)/);
          if (td) segDur = +td[1];
        }).catch(function () {});
        if (!window.jwplayer) { notice('Không tải được trình phát.'); return; }
        if (jw) { try { jw.remove(); } catch (e) {} jw = null; }
        wrap.querySelector('#' + id) || wrap.insertAdjacentHTML('afterbegin', '<div id="' + id + '"></div>');
        jw = window.jwplayer(id);
        jw.setup({
          file: url, type: 'hls', width: '100%', height: '100%',
          primary: 'html5', autostart: true, repeat: true,
          playbackRateControls: true,
          playbackRates: [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2],
          allowfullscreen: true, playsinline: true,
          hlsjsConfig: HLS_CONFIG,
          volume: 100, mute: false,
          logo: { file: '', position: 'top-left' },
          advertising: { tag: '', skipoffset: 5 }
        });
        jw.on('ready', function () { if (startAt > 3) jw.seek(startAt); });
        jw.on('seek', function (e) { notice('Đang tải đoạn phim…'); prefetchAround(e.offset || 0); });
        jw.on('playing', function () { notice(''); });
        jw.on('time', function (e) {
          var t = e.position - offset, cur = '';
          for (var i = 0; i < cues.length; i++) {
            if (t >= cues[i].start && t <= cues[i].end) { cur = cues[i].text; break; }
            if (cues[i].start > t) break;
          }
          if (subLayer.textContent !== cur) subLayer.textContent = cur;
          if (hooks.onTime) hooks.onTime(e.position);
        });
        jw.on('complete', function () { if (hooks.onEnded) hooks.onEnded(); });
        jw.on('error', function () { notice('Không phát được luồng này, thử máy chủ khác nhé.'); });
      },
      playEmbed: function (embedUrl) {
        /* Nhung thang trang phat cua VSMov nhu trang cua ho: logo trong, khong quang cao. */
        if (jw) { try { jw.remove(); } catch (e) {} jw = null; }
        wrap.innerHTML = '<iframe src="' + embedUrl + '" style="width:100%;height:100%;border:0" '
          + 'allow="autoplay; fullscreen; encrypted-media" allowfullscreen referrerpolicy="no-referrer"></iframe>'
          + '<div class="logo-cover" aria-hidden="true"></div>';
      },
      setSubtitle: function (sub) { loadSubtitles(sub ? [sub] : []); },
      setOffset: function (v) { offset = v; },
      destroy: function () {
        destroyed = true;
        if (jw) { try { jw.remove(); } catch (e) {} jw = null; }
      }
    };
  }
  window.CinemaPlayer = { create: createPlayer, config: HLS_CONFIG };
})();

/* app.js — toàn bộ ứng dụng, một mạch:
   API VSMov public (không token) -> router -> lưới/tìm kiếm/chi tiết/xem.
   Nguồn phát: VSMov (link_embed -> master.m3u8, resolve signed URL + phụ đề
   qua Worker proxy) và 123Embed quét trực tiếp cho phim lẻ quốc tế.
   Không dữ liệu tĩnh, không fallback file cũ. */
(function () {
  'use strict';

  var API = 'https://vsmov.com/api';
  var WORKER = 'https://damp-feather-8471.hoangsv19092009.workers.dev/?url=';
  var app = document.getElementById('app');
  var player = null, playSeq = 0;

  /* ---------- tiện ích ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function api(path) {
    return fetch(API + path).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function timedFetch(url, ms) {
    var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, ms);
    return fetch(url, { signal: ctrl.signal }).then(
      function (r) { clearTimeout(timer); return r; },
      function (e) { clearTimeout(timer); throw e; });
  }
  function state(msg, isError) {
    app.innerHTML = '<div class="state' + (isError ? ' error' : '') + '">' + esc(msg) + '</div>';
  }
  function typeLabel(m) {
    var t = (m.tmdb && m.tmdb.type) || m.type;
    return (t === 'tv' || t === 'series') ? 'Phim bộ' : 'Phim lẻ';
  }
  function card(m) {
    var img = m.thumb_url || m.poster_url;
    return '<a class="movie-card" href="/phim/' + encodeURIComponent(m.slug) + '" data-nav>'
      + (img ? '<img class="poster" loading="lazy" src="' + esc(img) + '" alt="">'
             : '<div class="no-poster">🎬</div>')
      + '<div class="card-body"><div class="card-name">' + esc(m.name) + '</div>'
      + '<div class="card-meta">' + esc(m.year || '') + ' · ' + typeLabel(m) + '</div></div></a>';
  }
  function grid(items) { return '<div class="movie-grid">' + items.map(card).join('') + '</div>'; }

  /* ---------- tiến độ xem (localStorage) ---------- */
  var store = {
    get: function () { try { return JSON.parse(localStorage.getItem('cinema_progress') || '{}'); } catch (e) { return {}; } },
    save: function (slug, data) {
      var all = this.get(); all[slug] = data;
      try { localStorage.setItem('cinema_progress', JSON.stringify(all)); } catch (e) {}
    }
  };

  /* ---------- nguồn phát ---------- */
  function cleanSubs(list, baseHost) {
    var rank = function (s) {
      var c = String(s.code || '').toLowerCase(), l = String(s.label || '').toLowerCase(),
          f = String(s.url || s.file || '').toLowerCase();
      if (c.indexOf('vi') === 0 || l.indexOf('viet') >= 0 || f.indexOf('.vie.') >= 0) return [1, 'Tiếng Việt'];
      if (['zho', 'chi', 'zh', 'cmn'].indexOf(c) >= 0 || c.indexOf('zh') === 0 || l.indexOf('chin') >= 0 || l.indexOf('trung') >= 0) return [2, 'Tiếng Trung'];
      if (c.indexOf('en') === 0 || l.indexOf('eng') >= 0 || f.indexOf('.eng.') >= 0) return [3, 'English'];
      return [9, s.label || 'Khác'];
    };
    var seen = {};
    return (Array.isArray(list) ? list : []).filter(function (s) { return s && (s.url || s.file); })
      .map(function (s) {
        var raw = s.url || s.file, r = rank(s);
        var src = raw.indexOf('//') === 0 ? 'https:' + raw
          : (raw.charAt(0) === '/' && baseHost ? baseHost + raw : raw);
        return { order: r[0], label: r[1], src: src };
      })
      .filter(function (s) {
        if (s.order > 3 || seen[s.label]) return false;
        seen[s.label] = 1; return true;
      })
      .sort(function (a, b) { return a.order - b.order; });
  }

  /* link_embed https://vN.streamvsmov.com/video/<id>
     -> master https://vN.streamvsmov.com/stream/<id>/master.m3u8
     rồi đọc trang embed qua Worker để lấy signedMasterUrl (nếu bật) + phụ đề. */
  var resolveCache = {};
  function warmNode(embedUrl) { /* bat chuoc vsmov: preload embed + preconnect node tu trang chi tiet */
    var m = String(embedUrl || '').match(/^(https:\/\/v\d+\.streamvsmov\.com)/);
    if (!m || document.querySelector('link[data-warm="' + m[1] + '"]')) return;
    var l = document.createElement('link');
    l.rel = 'preconnect'; l.href = m[1]; l.crossOrigin = 'anonymous';
    l.setAttribute('data-warm', m[1]); document.head.appendChild(l);
  }
  function resolveVsmov(embedUrl, timeoutMs) {
    if (resolveCache[embedUrl]) return resolveCache[embedUrl];
    var promise = resolveVsmovInner(embedUrl, timeoutMs);
    resolveCache[embedUrl] = promise;
    promise.then(function (r) { if (r.failed) delete resolveCache[embedUrl]; });
    return promise;
  }
  function resolveVsmovInner(embedUrl, timeoutMs) {
    var m = String(embedUrl || '').match(/^(https:\/\/(v\d+\.streamvsmov\.com))\/video\/([a-zA-Z0-9-]+)/);
    if (!m) return Promise.resolve({ url: '', subtitles: [], failed: true, reason: 'Link nguồn không hợp lệ' });
    var host = m[1], master = host + '/stream/' + m[3] + '/master.m3u8';
    return timedFetch(WORKER + encodeURIComponent(embedUrl), timeoutMs || 18000)
      .then(function (r) {
        if (!r.ok) return { url: master, subtitles: [], failed: true, reason: 'HTTP ' + r.status };
        return r.text().then(function (html) {
          var sig = html.match(/signedMasterUrl:\s*"([^"]*)"/);
          var en = html.match(/enableSignedUrl:\s*(true|false)/);
          var url = (sig && sig[1]) ? sig[1]
            : ((en && en[1] === 'false') || (html.indexOf('playerOptions') >= 0 && sig)) ? master : '';
          if (!url) return { url: master, subtitles: [], failed: true, reason: 'Không thấy cấu hình luồng' };
          var subs = [], sm = html.match(/subtitles:\s*(\[[\s\S]*?\])\s*,/);
          if (sm) { try { subs = cleanSubs(JSON.parse(sm[1]), host); } catch (e) {} }
          return { url: url, subtitles: subs, failed: false };
        });
      })
      .catch(function (e) {
        return { url: master, subtitles: [], failed: true,
          reason: e && e.name === 'AbortError' ? 'Node phản hồi chậm' : 'Lỗi kết nối' };
      });
  }

  /* 123Embed: quét thẳng trang phim, không map tĩnh. */
  function resolve123Embed(tmdbId) {
    var page = 'https://play.123embed.net/mv/' + encodeURIComponent(tmdbId);
    function fromServer(id, srv) {
      var ajax = 'https://play.123embed.net/ajax/movie/get_sources/' + id + '/' + srv;
      return timedFetch(WORKER + encodeURIComponent(ajax), 14000)
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d) return null;
          var srcs = typeof d.sources === 'string' ? JSON.parse(d.sources) : (d.sources || []);
          var hit = srcs.filter(function (s) { return s && s.file && s.file.indexOf('.m3u8') >= 0; })[0];
          if (!hit) return null;
          var tracks = typeof d.tracks === 'string' ? JSON.parse(d.tracks) : (d.tracks || []);
          return { url: hit.file, subtitles: cleanSubs(tracks, 'https://subtitle.123embed.net'), failed: false };
        }).catch(function () { return null; });
    }
    return timedFetch(WORKER + encodeURIComponent(page), 14000)
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (html) {
        var seen = {}, cands = [], re = /loadMovieServer\(\s*['"](\d+)['"]\s*,\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/g, mm;
        while ((mm = re.exec(html))) {
          if (mm[2] === '2embed' || seen[mm[2]]) continue;
          seen[mm[2]] = 1; cands.push({ id: mm[1], srv: mm[2] });
        }
        return Promise.all(cands.map(function (c) { return fromServer(c.id, c.srv); }));
      })
      .then(function (list) {
        return list.filter(Boolean)[0]
          || { url: '', subtitles: [], failed: true, reason: '123Embed không có luồng sạch' };
      })
      .catch(function () { return { url: '', subtitles: [], failed: true, reason: 'Lỗi kết nối 123Embed' }; });
  }

  function isIntlMovie(m) {
    if (!m.tmdb || !m.tmdb.id || m.type === 'series' || m.tmdb.type === 'tv') return false;
    var countries = (m.country || []).map(function (c) { return String(c.name || '').toLowerCase(); }).join(' ');
    var asian = ['trung quốc', 'hàn quốc', 'nhật bản', 'thái lan', 'đài loan', 'hồng kông', 'việt nam', 'ấn độ'];
    if (asian.some(function (k) { return countries.indexOf(k) >= 0; })) return false;
    var western = ['âu mỹ', 'mỹ', 'anh', 'pháp', 'đức', 'canada', 'úc', 'tây ban nha', 'ý'];
    if (western.some(function (k) { return countries.indexOf(k) >= 0; })) return true;
    var origin = String(m.origin_name || '');
    return /[a-zA-Z]{2,}/.test(origin)
      && !/[぀-ヿ㐀-鿿가-힯]/.test(origin)
      && !/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(origin);
  }

  /* ---------- trang ---------- */
  function homePage(page) {
    state('Đang tải phim mới…');
    api('/danh-sach/phim-moi-cap-nhat?page=' + page).then(function (d) {
      var pg = d.pagination || {};
      document.title = 'h0syh0aπg Cinema';
      app.innerHTML = '<h1 class="section-title">Phim mới cập nhật</h1>' + grid(d.items || [])
        + '<nav class="pagination">'
        + '<button id="prevPage" ' + (page <= 1 ? 'disabled' : '') + '>← Trước</button>'
        + '<span class="page-info">Trang ' + page + ' / ' + (pg.totalPages || '?')
        + ' · ' + (pg.totalItems || 0).toLocaleString('vi-VN') + ' phim</span>'
        + '<button id="nextPage" ' + (page >= (pg.totalPages || page) ? 'disabled' : '') + '>Sau →</button></nav>';
      var go = function (p) { navigate('/?page=' + p); };
      document.getElementById('prevPage').onclick = function () { go(page - 1); };
      document.getElementById('nextPage').onclick = function () { go(page + 1); };
    }).catch(function () { state('Không tải được danh sách phim. Thử lại sau nhé.', true); });
  }

  function searchPage(q) {
    if (!q) { state('Nhập tên phim để tìm nhé.'); return; }
    state('Đang tìm “' + q + '”…');
    api('/tim-kiem?keyword=' + encodeURIComponent(q) + '&limit=48').then(function (d) {
      document.title = 'Tìm: ' + q + ' - h0syh0aπg Cinema';
      app.innerHTML = '<h1 class="section-title">Kết quả cho “' + esc(q) + '”</h1>'
        + ((d.items || []).length ? grid(d.items) : '<div class="state">Không thấy phim nào khớp.</div>');
    }).catch(function () { state('Tìm kiếm lỗi. Thử lại sau nhé.', true); });
  }

  function detailPage(slug) {
    state('Đang tải thông tin phim…');
    api('/phim/' + encodeURIComponent(slug)).then(function (d) {
      var m = d.movie; if (!m) throw new Error('empty');
      document.title = m.name + ' - h0syh0aπg Cinema';
      var eps = (d.episodes || []).reduce(function (a, s) { return a + (s.server_data || []).length; }, 0);
      var meta = [m.year, m.quality, m.lang, m.episode_current,
        (m.category || []).map(function (c) { return c.name; }).join(', '),
        (m.country || []).map(function (c) { return c.name; }).join(', ')]
        .filter(Boolean).map(function (x) { return '<span class="badge">' + esc(x) + '</span>'; }).join('');
      var firstEp = ((d.episodes || [])[0] || {}).server_data && d.episodes[0].server_data[0];
      if (firstEp) { warmNode(firstEp.link_embed); resolveVsmov(firstEp.link_embed); }
      app.innerHTML = '<section class="detail">'
        + '<img class="detail-poster" src="' + esc(m.poster_url || m.thumb_url || '') + '" alt="">'
        + '<div><h1>' + esc(m.name) + '</h1><p class="origin">' + esc(m.origin_name || '') + '</p>'
        + '<div class="meta">' + meta + '</div>'
        + '<p class="overview">' + esc(m.content || '') + '</p>'
        + (eps ? '<a class="btn" href="/xem-phim/' + encodeURIComponent(slug) + '" data-nav>▶ Xem phim</a>'
               : '<p class="overview">Phim chưa có tập phát.</p>')
        + '</div></section>';
    }).catch(function () { state('Không tải được phim này.', true); });
  }

  function watchPage(slug) {
    state('Đang chuẩn bị trình phát…');
    api('/phim/' + encodeURIComponent(slug)).then(function (d) {
      var m = d.movie, servers = d.episodes || [];
      if (!m || !servers.length) { state('Phim chưa có nguồn phát.', true); return; }
      document.title = 'Xem ' + m.name + ' - h0syh0aπg Cinema';
      var saved = store.get()[slug] || {};
      var ctx = { server: Math.min(saved.server || 0, servers.length - 1),
                  ep: saved.ep || 0, resumeAt: saved.time || 0, subs: [], offset: 0, lastSave: 0 };

      app.innerHTML = '<h1 class="watch-title">' + esc(m.name) + '</h1>'
        + '<div class="player-wrap" id="playerWrap"></div>'
        + '<div class="watch-controls">'
        +   '<select class="sub-select" id="subSelect" aria-label="Phụ đề"><option value="-1">Phụ đề: Tắt</option></select>'
        +   '<button class="chip" id="subEarlier">Phụ đề sớm hơn 0.5s</button>'
        +   '<button class="chip" id="subLater">Phụ đề muộn hơn 0.5s</button>'
        +   '<span class="spacer"></span><span class="badge" id="sourceBadge"></span></div>'
        + '<p class="group-label">Máy chủ</p><div class="chip-row" id="serverRow"></div>'
        + '<p class="group-label">Tập</p><div class="chip-row" id="epRow"></div>';

      player = CinemaPlayer.create(document.getElementById('playerWrap'), {
        onTime: function (t) {
          var now = Date.now();
          if (now - ctx.lastSave > 5000 && t > 5) {
            ctx.lastSave = now;
            store.save(slug, { server: ctx.server, ep: ctx.ep, time: t, name: m.name });
          }
        },
        onEnded: function () {
          var eps = servers[ctx.server].server_data || [];
          if (ctx.ep + 1 < eps.length) play(ctx.server, ctx.ep + 1, 0);
        }
      });

      var subSelect = document.getElementById('subSelect');
      function fillSubs(list) {
        ctx.subs = list || [];
        subSelect.innerHTML = '<option value="-1">Phụ đề: Tắt</option>' + ctx.subs.map(function (s, i) {
          return '<option value="' + i + '"' + (i === 0 ? ' selected' : '') + '>' + esc(s.label) + '</option>';
        }).join('');
      }
      subSelect.onchange = function () {
        var i = +subSelect.value;
        player.setSubtitle(i >= 0 ? ctx.subs[i] : null);
      };
      document.getElementById('subEarlier').onclick = function () { ctx.offset -= 0.5; player.setOffset(ctx.offset); };
      document.getElementById('subLater').onclick = function () { ctx.offset += 0.5; player.setOffset(ctx.offset); };

      function renderChips() {
        document.getElementById('serverRow').innerHTML = servers.map(function (s, i) {
          return '<button class="chip' + (i === ctx.server ? ' active' : '') + '" data-server="' + i + '">'
            + esc(String(s.server_name || ('Máy chủ ' + (i + 1))).trim()) + '</button>';
        }).join('') + (isIntlMovie(m)
          ? '<button class="chip" id="intlBtn">123Embed (quốc tế)</button>' : '');
        document.getElementById('epRow').innerHTML =
          (servers[ctx.server].server_data || []).map(function (ep, i) {
            return '<button class="chip' + (i === ctx.ep ? ' active' : '') + '" data-ep="' + i + '">'
              + esc(ep.name || ('Tập ' + (i + 1))) + '</button>';
          }).join('');
        app.querySelectorAll('[data-server]').forEach(function (b) {
          b.onclick = function () { play(+b.dataset.server, ctx.ep, 0); };
        });
        app.querySelectorAll('[data-ep]').forEach(function (b) {
          b.onclick = function () { play(ctx.server, +b.dataset.ep, 0); };
        });
        var intl = document.getElementById('intlBtn');
        if (intl) intl.onclick = function () { playIntl(); };
      }

      function start(resolved, badge, startAt, embedUrl) {
        document.getElementById('sourceBadge').textContent = badge;
        fillSubs(resolved.subtitles);
        if (badge === 'VSMov' && embedUrl) player.playEmbed(embedUrl);
        else player.play(resolved.url, startAt || 0, resolved.subtitles);
      }
      function play(serverIdx, epIdx, startAt) {
        var seq = ++playSeq;
        ctx.server = serverIdx; ctx.ep = epIdx;
        var ep = (servers[serverIdx].server_data || [])[epIdx];
        renderChips();
        if (!ep) return;
        /* Phim lẻ quốc tế: kiểm tra node VSMov 4.5s, nghẽn thì 123Embed lên chính. */
        if (isIntlMovie(m)) {
          Promise.all([resolveVsmov(ep.link_embed, 4500), resolve123Embed(m.tmdb.id)])
            .then(function (r) {
              if (seq !== playSeq) return;
              if (!r[0].failed) start(r[0], 'VSMov', startAt, ep.link_embed);
              else if (!r[1].failed) start(r[1], '123Embed', startAt);
              else start(r[0], 'VSMov', startAt, ep.link_embed);
            });
        } else {
          resolveVsmov(ep.link_embed).then(function (r) {
            if (seq === playSeq) start(r, 'VSMov', startAt, ep.link_embed);
          });
        }
      }
      function playIntl() {
        var seq = ++playSeq;
        resolve123Embed(m.tmdb.id).then(function (r) {
          if (seq !== playSeq) return;
          if (!r.failed) start(r, '123Embed', 0);
          else play(ctx.server, ctx.ep, 0);
        });
      }

      var eps0 = servers[ctx.server].server_data || [];
      if (ctx.ep >= eps0.length) { ctx.ep = 0; ctx.resumeAt = 0; }
      play(ctx.server, ctx.ep, ctx.resumeAt);
    }).catch(function () { state('Không tải được trang xem.', true); });
  }

  /* ---------- router ---------- */
  function navigate(path) { history.pushState(null, '', path); route(); }
  function route() {
    playSeq++;
    if (player) { player.destroy(); player = null; }
    window.scrollTo(0, 0);
    var path = location.pathname, q = new URLSearchParams(location.search);
    var m;
    if (path === '/' || path === '') homePage(Math.max(1, +q.get('page') || 1));
    else if (path === '/tim-kiem') searchPage(q.get('q') || '');
    else if ((m = path.match(/^\/phim\/(.+)$/))) detailPage(decodeURIComponent(m[1]));
    else if ((m = path.match(/^\/xem-phim\/(.+)$/))) watchPage(decodeURIComponent(m[1]));
    else state('Trang không tồn tại.', true);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-nav]');
    if (!a) return;
    e.preventDefault(); navigate(a.getAttribute('href'));
  });
  window.addEventListener('popstate', route);
  document.getElementById('searchForm').addEventListener('submit', function (e) {
    e.preventDefault();
    navigate('/tim-kiem?q=' + encodeURIComponent(document.getElementById('searchInput').value.trim()));
  });
  document.addEventListener('keydown', function (e) {
    if (!player || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    var v = player.video;
    if (e.code === 'Space') { e.preventDefault(); v.paused ? v.play() : v.pause(); }
    else if (e.code === 'ArrowRight') v.currentTime += 10;
    else if (e.code === 'ArrowLeft') v.currentTime -= 10;
    else if (e.code === 'KeyF' && v.requestFullscreen) v.requestFullscreen();
  });
  route();
})();

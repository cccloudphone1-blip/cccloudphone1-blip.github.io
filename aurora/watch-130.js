import { resolveEpisode } from "./source.js?v=12.6";
import { film, read, record, esc, plain, image, write } from "./api.js?v=12.6";
import { direct, prepareEngine } from "./player-130.js?v=13.0";
export async function watch(slug, source = film(slug)) {
  const { movie, episodes = [] } = await source;
  const groups = episodes;
  const query = new URLSearchParams(location.search);
  const last = read("history", []).find((x) => x.key === slug);
  let group = Number(query.get("source") ?? last?.g ?? 0),
    episode = Number(query.get("ep") ?? last?.e ?? 0);
  const root = document.createElement("article");
  root.className = "watch";
  root.innerHTML = `<a href="/">← Trang chủ</a><h1>${esc(movie.name)}</h1><div class="living-player" id="screen"></div><div class="v4row" id="sources"></div><div id="episodes" class="episode-list"></div><p>${esc(plain(movie.content))}</p>`;
  document.body.append(root);
  const screen = root.querySelector("#screen");
  const artwork = image(movie.thumb_url || movie.poster_url);
  const note = document.createElement("div");
  note.className = "load-note";
  note.role = "status";
  screen.before(note);
  const controls = document.createElement("div");
  controls.className = "v4row transport-actions";
  controls.innerHTML = `<button class="glass" type="button" id="localOpen">Aurora · Mở tệp video</button><input type="file" accept="video/*" hidden><span class="v4hint" role="status"></span>`;
  root.querySelector("#episodes").after(controls);
  const fileInput = controls.querySelector("input"),
    message = controls.querySelector("span");
  controls.querySelector("#localOpen").onclick = () => fileInput.click();
  const pick = document.createElement("div");
  pick.className = "player-pick v4row";
  pick.innerHTML =
    '<button type="button" class="glass" data-mode="embed">VSMov</button><button type="button" class="glass" data-mode="direct">Aurora</button><span role="status"></span>';
  note.before(pick);
  const [original, own] = pick.querySelectorAll("button"),
    hint = pick.querySelector("span");
  let request,
    preferred = false;
  function mark(mode) {
    original.setAttribute("aria-pressed", mode === "embed");
    own.setAttribute("aria-pressed", mode === "direct");
    own.disabled = false;
    hint.textContent =
      mode === "embed"
        ? "Aurora có thể chờ lâu hơn khi tua."
        : mode === "direct"
          ? "Đang phát trực tiếp bằng Aurora."
          : "";
  }
  fileInput.onchange = () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    if (
      !file.type.startsWith("video/") ||
      !document.createElement("video").canPlayType(file.type)
    ) {
      message.textContent = "Trình duyệt không hỗ trợ định dạng này.";
      return;
    }
    request?.abort();
    mark("local");
    ++version;
    dispose();
    screen.replaceChildren();
    note.textContent = "Aurora · " + file.name;
    message.textContent = "Tệp trên thiết bị";
    const posKey = "local." + slug + "." + group + "." + episode;
    const marker = file.size + "." + file.lastModified;
    const saved = read(posKey, {});
    const token = version;
    dispose = direct(
      screen,
      { localFile: file },
      {
        resume: saved.marker === marker ? saved.time : 0,
        save: (time, duration) => {
          if (Number.isFinite(duration) && duration > 0)
            write(posKey, { marker, time });
        },
        next: null,
        fallback: () => {
          if (token === version) {
            dispose();
            dispose = () => {};
            screen.textContent =
              "Không phát được tệp này. Chọn tệp khác hoặc quay lại nguồn phim.";
          }
        },
      },
    );
    retry.textContent = "Quay lại nguồn phim";
  };
  const retry = document.createElement("button");
  retry.className = "glass";
  retry.textContent = "Tải lại tập";
  retry.onclick = () => select(group, episode);
  controls.prepend(retry);
  let dispose = () => {},
    version = 0;
  if (!groups.some((g) => g.server_data?.length)) {
    screen.textContent = "Chưa có nguồn phát.";
    retry.hidden = true;
    pick.hidden = true;
    return () => {
      version++;
      dispose();
      root.remove();
    };
  }

  const menu = (name, arr, index, action) => {
    const node = root.querySelector(name);
    node.replaceChildren();
    arr.forEach((title, i) => {
      const b = document.createElement("button");
      b.textContent = title;
      b.className = "glass";
      b.setAttribute("aria-pressed", i === index);
      b.onclick = () => {
        if (i !== index || !pick.querySelector('[aria-pressed="true"]'))
          action(i);
      };
      node.append(b);
    });
  };
  function select(g, e) {
    request?.abort();
    dispose();
    dispose = () => {};
    screen.replaceChildren();
    let token = ++version;
    retry.textContent = "Tải lại tập";
    note.textContent = "";
    message.textContent = "";
    group = groups[g]?.server_data?.length
      ? g
      : groups.findIndex((x) => x.server_data?.length);
    const data = groups[group].server_data;
    episode = data[e] ? e : 0;
    const ep = data[episode];
    history.replaceState(
      null,
      "",
      "/xem-phim/" + slug + "?source=" + group + "&ep=" + episode,
    );
    menu(
      "#sources",
      groups.map((x) => x.server_name),
      group,
      (n) =>
        select(
          n,
          (groups[n].server_data || []).findIndex((x) => x.name === ep.name),
        ),
    );
    menu(
      "#episodes",
      data.map((x) => x.name),
      episode,
      (n) => select(group, n),
    );
    record(movie, group, episode);
    function embed() {
      if (version !== token) return;
      mark("embed");
      dispose();
      dispose = () => {};
      if (!/^https:\/\//i.test(ep.link_embed || "")) {
        screen.textContent = "Nguồn phát không khả dụng. Hãy chọn nguồn khác.";
        return;
      }
      const frame = document.createElement("iframe");
      frame.title = movie.name + " · " + ep.name;
      frame.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      frame.allowFullscreen = true;
      frame.src = ep.link_embed;
      const loading = note;
      if (artwork)
        screen.style.backgroundImage =
          'linear-gradient(#0005,#0009),url("' + artwork + '")';
      frame.setAttribute("fetchpriority", "high");
      loading.className = "load-note";
      loading.role = "status";
      loading.textContent = "Đang kết nối máy chủ phát…";

      const timer = setTimeout(() => {
        loading.textContent =
          "Máy chủ phản hồi chậm. Bạn có thể tải lại tập này.";
      }, 6500);
      function clear() {
        clearTimeout(timer);
        loading.textContent = "Nguồn phát · VSMov";
        screen.style.backgroundImage = "";
      }
      frame.addEventListener("load", clear, { once: true });
      dispose = () => {
        frame.removeEventListener("load", clear);
        clear();
        frame.remove();
      };
      screen.replaceChildren(frame);
    }

    function fallback(text) {
      if (token !== version) return;
      preferred = false;
      embed();
      hint.textContent = text;
    }
    async function aurora() {
      if (own.disabled || own.getAttribute("aria-pressed") === "true") return;
      request?.abort();
      const controller = (request = new AbortController());
      own.disabled = true;
      if (window.MediaSource) prepareEngine().catch(() => {});
      hint.textContent = "Đang kiểm tra nguồn Aurora…";
      const timeout = setTimeout(() => controller.abort(), 8500);
      let resolved = null;
      try {
        resolved = await resolveEpisode(ep, controller.signal);
      } catch {
      } finally {
        clearTimeout(timeout);
      }
      if (request !== controller || token !== version) return;
      own.disabled = false;
      if (!resolved || controller.signal.aborted) {
        preferred = false;
        if (!screen.childElementCount) embed();
        hint.textContent = "Tập này chưa có nguồn trực tiếp khả dụng.";
        return;
      }
      dispose();
      dispose = () => {};
      screen.replaceChildren();
      mark("direct");
      preferred = true;
      note.textContent = "Aurora · HLS";
      retry.textContent = "Tải lại tập";
      message.textContent = "";
      const current = token;
      dispose = direct(screen, resolved, {
        poster: artwork,
        resume:
          read("positions", {})[slug + "/" + group + "/" + episode]?.seconds ||
          0,
        save: (time, duration) => record(movie, group, episode, time, duration),
        next:
          episode + 1 < data.length ? () => select(group, episode + 1) : null,
        fallback: () => {
          if (current === version)
            fallback("Aurora không tải được video. Đã chuyển về VSMov.");
        },
      });
    }
    original.onclick = () => {
      if (screen.querySelector("iframe")) {
        if (own.disabled) {
          request?.abort();
          request = null;
          mark("embed");
        }
        return;
      }
      preferred = false;
      select(group, episode);
    };
    own.onclick = () => {
      if (token !== version) {
        token = ++version;
      }
      aurora();
    };
    original.disabled = !ep.link_embed;
    mark("none");
    if (preferred || !ep.link_embed) aurora();
    else embed();
  }
  select(group, episode);
  const leave = (e) => {
    if (!e.persisted) cleanup();
  };
  function cleanup() {
    request?.abort();
    removeEventListener("pagehide", leave);
    version++;
    dispose();
    root.remove();
  }
  addEventListener("pagehide", leave);
  return cleanup;
}

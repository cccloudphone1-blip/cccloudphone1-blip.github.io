import { film, read, record, esc, plain } from "./api.js?v=12.2";
import { direct } from "./player.js?v=12.2";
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
  if (!groups.some((g) => g.server_data?.length)) {
    screen.textContent = "Chưa có nguồn phát.";
    return () => root.remove();
  }
  let dispose = () => {},
    version = 0;
  const menu = (name, arr, index, action) => {
    const node = root.querySelector(name);
    node.replaceChildren();
    arr.forEach((title, i) => {
      const b = document.createElement("button");
      b.textContent = title;
      b.className = "glass";
      b.setAttribute("aria-pressed", i === index);
      b.onclick = () => action(i);
      node.append(b);
    });
  };
  function select(g, e) {
    dispose();
    dispose = () => {};
    screen.replaceChildren();
    const token = ++version;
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
      const loading = document.createElement("p");
      loading.className = "load-note";
      loading.role = "status";
      loading.textContent = "Đang kết nối máy chủ phát…";
      screen.before(loading);
      const timer = setTimeout(() => {
        loading.textContent =
          "Máy chủ phản hồi chậm. Bạn có thể tải lại tập này.";
      }, 6500);
      function clear() {
        clearTimeout(timer);
        loading.remove();
      }
      frame.addEventListener("load", clear, { once: true });
      dispose = () => {
        clear();
        frame.remove();
      };
      screen.replaceChildren(frame);
    }
    // Only use direct URLs explicitly supplied in the public episode object.
    if (/^https:\/\//i.test(ep.link_m3u8 || "")) {
      dispose = direct(screen, ep, {
        resume:
          read("positions", {})[slug + "/" + group + "/" + episode]?.seconds ||
          0,
        save: (time, duration) => record(movie, group, episode, time, duration),
        next:
          episode + 1 < data.length ? () => select(group, episode + 1) : null,
        fallback: embed,
      });
    } else embed();
  }
  select(group, episode);
  const retry = document.createElement("button");
  retry.className = "glass";
  retry.textContent = "Tải lại tập";
  retry.onclick = () => select(group, episode);
  root.querySelector("#episodes").after(retry);
  const leave = (e) => {
    if (!e.persisted) cleanup();
  };
  function cleanup() {
    removeEventListener("pagehide", leave);
    version++;
    dispose();
    root.remove();
  }
  addEventListener("pagehide", leave);
  return cleanup;
}

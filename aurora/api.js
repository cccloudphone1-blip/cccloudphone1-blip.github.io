const pending = new Map(),
  cache = new Map();
export function request(path) {
  const hit = cache.get(path);
  if (hit?.expires > Date.now()) return Promise.resolve(hit.data);
  if (pending.has(path)) return pending.get(path);
  const task = (async () => {
    for (let n = 0; n < 3; n++) {
      const ctrl = new AbortController(),
        timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const r = await fetch("https://vsmov.com/api/" + path, {
          signal: ctrl.signal,
          cache: "no-store",
          credentials: "omit",
        });
        if (!r.ok)
          throw Object.assign(Error("HTTP " + r.status), { status: r.status });
        const data = await r.json();
        if (!data.movie && !Array.isArray(data.items))
          throw Error("Dữ liệu không hợp lệ");
        if (!data.episodes) {
          if (cache.size >= 16) cache.delete(cache.keys().next().value);
          cache.set(path, { data, expires: Date.now() + 180000 });
        }
        return data;
      } catch (e) {
        if (n === 2 || e.status < 500) throw e;
        await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** n));
      } finally {
        clearTimeout(timer);
      }
    }
  })().finally(() => pending.delete(path));
  pending.set(path, task);
  return task;
}
export const valid = (s) =>
  typeof s === "string" && /^[a-z0-9_-]{1,250}$/i.test(s);
export const list = (page, q = "") =>
  request(
    (q
      ? "tim-kiem?keyword=" + encodeURIComponent(q) + "&limit=20&"
      : "danh-sach/phim-moi-cap-nhat?") +
      "page=" +
      page,
  );
export const film = (slug) =>
  valid(slug) ? request("phim/" + slug) : Promise.reject(Error("Slug"));
export function image(s) {
  try {
    if (!s) return "";
    const u = new URL(s, "https://vsmov.com/storage/images/");
    return u.protocol === "https:" ? u.href.replaceAll("'", "%27") : "";
  } catch {
    return "";
  }
}
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
export const plain = (s) =>
  String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export const tuple = (m) => [
  esc(m.name),
  String(+m.year || ""),
  m.tmdb?.type === "tv" ? "series" : "movie",
  image(m.poster_url || m.thumb_url),
  image(m.thumb_url || m.poster_url),
  esc(m.origin_name !== m.name ? m.origin_name : ""),
  m.slug,
];
export const metadata = (m) =>
  [m.director, m.actor, m.category, m.country].map((a) =>
    Array.isArray(a) ? a.map((x) => esc(x.name || x)).join(" · ") : "",
  );
export function recommend(m) {
  return (
    valid(m.slug) &&
    m.name &&
    ![
      m.slug,
      ...(m.country || []).map((x) => x.slug),
      ...(m.category || []).map((x) => x.slug),
    ].some((t) => /(^|-)(thai|bl|dam-my|bach-hop)(-|$)/i.test(t))
  );
}
export const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem("cinema.v12." + k)) ?? d;
  } catch {
    return d;
  }
};
export const write = (k, v) => {
  try {
    localStorage.setItem("cinema.v12." + k, JSON.stringify(v));
  } catch {}
};
export function record(m, g, e, seconds, duration) {
  const old = read("history", []),
    key = m.slug;
  const item = { key, g, e, at: Date.now(), movie: tuple(m) };
  write("history", [item, ...old.filter((x) => x.key !== key)].slice(0, 60));
  if (Number.isFinite(duration) && duration > 0) {
    const pos = read("positions", {});
    pos[key + "/" + g + "/" + e] = { seconds, duration };
    write("positions", Object.fromEntries(Object.entries(pos).slice(-300)));
  }
}
export function loadScript(name) {
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.async = false;
    s.src = "/aurora/" + name + ".js?v=12.3";
    s.onload = ok;
    s.onerror = fail;
    document.head.append(s);
  });
}

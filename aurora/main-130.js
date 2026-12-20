import {
  film,
  list,
  valid,
  tuple,
  metadata,
  recommend,
  read,
  write,
  loadScript,
  esc,
} from "./api.js?v=12.6";
import { showDetail, search, historyPanel } from "./details-126.js?v=12.6";
const path = location.pathname.split("/");
const boot = document.querySelector("#boot");
if ("serviceWorker" in navigator)
  addEventListener(
    "load",
    () =>
      navigator.serviceWorker
        .register("/sw.js?v=13.0", { updateViaCache: "none" })
        .catch(() => {}),
    { once: true },
  );
async function fetchYear(year, page) {
  if (!Number.isInteger(year) || year < 1870 || year > 2100)
    throw Error("Năm không hợp lệ");
  const r = await fetch(
    "https://vsmov.com/api/nam/" + year + "?limit=24&page=" + page,
    {
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!r.ok) throw Error("HTTP " + r.status);
  const data = await r.json();
  if (!Array.isArray(data.items)) throw Error("Dữ liệu năm không hợp lệ");
  return data;
}

function setupYearSection(insert, firstPage) {
  const top = document.querySelector("#rail")?.closest(".section");
  if (!top) return;
  const section = document.createElement("section");
  section.className = "section year-section";
  section.innerHTML =
    '<div class="eyebrow">THE COLLECTION / YEAR</div><div class="year-heading"><h2 id="yearTitle">Phim 2026</h2><label class="year-select"><span>Chọn năm</span><select class="glass" id="yearSelect" aria-label="Năm phát hành"><option value="2026">2026</option></select></label></div><div class="rail" id="yearRail"></div><div class="year-actions"><small id="yearStatus" role="status" aria-live="polite">Đang tải phim 2026…</small><button class="glass" id="yearMore" hidden>Xem thêm</button></div>';
  top.after(section);
  const rail = section.querySelector("#yearRail"),
    title = section.querySelector("#yearTitle");
  const select = section.querySelector("#yearSelect"),
    status = section.querySelector("#yearStatus"),
    more = section.querySelector("#yearMore");
  let year = 2026,
    page = 0,
    generation = 0,
    busy = false,
    seen = new Set();
  async function load(reset = false, initial = null) {
    if (!reset && busy) return;
    if (reset) {
      generation++;
      page = 0;
      seen = new Set();
      rail.replaceChildren();
      title.textContent = "Phim " + year;
    }
    const token = generation,
      next = page + 1,
      selected = year;
    busy = true;
    more.disabled = true;
    status.textContent = "Đang tải phim " + selected + "…";
    try {
      const data = initial ? await initial : await fetchYear(selected, next);
      if (!data) throw Error("API");
      if (token !== generation) return;
      const ids = [];
      for (const item of data.items) {
        if (
          Number(item.year) !== selected ||
          !recommend(item) ||
          seen.has(item.slug)
        )
          continue;
        const id = insert(item);
        if (id >= 0) {
          seen.add(item.slug);
          ids.push(id);
        }
      }
      if (ids.length) rail.insertAdjacentHTML("beforeend", window.cards(ids));
      page = next;
      const hasMore = page < Number(data.pagination?.totalPages || 0);
      status.textContent = seen.size
        ? seen.size + " phim năm " + selected
        : "Chưa có phim phù hợp trong trang này";
      more.hidden = !hasMore;
      more.textContent = "Xem thêm";
    } catch {
      if (token !== generation) return;
      status.textContent = "Không tải được phim năm " + selected + ". Thử lại.";
      more.textContent = "Thử lại";
      more.hidden = false;
    } finally {
      if (token === generation) {
        busy = false;
        more.disabled = false;
      }
    }
  }
  select.addEventListener("change", () => {
    year = Number(select.value);
    load(true);
  });
  more.addEventListener("click", () => load());
  load(true, firstPage);
  // The year choices come from the source, and exclude future release years.
  fetch("https://vsmov.com/api/nam", {
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const values = [
        ...new Set(
          (data?.data?.items || [])
            .map((x) => Number(x.slug))
            .filter((y) => Number.isInteger(y) && y >= 1870 && y <= 2026),
        ),
      ].sort((x, y) => y - x);
      if (!values.includes(2026)) values.unshift(2026);
      const old = String(year);
      select.replaceChildren(
        ...values.map((y) => new Option(String(y), String(y))),
      );
      select.value = old;
    })
    .catch(() => {});
}

async function home() {
  // Start downloads during the API round trip, then execute in V12 order.
  const scripts = [
    "selection",
    "collections",
    "experiences",
    "library",
    "motion",
  ];
  for (const name of scripts) {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "script";
    link.href = "/aurora/" + name + ".js?v=12.6";
    document.head.append(link);
  }
  const firstYearPage = fetchYear(2026, 1).catch(() => null);
  const cached = read("selectionTrending", null);
  const usable = (x) =>
    Array.isArray(x?.items) &&
    x.items.length >= 10 &&
    x.expires > Date.now() - 86400000;
  const early = window.auroraTrending;
  delete window.auroraTrending;
  delete window.auroraInitial;
  async function trending() {
    const responses = await Promise.allSettled(
      early ||
        [1, 2, 3].map(async (page) => {
          const r = await fetch(
            "https://vsmov.com/api/danh-sach/thinh-hanh?page=" + page,
            {
              credentials: "omit",
              cache: "no-store",
              signal: AbortSignal.timeout(6500),
            },
          );
          if (!r.ok) throw Error("HTTP " + r.status);
          return r.json();
        }),
    );
    // All settled results retain request order, independent of response latency.
    const ordered = responses
      .flatMap((p) =>
        p.status === "fulfilled" && Array.isArray(p.value?.items)
          ? p.value.items
          : [],
      )
      .filter(recommend);
    return [...new Map(ordered.map((m) => [m.slug, m])).values()].slice(0, 40);
  }
  let items = await trending();
  if (items.length >= 10) {
    const publicItems = items.map(
      ({
        name,
        slug,
        year,
        tmdb,
        poster_url,
        thumb_url,
        origin_name,
        modified,
        category,
        country,
      }) => ({
        name,
        slug,
        year,
        tmdb,
        poster_url,
        thumb_url,
        origin_name,
        modified,
        category,
        country,
      }),
    );
    if (
      publicItems.every(
        (m) => ![m.poster_url, m.thumb_url].some((u) => u?.includes("?")),
      )
    )
      write("selectionTrending", {
        expires: Date.now() + 180000,
        items: publicItems,
      });
  } else if (usable(cached)) items = cached.items;
  else {
    // Source failure: use recent actual API records, without an embedded catalog.
    const pages = await Promise.allSettled([1, 2, 3].map((n) => list(n)));
    const recent = pages
      .flatMap((p) => p.value?.items || [])
      .filter(recommend)
      .sort((a, b) => (b.tmdb?.vote_count || 0) - (a.tmdb?.vote_count || 0));
    items = [...new Map(recent.map((m) => [m.slug, m])).values()].slice(0, 40);
  }
  if (items.length < 10) throw Error("catalog");
  const rows = items.map(tuple),
    meta = items.map(metadata);
  // Only public movie fields survive a reload. Player URLs are never persisted.
  const favorites = read("favorites", []),
    history = read("history", []),
    profile = read("profile", {});
  const bySlug = new Map(rows.map((m, i) => [m[6], i]));
  function append(m) {
    if (!m || !valid(m[6])) return -1;
    if (!bySlug.has(m[6])) {
      bySlug.set(m[6], rows.length);
      rows.push(m);
      meta.push(["", "", "", ""]);
    }
    return bySlug.get(m[6]);
  }
  function insert(m) {
    let i = append(tuple(m));
    if (i >= 0 && m.category) meta[i] = metadata(m);
    return i;
  }
  for (const m of [
    ...favorites,
    ...history.map((h) => h.movie),
    ...(profile.refs || []),
  ])
    append(m);
  const ids = items.map((m, i) => i),
    byYear = ids.slice().sort((i, j) => items[j].year - items[i].year);
  const updates = items
    .map((m, i) => ({ i, time: m.modified?.time || "" }))
    .filter((x) => /^\d{4}-\d\d-\d\d/.test(x.time))
    .sort((a, b) => b.time.localeCompare(a.time));
  const groups = [
    [
      "Nhiều lượt bình chọn",
      ids
        .slice()
        .sort(
          (i, j) =>
            (items[j].tmdb?.vote_count || 0) - (items[i].tmdb?.vote_count || 0),
        )
        .slice(0, 10),
    ],
    ["Mới cập nhật", updates.slice(0, 10).map((x) => x.i)],
    ["Phim lẻ", ids.filter((i) => rows[i][2] === "movie")],
    ["Phim bộ", ids.filter((i) => rows[i][2] === "series")],
    [
      "Năm phát hành gần nhất",
      byYear.filter((i) => rows[i][1] === rows[byYear[0]][1]),
    ],
    [
      "Theo tên A–Z",
      ids
        .slice()
        .sort((i, j) => items[i].name.localeCompare(items[j].name, "vi")),
    ],
  ].filter((g) => g[1].length);
  const recent = updates.slice(0, 3).map(({ i, time }) => ({
    i,
    date: time.slice(0, 10).split("-").reverse().join("/"),
  }));
  function restore(k) {
    const v = read(k, {});
    const ref = (i) => append(v.refs?.[i]);
    if (k !== "profile")
      return (v.records || [])
        .map((x) => ({ ...x, i: ref(x.i) }))
        .filter((x) => x.i >= 0);
    if (!v.refs) return {};
    return {
      diary: v.diary
        .map((x) => ({ ...x, i: ref(x.i) }))
        .filter((x) => x.i >= 0),
      ratings: Object.fromEntries(
        Object.entries(v.ratings)
          .map(([i, n]) => [ref(i), n])
          .filter(([i]) => i >= 0),
      ),
      lists: Object.fromEntries(
        Object.entries(v.lists).map(([k, l]) => [
          k,
          l.map(ref).filter((i) => i >= 0),
        ]),
      ),
      progress: {},
    };
  }
  function persist(k, v) {
    const refs = {};
    function index(i) {
      refs[i] = rows[i];
    }
    if (k === "profile") {
      v.diary.forEach((x) => index(x.i));
      Object.keys(v.ratings).forEach(index);
      Object.values(v.lists).flat().forEach(index);
    } else v.forEach((x) => index(x.i));
    write(k, { ...(k === "profile" ? v : { records: v }), refs });
  }
  const state = (window.cinemaData = {
    movies: rows,
    groups,
    recent,
    meta,
    insert,
    ids,
    restore,
    persist,
    historyPanel,
    showDetail,
    search,
    saved: favorites.map(append).filter((i) => i >= 0),
    save: (indices) =>
      write(
        "favorites",
        indices.map((i) => rows[i]),
      ),
    profiles: restore("profile"),
    notes: restore("notes"),
    plan: restore("plan"),
    page: async (n) => {
      const r = await list(n);
      return {
        pages: r.pagination.totalPages,
        ids: r.items.filter((x) => valid(x.slug)).map(insert),
      };
    },
  });
  const extras = new Map();
  async function hydrate(i) {
    if (!rows[i]) return;
    const slug = rows[i][6];
    if (!extras.has(slug))
      extras.set(
        slug,
        film(slug)
          .then(({ movie }) => {
            meta[i] = metadata(movie);
            return meta[i];
          })
          .catch(() => {
            extras.delete(slug);
          }),
      );
    return extras.get(slug);
  }
  state.hydrate = hydrate;
  const queue = new Set();
  let busy = false;
  async function drain() {
    if (busy) return;
    busy = true;
    while (
      queue.size &&
      !document.hidden &&
      !document.body.classList.contains("watching")
    ) {
      const batch = [...queue].slice(0, 2);
      batch.forEach((i) => queue.delete(i));
      await Promise.all(batch.map(hydrate));
      await new Promise((r) => setTimeout(r, 400));
    }
    busy = false;
    window.refreshGenres?.();
    window.updateWorlds?.();
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && queue.size) drain();
  });
  // Classic scripts retain the V12 inline handlers and their original lexical scope.
  await Promise.all(scripts.map(loadScript));
  boot.remove();
  document.body.classList.remove("pending");
  setupYearSection(insert, firstYearPage);
  if (path[1] === "phim" && valid(path[2])) {
    const i = bySlug.get(path[2]) ?? insert((await film(path[2])).movie);
    window.detail(i);
  }
  document.addEventListener("cinema-return", () => {
    if (queue.size) drain();
  });

  // Hydrate only the current selection when a metadata-dependent panel is actually visited.
  const observer = new IntersectionObserver((entries) => {
    if (
      !entries.some((x) => x.isIntersecting) ||
      navigator.connection?.saveData
    )
      return;
    observer.disconnect();
    for (const i of ids) if (!meta[i][2]) queue.add(i);
    drain();
  });
  for (const el of document.querySelectorAll("#genres5,.u9"))
    observer.observe(el);
}
try {
  if (path[1] === "xem-phim") {
    document.body.replaceChildren(boot);
    document.body.classList.remove("pending");
    const early = window.auroraStart;
    delete window.auroraStart;
    const data =
      early?.slug === path[2]
        ? early.result.then((d) => d || film(path[2]))
        : film(path[2]);
    await (await import("./watch-130.js?v=13.0")).watch(path[2], data);
    boot.remove();
  } else await home();
} catch {
  document.body.classList.add("load-failed");
  boot.textContent = "Không tải được phim. Thử lại";
  boot.onclick = () => location.reload();
  document.body.append(boot);
}

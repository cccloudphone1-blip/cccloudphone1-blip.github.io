const movies = cinemaData.movies;
let current = 0,
  cat = "all",
  saved = cinemaData.saved;
const $ = (s) => document.querySelector(s);
const img = (m, wide = false) => m[wide ? 4 : 3];
function hero(i) {
  current = i;
  let m = movies[i];
  $(".back").style.backgroundImage =
    `url('${img(m, true)}'),radial-gradient(ellipse at 75% 30%,${["#98734c", "#536b85", "#a35b36", "#653c46"][i % 4]},transparent 65%),linear-gradient(135deg,#10151d,#343e50)`;
  $(".hero-content").innerHTML =
    `<div class="eyebrow">✦ CINEMA ORIGINAL SELECTION</div><h1>${m[0]}</h1><div>${m[1]}　·　${m[2] === "movie" ? "Phim lẻ" : "Phim bộ"}　·　<span style="color:#d8b887">CINEMA</span></div><p>${m[5]}</p><div class="actions"><button class="primary" onclick="detail(${i})">▶ Khám phá phim</button><button class="glass" onclick="save(${i})">＋ Danh sách</button></div>`;
  $(".hero-content").animate(
    [
      { opacity: 0, transform: "translateY(15px)" },
      { opacity: 1, transform: "translateY(0)" },
    ],
    { duration: 500 },
  );
  $(".dots").innerHTML = [0, 1, 2, 3]
    .map(
      (n) =>
        `<button aria-label="Phim ${n + 1}" class="${n === i ? "on" : ""}" onclick="hero(${n})"></button>`,
    )
    .join("");
}
function cards(list) {
  return (
    list
      .map((i, j) => {
        let m = movies[i];
        return `<button class="movie" onclick="detail(${i})"><div class="poster"><img loading="${j === 0 ? "eager" : "lazy"}" src="${img(m)}" alt="" onerror="this.style.display='none';this.parentNode.dataset.title=this.closest('.movie').querySelector('b').textContent" ><span>${m[2] === "movie" ? "PHIM LẺ" : "PHIM BỘ"}</span></div><b>${m[0]}</b><small>${m[1]} · Cinema</small></button>`;
      })
      .join("") || "<p>Chưa có phim trong danh sách.</p>"
  );
}
function setCat(c, scroll = true) {
  cat = c;
  let b = $(`[data-cat="${c}"]`);
  glassTarget(b);
  $("#railTitle").textContent = {
    all: "Đang được yêu thích",
    movie: "Phim lẻ tuyển chọn",
    series: "Phim bộ tuyển chọn",
    saved: "Danh sách của bạn",
  }[c];
  $("#rail").innerHTML = cards(
    movies
      .map((m, i) => i)
      .filter((i) =>
        c === "saved"
          ? saved.includes(i)
          : cinemaData.ids.includes(i) && (c === "all" || movies[i][2] === c),
      ),
  );
  if (scroll)
    $("#railTitle").scrollIntoView({ behavior: "smooth", block: "center" });
}
function save(i) {
  let has = saved.includes(i);
  saved = has ? saved.filter((n) => n !== i) : [...saved, i];
  try {
    cinemaData.save(saved);
  } catch {}
  let t = document.createElement("div");
  t.className = "toast";
  t.textContent = has ? "Đã bỏ khỏi danh sách" : "Đã thêm vào danh sách";
  document.body.append(t);
  setTimeout(() => t.remove(), 1800);
  if (cat === "saved") setCat(cat, false);
}
function detail(i) {
  cinemaData.showDetail(i);
}
function closeModal() {
  $("#overlay").hidden = true;
}
function searchOpen() {
  $("#overlay").hidden = false;
  $("#modal").innerHTML =
    '<button class="glass close" onclick="closeModal()">✕</button><h2>Tìm kiếm phim</h2><input id="q" placeholder="Tên phim…" oninput="results(this.value)"><div id="results"></div>';
  results("");
  $("#q").focus();
}
function results(q) {
  cinemaData.search(q);
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
});
window.addEventListener("resize", () => setCat(cat, false));
let glassState;
function glassTarget(b) {
  if (!glassState) return;
  const g = glassState;
  g.target = b.offsetLeft + b.offsetWidth / 2;
  g.width = b.offsetWidth - 2;
  g.buttons.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  if (!g.ready) {
    g.x = g.target;
    g.w = g.width;
    g.ready = true;
  }
}
function initGlass() {
  const tabs = $(".tabs"),
    drop = $(".drop"),
    buttons = [...tabs.querySelectorAll("button")];
  const g = (glassState = {
    buttons,
    x: 0,
    w: 80,
    target: 0,
    width: 80,
    v: 0,
    vw: 0,
    scale: 1,
    vs: 0,
    held: false,
    ready: false,
  });
  const mobile = matchMedia("(max-width:700px)");
  function place() {
    if (mobile.matches) {
      document.body.append(tabs);
    } else {
      $("nav").insertBefore(tabs, $("nav>.glass"));
    }
    glassTarget(buttons.find((b) => b.dataset.cat === cat) || buttons[0]);
  }
  place();
  mobile.addEventListener("change", place);
  let pid = null,
    start = 0,
    moved = false,
    initial = null;
  const local = (e) => e.clientX - tabs.getBoundingClientRect().left;
  function nearest(x) {
    return buttons.reduce((a, b) =>
      Math.abs(b.offsetLeft + b.offsetWidth / 2 - x) <
      Math.abs(a.offsetLeft + a.offsetWidth / 2 - x)
        ? b
        : a,
    );
  }
  tabs.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || pid !== null) return;
    pid = e.pointerId;
    start = local(e);
    moved = false;
    initial = e.target.closest("button") || nearest(start);
    g.held = true;
    tabs.classList.add("dragging");
    tabs.setPointerCapture(pid);
    e.preventDefault();
  });
  tabs.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pid) return;
    let x = local(e);
    if (Math.abs(x - start) > 4) moved = true;
    if (moved) {
      g.target = Math.max(
        g.width * 0.38,
        Math.min(tabs.clientWidth - g.width * 0.38, x),
      );
      g.width = nearest(x).offsetWidth - 2;
    }
  });
  function finish(e, cancel = false) {
    if (e.pointerId !== pid) return;
    const b = cancel
      ? buttons.find((b) => b.dataset.cat === cat)
      : moved
        ? nearest(local(e))
        : initial;
    pid = null;
    g.held = false;
    tabs.classList.remove("dragging");
    if (b) setCat(b.dataset.cat, !cancel && b.dataset.cat !== cat);
  }
  tabs.addEventListener("pointerup", (e) => finish(e));
  tabs.addEventListener("pointercancel", (e) => finish(e, true));
  tabs.addEventListener("lostpointercapture", (e) => finish(e, true));
  buttons.forEach((b) =>
    b.addEventListener("click", (e) => {
      if (e.detail === 0) setCat(b.dataset.cat);
    }),
  );
  let last = performance.now();
  function frame(now) {
    if (document.body.classList.contains("watching")) {
      document.addEventListener(
        "cinema-return",
        () => requestAnimationFrame(frame),
        { once: true },
      );
      return;
    }
    let dt = Math.min((now - last) / 1000, 0.025);
    last = now;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function spring(key, vel, target, k, d) {
      g[vel] += (target - g[key]) * k * dt;
      g[vel] *= Math.exp(-d * dt);
      g[key] += g[vel] * dt;
      if (reduced) {
        g[key] = target;
        g[vel] = 0;
      }
    }
    spring("x", "v", g.target, g.held ? 650 : 320, g.held ? 35 : 22);
    spring("w", "vw", g.width, 320, 24);
    spring("scale", "vs", g.held ? 1.35 : 1, 420, 24);
    let stretch = g.held ? Math.min(Math.abs(g.v) / 1800, 0.18) : 0;
    drop.style.width = Math.max(1, g.w) + "px";
    drop.style.transform = `translateX(${g.x - g.w / 2}px) scale(${g.scale + stretch},${g.scale - stretch * 0.65})`;
    if (!document.hidden) requestAnimationFrame(frame);
    else
      document.addEventListener(
        "visibilitychange",
        () => {
          last = performance.now();
          requestAnimationFrame(frame);
        },
        { once: true },
      );
  }
  requestAnimationFrame(frame);
}
let swipe = null;
$(".hero").addEventListener("pointerdown", (e) => {
  if (e.target.closest("button")) return;
  swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
$(".hero").addEventListener("pointerup", (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  let dx = e.clientX - swipe.x,
    dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3)
    hero((current + (dx < 0 ? 1 : 3)) % 4);
});
$(".hero").addEventListener("pointercancel", () => (swipe = null));

initGlass();
hero(0);
setCat("all", false);
$("#rail2").innerHTML = cards(cinemaData.ids.slice(8, 20));
$("#editImg").src = img(movies[1], true);
setInterval(() => {
  if (
    !document.hidden &&
    !document.body.classList.contains("watching") &&
    $("#overlay").hidden &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    hero((current + 1) % 4);
}, 10000);

const art = (i, wide = true) =>
  `<img loading="lazy" src="${img(movies[i], wide)}" alt="" onerror="this.hidden=true">`;
cinemaData.historyPanel();
window.addEventListener("pageshow", cinemaData.historyPanel);
$("#rankRail").innerHTML = cinemaData.ids
  .slice(0, 10)
  .map(
    (i, j) =>
      `<button class="rankitem" aria-label="${movies[i][0]}" onclick="detail(${i})"><em>${j + 1}</em>${art(i, false)}</button>`,
  )
  .join("");
const worlds = cinemaData.groups
  .slice(0, 4)
  .map(([name, ids]) => [name, ids[0], ids]);
$("#worlds").innerHTML = worlds
  .map(
    (w, j) =>
      `<button class="world" onclick="worldOpen(${j})">${art(w[1])}<strong>${w[0]}</strong><small>Khám phá →</small></button>`,
  )
  .join("");
function worldOpen(j) {
  $("#overlay").hidden = false;
  $("#modal").innerHTML =
    `<button class="glass close" onclick="closeModal()">✕</button><h2>${worlds[j][0]}</h2><div class="rail">${cards(worlds[j][2])}</div>`;
}
$("#feature").insertAdjacentHTML("afterbegin", art(1));
$("#seriesRail").innerHTML = cards(
  cinemaData.ids.filter((i) => movies[i][2] === "series").slice(0, 12),
);
$("#discover").innerHTML = cards(cinemaData.ids);
const moodData = cinemaData.groups.slice(0, 4);
function mood(j) {
  $("#moodRail").innerHTML = cards(moodData[j][1]);
  $("#moods")
    .querySelectorAll("button")
    .forEach((b, i) => b.setAttribute("aria-pressed", i === j));
}
$("#moods").innerHTML = moodData
  .map((m, j) => `<button class="glass" onclick="mood(${j})">${m[0]}</button>`)
  .join("");
mood(0);
setCat("all", false);
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("reveal");
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.12 },
  );
  document.querySelectorAll("main .section").forEach((s) => io.observe(s));
}

(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const modal = $("#modal"),
    overlay = $("#overlay");
  let motion,
    origin = null,
    activeFilm = 0;
  window.livingPlayer = (i) => (location.href = "/xem-phim/" + movies[i][6]);
  const searchBase = searchOpen;
  searchOpen = function () {
    motion?.cancel();
    origin = null;
    searchBase();
    $("#q").classList.add("living-search");
    $("#q").placeholder = "Tìm tên phim trong toàn kho…";
    results("");
  };
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "k") {
      e.preventDefault();
      searchOpen();
    }
    if (e.key === "Enter" && document.activeElement?.id === "q")
      $("#results button")?.click();
  });
  const a = document.createElement("div");
  a.className = "living-ambient";
  document.body.prepend(a);
  const sets = [
    ["Sắc màu của ký ức", "COSMOS / 01", 0],
    ["Những thế giới xa xôi", "ARE.NA / 02", 1],
    ["Chuyện kể bằng ánh sáng", "NOTEBOOK / 03", 2],
    ["Một đêm thật chậm", "AMBIENT / 04", 3],
  ];
  section4(
    `<div class="eyebrow">VISUAL JOURNAL / 13</div><h2 style="font-family:Playfair Display,Georgia">Điện ảnh bằng cảm giác</h2><p>Khám phá những khung hình, màu sắc và câu chuyện.</p><div class="living-grid">${sets.map(([n, k, i]) => `<button style="background-image:linear-gradient(0deg,#090a0de8,transparent),url('${img(movies[i], true)}')" onclick="detail(${i})"><small>${k}</small><strong>${n}</strong></button>`).join("")}</div>`,
  );
  document.addEventListener(
    "pointermove",
    (e) => {
      let d = $(".drop");
      if (!d) return;
      let r = d.getBoundingClientRect();
      d.style.setProperty(
        "--lx",
        Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)) +
          "%",
      );
      d.style.setProperty(
        "--ly",
        Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100)) +
          "%",
      );
    },
    { passive: true },
  );
})();
(() => {
  let match = 0;
  const colors = ["#d99b55", "#557aab", "#9b545e", "#729080", "#b4a3d0"];
  const labels = [
    "Hổ phách",
    "Đêm xanh",
    "Đỏ điện ảnh",
    "Xanh rêu",
    "Tím hoài niệm",
  ];
  const section = section4(
    `<div class="eyebrow">CONTINUUM / 14</div><h2>Điện ảnh trong chuyển động</h2><div class="v7flow" id="flow7">${movies.map((m, i) => `<button onclick="detail(${i})"><img loading="lazy" src="${img(m)}" alt=""><p>${m[0]}</p></button>`).join("")}</div><div class="v7actions"><button id="prev7">←</button><button id="next7">→</button></div><div class="v7grid"><div class="v7panel"><div class="eyebrow">MATCH</div><h2>Tìm phim hợp gu</h2><div class="v7match" id="match7"></div><div class="v7actions"><button id="skip7">← Bỏ qua</button><button id="like7">Lưu phim ♥</button></div></div><div class="v7panel"><div class="eyebrow">SPECTRUM</div><h2>Điện ảnh qua sắc màu</h2><p>Chọn màu nhấn và khám phá một nhóm phim</p><div>${colors.map((c, i) => `<button data-color7="${i}"><span class="v7swatch" style="background:${c}"></span>${labels[i]}</button>`).join("")}</div><div id="spectrum7" class="rail"></div></div><div class="v7panel"><div class="eyebrow">MEMORY</div><h2>90 ngày điện ảnh</h2><div id="memory7" class="v7heat"></div><p id="memorytext7"></p></div><div class="v7panel"><div class="eyebrow">TICKET</div><h2>Vé lưu niệm</h2><div id="tickets7"></div></div><div class="v7panel v7wrap"><div class="eyebrow">WRAPPED</div><h2>Năm điện ảnh của bạn</h2><div id="wrapped7"></div></div></div>`,
  );
  const flow = $("#flow7");
  function focus() {
    let x = flow.getBoundingClientRect().left + flow.clientWidth / 2;
    [...flow.children].forEach((b) => {
      let r = b.getBoundingClientRect();
      b.classList.toggle(
        "center7",
        Math.abs(r.left + r.width / 2 - x) < r.width / 2,
      );
    });
  }
  flow.addEventListener("scroll", focus, { passive: true });
  $("#prev7").onclick = () =>
    flow.scrollBy({
      left: -flow.children[0].offsetWidth - 18,
      behavior: "smooth",
    });
  $("#next7").onclick = () =>
    flow.scrollBy({
      left: flow.children[0].offsetWidth + 18,
      behavior: "smooth",
    });
  focus();
  function showMatch() {
    let m = movies[match];
    $("#match7").innerHTML = `<img src="${img(m)}" alt=""><h3>${m[0]}</h3>`;
  }
  function next(like) {
    if (like && !saved.includes(match)) save(match);
    match = (match + 1) % movies.length;
    showMatch();
  }
  $("#skip7").onclick = () => next(false);
  $("#like7").onclick = () => next(true);
  let start;
  const card = $("#match7");
  card.onpointerdown = (e) => {
    start = e.clientX;
    card.setPointerCapture(e.pointerId);
  };
  card.onpointermove = (e) => {
    if (start != null)
      card.style.transform = `translateX(${(e.clientX - start) * 0.45}px) rotate(${(e.clientX - start) * 0.06}deg)`;
  };
  card.onpointerup = (e) => {
    if (start != null && Math.abs(e.clientX - start) > 45)
      next(e.clientX > start);
    start = null;
    card.style.transform = "";
  };
  card.onpointercancel = () => {
    start = null;
    card.style.transform = "";
  };
  showMatch();
  function spectrum(i) {
    section.style.setProperty("--ambient", colors[i]);
    section
      .querySelectorAll("[data-color7]")
      .forEach((b, j) => b.setAttribute("aria-pressed", i === j));
    $("#spectrum7").innerHTML = cards(
      all4.filter((n) => n % colors.length === i),
    );
  }
  section
    .querySelectorAll("[data-color7]")
    .forEach((b) => (b.onclick = () => spectrum(+b.dataset.color7)));
  spectrum(0);
  function stats() {
    let d = personal4.diary || [],
      now = new Date(),
      year = now.getFullYear(),
      y = d.filter((x) => x.date.startsWith(String(year)));
    $("#memory7").innerHTML = Array.from({ length: 90 }, (_, i) => {
      let t = new Date(now);
      t.setDate(t.getDate() - 89 + i);
      let day = t.toISOString().slice(0, 10),
        n = d.filter((x) => x.date === day).length;
      return `<span title="${day}: ${n} phim" style="${n ? "background:#c9ab78;opacity:" + Math.min(1, 0.4 + n * 0.2) : ""}"></span>`;
    }).join("");
    $("#memorytext7").textContent = d.length + " lượt xem đã ghi nhật ký";
    $("#tickets7").innerHTML =
      d
        .slice(-3)
        .reverse()
        .map(
          (x) =>
            `<div class="v7ticket"><small>ADMIT ONE · ${esc4(x.date)}</small><h3>${esc4(movies[x.i]?.[0] || "Cinema")}</h3><small>H0SYH0AΠG CINEMA</small></div>`,
        )
        .join("") || "Ghi nhật ký một phim để nhận vé.";
    $("#wrapped7").innerHTML =
      `<strong>${y.length}</strong><p>lượt xem trong ${year}</p><p>${new Set(y.map((x) => x.i)).size} phim khác nhau · ${saved.length} phim đã lưu</p>`;
  }
  const old = profile4;
  profile4 = function () {
    old();
    stats();
  };
  stats();
  const modal = $("#modal");
})();

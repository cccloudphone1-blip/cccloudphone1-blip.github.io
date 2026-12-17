const meta4 = cinemaData.meta;
const personal4 = {
  ratings: {},
  diary: [],
  lists: {},
  progress: {},
  ...cinemaData.profiles,
};
function persist4() {
  cinemaData.persist("profile", personal4);
}
const esc4 = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function section4(html) {
  let e = document.createElement("section");
  e.className = "section";
  e.innerHTML = html;
  $("main").append(e);
  return e;
}
const all4 = movies.map((_, i) => i);
const day4 = new Date().getDate() % movies.length;
section4(
  `<div class="eyebrow">THE DAILY EDIT / 07</div><div class="v4editor" style="background-image:url('${img(movies[day4], true)}'),linear-gradient(120deg,#55463d,#151923)"><div><div class="eyebrow">PHIM CỦA NGÀY</div><h2 class="v4logo">${movies[day4][0]}</h2><p>${movies[day4][5]} Một lựa chọn để khám phá cách điện ảnh kể chuyện bằng hình ảnh, nhịp điệu và cảm xúc.</p><button class="primary" onclick="detail(${day4})">Khám phá</button></div></div>`,
);
const groups4 = cinemaData.groups;
section4(
  `<div class="eyebrow">CURATED WORLDS / 08</div><h2>Những thế giới điện ảnh</h2><div class="v4grid">${groups4.map((g, j) => `<button class="v4tile" style="min-height:150px;background:linear-gradient(0deg,#101116,#10111633),url('${img(movies[g[1][0]], true)}') center/cover" onclick="collection4(${j})"><b>${g[0]}</b>${g[1].length} phim · Khám phá →</button>`).join("")}</div>`,
);
function collection4(j) {
  let g = groups4[j];
  $("#overlay").hidden = false;
  $("#modal").innerHTML =
    `<button class="glass close" onclick="closeModal()">✕</button><div class="v4editor" style="background-image:url('${img(movies[g[1][0]], true)}')"><div><h2>${g[0]}</h2></div></div><div class="v4row"><button onclick="collectionSort4(${j})">Theo năm phát hành</button></div><div class="rail" id="collectionCards4">${cards(g[1])}</div>`;
}
function collectionSort4(j) {
  $("#collectionCards4").innerHTML = cards(
    [...groups4[j][1]].sort((a, b) => movies[a][1] - movies[b][1]),
  );
}
section4(
  `<div class="eyebrow">LATEST UPDATES / 09</div><h2>Lịch cập nhật</h2><p class="v4hint">Phim mới cập nhật trong bộ sưu tập.</p><div class="v4grid">${cinemaData.recent.map(({ i, date }) => `<button class="v4tile" onclick="detail(${i})"><b>${date}</b>${movies[i][0]}<p>${movies[i][1]}</p></button>`).join("")}</div>`,
);
section4(
  `<div class="eyebrow">YOUR CINEMA / 10</div><div class="v4panel" id="profile4"></div>`,
);
function profile4() {
  let d = personal4.diary;
  $("#profile4").innerHTML =
    `<h2>Rạp phim của bạn</h2><div class="v4grid"><div class="v4tile"><b>${saved.length}</b>Đã lưu</div><div class="v4tile"><b>${d.length}</b>Nhật ký</div><div class="v4tile"><b>${Object.keys(personal4.ratings).length}</b>Đánh giá</div></div><h3>4 phim yêu thích</h3><div class="rail">${cards(
      Object.keys(personal4.ratings)
        .sort((a, b) => personal4.ratings[b] - personal4.ratings[a])
        .slice(0, 4)
        .map(Number),
    )}</div><h3>Nhật ký xem</h3>${
      d
        .slice(-8)
        .reverse()
        .map((x) => `<p>${esc4(x.date)} · ${movies[x.i][0]}</p>`)
        .join("") || "<p>Chưa có nhật ký.</p>"
    }<h3>Bộ sưu tập cá nhân</h3><div class="v4row"><button onclick="newList4()">＋ Tạo bộ sưu tập</button></div>${Object.entries(
      personal4.lists,
    )
      .map(([n, l]) => `<h4>${esc4(n)}</h4><div class="rail">${cards(l)}</div>`)
      .join(
        "",
      )}<h3>Tổng kết ${new Date().getFullYear()}</h3><p>${d.filter((x) => x.date.startsWith(String(new Date().getFullYear()))).length} lượt ghi nhật ký trong năm · ${Object.keys(personal4.progress).length} phim có tiến độ.</p>`;
}
function newList4() {
  let n = prompt("Tên bộ sưu tập");
  if (n && n.trim() && !Object.hasOwn(personal4.lists, n)) {
    Object.defineProperty(personal4.lists, n, {
      value: [],
      enumerable: true,
      writable: true,
      configurable: true,
    });
    persist4();
    profile4();
  }
}
function addList4(i) {
  let n = prompt(
    "Tên bộ sưu tập",
    Object.keys(personal4.lists)[0] || "Yêu thích",
  );
  if (!n) return;
  if (!Object.hasOwn(personal4.lists, n))
    Object.defineProperty(personal4.lists, n, {
      value: [],
      enumerable: true,
      writable: true,
    });
  if (!personal4.lists[n].includes(i)) personal4.lists[n].push(i);
  persist4();
  profile4();
}
function rate4(i, n) {
  personal4.ratings[i] = n;
  persist4();
  profile4();
  detail(i);
}
function log4(i) {
  personal4.diary.push({ i, date: new Date().toISOString().slice(0, 10) });
  persist4();
  profile4();
  alert("Đã ghi nhật ký");
}
const oldSave4 = save;
save = function (i) {
  oldSave4(i);
  profile4();
};
profile4();
const discover4 = $("#discover");
discover4.insertAdjacentHTML(
  "beforebegin",
  `<div class="v4row"><button onclick="layout4('poster')">Poster</button><button onclick="layout4('wide')">Ảnh ngang</button><button onclick="layout4('list')">Danh sách</button><button onclick="layout4('masonry')">Masonry</button></div>`,
);
function layout4(t) {
  discover4.className = "discover-grid " + (t === "poster" ? "" : "v4" + t);
  discover4.innerHTML = cards(all4);
}
const oldHero4 = hero;
hero = function (i) {
  oldHero4(i);
  $(".hero h1").classList.add("v4logo");
  $(".hero-content span").textContent = "CINEMA";
};
hero(current);
$("#rankRail")
  .querySelectorAll(".rankitem")
  .forEach((b, j) => {
    let x = document.createElement("strong");
    x.textContent = b.getAttribute("aria-label");
    b.append(x);
  });
let drag4 = null;
document.addEventListener("pointerdown", (e) => {
  let r = e.target.closest(".rail,#rankRail");
  if (!r || e.pointerType !== "mouse" || e.button !== 0) return;
  drag4 = { r, x: e.clientX, left: r.scrollLeft, moved: false };
});
document.addEventListener("pointermove", (e) => {
  if (!drag4) return;
  let d = e.clientX - drag4.x;
  if (Math.abs(d) > 5) drag4.moved = true;
  if (drag4.moved) {
    drag4.r.scrollLeft = drag4.left - d;
    e.preventDefault();
  }
});
let suppress4 = 0;
document.addEventListener("pointerup", () => {
  if (drag4?.moved) suppress4 = performance.now() + 250;
  drag4 = null;
});
document.addEventListener(
  "click",
  (e) => {
    if (performance.now() < suppress4 && e.target.closest(".rail,#rankRail")) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  },
  true,
);
document.addEventListener("dragstart", (e) => {
  if (e.target.closest(".rail,#rankRail")) e.preventDefault();
});

const palette5 = [
  "#b47a43",
  "#536d8a",
  "#a35b36",
  "#653c46",
  "#477b76",
  "#706b4a",
  "#667b90",
  "#ac613b",
  "#55745c",
  "#805c64",
];
const hero5 = hero;
hero = function (i) {
  hero5(i);
  document.documentElement.style.setProperty(
    "--ambient",
    palette5[i % palette5.length],
  );
};
hero(current);
const studio5 = section4(
  `<div class="eyebrow">CINEMA SPACE / 11</div><h2>Không gian của bạn</h2><div class="v5grid"><button class="v5tile" onclick="detail(${day4})">${art(day4)}<small>PHIM CỦA NGÀY</small><strong>${movies[day4][0]}</strong><p>${movies[day4][5]}</p></button><button class="v5tile" onclick="document.querySelector('#profile4').scrollIntoView({behavior:'smooth'})"><small>NHẬT KÝ</small><strong id="v5count">0</strong><span>Phim đã ghi lại →</span></button><button class="v5tile" onclick="searchOpen()"><small>KHÁM PHÁ</small><strong>Đi tìm câu chuyện.</strong></button><button class="v5tile" onclick="collection4(1)"><small>BỘ SƯU TẬP</small><strong>${groups4[1][0]}</strong></button><button class="v5tile" onclick="setCat('saved')"><small>THƯ VIỆN</small><strong>Phim đã lưu</strong></button></div>`,
);
document
  .querySelector("main")
  .insertBefore(studio5, document.querySelector("main").children[1]);
const profile5 = profile4;
profile4 = function () {
  profile5();
  $("#v5count").textContent = personal4.diary.length;
};
profile4();
const genres5 = ["Tất cả", ...new Set(meta4.map((a) => a[2]).filter(Boolean))];
const chart5 = section4(
  `<div class="eyebrow">DISCOVERY INDEX / 12</div><h2>Khám phá theo gu</h2><div class="v5chips" id="genres5">${genres5.map((g, j) => `<button aria-pressed="${j === 0}" onclick="genre5(${j})">${g}</button>`).join("")}</div><div class="rail" id="genreRail5" style="margin-top:20px"></div>`,
);
function genre5(j) {
  $("#genreRail5").innerHTML = cards(
    all4.filter(
      (i) => j === 0 || meta4[i][2].split(" · ").includes(genres5[j]),
    ),
  );
  $("#genres5")
    .querySelectorAll("button")
    .forEach((b, k) => b.setAttribute("aria-pressed", k === j));
}
genre5(0);

function refreshGenres() {
  const current = $("#genres5 [aria-pressed=true]")?.innerHTML;
  genres5.splice(
    1,
    Infinity,
    ...new Set(meta4.flatMap((row) => row[2].split(" · ")).filter(Boolean)),
  );
  $("#genres5").innerHTML = genres5
    .map(
      (g, j) =>
        `<button aria-pressed="${j === 0}" onclick="genre5(${j})">${g}</button>`,
    )
    .join("");
  genre5(Math.max(0, genres5.indexOf(current)));
}
function person5(name) {
  $("#modal").innerHTML =
    `<button class="glass close" onclick="closeModal()">✕</button><div class="eyebrow">FILMOGRAPHY / CINEMA</div><h2>${esc4(name)}</h2><p>Phim có trong thư viện</p><div class="rail">${cards(all4.filter((i) => meta4[i].slice(0, 2).some((a) => a.includes(name))))}</div>`;
}

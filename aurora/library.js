(() => {
  const norm = (x) =>
    String(x ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  const index = movies.map((m, i) => ({
    i,
    title: norm(m[0]),
    year: Number(m[1]),
    type: m[2],
  }));
  let limit = 24;
  const el = section4(
    `<div class="atlas"><div class="eyebrow">ATLAS / 15 · THƯ VIỆN</div><h2 style="font-family:Playfair Display,serif">Cả một thế giới để khám phá.</h2><p>Đang hiển thị ${movies.length} phim.</p><div class="atlas-controls"><input id="atlasQ" type="search" placeholder="Tìm tên phim…" aria-label="Tìm phim"><select id="atlasType" aria-label="Loại phim"><option value="">Mọi loại phim</option><option value="movie">Phim lẻ</option><option value="series">Phim bộ</option></select><select id="atlasYear" aria-label="Thời kỳ"><option value="0">Mọi thời kỳ</option><option value="2020">2020 trở đi</option><option value="2010">2010–2019</option></select><select id="atlasSort" aria-label="Sắp xếp"><option value="new">Mới nhất</option><option value="az">Tên A–Z</option><option value="old">Cũ nhất</option></select><button id="atlasRandom">✦ Phim ngẫu nhiên</button></div><div class="atlas-status" id="atlasStatus" aria-live="polite"></div><div class="atlas-grid" id="atlasGrid"></div><button class="atlas-more" id="atlasMore">Xem thêm phim</button></div>`,
  );
  function render(reset = true) {
    if (reset) limit = 24;
    let q = norm($("#atlasQ").value),
      t = $("#atlasType").value,
      y = +$("#atlasYear").value,
      sort = $("#atlasSort").value;
    let list = index.filter(
      (m) =>
        m.title.includes(q) &&
        (!t || m.type === t) &&
        (!y || (m.year >= y && (y !== 2010 || m.year < 2020))),
    );
    list.sort((a, b) =>
      sort === "az"
        ? a.title.localeCompare(b.title, "vi")
        : sort === "old"
          ? a.year - b.year
          : b.year - a.year,
    );
    $("#atlasGrid").innerHTML = cards(list.slice(0, limit).map((m) => m.i));
    $("#atlasStatus").textContent =
      `${Math.min(limit, list.length)} / ${list.length} phim`;
    $("#atlasMore").hidden = limit >= list.length;
  }
  let timer;
  $("#atlasQ").addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(render, 100);
  });
  for (const id of ["atlasType", "atlasYear", "atlasSort"])
    $("#" + id).onchange = () => render();
  $("#atlasMore").onclick = () => {
    limit += 24;
    render(false);
  };
  $("#atlasRandom").onclick = () =>
    detail(Math.floor(Math.random() * movies.length));
  render();
  document.addEventListener(
    "play",
    (e) => {
      if (e.target.tagName === "VIDEO")
        document.body.classList.add("atlas-playing");
    },
    true,
  );
  for (const event of ["pause", "ended", "emptied"])
    document.addEventListener(
      event,
      () => document.body.classList.remove("atlas-playing"),
      true,
    );
  new MutationObserver(() => {
    if ($("#overlay").hidden) document.body.classList.remove("atlas-playing");
  }).observe($("#overlay"), { attributes: true, attributeFilter: ["hidden"] });
  document.querySelectorAll("img").forEach((im) => {
    im.decoding = "async";
    if (!im.closest(".hero")) im.loading = "lazy";
  });
})();

(() => {
  const rows = movies.map((m, i) => ({
    i,
    m,
    get country() {
      return meta4[i][3] || "Chưa có thông tin";
    },
    get director() {
      return meta4[i][0];
    },
    get cast() {
      return meta4[i][1];
    },
    get genre() {
      return meta4[i][2];
    },
  }));
  const names = [
    "Atlas",
    "Timeline",
    "DNA",
    "Roulette",
    "Universe",
    "Exhibition",
    "Marathon",
    "Smart Filter",
  ];
  const root = section4(
    `<div class="u9"><div class="eyebrow">UNIVERSE / 16 · BEYOND THE FRAME</div><h2>Đi xa hơn một bộ phim.</h2><p>Tám cách khám phá điện ảnh. Thư viện · ${rows.length} phim.</p><div class="u9nav" role="group" aria-label="Chế độ khám phá">${names.map((n, i) => `<button data-u9="${i}" aria-pressed="${i === 0}">${n}</button>`).join("")}</div><div class="u9panel" id="u9panel"></div></div>`,
  );
  const panel = root.querySelector("#u9panel");
  let mode = 0,
    selected = 0,
    ex = 0,
    plan = [];
  try {
    plan = cinemaData.plan;
  } catch {}
  if (!Array.isArray(plan)) plan = [];
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  const opts = (a) =>
    [...new Set(a)]
      .filter(Boolean)
      .map((x) => `<option>${esc4(x)}</option>`)
      .join("");
  const grid = (a) => `<div class="u9grid">${cards(a.map((r) => r.i))}</div>`;
  const filters = () =>
    `<div class="u9controls"><input id="u9q" placeholder="Tên, diễn viên, đạo diễn"><select id="u9g"><option value="">Mọi thể loại</option>${opts(rows.map((r) => r.genre))}</select><select id="u9c"><option value="">Mọi quốc gia</option>${opts(rows.map((r) => r.country))}</select><select id="u9t"><option value="">Mọi loại</option><option value="movie">Phim lẻ</option><option value="series">Phim bộ</option></select><input id="u9y" type="number" placeholder="Từ năm" min="1900" max="2100"></div>`;
  function filtered() {
    let q = norm($("#u9q").value),
      g = $("#u9g").value,
      c = $("#u9c").value,
      t = $("#u9t").value,
      y = +$("#u9y").value;
    return rows.filter(
      (r) =>
        norm([r.m[0], r.director, r.cast].join(" ")).includes(q) &&
        (!g || g === r.genre) &&
        (!c || c === r.country) &&
        (!t || t === r.m[2]) &&
        (!y || +r.m[1] >= y),
    );
  }
  function show() {
    root
      .querySelectorAll("[data-u9]")
      .forEach((b) => b.setAttribute("aria-pressed", +b.dataset.u9 === mode));
    if (mode === 0) {
      panel.innerHTML =
        '<h3>Atlas · Điện ảnh thế giới</h3><p>Chọn quốc gia trên bản đồ cách điệu.</p><svg viewBox="0 0 600 230" width="100%" aria-hidden="true"><g fill="#343c49" stroke="#667080"><path d="M35 48L95 25 158 45 185 82 138 110 115 150 76 100Z M135 145L190 158 180 210 155 225Z M270 48L320 35 350 65 325 95 350 150 310 190 280 125 250 80Z M345 45L460 30 565 70 525 125 465 110 435 155 385 100Z M480 170L550 155 575 200 505 215Z"/></g><g fill="#d8b887"><circle cx="110" cy="75" r="8"/><circle cx="510" cy="87" r="8"/></g></svg><div class="u9controls" id="u9countries"></div><div id="u9out"></div>';
      let c = $("#u9countries");
      for (let n of [...new Set(rows.map((r) => r.country))]) {
        let b = document.createElement("button");
        b.textContent = n;
        b.onclick = () =>
          ($("#u9out").innerHTML = grid(rows.filter((r) => r.country === n)));
        c.append(b);
      }
      $("#u9out").innerHTML = grid(rows);
    } else if (mode === 1) {
      panel.innerHTML =
        "<h3>Timeline · Qua các thập niên</h3>" +
        [...new Set(rows.map((r) => Math.floor(+r.m[1] / 10) * 10))]
          .sort()
          .map(
            (y) =>
              `<div class="u9line"><div class="u9big">${y}s</div>${grid(rows.filter((r) => Math.floor(+r.m[1] / 10) * 10 === y))}</div>`,
          )
          .join("");
    } else if (mode === 2) {
      let counts = {};
      for (let d of personal4.diary) {
        let g = rows[d.i]?.genre;
        if (g) counts[g] = (counts[g] || 0) + 1;
      }
      let total = Object.values(counts).reduce((a, b) => a + b, 0);
      panel.innerHTML =
        "<h3>DNA · Gu điện ảnh của bạn</h3><p>Dựa trên nhật ký xem thực tế trên thiết bị này.</p>" +
        (total
          ? Object.entries(counts)
              .sort((a, b) => b[1] - a[1])
              .map(
                ([g, n]) =>
                  `<p>${esc4(g)} · ${Math.round((n / total) * 100)}%</p><div class="u9bar"><i style="width:${(n / total) * 100}%"></i></div>`,
              )
              .join("")
          : "<p>Chưa có nhật ký để phân tích.</p>");
    } else if (mode === 3 || mode === 7) {
      panel.innerHTML = `<h3>${mode === 3 ? "Roulette · Để điện ảnh chọn bạn" : "Smart Filter · Tìm đúng bộ phim"}</h3>${filters()}${mode === 3 ? '<button id="u9roll">✦ Chọn ngẫu nhiên</button>' : ""}<p id="u9count"></p><div id="u9out"></div>`;
      let update = () => {
        let a = filtered();
        $("#u9count").textContent = a.length + " phim phù hợp";
        $("#u9out").innerHTML = mode === 7 ? grid(a) : "";
      };
      panel
        .querySelectorAll("input,select")
        .forEach((e) => e.addEventListener("input", update));
      if (mode === 3)
        $("#u9roll").onclick = () => {
          let a = filtered();
          $("#u9out").innerHTML = a.length
            ? grid([a[Math.floor(Math.random() * a.length)]])
            : "<p>Không có phim phù hợp.</p>";
        };
      update();
    } else if (mode === 4) {
      let r = rows[selected];
      panel.innerHTML = `<h3>Universe · Mạng lưới điện ảnh</h3><select id="u9pick">${rows.map((x) => `<option value="${x.i}" ${x.i === selected ? "selected" : ""}>${esc4(x.m[0])}</option>`).join("")}</select><div class="u9line"><h2>${esc4(r.m[0])}</h2><p>${esc4(r.director)} · ${esc4(r.cast)}</p><h3>Cùng đạo diễn, diễn viên hoặc thể loại</h3>${grid(rows.filter((x) => x.i !== r.i && ["director", "genre", "cast"].some((k) => x[k] && x[k].split(" · ").some((a) => a && r[k].split(" · ").includes(a)))))}</div>`;
      $("#u9pick").onchange = (e) => {
        selected = +e.target.value;
        show();
        cinemaData.hydrate(selected).then(() => {
          if (mode === 4) show();
        });
      };
    } else if (mode === 5) {
      let r = rows[ex];
      panel.innerHTML = `<div class="u9ex" style="background-image:linear-gradient(0deg,#08090dee,transparent),url('${img(r.m, true)}')"><div class="eyebrow">EXHIBITION / ${ex + 1}</div><h2>${esc4(r.m[0])}</h2><p>${esc4(r.m[5])}</p><button id="u9detail">Xem tác phẩm</button></div><div class="u9controls"><button id="u9prev">← Trước</button><button id="u9next">Tiếp →</button></div>`;
      $("#u9detail").onclick = () => detail(r.i);
      $("#u9prev").onclick = () => {
        ex = (ex + rows.length - 1) % rows.length;
        show();
      };
      $("#u9next").onclick = () => {
        ex = (ex + 1) % rows.length;
        show();
      };
    } else {
      panel.innerHTML = `<h3>Marathon · Lịch xem của bạn</h3><div class="u9controls"><select id="u9film">${rows.map((r) => `<option value="${r.i}">${esc4(r.m[0])}</option>`).join("")}</select><input id="u9date" type="datetime-local" aria-label="Ngày giờ xem"><button id="u9add">Thêm lịch</button></div><div id="u9plan">${plan.map((p, i) => `<div class="u9line"><b>${esc4(movies[p.i]?.[0] || "Phim")}</b><p>${esc4(p.date.replace("T", " · "))}</p><button data-remove="${i}">Xóa</button></div>`).join("") || "<p>Chưa có lịch.</p>"}</div>`;
      const persist = () => {
        try {
          cinemaData.persist("plan", plan);
        } catch {}
        show();
      };
      $("#u9add").onclick = () => {
        let date = $("#u9date").value;
        if (!date) {
          $("#u9date").reportValidity();
          $("#u9date").focus();
          return;
        }
        plan.push({ i: +$("#u9film").value, date });
        plan.sort((a, b) => a.date.localeCompare(b.date));
        persist();
      };
      $("#u9date").required = true;
      panel.querySelectorAll("[data-remove]").forEach(
        (b) =>
          (b.onclick = () => {
            plan.splice(+b.dataset.remove, 1);
            persist();
          }),
      );
    }
  }
  root.querySelectorAll("[data-u9]").forEach(
    (b) =>
      (b.onclick = () => {
        mode = +b.dataset.u9;
        show();
        if (mode === 2 || mode === 4) {
          const held = mode;
          const work =
            held === 2
              ? [...new Set(personal4.diary.map((d) => d.i))]
              : [selected];
          (async () => {
            for (const i of work) {
              if (mode !== held) return;
              await cinemaData.hydrate(i);
            }
            if (mode === held) show();
          })();
        }
      }),
  );
  window.updateWorlds = () => {
    if (mode === 0) show();
  };
  show();
})();

(() => {
  const names = [
    "Sanctuary",
    "Galaxy",
    "Frames",
    "Studio",
    "Soundtrack",
    "Time Capsule",
    "Museum",
    "TV",
    "Atlas 3D",
    "Library",
  ];
  const root = section4(
    `<div class="inf10"><div class="eyebrow">INFINITY / 17 · YOUR CINEMA</div><h2>Điện ảnh, theo cách của bạn.</h2><p>Không gian cá nhân · thư viện</p><div class="infnav">${names.map((n, i) => `<button data-inf="${i}">${n}</button>`).join("")}</div><div class="infstage"></div></div>`,
  );
  const area = root.querySelector(".inf10"),
    panel = root.querySelector(".infstage");
  let mode = 0,
    film = 0,
    scene = 0,
    cleanup = () => {},
    notes = [];
  try {
    notes = cinemaData.notes;
  } catch {}
  if (!Array.isArray(notes)) notes = [];
  const pick = () =>
    `<select id="infPick">${movies.map((m, i) => `<option value="${i}" ${film === i ? "selected" : ""}>${esc4(m[0])}</option>`).join("")}</select>`;
  const grid = (ids) => `<div class="infgrid">${cards(ids)}</div>`;
  const ids = movies.map((_, i) => i);
  function show() {
    cleanup();
    cleanup = () => {};
    root
      .querySelectorAll("[data-inf]")
      .forEach((b) => b.setAttribute("aria-pressed", +b.dataset.inf === mode));
    let m = movies[film];
    if (mode === 0 || mode === 2 || mode === 6) {
      panel.innerHTML = `<div class="infscene" style="background-image:linear-gradient(0deg,#090a0dee,transparent),url('${img(m, true)}')"><div class="eyebrow">${names[mode]} / ${film + 1}</div><h2>${esc4(m[0])}</h2><p>${esc4(m[5])}</p></div><p>${pick()} <button id="infPrev">←</button> <button id="infNext">→</button> <button id="infOpen">Chi tiết phim</button></p>${mode === 0 ? '<button id="infLight">Đổi ánh sáng rạp</button> <button id="infFull">Toàn màn hình</button>' : mode === 2 ? "<p>Ảnh nền phim</p>" : "<p>Triển lãm tác phẩm theo thứ tự thư viện.</p>"}`;
      panel.querySelector("#infPrev").onclick = () => {
        film = (film + movies.length - 1) % movies.length;
        show();
      };
      panel.querySelector("#infNext").onclick = () => {
        film = (film + 1) % movies.length;
        show();
      };
      panel.querySelector("#infOpen").onclick = () => detail(film);
      if (mode === 0) {
        panel.querySelector("#infLight").onclick = () => {
          scene = (scene + 1) % 3;
          panel.style.background = ["#111318", "#33241b", "#14243a"][scene];
        };
        panel.querySelector("#infFull").onclick = () =>
          area.requestFullscreen?.().catch(() => {});
      }
    } else if (mode === 1 || mode === 8) {
      panel.innerHTML = `<h3>${mode === 1 ? "Mạng lưới điện ảnh" : "Quả địa cầu điện ảnh"}</h3><p>Kéo để xoay / di chuyển · cuộn để phóng to · chạm nút để khám phá.</p><canvas aria-label="Đồ thị tương tác"></canvas><div id="infResult"></div>`;
      const c = panel.querySelector("canvas"),
        ctx = c.getContext("2d");
      let angle = 0,
        zoom = 1,
        drag = null,
        points = [];
      function draw() {
        let w = c.clientWidth,
          h = c.clientHeight;
        c.width = w * devicePixelRatio;
        c.height = h * devicePixelRatio;
        ctx.scale(devicePixelRatio, devicePixelRatio);
        ctx.clearRect(0, 0, w, h);
        points = [];
        let r = Math.min(w, h) * 0.34 * zoom;
        ctx.strokeStyle = "#ffffff30";
        if (mode === 8) {
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
          ctx.stroke();
          for (let a = -2; a <= 2; a++) {
            ctx.beginPath();
            ctx.ellipse(
              w / 2,
              h / 2,
              r * Math.max(0.12, Math.abs(Math.cos(a * 0.65 + angle))),
              r,
              0,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
          }
          for (let a = -2; a <= 2; a++) {
            ctx.beginPath();
            ctx.ellipse(
              w / 2,
              h / 2 + (a * r) / 3,
              r * Math.sqrt(1 - (a * a) / 9),
              r * 0.14,
              0,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
          }
        }
        let list =
          mode === 8
            ? [
                ...new Map(
                  ids.filter((i) => meta4[i][3]).map((i) => [meta4[i][3], i]),
                ),
              ]
            : movies.map((m, i) => [m[0], i]);
        list.forEach(([label, i], j) => {
          let a = (j / list.length) * Math.PI * 2 + angle,
            x = w / 2 + Math.cos(a) * r,
            y = h / 2 + Math.sin(a) * r * 0.78;
          if (mode === 1) {
            ctx.beginPath();
            ctx.moveTo(w / 2, h / 2);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
          ctx.fillStyle = "#d8b887";
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = "11px Onest, sans-serif";
          ctx.fillStyle = "#eee";
          ctx.textAlign = "center";
          ctx.fillText(label.slice(0, 23), x, y + 21);
          points.push({ x, y, i });
        });
      }
      draw();
      c.onpointerdown = (e) => {
        drag = { x: e.clientX, a: angle };
        c.setPointerCapture(e.pointerId);
      };
      c.onpointermove = (e) => {
        if (drag) {
          angle = drag.a + (e.clientX - drag.x) * 0.012;
          draw();
        }
      };
      c.onpointerup = (e) => {
        if (drag && Math.abs(e.clientX - drag.x) < 8) {
          let r = c.getBoundingClientRect(),
            p = points.find(
              (p) =>
                Math.hypot(p.x - e.clientX + r.left, p.y - e.clientY + r.top) <
                28,
            );
          if (p)
            panel.querySelector("#infResult").innerHTML = grid(
              mode === 8
                ? ids.filter((i) => meta4[i][3] === meta4[p.i][3])
                : [p.i],
            );
        }
        drag = null;
      };
      c.onpointercancel = () => (drag = null);
      c.onwheel = (e) => {
        e.preventDefault();
        zoom = Math.max(0.55, Math.min(2, zoom - e.deltaY * 0.001));
        draw();
      };
      const ro = new ResizeObserver(draw);
      ro.observe(c);
      cleanup = () => ro.disconnect();
    } else if (mode === 3) {
      panel.innerHTML =
        '<h3>Studio · Cá nhân hóa</h3><p>Màu nhấn <input id="infColor" type="color" value="#d8b887"></p><p><button id="infLite">Chuyển chế độ hiệu năng</button> <button id="infReset">Khôi phục</button></p>';
      panel.querySelector("#infColor").oninput = (e) => {
        document.documentElement.style.setProperty(
          "--inf-accent",
          e.target.value,
        );
        document
          .querySelectorAll(".eyebrow")
          .forEach((x) => (x.style.color = e.target.value));
        localStorage.infColor = e.target.value;
      };
      panel.querySelector("#infLite").onclick = () =>
        document.body.classList.toggle("inf-lite");
      panel.querySelector("#infReset").onclick = () => {
        document
          .querySelectorAll(".eyebrow")
          .forEach((x) => (x.style.color = ""));
        delete localStorage.infColor;
        document.body.classList.remove("inf-lite");
      };
    } else if (mode === 4) {
      panel.innerHTML = `<h3>Soundtrack · Âm nhạc điện ảnh</h3>${pick()}<p>Khám phá nhạc phim qua tìm kiếm bên ngoài. Chưa có dữ liệu bài hát hoặc quyền phát nhạc tích hợp.</p><a style="color:#d8b887" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(m[0] + " official soundtrack")}">Tìm soundtrack chính thức ↗</a>`;
    } else if (mode === 5) {
      panel.innerHTML = `<h3>Time Capsule · Nhật ký ký ức</h3>${pick()}<p><textarea id="infNote" placeholder="Cảm nhận, câu thoại hoặc kỷ niệm…"></textarea></p><button id="infSave">Lưu ký ức</button><div>${notes
        .slice()
        .reverse()
        .map(
          (n) =>
            `<article><small>${esc4(n.date)} · ${esc4(movies[n.i]?.[0] || "Cinema")}</small><p>${esc4(n.text)}</p></article>`,
        )
        .join("")}</div>`;
      panel.querySelector("#infSave").onclick = () => {
        let text = panel.querySelector("#infNote").value.trim();
        if (text) {
          notes.push({
            i: film,
            text,
            date: new Date().toISOString().slice(0, 10),
          });
          try {
            cinemaData.persist("notes", notes);
          } catch {}
          show();
        }
      };
    } else if (mode === 7) {
      panel.innerHTML = `<h3>TV · Điều hướng màn hình lớn</h3><button id="infFull">Toàn màn hình</button>${grid(ids)}`;
      panel.querySelector("#infFull").onclick = () =>
        area.requestFullscreen?.().catch(() => {});
      const key = (e) => {
        if (
          !area.contains(document.activeElement) ||
          !["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)
        )
          return;
        let a = [...panel.querySelectorAll("button,.movie")],
          i = a.indexOf(document.activeElement);
        if (a.length) {
          e.preventDefault();
          a[
            (i +
              (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) +
              a.length) %
              a.length
          ].focus();
        }
      };
      document.addEventListener("keydown", key);
      cleanup = () => document.removeEventListener("keydown", key);
    } else {
      panel.innerHTML =
        '<h3>Library · Tìm kiếm nền</h3><input id="infQuery" placeholder="Tìm phim không dấu"><p id="infCount"></p><div id="infResults"></div><button id="infMore">Trang tiếp</button>';
      let page = 0,
        result = ids;
      const render = () => {
        panel.querySelector("#infCount").textContent =
          `${result.length} phim · trang ${page + 1}`;
        panel.querySelector("#infResults").innerHTML = grid(
          result.slice(page * 24, page * 24 + 24),
        );
        panel.querySelector("#infMore").disabled =
          (page + 1) * 24 >= result.length;
      };
      let worker, workerURL;
      try {
        worker = new Worker(
          (workerURL = URL.createObjectURL(
            new Blob(
              [
                `let data=[];const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/đ/g,'d');onmessage=e=>{if(Array.isArray(e.data)){data=e.data.map(norm);return}postMessage(data.flatMap((s,i)=>s.includes(norm(e.data))?[i]:[]))}`,
              ],
              { type: "text/javascript" },
            ),
          )),
        );
        worker.postMessage(movies.map((m) => m[0]));
        worker.onmessage = (e) => {
          result = e.data;
          page = 0;
          render();
        };
      } catch {}
      panel.querySelector("#infQuery").oninput = (e) => {
        if (worker) worker.postMessage(e.target.value);
        else {
          result = ids.filter((i) =>
            movies[i][0].toLowerCase().includes(e.target.value.toLowerCase()),
          );
          page = 0;
          render();
        }
      };
      panel.querySelector("#infMore").onclick = () => {
        page++;
        render();
      };
      cleanup = () => {
        worker?.terminate();
        if (workerURL) URL.revokeObjectURL(workerURL);
      };
      render();
    }
    let sel = panel.querySelector("#infPick");
    if (sel)
      sel.onchange = (e) => {
        film = +e.target.value;
        show();
      };
  }
  root.querySelectorAll("[data-inf]").forEach(
    (b) =>
      (b.onclick = () => {
        mode = +b.dataset.inf;
        show();
      }),
  );
  if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
    document.body.classList.add("inf-lite");
  if (localStorage.infColor)
    document
      .querySelectorAll(".eyebrow")
      .forEach((x) => (x.style.color = localStorage.infColor));
  show();
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.loading = "eager";
          io.unobserve(e.target);
        }
      }),
    { rootMargin: "250px" },
  );
  function watch() {
    document
      .querySelectorAll('img[loading="lazy"]')
      .forEach((i) => io.observe(i));
  }
  watch();
  new MutationObserver(watch).observe(area, { childList: true, subtree: true });
})();

(() => {
  const root = section4(
    `<div class="inf10"><div class="eyebrow">NATIVE / 18</div><h2>Thư viện không giới hạn.</h2><p>Tìm trong từng trang hoặc dùng ô tìm kiếm trên cùng để tìm toàn kho.</p><input id="v11q" placeholder="Tìm trong trang này"><button id="v11stress">Trang tiếp</button><button id="v11reset">Trang đầu</button><p id="v11count"></p><div class="virtual11" tabindex="0"><div style="position:relative"></div></div></div>`,
  );
  const q = root.querySelector("#v11q"),
    v = root.querySelector(".virtual11"),
    inner = v.firstElementChild,
    count = root.querySelector("#v11count");
  let data = cinemaData.ids.map((i) => ({ i, title: movies[i][0] })),
    result = data,
    cols = 1,
    frame = 0;
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  function draw() {
    frame = 0;
    cols = Math.max(1, Math.floor(v.clientWidth / 145));
    let h = 240,
      n = Math.ceil(result.length / cols);
    inner.style.height = n * h + "px";
    let a = Math.max(0, Math.floor(v.scrollTop / h) - 2),
      b = Math.min(n, Math.ceil((v.scrollTop + v.clientHeight) / h) + 2);
    inner.innerHTML = "";
    for (let r = a; r < b; r++) {
      let row = document.createElement("div");
      row.className = "virtual11row";
      row.style.cssText = `top:${r * h}px;grid-template-columns:repeat(${cols},minmax(0,1fr))`;
      row.innerHTML = cards(
        result.slice(r * cols, (r + 1) * cols).map((x) => x.i),
      );
      inner.append(row);
    }
    count.textContent = `${page ? "Trang " + page + " / " + total : "Tuyển chọn"} · ${result.length.toLocaleString("vi")} mục · ${inner.querySelectorAll(".movie").length} thẻ đang dựng`;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function filter() {
    result = data.filter((x) => norm(x.title).includes(norm(q.value)));
    v.scrollTop = 0;
    schedule();
  }
  q.oninput = filter;
  v.onscroll = schedule;
  new ResizeObserver(schedule).observe(v);
  let page = 0,
    total = 0;
  const more = root.querySelector("#v11stress"),
    first = root.querySelector("#v11reset");
  async function change(n) {
    prev.disabled = more.disabled = first.disabled = true;
    try {
      const result = await cinemaData.page(n);
      data = result.ids.map((i) => ({ i, title: movies[i][0] }));
      page = n;
      total = result.pages;
      q.value = "";
      filter();
      more.hidden = n >= result.pages;
      more.textContent = "Trang tiếp";
    } catch {
      more.textContent = "Tải lại";
    } finally {
      prev.disabled = more.disabled = first.disabled = false;
    }
  }
  more.onclick = () => change(page + 1);
  first.onclick = () => change(1);
  const prev = first.cloneNode(false);
  prev.id = "previous";
  prev.textContent = "Trang trước";
  prev.onclick = () => change(Math.max(1, page - 1));
  more.before(prev);
  draw();
})();

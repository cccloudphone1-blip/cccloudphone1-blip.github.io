import { esc, plain, film, list, read, valid } from "./api.js?v=12.1";
let timer,
  seq = 0;
export function search(q) {
  clearTimeout(timer);
  const id = ++seq,
    el = document.querySelector("#results");
  el.replaceChildren();
  q = q.trim();
  if (!q) return;
  async function fetchPage(page) {
    const btn = document.createElement("button");
    btn.className = "result";
    btn.disabled = true;
    btn.textContent = "Đang tìm…";
    el.append(btn);
    try {
      const data = await list(page, q);
      if (id !== seq || !el.isConnected) return;
      for (const m of data.items.filter((m) => valid(m.slug))) {
        const b = document.createElement("button");
        b.className = "result";
        b.textContent = m.name + " · " + (m.year || "");
        b.onclick = () => window.detail(cinemaData.insert(m));
        el.insertBefore(b, btn);
      }
      if (data.pagination?.totalPages > page) {
        btn.disabled = false;
        btn.textContent = "Xem thêm kết quả";
        btn.onclick = () => {
          btn.remove();
          fetchPage(page + 1);
        };
      } else btn.remove();
      if (!el.children.length) el.textContent = "Không tìm thấy phim";
    } catch {
      btn.disabled = false;
      btn.textContent = "Thử lại";
      btn.onclick = () => {
        btn.remove();
        fetchPage(page);
      };
    }
  }
  timer = setTimeout(() => fetchPage(1), 260);
}
export function historyPanel() {
  const el = document.getElementById("continueGrid");
  const positions = read("positions", {});
  el.innerHTML =
    read("history", [])
      .slice(0, 6)
      .map(({ key, g, e, movie }) => {
        const pos = positions[key + "/" + g + "/" + e];
        return valid(key)
          ? `<button class="continue-card" onclick="location.href='/xem-phim/${key}?source=${+g}&ep=${+e}'"><img loading="lazy" src="${movie[4]}" alt=""><strong>${movie[0]}</strong><small>Tập ${+e + 1}${pos ? " · " + Math.floor(pos.seconds / 60) + " phút" : ""}</small>${pos ? `<div class="progress"><i style="width:${Math.min(100, (100 * pos.seconds) / pos.duration)}%"></i></div>` : ""}</button>`
          : "";
      })
      .join("") || "<p>Chưa có phim trong lịch sử xem.</p>";
}
export async function showDetail(i) {
  const m = cinemaData.movies[i];
  if (!m) return;
  const modal = document.getElementById("modal");
  document.getElementById("overlay").hidden = false;
  modal.innerHTML = `<button class="glass close" onclick="closeModal()">✕</button><img class="detail-img" src="${m[4]}" alt=""><h2>${m[0]}</h2><p>${m[1]} · ${m[2] === "series" ? "Phim bộ" : "Phim lẻ"}</p><div class="v4row"><button class="primary" id="startMovie">▶ Xem phim</button><button class="glass" onclick="save(${i})">＋ Lưu / bỏ lưu phim</button></div><div id="information">Đang tải thông tin…</div><div class="v4panel"><h3>Đánh giá của bạn</h3>${[1, 2, 3, 4, 5].map((n) => `<button class="v4star" onclick="rate4(${i},${n})">${n <= (personal4.ratings[i] || 0) ? "★" : "☆"}</button>`).join("")}<div class="v4row"><button onclick="log4(${i})">Ghi nhật ký đã xem</button><button onclick="addList4(${i})">＋ Bộ sưu tập</button></div></div><h3>Có thể bạn cũng thích</h3><div class="rail">${cards(cinemaData.ids.filter((j) => i !== j && cinemaData.movies[j][2] === m[2]).slice(0, 5))}</div>`;
  modal.scrollTop = 0;
  const box = modal.querySelector("#information");
  modal.querySelector("#startMovie").onclick = () =>
    (location.href = "/xem-phim/" + m[6]);
  try {
    const { movie, episodes = [] } = await film(m[6]);
    if (!box.isConnected) return;
    cinemaData.insert(movie);
    window.refreshGenres?.();
    const people = [...(movie.director || []), ...(movie.actor || [])];
    box.innerHTML = `<p>${esc(plain(movie.content))}</p><p>${[movie.time, movie.quality, movie.lang, movie.episode_current, ...(movie.category || []).map((c) => c.name), ...(movie.country || []).map((c) => c.name)].filter(Boolean).map(esc).join(" · ")}</p><a class="v4hint" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/results?search_query=${encodeURIComponent(movie.name + " official trailer")}">Tìm trailer chính thức ↗</a><h3>Nguồn phát</h3>${episodes.map((group, g) => `<div class="v5source">${esc(group.server_name)}</div><div class="episode-list">${group.server_data.map((ep, e) => `<button class="glass" onclick="location.href='/xem-phim/${m[6]}?source=${g}&ep=${e}'">${esc(ep.name)}</button>`).join("")}</div>`).join("") || "<p>Chưa có tập phim.</p>"}${people.length ? "<h3>Những người kể chuyện</h3>" : ""}<div class="v5people">${people.map((n, j) => `<button data-person="${esc(n)}"><small>${j < (movie.director?.length || 0) ? "Đạo diễn" : "Diễn viên"}</small>${esc(n)} →</button>`).join("")}</div>`;
    box
      .querySelectorAll("[data-person]")
      .forEach((b) => (b.onclick = () => person5(b.dataset.person)));
  } catch {
    box.innerHTML = `<button class="glass" onclick="detail(${i})">Tải lại thông tin</button>`;
  }
}

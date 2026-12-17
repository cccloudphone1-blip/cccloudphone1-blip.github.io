(() => {
  const modal = $("#modal"),
    overlay = $("#overlay"),
    reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let origin = null,
    anim = null,
    fade = null,
    epoch = 0,
    closing = false,
    drag = null;
  const rawDetail = detail,
    rawSearch = searchOpen,
    rawPlayer = window.livingPlayer;
  const neutral = { transform: "none", opacity: 1 };
  // A deterministic optical displacement map, with a neutral center and curved rim.
  const map = document.createElement("canvas");
  map.width = 192;
  map.height = 80;
  const ctx = map.getContext("2d"),
    pixels = ctx.createImageData(192, 80);
  for (let y = 0; y < 80; y++)
    for (let x = 0; x < 192; x++) {
      let nx = (x - 95.5) / 95.5,
        ny = (y - 39.5) / 39.5,
        r = Math.max(Math.abs(nx), Math.abs(ny)),
        f = Math.pow(Math.min(1, r), 4) * 0.42,
        k = (y * 192 + x) * 4;
      pixels.data[k] = 128 + nx * f * 255;
      pixels.data[k + 1] = 128 + ny * f * 255;
      pixels.data[k + 2] = 128;
      pixels.data[k + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  document.querySelector("#v12map").setAttribute("href", map.toDataURL());
  function snapshot() {
    const c = getComputedStyle(modal);
    return { transform: c.transform, opacity: Number(c.opacity) };
  }
  function cancel() {
    anim?.cancel();
    fade?.cancel();
    anim = fade = null;
  }
  function target() {
    let r = origin?.isConnected ? origin.getBoundingClientRect() : null,
      b = modal.getBoundingClientRect();
    if (!r || r.bottom < 0 || r.top > innerHeight || !b.width)
      return { transform: "translateY(24px) scale(.96)", opacity: 0 };
    return {
      transform: `translate(${r.left + r.width / 2 - b.left - b.width / 2}px,${r.top + r.height / 2 - b.top - b.height / 2}px) scale(${Math.max(0.08, r.width / b.width)},${Math.max(0.08, r.height / b.height)})`,
      opacity: 0.12,
    };
  }
  function handle() {
    if (!modal.querySelector(".v12handle")) {
      const h = document.createElement("div");
      h.className = "v12handle";
      h.setAttribute("aria-label", "Kéo xuống để đóng");
      modal.prepend(h);
    }
  }
  function open(fn, args) {
    let was = !overlay.hidden,
      from = was ? snapshot() : null,
      alpha = was ? getComputedStyle(overlay).opacity : 0;
    epoch++;
    cancel();
    closing = false;
    overlay.classList.remove("v12closing");
    modal.style.transform = "";
    fn(...args);
    handle();
    if (reduce.matches || !modal.animate) return;
    let start = from || target();
    anim = modal.animate([start, neutral], {
      duration: was ? 260 : 440,
      easing: "cubic-bezier(.18,.82,.22,1)",
      fill: "both",
    });
    fade = overlay.animate([{ opacity: alpha }, { opacity: 1 }], {
      duration: 240,
      fill: "both",
    });
    let token = epoch;
    anim.onfinish = () => {
      if (token === epoch) {
        cancel();
      }
    };
  }
  document.addEventListener(
    "click",
    (e) => {
      if (overlay.hidden) {
        let p = e.target.closest(
          ".movie,.rankitem,.v7flow button,button,[onclick]",
        );
        origin = p?.querySelector(".poster,img") || p || null;
      }
    },
    true,
  );
  detail = (...a) => open(rawDetail, a);
  searchOpen = (...a) => open(rawSearch, a);
  window.livingPlayer = (...a) => open(rawPlayer, a);
  closeModal = function () {
    if (overlay.hidden || closing) return;
    closing = true;
    let token = ++epoch,
      from = snapshot(),
      alpha = getComputedStyle(overlay).opacity;
    cancel();
    modal.style.transform = "";
    const to = target();
    modal.querySelector("video")?.pause();
    overlay.classList.add("v12closing");
    function done() {
      if (token !== epoch) return;
      overlay.hidden = true;
      cancel();
      closing = false;
      overlay.classList.remove("v12closing");
      origin?.focus?.({ preventScroll: true });
    }
    if (reduce.matches || !modal.animate) {
      done();
      return;
    }
    anim = modal.animate([from, to], {
      duration: 300,
      easing: "cubic-bezier(.4,0,.25,1)",
      fill: "both",
    });
    fade = overlay.animate([{ opacity: alpha }, { opacity: 0 }], {
      duration: 300,
      fill: "both",
    });
    anim.onfinish = done;
  };
  modal.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".v12handle") || closing) return;
    cancel();
    drag = { id: e.pointerId, y: e.clientY, t: performance.now(), dy: 0 };
    e.target.setPointerCapture(e.pointerId);
  });
  modal.addEventListener("pointermove", (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    modal.style.transform = `translateY(${drag.dy * 0.82}px) scale(${1 - Math.min(0.07, drag.dy / 2200)})`;
  });
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    let d = drag;
    drag = null;
    if (
      e.type === "pointerup" &&
      (d.dy > 100 || (d.dy > 35 && d.dy / (performance.now() - d.t) > 0.65))
    ) {
      closeModal();
      return;
    }
    let from = snapshot();
    modal.style.transform = "";
    if (!reduce.matches)
      anim = modal.animate([from, neutral], {
        duration: 380,
        easing: "cubic-bezier(.2,1.35,.4,1)",
      });
  }
  modal.addEventListener("pointerup", release);
  modal.addEventListener("pointercancel", release);
  modal.addEventListener("lostpointercapture", release);
  const selector = ".glass,.tabs,.u9nav button,.inf10 button";
  document.addEventListener(
    "pointermove",
    (e) => {
      let el = e.target.closest(selector);
      if (!el) return;
      let r = el.getBoundingClientRect();
      el.style.setProperty(
        "--gx",
        `${(100 * (e.clientX - r.left)) / r.width}%`,
      );
      el.style.setProperty(
        "--gy",
        `${(100 * (e.clientY - r.top)) / r.height}%`,
      );
    },
    { passive: true },
  );
  let held = null;
  document.addEventListener("pointerdown", (e) => {
    held = e.target.closest(".glass");
    held?.classList.add("v12held");
  });
  for (const name of ["pointerup", "pointercancel"])
    document.addEventListener(
      name,
      () => {
        held?.classList.remove("v12held");
        held = null;
      },
      true,
    );
  if (navigator.hardwareConcurrency <= 4)
    document.body.classList.add("v12lite");
})();

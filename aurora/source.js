// Keep the project's existing gateway setting in one place. Never execute legacy app code.
let config;
async function gateway() {
  if (!config)
    config = fetch("/assets/app.js", {
      credentials: "omit",
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => (r.ok ? r.text() : ""))
      .then((text) => {
        const base = text.match(
          /var WORKER = '(https:\/\/[a-z0-9.-]+\.workers\.dev\/\?url=)'/i,
        )?.[1];
        if (!base) throw Error("config");
        return base;
      })
      .catch((e) => {
        config = null;
        throw e;
      });
  return config;
}
const labels = {
  vi: "Tiếng Việt",
  vie: "Tiếng Việt",
  zh: "Tiếng Trung",
  chi: "Tiếng Trung",
  zho: "Tiếng Trung",
  en: "English",
  eng: "English",
};
function tracks(html, base) {
  try {
    const json = html.match(/subtitles:\s*(\[[\s\S]*?\])\s*,/)?.[1];
    const subs = JSON.parse(json || "[]");
    return subs
      .slice(0, 32)
      .flatMap((s) => {
        const lang = String(s.code || s.lang || "")
          .toLowerCase()
          .split("-")[0];
        if (!Object.hasOwn(labels, lang) || !s.url) return [];
        const u = new URL(s.url, base);
        if (
          u.origin !== base.origin ||
          !u.pathname.endsWith(".vtt") ||
          u.username ||
          u.password
        )
          return [];
        return [
          { src: u.href, label: labels[lang], vi: lang.startsWith("vi") },
        ];
      })
      .sort((a, b) => Number(b.vi) - Number(a.vi));
  } catch {
    return [];
  }
}
export async function resolveEpisode(ep, signal) {
  if (/^https:\/\//i.test(ep.link_m3u8 || "")) return ep;
  if (
    !/^https:\/\/v\d+\.streamvsmov\.com\/video\/[a-z0-9_-]{1,150}$/i.test(
      ep.link_embed,
    )
  )
    return null;
  const url = new URL(ep.link_embed);
  const endpoint = await gateway();
  if (signal.aborted) return null;
  const r = await fetch(endpoint + encodeURIComponent(url.href), {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal,
  });
  if (!r.ok) return null;
  const html = await r.text();
  // No unsigned fallback for protected or unrecognized players.
  if (
    !/enableSignedUrl:\s*false\b/.test(html) ||
    !/signedMasterUrl:\s*""/.test(html)
  )
    return null;
  const playlist = new URL(
    "/stream/" + url.pathname.slice(7) + "/master.m3u8",
    url.origin,
  );
  return { ...ep, link_m3u8: playlist.href, subtitles: tracks(html, url) };
}

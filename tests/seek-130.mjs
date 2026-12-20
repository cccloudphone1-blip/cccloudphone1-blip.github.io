import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const code = await readFile(
  new URL("../aurora/seek-130.js", import.meta.url),
  "utf8",
);
const { createSeekPrefetch } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
globalThis.document = { hidden: false };
Object.defineProperty(globalThis, "navigator", {
  value: { connection: { effectiveType: "4g" } },
  configurable: true,
});
class FakeLoader {
  static requests = 0;
  constructor() {
    this.stats = {
      loaded: 0,
      retry: 0,
      loading: { start: 0, first: 0, end: 0 },
    };
  }
  load(context, config, cb) {
    this.cb = cb;
    this.context = context;
    FakeLoader.requests++;
    this.stats.loading.start = performance.now();
    this.timer = setTimeout(() => {
      this.stats.loaded = 200;
      this.stats.loading.end = performance.now();
      cb.onSuccess(
        { url: context.url, data: new ArrayBuffer(200) },
        this.stats,
        context,
        null,
      );
    }, 1000);
  }
  abort() {
    clearTimeout(this.timer);
    this.cb?.onAbort?.(this.stats, this.context, null);
  }
  destroy() {
    clearTimeout(this.timer);
  }
}
const target = "https://p25.streamvsmov.com/example/segment.png";
const frag = { url: target, start: 20, duration: 6 };
const hls = {
  loadLevel: 0,
  levels: [{ details: { live: false, fragments: [frag] } }],
  config: {
    fragLoadPolicy: {
      default: { maxTimeToFirstByteMs: 8000, maxLoadTimeMs: 20000 },
    },
  },
};
const video = new EventTarget();
video.duration = 100;
video.buffered = { length: 0 };
video.currentTime = 22;
const seek = new EventTarget();
seek.getBoundingClientRect = () => ({ left: 0, width: 100 });
const ctrl = new AbortController();
const { FragmentLoader, bind } = createSeekPrefetch(FakeLoader, ctrl.signal);
bind(video, seek, hls);
function hover() {
  const e = new Event("pointermove");
  Object.assign(e, { pointerType: "mouse", buttons: 0, clientX: 26.48 });
  seek.dispatchEvent(e);
}
hover();
await new Promise((r) => setTimeout(r, 650));
assert.equal(FakeLoader.requests, 1);
video.dispatchEvent(new Event("seeking"));
const loader = new FragmentLoader(hls.config);
const start = performance.now();
let progress = 0;
await new Promise((resolve, reject) =>
  loader.load(
    { url: target, frag, responseType: "arraybuffer" },
    {},
    {
      onSuccess: (r) => {
        assert.equal(r.data.byteLength, 200);
        resolve();
      },
      onProgress: () => progress++,
      onError: reject,
    },
  ),
);
assert.equal(FakeLoader.requests, 1);
assert.equal(progress, 1);
console.log(
  "in-flight reuse: one network request, remaining wait " +
    Math.round(performance.now() - start) +
    " ms",
);
loader.destroy();
ctrl.abort();
const ctrl2 = new AbortController(),
  second = createSeekPrefetch(FakeLoader, ctrl2.signal);
second.bind(video, seek, hls);
hover();
await new Promise((r) => setTimeout(r, 400));
const cancelled = new second.FragmentLoader(hls.config);
let abort = 0,
  success = 0;
cancelled.load(
  { url: target, frag, responseType: "arraybuffer" },
  {},
  { onAbort: () => abort++, onSuccess: () => success++ },
);
cancelled.abort();
await new Promise((r) => setTimeout(r, 1100));
assert.equal(abort, 1);
assert.equal(success, 0);
cancelled.destroy();
ctrl2.abort();
console.log("abort: no late completion");
const ctrl3 = new AbortController(),
  third = createSeekPrefetch(FakeLoader, ctrl3.signal);
third.bind(video, seek, hls);
seek.dispatchEvent(new Event("pointerdown"));
seek.value = "22";
seek.dispatchEvent(new Event("input"));
await new Promise((r) => setTimeout(r, 650));
const before = FakeLoader.requests;
seek.dispatchEvent(new Event("pointerup"));
const exact = new third.FragmentLoader(hls.config);
await new Promise((resolve) =>
  exact.load(
    { url: target, frag, responseType: "arraybuffer" },
    {},
    { onSuccess: resolve },
  ),
);
assert.equal(FakeLoader.requests, before);
exact.destroy();
ctrl3.abort();
console.log("drag: exact slider fragment reused");

const prev = { url: target + "-prev", start: 14, duration: 6 };
hls.levels[0].details.fragments.unshift(prev);
async function check(expected) {
  const ctrl = new AbortController(),
    probe = createSeekPrefetch(FakeLoader, ctrl.signal);
  probe.bind(video, seek, hls);
  const count = FakeLoader.requests;
  seek.dispatchEvent(new Event("pointerdown"));
  seek.dispatchEvent(new Event("input"));
  for (let i = 0; i < 8; i++) {
    const e = new Event("pointermove");
    Object.assign(e, { buttons: 1, pointerType: "touch" });
    seek.dispatchEvent(e);
    await new Promise((r) => setTimeout(r, 55));
  }
  seek.dispatchEvent(new Event("pointerup"));
  assert.equal(FakeLoader.requests - count, expected);
  ctrl.abort();
}
await check(1);
navigator.connection.saveData = true;
await check(0);
navigator.connection.saveData = false;
navigator.connection.effectiveType = "3g";
await check(1);
frag.url = target + "?signed=1";
await check(0);
console.log(
  "PASS touch jitter, one pending segment, saveData, 3g and query exclusion",
);

Object.assign(prev, { type: "main", sn: 1, cc: 0, level: 0 });
Object.assign(frag, { url: target, type: "main", sn: 2, cc: 0, level: 0 });
video.seeking = true;
navigator.connection.effectiveType = "4g";
async function click(expected, reuse = false) {
  const ctrl = new AbortController();
  const probe = createSeekPrefetch(FakeLoader, ctrl.signal);
  probe.bind(video, seek, hls);
  const first = new probe.FragmentLoader(hls.config),
    second = new probe.FragmentLoader(hls.config);
  const before = FakeLoader.requests;
  let delivered = 0;
  const cb = { onSuccess: () => delivered++ };
  first.load({ url: prev.url, frag: prev }, {}, cb);
  assert.equal(FakeLoader.requests - before, expected);
  if (reuse) {
    second.load({ url: frag.url, frag }, {}, cb);
    assert.equal(FakeLoader.requests - before, 2);
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal(delivered, 2);
  }
  first.destroy();
  second.destroy();
  ctrl.abort();
}
await click(2, true);
for (const patch of [
  { encrypted: true },
  { url: target + "?token=test" },
  { cc: 1 },
  { level: 2 },
  { sn: 3 },
  { gap: true },
  { byteRange: [10, 30] },
]) {
  const original = { ...frag };
  Object.assign(frag, patch);
  await click(1);
  for (const k of Object.keys(patch)) delete frag[k];
  Object.assign(frag, original);
}
navigator.connection.downlink = 2;
await click(1);
navigator.connection.downlink = 10;
document.hidden = true;
await click(1);
document.hidden = false;
video.buffered = { length: 1, start: () => 18, end: () => 27 };
await click(1);
video.buffered = { length: 0 };
video.seeking = false;
await click(1);
console.log("PASS click overlap only when needed, no duplicate transfer");
Object.assign(frag, { url: target, type: "main", sn: 2, cc: 0, level: 0 });
video.seeking = true;
video.currentTime = 19.7;
video.paused = false;
const testEnd = new AbortController();
const edge = createSeekPrefetch(FakeLoader, testEnd.signal);
edge.bind(video, seek, hls);
const count = FakeLoader.requests;
const requested = new edge.FragmentLoader(hls.config);
requested.load({ url: prev.url, frag: prev }, {}, { onSuccess() {} });
await Promise.resolve();
assert.equal(FakeLoader.requests - count, 2);
const successor = new edge.FragmentLoader(hls.config);
successor.load({ url: frag.url, frag }, {}, { onSuccess() {} });
assert.equal(FakeLoader.requests - count, 2);
successor.destroy();
requested.destroy();
testEnd.abort();
console.log("PASS bounded overlap on a click near the end");
video.currentTime = 20.1;
const atStart = new AbortController();
const begin = createSeekPrefetch(FakeLoader, atStart.signal);
begin.bind(video, seek, hls);
const n = FakeLoader.requests;
const targetLoader = new begin.FragmentLoader(hls.config);
targetLoader.load({ url: target, frag }, {}, { onSuccess() {} });
await Promise.resolve();
assert.equal(FakeLoader.requests - n, 2);
const earlier = new begin.FragmentLoader(hls.config);
earlier.load({ url: prev.url, frag: prev }, {}, { onSuccess() {} });
assert.equal(FakeLoader.requests - n, 2);
targetLoader.destroy();
earlier.destroy();
atStart.abort();
console.log("PASS previous keyframe request reused without a second download");
const next = { ...frag, url: target + "-next", start: 26, sn: 3 };
hls.levels[0].details.fragments.push(next);
video.currentTime = 25.8;
const testChain = new AbortController();
const chain = createSeekPrefetch(FakeLoader, testChain.signal);
chain.bind(video, seek, hls);
const chainCount = FakeLoader.requests;
const loaders = [];
for (const f of [prev, frag, next]) {
  const loader = new chain.FragmentLoader(hls.config);
  loaders.push(loader);
  loader.load({ url: f.url, frag: f }, {}, { onSuccess() {} });
  await Promise.resolve();
  if (f === prev) {
    assert.equal(FakeLoader.requests - chainCount, 2);
    await new Promise((r) => setTimeout(r, 1050));
  } else assert.equal(FakeLoader.requests - chainCount, 3);
}
loaders.forEach((l) => l.destroy());
testChain.abort();
console.log("PASS predecessor, target and continuation requested once each");

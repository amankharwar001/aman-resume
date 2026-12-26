import reel from "@/data/film.json";
import { pins } from "@/data/pins";
import { scene } from "./scene";
import { clamp, createScroll, LAST, smooth, SPACE } from "./scroll";

// The journey through the building as a film, drawn ahead of time from the 3D scene by tools/film.mjs.
// The scroll position decides which picture is on show. The pictures are stored as video, so there can be many
// of them; the browser's own video decoder unpacks the ones around this moment.
type Pack = { file: string; from: number; sizes: number[] };
type Shape = { size: number[]; codec: string; description: string; packs: Pack[] };
type Kind = "wide" | "tall";
export type FilmEvents = { station: (i: number) => void; progress: (share: number) => void };

const { times, keys } = reel;
const shapes = reel.shapes as Record<Kind, Shape>;
const marks = reel.pins as unknown as Record<string, [number, number, number][]>;
const marked = Object.keys(marks).map(Number).sort((a, b) => a - b);
const END = times.length - 1;
const AHEAD = 14, BEHIND = 5; // pictures kept unpacked around the one on show
const LEAD = 9; // the film waits when it is this many pictures ahead of the decoder
const FASTEST = 1.7; // stations a second
const FAR = 1.6; // further away than this, it fades over instead of rushing there
const FADE = 260;
// the point of the picture that stays put when the screen has another shape
const HOLD: Record<Kind, [number, number]> = { wide: [0.67, 0.1], tall: [0.5, 0.15] };

/** The last place in a rising list that is not above x. */
const below = (list: number[], x: number) => { let a = 0, b = list.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (list[m] <= x) a = m; else b = m - 1; } return a; };
const nearest = (t: number) => { const i = below(times, t); return i < END && times[i + 1] - t < t - times[i] ? i + 1 : i; };
const keyOf = (i: number) => keys[below(keys, i)];

/** Plays the film along with the scroll position and returns a cleanup function. */
export async function createFilm(host: HTMLElement, events: FilmEvents, signal: AbortSignal) {
  if (!("VideoDecoder" in window)) throw new Error("This browser cannot unpack the film");
  const place = createScroll(host), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d", { alpha: false });
  const old = document.createElement("canvas"), oldPen = old.getContext("2d", { alpha: false }); // the picture that fades out
  if (!pen || !oldPen) throw new Error("No canvas");
  canvas.className = "film";
  const labels = [...document.querySelectorAll<HTMLElement>("[data-pin]")];

  let kind: Kind = "wide", round = 0, fails = 0, broken = 0;
  let chunks: (Uint8Array | undefined)[] = [], loads = new Map<number, AbortController>(), done = new Set<number>();
  let pictures = new Map<number, ImageBitmap>();
  let t = 0, speed = 0, before = 0, way = 1, frame = 0, station = -1, fade = "", wasHidden = true;
  let drawn = -1, fading = 0, stale = true, scale = 1, left = 0, top = 0;

  /* ---------- loading ---------- */
  const load = async (n: number) => {
    const pack = shapes[kind].packs[n], mine = round, store = chunks, stopIt = new AbortController();
    loads.set(n, stopIt);
    try {
      const answer = await fetch(pack.file, { signal: stopIt.signal, priority: n ? "low" : "auto" });
      if (!answer.ok || !answer.body) throw new Error(`${pack.file}: ${answer.status}`);
      const all = new Uint8Array(pack.sizes.reduce((a, b) => a + b, 0)), reader = answer.body.getReader();
      let got = 0, next = 0, from = 0;
      for (;;) {
        const { value, done: end } = await reader.read();
        if (end) break;
        all.set(value, got); got += value.length;
        // every picture can be used as soon as its last byte is here
        while (next < pack.sizes.length && from + pack.sizes[next] <= got) {
          store[pack.from + next] = all.subarray(from, from + pack.sizes[next]);
          from += pack.sizes[next++];
        }
        if (!n) events.progress(got / all.length);
      }
      if (next < pack.sizes.length) throw new Error(`${pack.file} is not complete`);
      if (mine === round) { done.add(n); loads.delete(n); }
      return true;
    } catch (error) {
      if (mine === round && !signal.aborted) {
        if (stopIt.signal.aborted) loads.delete(n); // no longer needed, may be asked for again
        else { fails++; setTimeout(() => { if (mine === round) loads.delete(n); }, 1500 * fails); }
      }
      return error;
    }
  };
  const plan = (goal: number) => {
    if (fails > 6) return;
    const { packs } = shapes[kind], ask = (n: number) => n >= 0 && n < packs.length && !done.has(n) && !loads.has(n);
    if (!done.has(0) && goal < 0.02) return;
    if (goal < 0.02 && drawn < 1) return; // nobody has started scrolling: save their data
    const at = below(packs.map((p) => p.from), nearest(goal)), want = [at];
    if (!calm.matches) for (let d = 1; d <= 5; d++) { want.push(at + d * way); if (d === 1) want.push(at - way); }
    if (ask(at)) for (const [n, stopIt] of loads) if (!want.includes(n)) stopIt.abort();
    for (const n of want) if (loads.size < 2 && ask(n)) load(n);
    if (loads.size < 2 && ask(packs.length - 1)) load(packs.length - 1); // contact, a single picture
  };

  /* ---------- unpacking: only the pictures around this moment are kept ---------- */
  let decoder: VideoDecoder | null = null, fed = -2, waiting = new Set<number>(), fedAt = 0;
  let low = 0, high = 0;
  const drop = () => { if (decoder && decoder.state !== "closed") decoder.close(); decoder = null; fed = -2; waiting = new Set(); };
  const open = () => {
    const mine = round, { codec, description, size } = shapes[kind];
    const own: VideoDecoder = new VideoDecoder({
      output: async (picture) => {
        const i = picture.timestamp;
        if (mine !== round || i < low || i > high || pictures.has(i)) { picture.close(); if (own === decoder) waiting.delete(i); return; }
        try {
          const kept = await createImageBitmap(picture);
          if (mine !== round || signal.aborted || pictures.has(i)) kept.close(); else pictures.set(i, kept);
        } catch { /* it will be asked for again */ } finally { picture.close(); }
        if (own === decoder) waiting.delete(i);
      },
      error: () => { if (own === decoder) { broken++; drop(); } },
    });
    own.configure({ codec, codedWidth: size[0], codedHeight: size[1], description: Uint8Array.from(atob(description), (c) => c.charCodeAt(0)), optimizeForLatency: true });
    decoder = own; fed = -2;
  };
  const feed = (i: number) => {
    decoder!.decode(new EncodedVideoChunk({ type: keyOf(i) === i ? "key" : "delta", timestamp: i, data: chunks[i]! }));
    waiting.add(i); fed = i; fedAt = performance.now();
  };
  const prepare = (here: number, now: number) => {
    low = Math.max(0, here - (way > 0 ? BEHIND : AHEAD)); high = Math.min(END, here + (way > 0 ? AHEAD : BEHIND));
    for (const [i, picture] of pictures) if (i < low - 4 || i > high + 4) { picture.close(); pictures.delete(i); }
    if (broken > 4) return;
    if (!decoder) open();
    // some decoders hold the last pictures back until they are told that no more will come
    if (waiting.size && now - fedAt > 120) { fedAt = now; fed = -2; const own = decoder!; own.flush().then(() => { if (own === decoder) waiting.clear(); }, () => {}); return; }
    let need = -1;
    const missing = (i: number) => !pictures.has(i) && !waiting.has(i);
    if (way > 0) { for (let i = here; i <= high && need < 0; i++) if (missing(i)) need = i; }
    else for (let i = here; i >= low && need < 0; i--) if (missing(i)) need = i;
    if (need < 0 || waiting.size > 12) return;
    const key = keyOf(need);
    // go on from the last picture, or start again from the full picture before the one that is needed
    let i = fed < need && fed >= key - 1 ? fed + 1 : key;
    const until = way > 0 ? Math.min(high, i + 11) : need;
    for (; i <= until && chunks[i]; i++) feed(i);
  };

  /* ---------- drawing ---------- */
  const fit = () => {
    const [w, h] = shapes[kind].size, { vw, vh } = place;
    scale = Math.max(vw / w, vh / h);
    left = (vw - w * scale) * HOLD[kind][0];
    top = (vh - h * scale) * HOLD[kind][1];
    // no more pixels than the pictures have
    const sharp = Math.min(devicePixelRatio, 1 / scale);
    for (const [c, p] of [[canvas, pen], [old, oldPen]] as const) {
      c.width = Math.round(vw * sharp); c.height = Math.round(vh * sharp);
      p.setTransform(c.width / vw, 0, 0, c.height / vh, 0, 0);
      p.imageSmoothingQuality = "high";
    }
    stale = true; fading = 0;
  };
  const put = (i: number) => pen.drawImage(pictures.get(i)!, left, top, shapes[kind].size[0] * scale, shapes[kind].size[1] * scale);
  /** Shows the wanted picture, or the closest one on the way to it. Never one that lies the other way. */
  const paint = (now: number) => {
    const want = nearest(t);
    let best = -1;
    if (pictures.has(want)) best = want;
    else if (drawn < 0) { for (const i of pictures.keys()) if (best < 0 || Math.abs(i - want) < Math.abs(best - want)) best = i; }
    else if (!fading) for (const i of pictures.keys()) if ((want > drawn ? i > drawn && i < want : i < drawn && i > want) && (best < 0 || Math.abs(i - want) < Math.abs(best - want))) best = i;
    if (best < 0 && fading > 0 && pictures.has(drawn)) best = drawn;
    if (fading < 0) { if (best < 0) return; fading = now; } // the first picture of the new place is here
    if (best < 0 || (best === drawn && !stale && !fading)) { if (!(stale && pictures.has(drawn))) return; best = drawn; }
    put(best);
    if (fading) {
      const gone = clamp((now - fading) / FADE);
      if (gone < 1) { pen.globalAlpha = 1 - gone; pen.drawImage(old, 0, 0, place.vw, place.vh); pen.globalAlpha = 1; } else fading = 0;
    }
    drawn = best; stale = false;
    if (!canvas.isConnected) host.appendChild(canvas);
  };
  /** Goes to a far place: the picture on show stays until the new one is ready, then fades over. */
  const leap = (goal: number) => {
    if (drawn >= 0) { oldPen.drawImage(canvas, 0, 0, place.vw, place.vh); fading = -1; }
    t = goal; speed = 0;
  };
  const hang = () => {
    const now = times[Math.max(drawn, 0)], n = below(marked, Math.max(drawn, 0)), a = marked[n], b = marked[n + 1] ?? a, here = new Map<number, [number, number]>();
    if (a <= drawn && b - a <= 5) {
      const u = b > a ? (now - times[a]) / (times[b] - times[a]) : 0;
      for (const [pin, x, y] of marks[a]) { const to = marks[b].find((m) => m[0] === pin); here.set(pin, to ? [x + (to[1] - x) * u, y + (to[2] - y) * u] : [x, y]); }
    }
    const { vw } = place, [w, h] = shapes[kind].size;
    labels.forEach((el, k) => {
      const pin = pins[k], point = here.get(k);
      const show = !point || fading || (pin.station === 0 && vw < 1200) ? 0 : smooth(0.62, 0.92, 1 - Math.abs(now - pin.station));
      const x = point ? left + point[0] * w * scale : 0, y = point ? top + point[1] * h * scale : 0;
      // a label near the left edge would sit on the text
      const clear = show > 0.01 && x < vw && (pin.station === 0 || x > vw * 0.275);
      el.style.visibility = clear ? "visible" : "hidden";
      if (!clear) return;
      el.style.opacity = show.toFixed(2);
      el.style.transform = `translate(${x}px, ${y}px)`;
    });
  };

  const move = (goal: number, dt: number) => {
    const away = goal - t;
    if (Math.abs(away) > 0.002) way = away > 0 ? 1 : -1;
    if (calm.matches || wasHidden || Math.abs(away) > FAR || (goal === LAST) !== (t > SPACE)) { if (Math.abs(away) > 0.0004) leap(goal); return; }
    // a spring without overshoot: starts and stops softly even when the wheel moves in steps
    const pull = 11, x = pull * dt, ease = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), lag = clamp(-away, -FASTEST * 2 / pull, FASTEST * 2 / pull);
    const push = (speed + pull * lag) * dt;
    speed = (speed - pull * push) * ease;
    let next = t - lag + (lag + push) * ease;
    if ((goal - t > 0) === (next > goal)) { next = goal; speed = 0; }
    // never run away from the pictures that are ready
    if (drawn >= 0 && !fading) {
      const edge = clamp(next, times[Math.max(0, drawn - LEAD)], times[Math.min(END, drawn + LEAD)]);
      if (edge !== next) { next = edge; speed *= 0.8; }
    }
    t = next;
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const dt = Math.min((now - before) / 1000, 0.05);
    before = now;
    const hidden = place.hidden();
    if (hidden !== wasHidden || hidden) host.style.visibility = hidden ? "hidden" : "";
    if (hidden) {
      if (!wasHidden) labels.forEach((el) => { el.style.visibility = "hidden"; });
      wasHidden = true;
      if (station !== -1) events.station((station = -1));
      return;
    }
    const read = place.read(), goal = calm.matches ? Math.round(read) : times[nearest(read)];
    move(goal, dt);
    wasHidden = false;
    const stop = place.station(read);
    if (stop !== station) events.station((station = stop));
    plan(goal);
    if (host.classList.contains("ready")) return; // the live scene is on show
    prepare(nearest(t), now);
    paint(now);
    const at = drawn < 0 ? t : times[drawn];
    const dark = (at > SPACE ? 0 : at > SPACE - 0.45 ? 1 - smooth(SPACE - 0.45, SPACE - 0.25, at) : smooth(SPACE - 0.56, SPACE - 0.46, at)).toFixed(3);
    if (dark !== fade) host.style.setProperty("--fade", (fade = dark));
    if (kind === "wide" && place.vw >= 900) hang();
  };

  const clear = () => { round++; loads.forEach((l) => l.abort()); drop(); pictures.forEach((p) => p.close()); };
  const measure = () => {
    if (!place.measure()) return;
    const now: Kind = place.vw >= 900 || place.vw > place.vh ? "wide" : "tall";
    if (now !== kind) { // the phone was turned: the other set of pictures
      clear();
      kind = now;
      chunks = []; loads = new Map(); done = new Set(); pictures = new Map(); drawn = -1;
    }
    fit();
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    clear();
    observer.disconnect();
    canvas.remove();
  };
  measure();
  const observer = new ResizeObserver(measure);
  const { codec, size } = shapes[kind];
  if (!(await VideoDecoder.isConfigSupported({ codec, codedWidth: size[0], codedHeight: size[1] })).supported) throw new Error("This browser cannot unpack the film");
  if (signal.aborted) return () => {};
  observer.observe(document.body);
  observer.observe(host);
  const first = load(0); // it already plays while the rest of this file arrives
  frame = requestAnimationFrame(draw);
  const result = await first;
  if (result !== true && !signal.aborted) { stop(); throw result; }

  // for checking from the console
  (host as HTMLElement & { reel?: () => object }).reel = () => ({ t, kind, drawn, want: nearest(place.read()), files: done.size, of: shapes[kind].packs.length, unpacked: pictures.size, broken, live: host.classList.contains("ready"), weather: scene.weather });

  return stop;
}

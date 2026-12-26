"use client";

import { useEffect, useRef, useState } from "react";
import { scene } from "@/lib/scene";

type File = { name: string; start: number; end: number; bytes: number; cached: boolean };
type Lane = { name: string; files: File[] };
type Result = { lanes: Lane[]; end: number; first?: number; largest?: number; shift?: number; bytes: number; count: number; cached: number };

const kinds: [string, RegExp][] = [
  ["Styles and font", /\.(css|woff2?)$/], ["Scripts", /\.js$/], ["The building, picture by picture", /\.bin$/], ["3D models", /\.(glb|hdr)$/],
  ["3D surfaces", /^\/3d\/.*\.webp$/], ["Pictures", /\.(webp|png|jpe?g|svg|avif)$|^\/_next\/image/],
];
const seconds = (ms?: number) => (ms === undefined ? "Not reported" : `${(ms / 1000).toFixed(2)} s`);
const size = (b: number) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);

/** Real numbers from this visit, read from the browser's Performance API. */
export default function Measured() {
  const box = useRef<HTMLElement>(null);
  const [r, setR] = useState<Result>();
  const [tip, setTip] = useState<{ file: File; x: number; y: number }>();
  const [drawn, setDrawn] = useState(scene.drawn);

  useEffect(() => {
    let largest: number | undefined, shift: number | undefined;
    const watch = (type: string, use: (e: PerformanceEntry) => void) => {
      if (!PerformanceObserver.supportedEntryTypes?.includes(type)) return;
      const o = new PerformanceObserver((l) => l.getEntries().forEach(use));
      o.observe({ type, buffered: true });
      return o;
    };
    if (PerformanceObserver.supportedEntryTypes?.includes("layout-shift")) shift = 0;
    const observers = [
      watch("largest-contentful-paint", (e) => { largest = e.startTime; }),
      watch("layout-shift", (e) => { const s = e as PerformanceEntry & { value: number; hadRecentInput: boolean }; if (!s.hadRecentInput) shift! += s.value; }),
    ];
    const read = () => {
      const page = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (!page) return;
      const file = (e: PerformanceResourceTiming, name: string): File =>
        ({ name, start: e.startTime, end: e.responseEnd, bytes: e.encodedBodySize, cached: e.transferSize === 0 && e.encodedBodySize > 0 });
      const lanes: Lane[] = [{ name: "Page", files: [file(page, "The HTML of this page")] }, ...kinds.map(([name]) => ({ name, files: [] }))];
      for (const e of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
        const url = new URL(e.name);
        if (url.origin !== location.origin || !e.responseEnd) continue;
        const kind = kinds.findIndex(([, test]) => test.test(url.pathname));
        const from = url.searchParams.get("url") ?? url.pathname;
        if (kind >= 0) lanes[kind + 1].files.push(file(e, from.split("/").pop()!));
      }
      // files fetched later, while scrolling, are not part of the first load
      const starts = lanes.flatMap((l) => l.files).sort((a, b) => a.start - b.start);
      let end = starts[0].end;
      for (const f of starts) { if (f.start > end + 1500) break; end = Math.max(end, f.end); }
      for (const l of lanes) l.files = l.files.filter((f) => f.start <= end);
      const all = lanes.flatMap((l) => l.files);
      setR({
        lanes: lanes.filter((l) => l.files.length), end, largest, shift,
        first: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
        bytes: all.reduce((n, f) => n + f.bytes, 0), count: all.length, cached: all.filter((f) => f.cached).length,
      });
      setDrawn({ ...scene.drawn });
    };
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) read(); }, { threshold: 0.1 });
    if (box.current) seen.observe(box.current);
    return () => { seen.disconnect(); observers.forEach((o) => o?.disconnect()); };
  }, []);

  const step = r ? [250, 500, 1000, 2000, 5000, 10000, 20000, 60000].find((s) => r.end / s <= 6) ?? 120000 : 1;
  const show = (file: File, el: HTMLElement) => {
    const bar = el.getBoundingClientRect(), plot = el.closest(".lanes")!.getBoundingClientRect();
    setTip({ file, x: Math.min(Math.max(bar.left + bar.width / 2 - plot.left, 110), plot.width - 110), y: bar.top - plot.top });
  };

  return (
    <section className="band measured solid" id="measured" ref={box}>
      <div className="inner">
        <div className="measured-head">
          <h2>This page, measured on your device</h2>
          <p>These are not saved figures. Your browser recorded them while this page was loading for you.</p>
        </div>
        <dl className="figures">
          <div><dt>First text on screen</dt><dd>{r ? seconds(r.first) : "…"}</dd></div>
          <div><dt>Largest item on screen</dt><dd>{r ? seconds(r.largest) : "…"}</dd></div>
          <div><dt>Layout movement</dt><dd>{r ? r.shift?.toFixed(3) ?? "Not reported" : "…"}</dd></div>
          <div><dt>{r ? `Size of ${r.count} files` : "Size of all files"}</dt><dd>{r ? size(r.bytes) : "…"}</dd></div>
        </dl>
        {r && (
          <>
            <h3>What arrived, and when</h3>
            <p className="measured-note">Each bar is one file, from request to last byte.{r.cached > 0 && ` ${r.cached} of ${r.count} came from your browser's cache.`}</p>
            <div className="lanes" onPointerLeave={() => setTip(undefined)}>
              <div className="ticks" aria-hidden="true">
                {Array.from({ length: Math.floor(r.end / step) + 1 }, (_, i) => <i key={i} style={{ left: `${((i * step) / r.end) * 100}%` }}>{(i * step) / r.end < 0.94 && <span>{(i * step) / 1000} s</span>}</i>)}
              </div>
              {r.lanes.map((l) => (
                <div className="lane" key={l.name}>
                  <div className="lane-name"><b>{l.name}</b><span>{l.files.length} {l.files.length === 1 ? "file" : "files"}, {size(l.files.reduce((n, f) => n + f.bytes, 0))}</span></div>
                  <div className="lane-bars" style={{ height: Math.max(26, l.files.length * 7 + 12) }}>
                    {l.files.map((f, i) => (
                      <i key={i} style={{ left: `${(f.start / r.end) * 100}%`, width: `${((f.end - f.start) / r.end) * 100}%`, top: 6 + i * 7 }}
                        onPointerEnter={(e) => show(f, e.currentTarget)} />
                    ))}
                  </div>
                </div>
              ))}
              {tip && <div className="tip" style={{ left: tip.x, top: tip.y }}><b>{Math.round(tip.file.end - tip.file.start)} ms</b>{tip.file.name}<span>{size(tip.file.bytes)}{tip.file.cached ? ", from cache" : ""}</span></div>}
            </div>
            <details>
              <summary>Show every file as a table</summary>
              <div className="files">
                <table>
                  <thead><tr><th>File</th><th>Type</th><th>Start</th><th>Time</th><th>Size</th></tr></thead>
                  <tbody>{r.lanes.flatMap((l) => l.files.map((f, i) => <tr key={l.name + i}><td>{f.name}</td><td>{l.name}</td><td>{Math.round(f.start)} ms</td><td>{Math.round(f.end - f.start)} ms</td><td>{size(f.bytes)}</td></tr>))}</tbody>
                </table>
              </div>
            </details>
            {drawn.triangles > 0 && (
              <p className="gpu">The 3D scene last drew <b>{drawn.triangles.toLocaleString("en")}</b> triangles in <b>{drawn.calls}</b> draw calls per frame{drawn.fps > 0 && <>, at <b>{drawn.fps}</b> frames per second</>}. It pauses while you read this section.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

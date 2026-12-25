"use client";

import { useEffect, useRef, useState } from "react";
import { pins } from "@/data/pins";
import { stations } from "@/data/stations";

export default function World() {
  const host = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [loaded, setLoaded] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    let stop: (() => void) | undefined;
    (async () => {
      try {
        // The words, the font and the still picture go first. On a very slow or data-saving connection they are all there is.
        const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
        if (net?.saveData || /2g/.test(net?.effectiveType ?? "")) throw new Error("Saving data");
        if (document.readyState !== "complete") await new Promise((go) => addEventListener("load", go, { once: true, signal: abort.signal }));
        const [{ createWorld }] = await Promise.all([import("@/lib/world"), document.fonts.ready]);
        if (abort.signal.aborted || !host.current) return;
        const cleanup = await createWorld(host.current, { station: setAt, progress: (p) => setLoaded((old) => Math.max(old, Math.min(p, 1))) }, abort.signal);
        if (abort.signal.aborted) cleanup();
        else stop = cleanup;
        setLoaded(1);
      } catch (error) {
        console.warn("The 3D view is not available here, showing the still picture.", error);
        document.documentElement.classList.add("no3d");
        setLoaded(1);
      }
    })();
    return () => {
      abort.abort();
      stop?.();
    };
  }, []);

  return (
    <>
      <div className="canvas" ref={host} aria-hidden="true">
        <picture>
          <source media="(max-width: 899px)" srcSet="/poster-small.webp" />
          <img src="/poster.webp" alt="" fetchPriority="high" />
        </picture>
      </div>
      <div className="pins">
        {pins.map((p) => {
          const [x, y] = p.to, Tag = p.href ? "a" : "div";
          return (
            <div className="pin" key={p.title + p.station} data-pin>
              <i style={{ width: Math.hypot(x, y), rotate: `${Math.atan2(y, x)}rad` }} />
              <Tag href={p.href} style={{ left: x, top: y }} data-side={x < 0 ? "left" : "right"}><b>{p.title}</b>{p.text}</Tag>
            </div>
          );
        })}
      </div>
      <div className="loading" data-done={loaded >= 1} aria-hidden="true">
        <i style={{ width: `${Math.round(loaded * 100)}%` }} />
      </div>
      <nav className="lift-nav" aria-label="Floors" data-on={at >= 1 && at <= stations.length}>
        {stations.map((s, i) => (
          <a key={s.id} href={`#${s.id}`} aria-current={at === i + 1 ? "step" : undefined}>{s.floor}</a>
        ))}
      </nav>
    </>
  );
}

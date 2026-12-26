"use client";

import { useEffect, useRef, useState } from "react";
import { pins } from "@/data/pins";
import { stations } from "@/data/stations";
import { built, onScene, setLoading, setWeather, wantsLive } from "@/lib/scene";

export default function World() {
  const host = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [loaded, setLoaded] = useState(0);

  useEffect(() => {
    const abort = new AbortController(), stops: (() => void)[] = [];
    const progress = (p: number) => setLoaded((old) => Math.max(old, Math.min(p, 1)));

    // The live scene: heavy, so it only comes when someone asks for night, rain or the construction.
    let started = false;
    const live = async () => {
      if (started || !wantsLive()) return;
      started = true;
      setLoading("Loading 3D");
      try {
        const { createWorld } = await import("@/lib/world");
        const stop = await createWorld(host.current!, { progress: (p) => setLoading(`Loading 3D, ${Math.round(p * 90)}%`) }, abort.signal);
        if (abort.signal.aborted) stop(); else stops.push(stop);
        setLoading("");
      } catch (error) {
        console.warn("The live 3D view is not available here.", error);
        setWeather("Evening");
        built();
        setLoading("3D is not available on this device");
      }
    };

    (async () => {
      try {
        if (process.env.NEXT_PUBLIC_FILM) { stops.push(await (await import("@/lib/world")).createWorld(host.current!, { progress }, abort.signal)); return; }
        // On a very slow or data-saving connection the words and the still picture are all there is.
        const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
        if (net?.saveData || /2g/.test(net?.effectiveType ?? "")) throw new Error("Saving data");
        await host.current!.querySelector("img")!.decode().catch(() => {}); // the first picture goes first
        const { createFilm } = await import("@/lib/film");
        if (abort.signal.aborted) return;
        const stop = await createFilm(host.current!, { station: setAt, progress }, abort.signal);
        if (abort.signal.aborted) { stop(); return; }
        stops.push(stop, onScene(live));
        live();
      } catch (error) {
        if (abort.signal.aborted) return;
        console.warn("Showing the still picture.", error);
        document.documentElement.classList.add("no3d");
      }
      setLoaded(1);
    })();
    return () => {
      abort.abort();
      stops.forEach((stop) => stop());
    };
  }, []);

  return (
    <>
      <div className="canvas" ref={host} aria-hidden="true">
        <picture>
          <source media="(max-width: 899px) and (orientation: portrait)" srcSet="/poster-small.webp" />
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

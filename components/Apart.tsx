"use client";

import Image from "next/image";
import { useState } from "react";
import type { Project } from "@/data/site";

/** The project picture, which can be pulled apart into the layers behind it. */
export default function Apart({ project: p }: { project: Project }) {
  const [front, setFront] = useState<number | null>(null);
  const picture = <Image src={p.image} alt="" width={p.whole ? 1912 : 1600} height={p.whole ? 987 : 1000} sizes="(max-width: 900px) 100vw, 60vw" />;
  // Each view says for itself whether it is a real screen.
  const drawn = front ? p.views?.[front - 1]?.illustration : p.illustration;
  const note = drawn && <span className="drawn">Illustration</span>;
  const layers: { name: string; kind: string; body: React.ReactNode }[] = [{ name: "Overview", kind: "screen", body: picture }];
  for (const v of p.views ?? []) layers.push({ name: v.name, kind: "view", body: <Image src={v.image} alt={`${p.title}: ${v.name}`} width={1440} height={900} sizes="(max-width: 900px) 90vw, 45vw" /> });
  if (p.routes) layers.push({ name: "Routes", kind: "text", body: <><h4>Routes</h4><ul>{p.routes.map((r) => <li key={r.method + r.path}><b>{r.method}</b><code>{r.path}</code><span>{r.does}</span></li>)}</ul></> });
  if (p.model) layers.push({ name: "Data", kind: "text", body: <><h4>Data</h4><ul className="tables">{p.model.map((t) => <li key={t.name}><b>{t.name}</b><code>{t.fields.map((f) => f.replace(" > ", " → ")).join(", ")}</code></li>)}</ul></> });
  if (layers.length < 2) return <div className={p.whole ? "picture whole" : "picture"}>{picture}{note}</div>;

  return (
    <div className="picture" data-apart={front !== null}>
      <div className="planes">
        {layers.map((l, i) => (
          <div className={`plane ${l.kind}`} key={l.name} aria-hidden={(front ?? 0) !== i} style={{ "--d": front === null ? 0 : (i - front + layers.length) % layers.length } as React.CSSProperties}>{l.body}</div>
        ))}
      </div>
      {note}
      <div className="apart-bar" role="group" aria-label={`Layers of ${p.title}`}>
        {front === null
          ? <button type="button" onClick={() => setFront(1)}>Take it apart</button>
          : <>
              {layers.map((l, i) => <button key={l.name} type="button" aria-pressed={front === i} onClick={() => setFront(i)}>{l.name}</button>)}
              <button type="button" onClick={() => setFront(null)}>Put it back</button>
            </>}
      </div>
    </div>
  );
}

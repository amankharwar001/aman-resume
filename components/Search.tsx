"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { moreWork, person, projects } from "@/data/site";
import { stations } from "@/data/stations";
import { rebuild, setWeather, weathers } from "@/lib/scene";

type Item = { group: string; name: string; detail: string; words?: string; href?: string; run?: () => void };

const top = () => scrollTo({ top: 0 });
const items: Item[] = [
  ...projects.map((p, i) => ({ group: "Projects", name: p.title, detail: p.kind, words: [p.summary, ...(p.stack ?? [])].join(" "), href: `#project-${i + 1}` })),
  ...moreWork.map((w) => ({ group: "More websites", name: w.title, detail: w.note, href: "#more" })),
  { group: "Sections", name: "About me", detail: "Who I am and how I work", words: "passion experience", href: "#me" },
  { group: "Sections", name: "Process", detail: "From idea to live", href: "#process" },
  { group: "Sections", name: "This page, measured", detail: "Load time and files on your device", words: "performance speed lcp", href: "#measured" },
  { group: "Sections", name: "Contact", detail: "Email and phone", words: "hire", href: "#contact" },
  ...stations.map((s) => ({ group: "Inside the building", name: s.floor, detail: s.tools || s.title, words: s.title, href: `#${s.id}` })),
  ...[["Email", person.email && `mailto:${person.email}`], ["Phone", person.phone && `tel:${person.phone.replaceAll(" ", "")}`], ["GitHub", person.github], ["LinkedIn", person.linkedin], ["Resume", person.resume]]
    .filter(([, href]) => href).map(([name, href]) => ({ group: "Links", name, detail: "Opens the link", href })),
  ...weathers.map((w) => ({ group: "3D scene", name: w, detail: w === "Rain" ? "Make it rain outside" : `See the building at ${w === "Night" ? "night" : "dusk"}`, run: () => { setWeather(w); top(); } })),
  { group: "3D scene", name: "Build it again", detail: "From drawing to finished building", words: "blueprint", run: () => { rebuild(); top(); } },
];

export default function Search() {
  const dialog = useRef<HTMLDialogElement>(null), list = useRef<HTMLUListElement>(null);
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const [live, setLive] = useState(true); // phones only have the film, so nothing there can change the scene
  const found = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((i) => (live || i.group !== "3D scene") && words.every((w) => `${i.name} ${i.detail} ${i.words ?? ""} ${i.group}`.toLowerCase().includes(w)));
  }, [text, live]);

  const open = () => { setLive(innerWidth >= 900); setText(""); setAt(0); if (!dialog.current?.open) dialog.current?.showModal(); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close(); else open();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [at, found]);

  const go = (item?: Item) => {
    if (!item) return;
    dialog.current?.close();
    if (item.run) item.run(); else location.href = item.href!;
  };
  const keys = (e: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && found.length) { e.preventDefault(); setAt((at + step + found.length) % found.length); }
    if (e.key === "Enter") { e.preventDefault(); go(found[at]); }
  };

  return (
    <>
      <button type="button" className="search-open" onClick={open} aria-haspopup="dialog" aria-label="Search">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="7.75" cy="7.75" r="5.25" /><path d="m12 12 4 4" /></svg>
        <kbd>Ctrl K</kbd>
      </button>
      <dialog className="search" ref={dialog} aria-label="Search this site" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className="search-box">
          <div className="search-top">
            <input value={text} onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={keys} placeholder="Try CRM or rain" aria-label="Search"
              role="combobox" aria-expanded="true" aria-controls="found" aria-activedescendant={found.length ? `found-${at}` : undefined} autoComplete="off" spellCheck={false} autoFocus />
            <button type="button" onClick={() => dialog.current?.close()}>Close</button>
          </div>
          <ul id="found" role="listbox" aria-label="Results" ref={list}>
            {found.map((i, n) => (
              <li key={i.group + i.name} role="presentation">
                {i.group !== found[n - 1]?.group && <p role="presentation">{i.group}</p>}
                <div id={`found-${n}`} role="option" aria-selected={n === at} onPointerMove={() => setAt(n)} onClick={() => go(i)}><b>{i.name}</b><span>{i.detail}</span></div>
              </li>
            ))}
          </ul>
          <p className="none" role="status">{found.length ? "" : "Nothing here by that name. Try a tool, such as MongoDB."}</p>
        </div>
      </dialog>
    </>
  );
}

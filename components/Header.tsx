"use client";

import { useEffect, useRef, useState } from "react";
import Search from "@/components/Search";
import { person } from "@/data/site";

const links = [["me", "About"], ["projects", "Projects"], ["process", "Process"]];

/** The floating bar. A light pill sits on the section in view and follows the pointer. */
export default function Header() {
  const nav = useRef<HTMLElement>(null), bar = useRef<HTMLElement>(null);
  const [here, setHere] = useState("");
  const [over, setOver] = useState("");
  const [menu, setMenu] = useState(false);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const at = over || here;

  useEffect(() => {
    // whichever section crosses the middle of the screen is the one being read
    const watch = new IntersectionObserver((list) => list.forEach((e) => e.isIntersecting && setHere(e.target.id)), { rootMargin: "-45% 0px -54% 0px" });
    document.querySelectorAll("#world, #me, #projects, #process, #measured, #contact").forEach((s) => watch.observe(s));
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const place = () => {
      const a = nav.current?.querySelector<HTMLElement>(`a[href="#${at}"]`);
      setPill(a ? { x: a.offsetLeft, w: a.offsetWidth } : null);
    };
    place();
    addEventListener("resize", place);
    document.fonts?.ready.then(place);
    return () => removeEventListener("resize", place);
  }, [at]);
  useEffect(() => {
    // Sections can grow while the page glides past them, so a jump is checked once it stops, unless the visitor took over.
    let stop = () => {};
    const settle = (id: string) => {
      stop();
      const target = id && document.getElementById(id);
      if (!target) return;
      const done = () => { stop(); target.scrollIntoView(); };
      const timer = "onscrollend" in window ? 0 : setTimeout(done, 1200);
      const events = ["wheel", "touchmove", "keydown"];
      stop = () => { clearTimeout(timer); removeEventListener("scrollend", done); events.forEach((e) => removeEventListener(e, stop)); };
      addEventListener("scrollend", done);
      events.forEach((e) => addEventListener(e, stop, { passive: true }));
    };
    const click = (e: MouseEvent) => { const a = (e.target as Element).closest?.('a[href^="#"]'); if (a) settle(a.getAttribute("href")!.slice(1)); };
    const jump = () => settle(location.hash.slice(1));
    addEventListener("click", click);
    addEventListener("hashchange", jump);
    return () => { stop(); removeEventListener("click", click); removeEventListener("hashchange", jump); };
  }, []);
  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    const away = (e: PointerEvent) => { if (!bar.current?.contains(e.target as Node)) setMenu(false); };
    addEventListener("keydown", key);
    addEventListener("pointerdown", away);
    return () => { removeEventListener("keydown", key); removeEventListener("pointerdown", away); };
  }, [menu]);

  return (
    <header ref={bar}>
      <div className="bar" data-light={!["", "world", "contact"].includes(here)}>
        <a className="name" href="#top">{person.name}<span>{person.role}</span></a>
        <nav aria-label="Main" ref={nav} onPointerLeave={() => setOver("")}>
          <i className="pill" style={pill ? { translate: `${pill.x}px 0`, width: pill.w, opacity: 1 } : undefined} />
          {links.map(([id, text]) => (
            <a key={id} href={`#${id}`} aria-current={here === id ? "true" : undefined} onPointerEnter={() => setOver(id)}>{text}</a>
          ))}
        </nav>
        <div className="bar-end">
          <Search />
          <a className="hire" href="#contact" aria-current={here === "contact" ? "true" : undefined}>Contact<span> me</span></a>
          <button type="button" className="burger" aria-expanded={menu} aria-controls="menu" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu(!menu)}><i /><i /></button>
        </div>
        <span className="read" aria-hidden="true" />
      </div>
      <nav className="menu" id="menu" aria-label="Menu" hidden={!menu}>
        {[...links, ["contact", "Contact"]].map(([id, text]) => <a key={id} href={`#${id}`} aria-current={here === id ? "true" : undefined} onClick={() => setMenu(false)}>{text}</a>)}
      </nav>
    </header>
  );
}

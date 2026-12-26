// Where the visitor is in the journey. Used by the film and by the live 3D scene, so both always agree.
export const LAST = 7, SPACE = 6; // contact, and the last station inside the journey
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

export function createScroll(host: HTMLElement) {
  const marks = [...document.querySelectorAll<HTMLElement>("[data-station]")];
  const track = document.querySelector<HTMLElement>("#world")!;
  let centers: number[] = [], lastTop = 0, endBottom = 0;
  const place = {
    vw: 1, vh: 1,
    /** Returns true when the size of the picture changed. */
    measure() {
      const w = host.clientWidth, h = host.clientHeight;
      const page = marks.map((m) => { const r = m.getBoundingClientRect(); return { top: r.top + scrollY, mid: r.top + scrollY + r.height / 2 }; });
      centers = page.map((p) => p.mid);
      centers[0] = h / 2;
      centers[LAST] = Math.min(centers[LAST], document.documentElement.scrollHeight - h / 2);
      lastTop = page[LAST].top;
      endBottom = track.getBoundingClientRect().bottom + scrollY;
      const changed = w !== place.vw || h !== place.vh;
      place.vw = w; place.vh = h;
      return changed;
    },
    /** 0 is the hero, then one step for each station. */
    read() {
      if (scrollY > endBottom) return LAST; // only once the journey has left the screen
      const y = scrollY + place.vh / 2;
      for (let i = 0; i < SPACE; i++) if (y < centers[i + 1]) return i + clamp((y - centers[i]) / (centers[i + 1] - centers[i]));
      return SPACE;
    },
    /** True while the page covers the picture. */
    hidden: () => scrollY > endBottom && scrollY + place.vh < lastTop,
    // the floor menu leaves before the projects slide under it
    station: (t: number) => (scrollY > endBottom - place.vh * 0.75 ? LAST : Math.min(Math.round(t), LAST)),
  };
  return place;
}

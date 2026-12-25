import type { CSSProperties } from "react";

/** Splits text into words that know their place (0 to 1), so CSS can bring them in one by one. *Stars* mark what matters. */
export default function Words({ text, from = 0, of }: { text: string; from?: number; of?: number }) {
  const words = text.split(" ");
  let strong = false;
  return words.map((w, i) => {
    if (w.startsWith("*")) strong = true;
    const Tag = strong ? "b" : "i";
    if (/\*[.,]?$/.test(w)) strong = false;
    return <span key={i}><Tag className="w" style={{ "--at": (from + i) / (of ?? words.length) } as CSSProperties}>{w.replaceAll("*", "")}</Tag>{" "}</span>;
  });
}

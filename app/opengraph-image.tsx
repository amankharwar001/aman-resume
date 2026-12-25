import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { person } from "@/data/site";

export const alt = `${person.name}, ${person.role}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const photo = await readFile(join(process.cwd(), "public/share.jpg"), "base64");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", color: "#fff", background: "#0d1013" }}>
        <img src={`data:image/jpeg;base64,${photo}`} width={1200} height={630} style={{ position: "absolute" }} />
        <div style={{ position: "absolute", width: 1200, height: 630, backgroundImage: "linear-gradient(90deg, rgba(8,10,13,0.92), rgba(8,10,13,0.6) 45%, rgba(8,10,13,0) 75%)" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 680, padding: 70 }}>
          <div style={{ fontSize: 32 }}>{`${person.name}, ${person.role.toLowerCase()}`}</div>
          <div style={{ fontSize: 62, lineHeight: 1.08, marginTop: 22 }}>{person.headline}</div>
        </div>
      </div>
    ),
    size,
  );
}

// Draws the film of the journey from the 3D scene. Only needed after a change to the scene, the camera or the people.
//
//   npm i --no-save puppeteer-core            (and ffmpeg on the PATH)
//   NEXT_PUBLIC_FILM=1 npx next build && npx next start -p 3457
//   node tools/film.mjs shoot wide <folder>   (and the same with "tall"; add 0/3, 1/3, 2/3 to share the work)
//   node tools/film.mjs pack <folder>         then build again without NEXT_PUBLIC_FILM
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import sharp from "sharp";

// How close together the pictures are in each tenth of a station: closer where more moves.
const DENSITY = [0.85, 1.1, 1.48, 1.57, 1.45, 1.15, 0.96, 0.96, 0.95, 0.82, 0.65, 0.67, 0.8, 0.83, 0.82, 0.81, 0.78, 0.76, 0.72, 0.78, 0.88, 1, 1.33, 1.58, 1.59, 1.29, 1.26, 1.52, 1.49, 1.14, 1, 1.35, 1.56, 1.44, 1.27, 1.39, 1.56, 1.43, 1.12, 0.83, 0.79, 1.01, 1.2, 1.36, 1.18, 0.96, 0.78, 0.69, 0.6, 0.73, 1.08, 1.42, 1.47, 1.37, 0.99, 0.72, 0.6, 0.64, 0.6, 0.6];
const COUNT = 1800, GOP = 10, PACK = 8; // pictures in all, from one full picture to the next, and full pictures in one file
const CUT = 5.545; // the view changes from the building to the earth here, in the dark

const times = [];
{
  const share = (t) => DENSITY[Math.min(Math.floor(t * 10), DENSITY.length - 1)], whole = DENSITY.reduce((a, b) => a + b, 0) / 10;
  const step = whole / (COUNT - 2);
  let sum = step;
  for (let t = 0; t < 6; t += 0.0002) { sum += share(t) * 0.0002; if (sum >= step) { sum -= step; times.push(+t.toFixed(4)); } }
  // each station has a picture of its own, where the journey comes to rest
  for (const s of [1, 2, 3, 4, 5]) times[times.reduce((k, t, n) => (Math.abs(t - s) < Math.abs(times[k] - s) ? n : k), 0)] = s;
  if (6 - times.at(-1) < 0.002) times.pop();
  times.push(6, 7); // 7 is contact, a single picture
}
const cut = times.findIndex((t) => t >= CUT), last = times.length - 1;
const keys = [];
for (let i = 0; i < last; i++) if (i < cut ? i % GOP === 0 : (i - cut) % GOP === 0) keys.push(i);
keys.push(last);

const SHAPES = { wide: { view: [1920, 1080, 1.5], out: [1920, 1080], crf: 29 }, tall: { view: [432, 936, 2.5], out: [720, 1560], crf: 30 } };
const [, , job, ...rest] = process.argv;
const name = (i) => String(i).padStart(4, "0") + ".jpg";

if (job === "shoot") {
  const [shape, folder, part = "0/1"] = rest, [w, h, dpr] = SHAPES[shape].view, dir = path.join(folder, shape);
  const [n, of] = part.split("/").map(Number), from = Math.floor((times.length * n) / of), to = Math.floor((times.length * (n + 1)) / of);
  const { default: puppeteer } = await import("puppeteer-core");
  fs.mkdirSync(dir, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--enable-gpu", "--ignore-gpu-blocklist"], protocolTimeout: 120000 });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr });
    await page.goto("http://localhost:3457", { waitUntil: "load" });
    await page.waitForFunction(() => document.querySelector(".canvas").film, { timeout: 120000 });
    // everybody's own movements follow the scroll position too, so they are the same in every part
    const shoot = (t) => page.evaluate((t, clock) => document.querySelector(".canvas").film(t, clock), t, t * 4);
    const notes = {};
    for (let i = 0; i < 6; i++) await shoot(times[Math.max(0, from - 20)]); // shadows and reflections settle
    for (let i = Math.max(0, from - 20); i < to; i++) {
      if (i === last) for (let n = 0; n < 6; n++) await shoot(times[i]);
      const { picture, ...note } = await shoot(times[i]);
      if (i < from) continue;
      fs.writeFileSync(path.join(dir, name(i)), Buffer.from(picture.split(",")[1], "base64"));
      notes[i] = note;
      if (i % 100 === 0) console.log(shape, i, "of", times.length);
    }
    fs.writeFileSync(path.join(dir, `notes-${n}.json`), JSON.stringify(notes));
  } finally { await browser.close(); }
}

/** The pictures of a raw H.264 stream, each with its length in front of every part, and the decoder's settings. */
function unpack(stream) {
  const parts = [], heads = {};
  for (let i = stream.indexOf("000001", 0, "hex"); i >= 0;) {
    const next = stream.indexOf("000001", i + 3, "hex");
    let end = next < 0 ? stream.length : next;
    while (stream[end - 1] === 0) end--;
    parts.push(stream.subarray(i + 3, end));
    i = next;
  }
  const pictures = [];
  for (const part of parts) {
    const type = part[0] & 31;
    if (type === 7 || type === 8) heads[type] ??= part;
    if (type !== 1 && type !== 5) continue;
    const length = Buffer.alloc(4);
    length.writeUInt32BE(part.length);
    if (part[1] & 128) pictures.push({ key: type === 5, bytes: [] }); // the first slice of a picture
    pictures.at(-1).bytes.push(length, part);
  }
  const sps = heads[7], pps = heads[8], size = (b) => Buffer.from([b.length >> 8, b.length & 255]);
  const high = sps[1] === 100 ? [Buffer.from([0xfd, 0xf8, 0xf8, 0])] : [];
  return {
    codec: "avc1." + sps.subarray(1, 4).toString("hex"),
    description: Buffer.concat([Buffer.from([1, sps[1], sps[2], sps[3], 0xff, 0xe1]), size(sps), sps, Buffer.from([1]), size(pps), pps, ...high]).toString("base64"),
    pictures: pictures.map((p) => ({ key: p.key, bytes: Buffer.concat(p.bytes) })),
  };
}

if (job === "pack") {
  const [folder] = rest, reel = { times, keys, shapes: {}, pins: {} };
  const made = await Promise.all(Object.entries(SHAPES).map(async ([shape, { out, crf }]) => {
    const file = path.join(folder, shape + ".h264");
    await promisify(execFile)("ffmpeg", ["-v", "error", "-y", "-framerate", "30", "-i", path.join(folder, shape, "%04d.jpg"),
      "-vf", `scale=${out.join(":")}:flags=lanczos:out_range=tv:out_color_matrix=bt709,format=yuv420p`, "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-c:v", "libx264", "-preset", "slower", "-crf", String(crf), "-g", "9999", "-bf", "0", "-sc_threshold", "0",
      "-force_key_frames", keys.map((k) => (Math.max(0, k - 0.5) / 30).toFixed(4)).join(","), file]);
    return [shape, out, unpack(fs.readFileSync(file))];
  }));
  fs.rmSync("public/film", { recursive: true, force: true });
  fs.mkdirSync("public/film", { recursive: true });
  for (const [shape, size, { codec, description, pictures }] of made) {
    const found = pictures.flatMap((p, i) => (p.key ? [i] : []));
    if (pictures.length !== times.length || found.join() !== keys.join()) throw new Error(`${shape}: ${pictures.length} pictures, ${found.length} full ones; expected ${times.length} and ${keys.length}`);
    const starts = keys.filter((_, n) => n % PACK === 0 && n < keys.length - 1).concat(last);
    const packs = starts.map((from, n) => {
      const group = pictures.slice(from, starts[n + 1] ?? pictures.length).map((p) => p.bytes), bytes = Buffer.concat(group);
      const file = `/film/${shape}-${n}-${createHash("sha1").update(bytes).digest("hex").slice(0, 8)}.bin`;
      fs.writeFileSync("public" + file, bytes);
      return { file, from, sizes: group.map((b) => b.length) };
    });
    const all = packs.map((p) => p.sizes.reduce((a, b) => a + b, 0));
    console.log(shape, packs.length, "files,", Math.round(all.reduce((a, b) => a + b) / 1000), "KB in all, the first", Math.round(all[0] / 1000), "KB, the largest", Math.round(Math.max(...all) / 1000), "KB");
    reel.shapes[shape] = { size, codec, description, packs };
    await sharp(path.join(folder, shape, name(0))).resize(shape === "wide" ? 1600 : 720).webp({ quality: 64, effort: 6 }).toFile(shape === "wide" ? "public/poster.webp" : "public/poster-small.webp");
  }
  // where the labels hang in the wide pictures: every fifth is enough, they move evenly in between
  const pinStations = [...fs.readFileSync("data/pins.ts", "utf8").matchAll(/station: (\d)/g)].map((m) => +m[1]);
  const notes = Object.assign({}, ...fs.readdirSync(path.join(folder, "wide")).filter((f) => f.startsWith("notes")).map((f) => JSON.parse(fs.readFileSync(path.join(folder, "wide", f), "utf8"))));
  for (const [i, note] of Object.entries(notes)) {
    if (i % 5 && !Number.isInteger(times[i])) continue;
    const near = note.pins.flatMap(([x, y, front], n) => (front && Math.abs(times[i] - pinStations[n]) < 0.42 ? [[n, +x.toFixed(4), +y.toFixed(4)]] : []));
    if (near.length) reel.pins[i] = near;
  }
  fs.writeFileSync("data/film.json", JSON.stringify(reel));
  console.log(times.length, "pictures,", Math.round(fs.statSync("data/film.json").size / 1000), "KB of notes");
}

if (job === "times") console.log(times.length, "pictures, cut at", cut, "of", last, "| smallest step", Math.min(...times.slice(1).map((t, i) => t - times[i])).toFixed(4), "largest", Math.max(...times.slice(1, -1).map((t, i) => t - times[i])).toFixed(4));

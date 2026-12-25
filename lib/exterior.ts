import * as T from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { person } from "@/data/site";

type Part = (parent: T.Object3D, w: number, h: number, d: number, m: T.Material, x?: number, y?: number, z?: number, tile?: number) => T.Mesh;
/** What lib/building.ts lends to the outside of the house. */
export type Tools = {
  root: T.Group;
  roof: T.Group; // its floor is the roof deck
  glass: T.Material;
  black: T.Material;
  mat: (p: T.MeshStandardMaterialParameters) => T.MeshStandardMaterial;
  surface: (name: string, turn?: number) => { map: T.Texture; normalMap: T.Texture; roughnessMap: T.Texture; metalnessMap: T.Texture; metalness: number; roughness: number };
  glow: (color: string, power: number) => T.MeshBasicMaterial;
  drawn: (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => T.CanvasTexture;
  block: Part;
  mesh: (parent: T.Object3D, geo: T.BufferGeometry, m: T.Material, x?: number, y?: number, z?: number) => T.Mesh;
  many: (parent: T.Object3D, geo: T.BufferGeometry, m: T.Material, spots: T.Matrix4[], shadow?: boolean) => T.InstancedMesh;
  at: (x: number, y: number, z: number, ry?: number) => T.Matrix4;
  load: (name: string) => Promise<GLTF>;
  own: (m: T.MeshStandardMaterial) => void; // gives a loaded material the outdoor reflections
};

/**
 * The outside: a recessed stone ground floor, a middle floor behind bronze fins,
 * a wide stone frame around the top floor with a terrace, and a garden with a pavilion on the roof.
 */
export async function createExterior(k: Tools, H: number, W: number, D: number) {
  const { root, roof, glass, black, mat, surface, glow, drawn, block, mesh, many, at } = k;
  const family = getComputedStyle(document.body).fontFamily;

  const stone = mat({ ...surface("limestone"), metalness: 0, color: new T.Color(1.42, 1.4, 1.08) }); // the evening sky is blue, so stone gets a warm tint
  const plain = mat({ color: new T.Color(0.95, 0.93, 0.62), roughness: 0.78, metalness: 0 });
  const bronze = mat({ color: "#a98662", metalness: 1, roughness: 0.36 });
  const veneer = surface("walnut_veneer");
  // timber undersides, washed by the lamps set into them
  const soffit = mat({ ...veneer, metalness: 0, color: "#b5a596", emissive: "#ffd2a4", emissiveMap: veneer.map, emissiveIntensity: 0.42 });
  const deck = mat({ ...surface("wood_floor"), metalness: 0, color: "#a3917f" });
  const soil = mat({ color: "#2a221b", roughness: 1, metalness: 0 });
  const warm = glow("#ffd3a1", 3.4), lamp = glow("#ffe3bf", 6);

  const flat = (o: T.Mesh) => { o.castShadow = o.receiveShadow = false; return o; };
  const sheet = (parent: T.Object3D, w: number, h: number, x: number, y: number, z: number, turn = 0) => {
    const o = flat(mesh(parent, new T.PlaneGeometry(w, h), glass, x, y, z));
    o.rotation.y = turn;
  };
  /** A slab around the house, leaving the rooms inside untouched. */
  const ring = (y: number, h: number, x: number, back: number, front: number, m: T.Material) => {
    const ix = W / 2 + 0.1, iz = D / 2 + 0.1;
    block(root, x * 2, h, front - iz, m, 0, y, (front + iz) / 2);
    block(root, x * 2, h, back - iz, m, 0, y, -(back + iz) / 2);
    for (const s of [-1, 1]) block(root, x - ix, h, iz * 2, m, (s * (x + ix)) / 2, y, 0);
  };
  const spots: T.Matrix4[] = [];
  const downlight = (x: number, y: number, z: number) => spots.push(at(x, y, z));

  /* ---------- the frame around the top floor ---------- */
  const X = 5.7, BACK = 3.5, FRONT = 5.05, y2 = 2 * H, y3 = 3 * H;
  ring(y2 - 0.03, 0.4, X, BACK, FRONT, plain);
  ring(y3 - 0.02, 0.4, X, BACK, FRONT, plain);
  for (const s of [-1, 1]) block(root, 0.24, H - 0.36, BACK + FRONT, stone, s * (X - 0.12), y2 + H / 2 - 0.02, (FRONT - BACK) / 2, 2.6);
  const front = FRONT - D / 2 - 0.12;
  for (const y of [y2, y3]) {
    block(root, X * 2 - (y === y3 ? 0.5 : 0.14), 0.02, front - 0.1, soffit, 0, y - 0.235, D / 2 + 0.1 + front / 2, 1.6);
    for (const s of [-1, 1]) block(root, 0.86, 0.02, D, soffit, s * 5.03, y - 0.235, 0, 1.6);
    for (let i = 0; i < 9; i++) downlight(-4.8 + i * 1.2, y - 0.248, D / 2 + 1);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) downlight(s * 5.03, y - 0.248, -2.6 + i * 1.6);
  }
  block(root, X * 2 - 0.5, 0.02, D / 2 + 1.75 - D / 2 - 0.1, deck, 0, y2 + 0.175, D / 2 + 0.92, 2.2);
  // terrace railing and planters
  block(root, X * 2 - 0.5, 0.035, 0.05, bronze, 0, y2 + 1.2, FRONT - 0.16);
  for (let i = 0; i < 6; i++) sheet(root, 1.78, 0.98, -4.55 + i * 1.82, y2 + 0.68, FRONT - 0.16);

  /* ---------- middle floor: bronze fins in front of the glass, lit fins on the sides ---------- */
  ring(H, 0.3, 5, 3.6, 3.95, plain);
  const fins: T.Matrix4[] = [];
  for (let i = 0; i <= 16; i++) fins.push(at(-4.8 + i * 0.6, H * 1.5 - 0.04, 3.72, Math.PI / 2));
  for (const s of [-1, 1]) for (let i = 0; i <= 22; i++) fins.push(at(s * 4.86, H * 1.5 - 0.04, -3.3 + i * 0.3));
  many(root, new T.BoxGeometry(0.2, H - 0.42, 0.045), bronze, fins);
  const wash = drawn(8, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#ffd9ae"); g.addColorStop(0.3, "#a57a50"); g.addColorStop(0.65, "#5f432b"); g.addColorStop(1, "#ffcf9b");
    c.fillStyle = g; c.fillRect(0, 0, 8, 256);
  });
  const lit = mat({ color: "#3b2a1d", roughness: 0.8, metalness: 0, emissive: "#fff", emissiveMap: wash, emissiveIntensity: 1.5 });
  for (const s of [-1, 1]) flat(mesh(root, new T.PlaneGeometry(D + 0.4, H - 0.42), lit, s * 4.69, H * 1.5 - 0.04, 0)).rotation.y = (s * Math.PI) / 2;

  /* ---------- entrance ---------- */
  block(root, 4.6, 0.42, 1.75, black, 0, 2.97, D / 2 + 1);
  block(root, 4.4, 0.02, 1.6, soffit, 0, 2.75, D / 2 + 1, 1.6);
  for (const x of [-1.6, -0.55, 0.55, 1.6]) downlight(x, 2.738, D / 2 + 1.1);
  const name = drawn(1536, 160, (c) => {
    c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `650 118px ${family}`; c.letterSpacing = "6px"; c.fillText(person.name, 768, 88);
  });
  const sign = new T.MeshBasicMaterial({ map: name, color: new T.Color("#fff0dc").multiplyScalar(2.6), transparent: true, depthWrite: false });
  flat(mesh(root, new T.PlaneGeometry(3.45, 0.36), sign, 0, 2.97, D / 2 + 1.884));
  for (let i = 0; i < 3; i++) {
    block(root, 5 + i * 0.5, 0.1, 0.5, plain, 0, 0.06 - i * 0.09, D / 2 + 0.7 + i * 0.36);
    flat(block(root, 4.9 + i * 0.5, 0.012, 0.012, warm, 0, -0.002 - i * 0.09, D / 2 + 0.955 + i * 0.36));
  }

  /* ---------- planting ---------- */
  const shrubs: { x: number; y: number; z: number; s: number }[] = [];
  let seed = 9;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const planter = (x: number, y: number, z: number, w: number, d: number, h: number, size: number, m: T.Material = plain) => {
    block(root, w, h, d, m, x, y + h / 2, z);
    block(root, w - 0.08, 0.02, d - 0.08, soil, x, y + h, z);
    flat(block(root, w - 0.06, 0.02, d - 0.06, warm, x, y + 0.012, z)).scale.set(1.035, 1, 1.05);
    const long = Math.max(w, d), n = Math.round(long / 0.3);
    for (let i = 0; i < n; i++) {
      const along = (i + 0.5) * (long / n) - long / 2, side = (rnd() - 0.5) * Math.min(w, d) * 0.4;
      shrubs.push({ x: x + (w > d ? along : side), y: y + h - 0.02, z: z + (w > d ? side : along), s: size * (0.8 + rnd() * 0.45) });
    }
  };
  for (const s of [-1, 1]) {
    planter(s * 4.15, -0.14, D / 2 + 1.05, 2.4, 0.7, 0.5, 0.72); // beside the steps
    planter(s * 5.3, -0.14, -0.2, 0.75, 5.8, 0.5, 0.85); // along the sides
    planter(s * 4.35, y2 + 0.18, FRONT - 0.5, 2, 0.42, 0.42, 0.55, black); // terrace
  }

  /* ---------- roof garden and pavilion ---------- */
  const r0 = y3 + 0.18;
  block(roof, W + 1.9, 0.03, D + 1.5, deck, 0, 0.04, 0.6, 2.2);
  const edge = X - 0.2, zf = FRONT - 0.2, zb = -BACK + 0.2;
  block(roof, edge * 2, 0.035, 0.05, bronze, 0, 1.08, zf);
  block(roof, edge * 2, 0.035, 0.05, bronze, 0, 1.08, zb);
  for (const s of [-1, 1]) {
    block(roof, 0.05, 0.035, zf - zb, bronze, s * edge, 1.08, (zf + zb) / 2);
    sheet(roof, zf - zb, 1, s * edge, 0.56, (zf + zb) / 2, Math.PI / 2);
  }
  for (let i = 0; i < 6; i++) sheet(roof, 1.77, 1, -4.5 + i * 1.8, 0.56, zf);
  const px = 2.2, pz = -0.3, pw = 5, pd = 4.2, ph = 2.75;
  const hut = new T.Group();
  hut.position.set(px, 0.05, pz);
  roof.add(hut);
  block(hut, pw + 1.3, 0.2, pd + 1.5, plain, 0, ph + 0.1, 0.1);
  block(hut, pw + 1.1, 0.02, pd + 1.3, soffit, 0, ph - 0.01, 0.1, 1.6);
  for (const x of [-1, 1]) for (const z of [-1, 1]) block(hut, 0.08, ph, 0.08, bronze, (x * pw) / 2, ph / 2, (z * pd) / 2);
  for (let i = 1; i < 4; i++) block(hut, 0.04, ph, 0.06, bronze, -pw / 2 + (i * pw) / 4, ph / 2, pd / 2);
  sheet(hut, pw, ph, 0, ph / 2, pd / 2);
  for (const s of [-1, 1]) sheet(hut, pd, ph, (s * pw) / 2, ph / 2, 0, Math.PI / 2);
  block(hut, pw, ph, 0.12, soffit, 0, ph / 2, -pd / 2, 1.4);
  for (let i = 0; i < 4; i++) for (const z of [-0.9, 1]) spots.push(at(px - 1.9 + i * 1.27, y3 + 0.15 + 0.05 + ph - 0.03, pz + z));
  const cloth = mat({ color: "#cfc6b8", roughness: 0.95, metalness: 0 });
  for (const [x, turn] of [[-0.9, 0.25], [1.1, -0.3]]) {
    const sofa = new T.Group();
    sofa.position.set(x, 0, -0.7);
    sofa.rotation.y = turn;
    hut.add(sofa);
    block(sofa, 1.7, 0.36, 0.85, cloth, 0, 0.26, 0);
    block(sofa, 1.7, 0.5, 0.2, cloth, 0, 0.6, -0.34);
    for (const s of [-1, 1]) block(sofa, 0.18, 0.22, 0.85, cloth, s * 0.77, 0.52, 0);
  }
  planter(-3.5, r0 - 0.02, 2.2, 1.5, 1.5, 0.55, 0.55);
  planter(-2.2, r0 - 0.02, -1.6, 1.5, 1.5, 0.55, 0.55);
  planter(-4.95, r0 - 0.02, 0, 0.5, 5, 0.45, 0.7);
  planter(3, r0 - 0.02, 4.4, 4, 0.5, 0.4, 0.55);

  // a slim light on the roof: the place where finished work leaves the building
  const mastX = -0.75, mastZ = -2.2, top = 5.6;
  mesh(roof, new T.CylinderGeometry(0.018, 0.075, top, 20), bronze, mastX, top / 2, mastZ);
  flat(mesh(roof, new T.CylinderGeometry(0.012, 0.012, top - 0.6, 8), warm, mastX, top / 2 + 0.2, mastZ + 0.07));
  const beacon = glow("#ffb070", 6);
  flat(mesh(roof, new T.SphereGeometry(0.06, 20, 14), beacon, mastX, top + 0.05, mastZ));

  many(root, new T.CylinderGeometry(0.055, 0.055, 0.012, 20), lamp, spots, false).receiveShadow = false;

  /* ---------- path lights ---------- */
  const posts: T.Matrix4[] = [], heads: T.Matrix4[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    posts.push(at(s * 3.1, 0.16, D / 2 + 2.6 + i * 1.8));
    heads.push(at(s * 3.1, 0.44, D / 2 + 2.6 + i * 1.8));
  }
  many(root, new T.BoxGeometry(0.1, 0.62, 0.1), bronze, posts);
  many(root, new T.BoxGeometry(0.085, 0.05, 0.104), lamp, heads, false);

  /* ---------- trees and shrubs (Poly Haven, CC0) ---------- */
  const place = (gltf: GLTF, node: string, where: { x: number; y: number; z: number; s: number }[]) => {
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.getObjectByName(node)!.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const m = o.material as T.MeshStandardMaterial;
      k.own(m);
      if (m.name === "leaf") m.color.setRGB(1.35, 1.55, 0.36);
      const spin = new T.Object3D();
      const made = many(root, o.geometry, m, where.map(({ x, y, z, s }, i) => {
        spin.position.set(x, y, z);
        spin.rotation.y = i * 2.4 + x;
        spin.scale.setScalar(s);
        spin.updateMatrix();
        return spin.matrix.clone().multiply(o.matrixWorld);
      }), false);
      made.receiveShadow = false;
      made.userData.plant = true;
    });
  };
  const [tree, shrub] = await Promise.all([k.load("tree"), k.load("shrub")]);
  const trees = [
    { x: -7.6, y: -0.14, z: 4.4, s: 1.2 }, { x: 8, y: -0.14, z: -1.6, s: 1.35 },
    { x: -3.5, y: r0 + 0.5, z: 2.2, s: 0.62 }, { x: -2.2, y: r0 + 0.5, z: -1.6, s: 0.7 },
  ];
  place(tree, "tree", trees);
  ["shrub_c", "shrub_d", "shrub_e"].forEach((n, i) => place(shrub, n, shrubs.filter((_, j) => j % 3 === i).map((p) => ({ ...p, s: p.s * [0.8, 1, 1.15][i] }))));
  for (const { x, z } of trees.slice(0, 2)) {
    block(root, 1.9, 0.42, 1.9, plain, x, 0.06, z);
    block(root, 1.8, 0.02, 1.8, soil, x, 0.27, z);
    flat(block(root, 1.94, 0.02, 1.94, warm, x, -0.12, z));
  }

  return {
    tick(clock: number) { beacon.color.setRGB(6, 3.4, 1.7).multiplyScalar(0.25 + 0.75 * Math.max(0, Math.sin(clock * 1.4)) ** 2); },
  };
}

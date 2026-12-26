import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { createExterior } from "./exterior";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** Storey height in metres. Level 0 is data, 1 is server, 2 is interface, 3 is the roof. */
export const H = 3.4;
const W = 9, D = 6.4;
/** Centre of the glass lift. People enter it from the back of the building (-z). */
export const LIFT = { x: 3.62, z: 2.2 };
/** Where people sit, and the way they face there (0 looks at the street). */
export const SEATS = {
  aman: { level: 2, x: -0.12, z: -0.8, yaw: Math.PI },
  team: { level: 2, x: -3.15, z: 1.3, yaw: -Math.PI / 2 },
  deploy: { level: 0, x: -3.05, z: 1.05, yaw: -Math.PI / 2 },
};
const floorY = (level: number) => level * H + 0.15;

type Paint = T.MeshStandardMaterialParameters;

/** Lets the page react to scrolling between two heavy steps. */
const breath = () => new Promise((done) => setTimeout(done));

export async function createBuilding(manager: T.LoadingManager, anisotropy: number) {
  const root = new T.Group();
  const levels = [0, 1, 2, 3].map((i) => {
    const g = new T.Group();
    g.position.y = floorY(i);
    root.add(g);
    return g;
  });

  /* ---------- textures and materials ---------- */
  const images = new T.TextureLoader(manager);
  const surface = (name: string, turn = 0) => {
    const load = (kind: string) => {
      const t = images.load(`/3d/${name}_${kind}.webp`);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = anisotropy;
      t.rotation = turn;
      if (kind === "color") t.colorSpace = T.SRGBColorSpace;
      return t;
    };
    const arm = load("arm");
    return { map: load("color"), normalMap: load("normal"), roughnessMap: arm, metalnessMap: arm, metalness: 1, roughness: 1 };
  };
  const concrete = surface("concrete_wall_008"), walnut = surface("walnut_veneer"), planks = surface("wood_floor");
  const limestone = surface("limestone");

  // every material belongs to a level, so it can later receive that room's own reflections
  const materials = levels.map(() => new Set<T.MeshStandardMaterial>());
  const mat = (level: number, p: Paint) => {
    const m = new T.MeshStandardMaterial(p);
    materials[level].add(m);
    return m;
  };
  const kit = levels.map((_, i) => ({
    black: mat(i, { color: "#121314", metalness: 0.7, roughness: 0.42 }),
    plastic: mat(i, { color: "#17181a", metalness: 0, roughness: 0.5 }),
    steel: mat(i, { color: "#8d9195", metalness: 1, roughness: 0.34 }),
    white: mat(i, { color: "#d9dad8", metalness: 0, roughness: 0.55 }),
    concrete: mat(i, { ...concrete, color: i === 3 ? "#c9c4bb" : "#d4d7da" }),
  }));

  const mesh = (parent: T.Object3D, geo: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) => {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  // box whose texture keeps its real size: one repeat every `tile` metres
  const block = (parent: T.Object3D, w: number, h: number, d: number, m: T.Material, x = 0, y = 0, z = 0, tile = 2) => {
    const geo = new T.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv, faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = faces[Math.floor(i / 4)];
      uv.setXY(i, (uv.getX(i) * u) / tile + x * 0.37, (uv.getY(i) * v) / tile + y * 0.31);
    }
    return mesh(parent, geo, m, x, y, z);
  };
  const soft = (parent: T.Object3D, w: number, h: number, d: number, r: number, m: T.Material, x = 0, y = 0, z = 0) =>
    mesh(parent, new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z);
  const tube = (parent: T.Object3D, r: number, h: number, m: T.Material, x = 0, y = 0, z = 0, sides = 32) =>
    mesh(parent, new T.CylinderGeometry(r, r, h, sides), m, x, y, z);
  const rod = (parent: T.Object3D, a: T.Vector3, b: T.Vector3, r: number, m: T.Material) => {
    const o = tube(parent, r, a.distanceTo(b), m, 0, 0, 0, 10);
    o.position.copy(a).lerp(b, 0.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return o;
  };
  const glow = (color: string, power: number) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });
  const M = new T.Object3D();
  const many = (parent: T.Object3D, geo: T.BufferGeometry, m: T.Material, spots: T.Matrix4[], shadow = true) => {
    const o = new T.InstancedMesh(geo, m, spots.length);
    spots.forEach((s, i) => o.setMatrixAt(i, s));
    o.castShadow = shadow;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const at = (x: number, y: number, z: number, ry = 0) => {
    M.position.set(x, y, z);
    M.rotation.set(0, ry, 0);
    M.updateMatrix();
    return M.matrix.clone();
  };
  const family = getComputedStyle(document.body).fontFamily;
  const drawn = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d")!);
    const t = new T.CanvasTexture(canvas);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = anisotropy;
    return t;
  };

  await breath();
  /* ---------- shell ---------- */
  const facade = mat(3, { ...limestone, color: new T.Color(1.42, 1.4, 1.08), metalness: 0 });
  const oak = mat(2, { ...planks, color: "#b3b0ae" });
  const tiles = mat(1, { color: "#aeb4ba", roughness: 0.16, metalness: 0.1 });
  const polished = mat(0, { ...concrete, color: "#7d8085", roughness: 0.45 });
  const outer = kit[3];
  // the lift needs an opening in every floor it passes
  const holed = (parent: T.Object3D, w: number, h: number, d: number, m: T.Material, y: number, z: number, tile = 2) => {
    const x0 = LIFT.x - 0.72, x1 = LIFT.x + 0.72, z0 = LIFT.z - 0.72, z1 = LIFT.z + 0.72, back = z - d / 2, front = z + d / 2;
    block(parent, x0 + w / 2, h, d, m, (x0 - w / 2) / 2, y, z, tile);
    block(parent, w / 2 - x1, h, d, m, (x1 + w / 2) / 2, y, z, tile);
    block(parent, x1 - x0, h, z0 - back, m, LIFT.x, y, (back + z0) / 2, tile);
    block(parent, x1 - x0, h, front - z1, m, LIFT.x, y, (z1 + front) / 2, tile);
  };
  for (let i = 0; i <= 3; i++) (i === 1 || i === 2 ? holed(root, W + 0.2, 0.3, D + 0.2, outer.concrete, i * H, 0, 3) : block(root, W + (i ? 0.2 : 1.1), 0.3, D + (i ? 0.2 : 1.1), outer.concrete, 0, i * H, 0, 3));
  for (const s of [-1, 1]) block(root, 0.16, H * 3, D + 0.1, facade, s * (W / 2 + 0.08), H * 1.5, 0, 1.6);
  block(root, W + 0.3, H * 3, 0.16, facade, 0, H * 1.5, -D / 2 - 0.08, 1.6);
  [polished, tiles, oak].forEach((m, i) => {
    const room = H - 0.3, y = room / 2;
    if (i) holed(levels[i], W, 0.02, D, m, 0.01, 0, i === 2 ? 2.4 : 3);
    else block(levels[i], W, 0.02, D, m, 0, 0.01, 0, 3);
    for (const s of [-1, 1]) block(levels[i], 0.1, room, D, i === 1 ? kit[1].white : kit[i].concrete, s * (W / 2 - 0.05), y, 0, 3);
    block(levels[i], W, room, 0.1, i === 1 ? kit[1].black : kit[i].concrete, 0, y, -D / 2 + 0.05, 3);
    if (i < 2) holed(levels[i], W, 0.04, D, kit[i].plastic, room - 0.02, 0);
    else block(levels[i], W, 0.04, D, kit[2].white, 0, room - 0.02, 0);
  });

  // glass adds only reflections, the way a clean window does
  const glass = new T.MeshPhysicalMaterial({ color: 0, roughness: 0.02, metalness: 0, blending: T.AdditiveBlending, transparent: true, depthWrite: false, envMapIntensity: 1.3 });
  const doors: { left: T.Group; right: T.Group }[] = [];
  const paneW = W / 6;
  for (let i = 0; i < 3; i++) {
    const pane = (n: number, z: number) => {
      const g = new T.Group();
      g.position.set(-W / 2 + paneW * (n + 0.5), (H - 0.3) / 2, z);
      levels[i].add(g);
      const h = H - 0.3;
      for (const s of [-1, 1]) {
        block(g, 0.05, h, 0.09, outer.black, s * (paneW / 2 - 0.025));
        block(g, paneW, 0.06, 0.09, outer.black, 0, s * (h / 2 - 0.03));
      }
      const sheet = mesh(g, new T.PlaneGeometry(paneW - 0.1, h - 0.12), glass);
      sheet.castShadow = sheet.receiveShadow = false;
      return g;
    };
    [0, 1, 4, 5].forEach((n) => pane(n, D / 2 - 0.05));
    doors.push({ left: pane(2, D / 2 - 0.16), right: pane(3, D / 2 - 0.16) });
  }

  await breath();
  /* ---------- interface: a working desk ---------- */
  const ui = levels[2];
  const wood = mat(2, { ...walnut, color: "#b9b2ae" });
  many(ui, new T.BoxGeometry(0.045, 3.0, 0.05), wood, Array.from({ length: 62 }, (_, i) => at(-4.3 + i * 0.09, 1.52, -3.05)));
  block(ui, 2.1, 0.045, 0.85, wood, 0, 0.74, -1.5, 1.1);
  for (const x of [-0.95, 0.95]) {
    for (const z of [-1.86, -1.14]) block(ui, 0.045, 0.72, 0.045, kit[2].black, x, 0.36, z);
    block(ui, 0.045, 0.045, 0.72, kit[2].black, x, 0.03, -1.5);
  }
  block(ui, 1.9, 0.045, 0.045, kit[2].black, 0, 0.66, -1.84);

  const site = drawn(1920, 1080, (c) => {
    const sky = c.createLinearGradient(0, 0, 1920, 1080);
    sky.addColorStop(0, "#0f1c2e"); sky.addColorStop(0.6, "#31486b"); sky.addColorStop(1, "#c48a5e");
    c.fillStyle = sky; c.fillRect(0, 0, 1920, 1080);
    c.fillStyle = "#fff"; c.font = `700 34px ${family}`; c.fillText("Harbour House", 90, 96);
    c.font = `500 28px ${family}`; ["Rooms", "Dining", "Events", "Book"].forEach((t, i) => c.fillText(t, 1290 + i * 140, 96));
    c.font = `800 128px ${family}`; c.fillText("Stay by", 90, 420); c.fillText("the water", 90, 550);
    c.font = `400 36px ${family}`; c.fillText("Twelve quiet rooms, five minutes from the station.", 90, 640);
    c.fillStyle = "#fff"; c.beginPath(); c.roundRect(90, 710, 300, 84, 8); c.fill();
    c.fillStyle = "#0f1c2e"; c.font = `700 32px ${family}`; c.fillText("Check dates", 148, 763);
    [0, 1, 2].forEach((i) => {
      const x = 1110 + i * 250;
      c.fillStyle = "rgba(255,255,255,.14)"; c.beginPath(); c.roundRect(x, 700 - i * 90, 220, 500, 12); c.fill();
      c.fillStyle = "rgba(255,255,255,.85)"; c.font = `700 26px ${family}`; c.fillText(["Garden", "Harbour", "Loft"][i], x + 24, 750 - i * 90);
    });
  });
  const editor = drawn(1080, 1080, (c) => {
    c.fillStyle = "#14171c"; c.fillRect(0, 0, 1080, 1080);
    c.fillStyle = "#1c2027"; c.fillRect(0, 0, 1080, 64);
    c.font = "26px Consolas, monospace"; c.fillStyle = "#c9d1d9"; c.fillText("booking.tsx", 40, 42);
    const lines: [number, string, string][] = [
      [0, "export default async function Page() {", "#9ecbff"], [1, "const rooms = await getRooms();", "#e6edf3"], [0, "", ""],
      [1, "return (", "#9ecbff"], [2, "<main>", "#7ee2a8"], [3, "<Hero title=\"Stay by the water\" />", "#7ee2a8"], [3, "<Dates onChange={setDates} />", "#7ee2a8"],
      [3, "{rooms.map((room) => (", "#e6edf3"], [4, "<Room key={room.id} {...room} />", "#7ee2a8"], [3, "))}", "#e6edf3"], [2, "</main>", "#7ee2a8"], [1, ");", "#9ecbff"], [0, "}", "#9ecbff"],
      [0, "", ""], [0, "async function getRooms() {", "#9ecbff"], [1, "const res = await fetch(API + \"/rooms\");", "#e6edf3"], [1, "if (!res.ok) throw new Error(\"rooms\");", "#ffb38a"], [1, "return res.json();", "#e6edf3"], [0, "}", "#9ecbff"],
    ];
    c.font = "31px Consolas, monospace";
    lines.forEach(([pad, t, f], i) => { c.fillStyle = "#59626e"; c.fillText(String(i + 1), 30, 124 + i * 49); c.fillStyle = f; c.fillText(t, 100 + pad * 36, 124 + i * 49); });
  });
  const screen = (w: number, h: number, map: T.Texture, x: number, z: number, ry: number) => {
    const g = new T.Group();
    g.position.set(x, 0.765, z);
    g.rotation.y = ry;
    ui.add(g);
    soft(g, w + 0.02, h + 0.02, 0.03, 0.008, kit[2].plastic, 0, 0.17 + h / 2, 0);
    const face = mesh(g, new T.PlaneGeometry(w, h), mat(2, { color: "#000", roughness: 0.22, emissive: "#fff", emissiveMap: map, emissiveIntensity: 1.15 }), 0, 0.17 + h / 2, 0.0156);
    face.castShadow = false;
    soft(g, 0.06, 0.3, 0.02, 0.006, kit[2].steel, 0, 0.15, -0.03);
    soft(g, 0.26, 0.012, 0.18, 0.005, kit[2].steel, 0, 0.006, -0.02);
  };
  screen(0.76, 0.4275, site, -0.12, -1.66, 0.04);
  screen(0.44, 0.44, editor, 0.56, -1.56, -0.42);

  const keys: T.Matrix4[] = [];
  for (let r = 0; r < 5; r++) for (let k = 0; k < 15; k++) if (r < 4 || k < 3 || k > 9) keys.push(at(-0.133 + k * 0.019, 0.0185, -0.038 + r * 0.019));
  const board = new T.Group();
  board.position.set(-0.12, 0.7625, -1.27);
  ui.add(board);
  soft(board, 0.3, 0.012, 0.115, 0.005, kit[2].steel, 0, 0.008, 0);
  many(board, new RoundedBoxGeometry(0.0165, 0.006, 0.0165, 2, 0.0015), kit[2].plastic, keys);
  soft(board, 0.098, 0.006, 0.0165, 0.0015, kit[2].plastic, 0, 0.0185, 0.038);
  const mouse = mesh(ui, new T.SphereGeometry(0.05, 32, 20, 0, 7, 0, Math.PI / 2), kit[2].white, 0.19, 0.7625, -1.25);
  mouse.scale.set(0.6, 0.62, 1.05);
  const cup = [[0, 0.004], [0.034, 0.004], [0.038, 0.012], [0.041, 0.095], [0.039, 0.096], [0.036, 0.09], [0.034, 0.075], [0, 0.075]].map(([x, y]) => new T.Vector2(x, y));
  const ceramic = mat(2, { color: "#e9e6e0", roughness: 0.22, side: T.DoubleSide });
  mesh(ui, new T.LatheGeometry(cup, 48), ceramic, -0.66, 0.7625, -1.3);
  mesh(ui, new T.TorusGeometry(0.026, 0.006, 12, 32, Math.PI * 1.1), ceramic, -0.701, 0.815, -1.3).rotation.z = Math.PI / 2 - 0.15;
  tube(ui, 0.035, 0.002, mat(2, { color: "#1b0d06", roughness: 0.08 }), -0.66, 0.843, -1.3);
  soft(ui, 0.21, 0.018, 0.29, 0.004, kit[2].plastic, 0.62, 0.772, -1.24).rotation.y = -0.2;

  await breath();
  /* ---------- more desks, office chairs and the lift ---------- */
  const deployScreen = drawn(1920, 1080, (c) => {
    c.fillStyle = "#0d1117"; c.fillRect(0, 0, 1920, 1080);
    c.fillStyle = "#e6edf3"; c.font = `700 58px ${family}`; c.fillText("Deployment", 90, 130);
    [["Build", "Done", "#3fb950"], ["Checks", "Passed", "#3fb950"], ["Preview", "Approved", "#3fb950"], ["Production", "Going live", "#58a6ff"]].forEach(([name, state, colour], i) => {
      const y = 210 + i * 200;
      c.fillStyle = "#161b22"; c.beginPath(); c.roundRect(90, y, 1740, 160, 18); c.fill();
      c.fillStyle = colour; c.beginPath(); c.arc(180, y + 80, 28, 0, 7); c.fill();
      c.fillStyle = "#e6edf3"; c.font = `650 56px ${family}`; c.fillText(name, 260, y + 99);
      c.fillStyle = colour; c.textAlign = "right"; c.fillText(state, 1760, y + 99); c.textAlign = "left";
    });
  });
  const terminal = drawn(1080, 1080, (c) => {
    c.fillStyle = "#10141a"; c.fillRect(0, 0, 1080, 1080);
    c.font = "42px Consolas, monospace";
    ["$ git push", "", "Branch   main", "Build    done", "Checks   passed", "Preview  ready", "", "$ vercel --prod", "", "Going live..."].forEach((t, i) => { c.fillStyle = t[0] === "$" ? "#9ecbff" : i === 9 ? "#7ee2a8" : "#c9d1d9"; c.fillText(t, 70, 130 + i * 84); });
  });
  const workplace = (level: number, x: number, z: number, main: T.Texture, side: T.Texture) => {
    const g = new T.Group(), k = kit[level], top = level === 2 ? wood : mat(level, { ...walnut, color: "#b9b2ae" });
    g.position.set(x, 0, z);
    g.rotation.y = Math.PI / 2;
    levels[level].add(g);
    block(g, 2, 0.045, 0.85, top, 0, 0.74, 0, 1.1);
    for (const px of [-0.92, 0.92]) for (const pz of [-0.36, 0.36]) block(g, 0.045, 0.72, 0.045, k.black, px, 0.36, pz);
    for (const [w, h, map, px, pz, turn] of [[0.76, 0.4275, main, -0.05, -0.16, 0], [0.44, 0.44, side, 0.62, -0.06, -0.42]] as const) {
      const s = new T.Group();
      s.position.set(px, 0.765, pz);
      s.rotation.y = turn;
      g.add(s);
      soft(s, w + 0.02, h + 0.02, 0.03, 0.008, k.plastic, 0, 0.17 + h / 2, 0);
      mesh(s, new T.PlaneGeometry(w, h), mat(level, { color: "#000", roughness: 0.22, emissive: "#fff", emissiveMap: map, emissiveIntensity: 1.15 }), 0, 0.17 + h / 2, 0.0156).castShadow = false;
      soft(s, 0.06, 0.3, 0.02, 0.006, k.steel, 0, 0.15, -0.03);
      soft(s, 0.26, 0.012, 0.18, 0.005, k.steel, 0, 0.006, -0.02);
    }
    soft(g, 0.3, 0.014, 0.115, 0.005, k.steel, 0, 0.7715, 0.23);
    many(g, new RoundedBoxGeometry(0.0165, 0.006, 0.0165, 2, 0.0015), k.plastic, Array.from({ length: 60 }, (_, i) => at(-0.133 + (i % 15) * 0.019, 0.7805, 0.202 + Math.floor(i / 15) * 0.019)));
  };
  workplace(2, SEATS.team.x - 0.7, SEATS.team.z, editor, site);
  workplace(0, SEATS.deploy.x - 0.7, SEATS.deploy.z, deployScreen, terminal);

  // rolling chairs: the origin is on the floor under the seat, the back is on the +z side
  const officeChair = (seat: { level: number; x: number; z: number; yaw: number }) => {
    const g = new T.Group(), k = kit[seat.level];
    const cloth = mat(seat.level, { color: "#2a2d31", roughness: 0.95 });
    g.position.set(seat.x, 0.02, seat.z);
    g.rotation.y = seat.yaw - Math.PI;
    levels[seat.level].add(g);
    soft(g, 0.5, 0.075, 0.48, 0.03, cloth, 0, 0.43, 0.02);
    const back = soft(g, 0.45, 0.56, 0.05, 0.024, cloth, 0, 0.84, 0.3);
    back.rotation.x = 0.13;
    rod(g, new T.Vector3(0, 0.4, 0.2), new T.Vector3(0, 0.75, 0.33), 0.016, k.black);
    tube(g, 0.026, 0.3, k.steel, 0, 0.25, 0.02);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, x = Math.sin(a) * 0.29, z = Math.cos(a) * 0.29 + 0.02;
      rod(g, new T.Vector3(0, 0.13, 0.02), new T.Vector3(x, 0.08, z), 0.018, k.black);
      mesh(g, new T.SphereGeometry(0.03, 14, 10), k.plastic, x, 0.03, z);
    }
    return g;
  };
  const chairs = { aman: officeChair(SEATS.aman), team: officeChair(SEATS.team), deploy: officeChair(SEATS.deploy) };

  for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(root, 0.05, H * 3 - 0.3, 0.05, outer.black, LIFT.x + sx * 0.69, (H * 3) / 2, LIFT.z + sz * 0.69);
  const lift = new T.Group();
  lift.position.set(LIFT.x, floorY(2), LIFT.z);
  root.add(lift);
  block(lift, 1.26, 0.06, 1.26, outer.black, 0, -0.012, 0);
  block(lift, 1.26, 0.08, 1.26, outer.black, 0, 2.5, 0);
  block(lift, 0.9, 0.015, 0.9, glow("#ffe9cf", 4), 0, 2.45, 0).castShadow = false;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(lift, 0.035, 2.5, 0.035, outer.steel, sx * 0.61, 1.25, sz * 0.61);
  for (const [px, pz, turn] of [[0, 0.62, 0], [-0.62, 0, Math.PI / 2], [0.62, 0, Math.PI / 2]]) {
    const sheet = mesh(lift, new T.PlaneGeometry(1.2, 2.4), glass, px, 1.25, pz);
    sheet.rotation.y = turn;
    sheet.castShadow = sheet.receiveShadow = false;
    rod(lift, new T.Vector3(px - Math.cos(turn) * 0.58, 1, pz - Math.sin(turn) * 0.58), new T.Vector3(px + Math.cos(turn) * 0.58, 1, pz + Math.sin(turn) * 0.58), 0.014, outer.steel);
  }

  // shelves of books and files on the side wall
  for (let s = 0; s < 5; s++) block(ui, 0.34, 0.035, 2.4, wood, 4.2, 0.45 + s * 0.5, -0.4, 1.1);
  for (const z of [-1.6, 0.8]) block(ui, 0.34, 2.35, 0.04, kit[2].black, 4.2, 1.2, z);
  const covers = ["#23415f", "#7b2f25", "#d8d4cb", "#2f4a3c", "#1c1e21", "#b98b4a"].map((color) => mat(2, { color, roughness: 0.75 }));
  let book = 5;
  for (let s = 0; s < 4; s++) for (let z = -1.5; z < 0.65;) {
    book = (book * 16807) % 2147483647;
    const thick = 0.022 + (book % 100) / 3600, tall = 0.24 + ((book >> 8) % 100) / 650;
    if (book % 11 === 0) { z += 0.16; continue; }
    block(ui, 0.2, tall, thick, covers[(book >> 4) % 6], 4.17, 0.47 + s * 0.5 + tall / 2, z + thick / 2);
    z += thick + 0.002;
  }

  // rug and framed print
  soft(ui, 3.4, 0.02, 2.2, 0.01, mat(2, { color: "#5b6068", roughness: 1 }), 0, 0.03, -1);
  const plan = drawn(600, 800, (c) => {
    c.fillStyle = "#e8e6e1"; c.fillRect(0, 0, 600, 800);
    c.strokeStyle = "#28323d"; c.lineWidth = 3;
    for (let i = 0; i < 4; i++) c.strokeRect(130 + i * 12, 130 + i * 140, 340 - i * 24, 120);
    c.beginPath(); c.moveTo(300, 80); c.lineTo(300, 720); c.stroke();
  });
  block(ui, 0.94, 1.24, 0.03, kit[2].black, 2.75, 1.75, -3.06);
  mesh(ui, new T.PlaneGeometry(0.88, 1.18), mat(2, { map: plan, roughness: 0.6 }), 2.75, 1.75, -3.04);
  for (const z of [-1.9, 0.6]) block(ui, 5.5, 0.03, 0.04, glow("#ffd9ae", 5), 0, 3.06, z).castShadow = false;

  await breath();
  /* ---------- server: an aisle of racks ---------- */
  const server = levels[1];
  const bay = mat(1, { color: "#26292d", metalness: 0.85, roughness: 0.38 });
  const RACKS = 8, UNITS = 15, BAYS = 6;
  const units: T.Matrix4[] = [], bays: T.Matrix4[] = [], pulls: T.Matrix4[] = [], leds: T.Matrix4[] = [];
  const addRack = (parent: T.Object3D, x: number, z: number, ry: number, m: typeof kit[0]) => {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    parent.add(g);
    block(g, 0.6, 0.06, 0.95, m.black, 0, 0.05, -0.475);
    block(g, 0.6, 0.05, 0.95, m.black, 0, 2.3, -0.475);
    block(g, 0.5, 2.2, 0.8, m.plastic, 0, 1.18, -0.5);
    for (const s of [-1, 1]) {
      block(g, 0.02, 2.26, 0.95, m.black, s * 0.295, 1.18, -0.475);
      block(g, 0.035, 2.2, 0.03, m.steel, s * 0.262, 1.18, -0.03);
    }
    return g;
  };
  const patch = drawn(1024, 160, (c) => {
    c.fillStyle = "#1a1c1f"; c.fillRect(0, 0, 1024, 160);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 24; i++) {
      c.fillStyle = "#050607"; c.fillRect(40 + i * 40, 22 + r * 64, 28, 34);
      c.fillStyle = "#b9964a"; c.fillRect(46 + i * 40, 24 + r * 64, 16, 5);
    }
  });
  const patchMat = mat(1, { map: patch, roughness: 0.45, metalness: 0.3 });
  const cableMats = ["#2b62c9", "#c9ccd0", "#d8a21c"].map((color) => mat(1, { color, roughness: 0.45 }));
  const aisle = [-1, 1].flatMap((side) => Array.from({ length: RACKS }, (_, r) => [side * 1.05, 2.35 - r * 0.63, -side * (Math.PI / 2)]).filter(([x, z]) => x < 0 || z < 1)); // open on the lift side
  aisle.push([-0.62, -2.15, 0], [0, -2.15, 0], [0.62, -2.15, 0]);
  aisle.forEach(([x, z, ry], r) => {
    const g = addRack(server, x, z, ry, kit[1]);
    g.updateMatrix();
    const put = (list: T.Matrix4[], px: number, py: number, pz: number) => list.push(g.matrix.clone().multiply(at(px, py, pz)));
    for (let u = 0; u < UNITS; u++) {
      const y = 0.18 + u * 0.143;
      if (u === 9 || (u === 4 && r % 3 === 0)) {
        block(g, 0.48, 0.075, 0.04, patchMat, 0, y, -0.05).geometry = new T.BoxGeometry(0.48, 0.075, 0.04);
        for (let k = 0; k < 9; k++) {
          const px = -0.2 + k * 0.05, end = k < 5 ? -0.25 : 0.25, drop = 0.1 + ((k * 7 + r) % 5) * 0.035;
          const curve = new T.CatmullRomCurve3([new T.Vector3(px, y + 0.01, -0.03), new T.Vector3(px, y - 0.01, 0.03), new T.Vector3((px + end) / 2, y - drop, 0.05), new T.Vector3(end, y - drop * 0.6, 0.02), new T.Vector3(end, y + 0.25, -0.02)]);
          mesh(g, new T.TubeGeometry(curve, 20, 0.0042, 6), cableMats[(r + (k >> 2)) % 3]);
        }
        continue;
      }
      put(units, 0, y, -0.05);
      for (let b = 0; b < BAYS; b++) {
        const px = -0.195 + b * 0.078;
        put(bays, px, y, -0.024);
        put(pulls, px + 0.022, y, -0.012);
        put(leds, px - 0.027, y + 0.045, -0.0125);
      }
    }
  });
  many(server, new T.BoxGeometry(0.49, 0.13, 0.05), kit[1].black, units);
  many(server, new T.BoxGeometry(0.071, 0.112, 0.022), bay, bays);
  many(server, new T.BoxGeometry(0.007, 0.095, 0.012), kit[1].steel, pulls, false);
  const lights = many(server, new T.BoxGeometry(0.008, 0.004, 0.003), new T.MeshBasicMaterial(), leds, false);
  const green = new T.Color("#52ff9a").multiplyScalar(5), blue = new T.Color("#4d9bff").multiplyScalar(6), off = new T.Color("#0a1410");
  for (let i = 0; i < leds.length; i++) lights.setColorAt(i, i % 7 ? green : blue);
  const strip = glow("#d6e8ff", 7);
  for (let i = 0; i < 4; i++) block(server, 0.12, 0.02, 1.1, strip, 0, 3.05, 2.2 - i * 1.5).castShadow = false;
  for (const x of [-0.5, 0.5]) {
    block(server, 0.03, 0.07, 6, kit[1].steel, x, 2.72, 0);
    for (let i = 0; i < 5; i++) tube(server, 0.018, 6, cableMats[i % 3], x + (i - 2) * 0.03 * Math.sign(-x), 2.74, 0, 8).rotation.x = Math.PI / 2;
  }
  const rungs = Array.from({ length: 20 }, (_, i) => at(0, 2.69, -2.9 + i * 0.3));
  many(server, new T.BoxGeometry(1, 0.02, 0.03), kit[1].steel, rungs);

  await breath();
  /* ---------- data: two opened drives on a bench ---------- */
  const data = levels[0];
  const cast = mat(0, { color: "#777b80", metalness: 0.95, roughness: 0.46 });
  const mirror = mat(0, { color: "#dfe3e8", metalness: 1, roughness: 0.045 });
  const chrome = mat(0, { color: "#c5c9cd", metalness: 1, roughness: 0.18 });
  const gold = mat(0, { color: "#b98a4c", metalness: 1, roughness: 0.3 });
  const rounded = (w: number, h: number, r: number) => {
    const s = new T.Shape();
    s.moveTo(-w / 2 + r, -h / 2);
    s.lineTo(w / 2 - r, -h / 2); s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
    s.lineTo(w / 2, h / 2 - r); s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
    s.lineTo(-w / 2 + r, h / 2); s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(-w / 2, -h / 2 + r); s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  };
  const slab = (parent: T.Object3D, shape: T.Shape, depth: number, m: T.Material, y: number, bevel = 0.004) => {
    const geo = new T.ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 48 });
    const o = mesh(parent, geo, m, 0, y, 0);
    o.rotation.x = -Math.PI / 2;
    return o;
  };
  const arms: T.Group[] = [], hubs: T.Group[] = [];
  const drive = (name: string, x: number, ry: number) => {
    const g = new T.Group();
    g.position.set(x, 0.95, 0.15);
    g.rotation.y = ry;
    data.add(g);
    slab(g, rounded(0.42, 0.6, 0.025), 0.03, cast, 0.004);
    const rim = rounded(0.42, 0.6, 0.025);
    const well = new T.Path();
    well.absarc(0, 0.085, 0.192, Math.PI * 1.23, Math.PI * 1.77, true);
    well.lineTo(0.17, -0.25); well.lineTo(-0.17, -0.25); well.closePath();
    rim.holes.push(well);
    slab(g, rim, 0.06, cast, 0.04);
    for (let i = 0; i < 3; i++) tube(g, 0.184, 0.005, mirror, 0, 0.052 + i * 0.019, -0.085, 128);
    const hub = new T.Group();
    hub.position.set(0, 0.1, -0.085);
    g.add(hub);
    tube(hub, 0.052, 0.012, chrome, 0, 0, 0, 64);
    tube(hub, 0.02, 0.016, cast, 0, 0, 0, 32);
    for (let i = 0; i < 6; i++) tube(hub, 0.0065, 0.016, kit[0].black, Math.cos((i / 3) * Math.PI) * 0.037, 0, Math.sin((i / 3) * Math.PI) * 0.037, 6);
    hubs.push(hub);
    const arm = new T.Group();
    arm.position.set(0.115, 0.098, 0.175);
    g.add(arm);
    const s = new T.Shape();
    s.moveTo(-0.03, 0); s.lineTo(-0.011, 0.15); s.lineTo(-0.005, 0.225); s.lineTo(0.005, 0.225); s.lineTo(0.011, 0.15); s.lineTo(0.03, 0);
    s.absarc(0, 0, 0.03, 0, Math.PI, true);
    const slot = new T.Path();
    slot.moveTo(-0.01, 0.045); slot.lineTo(-0.004, 0.13); slot.lineTo(0.004, 0.13); slot.lineTo(0.01, 0.045); slot.closePath();
    s.holes.push(slot);
    slab(arm, s, 0.004, chrome, 0.002, 0.001);
    tube(arm, 0.022, 0.03, chrome, 0, 0, 0, 40);
    tube(arm, 0.009, 0.034, kit[0].black, 0, 0, 0, 6);
    block(arm, 0.012, 0.006, 0.014, kit[0].black, 0, -0.002, -0.224);
    const coil = mesh(arm, new T.TorusGeometry(0.026, 0.006, 10, 40), gold, 0, 0, 0.045);
    coil.rotation.x = Math.PI / 2;
    arms.push(arm);
    const magnet = new T.Shape();
    magnet.absarc(0, 0, 0.1, -Math.PI * 0.86, -Math.PI * 0.32, false);
    magnet.absarc(0, 0, 0.05, -Math.PI * 0.32, -Math.PI * 0.86, true);
    const plate = slab(g, magnet, 0.012, cast, 0.112, 0.002);
    plate.position.set(0.115, 0.112, 0.17);
    const ribbon = new T.CatmullRomCurve3([new T.Vector3(0.09, 0.098, 0.19), new T.Vector3(0.0, 0.1, 0.17), new T.Vector3(-0.08, 0.085, 0.2), new T.Vector3(-0.13, 0.06, 0.23)]);
    mesh(g, new T.TubeGeometry(ribbon, 30, 0.004, 6), gold).scale.y = 1;
    block(g, 0.07, 0.02, 0.04, kit[0].plastic, -0.125, 0.06, 0.225);
    for (const [sx, sz] of [[-0.19, -0.28], [0.19, -0.28], [-0.195, 0.05], [0.195, 0.05], [-0.19, 0.28], [0.19, 0.28]]) {
      tube(g, 0.0085, 0.006, chrome, sx, 0.108, sz, 24);
      tube(g, 0.0045, 0.0065, kit[0].black, sx, 0.1085, sz, 6);
    }
    const tag = drawn(1024, 200, (c) => {
      c.fillStyle = "#1b1d20"; c.fillRect(0, 0, 1024, 200);
      c.fillStyle = "#e9ebee"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `600 112px ${family}`; c.fillText(name, 512, 106);
    });
    const stand = new T.Group();
    stand.position.set(0, 0.035, 0.375);
    stand.rotation.x = -0.6;
    g.add(stand);
    soft(stand, 0.34, 0.076, 0.012, 0.004, kit[0].black);
    mesh(stand, new T.PlaneGeometry(0.328, 0.064), mat(0, { map: tag, color: "#9a9a9a", roughness: 0.7 }), 0, 0, 0.0065);
  };
  drive("PostgreSQL", -0.29, 0.16);
  drive("MongoDB", 0.29, -0.1);
  block(data, 1.9, 0.05, 1.1, mat(0, { color: "#54585c", metalness: 1, roughness: 0.36 }), 0, 0.92, 0.2);
  block(data, 1.7, 0.86, 0.9, kit[0].black, 0, 0.46, 0.2);
  const shelfBays: T.Matrix4[] = [], shelfPulls: T.Matrix4[] = [], shelfLeds: T.Matrix4[] = [];
  for (let r = 0; r < 13; r++) {
    const x = -3.95 + r * 0.66;
    addRack(data, x, -2.1, 0, kit[0]);
    for (let u = 0; u < 13; u++) for (let b = 0; b < 5; b++) {
      shelfBays.push(at(x - 0.19 + b * 0.095, 0.2 + u * 0.165, -2.12));
      shelfPulls.push(at(x - 0.165 + b * 0.095, 0.2 + u * 0.165, -2.105));
      shelfLeds.push(at(x - 0.222 + b * 0.095, 0.25 + u * 0.165, -2.105));
    }
  }
  many(data, new T.BoxGeometry(0.087, 0.14, 0.03), mat(0, { color: "#2b2e32", metalness: 0.8, roughness: 0.4 }), shelfBays);
  many(data, new T.BoxGeometry(0.009, 0.12, 0.016), kit[0].steel, shelfPulls, false);
  many(data, new T.BoxGeometry(0.009, 0.005, 0.003), glow("#5fb0ff", 5), shelfLeds, false);
  block(data, 1.3, 0.03, 0.5, glow("#ffe2c2", 2.6), -2.9, 3.04, 1.5).castShadow = false;
  // large soft panels: what the platters mirror
  for (const [x, z, color, power] of [[-1.9, -1.9, "#dfeaff", 2.4], [0, -1.9, "#dfeaff", 2.4], [1.9, -1.9, "#dfeaff", 2.4], [0, 1.9, "#ffe6c9", 2]] as const) block(data, 1.35, 0.03, 1.5, glow(color, power), x, 3.05, z).castShadow = false;

  await breath();
  /* ---------- lights ---------- */
  const lamp = (level: number, color: string, power: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, angle: number) => {
    const l = new T.SpotLight(color, power, 12, angle, 0.7, 1.6);
    l.position.set(x, y, z);
    l.target.position.set(tx, ty, tz);
    l.castShadow = true;
    l.shadow.mapSize.setScalar(1024);
    l.shadow.camera.near = 0.2;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.015;
    l.shadow.radius = 5;
    levels[level].add(l, l.target);
    return l;
  };
  const lamps = [
  lamp(2, "#ffe3c4", 62, -0.9, 3, 0.7, 0.1, 0.4, -1.9, 1.1),
  lamp(1, "#dbe8ff", 48, 0, 3, 1.6, 0, 0, -1.2, 1.15),
  lamp(0, "#fff0de", 74, -1.3, 2.9, 1.5, 0.1, 0.9, 0, 0.95),
  ].reverse(); // by level
  const fill = (level: number, color: string, power: number, x: number, y: number, z: number, reach: number) => {
    const l = new T.PointLight(color, power, reach, 1.8);
    l.position.set(x, y, z);
    levels[level].add(l);
  };
  fill(2, "#ffcf9e", 8, 2.6, 2.1, -1.2, 6);
  fill(1, "#b8d4ff", 12, 0, 2.4, -0.8, 6);
  fill(0, "#8fb8ff", 14, 2.4, 2.4, 0.6, 7);
  fill(0, "#ffe2c2", 13, -2.1, 2.5, 1.7, 5.5);

  /* ---------- scanned furniture (Poly Haven, CC0) ---------- */
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const place = async (name: string, level: number, spots: [number, number, number, number, number?][]) => {
    const { scene } = await loader.loadAsync(`/3d/${name}.glb`);
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      materials[level].add(o.material);
    });
    for (const [x, y, z, ry, s = 1] of spots) {
      const copy = scene.clone();
      copy.position.set(x, y, z);
      copy.rotation.y = ry;
      copy.scale.setScalar(s);
      levels[level].add(copy);
    }
  };
  const outside = createExterior({
    root, roof: levels[3], glass, black: outer.black, surface, glow, drawn, block, mesh, many, at,
    mat: (p) => mat(3, p), own: (m) => { materials[3].add(m); }, load: (name) => loader.loadAsync(`/3d/${name}.glb`),
  }, H, W, D);
  const [exterior] = await Promise.all([
    outside,
    place("mid_century_lounge_chair", 2, [[2.55, 0.02, -2.1, 5.7]]),
    place("modern_arm_chair_01", 2, [[-3.1, 0.02, -0.6, 0.9]]),
    place("side_table_01", 2, [[-3.4, 0.02, -1.9, 0.2]]),
    place("potted_plant_02", 2, [[-1.75, 0.02, -2.3, 0.6, 1.25], [3.6, 0.02, -2.2, 2.4, 1.3]]),
    place("potted_plant_04", 2, [[0.88, 0.7625, -1.72, 0.5, 0.9], [-3.4, 0.57, -1.9, 1.5, 1.1]]),
    place("desk_lamp_arm_01", 2, [[-4.12, 0.85, 0.5, 2.2]]),
    place("modern_ceiling_lamp_01", 2, [[2.6, 1.93, -1.2, 0], [-3.1, 1.93, -0.9, 0]]),
  ]);

  return {
    root, levels, materials, glass, doors, lamps, lift, chairs,
    moving: [lift, ...Object.values(chairs), ...doors.flatMap((d) => [d.left, d.right]), ...arms, ...hubs] as T.Object3D[],
    /** Small movements that make the rooms feel in use. */
    tick(clock: number) {
      for (let n = 0; n < 60; n++) {
        const i = Math.floor((Math.sin(clock * 3.1 + n * 12.9898) * 0.5 + 0.5) * leds.length * 0.999 * ((n * 0.618) % 1));
        lights.setColorAt(i, Math.sin(clock * 9 + n) > 0 ? (i % 7 ? green : blue) : off);
      }
      lights.instanceColor!.needsUpdate = true;
      arms.forEach((a, i) => { a.rotation.y = 0.42 + (Math.sin(clock * (1.7 + i * 0.4)) + Math.sin(clock * 4.3 + i * 2) * 0.4) * 0.1; });
      hubs.forEach((h) => { h.rotation.y = -clock * 22; });
      exterior.tick(clock);
    },
  };
}

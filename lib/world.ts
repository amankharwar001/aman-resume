import * as T from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { GroundedSkybox } from "three/examples/jsm/objects/GroundedSkybox.js";
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { N8AOPostPass } from "n8ao";
import { createBuilding, H, LIFT } from "./building";
import { createTeam } from "./team";
import { createEarth } from "./earth";
import { createWetGround } from "./wet";
import { createBlueprint, makeCuttable, traceLines } from "./blueprint";
import { createRain } from "./rain";
import { mergeStill } from "./merge";
import { scene as shared } from "./scene";
import { pins } from "@/data/pins";
import { lensMaterials, warm } from "./warm";

type Vec = [number, number, number];
type Station = {
  day: number; // brightness of the city outside
  span?: number; // on phones: how much must fit across the screen (default 0.27)
  up?: number; // on phones: how far the subject moves up, as a share of the screen
};
// Order: hero, then data/stations.ts, then contact.
const STATIONS: Station[] = [
  { span: 0.3, day: 1, up: 0.2 },
  { day: 0.9, up: 0.2, span: 0.3 },
  { day: 0.9, up: 0.18, span: 0.3 },
  { day: 0.8, up: 0.15, span: 0.3 },
  { day: 0.8, up: 0.18, span: 0.34 },
  { day: 0.8, up: 0.17, span: 0.3 },
  { day: 1, span: 0.3, up: 0.12 }, // Earth, in its own scene
  { span: 0.3, day: 0.22, up: 0.26 },
];
const LAST = STATIONS.length - 1, SPACE = 6;
// Where the camera is while Aman works his way down through the building: scroll position, camera, target.
// lib/team.ts says what he does at each of these moments.
const F = [0.15, H + 0.15, 2 * H + 0.15];
const TRACK: [number, Vec, Vec][] = [
  [0, [14, 1.8, 28.5], [-0.9, 7.1, 0]],
  [0.22, [3.5, 7.4, 13], [0.2, F[2] + 1.2, 0]],
  [0.42, [-0.9, F[2] + 1.62, 2.6], [1, F[2] + 1, -0.3]],
  [0.62, [-1.9, F[2] + 1.55, 1], [0.3, F[2] + 0.95, -0.8]],
  [0.82, [-2.05, F[2] + 1.42, -0.7], [0.0, F[2] + 0.95, -0.85]],
  [1, [-1.72, F[2] + 1.36, -1.62], [-0.1, F[2] + 1.06, -0.86]],
  [1.4, [-1.75, F[2] + 1.6, -0.5], [-0.1, F[2] + 1.05, -1]],
  [1.7, [-0.75, F[2] + 1.75, 0.65], [-0.05, F[2] + 1.05, -1.3]],
  [2, [0.62, F[2] + 1.56, 0.42], [0.02, F[2] + 1.1, -1.6]],
  [2.2, [-0.5, F[2] + 1.6, 1.5], [0.6, F[2] + 1, -0.6]],
  [2.4, [0.7, F[2] + 1.6, 1.3], [2.6, F[2] + 1, 0.3]],
  [2.54, [2.3, F[2] + 1.5, -0.3], [LIFT.x, F[2] + 1.05, LIFT.z]],
  [2.7, [2.35, F[1] + 1.5, -0.3], [LIFT.x, F[1] + 1.05, LIFT.z]],
  [2.77, [1.3, F[1] + 1.6, 1.6], [3.2, F[1] + 1.1, 1.8]],
  [2.85, [0.05, F[1] + 1.65, 2.8], [1.2, F[1] + 1.15, 0.9]],
  [3, [0.02, F[1] + 1.6, 2.85], [0.12, F[1] + 1.25, -3]],
  [3.2, [0.0, F[1] + 1.65, 2.75], [1.2, F[1] + 1.1, 1]],
  [3.29, [1.1, F[1] + 1.6, 2], [3.2, F[1] + 1.1, 1.6]],
  [3.37, [2.35, F[1] + 1.5, -0.3], [LIFT.x, F[1] + 1.05, LIFT.z]],
  [3.52, [2.2, F[0] + 1.55, -0.3], [LIFT.x, F[0] + 1.05, LIFT.z]],
  [3.61, [1.3, F[0] + 1.65, 1.1], [3, F[0] + 1.05, 0.8]],
  [3.72, [0.95, F[0] + 1.75, 2.5], [1.3, F[0] + 1.05, -0.4]],
  [4, [0.35, F[0] + 1.75, 2.35], [0.12, F[0] + 1.14, -0.2]],
  [4.3, [0.2, F[0] + 1.75, 2.5], [-1.6, F[0] + 1.05, -0.4]],
  [4.6, [-0.9, F[0] + 1.6, 2.4], [-3, F[0] + 0.95, 0.7]],
  [5, [-1.35, F[0] + 1.6, 2.2], [-3.7, F[0] + 1.08, 0.78]],
  [5.16, [-1.3, 1.9, 5.5], [-1.8, 2.4, 0]],
  [5.36, [6.5, 10.5, 15], [1, 13.6, 0]],
  [5.56, [5, 17, 12], [1, 40, 0]],
];
/** Smooth curve through the track that never swings past a point. */
const slopes = TRACK.map((key, i) => [1, 2].map((part) => [0, 1, 2].map((axis) => {
  const before = TRACK[i - 1], after = TRACK[i + 1], here = (key[part] as Vec)[axis];
  if (!before || !after) return 0;
  const a = (here - (before[part] as Vec)[axis]) / (key[0] - before[0]), b = ((after[part] as Vec)[axis] - here) / (after[0] - key[0]);
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
})));
const follow = (t: number, part: 1 | 2, out: T.Vector3) => {
  let i = 0;
  while (i < TRACK.length - 2 && t > TRACK[i + 1][0]) i++;
  const w = TRACK[i + 1][0] - TRACK[i][0], u = T.MathUtils.clamp((t - TRACK[i][0]) / w, 0, 1), u2 = u * u, u3 = u2 * u;
  const p = TRACK[i][part], q = TRACK[i + 1][part], m = slopes[i][part - 1], n = slopes[i + 1][part - 1];
  return out.fromArray([0, 1, 2].map((k) => (2 * u3 - 3 * u2 + 1) * p[k] + (u3 - 2 * u2 + u) * w * m[k] + (3 * u2 - 2 * u3) * q[k] + (u3 - u2) * w * n[k]));
};
const CONTACT: [Vec, Vec] = [[-13.5, 1.7, 27], [0, 6.9, 0]];
/** The only floor in view at this moment, or -1 when several are: outside, and in the lift with its open shaft. */
const floorAt = (t: number) => (t > 0.5 && t < 2.36 ? 2 : t > 2.87 && t < 3.25 ? 1 : t > 3.74 && t < 5.02 ? 0 : -1);
/** Lets the page react to scrolling and clicks between two heavy steps. */
const breath = () => new Promise((done) => setTimeout(done));
const smooth = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b);
const mix = T.MathUtils.lerp;

export type WorldEvents = { station: (i: number) => void; progress: (share: number) => void };

/** Builds the scene, ties it to the [data-station] elements and returns a cleanup function. */
export async function createWorld(host: HTMLElement, events: WorldEvents, signal: AbortSignal) {
  const small = innerWidth < 900;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new T.WebGLRenderer({ antialias: false, stencil: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false; // one frame is several passes; counted together below
  renderer.toneMapping = T.NoToneMapping;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  let gone = false;
  const manager = new T.LoadingManager();
  manager.onProgress = (_, done, total) => events.progress(done / Math.max(total, 26));
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35, 1, 0.05, 220);
  const earth = createEarth(manager, anisotropy);

  const [hdr, photo, house] = await Promise.all([
    new HDRLoader(manager).loadAsync("/3d/sky.hdr"),
    new T.TextureLoader(manager).loadAsync(small ? "/3d/sky-small.webp" : "/3d/sky.webp"),
    createBuilding(manager, anisotropy),
  ]);
  if (signal.aborted) { renderer.dispose(); return () => {}; }

  /* ---------- the photographed square around the building ---------- */
  const TURN = 2.05;
  const pmrem = new T.PMREMGenerator(renderer);
  // the street lamp in the photo is thousands of times brighter than the sky; unclamped it paints whole walls yellow
  const pixels = hdr.image.data as Uint16Array, limit = T.DataUtils.toHalfFloat(12);
  for (let i = 0; i < pixels.length; i++) if (i % 4 !== 3 && pixels[i] > limit) pixels[i] = limit;
  hdr.mapping = T.EquirectangularReflectionMapping;
  const outside = pmrem.fromEquirectangular(hdr).texture;
  scene.environment = outside;
  await breath();
  scene.environmentRotation.y = TURN;
  photo.colorSpace = T.SRGBColorSpace;
  photo.anisotropy = anisotropy;
  const city = new GroundedSkybox(photo, 3, 60, 96);
  city.position.y = 3 - 0.16;
  city.rotation.y = TURN;
  const cityMat = city.material as T.MeshBasicMaterial;
  scene.add(city, house.root);

  // soft contact shadow where the building meets the paving
  const shade = document.createElement("canvas");
  shade.width = shade.height = 256;
  const c = shade.getContext("2d")!;
  c.filter = "blur(16px)";
  c.fillStyle = "#000";
  c.fillRect(58, 64, 140, 128);
  const contact = new T.Mesh(new T.PlaneGeometry(18, 13), new T.MeshBasicMaterial({ map: new T.CanvasTexture(shade), transparent: true, opacity: 0.85, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = -0.13;
  scene.add(contact);
  // light from the ground floor spilling onto the square
  const spill = document.createElement("canvas");
  spill.width = spill.height = 256;
  const s = spill.getContext("2d")!;
  const g = s.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(255,205,150,1)"); g.addColorStop(1, "rgba(255,205,150,0)");
  s.filter = "blur(14px)"; s.fillStyle = g;
  s.beginPath(); s.moveTo(60, 20); s.lineTo(196, 20); s.lineTo(236, 250); s.lineTo(20, 250); s.fill();
  const spillMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(spill), transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.3 });
  const pool = new T.Mesh(new T.PlaneGeometry(15, 8), spillMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, -0.12, 7.2);
  scene.add(pool);

  const wet = small ? null : createWetGround(-0.135);
  if (wet) { wet.visible = false; scene.add(wet); }

  await breath();
  const lines = traceLines(house.root); // needs the parts while they are still separate

  /* ---------- each room lights and reflects itself ---------- */
  renderer.shadowMap.needsUpdate = true;
  const probe = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const eye = new T.CubeCamera(0.05, 200, probe);
  scene.add(eye);
  const rooms: T.Texture[] = [];
  house.materials.forEach((set, i) => set.forEach((m) => { m.envMap = outside; m.envMapRotation.y = TURN; m.envMapIntensity = i === 3 ? 1 : 0.12; }));
  house.root.updateMatrixWorld(true);
  await breath();
  // compile in the background first: without this the page freezes for seconds on a first visit
  makeCuttable(house.root);
  const stopped = () => signal.aborted || gone;
  await warm(renderer, scene, camera, scene, probe, stopped);
  await warm(renderer, earth.scene, camera, earth.scene, probe, stopped);
  if (signal.aborted) { renderer.dispose(); return () => {}; }
  const centres: Vec[] = [[0, 1.5, 0.3], [0, H + 1.7, 0.4], [0.2, 2 * H + 1.7, 0.2]];
  for (let bounce = 0; bounce < 2; bounce++) {
    for (const [i, [x, y, z]] of centres.entries()) {
      eye.position.set(x, y, z);
      eye.update(renderer, scene);
      rooms[i] = pmrem.fromCubemap(probe.texture).texture;
      await breath();
      if (signal.aborted) { renderer.dispose(); return () => {}; }
    }
    rooms.forEach((map, i) => house.materials[i].forEach((m) => { m.envMap = map; m.envMapRotation.y = 0; m.envMapIntensity = 1; m.needsUpdate = true; }));
  }
  scene.remove(eye);
  probe.dispose();
  pmrem.dispose();

  mergeStill(house.root, house.moving); // after the shadows and the rooms' reflections are drawn
  const blueprint = createBlueprint(house.root, lines);
  const { rain, uniforms: drops } = createRain(small ? 1800 : 5000);
  scene.add(blueprint.root, rain);


  const composer = new EffectComposer(renderer, { frameBufferType: T.HalfFloatType, multisampling: 2 });
  const render = new RenderPass(scene, camera);
  composer.addPass(render);
  const ao = new N8AOPostPass(scene, camera, 1, 1);
  Object.assign(ao.configuration, { aoRadius: 0.6, distanceFalloff: 0.5, intensity: 2.4, halfRes: true, gammaCorrection: false });
  ao.setQualityMode("Low");
  ao.enabled = !small;
  composer.addPass(ao);
  composer.addPass(new EffectPass(camera,
    new BloomEffect({ intensity: 0.75, luminanceThreshold: 1.1, luminanceSmoothing: 0.4, mipmapBlur: true, radius: 0.72 }),
    new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    new VignetteEffect({ darkness: 0.42, offset: 0.28 })));
  renderer.toneMappingExposure = 1;
  host.appendChild(renderer.domElement);

  /* ---------- scroll ---------- */
  const marks = [...document.querySelectorAll<HTMLElement>("[data-station]")];
  const track = document.querySelector<HTMLElement>("#world")!;
  // The cost of a frame follows the number of pixels, so large screens share a fixed budget of them.
  const best = () => Math.min(devicePixelRatio, small ? 1.4 : 1.5, Math.max(0.75, Math.sqrt((small ? 0.8e6 : 1.35e6) / (vw * vh))));
  let ratio = 1, softer = 0;
  let centers: number[] = [], lastTop = 0, endBottom = 0, vh = 1, vw = 1;
  const resize = () => {
    renderer.setPixelRatio(ratio);
    composer.setSize(vw, vh);
  };
  const measure = () => {
    const w = host.clientWidth, h = host.clientHeight;
    const page = marks.map((m) => { const r = m.getBoundingClientRect(); return { top: r.top + scrollY, mid: r.top + scrollY + r.height / 2 }; });
    centers = page.map((p) => p.mid);
    centers[0] = h / 2;
    centers[LAST] = Math.min(centers[LAST], document.documentElement.scrollHeight - h / 2);
    lastTop = page[LAST].top;
    endBottom = track.getBoundingClientRect().bottom + scrollY;
    if (w === vw && h === vh) return;
    vw = w; vh = h;
    ratio = Math.max(0.6, best() - softer);
    resize();
  };
  const readScroll = () => {
    if (scrollY > endBottom) return LAST; // only once the journey has left the screen
    const y = scrollY + vh / 2;
    for (let i = 0; i < SPACE; i++) if (y < centers[i + 1]) return i + T.MathUtils.clamp((y - centers[i]) / (centers[i + 1] - centers[i]), 0, 1);
    return SPACE;
  };
  const mouse = new T.Vector2(), eased = new T.Vector2();
  const point = (e: PointerEvent) => { if (e.pointerType === "mouse") mouse.set(e.clientX / vw - 0.5, e.clientY / vh - 0.5); };

  /* ---------- people: they arrive a moment after the building, so the first view is not held up ---------- */
  let team: Awaited<ReturnType<typeof createTeam>> | undefined;
  house.lamps.forEach((l) => { l.shadow.autoUpdate = false; });
  const prepared = new Set<number>();
  let alone = -1;
  // joined parts hang on the building itself, so they are found by the floor their material belongs to
  const floors = [0, 1, 2].map((n) => [house.levels[n], ...house.root.children.filter((o) => o instanceof T.Mesh && house.materials[n].has(o.material as T.MeshStandardMaterial))]);
  const only = (floor: number) => { alone = floor; floors.forEach((parts, n) => parts.forEach((o) => { o.visible = floor < 0 || n === floor; })); };
  const invite = async () => {
    const people = await createTeam(house, rooms, outside, new T.LoadingManager());
    if (signal.aborted || gone) return;
    makeCuttable(people.root);
    people.tick(0, 0, 0);
    people.root.visible = false;
    scene.add(people.root);
    await warm(renderer, people.root, camera, scene, composer.inputBuffer, stopped);
    if (signal.aborted || gone) return;
    people.root.visible = true;
    team = people;
    house.lamps.forEach((l) => { l.shadow.needsUpdate = true; });
    renderer.shadowMap.needsUpdate = true;
    // Every lamp costs time on every pixel, so indoors the other floors are left out. Fewer lamps means other
    // shaders; they are prepared here, one floor at a time, so that nothing stalls on the way in.
    for (const floor of [2, 1, 0]) {
      await warm(renderer, scene, camera, scene, composer.inputBuffer, stopped, (work) => { const now = alone; only(floor); work(); only(now); });
      if (stopped()) return;
      prepared.add(floor);
    }
  };

  /* ---------- frames ---------- */
  const a = new T.Vector3(), b = new T.Vector3(), mid = new T.Vector3(), look = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  let t = 0, clock = 0, before = 0, shown = -1, wasHidden = true, frame = 0, ready = false, slow = 0, inSpace = false, aoParked = false, wetOff = false;
  let pace = 16, firstPace = 0, steps = 0, held = false;
  let light = 1, storm = 0, rebuilds = shared.rebuilds, started = false, frames = 0, since = 0;
  const labels = [...document.querySelectorAll<HTMLElement>("[data-pin]")];

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const gap = now - before;
    const dt = Math.min(gap / 1000, 0.05);
    before = now;
    const hidden = scrollY > endBottom && scrollY + vh < lastTop;
    host.style.visibility = hidden ? "hidden" : "";
    if (hidden) { if (!wasHidden) labels.forEach((el) => { el.style.visibility = "hidden"; }); wasHidden = true; if (shown !== -1) events.station((shown = -1)); return; }

    // Slower graphics chips get a softer picture instead of a stuttering one. On battery, browsers hold
    // every page near 30 frames a second; there a softer picture gains nothing, so the sharp one comes back.
    if (ready && !wasHidden && gap < 400) {
      pace = mix(pace, gap, 0.05);
      slow = gap > (held ? 48 : 26) ? slow + 1 : Math.max(0, slow - 0.25);
      if (slow > 30) {
        slow = 0;
        if (!steps) firstPace = pace;
        if (!held && steps === 3 && firstPace < 38 && pace > firstPace * 0.9) {
          held = true; wetOff = false; softer = 0; ratio = best(); resize();
          composer.multisampling = 2;
          if (!small) { if (inSpace) aoParked = true; else ao.enabled = true; }
        } else {
          steps++;
          if (wet && !wetOff) wetOff = true;
          else if (ratio > 0.7) { softer += 0.15; ratio = Math.max(0.7, ratio - 0.15); resize(); }
          else if (ao.enabled) ao.enabled = false;
          else if (composer.multisampling) composer.multisampling = 0;
        }
      }
    }

    const goal = readScroll(), still = calm.matches;
    if (still) t = Math.round(goal);
    else if (wasHidden || Math.abs(goal - t) > 3 || (goal === LAST) !== (t > SPACE)) t = goal;
    else t = T.MathUtils.damp(t, goal, 5, dt);
    wasHidden = false;
    if (!still) clock += dt;
    frames++;
    if (now - since > 1000) {
      if (now - since < 1500) shared.drawn.fps = Math.round((frames * 1000) / (now - since));
      since = now; frames = 0;
    }

    // weather and time of day, chosen in the hero or from the search box
    const change = still ? 1 : 1 - Math.exp(-2.2 * dt);
    light = mix(light, { Evening: 1, Night: 0.1, Rain: 0.3 }[shared.weather], change);
    storm = mix(storm, shared.weather === "Rain" ? 1 : 0, change);
    drops.time.value = clock % 1000;
    drops.amount.value = storm;
    if (wet) { const u = (wet.material as T.ShaderMaterial).uniforms; u.time.value = clock % 1000; u.rain.value = still ? 0 : storm; }

    // the building turns into its own drawing, then goes up again
    if (still) { rebuilds = shared.rebuilds; started = true; }
    else if (!started && ready) { started = true; if (t < 0.2) blueprint.start(); }
    else if (rebuilds !== shared.rebuilds) { rebuilds = shared.rebuilds; blueprint.start(); }
    if (t > 0.12 && t < SPACE + 0.6) blueprint.finish();
    const draft = blueprint.tick(dt);
    // the floor menu leaves before the projects slide under it
    const station = scrollY > endBottom - vh * 0.75 ? LAST : Math.min(Math.round(t), LAST);
    if (station !== shown) events.station((shown = station));

    const i = Math.min(Math.floor(t), LAST - 1), f = t - i, k = smooth(0.1, 0.9, f);
    const A = STATIONS[i], B = STATIONS[i + 1];
    const space = t > SPACE - 0.45 && t < LAST - 0.01;
    if (space !== inSpace) {
      inSpace = space;
      composer.setMainScene(space ? earth.scene : scene);
    }
    ao.scene = scene;
    const useAo = !space && !small;
    if (ao.enabled && !useAo) { ao.enabled = false; aoParked = true; } else if (aoParked && useAo) { ao.enabled = true; aoParked = false; }

    if (team && !space) {
      const level = team.tick(t, clock, still ? 0 : dt);
      if (!small && level < 3 && frames % 3 === 0) house.lamps[level].shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
    }

    const aspect = vw / vh, wide = vw >= 900;
    let shift = mix(A.up ?? 0, B.up ?? 0, k), day = mix(A.day, B.day, k), fade = 0;
    const span = mix(A.span ?? 0.27, B.span ?? 0.27, k);
    if (space) {
      const near = smooth(SPACE - 0.45, SPACE, t);
      a.set(0, 0, mix(2.3, 3.9, near));
      look.set(0, mix(0.7, 0, near), 0);
      shift = STATIONS[SPACE].up!;
      fade = 1 - smooth(SPACE - 0.45, SPACE - 0.25, t);
      earth.tick(clock);
    } else if (t > SPACE) {
      a.fromArray(CONTACT[0]).sub(look.fromArray(CONTACT[1]));
    } else {
      follow(t, 1, a);
      follow(t, 2, look);
      if (team) {
        // keep him in the picture while he walks from one job to the next
        const moving = Math.max(...[[0.4, 0.96], [2.08, 2.98], [3.08, 3.9], [4.16, 4.95]].map(([from, to]) => smooth(from, from + 0.1, t) * (1 - smooth(to - 0.12, to, t))));
        look.lerp(team.head(mid).setY(mid.y - 0.26), moving * 0.72);
      }
      a.sub(look);
      fade = smooth(SPACE - 0.56, SPACE - 0.46, t);
    }
    day *= light;
    host.style.setProperty("--fade", fade.toFixed(3));

    if (!still) eased.lerp(mouse, 1 - Math.exp(-3 * dt));
    const inside = t > 0.4 && t < 5.1 ? 0.3 : 1;
    a.applyAxisAngle(up, (Math.sin(clock * 0.2) * 0.02 - eased.x * 0.2) * inside);
    a.y -= eased.y * a.length() * 0.05 * inside;
    camera.position.copy(look).add(a);
    camera.lookAt(look);
    camera.fov = Math.max(35, 2 * T.MathUtils.radToDeg(Math.atan(span / aspect)));
    camera.aspect = aspect;
    camera.setViewOffset(vw, vh, wide ? -0.17 * vw : 0, wide ? 0 : shift * vh, vw, vh);

    cityMat.color.setRGB(day * 1.25 * mix(1, 0.1, draft), day * 1.25 * mix(1, 0.15, draft), day * 1.25 * mix(1, 0.27, draft));
    rain.visible = !space && !still && storm > 0.02;
    contact.material.opacity = 0.85 * (1 - draft);
    scene.environmentIntensity = day;
    house.glass.envMapIntensity = 1.3 * day;
    house.materials[3].forEach((m) => { m.envMapIntensity = day; });
    spillMat.opacity = mix(0.75, 0.28, day) * (1 - draft);
    house.doors.forEach((d, n) => {
      const open = (n === 2 ? smooth(0.12, 0.28, t) * (1 - smooth(0.5, 0.62, t)) : n === 0 ? smooth(5, 5.08, t) * (1 - smooth(5.3, 5.4, t)) : 0) * 1.46;
      d.left.position.x = -0.75 - open;
      d.right.position.x = 0.75 + open;
    });
    if (!space) house.tick(clock);

    const floor = floorAt(t);
    if (!prepared.has(floor)) { if (alone !== -1) only(-1); } else if (floor !== alone) only(floor);
    if (wet) {
      wet.visible = !wetOff && !space && (t < 0.8 || t > SPACE + 0.5);
      wet.userData.hold = frames % 2 === 1;
    }
    composer.render(dt);
    shared.drawn.triangles = renderer.info.render.triangles;
    shared.drawn.calls = renderer.info.render.calls;
    renderer.info.reset();

    if (wide) labels.forEach((el, n) => {
      const pin = pins[n], show = pin.station === 0 && vw < 1200 ? 0 : smooth(0.62, 0.92, 1 - Math.abs(t - pin.station)) * smooth(pin.at[1], pin.at[1] + 0.8, blueprint.cut.value);
      if (show > 0.01) a.fromArray(pin.at).project(camera);
      // a label whose point is behind the camera or near the left edge would sit on the text
      const clear = show > 0.01 && a.z < 1 && a.x < 1 && (pin.station === 0 || a.x > -0.45);
      el.style.visibility = clear ? "visible" : "hidden";
      if (!clear) return;
      el.style.opacity = show.toFixed(2);
      el.style.transform = `translate(${((a.x + 1) / 2) * vw}px, ${((1 - a.y) / 2) * vh}px)`;
    });
    if (!ready) { ready = true; host.classList.add("ready"); }
  };
  const observer = new ResizeObserver(measure);
  observer.observe(document.body);
  observer.observe(host);
  addEventListener("pointermove", point, { passive: true });
  measure();
  await warm(renderer, scene, camera, scene, composer.inputBuffer, stopped);
  await warm(renderer, earth.scene, camera, earth.scene, composer.inputBuffer, stopped);
  const lens = new T.Scene();
  const sheet = new T.PlaneGeometry();
  sheet.deleteAttribute("normal"); // like the sheets the effects are drawn on
  for (const m of lensMaterials(composer.passes)) lens.add(new T.Mesh(sheet, m));
  await warm(renderer, lens, camera, lens, composer.inputBuffer, stopped);
  if (!signal.aborted) frame = requestAnimationFrame(draw);

  // for checking picture quality from the console
  (host as HTMLElement & { quality?: () => object }).quality = () => ({ t, alone, floors: prepared.size, people: !!team, ratio, held, ao: ao.enabled, wet: !!wet && !wetOff, samples: composer.multisampling, cut: blueprint.cut.value, light, storm, ...shared.drawn });

  invite().catch((error) => console.warn("The people could not be loaded.", error));

  return () => {
    gone = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    removeEventListener("pointermove", point);
    for (const root of [scene, earth.scene]) root.traverse((o) => {
      if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as T.Material[]) {
        for (const value of Object.values(m)) if (value instanceof T.Texture) value.dispose();
        m.dispose();
      }
    });
    composer.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}

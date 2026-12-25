import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/** One moment of a body: a turn for every bone and the position of the hips in centimetres. */
export type Pose = { turns: Float32Array; hips: T.Vector3 };
type Clip = { fps: number; frames: number; hips: Float32Array; turns: Int16Array };

const qa = new T.Quaternion(), qb = new T.Quaternion();

/** Recorded human movement, shared by everyone in the building. */
export async function loadMoves() {
  const [head, packed] = await Promise.all([
    fetch("/people/moves.json").then((r) => r.json() as Promise<{ bones: string[]; clips: { name: string; fps: number; frames: number; at: number }[] }>),
    fetch("/people/moves.gz").then((r) => r.arrayBuffer()),
  ]);
  const data = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const n = head.bones.length, clips = new Map<string, Clip>();
  for (const c of head.clips) clips.set(c.name, {
    fps: c.fps, frames: c.frames,
    hips: new Float32Array(data, c.at, c.frames * 3),
    turns: new Int16Array(data, c.at + c.frames * 12, c.frames * n * 4),
  });
  const pose = (): Pose => ({ turns: new Float32Array(n * 4), hips: new T.Vector3() });
  const seconds = (name: string) => { const c = clips.get(name)!; return (c.frames - 1) / c.fps; };
  /** Reads a clip at a time in seconds. Loops when asked, otherwise holds the last frame. */
  const read = (name: string, time: number, out: Pose, loop = false) => {
    const c = clips.get(name)!, end = c.frames - 1;
    let f = time * c.fps;
    f = loop ? ((f % end) + end) % end : T.MathUtils.clamp(f, 0, end);
    const i = Math.min(Math.floor(f), end - 1), k = f - i;
    for (let b = 0; b < n; b++) {
      qa.fromArray(c.turns as unknown as number[], (i * n + b) * 4).normalize();
      qb.fromArray(c.turns as unknown as number[], ((i + 1) * n + b) * 4).normalize();
      qa.slerp(qb, k).toArray(out.turns, b * 4);
    }
    out.hips.fromArray(c.hips, i * 3).lerp(a.fromArray(c.hips, (i + 1) * 3), k);
    return out;
  };
  const a = new T.Vector3();
  /** Moves `out` towards `to` by a share from 0 to 1. */
  const blend = (out: Pose, to: Pose, share: number) => {
    if (share <= 0) return out;
    for (let b = 0; b < n; b++) {
      qa.fromArray(out.turns, b * 4).slerp(qb.fromArray(to.turns, b * 4), Math.min(share, 1)).toArray(out.turns, b * 4);
    }
    out.hips.lerp(to.hips, Math.min(share, 1));
    return out;
  };
  return { bones: head.bones, pose, read, blend, seconds };
}
export type Moves = Awaited<ReturnType<typeof loadMoves>>;

export async function loadPerson(name: string, moves: Moves, manager: T.LoadingManager) {
  const images = new T.TextureLoader(manager);
  const image = async (part: string, colour: boolean) => {
    const t = await images.loadAsync(`/people/${name}_${part}.webp`);
    if (colour) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const { scene } = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync(`/people/${name}.glb`);
  const root = new T.Group(), body = new T.Group();
  body.scale.setScalar(0.01);
  body.add(scene);
  root.add(body);
  const bones: (T.Object3D | undefined)[] = moves.bones.map((b) => scene.getObjectByName(b));
  const materials: T.MeshStandardMaterial[] = [];
  const jobs: Promise<void>[] = [];
  scene.traverse((o) => {
    if (!(o instanceof T.SkinnedMesh)) return;
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = true;
    const m = o.material as T.MeshStandardMaterial;
    materials.push(m);
    m.metalness = 0;
    m.roughness = m.name === "body" ? 0.86 : 0.92;
    m.color.set("#fff");
    jobs.push((async () => {
      m.map = await image(`${m.name}_color`, true);
      if (m.name === "opacity") { m.alphaTest = 0.42; m.side = T.DoubleSide; o.castShadow = false; }
      else { m.normalMap = await image(`${m.name}_normal`, false); }
      m.needsUpdate = true;
    })());
  });
  await Promise.all(jobs);
  const hips = bones[moves.bones.indexOf("Bip01")]!;
  return {
    root, materials,
    bone: (b: string) => scene.getObjectByName(`Bip01_${b}`)!,
    /** Puts the body in a pose. Sideways movement of the hips is kept only when `travel` is set. */
    wear(p: Pose, travel = false) {
      bones.forEach((b, i) => b?.quaternion.fromArray(p.turns, i * 4));
      hips.position.set(travel ? p.hips.x : 0, p.hips.y, travel ? p.hips.z : 0);
    },
  };
}
export type Person = Awaited<ReturnType<typeof loadPerson>>;

const pa = new T.Vector3(), pb = new T.Vector3(), pc = new T.Vector3(), v1 = new T.Vector3(), v2 = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion();
/** Bends an arm so that the hand lands on `goal` (world metres). `share` fades it in. */
export function reach(upper: T.Object3D, lower: T.Object3D, hand: T.Object3D, goal: T.Vector3, share: number) {
  if (share <= 0) return;
  const swing = (joint: T.Object3D, from: T.Vector3, to: T.Vector3, k: number) => {
    q1.setFromUnitVectors(v1.copy(from).normalize(), v2.copy(to).normalize());
    joint.getWorldQuaternion(q2);
    q1.multiply(q2); // wanted world turn
    joint.parent!.getWorldQuaternion(q2).invert();
    joint.quaternion.slerp(q2.multiply(q1), k);
    joint.updateWorldMatrix(false, true);
  };
  upper.updateWorldMatrix(true, true);
  const upperLength = upper.getWorldPosition(pa).distanceTo(lower.getWorldPosition(pb)), lowerLength = pb.distanceTo(hand.getWorldPosition(pc));
  const target = pc.clone().lerp(goal, share), along = target.clone().sub(pa);
  const far = Math.min(along.length(), (upperLength + lowerLength) * 0.995);
  along.setLength(far);
  target.copy(pa).add(along);
  // elbow: stay in the plane the arm already has
  const side = pb.clone().sub(pa);
  const axis = along.clone().normalize();
  side.addScaledVector(axis, -side.dot(axis)).normalize();
  const near = (upperLength ** 2 - lowerLength ** 2 + far ** 2) / (2 * far), lift = Math.sqrt(Math.max(0, upperLength ** 2 - near ** 2));
  const elbow = pa.clone().addScaledVector(axis, near).addScaledVector(side, lift);
  swing(upper, pb.clone().sub(pa), elbow.clone().sub(pa), 1);
  lower.getWorldPosition(pb);
  hand.getWorldPosition(pc);
  swing(lower, pc.clone().sub(pb), target.clone().sub(pb), 1);
}

import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Joins still parts that share a material, so the graphics chip gets far fewer separate jobs. */
export function mergeStill(root: T.Object3D, moving: T.Object3D[]) {
  root.updateMatrixWorld(true);
  const skip = new Set<T.Object3D>();
  moving.forEach((m) => m.traverse((o) => skip.add(o)));
  const groups = new Map<string, T.Mesh[]>();
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || skip.has(o) || !o.visible || o.children.length) return;
    const m = o.material as T.Material, g = o.geometry as T.BufferGeometry;
    if (Array.isArray(m) || m instanceof T.ShaderMaterial || m.transparent || !(g.attributes.position.array instanceof Float32Array) || o.matrixWorld.determinant() < 0) return;
    const key = [m.uuid, !!g.index, Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize + g.attributes[k].array.constructor.name)].join();
    groups.set(key, [...(groups.get(key) ?? []), o]);
  });
  const back = root.matrixWorld.clone().invert();
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const copies = parts.map((o) => o.geometry.clone().applyMatrix4(back.clone().multiply(o.matrixWorld)));
    const joined = mergeGeometries(copies);
    copies.forEach((c) => c.dispose());
    if (!joined) continue;
    const one = new T.Mesh(joined, parts[0].material);
    one.castShadow = one.receiveShadow = true;
    parts.forEach((o) => { o.removeFromParent(); o.geometry.dispose(); });
    root.add(one);
  }
}

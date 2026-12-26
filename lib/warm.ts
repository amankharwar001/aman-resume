import * as T from "three";

const pause = () => new Promise((done) => setTimeout(done));

/**
 * Hands shaders and textures to the graphics chip in small bites, so the page keeps scrolling while the scene loads.
 * `during` runs around each bite: it can put the scene in the state that the shaders are for, and back again.
 */
export async function warm(renderer: T.WebGLRenderer, root: T.Object3D, camera: T.Camera, scene: T.Scene, target: T.WebGLRenderTarget | null, stopped: () => boolean, during = (work: () => void) => work()) {
  const kinds = new Map<string, T.Object3D>(), textures = new Set<T.Texture>();
  root.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line)) return;
    for (const m of [o.material].flat() as T.Material[]) {
      // the same material needs another shader when the part is instanced, skinned or has other attributes
      kinds.set([m.uuid, o.type, o instanceof T.InstancedMesh, o instanceof T.InstancedMesh && !!o.instanceColor, Object.keys(o.geometry.attributes).sort(), o.receiveShadow].join(), o);
      const own = m instanceof T.ShaderMaterial ? Object.values(m.uniforms).map((u) => u.value) : [];
      for (const value of [...Object.values(m), ...own]) if (value instanceof T.Texture && value.image && !value.isRenderTargetTexture) textures.add(value);
    }
  });
  let since = performance.now();
  const rest = async () => { if (performance.now() - since > 8) { await pause(); since = performance.now(); } };

  for (const o of kinds.values()) {
    if (stopped()) return;
    const children = o.children;
    o.children = []; // only this part; what hangs on it has its own turn
    during(() => {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.compile(o, camera, scene);
      renderer.setRenderTarget(before);
    });
    o.children = children;
    await rest();
  }
  type Program = { isReady(): boolean; getUniforms(): unknown };
  for (const program of [...(renderer.info.programs ?? [])] as unknown as Program[]) {
    for (let tries = 0; !program.isReady() && tries < 500; tries++) await new Promise((done) => setTimeout(done, 10));
    if (stopped()) return;
    program.getUniforms();
    await rest();
  }
  for (const texture of textures) {
    if (stopped()) return;
    renderer.initTexture(texture);
    await rest();
  }
}

/** Every material that the lens effects draw with, found inside the passes. */
export function lensMaterials(passes: object[]) {
  const found = new Set<T.Material>(), seen = new Set<object>();
  const look = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    if (value instanceof T.Material) { found.add(value); return; }
    if (depth > 4 || value instanceof T.Object3D || value instanceof T.Texture || value instanceof T.WebGLRenderer || value instanceof T.WebGLRenderTarget || ArrayBuffer.isView(value)) return;
    for (const inner of value instanceof Map ? value.values() : Object.values(value)) look(inner, depth + 1);
  };
  passes.forEach((p) => look(p, 0));
  return [...found].filter((m) => m instanceof T.ShaderMaterial);
}

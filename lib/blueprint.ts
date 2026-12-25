import * as T from "three";

const TOP = 17;
const cut = { value: TOP }; // height the real building has reached

/** Lets every material stop at `cut`. Built into the one shader, so starting the sequence compiles nothing new. */
export function makeCuttable(house: T.Object3D) {
  const done = new Set<T.Material>();
  house.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    for (const m of [o.material].flat() as T.Material[]) {
      if (m instanceof T.ShaderMaterial || done.has(m)) continue;
      done.add(m);
      m.onBeforeCompile = (shader) => {
        shader.uniforms.cut = cut;
        shader.vertexShader = "varying float vHeight;\n" + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
          vec4 spot = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            spot = instanceMatrix * spot;
          #endif
          vHeight = (modelMatrix * spot).y;`);
        shader.fragmentShader = "uniform float cut; varying float vHeight;\n" + shader.fragmentShader.replace("void main() {", "void main() {\n if (vHeight > cut) discard;");
      };
    }
  });
}

/** The outline of every part, as pairs of points. */
export function traceLines(house: T.Object3D) {
  house.updateMatrixWorld(true);
  const parts: Float32Array[] = [];
  house.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material instanceof T.ShaderMaterial || o.userData.plant) return;
    const geo = o.geometry as T.BufferGeometry;
    if (geo.attributes.position.count > 1200) return; // scanned furniture is too dense to read as lines
    const edges = new T.EdgesGeometry(geo, 30), source = edges.attributes.position as T.BufferAttribute;
    const place = (matrix: T.Matrix4) => parts.push(new Float32Array(source.clone().applyMatrix4(matrix).array));
    if (o instanceof T.InstancedMesh) {
      if (o.count <= 60) for (let i = 0; i < o.count; i++) {
        const m = new T.Matrix4();
        o.getMatrixAt(i, m);
        place(m.premultiply(o.matrixWorld));
      }
    } else place(o.matrixWorld);
    edges.dispose();
  });
  const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) { all.set(p, offset); offset += p.length; }
  return all;
}

/** Line drawing of the building. Below `cut` metres the real materials show, above it only the lines. */
export function createBlueprint(house: T.Object3D, all: Float32Array) {
  const hidden: T.Object3D[] = [];
  house.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.ShaderMaterial) hidden.push(o);
  });

  cut.value = TOP;
  const ink = new T.ShaderMaterial({
    uniforms: { cut },
    vertexShader: "varying float y; void main(){ vec4 p=modelMatrix*vec4(position,1.); y=p.y; gl_Position=projectionMatrix*viewMatrix*p; }",
    fragmentShader: `uniform float cut; varying float y;
      void main(){ float d=y-cut; if(d<0.) discard; gl_FragColor=vec4(mix(vec3(.42,.62,.95),vec3(2.2,1.7,1.1),exp(-d*3.)),.24+.5*exp(-d*3.)); }`,
    transparent: true, depthWrite: false,
  });
  const lines = new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(all, 3)), ink);
  // the level the work has reached
  const w = 6, d = 3.8;
  const ring = new T.LineLoop(
    new T.BufferGeometry().setFromPoints([[-w, -d], [w, -d], [w, d + 1.5], [-w, d + 1.5]].map(([x, z]) => new T.Vector3(x, 0, z))),
    new T.LineBasicMaterial({ color: new T.Color(3, 2.3, 1.5) }));
  lines.frustumCulled = ring.frustumCulled = false;
  const root = new T.Group();
  root.add(lines, ring);
  root.visible = false;

  let clipped = false, time = Infinity;
  const DOWN = 1.5, HOLD = 0.7, UP = 5;
  return {
    root, cut,
    start() { time = 0; },
    finish() { if (time < DOWN + HOLD + UP) time = Math.max(time, DOWN + HOLD + UP - 0.5); },
    /** Moves the work along and returns how much of the building is still a drawing, 0 to 1. */
    tick(dt: number) {
      time += dt;
      const busy = time < DOWN + HOLD + UP;
      const share = !busy ? 0 : time < DOWN ? T.MathUtils.smoothstep(time, 0, DOWN) : 1 - T.MathUtils.smoothstep(time, DOWN + HOLD, DOWN + HOLD + UP);
      cut.value = busy ? T.MathUtils.lerp(TOP, -0.2, share) : TOP;
      ring.position.y = cut.value;
      if (busy !== clipped) {
        clipped = root.visible = busy;
        hidden.forEach((o) => { o.visible = !busy; });
      }
      return share;
    },
  };
}

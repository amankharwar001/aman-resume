import * as T from "three";

/** Night side of the Earth, from NASA's Black Marble map. */
export function createEarth(manager: T.LoadingManager, anisotropy: number) {
  const scene = new T.Scene();
  scene.background = new T.Color("#010204");
  const map = new T.TextureLoader(manager).load("/3d/earth.webp");
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = anisotropy;
  const globe = new T.Group();
  scene.add(globe);
  const light = { value: new T.Vector3(-0.75, 0.42, -0.5).normalize() };
  globe.add(new T.Mesh(new T.SphereGeometry(1, 160, 100), new T.ShaderMaterial({
    uniforms: { map: { value: map }, light },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 light; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){
        vec3 t=texture2D(map,vUv).rgb; vec3 v=normalize(cameraPosition-vP);
        float day=smoothstep(-.12,.55,dot(vN,light)); float rim=pow(1.-max(dot(vN,v),0.),3.);
        float lum=dot(t,vec3(.3,.6,.1)); float city=smoothstep(.06,.5,lum);
        vec3 night=t*.55+vec3(1.,.66,.34)*city*3.2;
        vec3 lit=mix(vec3(.03,.10,.24),vec3(.20,.22,.17),smoothstep(.006,.05,t.r));
        vec3 c=mix(night,lit*1.5,day)+vec3(.12,.34,.95)*rim*(.16+day*1.5);
        gl_FragColor=vec4(c,1.);
      }`,
  })));
  const air = new T.Mesh(new T.SphereGeometry(1.035, 120, 80), new T.ShaderMaterial({
    uniforms: { light }, side: T.BackSide, blending: T.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `uniform vec3 light; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 v=normalize(cameraPosition-vP); float e=pow(clamp(-dot(vN,v)*3.6,0.,1.),2.4); float d=smoothstep(-.45,.6,dot(vN,light));
        gl_FragColor=vec4(vec3(.16,.42,1.)*e*(.10+d*2.4),1.); }`,
  }));
  scene.add(air);

  // visits: thin arcs between large cities
  const spot = (lat: number, lon: number) => new T.Vector3().setFromSphericalCoords(1, T.MathUtils.degToRad(90 - lat), T.MathUtils.degToRad(lon + 90));
  const cities = [[28.6, 77.2], [51.5, 0], [25.2, 55.3], [1.35, 103.8], [19, 72.9], [30, 31.2], [55.7, 37.6], [-1.3, 36.8], [13.7, 100.5], [48.9, 2.3], [35.7, 51.4]].map(([a, b]) => spot(a, b));
  const time = { value: 0 };
  [[0, 1], [0, 2], [0, 3], [4, 7], [4, 9], [2, 6], [0, 8], [5, 1], [10, 9], [4, 3]].forEach(([a, b], i) => {
    const p = cities[a], q = cities[b], gap = p.angleTo(q);
    const mid = (f: number) => p.clone().lerp(q, f).normalize().multiplyScalar(1 + gap * 0.22);
    const curve = new T.CubicBezierCurve3(p, mid(0.25), mid(0.75), q);
    globe.add(new T.Mesh(new T.TubeGeometry(curve, 80, 0.0011, 6), new T.ShaderMaterial({
      uniforms: { time, shift: { value: i * 0.37 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `varying float vU; void main(){ vU=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float time,shift; varying float vU; void main(){ float h=fract(time*.22+shift); float d=h*1.35-vU; float s=d>0.&&d<.35?1.-d/.35:0.; gl_FragColor=vec4(vec3(.65,.82,1.)*(.10+s*s*3.),1.); }`,
    })));
  });

  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const at: number[] = [], tint: number[] = [];
  const v = new T.Vector3();
  for (let i = 0; i < 2600; i++) {
    v.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize().multiplyScalar(60);
    at.push(v.x, v.y, v.z);
    const b = 0.15 + random() ** 6 * 2.2, warm = random();
    tint.push(b * (0.8 + warm * 0.2), b * 0.9, b * (1.1 - warm * 0.25));
  }
  const stars = new T.BufferGeometry();
  stars.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  stars.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  scene.add(new T.Points(stars, new T.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true })));

  return {
    scene,
    tick(clock: number) {
      time.value = clock;
      globe.rotation.set(0.42, -2.55 + clock * 0.012, 0);
    },
  };
}

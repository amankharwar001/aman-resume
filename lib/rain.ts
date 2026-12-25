import * as T from "three";

/** Falling rain around the camera. It never falls inside the building. */
export function createRain(count: number) {
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  geo.setAttribute("seed", new T.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = count;
  const uniforms = { time: { value: 0 }, amount: { value: 0 } };
  const rain = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `attribute vec4 seed; uniform float time; varying float fade; varying vec2 at;
      void main(){
        vec3 box=vec3(34.,18.,34.);
        vec3 p=seed.xyz*box; p.y-=time*(11.+seed.w*5.); p.x+=time*.7;
        p=mod(p-cameraPosition+box*.5,box)+cameraPosition-box*.5;
        bool inside=abs(p.x)<4.8&&p.z<3.8&&p.z>-3.5&&p.y<10.6;
        vec3 side=normalize(cross(vec3(0.,1.,0.),cameraPosition-p));
        float far=distance(p,cameraPosition), size=inside||p.y<-.1?0.:1.;
        p+=side*position.x*.0016*max(far,2.)*size+vec3(-.02,.34+seed.w*.3,0.)*position.y*size;
        fade=smoothstep(1.2,4.,far)*smoothstep(17.,9.,far)*size; at=position.xy;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: "uniform float amount; varying float fade; varying vec2 at; void main(){ gl_FragColor=vec4(.72,.8,.92,(1.-abs(at.x))*sin(at.y*3.1416)*fade*amount*.8); }",
  }));
  rain.frustumCulled = false;
  rain.visible = false;
  return { rain, uniforms };
}

import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

/** Rain-wet paving: mirrors the scene in puddles, stronger at low angles. */
export function createWetGround(y: number) {
  const ground = new Reflector(new T.PlaneGeometry(70, 70), {
    textureWidth: 1024, textureHeight: 576, clipBias: 0.002, multisample: 0,
    shader: {
      name: "WetGround",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, rain: { value: 0 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vP;
        void main(){ vUv=textureMatrix*vec4(position,1.); vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time,rain; varying vec4 vUv; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        // rings where drops land
        vec2 ring(vec2 p,float s){ p*=s; vec2 id=floor(p); float r=h(id+s); float t=fract(time*(.8+r*.5)+r*7.); vec2 d=fract(p)-.5-(vec2(h(id+3.),h(id+9.))-.5)*.4;
          float l=length(d),w=l-t*.42; return d/max(l,.01)*sin(w*60.)*smoothstep(.07,0.,abs(w))*(1.-t); }
        void main(){
          vec2 g=vP.xz;
          float pool=smoothstep(.40,.62,n(g*.23)*.62+n(g*.71+4.)*.28+n(g*2.3)*.10);
          pool=mix(pool,max(pool,.72),rain);
          float grain=n(g*9.)*.6+n(g*31.)*.4;
          vec2 uv=vUv.xy/vUv.w; vec3 v=cameraPosition-vP; float far=length(v);
          float blur=mix(.011,.0022,pool); uv.x+=(grain-.5)*mix(.008,.0012,pool);
          if(rain>.01) uv+=(ring(g,1.7)+ring(g+5.3,2.6)+ring(g+1.9,3.7))*.012*rain*smoothstep(26.,8.,far);
          vec3 c=vec3(0.); float w=0.;
          for(int i=-3;i<=3;i++){ float k=1.-abs(float(i))/4.; c+=min(texture2D(tDiffuse,uv+vec2(float(i)*blur*.35,float(i)*blur)).rgb,vec3(5.))*k; w+=k; }
          c/=w;
          float f=.05+.95*pow(1.-clamp(v.y/far,0.,1.),4.);
          float a=f*mix(.28,.85,pool)*smoothstep(34.,16.,length(g));
          gl_FragColor=vec4(c*a,a*.8);
        }`,
    },
  });
  const m = ground.material as T.ShaderMaterial;
  Object.assign(m, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor });
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = y;
  ground.renderOrder = 3;
  // the mirror draws the scene again, so the world may hold it for a frame; the blur hides that
  const mirror = ground.onBeforeRender;
  let drawn = false;
  ground.onBeforeRender = (...args) => {
    if (drawn && ground.userData.hold) return;
    drawn = true;
    mirror.apply(ground, args);
  };
  return ground;
}

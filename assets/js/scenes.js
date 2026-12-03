/* ==========================================================================
   MY SCALE MEDIA — scenes.js
   WebGL scenes: the liquid-silk hero (brand teal + #096b6d accent) and the live chrome
   sculptures on the home service cards. Static renders in assets/img/renders
   are shown first and stay as the fallback when WebGL is unavailable.
   ========================================================================== */
import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Mesh, PlaneGeometry, IcosahedronGeometry, SphereGeometry,
  TorusKnotGeometry, MeshPhysicalMaterial, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, PMREMGenerator, Color,
  Vector2, BackSide, DoubleSide, SRGBColorSpace, ACESFilmicToneMapping,
} from "./vendor/three.bundle.min.js";

const pointer = { x: 0, y: 0 };
window.addEventListener("pointermove", (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
}, { passive: true });

/* ---------------------------------------------------------------- liquid silk hero */
const LIQUID_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime; uniform vec2 uRes; uniform vec2 uMouse;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x),u.y); }
  float fbm(vec2 p){ float v=0.0,a=0.5; mat2 r=mat2(0.8,-0.6,0.6,0.8);
    for(int i=0;i<5;i++){ v+=a*noise(p); p=r*p*2.02+3.1; a*=0.5; } return v; }
  float silk(vec2 p, float t, float md){
    vec2 s = vec2(p.x*0.85, p.y*0.32);
    vec2 q = vec2(fbm(s+vec2(0.0,t)), fbm(s+vec2(4.3,-t*1.1)));
    float w = fbm(s*0.9 + 1.7*q + vec2(t*0.6,-t*0.8) + md*0.25);
    return 0.55*sin((p.x*2.4 + w*4.2)*3.14159) + 0.45*w;
  }
  void main(){
    vec2 uv = vUv; float aspect = uRes.x/uRes.y;
    vec2 p = vec2((uv.x-0.5)*aspect, uv.y-0.5);
    float t = uTime*0.04;
    vec2 m = (uMouse-0.5)*vec2(aspect,1.0);
    float md = exp(-3.0*length(p-m));
    float h = silk(p,t,md);
    vec2 g = vec2(dFdx(h), dFdy(h)) * uRes.y * 0.16;
    vec3 n = normalize(vec3(-g, 1.0));
    vec3 L = normalize(vec3(-0.35,0.55,0.75)); vec3 H = normalize(L+vec3(0.0,0.0,1.0));
    float diff = clamp(dot(n,L),0.0,1.0);
    float spec = pow(clamp(dot(n,H),0.0,1.0),110.0);
    float spec2 = pow(clamp(dot(n,H),0.0,1.0),12.0);
    float rim = pow(1.0-n.z,1.6);
    vec3 deep = vec3(0.004,0.030,0.036);
    vec3 teal = vec3(0.020,0.230,0.240);
    vec3 aqua = vec3(0.180,0.847,0.765);   // Aqua Teal #2ED8C3
    vec3 accent = vec3(0.035,0.420,0.427); // Brand accent #096B6D
    vec3 hi = vec3(0.62,0.96,0.92);        // pale aqua specular highlight
    vec3 col = mix(deep, teal, pow(diff,1.6));
    col = mix(col, accent*1.35, spec2*0.55*smoothstep(0.1,0.7,h));
    col += hi*spec*1.5;
    col += aqua*rim*0.2*smoothstep(-0.2,0.5,h);
    col += accent*md*0.12;
    float vig = smoothstep(1.3,0.2,length(vec2(p.x/aspect*1.25,p.y*1.05)));
    col *= mix(0.5,1.0,vig);
    col += (hash(uv*uRes + fract(uTime)*100.0)-0.5)*0.07;
    gl_FragColor = vec4(col,1.0);
  }`;

function initLiquid(canvas, reduceMotion) {
  let renderer;
  try { renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); } catch { return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 760 ? 1 : 1.5));
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = { uTime: { value: 8 }, uRes: { value: new Vector2(1, 1) }, uMouse: { value: new Vector2(0.5, 0.5) } };
  const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: LIQUID_FRAG, uniforms, depthTest: false, depthWrite: false,
  }));
  quad.frustumCulled = false; scene.add(quad);
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    const dpr = renderer.getPixelRatio(); uniforms.uRes.value.set(w * dpr, h * dpr);
  };
  new ResizeObserver(resize).observe(canvas); resize();
  let visible = true, last = performance.now();
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
  const mouse = new Vector2(0.5, 0.5), target = new Vector2();
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    uniforms.uTime.value += reduceMotion ? dt * 0.15 : dt;
    mouse.lerp(target.set(pointer.x * 0.5 + 0.5, pointer.y * 0.5 + 0.5), 0.04);
    uniforms.uMouse.value.copy(mouse);
    renderer.render(scene, camera);
  };
  requestAnimationFrame(loop);
  requestAnimationFrame(() => canvas.classList.add("on"));
}

/* ---------------------------------------------------------------- chrome sculptures */
const LOOKS = {
  aqua: { a: "#12e0c4", b: "#0b8fd6", base: "#3c4446", seed: 1.3 },
  accent: { a: "#0fa9ac", b: "#d8f3f1", base: "#2c3c3d", seed: 7.1 },
  sunset: { a: "#ff8a00", b: "#ffc21a", base: "#4a3e30", seed: 3.7 },
  spectrum: { a: "#1fa6d8", b: "#ffbf1a", base: "#3f4142", seed: 11.2 },
  deep: { a: "#0a86b8", b: "#2ed8c3", base: "#2e3a40", seed: 0, glass: true },
  ember: { a: "#ff5a0a", b: "#ff2f7a", base: "#463733", seed: 5.5 },
};
const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

function envFor(renderer, cfg) {
  const env = new Scene();
  env.add(new Mesh(new SphereGeometry(50, 32, 32), new MeshBasicMaterial({ color: "#121516", side: BackSide })));
  const strip = (color, k, angle, y, w, h, tilt) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), side: DoubleSide, toneMapped: false }));
    m.position.set(Math.sin(angle) * 7, y, Math.cos(angle) * 7); m.lookAt(0, y, 0); m.rotateZ(tilt); env.add(m);
  };
  const ring = [[cfg.a, 6, 2.2], ["#ffffff", 3.5, 0.9], [cfg.b, 5.5, 1.8], ["#ffffff", 2.2, 0.5], [cfg.a, 4, 1.2],
    [cfg.b, 6, 2.6], ["#ffffff", 3, 0.7], [cfg.a, 5, 1.6], ["#ffffff", 1.6, 0.4], [cfg.b, 4.5, 1.4], [cfg.a, 3, 0.8], ["#ffffff", 2.8, 0.6]];
  ring.forEach(([c, k, w], i) => strip(c, k, (i / ring.length) * Math.PI * 2 + 0.2, (i % 3 - 1) * 1.2, w, 14, i % 2 ? 0.35 : -0.25));
  const top = new Mesh(new PlaneGeometry(10, 6), new MeshBasicMaterial({ color: new Color("#ffffff").multiplyScalar(2.4), side: DoubleSide, toneMapped: false }));
  top.position.set(0, 7, 0); top.rotation.x = Math.PI / 2; env.add(top);
  const bottom = new Mesh(new PlaneGeometry(12, 8), new MeshBasicMaterial({ color: new Color(cfg.b).multiplyScalar(1.6), side: DoubleSide, toneMapped: false }));
  bottom.position.set(0, -7, 0); bottom.rotation.x = -Math.PI / 2; env.add(bottom);
  const pm = new PMREMGenerator(renderer); const t = pm.fromScene(env, 0.015).texture; pm.dispose();
  return t;
}

function createBlob(container, look, reduceMotion) {
  const cfg = LOOKS[look] || LOOKS.aqua;
  let renderer;
  try { renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
  const canvas = renderer.domElement; container.appendChild(canvas);
  const scene = new Scene(); scene.background = new Color("#0b0c0c"); scene.environment = envFor(renderer, cfg);
  const camera = new PerspectiveCamera(36, 1, 0.1, 50); camera.position.set(0, 0, 5.4);
  const uniforms = { uTime: { value: cfg.seed * 0.7 }, uSeed: { value: cfg.seed } };
  let mesh;
  if (cfg.glass) {
    mesh = new Mesh(new SphereGeometry(1, 96, 96), new MeshPhysicalMaterial({ color: "#ffffff", metalness: 0, roughness: 0.04, transmission: 1, thickness: 1.4, ior: 1.4, dispersion: 0.8, iridescence: 0.5 }));
    mesh.scale.setScalar(1.3);
    const knot = new Mesh(new TorusKnotGeometry(0.8, 0.24, 180, 28), new MeshStandardMaterial({ color: cfg.a, emissive: cfg.a, emissiveIntensity: 1.5 }));
    knot.scale.setScalar(0.6); knot.position.set(0.15, -0.05, -1.3); scene.add(knot);
    mesh.userData.knot = knot;
  } else {
    const mat = new MeshPhysicalMaterial({ color: cfg.base, metalness: 1, roughness: 0.13, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.35, iridescenceIOR: 1.45, iridescenceThicknessRange: [120, 760], envMapIntensity: 1.5 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = uniforms.uTime; s.uniforms.uSeed = uniforms.uSeed;
      s.vertexShader = "uniform float uTime;\nuniform float uSeed;\n" + NOISE + "\n" + s.vertexShader.replace("#include <begin_vertex>",
        `#include <begin_vertex>
        vec3 pp = position + uSeed;
        float d = snoise(pp*0.8 + vec3(0.0,uTime*0.22,0.0))*0.46 + snoise(pp*1.7 + vec3(uTime*0.3))*0.26 + snoise(pp*3.1 - vec3(uTime*0.18))*0.09;
        transformed += normal * d;`);
    };
    mesh = new Mesh(new IcosahedronGeometry(1, 120), mat);
    mesh.scale.setScalar(1.12);
  }
  scene.add(mesh);
  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  let running = true, visible = true, last = performance.now(), raf = 0;
  const vio = new IntersectionObserver(([e]) => (visible = e.isIntersecting)); vio.observe(container);
  const loop = (now) => {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    const t = (uniforms.uTime.value += reduceMotion ? 0 : dt);
    mesh.rotation.y += dt * (cfg.glass ? 0.25 : 0.12);
    mesh.rotation.x += (pointer.y * 0.35 - mesh.rotation.x) * 0.04;
    mesh.rotation.z += (pointer.x * 0.25 - mesh.rotation.z) * 0.04;
    mesh.position.y = Math.sin(t * 1.1) * 0.06;
    if (mesh.userData.knot) mesh.userData.knot.rotation.y -= dt * 0.4;
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);
  return {
    dispose() {
      running = false; cancelAnimationFrame(raf); ro.disconnect(); vio.disconnect();
      scene.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      scene.environment?.dispose?.(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}

export function init({ reduceMotion }) {
  const liquid = document.querySelector("[data-liquid]");
  if (liquid) initLiquid(liquid, reduceMotion);

  // Live sculptures only on larger screens; keep at most two WebGL contexts alive.
  const medias = [...document.querySelectorAll("[data-blob]")];
  if (!medias.length || window.innerWidth < 960 || reduceMotion) return;
  const live = new Map();
  const update = () => {
    const vh = window.innerHeight;
    const near = medias.map((m, i) => { const r = m.getBoundingClientRect(); return { i, d: Math.abs(r.top + r.height / 2 - vh / 2), vis: r.bottom > -100 && r.top < vh + 100 }; })
      .filter((x) => x.vis).sort((a, b) => a.d - b.d).slice(0, 2).map((x) => x.i);
    medias.forEach((m, i) => {
      const want = near.includes(i);
      if (want && !live.has(i)) { const b = createBlob(m, m.dataset.blob, reduceMotion); if (b) { live.set(i, b); requestAnimationFrame(() => m.classList.add("has-3d")); } }
      else if (!want && live.has(i)) { live.get(i).dispose(); live.delete(i); m.classList.remove("has-3d"); }
    });
  };
  let ticking = false;
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; update(); }); } };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();
}

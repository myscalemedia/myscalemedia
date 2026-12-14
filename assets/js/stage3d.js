/* ==========================================================================
   MY SCALE MEDIA: stage3d.js
   A small 3D studio for the service films. Plain WebGL2, no library, no video files.
   Every scene is the 3D version of that service's icon (assets/img/menu-icons):
     video      clips fly to a glass timeline, the edit plays and gets its color
     marketing  the bars grow while search, ads, email and website circle around them
     design     prints shuffle, swatches fan out, the pen draws a curve
     ads        three ads are tested, the arrow hits the target, the winner comes forward
     web        a page taken apart in layers comes together as a finished website
     social     posts land on a glass calendar, one comes forward and gets its likes
     process    the six steps of process.html, 6 seconds each
     team       glass signs of the six crafts come together around the logo (brand film)

   One WebGL canvas draws every film; motion.js copies the picture to the box on the page:
     import { stage } from "./stage3d.js";   const s = stage();   await s.ready("video");
     s.draw("video", seconds, widthPx, heightPx, { px, py, cx, cy, zoom });   // s.canvas, top left
   stage() gives null without WebGL2 (the page then keeps the still picture).

   Space: the short side of the box is 10 units, 0/0/0 is the middle, +z comes to the viewer.
   Glass: frosted panels bend and blur what is behind them. Panels with a higher `layer`
   also see the panels of the layers below.
   Every scene is one slow loop; nothing moves without easing (E is a smooth in and out).
   ========================================================================== */
const { sin, cos, tan, PI, min, max, abs, sqrt, floor, hypot, exp, pow, round } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const E = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); };
const stay = (t, a, b, c, d) => E(t, a, b) * (1 - E(t, c, d)); // comes in from a to b, leaves from c to d
const rnd = (i) => { const s = sin(i * 127.1 + 11.7) * 43758.5453; return s - floor(s); };
const TAU = PI * 2;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const C = { teal: "#2ed8c3", cyan: "#1fa6d8", gold: "#f9c22d", orange: "#f79a18", deep: "#096b6d", red: "#f0503c", white: "#ffffff", ink: "#0d1716" };
const BASE = new URL("../", import.meta.url);
const FILES = {
  supra: "video/feed/feed-supra.webp", cabo: "video/feed/feed-summit-cabo.webp", pizza: "video/feed/feed-pizza-brand-film.webp",
  ferrari: "video/feed/feed-ferrari.webp", skull: "video/feed/feed-halloween-night.webp", bar: "video/feed/feed-restaurant-bar.webp",
  site: "motion/site.webp", mark: "motion/mark.webp", designs: "ribbon/designs.webp",
};

/* ---------------------------------------------------------------- matrices (column by column) */
const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
const look = (e, c) => {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = 1 / hypot(zx, zy, zz);
  zx *= l; zy *= l; zz *= l;
  let xx = zz, xz = -zx; l = 1 / hypot(xx, xz); xx *= l; xz *= l;
  const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
  return new Float32Array([xx, yx, zx, 0, 0, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
};
// move, turn (y, then x, then z), scale
const trs = (p, r = [0, 0, 0], s = 1) => {
  const a = cos(r[0]), b = sin(r[0]), c = cos(r[1]), d = sin(r[1]), e = cos(r[2]), f = sin(r[2]);
  return new Float32Array([(c * e + d * b * f) * s, a * f * s, (-d * e + c * b * f) * s, 0, (-c * f + d * b * e) * s, a * e * s, (d * f + c * b * e) * s, 0, d * a * s, -b * s, c * a * s, 0, p[0], p[1], p[2], 1]);
};
const ID = trs([0, 0, 0]);
const point = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

/* ---------------------------------------------------------------- shaders */
const LIGHT = "normalize(vec3(-.42,.74,.62))", LV = [-0.42, 0.74, 0.62];
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aA; layout(location=1) in vec3 aB;
uniform mat4 uM, uVP; uniform vec4 uSize; uniform vec3 uK; /* bevel, taper, mode: 0 block 1 ring 2 free */
out vec3 vP, vN, vL; out vec2 vUV; out float vU;
void main(){
  vec3 p, n; vU=0.; vUV=vec2(0.);
  if(uK.z<.5){
    vec3 h=uSize.xyz*.5; float r=min(uSize.w,min(h.x,h.y)), b=min(uK.x,min(r,h.z));
    p=vec3(aA.xy*(h.xy-r)+aA.zw*(r-b+b*aB.x), aB.y*(h.z-b+b*aB.z)); n=vec3(aA.zw*aB.x, aB.y*aB.z);
    float k=1.-uK.y*(p.z/uSize.z+.5); n.z+=uK.y*h.x/uSize.z*length(n.xy); p.xy*=k;
    vUV=p.xy/uSize.xy+.5;
  } else if(uK.z<1.5){ p=vec3(aA.xy*(uSize.x+uSize.y*aB.x),uSize.y*aB.y); n=vec3(aA.xy*aB.x,aB.y); vU=aA.z; }
  else { p=aA.xyz; n=aB; vU=aA.w; }
  vL=n; vec4 w=uM*vec4(p,1.); vP=w.xyz; vN=mat3(uM)*n; gl_Position=uVP*w;
}`;
const COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP, vN, vL; in vec2 vUV; in float vU; out vec4 o;
uniform vec3 uEye; uniform vec4 uCol, uFx, uUV, uUV2; uniform float uCut; uniform sampler2D uT, uT2;
vec3 lin(vec3 c){ return c*c*(c*.305306+.682171)+c*.012523; }
vec3 gam(vec3 c){ return pow(max(c,0.),vec3(1./2.2)); }
float box(vec3 r, vec3 n, vec3 x, vec2 s, float k){ float d=dot(r,n); if(d<=.02) return 0.; vec3 y=cross(n,x); vec2 p=abs(vec2(dot(r,x),dot(r,y))/d); vec2 e=smoothstep(s+k,s-k,p); return e.x*e.y; }
vec3 studio(vec3 r){
  vec3 c=mix(vec3(.05,.07,.07),vec3(.34,.40,.41),r.y*.5+.5);
  c+=vec3(2.1,2.2,2.2)*box(r,normalize(vec3(-.25,.84,.5)),vec3(1,0,0),vec2(1.2,.34),.16);
  c+=vec3(.7,1.7,1.65)*box(r,normalize(vec3(-.95,.12,.3)),vec3(0,1,0),vec2(1.4,.2),.12);
  c+=vec3(2.,1.45,.8)*box(r,normalize(vec3(.93,-.02,.38)),vec3(0,1,0),vec2(1.2,.17),.12);
  return c;
}`;
const FS = COMMON + `
uniform mat4 uL; uniform sampler2DShadow uSh; uniform vec4 uW; /* uFx: picture kind, picture 2, color wipe, light of its own */
float shade(vec3 n){ vec4 q=uL*vec4(vP+n*.06,1.); vec3 p=q.xyz*.5+.5; if(any(greaterThan(abs(p-.5),vec3(.49)))) return 1.; float s=0.; for(int i=0;i<9;i++){ vec2 k=vec2(float(i%3),float(i/3))-1.; s+=texture(uSh,vec3(p.xy+k*.0017,p.z-.003)); } return s/9.; }
void main(){
  if(vU>uCut) discard;
  vec3 n=normalize(vN), V=normalize(uEye-vP), R=reflect(-V,n); float nv=max(dot(n,V),0.), sh=shade(n), dl=max(dot(n,${LIGHT}),0.), fr=pow(1.-nv,5.);
  vec3 e=studio(R), b=lin(uCol.rgb);
  vec3 c=b*(mix(.30,.66,n.y*.5+.5)+.95*dl*mix(.12,1.,sh))+e*(.035+.6*fr)*uCol.a*mix(.45,1.,sh)+b*e*.22*uCol.a;
  c=gam(1.-exp(-c*1.4)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.12); c=mix(c,uCol.rgb,uFx.w);
  if(uFx.x>.5&&vL.z>.9){
    vec2 q=vec2(vUV.x,1.-vUV.y); vec4 im=texture(uT,uUV.xy+q*uUV.zw);
    if(uFx.y>0.) im=mix(im,texture(uT2,uUV2.xy+q*uUV2.zw),uFx.y);
    if(uFx.x<1.5){
      if(uFx.z<1.){ float g=dot(im.rgb,vec3(.3,.59,.11)), d=vUV.x-uFx.z*1.06+.03; vec3 f=mix(vec3(g),im.rgb,.16)*.62+vec3(.22,.24,.235); im.rgb=mix(im.rgb,f,smoothstep(-.006,.006,d)); im.rgb=mix(im.rgb,vec3(1.,.82,.3),smoothstep(.012,.004,abs(d))*step(.001,uFx.z)); }
      c=im.rgb*mix(.62,1.,sh)*(.94+.1*dl)+e*(.012+.3*fr)*uCol.a; c=mix(c,uCol.rgb,uW.x);
    } else { float k=mix(.72,1.,sh); c=c*(1.-im.a)+im.rgb*k; }
  }
  o=vec4(c,1.);
}`;
const FS_GLASS = COMMON + `
uniform sampler2D uS, uB1, uB2; uniform vec2 uPx; uniform mat4 uView; /* uCol: tint + how much; uFx: picture kind, frost, strength, bend */
vec3 grab(vec2 p, float f){ p=clamp(p,uPx,1.-uPx); vec3 a=texture(uS,p).rgb, b=mix(texture(uB1,p).rgb,texture(uB2,p).rgb,smoothstep(.35,1.,f)); return mix(a,b,smoothstep(0.,.3,f)); }
void main(){
  if(vU>uCut) discard;
  vec2 uv=gl_FragCoord.xy*uPx; vec3 n=normalize(vN), V=normalize(uEye-vP), R=reflect(-V,n); float nv=max(dot(n,V),0.), fr=pow(1.-nv,4.), rim=1.-abs(normalize(vL).z);
  vec3 nv3=mat3(uView)*n; vec2 off=-nv3.xy*uFx.w*(.35+.65*smoothstep(0.,1.,rim)); float f=uFx.y*(1.-.75*smoothstep(.15,.8,rim));
  vec3 t=vec3(grab(uv+off*.94,f).r,grab(uv+off,f).g,grab(uv+off*1.08,f).b);
  t=mix(t,uCol.rgb,uCol.a); t=mix(t,t*t*(3.-2.*t),.12)*1.04;
  float face=smoothstep(.9,1.,normalize(vL).z), diag=clamp(1.-(vUV.x*.55+(1.-vUV.y)*.75),0.,1.);
  vec3 c=t+vec3(1.)*face*(.015+.13*diag*diag);
  if(uFx.x>.5&&face>.5){ vec4 im=texture(uT,uUV.xy+vec2(vUV.x,1.-vUV.y)*uUV.zw); c=c*(1.-im.a)+im.rgb; }
  float up=dot(n,${LIGHT});
  c+=gam(studio(R))*(.03+.62*fr)*(1.-.4*face); c+=vec3(1.)*smoothstep(.12,.95,rim)*(.07+.42*pow(max(up,0.),1.6)); c+=vec3(1.)*pow(max(dot(R,${LIGHT}),0.),90.)*.75*(1.-face);
  o=vec4(mix(texture(uS,uv).rgb,c,uFx.z),1.);
}`;
const FSQ = `#version 300 es
void main(){ vec2 p=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*4.-1.; gl_Position=vec4(p,0.,1.); }`;
const FS_BACK = `#version 300 es
precision highp float; uniform vec2 uPx, uUnit; uniform vec3 uC0, uC1; uniform vec4 uBl[4]; uniform vec3 uBc[4]; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy*uPx, p=(uv-.5)*uUnit; float k=clamp(.5-p.y/uUnit.y*.8-p.x/uUnit.x*.35,0.,1.); vec3 c=mix(uC0,uC1,smoothstep(0.,1.,k));
  for(int i=0;i<4;i++){ vec2 d=(p-uBl[i].xy)/uBl[i].z; c=mix(c,uBc[i],uBl[i].w*exp(-dot(d,d))); } o=vec4(c,1.); }`;
const VS_FALL = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uO, uX, uY; uniform vec4 uQ; /* half size, round, soft */ out vec2 vQ;
void main(){ vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vec2 k=c*(uQ.xy+uQ.w*1.6)/uQ.xy; vQ=c*(uQ.xy+uQ.w*1.6); gl_Position=uVP*vec4(uO+uX*k.x+uY*k.y,1.); }`;
const FS_FALL = `#version 300 es
precision highp float; uniform vec4 uQ; uniform float uA; in vec2 vQ; out vec4 o;
void main(){ vec2 d=abs(vQ)-uQ.xy+uQ.z; float s=length(max(d,0.))+min(max(d.x,d.y),0.)-uQ.z, a=1.-smoothstep(-uQ.w*1.1,uQ.w*1.5,s); o=vec4(0.,.02,.02,1.)*a*a*uA; }`;
const FS_DOWN = `#version 300 es
precision highp float; uniform sampler2D uT; uniform vec2 uPx; uniform float uK; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy*uPx; vec4 s=vec4(0.); for(int i=0;i<4;i++){ vec2 k=vec2(float(i&1),float(i>>1))-.5; s+=texture(uT,uv+k*uPx*.5); } s*.25; s*=.25; float l=max(s.r,max(s.g,s.b)); o=uK>0.?s*smoothstep(uK,1.1,l):s; }`;
const FS_BLUR = `#version 300 es
precision highp float; uniform sampler2D uT; uniform vec2 uPx, uDir; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy*uPx, d=uDir*uPx; o=texture(uT,uv)*.227+(texture(uT,uv+d*1.385)+texture(uT,uv-d*1.385))*.316+(texture(uT,uv+d*3.231)+texture(uT,uv-d*3.231))*.0703; }`;
const FS_OUT = `#version 300 es
precision highp float; uniform sampler2D uT, uG; uniform vec2 uPx; uniform float uTm, uTop; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec2 uv=(gl_FragCoord.xy-vec2(0.,uTop))*uPx, q=uv-.5; vec3 c=texture(uT,uv).rgb+texture(uG,uv).rgb*.2; c*=1.-dot(q,q)*.34; c+=(h(gl_FragCoord.xy+fract(uTm)*61.)-.5)*.014; o=vec4(c,1.); }`;

/* ---------------------------------------------------------------- flat shapes for the 3D letters and signs */
const svgPath = (d, n) => { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); const L = p.getTotalLength(); return Array.from({ length: n }, (_, i) => { const q = p.getPointAtLength((i / n) * L); return [q.x, -q.y]; }); };
const SHAPES = { // path, depth, bevel (units of the path / 50)
  play: ["M-26-44C-26-54-16-58-8-53L46-15C55-9 55 9 46 15L-8 53C-16 58-26 54-26 44Z", 26, 9],
  heart: ["M0 46C-60 4-56-44-24-44-12-44-3-37 0-27 3-37 12-44 24-44 56-44 60 4 0 46Z", 30, 12],
  talk: ["M-44-38H44Q58-38 58-24V14Q58 28 44 28H10Q-4 30-19 45-30 54-31 40L-32 28H-44Q-58 28-58 14V-24Q-58-38-44-38Z", 24, 7],
  cursor: ["M-22-44Q-26-48-26-42V30Q-26 36-21 32L-8 21 6 49Q8 53 12 51L22 46Q26 44 24 40L11 13 28 11Q33 10 29 6Z", 18, 5],
  tick: ["M-44 4L-30-10Q-27-13-24-10L-10 5 26-34Q29-37 32-34L45-21Q48-18 45-15L-6 38Q-9 41-12 38L-44 10Q-47 7-44 4Z", 18, 5],
  head: ["M-38 30L-5-42Q0-52 5-42L38 30Q42 42 30 38L0 26-30 38Q-42 42-38 30Z", 22, 7],
};
const ears = (pts) => { // triangles of a simple outline (runs against the clock)
  const id = pts.map((_, i) => i), tri = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let guard = 0; id.length > 3 && guard < 9000; guard++) {
    const n = id.length, i = guard % n, a = id[(i + n - 1) % n], b = id[i], c = id[(i + 1) % n], A = pts[a], B = pts[b], D = pts[c];
    if (cr(A, B, D) <= 1e-9) { if (cr(A, B, D) > -1e-9) id.splice(i, 1); continue; }
    if (id.some((k) => k !== a && k !== b && k !== c && cr(A, B, pts[k]) >= 0 && cr(B, D, pts[k]) >= 0 && cr(D, A, pts[k]) >= 0)) continue;
    tri.push(a, b, c); id.splice(i, 1);
  }
  if (id.length === 3) tri.push(...id);
  return tri;
};

/* ---------------------------------------------------------------- the studio */
function create() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const prog = (v, f) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); p["s" + t] = x; }
    gl.linkProgram(p); return p;
  };
  const list = [prog(VS, FS), prog(VS, FS_GLASS), prog(VS, "#version 300 es\nprecision highp float; in float vU; uniform float uCut; void main(){ if(vU>uCut) discard; }"), prog(FSQ, FS_BACK), prog(VS_FALL, FS_FALL), prog(FSQ, FS_DOWN), prog(FSQ, FS_BLUR), prog(FSQ, FS_OUT)];
  for (const p of list) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn("stage3d:", gl.getShaderInfoLog(p["s" + gl.VERTEX_SHADER]), gl.getShaderInfoLog(p["s" + gl.FRAGMENT_SHADER]), gl.getProgramInfoLog(p)); return null; }
    p.u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); p.u[a.name.replace("[0]", "")] = gl.getUniformLocation(p, a.name); }
  }
  const [pSolid, pGlass, pDepth, pBack, pFall, pDown, pBlur, pOut] = list;
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const empty = gl.createVertexArray();

  /* ---- meshes */
  const mesh = (v, ix, mode) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
    return { vao, n: ix.length, mode };
  };
  // one block for panels, pills, discs, balls and cones: size, corner and edge come as uniforms
  const block = (() => {
    const v = [], ix = [], out = [], K = 12, B = 8;
    for (let c = 0; c < 4; c++) { const s = [[1, 1], [-1, 1], [-1, -1], [1, -1]][c]; for (let i = 0; i <= K; i++) { const a = (c + i / K) * PI / 2; out.push([...s, cos(a), sin(a)]); } }
    const n = out.length, rings = []; for (const z of [-1, 1]) for (let i = 0; i <= B; i++) { const f = (z < 0 ? i : B - i) / B * PI / 2; rings.push([sin(f), z, cos(f)]); }
    for (const r of rings) for (const o of out) v.push(...o, ...r);
    rings.forEach((_, j) => { if (j < rings.length - 1) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; ix.push(a, b, a + n, b, b + n, a + n); } });
    const c0 = v.length / 7; v.push(0, 0, 0, 0, 0, -1, 1, 0, 0, 0, 0, 0, 1, 1); const top = (rings.length - 1) * n;
    for (let i = 0; i < n; i++) ix.push(c0, (i + 1) % n, i, c0 + 1, top + i, top + (i + 1) % n);
    return mesh(v, ix, 0);
  })();
  const torus = (() => {
    const v = [], ix = [], A = 96, B = 14;
    for (let i = 0; i <= A; i++) for (let j = 0; j < B; j++) { const a = i / A * TAU, b = j / B * TAU; v.push(cos(a), sin(a), i / A, 0, cos(b), sin(b), 0); }
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = i * B + j, b = i * B + (j + 1) % B; ix.push(a, a + B, b, b, a + B, b + B); }
    return mesh(v, ix, 1);
  })();
  const made = {};
  const shape = (name) => made[name] ||= (() => {
    const [d, dep, bev] = SHAPES[name], N = 132, P = svgPath(d, N).map(([x, y]) => [x / 50, y / 50]); let area = 0;
    P.forEach((p, i) => { const q = P[(i + 1) % N]; area += p[0] * q[1] - q[0] * p[1]; }); if (area < 0) P.reverse();
    const nor = P.map((_, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    const v = [], ix = [], h = dep / 100, b = bev / 50, S = 5, rings = [];
    for (const z of [-1, 1]) for (let i = 0; i <= S; i++) { const f = (z < 0 ? i : S - i) / S * PI / 2; rings.push([sin(f), z, cos(f)]); }
    for (const [s, z, c] of rings) P.forEach((p, i) => v.push(p[0] - nor[i][0] * b * (1 - s), p[1] - nor[i][1] * b * (1 - s), z * (h - b + b * c), 0, nor[i][0] * s, nor[i][1] * s, z * c));
    rings.forEach((_, j) => { if (j < rings.length - 1) for (let i = 0; i < N; i++) { const a = j * N + i, q = j * N + (i + 1) % N; ix.push(a, q, a + N, q, q + N, a + N); } });
    const t = ears(P), top = (rings.length - 1) * N; for (let i = 0; i < t.length; i += 3) ix.push(top + t[i], top + t[i + 1], top + t[i + 2], t[i], t[i + 2], t[i + 1]);
    return mesh(v, ix, 2);
  })();
  // a round line along a curve; `cut` shows it up to a point (0..1)
  const tube = (key, f, rad) => made[key] ||= (() => {
    const A = 110, B = 12, v = [], ix = []; const P = Array.from({ length: A + 1 }, (_, i) => f(i / A));
    P.forEach((p, i) => {
      const a = P[max(0, i - 1)], b = P[min(A, i + 1)]; let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = 1 / (hypot(...t) || 1); t = t.map((x) => x * l);
      let s = [t[1], -t[0], 0]; l = 1 / (hypot(...s) || 1); s = s.map((x) => x * l); const u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]], r = typeof rad === "function" ? rad(i / A) : rad;
      for (let j = 0; j < B; j++) { const g = j / B * TAU, n = [0, 1, 2].map((k) => s[k] * cos(g) + u[k] * sin(g)); v.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, i / A, ...n); }
    });
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = i * B + j, b = i * B + (j + 1) % B; ix.push(a, b, a + B, b, b + B, a + B); }
    return mesh(v, ix, 2);
  })();

  /* ---- pictures */
  const tex = (f = gl.LINEAR) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of ["MIN", "MAG"]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k + "_FILTER"], f); for (const k of ["S", "T"]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_WRAP_" + k], gl.CLAMP_TO_EDGE); return t; };
  const fill = (t, im, w, h) => {
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return { t, w, h, x: 0, y: 0, rw: 1, rh: 1 };
  };
  const pics = {}, waits = {}, decals = {};
  const load = (name) => waits[name] ||= fetch(new URL(FILES[name], BASE)).then((r) => { if (!r.ok) throw 0; return r.blob(); }).then((b) => createImageBitmap(b)).then((im) => { pics[name] = fill(tex(), im, im.width, im.height); im.close?.(); }).catch(() => { delete waits[name]; });
  const pic = (name) => pics[name] || null;
  const print = (i) => { const p = pics.designs; return p && { ...p, x: (i % 4) / 4, y: floor(i / 4) / 2, rw: 0.25, rh: 0.5 }; }; // one design of the 4 x 2 sheet
  // something drawn with canvas 2D (text, lines); drawn again only when `state` changes
  const decal = (key, w, h, fn, state = 0) => {
    const d = decals[key] ||= { t: tex(), c: Object.assign(document.createElement("canvas"), { width: w, height: h }) };
    if (d.state !== state) { const g = d.c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); fn(g, w, h); d.state = state; Object.assign(d, fill(d.t, d.c, w, h)); }
    return d;
  };

  /* ---- render targets, kept for the last few sizes */
  const SH = 1024, shT = tex(gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SH, SH, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  const lightVP = mul(new Float32Array([1 / 9, 0, 0, 0, 0, 1 / 9, 0, 0, 0, 0, -2 / 30, 0, 0, 0, -1, 1]), look(LV.map((v) => v * 15), [0, 0, 0]));
  const sets = new Map(), samples = min(4, gl.getParameter(gl.MAX_SAMPLES));
  const target = (w, h) => { const t = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
  const size = (w, h) => {
    const key = w + "x" + h; let T = sets.get(key);
    if (T) { sets.delete(key); sets.set(key, T); return T; }
    if (sets.size > 2) { const [k, o] = sets.entries().next().value; [o.s, o.a, o.b, o.c, o.d].forEach((x) => { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }); gl.deleteFramebuffer(o.m); o.r.forEach((r) => gl.deleteRenderbuffer(r)); sets.delete(k); }
    const m = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, m);
    const rb = (f, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r; };
    const r = [rb(gl.RGBA8, gl.COLOR_ATTACHMENT0), rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT)], q = (k) => [max(1, w >> k), max(1, h >> k)];
    T = { m, r, w, h, s: target(w, h), a: target(...q(2)), b: target(...q(2)), c: target(...q(4)), d: target(...q(4)) }; sets.set(key, T); return T;
  };
  const quad = (p, dst, w, h, src, set) => { gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, w, h); if (src) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(p.u.uT, 0); } gl.uniform2f(p.u.uPx, 1 / w, 1 / h); set?.(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const soften = (T, glow) => { // the picture so far: sharp (s), soft (a), very soft (c)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.m); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.s.f); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(empty);
    const dir = (x, y) => (u) => gl.uniform2f(u.uDir, x, y), blur = (a, b, k) => { quad(pBlur, b.f, b.w, b.h, a.t, dir(k, 0)); quad(pBlur, a.f, a.w, a.h, b.t, dir(0, k)); };
    quad(pDown, T.a.f, T.a.w, T.a.h, T.s.t, (u) => gl.uniform1f(u.uK, glow ? 0.86 : 0)); blur(T.a, T.b, 1); if (glow) return blur(T.a, T.b, 2.1);
    quad(pDown, T.c.f, T.c.w, T.c.h, T.a.t, (u) => gl.uniform1f(u.uK, 0)); blur(T.c, T.d, 1); blur(T.a, T.b, 1.3);
  };

  /* ---- the list of things in one frame */
  let top = ID, items = [], falls = [];
  const cover = (p, A) => { if (!p) return [0, 0, 1, 1]; const a = (p.w * p.rw) / (p.h * p.rh), sx = a > A ? A / a : 1, sy = a > A ? 1 : a / A; return [p.x + p.rw * (1 - sx) / 2, p.y + p.rh * (1 - sy) * (p.top ? 0 : 0.5), p.rw * sx, p.rh * sy]; };
  const add = (m, at, o, sz, k) => {
    const M = mul(top, trs(at, o.rot, o.s ?? 1)); if ((o.s ?? 1) < 0.004 || (o.a ?? 1) < 0.004) return;
    items.push({ m, M, sz, k, o, uv: cover(o.pic, sz[0] / sz[1]), uv2: cover(o.pic2, sz[0] / sz[1]) });
    if (o.fall !== false && m === block && sz[0] * sz[1] * (o.s ?? 1) > 0.5) {
      const zw = -4.2, ray = (p) => { const d = (p[2] - zw) / LV[2]; return [p[0] - LV[0] * d, p[1] - LV[1] * d, zw]; }, c = point(M, [0, 0, 0]), q = ray(c), x = ray(point(M, [sz[0] / 2, 0, 0])), y = ray(point(M, [0, sz[1] / 2, 0])), s = o.s ?? 1;
      falls.push({ o: q, x: x.map((v, i) => v - q[i]), y: y.map((v, i) => v - q[i]), q: [sz[0] / 2 * s, sz[1] / 2 * s, min(sz[3], sz[0] / 2, sz[1] / 2) * s, 0.5 + (c[2] - zw) * 0.14], a: 0.3 * (o.a ?? 1) * (o.glass ? 0.6 : 1) });
    }
  };
  const S = {
    px: 0, py: 0, pic, print, decal,
    group(at, rot, s, fn) { const k = top; top = mul(top, trs(at, rot, s)); fn(); top = k; },
    where: (at) => point(top, at),
    block(at, [w, h, d], o = {}) { add(block, at, o, [w, h, d, o.r ?? 0.3], [o.edge ?? 0.06, o.taper ?? 0, 0]); },
    glass(at, sz, o = {}) { S.block(at, sz, { r: 0.45, edge: 0.1, ...o, glass: true }); },
    ball(at, r, o = {}) { add(block, at, { fall: r > 0.5, ...o }, [r * 2, r * 2, r * 2, r], [r, 0, 0]); },
    ring(at, R, r, o = {}) { add(torus, at, o, [R, r, 1, 1], [0, 0, 1]); },
    sign(name, at, s, o = {}) { add(shape(name), at, { ...o, s }, [1, 1, 1, 1], [0, 0, 2]); },
    line(key, f, r, o = {}) { add(tube(key, f, r), [0, 0, 0], o, [1, 1, 1, 1], [0, 0, 2]); },
  };

  const col = {}, rgb = (c) => (Array.isArray(c) ? c : col[c] ||= hex(c));
  const bindPic = (u, unit, loc, p) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, p?.t || blank); gl.uniform1i(loc, unit); };
  const blank = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([120, 150, 146, 255]));
  const put = (p, it) => {
    const u = p.u, o = it.o; gl.uniformMatrix4fv(u.uM, false, it.M); gl.uniform4fv(u.uSize, it.sz); gl.uniform3fv(u.uK, it.k); gl.uniform1f(u.uCut, o.cut ?? 2);
    if (p !== pDepth) {
      const kind = o.decal ? 2 : o.pic !== undefined ? 1 : 0, a = o.decal || o.pic; gl.uniform4fv(u.uUV, o.decal ? [0, 0, 1, 1] : it.uv); if (kind) bindPic(u, 0, u.uT, a);
      if (p === pGlass) { gl.uniform4f(u.uCol, ...rgb(o.tint || C.white), o.fill ?? 0.1); gl.uniform4f(u.uFx, kind, o.frost ?? 0.6, o.a ?? 1, o.bend ?? 0.07); }
      else { gl.uniform4f(u.uCol, ...rgb(o.col || C.white), o.gloss ?? 1); gl.uniform4f(u.uFx, kind, o.pic2 ? o.mix || 0 : 0, o.wipe ?? 1, o.glow || 0); gl.uniform4f(u.uW, o.dim || 0, 0, 0, 0); if (o.pic2) { bindPic(u, 1, u.uT2, o.pic2); gl.uniform4fv(u.uUV2, it.uv2); } }
    }
    gl.bindVertexArray(it.m.vao); gl.drawElements(gl.TRIANGLES, it.m.n, gl.UNSIGNED_SHORT, 0);
  };

  const draw = (name, t, w, h, v = {}) => {
    const sc = SCENES[name]; if (!sc || gl.isContextLost() || w < 2 || h < 2) return false;
    if (canvas.width < w || canvas.height < h) { canvas.width = max(canvas.width, w); canvas.height = max(canvas.height, h); }
    const T = size(w, h), m = min(w, h), X = (w / m) * 5, Y = (h / m) * 5, z = v.zoom || 1; t = ((t % sc.len) + sc.len) % sc.len;
    S.px = v.px || 0; S.py = v.py || 0; top = ID; items = []; falls = []; sc.draw(S, t, (v.X ?? X) / z, (v.Y ?? Y) / z, sc.len); const lk = sc.look?.(t) || sc;

    const D = 24, a = v.clock !== undefined ? v.clock * 0.3 : TAU * t / sc.len, yaw = 0.1 * sin(a) + S.px * 0.16, pit = 0.07 + 0.035 * cos(a) + S.py * 0.09, eye = [sin(yaw) * cos(pit) * D, sin(pit) * D, cos(yaw) * cos(pit) * D];
    const fy = (D / 5) * (m / h) * z, view = look(eye, [0, 0, 0]), vp = mul(new Float32Array([fy * h / w, 0, 0, 0, 0, fy, 0, 0, -(v.cx || 0), -(v.cy || 0), -(50 + 8) / 42, -1, 0, 0, (-2 * 50 * 8) / 42, 0]), view);

    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    // shadows
    gl.useProgram(pDepth); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SH, SH); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); gl.uniformMatrix4fv(pDepth.u.uVP, false, lightVP); for (const it of items) if (!it.o.glass && !it.o.glow) put(pDepth, it); gl.disable(gl.POLYGON_OFFSET_FILL);
    // background, and the soft shadows on it
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty);
    const bl = lk.light.flatMap(([x, y, r, k], i) => [x * X / 5 + 0.7 * sin(a + i * 1.7), y * Y / 5 + 0.6 * cos(a + i * 2.1), r * max(X, Y) / 5, k]);
    quad(pBack, T.m, w, h, null, (u) => { gl.uniform2f(u.uUnit, X * 2, Y * 2); gl.uniform3fv(u.uC0, rgb(lk.bg[0])); gl.uniform3fv(u.uC1, rgb(lk.bg[1])); gl.uniform4fv(u.uBl, bl); gl.uniform3fv(u.uBc, lk.light.flatMap((l) => rgb(l[4]))); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.m); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pFall); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniformMatrix4fv(pFall.u.uVP, false, vp);
    for (const f of falls) { gl.uniform3fv(pFall.u.uO, f.o); gl.uniform3fv(pFall.u.uX, f.x); gl.uniform3fv(pFall.u.uY, f.y); gl.uniform4fv(pFall.u.uQ, f.q); gl.uniform1f(pFall.u.uA, f.a * (sc.fall ?? 1)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND);
    // solid things
    const start = (p) => { gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, T.m); gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.uniformMatrix4fv(p.u.uVP, false, vp); gl.uniform3fv(p.u.uEye, eye); };
    const solid = items.filter((i) => !i.o.glass), clear = items.filter((i) => i.o.glass), depth = (i) => -(eye[0] * i.M[12] + eye[1] * i.M[13] + eye[2] * i.M[14]);
    const layers = [...new Set(items.map((i) => i.o.layer || 0))].sort((x, y) => x - y);
    for (const L of layers) {
      const a1 = clear.filter((i) => (i.o.layer || 0) === L).sort((x, y) => depth(y) - depth(x)), b1 = solid.filter((i) => (i.o.layer || 0) === L);
      if (b1.length) { start(pSolid); gl.uniformMatrix4fv(pSolid.u.uL, false, lightVP); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, shT); gl.uniform1i(pSolid.u.uSh, 4); gl.uniform1i(pSolid.u.uT, 0); gl.uniform1i(pSolid.u.uT2, 1); b1.forEach((i) => put(pSolid, i)); }
      if (a1.length) {
        soften(T); start(pGlass); const u = pGlass.u; gl.uniform2f(u.uPx, 1 / w, 1 / h); gl.uniformMatrix4fv(u.uView, false, view);
        [[1, u.uS, T.s], [2, u.uB1, T.a], [3, u.uB2, T.c]].forEach(([n, l, x]) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1i(l, n); }); gl.uniform1i(u.uT, 0);
        a1.forEach((i) => put(pGlass, i));
      }
    }
    soften(T, true);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.a.t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, canvas.height - h, w, h); gl.useProgram(pOut); gl.viewport(0, canvas.height - h, w, h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.s.t); gl.uniform1i(pOut.u.uT, 0); gl.uniform1i(pOut.u.uG, 1); gl.uniform1f(pOut.u.uTm, t); gl.uniform2f(pOut.u.uPx, 1 / w, 1 / h); gl.uniform1f(pOut.u.uTop, canvas.height - h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    return true;
  };
  const ready = (name) => Promise.all([...SCENES[name].pics.map(load), document.fonts?.load("800 expanded 60px Archivo"), document.fonts?.load('600 30px "Instrument Sans"')]).catch(() => {});
  return { canvas, gl, draw, ready };
}

/* ---------------------------------------------------------------- drawing on panels */
const pill = (g, x, y, w, h, r, c) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, min(r, w / 2, h / 2)) : g.rect(x, y, w, h); g.fillStyle = c; g.fill(); };
const word = (g, s, x, y, px, c, { ui, align = "left", w } = {}) => { g.font = ui ? `${w || 600} ${px}px "Instrument Sans", system-ui, sans-serif` : `${w || 800} expanded ${px}px Archivo, system-ui, sans-serif`; if ("letterSpacing" in g) g.letterSpacing = ui ? "0px" : `${-px * 0.045}px`; g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = c; g.fillText(s, x, y); };

/* ---------------------------------------------------------------- the six scenes */
const FOUR = ["supra", "cabo", "pizza", "ferrari"];
const SCENES = {
  /* ---- laptop and phone with an editing timeline */
  video: {
    len: 20, still: 13.4, bg: ["#15857d", "#04282a"], light: [[-3.4, 3.2, 3.4, 0.75, "#2fe0c8"], [3.8, -3.4, 3.2, 0.5, "#f0a428"], [3.2, 3.8, 2.6, 0.45, "#1c8fc0"], [-3.6, -3.6, 3, 0.5, "#03191b"]], pics: FOUR,
    draw(S, t, X, Y) {
      const f = min(X / 5, 1.42), by = -3.35 - (Y - 5) * 0.8, up = (Y - 5) * 0.25;
      const on = (i) => E(t, 1.6 + i * 0.45, 4.4 + i * 0.45) * (1 - E(t, 16.4 + i * 0.3, 19.4 + i * 0.2));
      const w = [1.95, 1.6, 2.2, 1.85].map((v) => v * f), W = w.reduce((a, b) => a + b, 0) + 0.36; let x0 = -W / 2; const xs = w.map((v) => { const c = x0 + v / 2; x0 += v + 0.12; return c; });
      const run = clamp((t - 5.2) / 9.6), p = mix(run, E(run, 0, 1), 0.35), hx = mix(-W / 2, W / 2, p), live = stay(t, 4.2, 5.6, 15, 16.6);
      let now = 0; xs.forEach((x, i) => { if (hx > x - w[i] / 2) now = i; }); const into = now ? clamp((hx - (xs[now] - w[now] / 2)) / 0.5) : 1;
      const grade = E(t, 7, 11), back = E(t, 17, 18.6), out = stay(t, 10.4, 13, 15.2, 17.6);
      // the finished edit
      S.group([0, 1.35 + up, -0.5], [-0.03, 0.14 * sin(t / 20 * TAU + 0.6), 0], 1, () => {
        S.glass([0, 0, 0], [3.95, 6.55, 0.34], { r: 0.62, edge: 0.14, tint: C.white, fill: 0.16 });
        S.block([0, 0, 0.2], [3.45, 6.05, 0.14], { r: 0.42, col: C.ink, pic: S.pic(FOUR[max(0, back > 0.5 ? 0 : now - 1)]), pic2: S.pic(FOUR[back > 0.5 ? 0 : now]), mix: back > 0.5 ? 1 : E(into, 0, 1), wipe: back > 0 ? grade * (1 - back) : grade });
      });
      // the other two sizes slide out from behind
      S.block([mix(0, -3.55 * f, out), mix(1.6, 2.35, out) + up, -2], [2.5, 2.5, 0.16], { s: mix(0.7, 1, out), rot: [0, 0.34 * out, 0], r: 0.4, col: "#e9f4f1", pic: S.pic("cabo") });
      S.block([mix(0, 3.5 * f, out), mix(1.2, -0.05, out) + up, -1.7], [3.3, 1.95, 0.16], { s: mix(0.7, 1, out), rot: [0, -0.34 * out, 0], r: 0.36, col: "#e9f4f1", pic: S.pic("supra") });
      // timeline
      const bend = [-0.6, 0.05 * sin(t / 20 * TAU), 0];
      S.group([0, by, 1.7], bend, 1, () => {
        S.glass([0, 0, 0], [W + 0.9, 2.95, 0.3], { r: 0.42, edge: 0.12, tint: "#0a3a3b", fill: 0.4, decal: S.decal("ruler", 1280, 440, (g, a, b) => { for (let i = 0; i <= 48; i++) pill(g, 66 + i * (a - 132) / 48, 26, 3, i % 6 ? 12 : 26, 1, "rgba(255,255,255,.5)"); for (const y of [96, 300]) pill(g, 60, y, a - 120, 2, 1, "rgba(255,255,255,.14)"); }) });
        xs.forEach((x, i) => { const a = stay(t, 4.6 + i * 0.5, 6 + i * 0.5, 15.2 + i * 0.2, 16.6 + i * 0.2); S.block([x - w[i] * 0.12, 0.9, 0.26], [w[i] * 0.66, 0.26, 0.14], { s: a, r: 0.1, edge: 0.05, col: C.gold }); });
        const n = 40; for (let i = 0; i < n; i++) { const x = mix(-W / 2 + 0.1, W / 2 - 0.1, i / (n - 1)), h = (0.16 + 0.62 * abs(sin(i * 0.9) * cos(i * 0.23 + 1))) * (0.82 + 0.18 * sin(t * 1.6 + i)) * stay(t, 3.6 + i * 0.03, 5 + i * 0.03, 15.6, 17); S.block([x, -0.95, 0.24], [0.085, max(0.03, h), 0.1], { r: 0.045, edge: 0.04, col: x < hx ? C.teal : "#4b8f8b", glow: x < hx ? 0.45 : 0, fall: false }); }
        S.block([hx, 0, 0.4], [0.07, 2.85 * live, 0.3], { s: live ? 1 : 0, r: 0.03, edge: 0.02, col: C.white, glow: 0.9, fall: false }); S.block([hx, 1.45, 0.4], [0.34, 0.34, 0.3], { s: live, r: 0.1, edge: 0.06, col: C.gold });
      });
      // clips: loose in the air, then on the timeline
      const M = trs([0, by, 1.7], bend), spot = [[-3.5 * f, 3.5 + up, 0.6], [3.45 * f, 3.1 + up, 1.1], [-3.3 * f, -0.45, 2], [3.35 * f, -0.75, 1.5]];
      FOUR.forEach((n, i) => {
        const k = on(i), a = TAU * (t / 20 + i * 0.25), q = mix3([spot[i][0], spot[i][1] + 0.16 * sin(a * 2), spot[i][2]], point(M, [xs[i], 0.12, 0.3]), k); q[2] += 1.5 * sin(k * PI); q[1] += 0.5 * sin(k * PI);
        S.block(q, [mix(1.9, w[i], k), mix(2.4, 1.05, k), mix(0.16, 0.26, k)], { rot: [mix(0.08 * sin(a), bend[0], k), mix((i % 2 ? -0.42 : 0.42) + 0.12 * sin(a), bend[1], k), mix([0.12, -0.1, -0.09, 0.11][i], 0, k)], r: mix(0.3, 0.14, k), col: "#e9f4f1", pic: S.pic(n), wipe: grade * (1 - back) });
      });
      // play
      S.group([-3.45 * f, -0.75 + up, 2.2], [0.1 * sin(t / 10 * TAU), 0.5 * sin(t / 20 * TAU), 0], 0.94 * stay(t, 5, 7, 14.6, 16.4), () => { S.glass([0, 0, 0], [2, 2, 0.5], { r: 1, edge: 0.22, frost: 0.35, bend: 0.1, layer: 1 }); S.sign("play", [0.04, 0, 0.42], 0.52, { col: C.white, layer: 1 }); });
      // color dials
      S.group([3.3 * f, 3.65 + up, 1], [0.06, -0.3, 0.02], stay(t, 6, 8, 10.2, 12), () => {
        S.glass([0, 0, 0], [3, 1.25, 0.24], { r: 0.42, layer: 1 }); [C.teal, C.gold, C.orange].forEach((c, i) => { const a = -2.2 + 3.6 * E(t, 7 + i * 0.4, 10.4) + i; S.ring([-0.92 + i * 0.92, 0, 0.18], 0.3, 0.055, { col: C.white, layer: 1 }); S.ball([-0.92 + i * 0.92 + 0.3 * cos(a), 0.3 * sin(a), 0.24], 0.12, { col: c, layer: 1 }); });
      });
    },
  },

  /* ---- growing bars with an arrow */
  marketing: {
    len: 22, still: 12, bg: ["#1f93c6", "#052a44"], light: [[-3.6, 3.4, 3.6, 0.7, "#49c9ee"], [3.6, -3, 3.4, 0.5, "#11a59b"], [3.6, 4, 2.6, 0.35, "#f2b43a"], [-3.4, -4, 3.2, 0.5, "#031c30"]], pics: ["pizza", "site"],
    draw(S, t, X, Y) {
      const f = min(X / 5, 1.35), y0 = -2.5 - (Y - 5) * 0.3, rest = 1 - E(t, 18.4, 21.6);
      S.group([0, y0, 0], [0.2, -0.42 + 0.16 * sin(t / 22 * TAU), 0], 1, () => {
        S.glass([0, -0.3, 0], [6.5, 0.5, 3.1], { r: 0.25, edge: 0.16, frost: 0.5, fill: 0.14 });
        [1.3, 1.85, 2.6, 3.4, 4.6].forEach((h, i) => { const g = mix(0.34, 1, E(t, 2 + i * 0.75, 6 + i * 0.75) * rest), b = h * g; S.block([-2.36 + i * 1.18, b / 2, 0], [0.86, b, 1.15], { r: 0.16, edge: 0.1, col: ["#8ff0e2", "#54dfcd", "#2ec4b6", "#1a9c9c", C.gold][i] }); });
        // the arrow over the bars
        const c = (u) => { const x = mix(-2.75, 2.6, u); return [x, 2.15 + 3.6 * pow(u, 1.7) + 0.34 * sin(u * 9), 0.75]; }, p = E(t, 5, 10.5) * (1 - E(t, 17.6, 19.6)), q = c(p), d = c(min(1, p + 0.02)), e = c(max(0, p - 0.02));
        S.line("mk-arrow", c, 0.1, { cut: p, col: C.white }); S.sign("head", q, 0.5 * E(p, 0.03, 0.2), { col: C.white, rot: [0, 0, Math.atan2(d[1] - e[1], d[0] - e[0]) - PI / 2] });
      });
      // four channels on one ring
      const R = 3.95 * f, tilt = 0.3, cy = -0.3;
      S.group([0, cy, 0], [tilt, 0, 0], 1, () => {
        S.ring([0, 0, 0], R, 0.028, { rot: [PI / 2, 0, 0], col: C.white, glow: 0.5 });
        for (let i = 0; i < 6; i++) { const a = -TAU * (t / 22) * 2 + i * TAU / 6; S.ball([R * cos(a), 0, R * sin(a)], 0.085, { col: i % 2 ? C.gold : C.teal, glow: 0.6, fall: false }); }
      });
      for (let i = 0; i < 4; i++) {
        const a = TAU * (t / 22 + i / 4) + 0.6, at = [R * cos(a), cy - R * sin(a) * sin(tilt), R * sin(a) * cos(tilt) + 0.3], s = mix(0.78, 1.04, sin(a) * 0.5 + 0.5), L = sin(a) > 0 ? 2 : 0;
        S.group(at, [0, 0.5 * cos(a), 0.04 * sin(a * 2)], s, () => {
          S.glass([0, 0, 0], [2.05, 2.05, 0.32], { r: 0.56, edge: 0.13, layer: L, fill: 0.16 });
          const o = { layer: L };
          if (i === 0) { S.ring([-0.14, 0.14, 0.36], 0.4, 0.1, { col: C.white, ...o }); S.block([0.36, -0.36, 0.36], [0.2, 0.66, 0.2], { rot: [0, 0, PI / 4], r: 0.1, edge: 0.09, col: C.gold, ...o }); }
          if (i === 1) S.block([0, 0, 0.28], [1.5, 1.5, 0.14], { r: 0.34, col: C.white, pic: S.pic("pizza"), ...o });
          if (i === 2) S.block([0, 0, 0.32], [1.42, 1, 0.2], { r: 0.16, col: C.white, decal: S.decal("mail", 284, 200, (g) => { g.strokeStyle = "#1c86ba"; g.lineWidth = 15; g.lineJoin = g.lineCap = "round"; g.beginPath(); g.moveTo(26, 36); g.lineTo(142, 118); g.lineTo(258, 36); g.stroke(); }), ...o });
          if (i === 3) S.block([0, 0, 0.28], [1.56, 1.3, 0.14], { r: 0.2, col: C.white, pic: S.pic("site") && { ...S.pic("site"), top: 1 }, ...o });
        });
      }
      // the search that starts it all
      const q = "best pizza near me", n = floor(clamp((t - 1.4) / 4.4) * q.length), k = stay(t, 0.4, 2, 18, 20);
      S.group([0, 3.95 + (Y - 5) * 0.62, 1], [-0.06, 0.08 * sin(t / 11 * TAU), 0], mix(0.86, 1, k), () => {
        const sh = `${n}${t < 7 && floor(t * 1.4) % 2}`;
        S.glass([0, 0, 0], [6, 1.15, 0.34], { r: 0.57, edge: 0.15, fill: 0.72, frost: 0.8, layer: 1, a: mix(0.0, 1, k), decal: S.decal("search", 1200, 230, (g, w, h) => { word(g, q.slice(0, n), 76, h / 2 + 4, 78, "#0d2a38", { ui: true }); const x = g.measureText(q.slice(0, n)).width; if (sh.endsWith("true") || sh.endsWith("1")) pill(g, 84 + x, 66, 5, 98, 2, "#1c86ba"); }, sh) });
        const o = { layer: 1, fall: false }; S.block([2.42, 0, 0.24], [0.86, 0.86, 0.24], { s: k, r: 0.43, edge: 0.08, col: C.gold, ...o }); S.ring([2.38, 0.05, 0.4], 0.14, 0.04, { s: k, col: C.white, ...o }); S.block([2.54, -0.11, 0.4], [0.07, 0.24, 0.08], { s: k, rot: [0, 0, PI / 4], r: 0.035, edge: 0.03, col: C.white, ...o });
      });
    },
  },

  /* ---- tablet, pen and colored blocks */
  design: {
    len: 20, still: 8, bg: ["#ffd45a", "#ef8a12"], light: [[-3.6, 3.6, 3.4, 0.6, "#fff0b8"], [3.8, -3.4, 3.2, 0.5, "#e65a10"], [3.4, 3.6, 2.6, 0.4, "#ffb02e"], [-3.8, -3.6, 2.8, 0.35, "#f08a1c"]], pics: ["designs"], fall: 0.75,
    draw(S, t, X, Y, L) {
      const f = min(X / 5, 1.34), up = 0.95 + (Y - 5) * 0.3, N = 4, ids = [0, 2, 4, 5];
      // prints: the front one swings round to the back
      ids.forEach((id, i) => {
        const u = ((t / L) * N + i) % N, k = floor(u), e = E(u - k, 0.3, 1), lift = k === N - 1 ? sin(e * PI) : 0, d = k === N - 1 ? mix(0, N - 1, e) : N - 1 - k - e;
        const out = lift * 3.9 * f;
        S.block([0.15 - d * 0.42 + out, up + d * 0.44, 0.9 - d * 1.15 + lift * 0.5], [6.2, 4.65, 0.16], { rot: [0.02, -0.3 - 0.5 * lift, 0.015 * d], r: 0.34, col: C.white, pic: S.print(id), s: 1 - d * 0.03 });
      });
      // swatches
      const open = mix(0.55, 1, 0.5 - 0.5 * cos(t / L * TAU * 2));
      S.group([-2.05 * f, -4.35 - (Y - 5) * 0.7, 1.5], [-0.22, 0.2, 0.08], 0.9, () => ["#096b6d", C.teal, C.cyan, C.gold, C.orange, "#e6501e"].forEach((c, i) => {
        const a = (0.92 - i * 0.37) * open; S.group([0, 0, i * 0.13], [0, 0, a], 1, () => { S.block([0, 1.72, 0], [1.12, 3.75, 0.1], { r: 0.2, edge: 0.04, col: C.white }); S.block([0, 2.02, 0.05], [0.98, 2.9, 0.06], { r: 0.14, edge: 0.02, col: c, fall: false }); });
      }));
      // glass and color
      S.ball([2.95 * f, 3.15 + (Y - 5) * 0.75 + 0.18 * sin(t / L * TAU * 2), 1.9], 1.05, { glass: true, frost: 0, fill: 0.03, bend: 0.34, layer: 1 });
      S.ring([-3.35 * f, 3.65 + (Y - 5) * 0.75, 0.9], 0.6, 0.26, { rot: [0.7 + t / L * TAU, 0.5 + t / L * TAU, 0], col: "#ea5a1e" });
      S.block([3.6 * f, -0.7, 2.3], [1.05, 1.05, 1.05], { rot: [0.55 + 0.4 * sin(t / L * TAU), 0.7 + t / L * TAU, 0.2], r: 0.24, edge: 0.2, col: C.teal });
      // the pen draws on glass
      S.group([1.66 * f, -3.1 - (Y - 5) * 0.65, 2.3], [-0.24, -0.16, 0], 0.96, () => {
        S.glass([0, 0, 0], [5.4, 2.75, 0.3], { r: 0.5, edge: 0.14, fill: 0.2, layer: 1, decal: S.decal("grid", 864, 440, (g, w, h) => { g.fillStyle = "rgba(40,20,0,.2)"; for (let x = 54; x < w; x += 54) for (let y = 55; y < h; y += 55) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); } }) });
        const c = (u) => [mix(-2.15, 1.95, u), 0.72 * sin(u * TAU * 0.98 - 0.4) * (1 - 0.15 * u), 0.3], p = stay(t, 2, 11.5, 15.6, 19.4), q = c(p), o = { layer: 1 };
        S.line("pen", c, 0.07, { cut: p, col: "#0b5a57", ...o });
        [0, 0.29, 0.77, 1].forEach((u) => S.block(c(u), [0.26, 0.26, 0.22], { s: E(p, u - 0.03, u + 0.05), r: 0.05, edge: 0.03, col: C.white, ...o }));
        S.group([q[0], q[1], q[2] + 0.08], [-0.62, 0.5, 0], 1, () => { // pen: tip at 0/0/0, body away from the paper
          S.block([0, 0, 0.42], [0.46, 0.46, 0.84], { r: 0.23, edge: 0.01, taper: 0.94, col: "#1d1408", rot: [PI, 0, 0], fall: false, ...o });
          S.block([0, 0, 2.02], [0.46, 0.46, 2.4], { r: 0.23, edge: 0.04, col: C.white, fall: false, ...o }); S.block([0, 0, 3.3], [0.47, 0.47, 0.24], { r: 0.235, edge: 0.04, col: C.gold, fall: false, ...o }); S.block([0, 0, 3.66], [0.44, 0.44, 0.5], { r: 0.22, edge: 0.14, col: "#ea5a1e", fall: false, ...o });
        });
      });
    },
  },

  /* ---- phone and target */
  ads: {
    len: 20, still: 12, bg: ["#0f3f3d", "#030d0e"], light: [[-3.6, 3.4, 3.4, 0.6, "#12756d"], [3.6, 3, 2.8, 0.55, "#b4520c"], [3.4, -3.8, 3.2, 0.4, "#0b3f52"], [-3.8, -3.8, 3, 0.35, "#5e3d08"]], pics: ["ferrari", "cabo", "pizza"], fall: 1.4,
    draw(S, t, X, Y) {
      const f = min(X / 5, 1.4), win = stay(t, 5, 8, 15.6, 18.8), dn = (Y - 5) * 0.3, hit = E(t, 8.2, 10.4) * (1 - E(t, 16, 17.6));
      const ad = (name, at, rot, s, L, dim, go = 0) => S.group(at, rot, s, () => {
        S.glass([0, 0, 0], [3.35, 6.1, 0.34], { r: 0.56, edge: 0.14, fill: 0.14, layer: L });
        S.block([0, 0, 0.2], [2.98, 5.72, 0.14], { r: 0.4, col: C.white, layer: L, decal: S.decal("ad", 596, 1144, (g) => { g.beginPath(); g.arc(76, 78, 36, 0, 7); g.fillStyle = "#0f8a86"; g.fill(); pill(g, 130, 56, 210, 18, 9, "#22302e"); pill(g, 130, 86, 130, 14, 7, "#b9c4c1"); pill(g, 44, 962, 250, 20, 10, "#22302e"); pill(g, 44, 998, 180, 16, 8, "#b9c4c1"); }) });
        S.block([0, 0.22, 0.3], [2.66, 3.75, 0.1], { r: 0.2, edge: 0.03, col: C.ink, pic: S.pic(name), layer: L, dim, fall: false });
        S.block([0.72, -2.32, 0.32], [1.3, 0.56, 0.16 + 0.14 * go], { r: 0.28, edge: 0.08, col: mixc("#8b9794", C.orange, 1 - dim * 1.6), layer: L, fall: false, decal: S.decal("more", 260, 112, (g, w, h) => word(g, "Learn more", w / 2, h / 2 + 2, 36, "#fff", { ui: true, align: "center", w: 700 })) });
      });
      const sway = 0.05 * sin(t / 10 * TAU);
      ad("cabo", [-3.2 * f - win * 0.25, 0.25 - dn + sway, mix(-0.2, -3, win)], [0, 0.42, 0], mix(0.84, 0.74, win), 0, win * 0.5);
      ad("pizza", [3.2 * f + win * 0.25, 0.05 - dn - sway, mix(-0.2, -3, win)], [0, -0.42, 0], mix(0.84, 0.74, win), 0, win * 0.5);
      ad("ferrari", [0, 0.05 - dn, mix(0, 1.5, win)], [0.02, 0.2 * sin(t / 20 * TAU), 0], mix(0.94, 1.06, win), 1, 0, win);
      // a ring of light closes around the winner
      const show = stay(t, 4.4, 6, 15.4, 17); if (win > 0.01) S.ring([0, 0.05 - dn, 0.6], 4.6 * mix(0.6, 1, win), 0.045, { rot: [0.12, 0.2 * sin(t / 20 * TAU), t / 20 * TAU], cut: win * 0.999, col: C.gold, glow: 0.75, s: show });
      const lens = stay(t, 0.5, 2, 5, 6.6), go = 0.5 * E(t, 1.5, 3.3) + 0.5 * E(t, 3.7, 5.5);
      if (lens > 0) S.group([mix(-3, 3, go) * f, 0.5 - dn + 0.6 * sin(go * PI), 3], [0.05, 0.25 - 0.5 * go, 0], lens, () => { S.glass([0, 0, 0], [2.5, 2.5, 0.5], { r: 1.25, edge: 0.24, frost: 0, fill: 0.02, bend: 0.12, layer: 2 }); S.ring([0, 0, 0.05], 1.3, 0.11, { col: C.gold, layer: 2 }); S.block([1.35, -1.35, 0], [0.3, 1.5, 0.3], { rot: [0, 0, PI / 4], r: 0.15, edge: 0.14, col: C.white, layer: 2, fall: false }); });
      // target and arrow
      const T = [2.75 * f, 3.15 + (Y - 5) * 0.75, 2.5], shake = 0.06 * sin((t - 10.2) * 7) * exp(-max(0, t - 10.2) * 1.6) * (t > 10.2 ? 1 : 0);
      S.group(T, [0.1 + shake, -0.42 + 0.1 * sin(t / 20 * TAU) + shake, 0], mix(0.86, 1, stay(t, 7, 9, 16, 18)), () => {
        [[1.42, C.orange], [1.04, C.white], [0.68, C.orange], [0.32, C.white]].forEach(([r, c], i) => S.block([0, 0, i * 0.09], [r * 2, r * 2, 0.3], { r, edge: 0.07, col: i % 2 ? C.white : "#f07a1c", layer: 2, fall: !i }));
        const z = mix(7.5, 0.5, hit), o = { layer: 2, fall: false }, a = E(t, 7.6, 8.4) * (1 - E(t, 16.4, 17.6));
        S.group([-(z - 0.5) * 0.75, (z - 0.5) * 0.55, z], [-0.5, -0.62, 0], a, () => { S.block([0, 0, 1.2], [0.13, 0.13, 2.3], { r: 0.065, edge: 0.03, col: C.white, ...o }); for (const r of [0, PI / 2]) S.block([0, 0, 2.2], [0.56, 0.05, 0.62], { rot: [0, 0, r + PI / 4], r: 0.025, edge: 0.02, col: C.teal, ...o }); });
        const q = clamp((t - 10.1) / 2.4); if (q > 0 && q < 1) S.ring([0, 0, 0.3], 1.4 + 1.3 * (1 - pow(1 - q, 3)), 0.05 * (1 - q) + 0.002, { col: C.gold, glow: 0.9, layer: 2 });
      });
      // the winner is marked
      const k = stay(t, 10.6, 12.4, 15.4, 17); S.group([-2.05, -2.75 - dn, 2.7], [0.1 * sin(t), mix(-2.4, 0.3, k), 0], k, () => { S.glass([0, 0, 0], [1.9, 1.9, 0.46], { r: 0.95, edge: 0.2, tint: C.teal, fill: 0.42, frost: 0.4, layer: 2 }); S.sign("tick", [0, -0.02, 0.4], 0.56, { col: C.white, layer: 2 }); });
    },
  },

  /* ---- screen with code, and its building blocks */
  web: {
    len: 22, still: 11.4, bg: ["#f4f0e6", "#cfd8d0"], light: [[-3.4, 3.2, 3, 0.75, "#8fe3d6"], [3.8, -3, 3.2, 0.75, "#ffc873"], [3.6, 3.8, 2.6, 0.5, "#9fd3ea"], [-3.8, -3.8, 2.8, 0.5, "#ffffff"]], pics: ["site"], fall: 0.6,
    draw(S, t, X, Y) {
      const f = min(X / 5, 1.3), k = stay(t, 3.2, 8.8, 16.4, 21.6), x = 1 - k, site = S.pic("site"), up = (Y - 5) * 0.2, sc = f * 0.98;
      const zs = (i) => x * [0, 1.25, 2.35, 3.5][i];
      S.group([mix(-0.35, -0.2, k), mix(-0.55, 0.75, k) + up, mix(-1.6, 0, k)], [mix(-0.86, -0.04, k), mix(0.1, 0.26, k) + 0.05 * sin(t / 11 * TAU), mix(0.6, 0, k)], sc * mix(0.92, 1.02, k), () => {
        S.block([0, 0, 0], [7.2, 5.6, 0.26], { r: 0.34, col: C.white, gloss: 0.6, decal: S.decal("chrome", 1008, 784, (g, w) => { pill(g, 0, 0, w, 74, 0, "#10201e"); ["#f0503c", "#f9c22d", "#2ed8c3"].forEach((c, i) => { g.beginPath(); g.arc(46 + i * 38, 38, 11, 0, 7); g.fillStyle = c; g.fill(); }); pill(g, 280, 22, 448, 32, 16, "rgba(255,255,255,.16)"); g.strokeStyle = "rgba(20,50,46,.22)"; g.lineWidth = 3; g.setLineDash([12, 10]); for (const r of [[44, 112, 920, 60], [44, 204, 420, 300], [496, 204, 468, 300], [44, 536, 290, 200], [358, 536, 290, 200], [674, 536, 290, 200]]) { g.beginPath(); g.roundRect ? g.roundRect(...r, 14) : g.rect(...r); g.stroke(); } }) });
        // the finished page, uncovered when the layers meet
        const fin = E(t, 7.2, 9.8) * (1 - E(t, 14.4, 16.6));
        if (fin > 0) S.block([0, -0.26 + 2.54 * (1 - fin), 0.17], [7, 5.08 * fin, 0.08], { r: 0.1, edge: 0.02, col: C.white, pic: site && { ...site, top: 1 }, fall: false });
        const q = { fall: false, gloss: 0.8 }, s = 1 - E(t, 7.4, 9.2) * (1 - E(t, 16, 17.6)), at = (i, p, z, o) => S.block([p[0], p[1], 0.22 + zs(i) - (1 - s) * 0.3], [p[2], p[3], z], { ...q, ...o, s });
        // layer 1: pictures and cards
        at(1, [1.6, 0.28, 3.3, 2.1], 0.18, { r: 0.2, col: "#0f8a86", pic: site && { ...site, x: 0.05, y: 0.3, rw: 0.9, rh: 0.32 } });
        [[-2.25, C.gold], [0, C.orange], [2.25, C.teal]].forEach(([a, c]) => at(1, [a, -1.85, 2.02, 1.36], 0.2, { r: 0.18, col: c }));
        // layer 2: words and the button
        at(2, [0, 1.72, 6.5, 0.46], 0.16, { r: 0.23, col: "#10201e" });
        [[-1.85, 0.95, 2.7, 0.42], [-2.2, 0.4, 2, 0.42]].forEach((p) => at(2, p, 0.18, { r: 0.12, col: "#10201e" })); at(2, [-2.45, -0.4, 1.5, 0.52], 0.3, { r: 0.26, edge: 0.1, col: "#0f8a86" });
        // layer 3: the code, on glass
        const n = floor(11 * (t > 12 ? 1 - E(t, 14.6, 16.6) + clamp((t - 18.4) / 8) : clamp((t + 3.6) / 8)));
        const gx = mix(0.15, 3.15, k), gy = mix(0.35, -2.15, k);
        S.glass([gx, gy, mix(0.5 + zs(3), 1.5, k)], [4.5, 3.1, 0.3], { s: mix(1, 0.72, k), r: 0.4, edge: 0.13, tint: "#062a2b", fill: 0.62, frost: 0.7, layer: 1, decal: S.decal("code", 720, 496, (g) => { const c = ["#7ef0e0", "#ffffff", "#ffc94d", "#8fd0f2", "#ff9d5c"]; for (let i = 0; i <= n; i++) { const y = 46 + i * 38, d = [0, 1, 1, 2, 2, 3, 2, 1, 1, 2, 1, 0][i]; let a = 44 + d * 42; for (let j = 0; j < 3; j++) { const l = 50 + rnd(i * 3 + j) * 150; if (rnd(i + j * 9) > 0.22) pill(g, a, y, l, 15, 7, c[floor(rnd(i * 7 + j * 3) * 5)]); a += l + 18; } } }, n) });
      });
      // the phone version
      const p = stay(t, 9.2, 12, 13.8, 16.2);
      S.group([mix(-7.5 * f, -3.1 * f, p), -1.75 - (Y - 5) * 0.4, 2.2], [0.04, mix(1.1, 0.36, p), 0.02], 1, () => { if (p < 0.01) return; S.block([0, 0, 0], [2.3, 4.7, 0.3], { r: 0.42, edge: 0.12, col: "#10201e", layer: 1 }); S.block([0, 0, 0.14], [2.06, 4.46, 0.1], { r: 0.32, edge: 0.02, col: C.white, layer: 1, fall: false, pic: site && { ...site, x: 0.02, y: 0.1, rw: 0.5, rh: 0.9 } }); });
      // building blocks, like the icon
      [[3.5 * f, 3.6 + (Y - 5) * 0.7, 1.2, 0.92, C.orange, 0], [-3.9 * f, 3.1 + (Y - 5) * 0.7, 0.4, 0.66, C.teal, 2], [3.95 * f, 0.9, 2, 0.5, C.white, 4]].forEach(([a, b, c, s, q, i]) => S.block([a, b + 0.2 * sin(t / 22 * TAU * 2 + i), c], [s, s, s], { rot: [0.6, 0.78 + t / 22 * TAU * (i % 4 ? -1 : 1), 0], r: s * 0.2, edge: s * 0.16, col: q }));
    },
  },

  /* ---- phone, heart and speech bubble */
  social: {
    len: 20, still: 11, bg: ["#ffb03f", "#dd4a12"], light: [[-3.6, 3.4, 3.2, 0.6, "#ffe09a"], [3.8, -3.2, 3.2, 0.5, "#c22e2a"], [3.4, 3.8, 2.8, 0.4, "#ff7a3c"], [-3.8, -3.8, 2.8, 0.4, "#f0641a"]], pics: ["supra", "cabo", "pizza", "ferrari", "skull", "bar", "designs"], fall: 0.8,
    draw(S, t, X, Y) {
      const f = min(X / 5, 1.3), up = (Y - 5) * 0.15, hero = stay(t, 7.4, 10.4, 15, 18.2), sc = min(f, 1.2) * 0.98;
      const M = trs([-0.35 * f, 0.1 + up, mix(-0.6, -1.6, hero)], [-0.08, 0.3 - 0.12 * sin(t / 20 * TAU), -0.02], sc);
      const at = (c, r) => [-2.76 + c * 1.38, 1.5 - r * 1.42, 0.3];
      S.group([M[12], M[13], M[14]], [-0.08, 0.3 - 0.12 * sin(t / 20 * TAU), -0.02], sc, () => {
        S.glass([0, 0, 0], [7.4, 7.3, 0.36], { r: 0.66, edge: 0.16, fill: 0.2, frost: 0.75, decal: S.decal("month", 888, 876, (g) => { word(g, "This month", 62, 78, 66, "#3a1503"); "MTWTF".split("").forEach((s, i) => word(g, s, 113 + i * 165.6, 158, 30, "rgba(58,21,3,.6)", { ui: true, align: "center", w: 700 })); }) });
        for (let i = 0; i < 20; i++) { const [x, y, z] = at(i % 5, floor(i / 5)); S.block([x, y, z - 0.1], [1.22, 1.24, 0.08], { r: 0.22, edge: 0.02, col: "#ffe9cf", gloss: 0.3, fall: false }); }
      });
      const plan = [[0, 0, "supra"], [2, 0, 0], [4, 0, "pizza"], [1, 1, "skull"], [3, 1, "ferrari"], [0, 2, 4], [2, 2, "cabo"], [4, 2, 5], [1, 3, "bar"], [3, 3, 2]];
      plan.forEach(([c, r, n], i) => {
        const k = E(t, 0.1 + i * 0.42, 2.9 + i * 0.42) * (1 - E(t, 17 + (9 - i) * 0.12, 18.9 + (9 - i) * 0.12)), home = point(M, at(c, r)), p = typeof n === "string" ? S.pic(n) : S.print(n);
        if (i === 6) return; if (k < 0.005) return;
        const from = [(c > 2 ? 1 : -1) * (X + 2.4), (r < 2 ? 1 : -1) * (2 + rnd(i) * 3), 3 + rnd(i + 3) * 1.5], q = mix3(from, home, k); q[2] += 1.3 * sin(k * PI);
        S.block(q, [1.22 * sc, 1.24 * sc, 0.2], { rot: [-0.08 * k, mix(c > 2 ? -1.1 : 1.1, 0.3 - 0.12 * sin(t / 20 * TAU), k), mix((rnd(i + 7) - 0.5) * 1.2, -0.02, k)], r: 0.22 * sc, edge: 0.05, col: "#fff4e6", pic: p });
      });
      // one post comes forward
      const k = E(t, 2.6, 5.4) * (1 - E(t, 17.4, 19.3)), a = mix3([X + 2.6, -2.5, 3.5], point(M, at(2, 2)), k), q = mix3(a, [1.15 * f, -0.55 - up, 2.1], hero), r = mix(0.3, -0.16 + 0.12 * sin(t / 10 * TAU), hero);
      S.group(q, [0, r, 0], 1, () => {
        const w = mix(1.22 * sc, 3.5, hero), h = mix(1.24 * sc, 4.35, hero), g = E(hero, 0.1, 0.7);
        if (g > 0) S.glass([0, -0.28 * g, -0.12], [w + 0.5 * g, h + 1.2 * g, 0.34], { r: 0.6, edge: 0.15, fill: 0.34, a: g, layer: 1, decal: S.decal("post", 480, 666, (d) => { d.beginPath(); d.arc(60, 612, 24, 0, 7); d.fillStyle = "#0f8a86"; d.fill(); pill(d, 98, 594, 150, 14, 7, "rgba(50,18,2,.8)"); pill(d, 98, 618, 96, 11, 5, "rgba(50,18,2,.4)"); }) });
        if (k > 0.005) S.block([0, 0.22 * g, 0.14], [w, h, 0.2], { r: mix(0.22, 0.4, hero), edge: 0.05, col: "#fff4e6", pic: S.pic("cabo"), layer: g > 0 ? 1 : 0 });
      });
      // likes and replies
      const big = stay(t, 9.8, 12, 14.8, 16.6), beat = 1 + 0.05 * sin(t * 2.2);
      S.sign("heart", [2.95 * f, 2.15 - up * 0.5, 3.3], 0.98 * big * beat, { rot: [0.06, -0.42 + 0.22 * sin(t / 10 * TAU), 0.12], col: "#f5402f", layer: 1 });
      for (let i = 0; i < 5; i++) { const u = ((t - 10.4 - i * 0.95) / 5.2), v = clamp(u); if (u > 0 && u < 1) S.sign("heart", [2.9 * f + 0.5 * sin(v * 5 + i * 2), 2.6 + v * (Y - 1), 2.6 - i * 0.3], 0.3 * sin(v * PI) * (0.8 + rnd(i) * 0.5), { rot: [0, 0.6 * sin(v * 6 + i), 0.2], col: ["#f5402f", "#ffd9b0", C.gold, "#f5402f", C.white][i], layer: 1 }); }
      const b = stay(t, 10.8, 12.8, 15, 16.8); S.group([-2.5 * f, -3 - up * 2, 3], [0.05, 0.42 + 0.14 * sin(t / 10 * TAU), -0.03], 1.2 * b, () => { S.sign("talk", [0, 0, 0], 1, { col: "#18b3a2", layer: 1 }); [0, 1, 2].forEach((i) => S.ball([-0.5 + i * 0.5, 0.1 + 0.1 * max(0, sin(t * 2.4 - i * 0.8)), 0.3], 0.16, { col: C.white, layer: 1 })); });
    },
  },
};

/* ---- process.html: one step leaves upwards while the next one arrives */
const TALK = (S, at, rot, s, col, dots, t) => S.group(at, rot, s, () => { S.sign("talk", [0, 0, 0], 1, { col }); [0, 1, 2].forEach((i) => S.ball([-0.5 + i * 0.5, 0.1 + 0.12 * max(0, sin(t * 2.6 - i * 0.8)) * dots, 0.3], 0.16, { col: col === C.white ? C.deep : C.white, fall: false })); });
const note = (S, key, text, at, w, rot, s, o = {}) => { if (s > 0.01) S.glass(at, [w, 1.16, 0.34], { r: 0.58, edge: 0.15, s, rot, fill: o.fill ?? 0.8, tint: o.tint || C.white, layer: 1, decal: S.decal(key, round(w * 140), 162, (g, a, b) => word(g, text, a / 2, b / 2 + 4, 60, o.ink || C.ink, { ui: true, align: "center" })) }); };
const STEPS = [
  (S, t, f, Y, c) => { // the call
    TALK(S, [-2.05 * f, 2.35, 0.4], [0.05, 0.42 + 0.08 * sin(c), 0.03], 1.55 * E(t, 0.2, 1.8), C.white, 1, c);
    S.group([2.2 * f, 2.2, 0.9], [0.08, -0.36 + 0.1 * sin(c * 0.8), 0], E(t, 0.6, 2.2), () => { S.glass([0, 0, 0], [3.5, 3.5, 0.5], { r: 1.75, edge: 0.2, fill: 0.2, decal: S.decal("30", 420, 420, (g) => { word(g, "30", 210, 190, 150, "#fff", { align: "center" }); word(g, "minutes", 210, 285, 46, "#fff", { ui: true, align: "center" }); }) }); S.ring([0, 0, 0.1], 1.95, 0.12, { col: C.gold, rot: [0, 0, PI / 2], cut: E(t, 1, 5.4) }); });
    note(S, "goal", "What are your goals?", [-0.6, -1.15, 1.6], 6, [0, 0.14, 0], E(t, 1.5, 2.9));
    note(S, "book", "More bookings.", [1.1 * f, -2.95, 2], 4.7, [0, -0.16, 0], E(t, 2.6, 4), { tint: C.gold, fill: 0.86 });
  },
  (S, t, f, Y, c) => { // the proposal
    S.glass([0.75, 0.25, -1.6], [5.9, 7.8, 0.3], { r: 0.5, rot: [0, -0.14, -0.1], fill: 0.12 });
    S.group([0, 0, 0.2], [-0.05, 0.26 + 0.06 * sin(c), 0.03], 1, () => {
      S.glass([0, 0, 0], [6, 8, 0.36], { r: 0.52, edge: 0.14, fill: 0.78, frost: 0.8, decal: S.decal("offer", 780, 1040, (g) => { word(g, "Proposal", 74, 118, 84, C.ink); ["Scope", "Deliverables", "Timeline", "Price"].forEach((s, i) => { const y = 262 + i * 142; pill(g, 60, y - 54, 660, 110, 30, "rgba(12,60,80,.09)"); word(g, s, 190, y + 4, 46, C.ink, { ui: true }); pill(g, 520, y - 7, 150, 16, 8, "rgba(12,60,80,.25)"); }); pill(g, 74, 946, 330, 4, 2, "rgba(12,60,80,.3)"); }) });
      [0, 1, 2, 3].forEach((i) => S.group([-2.02, 1.98 - i * 1.09, 0.34], [0, mix(-2, 0, E(t, 1.1 + i * 0.6, 2.3 + i * 0.6)), 0], E(t, 1.1 + i * 0.6, 2.1 + i * 0.6), () => { S.block([0, 0, 0], [0.66, 0.66, 0.24], { r: 0.33, edge: 0.08, col: "#12958c", fall: false }); S.sign("tick", [0, -0.01, 0.16], 0.23, { col: C.white }); }));
      S.line("sign", (u) => [mix(-2.3, 0.3, u), -2.95 + 0.42 * sin(u * 15) * (1 - u * 0.7), 0.3], 0.055, { col: "#0e7a9a", cut: E(t, 3.4, 5.4) });
    });
  },
  (S, t, f, Y, c) => { // everything goes into one folder
    S.group([0, -0.7, 0], [0.08, 0.2 + 0.05 * sin(c), 0], 1, () => {
      S.block([0, 0.1, -0.75], [7.6, 5.6, 0.3], { r: 0.5, edge: 0.1, col: "#0b6f6b" }); S.block([-2.3, 2.95, -0.75], [3, 1, 0.3], { r: 0.4, edge: 0.1, col: "#0b6f6b" });
      [["supra", -2.35, 2, 2.6], [0, 0.1, 2.8, 2.1], ["pizza", 2.45, 2, 2.5], ["", -1.1, 1.8, 1.8], ["cabo", 1.3, 2, 2.4]].forEach(([n, x, w, h], i) => { const k = E(t, 0.3 + i * 0.5, 2.9 + i * 0.5), z = -0.45 + i * 0.16; S.block([x * mix(1.5, 1, k), mix(9 + i, 2.5 - (i % 2) * 0.5, k), z + 2.4 * sin(k * PI)], [w, h, 0.14], { rot: [0.5 * (1 - k), (rnd(i) - 0.5) * 2 * (1 - k), mix((rnd(i + 4) - 0.5) * 2, (rnd(i + 2) - 0.5) * 0.3, k)], r: 0.24, edge: 0.04, col: n === "" ? C.orange : C.white, pic: n === "" ? undefined : n === 0 ? S.print(2) : S.pic(n) }); });
      S.glass([0, -0.75, 0.75], [7.9, 4.3, 0.4], { r: 0.6, edge: 0.16, rot: [-0.14, 0, 0], tint: C.teal, fill: 0.3, frost: 0.8, layer: 1, decal: S.decal("folder", 1106, 602, (g) => { word(g, "Brand assets", 74, 430, 84, "#fff"); pill(g, 76, 498, 954, 16, 8, "rgba(255,255,255,.3)"); }) });
      S.block([mix(-3.35, 0, E(t, 1, 5)), -2.3, 1.3], [max(0.14, 6.7 * E(t, 1, 5)), 0.13, 0.12], { rot: [-0.14, 0, 0], r: 0.06, edge: 0.05, col: C.gold, glow: 0.5, layer: 1, fall: false });
    });
  },
  (S, t, f, Y, c) => { // three crafts side by side
    [["Edit", C.teal], ["Design", C.gold], ["Build", C.orange]].forEach(([n, q], i) => {
      const e = E(t, 0.1 + i * 0.35, 2 + i * 0.35), p = E(t, 1.2 + i * 0.3, 5.4);
      S.group([mix(5, 0, e) + (i - 1) * 0.25, 2.95 - i * 2.95, (1 - i) * -0.35], [0.06, mix(-1.2, -0.22, e) + 0.05 * sin(c + i), 0], e, () => {
        S.glass([0, 0, 0], [8.4, 2.55, 0.34], { r: 0.5, edge: 0.14, fill: 0.16, decal: S.decal("lane" + i, 1090, 332, (g) => { word(g, n, 52, 70, 62, "#fff"); pill(g, 52, 272, 986, 14, 7, "rgba(255,255,255,.2)"); }) });
        S.block([mix(-3.8, 0, p), -0.87, 0.24], [max(0.16, 7.6 * p), 0.14, 0.14], { r: 0.07, edge: 0.06, col: q, glow: 0.45, fall: false });
        if (i === 0) FOUR.forEach((v, j) => S.block([-0.9 + j * 1.32, 0.1, 0.34], [1.2, 1.1, 0.2], { s: E(t, 1.2 + j * 0.4, 2.4 + j * 0.4), r: 0.16, col: C.white, pic: S.pic(v), fall: false }));
        if (i === 1) ["#096b6d", C.teal, C.cyan, C.gold, C.orange].forEach((v, j) => S.ball([-0.95 + j * 1.06, 0.1, 0.4], 0.42 * E(t, 1.6 + j * 0.35, 2.8 + j * 0.35), { col: v, fall: false }));
        if (i === 2) [[-0.75, 0.1, 1.5, 1.1, C.white], [0.85, 0.4, 1.4, 0.5, C.teal], [0.85, -0.2, 1.4, 0.5, C.cyan], [2.5, 0.1, 1.6, 1.1, C.orange]].forEach(([x, y, w, h, v], j) => { const k = E(t, 2 + j * 0.5, 3.4 + j * 0.5); S.block([x, y, 0.34 + 2.5 * (1 - k)], [w, h, 0.26], { s: k, r: 0.12, col: v, fall: false }); });
      });
    });
  },
  (S, t, f, Y, c) => { // the review
    S.group([0, 0.55, 0], [0.02, 0.24 + 0.06 * sin(c), 0], 1, () => {
      S.glass([0, 0, 0], [8.2, 6.1, 0.34], { r: 0.6, edge: 0.14, fill: 0.3 }); S.block([0, 0, 0.2], [7.6, 5.5, 0.16], { r: 0.4, col: C.white, pic: S.pic("supra") });
      S.block([0, -3.75, 0.3], [7.8, 0.16, 0.14], { r: 0.08, edge: 0.06, col: "#8fa39e" }); const u = clamp(t / 5.6); S.block([mix(-3.9, 0, u), -3.75, 0.38], [max(0.16, 7.8 * u), 0.18, 0.16], { r: 0.09, edge: 0.07, col: "#12958c", fall: false }); S.ball([mix(-3.9, 3.9, u), -3.75, 0.44], 0.24, { col: C.white });
      [["0:04  Faster cut here", -1.5, 1.6, 6], ["0:11  Logo bigger", 1.2, 0.1, 5], ["0:19  Love this!", -1.3, -1.4, 4.9]].forEach(([n, x, y, w], i) => {
        const k = E(t, 1 + i * 0.75, 2.4 + i * 0.75), d = E(t, 3.6 + i * 0.45, 4.7 + i * 0.45); note(S, "rev" + i, n, [x + 0.3, y, 1.1 + i * 0.12], w, [0, 0, 0], k);
        S.group([x - w / 2 - 0.05, y, 1.42 + i * 0.12], [0, PI * 2 * d, 0], k, () => { S.block([0, 0, 0], [0.92, 0.92, 0.3], { r: 0.46, edge: 0.1, col: mixc(C.orange, "#12958c", d), layer: 1, fall: false }); S.sign("tick", [0, -0.02, 0.2], 0.3 * d, { col: C.white, layer: 1 }); });
      });
    });
  },
  (S, t, f, Y, c) => { // live, and growing
    S.group([0, 0, 0], [0.05, 0.1 * sin(c), 0], 1, () => {
      const q = (u) => [mix(-4.2, 3.6, u) * min(f, 1.15), -3.7 + 6.9 * pow(u, 1.7) + 0.3 * sin(u * 8), -0.6 + 1.6 * u], p = E(t, 0.5, 4.6), a = q(p), b = q(min(1, p + 0.02)), d = q(max(0, p - 0.02));
      S.line("go" + min(f, 1.15).toFixed(2), q, (u) => 0.16 + 0.16 * u, { cut: p, col: C.white }); S.sign("head", a, 0.95 * E(p, 0.02, 0.2), { col: C.white, rot: [0, 0, Math.atan2(b[1] - d[1], b[0] - d[0]) - PI / 2] });
      [["pizza", 0.2, 1.9, 0.82], ["cabo", 0.5, 1.75, 1], ["ferrari", 0.78, 1.45, 1.2]].forEach(([n, u, up, s], i) => { const k = E(t, 1.4 + i * 0.8, 3 + i * 0.8), w = q(u); S.group([w[0] - 0.5 + (i === 2 ? -0.9 : 0), w[1] + up * s + (1 - k) * -1.2, w[2] - 0.4], [0, 0.3 - i * 0.22, 0.04 * (1 - i)], s * k, () => { S.glass([0, 0, 0], [2.15, 2.75, 0.28], { r: 0.4, edge: 0.12, fill: 0.2 }); S.block([0, 0, 0.18], [1.85, 2.45, 0.12], { r: 0.28, col: C.white, pic: S.pic(n), fall: false }); }); });
      S.group([2.3 * f, -3.1, 1.8], [0.04, -0.22, 0], E(t, 0.3, 1.7), () => { S.glass([0, 0, 0], [3.7, 1.5, 0.44], { r: 0.75, edge: 0.2, tint: C.ink, fill: 0.72, layer: 1, decal: S.decal("live", 518, 210, (g) => word(g, "Live", 212, 110, 92, "#fff")) }); S.ball([-0.98, 0, 0.34], 0.24 + 0.03 * sin(c * 5), { col: C.teal, glow: 0.7, layer: 1 }); });
    });
  },
];
const DUSK = [["#15857d", "#04282a"], ["#1f93c6", "#052a44"], ["#ffcf52", "#ec8512"], ["#134a47", "#030f10"], ["#f1eee4", "#c9d5cd"], ["#ffb03f", "#dd4a12"]].map((p) => p.map(hex));
const GLOW = [["#2fe0c8", "#f0a428"], ["#49c9ee", "#11a59b"], ["#fff0b8", "#e65a10"], ["#1b8f85", "#b4520c"], ["#8fe3d6", "#ffc873"], ["#ffe09a", "#c22e2a"]].map((p) => p.map(hex));
SCENES.process = {
  len: 36, still: 4.6, step: 6, pics: ["supra", "cabo", "pizza", "ferrari", "designs"],
  look(t) { const i = floor(t / 6), j = (i + 5) % 6, e = E(t - i * 6, 0, 2); return { bg: [0, 1].map((k) => mix3(DUSK[j][k], DUSK[i][k], e)), light: [[-3.4, 3.4, 3.4, 0.65, mix3(GLOW[j][0], GLOW[i][0], e)], [3.8, -3.4, 3.3, 0.5, mix3(GLOW[j][1], GLOW[i][1], e)], [3.4, 3.8, 2.4, 0.25, mix3(GLOW[j][0], GLOW[i][0], e)], [-3.8, -3.8, 2.8, 0.35, mix3(DUSK[j][1], DUSK[i][1], e)]] }; },
  draw(S, t, X, Y) {
    const i = floor(t / 6) % 6, lt = t - i * 6, f = min(X / 5, 1.25), e = E(lt, 0, 2.2), o = e, far = Y * 2 - 0.2;
    if (o < 1) S.group([0, far * o, -2.5 * o], [-0.5 * o, 0.5 * o, 0], 1, () => STEPS[(i + 5) % 6](S, 6, f, Y, 6 + lt));
    if (e > 0) S.group([0, -far * (1 - e), -2.5 * (1 - e)], [0.5 * (1 - e), -0.5 * (1 - e), 0], 1, () => STEPS[i](S, lt + 0.1, f, Y, lt));
  },
};

/* ---- brand film: first and last shot */
SCENES.team = {
  len: 16, still: 12, bg: ["#15857d", "#04282a"], light: [[-3.8, 3, 3.6, 0.7, "#2fe0c8"], [4, -3.2, 3.4, 0.55, "#f0a428"], [3.4, 3.8, 2.6, 0.45, "#1c8fc0"], [-3.8, -3.8, 3, 0.5, "#03191b"]], pics: ["mark"],
  draw(S, t, X) {
    const k = E(t, 5.2, 9.4), R = 3.5, wide = max(X, 5.2);
    const signs = [
      (o) => S.sign("play", [0.08, 0, 0.42], 0.52, { col: C.white, ...o }), (o) => S.sign("cursor", [0.05, 0, 0.4], 0.56, { col: C.gold, ...o }), (o) => S.sign("heart", [0, 0, 0.42], 0.55, { col: "#f5503a", ...o }),
      (o) => [[0.64, C.orange], [0.42, C.white], [0.2, C.orange]].forEach(([r, c], i) => S.block([0, 0, 0.3 + i * 0.09], [r * 2, r * 2, 0.22], { r, edge: 0.06, col: c, fall: false, ...o })), (o) => { S.ring([-0.12, 0.12, 0.36], 0.4, 0.1, { col: C.white, ...o }); S.block([0.38, -0.38, 0.36], [0.2, 0.62, 0.2], { rot: [0, 0, PI / 4], r: 0.1, edge: 0.09, col: C.gold, ...o }); },
      (o) => S.sign("talk", [0, 0, 0.4], 0.56, { col: C.teal, ...o }),
    ];
    const spot = [[-0.86, 3.3, -1], [0.1, 4, -2.4], [0.84, 2.9, 0.4], [0.9, -2.9, -0.6], [-0.12, -3.9, 0.6], [-0.9, -2.5, 1]];
    signs.forEach((fn, i) => {
      const a = PI / 2 - i * TAU / 6 - 0.5 * (t - 9) / 7, b = t * 0.5 + i * 2, from = [spot[i][0] * wide, spot[i][1] + 0.22 * sin(b), spot[i][2]], q = mix3(from, [R * cos(a), R * sin(a), 0.3 * sin(a * 2)], k), L = q[2] > 0 ? 1 : 0;
      S.group(q, [mix(0.16 * sin(b), 0, k), mix((spot[i][0] > 0 ? -0.5 : 0.5) + 0.14 * sin(b * 0.8), -0.16 * cos(a), k), mix(0.1 * sin(b * 0.7), 0, k)], mix(1.12, 0.94, k) * E(t, 0.1 + i * 0.22, 2.2 + i * 0.22), () => { S.glass([0, 0, 0], [2.1, 2.1, 0.36], { r: 0.6, edge: 0.14, fill: 0.16, layer: L }); fn({ layer: L }); });
    });
    const d = E(t, 6.4, 9.6); S.ring([0, 0, -0.3], R, 0.03, { col: C.white, glow: 0.5, cut: E(t, 7, 10.5) });
    S.group([0, 0, 0.2], [0.06 * sin(t * 0.6), mix(-2.2, 0.16 * sin(t * 0.5), d), 0], d, () => { S.glass([0, 0, 0], [3.5, 3.5, 0.5], { r: 1.75, edge: 0.22, fill: 0.86, frost: 0.5 }); const m = S.pic("mark"); if (m) S.block([0, 0, 0.36], [1.72, 1.72 * m.h / m.w, 0.02], { r: 0.1, edge: 0.005, fall: false, glass: true, frost: 0, fill: 0, bend: 0, decal: m, layer: 1 }); });
  },
};
const mixc = (a, b, t) => mix3(hex(a), hex(b), clamp(t));

export const INFO = Object.fromEntries(Object.entries(SCENES).map(([k, s]) => [k, { len: s.len, still: s.still, step: s.step }]));
let one; // a single studio for the whole page, made when the first film comes near
export const stage = () => (one === undefined ? (one = create()) : one);

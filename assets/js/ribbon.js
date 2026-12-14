/* ==========================================================================
   MY SCALE MEDIA: ribbon.js
   The two ribbons of the S logo, in real 3D. Plain WebGL2, no library.

   Home hero ([data-film]): scroll drives one continuous move. The S opens up and
   its ribbons become, one after the other:
     0 mark    the S itself
     1 reels   two rings of 9:16 edits (the near one plays as video)
     2 sites   folding screens of websites
     3 designs two print rolls of brand and social work
     4 ads     a growth curve from one edge of the screen to the other: the same ads, bigger and bigger
   Between two acts the pictures let go, the ribbons go back to the logo colours,
   fly to the next shape and the next pictures settle in. Glass balls drift along and
   bend what is behind them (BALLS). SLOW sets the pace of everything that moves by itself.

   Other pages: <canvas data-ribbon="mark|reels|sites|designs|ads"> shows one act.

   Pictures: assets/ribbon/*.webp, 4 x 2 cells per act; reels-live.mp4 has the same
   cells as reels.webp. (Browsers keep these a week: give a changed picture a new name.)
   A canvas only draws while it is on screen. Without WebGL2, or
   with reduced motion, the hero is one normal screen with a still picture.
   ========================================================================== */
const { sin, cos, tan, asin, PI, min, max, abs, sqrt, floor, pow, hypot, exp } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };
const SLOW = 0.5;
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2);
const BASE = new URL("../ribbon/", import.meta.url);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = matchMedia("(max-width: 760px)"), column = matchMedia("(max-width: 900px)");
const slow = !!navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ""));

/* ---------------------------------------------------------------- matrices */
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

/* ---------------------------------------------------------------- ribbon shapes
   A shape writes, for N points along a ribbon: centre (px..), width direction (wx..), width w.
   Along every ribbon the width direction x the run direction gives the side that faces the viewer. */
const N = 220;
const LOGO = (() => {
  // centre line of the teal ribbon, traced from the logo (1024 px art, centre 512/497), tip first
  const pts = [[245, 190, -0.45], [170, 238, -0.18], [85, 276, 0.1], [-15, 288, 0.3], [-112, 250, 0.38], [-178, 178, 0.34], [-200, 90, 0.24], [-168, 10, 0.16], [-92, -44, 0.12], [-10, -84, 0.1], [62, -119, 0.1]].map(([x, y, z]) => [x / 118, y / 118, z * 1.5]);
  const at = (i) => pts[clamp(i, 0, pts.length - 1)], raw = [];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 40; k++) {
    const t = k / 40, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    raw.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  raw.push(pts[pts.length - 1]);
  const len = [0];
  for (let i = 1; i < raw.length; i++) len.push(len[i - 1] + hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1], raw[i][2] - raw[i - 1][2]));
  const L = len[len.length - 1];
  return (u, o) => {
    const s = clamp(u) * L; let lo = 0, hi = len.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= s) lo = m; else hi = m; }
    const t = (s - len[lo]) / (len[hi] - len[lo] || 1), a = raw[lo], b = raw[hi];
    const a0 = raw[max(0, lo - 4)], b1 = raw[min(raw.length - 1, hi + 4)];
    const dx = b1[0] - a0[0], dy = b1[1] - a0[1], dl = 1 / (hypot(dx, dy) || 1);
    o.x = mix(a[0], b[0], t); o.y = mix(a[1], b[1], t); o.z = mix(a[2], b[2], t);
    // flat to the viewer on the diagonal, curling over towards the tip
    const f = 0.95 * (1 - ss(0.12, 0.62, u)) + 0.28 * sin(PI * ss(0.25, 0.8, u)), c = cos(f), sn = sin(f);
    o.wx = -dy * dl * c; o.wy = dx * dl * c; o.wz = -sn;
    const cap = 0.1, e = u > 1 - cap ? sqrt(max(0, 1 - pow((u - 1 + cap) / cap, 2.6))) : 1;
    o.w = 1.06 * (0.04 + 0.96 * pow(ss(-0.02, 0.3, u), 0.8)) * e;
  };
})();

const rot = (o, ax, az, ay = 0) => {
  for (const k of ["", "w"]) {
    const X = k + "x", Y = k + "y", Z = k + "z"; let x = o[X], y = o[Y], z = o[Z], t;
    if (ay) { t = x * cos(ay) + z * sin(ay); z = z * cos(ay) - x * sin(ay); x = t; }
    t = y * cos(ax) - z * sin(ax); z = y * sin(ax) + z * cos(ax); y = t;
    t = x * cos(az) - y * sin(az); y = x * sin(az) + y * cos(az); x = t;
    o[X] = x; o[Y] = y; o[Z] = z;
  }
};
// acts: shape(r, u, o, s) with r = 0 teal / 1 gold, s = { t seconds, d scroll drift -1..1, g intro 0..1, x(n, z), y(n, z) }
// s.x / s.y: where something has to be to show up at n (-1 left edge .. 1 right edge) when it is z deep
const FOLDS = 7;
const ACTS = [
  { name: "mark", shape(r, u, o, s) {
    const v = r ? 1 - (1 - u) * s.g : u * s.g;
    // the gold ribbon is the teal one turned half way round, run from its blunt end to its tip
    if (r) { LOGO(1 - v, o); o.x = -o.x; o.y = -o.y; o.wz = -o.wz; } else LOGO(v, o);
    if (s.g < 1) o.w *= mix(ss(0, 0.06, r ? u : 1 - u), 1, ss(0.9, 1, s.g));
    o.x *= 0.86; o.y *= 0.86; o.z *= 0.86; o.w *= 0.86;
    rot(o, 0.1 * sin(s.t * 0.4) + s.d * 0.25, 0.03 * sin(s.t * 0.31), 0.34 * sin(s.t * 0.5) + s.d * 0.5);
  } },
  { name: "reels", aspect: 0.5625, gap: 0.05, speed: [0.1, -0.07], show: [1, 1], shape(r, u, o, s) {
    if (!r) { const a = mix(-PI, PI, u), R = 3.15; o.x = R * sin(a); o.y = 0; o.z = R * cos(a); o.w = 2.5; }
    else { const a = mix(s.solo ? 0.15 : -2.0, 2.0, u), R = 7.2; // (page header: only its right half, clear of the text)
      o.x = R * sin(a); o.y = 0.5; o.z = -R * cos(a) + 0.5; o.w = 3.5; }
    o.wx = 0; o.wy = 1; o.wz = 0;
    rot(o, r ? -0.1 : 0.2 + s.d * 0.1, r ? 0.14 : -0.13 + s.d * 0.05);
    o.y += r ? 0.7 : 0.25; o.z -= 1.3;
  } },
  { name: "sites", aspect: 1.3333, gap: 0.035, speed: [0, 0], show: [1, 1], folds: FOLDS, shape(r, u, o, s) {
    const a = u * FOLDS * PI, open = 0.62 - 0.12 * s.d + 0.05 * sin(s.t * 0.5 + r * 2), k = (u - 0.5) * FOLDS;
    const tri = asin(0.992 * cos(a)) / asin(0.992), seg = r ? 2.5 : 3.05;
    o.x = k * seg * cos(open) + (r ? 1.1 : -0.3) + s.d * (r ? -0.9 : 0.9); o.y = 0; o.z = (r ? -1 : 1) * tri * seg * sin(open) * 0.5;
    o.wx = 0; o.wy = 1; o.wz = 0; o.w = r ? 2.0 : 2.5;
    rot(o, r ? 0.12 : 0.1, r ? -0.1 : -0.1, r ? 0.2 : -0.16);
    o.y += r ? 2.75 : 0.1; o.z -= r ? 3.2 : 0.6;
  } },
  { name: "designs", aspect: 0.75, down: 1, gap: 0.04, speed: [-0.1, 0.085], show: [1, 1], shape(r, u, o, s) {
    const y = mix(6.4, -6.4, u), p = r ? 2.2 : 0;
    o.x = (r ? 2.15 : -1.35) + 0.18 * sin(y * 0.5 + p); o.y = y; o.z = (r ? -1.5 : 0.1) + 1.15 * sin(y * 0.62 + p + s.t * 0.22 + s.d);
    const a = (r ? -0.34 : 0.3) + 0.12 * sin(y * 0.5 + p + s.t * 0.3);
    o.wx = cos(a); o.wy = 0; o.wz = -sin(a); o.w = r ? 3.0 : 3.15;
    rot(o, 0, 0.16);
  } },
  { name: "ads", aspect: 0.8, gap: 0.05, speed: [-0.12, 0], show: [1, 0], fog: [6, 20], shape(r, u, o, s) {
    const n = mix(-1.28, 1.28, u), wave = 0.035 * sin(u * 7 - s.t * 0.9) + s.d * 0.04, k = r ? pow(u, 1.25) : pow(u, 1.5);
    o.z = r ? mix(-4.8, -0.5, k) : mix(-3.8, 1.5, k); o.x = s.x(n, o.z);
    o.y = s.y(r ? -0.3 + 1.0 * pow(u, 2.1) - wave : -0.47 + 0.7 * pow(u, 1.9) + wave, o.z);
    o.w = (r ? mix(0.42, 1.1, u) : mix(0.8, 2.75, pow(u, 1.5))) * s.k;
    const a = r ? 0.5 + 0.5 * sin(u * 5 + s.t * 0.5) : 0.1 * sin(u * 6 + s.t * 0.6);
    o.wx = -0.16 * (1 - a); o.wy = cos(a); o.wz = -sin(a);
  } },
];
const CELLS = 8, MARGIN = 0.045;
// glass balls per act: [x, y, size], x/y from the middle of the ribbon in halves of the screen height
const BALLS = [
  [[-0.62, 0.5, 0.15], [0.66, -0.5, 0.2], [0.6, 0.62, 0.075], [-0.24, -0.76, 0.06]],
  [[-0.74, 0.44, 0.13], [0.8, -0.3, 0.17], [0.42, 0.66, 0.08], [-0.3, -0.64, 0.07]],
  [[-0.5, 0.6, 0.1], [0.78, -0.34, 0.17], [0.9, 0.5, 0.1], [0.1, -0.7, 0.06]],
  [[0.2, 0.04, 0.12], [1.1, -0.4, 0.15], [-1.02, 0.34, 0.1], [0.2, -0.62, 0.06]],
  [[0.12, 0.34, 0.09], [0.7, -0.4, 0.16], [0.52, 0.62, 0.12], [-0.9, 0.02, 0.055]],
];

/* ---------------------------------------------------------------- shaders */
const VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec2 aI; layout(location=1) in vec4 aC;
uniform sampler2D uD; uniform mat4 uVP; uniform int uR;
out vec3 vP, vN, vT, vW; out vec2 vS; out vec4 vQ;
vec4 f(int r,int i){ return texelFetch(uD, ivec2(i, uR*4+r), 0); }
void main(){
  int i = int(aI.x); vec4 p=f(0,i), w=f(1,i), n=f(2,i), t=f(3,i);
  float hw=p.w*.5, ht=min(.045, hw*.5);
  vec3 P = p.xyz + w.xyz*aC.x*hw + n.xyz*aC.y*ht;
  vP=P; vN=w.xyz*aC.z+n.xyz*aC.w; vT=t.xyz; vW=w.xyz; vS=aC.xy; vQ=vec4(n.w,t.w,w.w,aI.x/${(N - 1).toFixed(1)});
  gl_Position = uVP*vec4(P,1.);
}`;
const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
in vec3 vP, vN, vT, vW; in vec2 vS; in vec4 vQ; out vec4 o;
uniform vec3 uEye; uniform mat4 uL; uniform sampler2D uA, uB; uniform sampler2DShadow uSh;
uniform vec4 uPa, uPb;      /* pitch, panel length, runs down, number shift */
uniform vec4 uM;            /* picture strength act a, act b, shift a, shift b */
uniform int uR; uniform vec2 uFog;
vec3 lin(vec3 c){ return c*c*(c*.305306+.682171)+c*.012523; }
vec3 ramp(float u, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e){ u*=4.; return u<1.?mix(a,b,u):u<2.?mix(b,c,u-1.):u<3.?mix(c,d,u-2.):mix(d,e,u-3.); }
float box(vec3 r, vec3 n, vec3 x, vec2 s, float k){ float d=dot(r,n); if(d<=.02) return 0.; vec3 y=cross(n,x); vec2 p=abs(vec2(dot(r,x),dot(r,y))/d); vec2 e=smoothstep(s+k,s-k,p); return e.x*e.y; }
vec3 studio(vec3 r){
  vec3 c = mix(vec3(.004,.012,.014), vec3(.03,.055,.06), r.y*.5+.5);
  c += vec3(1.5,1.65,1.65)*box(r, normalize(vec3(-.15,.86,.5)), vec3(1,0,0), vec2(1.5,.3), .12);
  c += vec3(.25,1.5,1.45)*box(r, normalize(vec3(-.94,.1,.28)), vec3(0,1,0), vec2(1.5,.16), .08);
  c += vec3(1.9,1.15,.42)*box(r, normalize(vec3(.92,-.08,.36)), vec3(0,1,0), vec2(1.3,.13), .08);
  c += vec3(.35,.5,.5)*box(r, normalize(vec3(.2,.1,1.)), vec3(1,0,0), vec2(.5,.12), .1);
  return c;
}
float shade(vec3 n){
  vec4 q = uL*vec4(vP+n*.09-normalize(vW)*vS.x*.07,1.); vec3 p=q.xyz*.5+.5; if(any(greaterThan(abs(p-.5),vec3(.49)))) return 1.;
  float s=0.; for(int i=0;i<4;i++){ vec2 k=vec2(float(i&1),float(i>>1))-.5; s+=texture(uSh, vec3(p.xy+k*.0024, p.z-.004)); } return s*.25;
}
vec4 panel(sampler2D tx, vec4 P, float q0, float shift, vec3 V, vec3 R){
  float q=q0+shift, id=floor(q/P.x), x=(q-id*P.x-(P.x-P.y)*.5)/P.y, y=(vS.x/(1.-${(2 * MARGIN).toFixed(3)}))*.5+.5;
  vec2 dq=vec2(dFdx(q0),dFdy(q0))/P.y, dv=vec2(dFdx(vS.x),dFdy(vS.x))*.5/(1.-${(2 * MARGIN).toFixed(3)});
  vec2 uv=P.z>.5?vec2(y,x):vec2(x,1.-y), gx=P.z>.5?vec2(dv.x,dq.x):vec2(dq.x,-dv.x), gy=P.z>.5?vec2(dv.y,dq.y):vec2(dq.y,-dv.y);
  float H=1.-${(2 * MARGIN).toFixed(3)}; vec2 size=P.z>.5?vec2(H,P.y):vec2(P.y,H), d=abs(uv-.5)*size-size*.5+.055;
  float sd=length(max(d,0.))+min(max(d.x,d.y),0.)-.055, aa=fwidth(q0)+fwidth(vS.x)*.5;
  float m=smoothstep(aa*.6,-aa*.6,sd); if(m<=0.) return vec4(0.);
  float c=mod(id*3.+P.w,${CELLS}.); vec2 cell=vec2(mod(c,4.),floor(c/4.));
  vec3 im=textureGrad(tx,(cell+clamp(uv,.004,.996))*vec2(.25,.5),gx*vec2(.25,.5),gy*vec2(.25,.5)).rgb;
  return vec4(im,m);
}
void main(){
  vec3 V=normalize(uEye-vP), W=normalize(vW), N0=normalize(vN); float front=vS.y;
  bool face = abs(vS.x)<.985;
  /* the logo's ribbons are cut in long facets */
  float fx=(vS.x*.5+.5)*4., k=floor(fx), ff=fx-k, fa=fwidth(fx);
  float tilt=(k+.5)/4.*2.-1.; float nextT=(k+1.5)/4.*2.-1.; tilt=mix(tilt,nextT,smoothstep(1.-fa*1.5,1.,ff)*step(k,2.5));
  vec3 n=face?normalize(N0+W*tilt*.42):N0;
  float nv=max(dot(n,V),0.); vec3 R=reflect(-V,n);
  vec3 L=normalize(vec3(-.42,.78,.62)); float sh=mix(face?shade(N0):1.,1.,smoothstep(.9,.97,abs(vS.x))), dl=max(dot(n,L),0.);
  float u=vQ.w;
  vec3 A=uR==0?ramp(u,vec3(.72,.85,.16),vec3(.13,.80,.66),vec3(.04,.60,.72),vec3(.07,.52,.80),vec3(.18,.85,.76))
              :ramp(u,vec3(1.,.80,.20),vec3(.98,.62,.09),vec3(.95,.47,.06),vec3(.98,.66,.10),vec3(1.,.86,.22));
  vec3 B=uR==0?mix(vec3(.80,.86,.12),vec3(.02,.28,.36),smoothstep(.1,.55,u)):mix(vec3(.62,.20,.03),vec3(.98,.78,.14),smoothstep(.5,.95,u));
  vec3 base=lin(front>0.?A:B)*(1.+.22*(1.5-k)*step(0.,front));
  vec3 e=studio(R); float fr=pow(1.-nv,4.);
  float sky=n.y*.5+.5; vec3 c=base*(mix(.10,.30,sky)+1.25*dl*mix(.12,1.,sh)+.30*max(dot(n,normalize(vec3(.8,-.3,.5))),0.)) + e*(.05+.7*fr)*mix(.4,1.,sh) + base*e*.9*mix(.5,1.,sh);
  c+=base*.5*smoothstep(.10,.0,abs(abs(vS.x)-.965))*step(0.,front);
  c=1.-exp(-c*1.5); c=pow(c,vec3(1./2.2)); c=max(mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.22),0.);
  if(front>0.&&face){
    vec4 p=vec4(0.); float a=0.;
    if(uM.x>0.&&vQ.z<.5){ p=panel(uA,uPa,vQ.x,uM.z,V,R); a=uM.x*(1.-smoothstep(.12,.42,vQ.z)); }
    else if(uM.y>0.&&vQ.z>=.5){ p=panel(uB,uPb,vQ.y,uM.w,V,R); a=uM.y*smoothstep(.58,.9,vQ.z); }
    if(a*p.a>0.){
      vec3 flatR=reflect(-V,N0); float nf=max(dot(N0,V),0.);
      vec3 im=p.rgb*mix(.62,1.,sh)*mix(.72,1.02,smoothstep(.1,.85,nf));
      im+=studio(flatR)*(.035+.35*pow(1.-nf,5.));
      c=mix(c,im,a*p.a);
    }
  }
  float d=length(uEye-vP), f=1.-smoothstep(uFog.x,uFog.y,d)*.93;
  o=vec4(c*f,f);
}`;
const FSQ = `#version 300 es
void main(){ vec2 p=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*4.-1.; gl_Position=vec4(p,0.,1.); }`;
const FS_DOWN = `#version 300 es
precision highp float; uniform sampler2D uT; uniform vec2 uPx; uniform float uK; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy*uPx; vec4 s=vec4(0.); for(int i=0;i<4;i++){ vec2 k=vec2(float(i&1),float(i>>1))-.5; s+=texture(uT,uv+k*uPx*.5); } s*.25; s*=.25;
  float l=max(s.r,max(s.g,s.b)); o=uK>0.?s*smoothstep(uK,1.15,l):s; }`;
const FS_BLUR = `#version 300 es
precision highp float; uniform sampler2D uT; uniform vec2 uPx, uDir; out vec4 o;
void main(){ vec2 uv=gl_FragCoord.xy*uPx, d=uDir*uPx; o=texture(uT,uv)*.227+(texture(uT,uv+d*1.385)+texture(uT,uv-d*1.385))*.316+(texture(uT,uv+d*3.231)+texture(uT,uv-d*3.231))*.0703; }`;
const FS_OUT = `#version 300 es
precision highp float; uniform sampler2D uT, uG, uH; uniform vec2 uPx; uniform vec4 uBg; uniform vec2 uC; uniform float uTm; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 uv=gl_FragCoord.xy*uPx; vec4 s=texture(uT,uv); vec3 g=texture(uG,uv).rgb*.12+texture(uH,uv).rgb*.16;
  if(uBg.w>.5){
    vec2 p=(uv-uC)*vec2(uPx.y/uPx.x,1.); float r=length(p*vec2(.82,1.));
    vec3 b=mix(vec3(.030,.205,.212),vec3(.008,.050,.056),smoothstep(0.,.78,r)); b=mix(b,vec3(.006,.030,.034),smoothstep(.6,1.3,r));
    b+=vec3(.10,.062,.012)*smoothstep(.62,0.,length(p-vec2(.42,-.30)))*.55;
    vec3 c=b*(1.-s.a)+s.rgb+g; c+=(h(gl_FragCoord.xy+fract(uTm)*91.)-.5)*.018; o=vec4(c,1.);
  } else { float a=clamp(s.a+max(g.r,max(g.g,g.b))*uBg.x,0.,1.); o=vec4(min(s.rgb+g*uBg.x,vec3(a)),a); }
}`;

const VS_BALL = `#version 300 es
precision highp float; uniform vec4 uC; out vec2 vP; void main(){ vP=(vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.)*1.04; gl_Position=vec4(uC.xy+vP*uC.zw,0.,1.); }`;
const FS_BALL = `#version 300 es
precision highp float; uniform sampler2D uT; uniform vec2 uPx, uS; uniform vec4 uC; uniform float uA; in vec2 vP; out vec4 o;
float win(vec3 r, vec3 n, vec3 x, vec2 s, float k){ float d=dot(r,n); if(d<=.02) return 0.; vec3 y=cross(n,x); vec2 p=abs(vec2(dot(r,x),dot(r,y))/d); vec2 e=smoothstep(s+k,s-k,p); return e.x*e.y; }
void main(){
  float q=length(vP), aa=fwidth(q); if(q>1.+aa) discard; float cov=(1.-smoothstep(1.-aa,1.+aa,q))*uA; q=min(q,.9995); vec3 n=vec3(vP*min(1.,.9995/max(length(vP),1e-4)),sqrt(1.-q*q));
  vec2 c=uC.xy*.5+.5, h=uC.zw*.5; float k=mix(.46,-1.5,pow(q,5.)); vec4 back=texture(uT,gl_FragCoord.xy*uPx);
  vec4 g=texture(uT,c+vP*h*k); vec4 t=vec4(texture(uT,c+vP*h*(k-.05*q)).r,g.g,texture(uT,c+vP*h*(k+.05*q)).b,g.a);
  vec3 R=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.); float fr=pow(1.-n.z,2.6), rim=smoothstep(.8,.99,q);
  vec3 l=vec3(1.,1.02,1.02)*win(R,normalize(vec3(-.5,.75,.45)),normalize(vec3(.8,.5,0.)),vec2(.42,.26),.05)*.85;
  l+=vec3(.25,.95,.9)*win(R,normalize(vec3(-.96,-.1,.1)),vec3(0,1,0),vec2(.9,.1),.1)*.7; l+=vec3(1.,.72,.3)*win(R,normalize(vec3(.8,-.6,.1)),normalize(vec3(.6,.8,0.)),vec2(.8,.14),.14)*.8;
  l+=vec3(.75,.95,.95)*fr*.34+vec3(1.)*rim*.1*(.4+.6*n.y); l+=mix(vec3(.2,.8,.75),vec3(1.,.75,.3),vP.x*.5+.5)*.16*smoothstep(.55,0.,length(vP-vec2(.34,-.46)));
  float a=clamp(max(t.a,max(l.r,max(l.g,l.b))),0.,1.); vec4 glass=vec4(t.rgb*(1.-.12*fr)+l,max(a,.05)); glass.rgb=mix(glass.rgb,min(glass.rgb,vec3(glass.a)),uS.x);
  o=mix(back,glass,cov);
}`;

/* ---------------------------------------------------------------- one canvas */
function create(canvas, { opaque }) {
  const gl = canvas.getContext("webgl2", { alpha: !opaque, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const prog = (v, f) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); p["s" + t] = x; }
    gl.linkProgram(p);
    return p;
  };
  const list = [prog(VS, FS), prog(VS, "#version 300 es\nprecision lowp float; void main(){}"), prog(FSQ, FS_DOWN), prog(FSQ, FS_BLUR), prog(FSQ, FS_OUT), prog(VS_BALL, FS_BALL)];
  for (const p of list) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn("ribbon:", gl.getShaderInfoLog(p["s" + gl.VERTEX_SHADER]), gl.getShaderInfoLog(p["s" + gl.FRAGMENT_SHADER]), gl.getProgramInfoLog(p)); return null; }
    p.u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); p.u[a.name] = gl.getUniformLocation(p, a.name); }
  }
  const [pMain, pDepth, pDown, pBlur, pOut, pBall] = list;
  const hdr = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");

  /* mesh: N points x a closed cross-section (front, right edge, back, left edge) */
  const sec = [];
  for (const x of [-0.97, -0.5, 0, 0.5, 0.97]) sec.push([x, 1, x * 0.16, 1]);
  sec.push([1, 0.5, 0.9, 0.42], [1, -0.5, 0.9, -0.42]);
  for (const x of [0.97, 0.5, 0, -0.5, -0.97]) sec.push([x, -1, x * 0.16, -1]);
  sec.push([-1, -0.5, -0.9, -0.42], [-1, 0.5, -0.9, 0.42]);
  const M = sec.length, vb = new Float32Array(N * M * 6), ib = new Uint16Array((N - 1) * M * 6);
  for (let i = 0, p = 0; i < N; i++) for (let j = 0; j < M; j++) { vb[p++] = i; vb[p++] = j; for (const v of sec[j]) vb[p++] = v; }
  for (let i = 0, p = 0; i < N - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M; ib[p++] = a; ib[p++] = b; ib[p++] = c; ib[p++] = b; ib[p++] = d; ib[p++] = c; }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, vb, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ib, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
  const empty = gl.createVertexArray();

  const tex = (f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of ["MIN", "MAG"]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k + "_FILTER"], f); for (const k of ["S", "T"]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_WRAP_" + k], gl.CLAMP_TO_EDGE); return t; };
  const data = new Float32Array(N * 8 * 4), dataT = tex(gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, 8, 0, gl.RGBA, gl.FLOAT, null);

  /* shadow map */
  const SH = 1024, shT = tex(gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SH, SH, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shF);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  const R = 7.2, lightVP = mul(new Float32Array([1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -2 / 24, 0, 0, 0, -1, 1]), look([-0.42 * 11, 0.78 * 11, 0.62 * 11 - 1], [0, 0, -1]));

  /* targets */
  let W = 0, H = 0, T = null;
  const target = (w, h) => { const t = tex(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, hdr ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
  const size = (w, h) => {
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h;
    if (T) { for (const x of [T.s, T.f, T.a, T.b, T.c, T.d]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } gl.deleteFramebuffer(T.m); T.r.forEach((r) => gl.deleteRenderbuffer(r)); }
    const n = min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = (f, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r; };
    const m = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, m);
    const r = [rb(gl.RGBA8, gl.COLOR_ATTACHMENT0), rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT)];
    const s8 = () => { const t = tex(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    const q = (k) => [max(1, w >> k), max(1, h >> k)];
    T = { m, r, s: s8(), f: s8(), a: target(...q(2)), b: target(...q(2)), c: target(...q(4)), d: target(...q(4)) };
  };
  const quad = (p, dst, w, h, src, set) => { gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(p.u.uT, 0); gl.uniform2f(p.u.uPx, 1 / w, 1 / h); set?.(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  /* pictures: loaded one act at a time, when the story gets near them */
  const maps = {};
  const load = (name) => {
    if (maps[name]) return maps[name];
    const m = maps[name] = { on: 0, ready: false, t: null };
    const sm = small.matches || slow ? "-sm" : "";
    const url = new URL(name + sm + ".webp", BASE);
    fetch(url).then((r) => { if (!r.ok) throw 0; return r.blob(); }).then((b) => createImageBitmap(b)).then((im) => {
      m.t = tex(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      m.ready = true; im.close?.(); if (name === "reels" && !slow) live(m, sm);
    }).catch(() => { delete maps[name]; });
    return m;
  };
  // the reels play: same cells, as one small looping video on the same texture
  const live = (m, sm) => {
    const v = document.createElement("video"); v.muted = v.loop = v.playsInline = true; v.preload = "auto"; v.src = new URL("reels-live" + sm + ".mp4", BASE);
    m.v = v; m.fresh = false;
    const tick = () => { m.fresh = true; v.requestVideoFrameCallback?.(tick); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else v.addEventListener("timeupdate", () => { m.fresh = true; });
  };

  /* ribbon points -> texture. K = how far from act a to act b (0..1) */
  const pa = { x: 0, y: 0, z: 0, wx: 0, wy: 0, wz: 0, w: 1 }, pb = { ...pa }, P = new Float32Array(N * 3), Wd = new Float32Array(N * 3), Ww = new Float32Array(N), Kk = new Float32Array(N), LA = new Float32Array(N * 4), LB = new Float32Array(N * 4);
  const total = { a: [0, 0], b: [0, 0] };
  const build = (a, b, K, sa, sb) => {
    for (let r = 0; r < 2; r++) {
      let qa = 0, qb = 0;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), s = 0.75, lead = r ? u : 1 - u, k = K <= 0 ? 0 : K >= 1 ? 1 : inOut(clamp(K * (1 + s) - s * lead));
        ACTS[a].shape(r, u, pa, sa);
        if (i) qa += hypot(pa.x - LA[i * 4 - 4], pa.y - LA[i * 4 - 3], pa.z - LA[i * 4 - 2]) * 2 / (pa.w + LA[i * 4 - 1] || 1);
        LA[i * 4] = pa.x; LA[i * 4 + 1] = pa.y; LA[i * 4 + 2] = pa.z; LA[i * 4 + 3] = pa.w;
        let x = pa.x, y = pa.y, z = pa.z, wx = pa.wx, wy = pa.wy, wz = pa.wz, w = pa.w;
        if (b !== a) {
          ACTS[b].shape(r, u, pb, sb);
          if (i) qb += hypot(pb.x - LB[i * 4 - 4], pb.y - LB[i * 4 - 3], pb.z - LB[i * 4 - 2]) * 2 / (pb.w + LB[i * 4 - 1] || 1);
          LB[i * 4] = pb.x; LB[i * 4 + 1] = pb.y; LB[i * 4 + 2] = pb.z; LB[i * 4 + 3] = pb.w;
          const arc = sin(PI * k);
          x = mix(x, pb.x, k); y = mix(y, pb.y, k) + arc * (r ? -0.5 : 0.5); z = mix(z, pb.z, k) + arc * (r ? -0.6 : 0.9);
          wx = mix(wx, pb.wx, k) + arc * 0.25; wy = mix(wy, pb.wy, k); wz = mix(wz, pb.wz, k) + arc * (r ? 0.9 : -0.9); w = mix(w, pb.w, k) * (1 - 0.35 * arc);
        }
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; Wd[i * 3] = wx; Wd[i * 3 + 1] = wy; Wd[i * 3 + 2] = wz; Ww[i] = w; Kk[i] = k;
        const D = (r * 4 + 2) * N * 4 + i * 4; data[D + 3] = qa; data[D + N * 4 + 3] = qb;
      }
      total.a[r] = qa; total.b[r] = qb;
      for (let i = 0; i < N; i++) {
        const p = max(0, i - 1) * 3, n = min(N - 1, i + 1) * 3, c = i * 3;
        let tx = P[n] - P[p], ty = P[n + 1] - P[p + 1], tz = P[n + 2] - P[p + 2], l = 1 / (hypot(tx, ty, tz) || 1); tx *= l; ty *= l; tz *= l;
        let wx = Wd[c], wy = Wd[c + 1], wz = Wd[c + 2]; const d = wx * tx + wy * ty + wz * tz; wx -= d * tx; wy -= d * ty; wz -= d * tz;
        l = 1 / (hypot(wx, wy, wz) || 1); wx *= l; wy *= l; wz *= l;
        const D = r * 4 * N * 4 + i * 4, S = N * 4;
        data[D] = P[c]; data[D + 1] = P[c + 1]; data[D + 2] = P[c + 2]; data[D + 3] = Ww[i];
        data[D + S] = wx; data[D + S + 1] = wy; data[D + S + 2] = wz; data[D + S + 3] = Kk[i];
        data[D + 2 * S] = ty * wz - tz * wy; data[D + 2 * S + 1] = tz * wx - tx * wz; data[D + 2 * S + 2] = tx * wy - ty * wx;
        data[D + 3 * S] = tx; data[D + 3 * S + 1] = ty; data[D + 3 * S + 2] = tz;
      }
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dataT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 8, gl.RGBA, gl.FLOAT, data);
  };
  const pitch = (A, tot) => { const H = 1 - 2 * MARGIN, len = A.aspect ? A.aspect * H : 1; return A.folds ? [tot / A.folds, tot / A.folds - A.gap] : [len + (A.gap || 0), len]; };

  /* view: { p story position (0..4), t seconds, cx cy focus point in -1..1, zoom, px py pointer, g intro } */
  const draw = (v) => {
    if (gl.isContextLost() || !T) return;
    const a = clamp(floor(v.p), 0, ACTS.length - 1), b = min(ACTS.length - 1, a + 1), f = v.p - a;
    const K = v.hold ? 0 : ss(0.2, 0.92, f) * 0.999 + (f >= 1 ? 1 : 0), same = K <= 0, A = ACTS[a], B = ACTS[same ? a : b];
    const D = 10 * v.zoom, as = W / H, F = 1 / tan(0.315), space = { x: (n, z) => (n - v.cx) * (D - z) * as / F, y: (n, z) => n * (D - z) / F, k: v.zoom }, sa = { ...space, t: v.t, solo: v.hold, d: v.hold ? v.d || 0 : clamp(f / 0.65) * 0.5 + 0, g: v.g }, sb = { ...space, t: v.t, d: clamp((f - 1) / 0.35, -1, 0) * 0.5, g: 1 };
    build(a, same ? a : b, K, sa, sb);
    const near = (i) => ACTS[i] && ACTS[i].aspect && (v.load ?? true) && load(ACTS[i].name);
    const ma = near(a), mb = same ? null : near(b); if (!v.hold && v.p > a - 0.5) near(min(a + 1, ACTS.length - 1));
    for (const m of [ma, mb]) if (m?.ready) m.on = min(1, m.on + v.dt * 0.9);
    const reel = maps.reels; if (reel?.v) { const use = ma === reel || mb === reel; if (use && reel.v.paused && !reel.wait) { reel.wait = true; reel.v.play().then(() => { reel.wait = false; }, () => setTimeout(() => { reel.wait = false; }, 3000)); } else if (!use && !reel.v.paused) reel.v.pause();
      if (use && reel.fresh && reel.v.readyState >= 2) { reel.fresh = false; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, reel.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, reel.v); gl.generateMipmap(gl.TEXTURE_2D); } }

    const dist = 10 * v.zoom, eye = [v.px * 0.9, v.py * 0.55 + 0.15, dist], fl = 1 / tan(0.315), asp = W / H;
    const proj = new Float32Array([fl / asp, 0, 0, 0, 0, fl, 0, 0, -v.cx, -v.cy, -(60 + 0.5) / 59.5, -1, 0, 0, -60 / 59.5, 0]);
    const vp = mul(proj, look(eye, [v.px * 0.2, v.py * 0.1, 0]));
    gl.bindVertexArray(vao); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const mesh = (p) => { for (let r = 0; r < 2; r++) { gl.uniform1i(p.u.uR, r); p.each?.(r); gl.drawElements(gl.TRIANGLES, ib.length, gl.UNSIGNED_SHORT, 0); } };
    gl.useProgram(pDepth); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); gl.uniform1i(pDepth.u.uD, 0); gl.uniformMatrix4fv(pDepth.u.uVP, false, lightVP); mesh(pDepth); gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.useProgram(pMain); gl.bindFramebuffer(gl.FRAMEBUFFER, T.m); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = pMain.u; gl.uniform1i(u.uD, 0); gl.uniform1i(u.uSh, 1); gl.uniform1i(u.uA, 2); gl.uniform1i(u.uB, 3);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shT);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, ma?.t || null); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, mb?.t || ma?.t || null);
    gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniformMatrix4fv(u.uL, false, lightVP); gl.uniform3fv(u.uEye, eye); { const fa = A.fog || [0.5, 10], fb = B.fog || [0.5, 10]; gl.uniform2f(u.uFog, dist + mix(fa[0], fb[0], K), dist + mix(fa[1], fb[1], K)); }
    pMain.each = (r) => {
      const [pA, lA] = pitch(A, total.a[r]), [pB, lB] = pitch(B, total.b[r] || 1), off = r * 5;
      gl.uniform4f(u.uPa, pA, lA, A.down || 0, off); gl.uniform4f(u.uPb, pB, lB, B.down || 0, off);
      gl.uniform4f(u.uM, ma?.ready ? ma.on * A.show[r] : 0, mb?.ready ? mb.on * B.show[r] : 0, A.speed ? -A.speed[r] * (v.t + v.p * 4) : 0, B.speed ? -B.speed[r] * (v.t + v.p * 4) : 0);
    };
    mesh(pMain);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.m); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.s.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty);
    quad(pDown, T.a.f, T.a.w, T.a.h, T.s.t, (x) => gl.uniform1f(x.uK, 0.84));
    quad(pBlur, T.b.f, T.b.w, T.b.h, T.a.t, (x) => gl.uniform2f(x.uDir, 1, 0)); quad(pBlur, T.a.f, T.a.w, T.a.h, T.b.t, (x) => gl.uniform2f(x.uDir, 0, 1));
    quad(pDown, T.c.f, T.c.w, T.c.h, T.a.t, (x) => gl.uniform1f(x.uK, 0));
    quad(pBlur, T.d.f, T.d.w, T.d.h, T.c.t, (x) => gl.uniform2f(x.uDir, 1.4, 0)); quad(pBlur, T.c.f, T.c.w, T.c.h, T.d.t, (x) => gl.uniform2f(x.uDir, 0, 1.4));
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.a.t); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T.c.t);
    const balls = v.balls ?? 1; quad(pOut, balls > 0 ? T.f.f : null, W, H, T.s.t, (x) => { gl.uniform1i(x.uG, 1); gl.uniform1i(x.uH, 2); gl.uniform4f(x.uBg, v.glow ?? 1, 0, 0, opaque ? 1 : 0); gl.uniform2f(x.uC, v.cx * 0.5 + 0.5, v.cy * 0.5 + 0.5); gl.uniform1f(x.uTm, v.t); });
    if (!(balls > 0)) return;
    // the glass balls bend the finished picture
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.f.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pBall); gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.f.t);
    const w = pBall.u; gl.uniform1i(w.uT, 0); gl.uniform2f(w.uPx, 1 / W, 1 / H); gl.uniform2f(w.uS, opaque ? 0 : 1, 0); const z = 1 / sqrt(v.zoom);
    BALLS[a].forEach((m, i) => {
      const n = BALLS[same ? a : b][i], k = same ? 0 : ease(0, 1, clamp(K * 1.3 - i * 0.1)), grow = ease(i * 0.12, 0.55 + i * 0.12, v.g) * balls; if (grow <= 0) return;
      const size = mix(m[2], n[2], k) * z * grow * (1 + 0.05 * sin(PI * k)), near = 0.5 + size * 3;
      const x = mix(m[0], n[0], k) * z + 0.025 * sin(v.t * 0.7 + i * 2.1) - v.px * 0.05 * near, y = mix(m[1], n[1], k) * z + 0.03 * cos(v.t * 0.55 + i * 1.7) - v.py * 0.05 * near + (i % 2 ? 0.14 : -0.14) * sin(PI * k) + (v.d || 0) * 0.16 * near;
      gl.uniform4f(w.uC, v.cx + x / as, v.cy + y, size / as, size); gl.uniform1f(w.uA, min(1, grow * 1.6)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  };
  return { gl, size, draw, load, maps, get w() { return W; }, get h() { return H; } };
}

/* ---------------------------------------------------------------- render loop of one canvas */
const ptr = { x: 0, y: 0 };
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { ptr.x = (e.clientX / innerWidth) * 2 - 1; ptr.y = -((e.clientY / innerHeight) * 2 - 1); } }, { passive: true });

function run(canvas, opts, frame) {
  const eng = create(canvas, opts);
  if (!eng) return null;
  let q = 1, on = false, raf = 0, last = 0, sum = 0, n = 0, before = 0, settled = false, t = opts.t0 || 0, px = 0, py = 0, born = 0;
  addEventListener("introend", () => { born = 0; }); // the opening titles just lifted: start the ribbon's entrance now
  const fit = () => {
    const r = canvas.getBoundingClientRect(); if (!r.width) return;
    const cap = small.matches ? 1.6 : 1.5, d = min(devicePixelRatio || 1, cap) * q, area = r.width * r.height * d * d, k = d * min(1, sqrt(3.4e6 / area));
    eng.size(max(2, Math.round(r.width * k)), max(2, Math.round(r.height * k)));
  };
  const step = (now) => {
    raf = on ? requestAnimationFrame(step) : 0;
    const dt = clamp((now - last) / 1000 || 0.016, 0, 0.1); last = now; t += min(dt, 0.05) * SLOW; born ||= now;
    // A device that cannot keep up gets fewer pixels, not fewer frames. If fewer pixels did not help (a phone in
    // low power mode, say, where the browser itself draws less often), the sharp picture comes back for good.
    if (!settled && now - born > 1500 && dt < 0.1) {
      sum += dt;
      if (++n === 40) {
        const avg = sum / n; sum = n = 0;
        if (before && avg > before * 0.9) { q = min(1, q / 0.8); settled = true; fit(); }
        else if (avg > 0.024 && q > 0.5) { before = avg; q *= 0.8; fit(); }
        else before = 0;
      }
    }
    const e = 1 - exp(-dt * 1.8); px += (ptr.x - px) * e; py += (ptr.y - py) * e;
    const v = frame({ dt, t, now: (now - born) / 1000 }); if (!v) return;
    eng.draw({ dt, t, px: px * (v.par ?? 1), py: py * (v.par ?? 1), g: 1, zoom: 1, cx: 0, cy: 0, p: 0, ...v });
    if (!canvas.classList.contains("on")) canvas.classList.add("on");
  };
  const set = (v) => { if (v === on) return; on = v; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
  let seen = false; const sync = () => set(seen && !document.hidden);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); if (!seen) eng.maps.reels?.v?.pause(); }, { rootMargin: "10% 0px" }).observe(canvas);
  document.addEventListener("visibilitychange", sync);
  new ResizeObserver(fit).observe(canvas); fit();
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); set(false); opts.lost?.(); });
  canvas.ribbon = { eng, step: (at) => step(at ?? performance.now()), get q() { return q; } };
  return eng;
}

/* ---------------------------------------------------------------- home hero: the scroll film */
const film = document.querySelector("[data-film]");
if (film) {
  const card = film.querySelector(".hero__card"), canvas = film.querySelector("canvas"), slides = [...film.querySelectorAll(".hero__slide")], acts = [...film.querySelectorAll("[data-act]")], last = ACTS.length - 1, REST = 0.3; // the last act holds for a moment before the page moves on
  const still = () => { film.classList.add("is-still"); const i = film.querySelector("[data-still]"); if (i) { i.src = i.dataset.still; i.hidden = false; } };
  let target = 0, p = 0, cur = -1;
  const read = () => { const r = film.getBoundingClientRect(), h = r.height - card.offsetHeight - 20; target = h > 0 ? clamp((-r.top / h) * (last + REST), 0, last) : 0; };
  const text = () => {
    const k = clamp(Math.round(p), 0, last);
    acts.forEach((b, i) => b.style.setProperty("--k", clamp(p - i).toFixed(3)));
    if (k === cur) return; cur = k;
    slides.forEach((s, i) => { s.classList.toggle("is-on", i === k); s.toggleAttribute("aria-hidden", i !== k); });
    acts.forEach((b, i) => { b.classList.toggle("is-on", i + 1 === k); b.setAttribute("aria-current", i + 1 === k ? "step" : "false"); });
  };
  const go = (i) => { const r = film.getBoundingClientRect(), y = r.top + scrollY + ((r.height - card.offsetHeight - 20) * i) / (last + REST); if (window.msm?.lenis) window.msm.lenis.scrollTo(y, { duration: 2.8, easing: (t) => ease(0, 1, t) }); else scrollTo({ top: y, behavior: "smooth" }); };
  if (reduce) still();
  else {
    const ok = run(canvas, { opaque: true, lost: still }, ({ dt, now }) => {
      read(); const pull = (target - p) * (1 - exp(-dt * 3.2)), most = dt * 0.9; p += clamp(pull, -most, most); text(); if (abs(target - p) < 0.0004) p = target;
      const g = ease(0, 1, now / 3.4), tall = innerWidth / innerHeight < 0.9, wide = clamp((innerWidth / innerHeight - 0.9) / 0.8);
      return { p, g, load: now > 1.6 || p > 0.02, zoom: tall ? mix(1.6, 1.36, ss(0.2, 1, p)) : mix(1.2, 1, wide), cx: tall ? 0 : mix(0.2, 0.36, wide) * (1 - 0.55 * ss(0.4, 1, p)), cy: tall ? mix(0.34, 0.5, ss(3.1, 4, p)) : 0.1 };
    });
    if (!ok) still();
    else {
      read(); text();
      acts.forEach((b, i) => b.addEventListener("click", () => go(i + 1)));
      film.classList.add("is-live");
    }
  }
}

/* ---------------------------------------------------------------- one act on other pages */
document.querySelectorAll("canvas[data-ribbon]").forEach((c) => {
  if (reduce) return c.remove();
  const i = max(0, ACTS.findIndex((a) => a.name === c.dataset.ribbon)), o = c.dataset, num = (k, d) => (o[k] === undefined ? d : +o[k]);
  const start = () => run(c, { opaque: false, t0: 2, lost: () => c.remove() }, ({ now }) => {
    const r = c.getBoundingClientRect(), tall = (c.classList.contains("phead__gl") ? column : small).matches, d = clamp((r.top + r.height / 2 - innerHeight / 2) / innerHeight, -1, 1);
    return { p: i, hold: true, d: -d, g: ease(0, 1, now / 3.4), balls: c.classList.contains("phead__gl") ? 1 : 0.0001, zoom: num(tall ? "zoomSm" : "zoom", tall ? 1.4 : 1), cx: num(tall ? "xSm" : "x", 0), cy: num(tall ? "ySm" : "y", 0), glow: 0.8 };
  }) || c.remove();
  new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); start(); } }, { rootMargin: "40% 0px" }).observe(c);
});

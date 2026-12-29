// gear.js: the machines of the modern look, built from smooth parts, and the shaders that light them.
// "hardware" is realistic equipment in dark metal. "glass" is a set of see-through holograms. Both have the same 14 machine types.
(function (root) {
  'use strict';
  const PI = Math.PI;

  // ---------- parts. Every vertex: position 3, normal 3, face position and face size 4, material and part number 2 ----------
  // Materials: 0 painted metal, 1 servers, 2 drives, 3 network ports, 4 screen, 5 light, 6 dark plastic, 7 steel, 8 vents, 9 keys, 10 tapes, 11 paper, 12 vault door, 13 force field
  function Mesh() {
    const out = []; let part = 0, hi = 0, wide = 0;
    const put = (p, n, u, m) => { hi = Math.max(hi, p[1]); wide = Math.max(wide, Math.abs(p[0]), Math.abs(p[2])); out.push(...p, ...n, ...u, m, part); };
    const quad = (a, b, c, d, m) => { for (const v of [a, b, c, a, c, d]) put(v[0], v[1], v[2], m); };
    const me = {
      // a box with rounded edges. mat can be one number or { f: front, k: back, s: sides, t: top, d: the rest }
      box(cx, y0, cz, w, h, d, r = .05, mat = 0) {
        part++; const H = [w / 2, h / 2, d / 2], c = [cx, y0 + h / 2, cz], M = typeof mat === 'number' ? { d: mat } : mat; r = Math.min(r, H[0], H[1], H[2]);
        for (const [n, u, v, k] of [[[0, 0, 1], [1, 0, 0], [0, 1, 0], 'f'], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], 'k'], [[1, 0, 0], [0, 0, -1], [0, 1, 0], 's'], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], 's'], [[0, 1, 0], [1, 0, 0], [0, 0, -1], 't'], [[0, -1, 0], [1, 0, 0], [0, 0, 1], 'b']]) {
          const len = a => Math.abs(a[0]) * H[0] + Math.abs(a[1]) * H[1] + Math.abs(a[2]) * H[2], U = len(u), V = len(v), N = len(n), gu = [-U, -U + r, U - r, U], gv = [-V, -V + r, V - r, V], m = M[k] === undefined ? M.d || 0 : M[k];
          const at = (i, j) => { const p = [0, 1, 2].map(q => n[q] * N + u[q] * gu[i] + v[q] * gv[j]), e = p.map((x, q) => Math.max(-(H[q] - r), Math.min(H[q] - r, x))), o = p.map((x, q) => x - e[q]), l = Math.hypot(...o) || 1, no = o.map(x => x / l); return [p.map((x, q) => c[q] + e[q] + no[q] * r), no, [gu[i] + U, gv[j] + V, 2 * U, 2 * V]]; };
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), m);
        }
        return me;
      },
      // a round part with softened edges, standing up (axis y) or facing the front (axis z)
      round(cx, y0, cz, r, h, seg = 28, mat = 0, cap = mat, b = .05, axis = 'y') {
        part++; b = Math.min(b, r * .5, h * .5); const turn = p => axis === 'y' ? p : [p[0], -p[2], p[1]], put3 = p => { const q = turn(p); return [q[0] + cx, q[1] + y0, q[2] + cz]; };
        const prof = [[0, 0, 0, -1, 1], [r - b, 0, 0, -1, 1], [r, b, 1, 0, 0], [r, h - b, 1, 0, 0], [r - b, h, 0, 1, 1], [0, h, 0, 1, 1]];
        for (let i = 0; i < seg; i++) for (let j = 0; j < 5; j++) {
          const V = (k, q) => { const a = k / seg * 2 * PI, P = prof[q], isCap = j === 0 || j === 4, c = Math.cos(a), s = Math.sin(a); return [put3([P[0] * c, P[1], P[0] * s]), turn([P[2] * c, P[3], P[2] * s]), isCap ? [P[0] * c + r, r - P[0] * s, 2 * r, 2 * r] : [k / seg * 2 * PI * r, P[1], 2 * PI * r, h]]; };
          quad(V(i, j), V(i, j + 1), V(i + 1, j + 1), V(i + 1, j), j === 0 || j === 4 ? cap : mat);
        }
        return me;
      },
      ring(cx, cy, cz, R, r, mat = 0, axis = 'y', from = 0, to = 1, seg = 36, sub = 10) {
        part++; for (let i = 0; i < seg; i++) for (let j = 0; j < sub; j++) {
          const V = (a, b) => { const A = (from + (to - from) * a / seg) * 2 * PI, B = b / sub * 2 * PI, x = Math.cos(A), y = Math.sin(A), k = R + r * Math.cos(B), n = axis === 'y' ? [x * Math.cos(B), Math.sin(B), -y * Math.cos(B)] : [x * Math.cos(B), y * Math.cos(B), Math.sin(B)], p = axis === 'y' ? [cx + x * k, cy + r * Math.sin(B), cz - y * k] : [cx + x * k, cy + y * k, cz + r * Math.sin(B)]; return [p, n, [a / seg, b / sub, 1, 1]]; };
          quad(V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1), mat);
        }
        return me;
      },
      ball(cx, cy, cz, r, mat = 0, flat = 1, seg = 24, rows = 14) {
        part++; for (let i = 0; i < seg; i++) for (let j = 0; j < rows; j++) { const V = (a, b) => { const A = a / seg * 2 * PI, B = b / rows * PI, n = [Math.sin(B) * Math.cos(A), -Math.cos(B), -Math.sin(B) * Math.sin(A)]; return [[cx + n[0] * r, cy + n[1] * r * flat, cz + n[2] * r], n, [a / seg, b / rows, 1, 1]]; }; quad(V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1), mat); }
        return me;
      },
      // a cut crystal: flat sides, pointed at both ends
      gem(cx, y0, cz, r, h, mat = 0, sides = 6) {
        part++; const rows = [[0, 0], [r * .78, h * .24], [r, h * .5], [r * .8, h * .76], [0, h]];
        for (let i = 0; i < sides; i++) for (let j = 0; j < 4; j++) {
          const P = (k, q) => { const a = (k + (q % 2) * .5) / sides * 2 * PI; return [cx + rows[q][0] * Math.cos(a), y0 + rows[q][1], cz - rows[q][0] * Math.sin(a)]; };
          for (const T of j % 2 ? [[P(i, j), P(i + 1, j), P(i + 1, j + 1)], [P(i, j), P(i + 1, j + 1), P(i, j + 1)]] : [[P(i, j), P(i + 1, j), P(i, j + 1)], [P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]]) { const [a, b, c] = T, e = b.map((x, q) => x - a[q]), f = c.map((x, q) => x - a[q]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n); if (l < 1e-6) continue; const N = n.map(x => x / l); for (const v of T) put(v, N, [0, 0, 1, 1], mat); }
        }
        return me;
      },
      done: () => ({ data: out, h: hi, w: wide * 2 })
    };
    return me;
  }

  // ---------- realistic hardware ----------
  // One rack: steel frame, a front (and back) panel, a light along the top edge, and feet.
  const rack = (m, x, z, w, h, d, front, y = 0) => m.box(x, y + .06, z, w, h - .06, d, .045, { d: 0, s: 8 }).box(x, y + .16, z + d / 2, w - .16, h - .34, .05, .015, front).box(x, y + .16, z - d / 2, w - .16, h - .34, .05, .015, 8).box(x, y + h - .13, z + d / 2 + .005, w - .2, .045, .05, .015, 5).box(x, y, z, w - .14, .07, d - .14, .02, 6);
  const HARD = {
    pc: m => m.box(0, 0, 0, 1.3, .05, .95, .02, 6).box(.05, .05, -.12, .4, .03, .26, .012, 7).box(.05, .06, -.18, .07, .3, .05, .02, 7).box(.05, .28, -.14, 1.02, .62, .055, .02, { d: 6, f: 4 }).box(.05, .05, .24, .66, .035, .22, .012, { d: 6, t: 9 }).box(-.53, .05, -.12, .17, .56, .5, .02, { d: 0, f: 1, s: 0 }).box(-.53, .56, .125, .1, .02, .02, .008, 5),
    hub: m => rack(m, 0, 0, 1.75, 1.3, 1.15, 3).box(0, 1.3, 0, .5, .08, .5, .03, 6).round(0, 1.38, 0, .07, .3, 14, 5, 5, .02),
    core: m => { rack(m, -.62, 0, 1.2, 2.7, 1.7, 3); rack(m, .62, 0, 1.2, 2.7, 1.7, 3); m.box(0, 2.72, 0, 2.5, .16, .7, .03, 7).box(0, 2.76, .35, 2.2, .06, .04, .015, 5); },
    gateway: m => { rack(m, -1.2, 0, 1, 3.1, 1.15, 1); rack(m, 1.2, 0, 1, 3.1, 1.15, 1); m.box(0, 3.12, 0, 3.5, .34, 1.25, .06, { d: 0, f: 8, k: 8 }).box(0, 3.24, .63, 3.1, .07, .04, .015, 5).box(0, 3.24, -.63, 3.1, .07, .04, .015, 5).box(0, 0, 0, 1.4, .05, 1.1, .02, 0).box(0, .05, .5, 1.3, .025, .05, .01, 5); },
    web: m => rack(m, 0, 0, 1.45, 3, 1.5, 1),
    mail: m => { rack(m, 0, 0, 1.9, 2, 1.45, 2); m.box(0, 2, 0, 1.3, .22, 1, .04, { d: 0, f: 1 }); },
    vpn: m => { rack(m, 0, 0, 1.45, 2.1, 1.35, 1); m.box(0, 2.1, 0, 1.2, .24, .95, .04, { d: 0, f: 3 }); for (const x of [-.48, .48]) m.round(x, 2.34, -.3, .03, .75, 10, 6, 6, .01).ball(x, 3.1, -.3, .05, 5); },
    file: m => rack(m, 0, 0, 1.6, 3.6, 1.6, 2),
    app: m => { rack(m, -.5, 0, .92, 3.9, 1.55, 1); rack(m, .5, 0, .92, 3.2, 1.55, 1); },
    db: m => { for (let i = 0; i < 3; i++) m.box(0, .06 + i * 1.02, 0, 1.9, .9, 1.8, .06, { d: 0, s: 8 }).box(0, .14 + i * 1.02, .9, 1.7, .74, .05, .015, 2).box(0, .96 + i * 1.02, .84, 1.7, .05, .06, .015, i < 2 ? 5 : 0); m.box(0, .3, 0, 1.7, 2.4, 1.6, .02, 6).box(0, 0, 0, 1.75, .07, 1.65, .02, 6).box(0, 2.95, .905, 1.5, .04, .04, .01, 5); },
    print: m => m.box(0, 0, 0, 1.45, .42, 1.1, .05, { d: 6, f: 8 }).box(0, .42, 0, 1.45, .5, 1.1, .07, 0).box(0, .92, -.05, 1.35, .16, .95, .05, 6).box(.42, .8, .53, .42, .16, .06, .015, { d: 6, f: 4 }).box(-.15, .74, .62, .8, .015, .5, .005, 11).box(0, .4, .54, 1.2, .025, .04, .01, 5).box(0, 1.06, -.42, .9, .26, .02, .008, 11),
    backup: m => { rack(m, -.56, 0, 1.08, 2.5, 1.5, 10); rack(m, .56, 0, 1.08, 2.5, 1.5, 10); },
    login: m => { rack(m, 0, 0, 1.9, 4.3, 1.7, 1); m.box(0, 1.5, .9, 1.2, 1.4, .12, .05, 0).ring(0, 2.35, .98, .3, .035, 5, 'z').ball(0, 2.35, .95, .15, 6).box(0, 1.65, .97, .5, .34, .03, .01, 9).box(0, 4.3, 0, 1.3, .3, 1.1, .06, 0).box(0, 4.42, .55, 1.05, .06, .04, .015, 5); },
    jewel: m => {
      m.box(0, 0, 0, 4.4, .22, 3.2, .06, 0).box(0, .22, 0, 4, .05, 2.9, .02, 6).box(0, .13, 1.6, 4, .05, .03, .01, 5).box(0, .27, 0, 3.8, 3.9, 2.6, .16, { d: 0, s: 8 }).box(0, 4.17, 0, 3.3, .2, 2.1, .06, 0).box(0, 4.23, 1.05, 2.9, .07, .05, .015, 5);
      m.round(0, 2.2, 1.28, 1.52, .16, 48, 7, 7, .05, 'z').round(0, 2.2, 1.42, 1.32, .16, 48, 7, 12, .05, 'z').ring(0, 2.2, 1.47, 1.42, .045, 5, 'z', 0, 1, 56).ring(0, 2.2, 1.78, .52, .05, 7, 'z').round(0, 2.2, 1.56, .16, .28, 20, 7, 7, .03, 'z');
      for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI + .3; for (const k of [.2, .3, .4, .5]) m.ball(Math.cos(a) * k, 2.2 + Math.sin(a) * k, 1.78, .05, 7, 1, 8, 6); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; m.round(Math.cos(a) * 1.12, 2.2 + Math.sin(a) * 1.12, 1.56, .07, .07, 12, 7, 7, .02, 'z'); }
      m.box(-1.95, 1.2, 1.3, .12, 1.9, .14, .04, 7);
    }
  };

  // ---------- glass holograms: simple shapes you can tell apart from far away. Material 5 parts are the lit core ----------
  const GLASS = {
    pc: m => m.box(0, 0, 0, 1, .92, 1, .16).box(0, .26, 0, .4, .4, .4, .08, 5),
    hub: m => m.round(0, 0, 0, .95, .34, 36, 0, 0, .1).ring(0, .72, 0, .68, .07).ball(0, 1.05, 0, .2, 5).round(0, .34, 0, .06, .6, 12, 5),
    core: m => m.round(0, 0, 0, 1.35, .42, 44, 0, 0, .12).ring(0, .95, 0, 1.18, .09).ring(0, 1.55, 0, .9, .08).ball(0, 1.6, 0, .55).ball(0, 1.6, 0, .24, 5).round(0, .4, 0, .08, .7, 12, 5),
    gateway: m => m.box(0, 0, 0, 2.7, .3, 1.1, .12).ring(0, 1.95, 0, 1.5, .2, 0, 'z', 0, 1, 48, 14).ring(0, 1.95, 0, 1.18, .035, 5, 'z', 0, 1, 48),
    web: m => m.round(0, 0, 0, .72, .28, 32, 0, 0, .1).ball(0, 1.4, 0, .98).ring(0, 1.4, 0, 1, .03, 5).ring(0, 1.4, 0, 1, .02, 5, 'z').ball(0, 1.4, 0, .3, 5),
    mail: m => { m.box(0, .3, 0, 1.95, 1.3, .55, .14).round(0, 0, 0, .55, .22, 28, 0, 0, .08); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) m.ball(s * (.86 - i * .098), 1.46 - i * .072, .3, .04, 5, 1, 10, 6); },
    vpn: m => m.box(0, 0, 0, 1.5, 1.35, .95, .18).ring(0, 1.35, 0, .48, .12, 0, 'z', 0, .5, 26, 12).ball(0, .75, .1, .2, 5).box(0, .36, .1, .11, .36, .11, .04, 5),
    file: m => { for (let i = 0; i < 4; i++) m.box(0, i * .82, 0, 1.55, .68, 1.55, .13).box(0, .28 + i * .82, 0, .95, .08, .95, .03, 5); },
    app: m => m.box(-.5, 0, 0, .86, 3.7, 1.35, .15).box(.5, 0, 0, .86, 2.9, 1.35, .15).box(-.5, .3, 0, .12, 3, .12, .05, 5).box(.5, .3, 0, .12, 2.2, .12, .05, 5),
    db: m => { for (let i = 0; i < 3; i++) m.round(0, i * 1, 0, .98, .84, 40, 0, 0, .12).round(0, .38 + i, 0, .5, .08, 28, 5, 5, .02); },
    print: m => m.box(0, 0, 0, 1.4, .8, 1.05, .14).box(0, .8, -.12, .95, .55, .06, .02).box(0, .3, 0, .8, .1, .5, .04, 5),
    backup: m => { for (const x of [-.55, .55]) m.round(x, 0, 0, .5, 2.2, 32, 0, 0, .14).round(x, .3, 0, .1, 1.6, 12, 5); },
    login: m => m.round(0, 0, 0, .95, .32, 36, 0, 0, .1).box(0, .32, 0, 1.15, 3.2, 1.15, .2).ring(0, 1.6, 0, 1.12, .06).ring(0, 2.6, 0, 1.12, .06).ball(0, 4, 0, .34).ball(0, 2.1, 0, .3, 5).round(0, .5, 0, .06, 2.8, 12, 5),
    jewel: m => m.round(0, 0, 0, 1.75, .3, 48, 0, 0, .1).ring(0, .55, 0, 1.45, .05, 5).gem(0, .95, 0, 1.35, 4.1).gem(0, 2, 0, .55, 2, 5)
  };

  const FIELD = m => m.box(0, 0, 0, 1, 1, 1, .1, 13), SHELF = m => m.box(0, 0, 0, 1.12, 2.5, 1.3, .04, { d: 0, s: 8 }).box(0, .12, .65, .98, 2.2, .05, .015, 1);
  function models(style) { const out = {}; for (const [k, f] of Object.entries(style === 'glass' ? GLASS : HARD)) { const m = Mesh(); f(m); out[k] = m.done(); } return out; }
  const one = f => { const m = Mesh(); f(m); return m.done().data; };

  // ---------- shaders ----------
  const VERT = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aU;layout(location=3) in vec2 aM;layout(location=4) in vec3 iP;layout(location=5) in vec3 iS;layout(location=6) in float iR;layout(location=7) in vec3 iC;layout(location=8) in vec4 iF;
    uniform mat4 uVP;uniform float uFlip;out vec3 vN,vW,vC;out vec4 vU;flat out vec2 vM;flat out vec4 vF;flat out float vCut;
    void main(){float c=cos(iR),s=sin(iR);vec3 l=aP*iS,n=normalize(aN/iS);vW=vec3(l.x*c+l.z*s,l.y,-l.x*s+l.z*c)+iP;vN=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);vC=iC;vU=aU;vM=aM;vF=iF;vCut=1e4;if(iF.w>50.){vF.w=1.;vCut=iF.w-100.;}gl_Position=uVP*vec4(vW.x,vW.y*uFlip,vW.z,1.);}`;
  // The room the machines stand in: dark, with long soft lights on the ceiling. Metal and glass reflect it.
  const ROOM = `uniform vec3 uBg,uEye,uCol;uniform float uFar,uT;const vec3 SUN=vec3(.349,.857,.379);
    vec3 fog(vec3 c,vec3 w){float d=length(w-uEye);return mix(c,uBg,clamp((d-uFar)/62.,0.,.92));}
    vec3 room(vec3 d,float r){float y=max(d.y,.0);vec2 q=d.xz/(d.y+.35);float soft=.05+r*.55,s=1.-smoothstep(.1,.1+soft,abs(fract(q.x*.55+.2)-.5));s*=1.-smoothstep(1.2,2.6,abs(q.y));vec3 c=uBg*1.4+vec3(.03,.034,.037)*(d.y*.5+.5);c+=vec3(.86,.96,1.)*s*smoothstep(.02,.4,y)*(.62-.42*r);c+=uCol*exp(-abs(d.y-.03)*7.)*.16;return c;}`;
  const SHADOW = `uniform highp sampler2DShadow uSh;uniform mat4 uSun;uniform float uSoft;
    float shade(vec3 w,vec3 n){if(uSoft<.5)return 1.;vec4 p=uSun*vec4(w+n*.05,1.);vec3 q=p.xyz*.5+.5;if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;q.z-=.0009;float s=0.;for(int i=0;i<8;i++){float a=float(i)*2.4;s+=texture(uSh,vec3(q.xy+vec2(cos(a),sin(a))*(.35+float(i)*.18)/2048.,q.z));}return s/8.;}`;
  const SRC = {
    depth: [VERT, `void main(){}`],
    solid: [VERT, `in vec3 vN,vW,vC;in vec4 vU;flat in vec2 vM;flat in vec4 vF;flat in float vCut;uniform float uFlip,uDim;${ROOM}${SHADOW}out vec4 o;
      float h1(float n){return fract(sin(n*91.7)*4375.55);}float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
      float bx(vec2 p,vec2 h,float s){vec2 d=abs(p)-h;return 1.-smoothstep(-s,s,max(d.x,d.y));}
      float led(vec2 p,float r,float s){return (1.-smoothstep(r-s,r+s,length(p)))*min(1.,r/s*1.6);}
      void main(){
        if(vW.y>vCut)discard;int m=int(vM.x+.5);vec3 N=normalize(vN),V=normalize(vec3(uEye.x,uEye.y*uFlip,uEye.z)-vW);float NV=max(dot(N,V),.001);vec2 u=vU.xy,z=vU.zw;float s=max(fwidth(u.x),fwidth(u.y))*.75+1e-4,near=1.-smoothstep(.025,.075,s);
        float seed=vF.z*37.+vM.y*3.1,dead=1.-vF.w,on=vF.w*(.35+vF.y*1.5),beat=.72+.28*sin(uT*3.4+vF.z*9.);
        vec3 alb=vec3(.115,.124,.134),glow=vec3(0.);float ro=.4,me=.55;
        if(m==1){float R=.2,id=floor(u.y/R),f=(fract(u.y/R)-.5)*R,face=bx(vec2(u.x-z.x*.5,f),vec2(z.x*.5-.02,.084),s);alb=mix(vec3(.014),vec3(.125,.134,.144),face);
          float slot=smoothstep(-.2,.5,sin(u.x*95.))*step(z.x*.34,u.x)*step(u.x,z.x-.1);alb*=1.-.6*slot*near*step(.35,h2(vec2(id,seed)));
          float a=step(.12,h2(vec2(id,floor(uT*(1.5+h1(id+seed)*3.)))));glow=vC*(led(vec2(u.x-.1,f),.02,s)*(.5+a)+led(vec2(u.x-.17,f),.016,s)*a*.8)*on*2.6;ro=.38;}
        else if(m==2){vec2 c=vec2(.145,.42),id=floor(u/c),f=(fract(u/c)-.5)*c;float face=bx(f,vec2(.062,.19),s);alb=mix(vec3(.014),vec3(.14,.15,.16),face);alb+=vec3(.16)*bx(f-vec2(0.,.12),vec2(.045,.022),s)*face;
          float a=step(.3,h2(id+floor(uT*(1.+h2(id)*4.))+seed));glow=vC*led(f+vec2(0.,.15),.017,s)*(.35+a)*on*2.6;ro=.33;}
        else if(m==3){float R=.27,id=floor(u.y/R),f=(fract(u.y/R)-.5)*R;alb=mix(vec3(.014),vec3(.125,.134,.144),bx(vec2(u.x-z.x*.5,f),vec2(z.x*.5-.02,.118),s));float c=.115,k=floor(u.x/c),g=(fract(u.x/c)-.5)*c;float in_=step(.12,u.x)*step(u.x,z.x-.12);
          float port=bx(vec2(g,f+.025),vec2(.042,.04),s)*in_;alb=mix(alb,vec3(.004),port);alb+=vec3(.1)*(bx(vec2(g,f+.025),vec2(.05,.048),s)*in_-port);float used=step(.3,h2(vec2(k,id)+seed)),a=step(.35,h2(vec2(k,id)+floor(uT*(3.+h2(vec2(k,id))*7.))));glow=vC*led(vec2(g,f-.062),.015,s)*in_*used*(.4+a)*on*2.8;}
        else if(m==4){vec2 q=u/z;float in_=bx(q-.5,vec2(.475,.45),s*1.4/min(z.x,z.y));alb=vec3(.01);ro=.12;me=.2;float R=1.-q.y,L=vF.w<.5?0.:1.;vec3 c=vC*.1;
          c+=vC*.55*step(R,.12)*step(.05,R);float ln=floor(R*13.),len=.12+.28*h2(vec2(ln+floor(uT*.35),seed));c+=vC*.5*step(.2,R)*step(R,.9)*step(.06,q.x)*step(q.x,.06+len)*bx(vec2(0.,fract(R*13.)-.5),vec2(1.,.24),s*9.);
          float gx=(q.x-.54)/.4,wv=.42+.16*sin(gx*9.+uT*1.1+seed)+.09*sin(gx*23.-uT*1.7);if(gx>0.&&gx<1.){float gy=(q.y-.12)/.62,d=abs(gy-wv);c+=vC*(1.-smoothstep(.0,.06+s*3.,d))*1.1+vC*.16*step(gy,wv)*step(0.,gy);}
          if(L<.5){vec2 k=(q-.5)*vec2(z.x/z.y,1.);c=vC*.14+vC*1.3*(bx(k+vec2(0.,.08),vec2(.17,.14),s*2.)+(1.-smoothstep(.03,.05+s,abs(length(k-vec2(0.,.08))-.11)))*step(.08,k.y));}
          glow=c*in_*(.9+vF.x*.7*beat);}
        else if(m==5){alb=vec3(.02);glow=vC*(dead>.5?.35+.65*step(.5,fract(uT*.8)):1.15+vF.x*1.1*beat);}
        else if(m==6){alb=vec3(.045,.048,.052);ro=.55;me=.1;}
        else if(m==7){alb=vec3(.26,.275,.29);ro=.3+.08*near*(h2(vec2(floor(u.y*160.),1.))-.5);me=1.;}
        else if(m==8){float f=fract(u.y/.16),in_=step(.12,u.x)*step(u.x,z.x-.12)*step(.16,u.y)*step(u.y,z.y-.16);alb*=1.-.55*in_*smoothstep(.0,.2,f)*smoothstep(.75,.5,f)*near;}
        else if(m==9){vec2 c=vec2(z.x/11.,z.y/3.6),f=fract(u/c)-.5;alb=mix(vec3(.012),vec3(.09),bx(f,vec2(.38,.36),s/min(c.x,c.y)));ro=.6;me=.05;glow=vC*.05*near;}
        else if(m==10){vec2 c=vec2(.2,.125),id=floor(u/c),f=(fract(u/c)-.5)*c;float face=bx(f,vec2(.082,.045),s);alb=mix(vec3(.006),vec3(.05)+.09*h2(id+seed),face);glow=vC*face*.1*step(.6,h2(id*1.7+seed))*on*2.;float arm=z.x*(.5+.42*sin(uT*.6+seed));glow+=vC*exp(-abs(u.x-arm)*14.)*.5*on;ro=.15;}
        else if(m==11){alb=vec3(.62);ro=.9;me=0.;}
        else if(m==12){vec2 p=u-z*.5;float r=length(p)/(z.x*.5);alb=vec3(.24,.255,.27);me=1.;ro=.26+.1*sin(atan(p.y,p.x)*220.)*near;float gr=1.-smoothstep(.006,.016+s,abs(fract(r*4.)-.5)*.25);alb*=1.-.6*gr;glow=vC*(1.-smoothstep(.01,.03+s,abs(r-.62)))*.55;}
        float sh=shade(vW,N),kd=max(dot(N,SUN),0.)*sh;vec3 F0=mix(vec3(.04),alb*3.2+.05,me),R=reflect(-V,N),H=normalize(SUN+V);float fr=pow(1.-NV,5.);
        vec3 F=F0+(max(vec3(1.-ro),F0)-F0)*fr;float a=ro*ro,nh=max(dot(N,H),0.),D=a*a/(3.14*pow(nh*nh*(a*a-1.)+1.,2.));
        float fill=max(dot(N,normalize(vec3(-.7,.35,.62))),0.);
        vec3 c=alb*(1.-me*.45)*(vec3(.62,.67,.7)*(.6+.4*N.y)+vec3(.5,.62,.66)*fill+uCol*.35*fill+vec3(2.5,2.6,2.65)*kd)+room(R,ro)*F*(1.15+.6*N.y*.5)+F*min(D,14.)*kd*.22;
        c+=vC*pow(1.-NV,2.4)*(.26+vF.x*.75*beat);                                  // a colored edge, so every machine stands out from the dark
        c+=vC*smoothstep(.45,0.,vCut-vW.y)*1.8;if(vF.x>.35)c=mix(c,c*vC*vC*1.5+vC*vC*.05,.72)+vC*vC*alb*.5*beat;c+=glow;c=fog(c,vW);if(uFlip<0.)c=mix(uBg*.8,c,.75*exp(-vW.y*.3));o=vec4(c*uDim,1.);}`],
    glass: [VERT, `in vec3 vN,vW,vC;in vec4 vU;flat in vec2 vM;flat in vec4 vF;flat in float vCut;uniform float uFlip,uFront,uDim;${ROOM}out vec4 o;
      float hex(vec2 p){p*=vec2(1.1547,1.);p.y+=mod(floor(p.x),2.)*.5;p=abs(fract(p)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}
      void main(){if(vW.y>vCut)discard;vec3 N=normalize(vN)*(uFront>.5?1.:-1.),V=normalize(vec3(uEye.x,uEye.y*uFlip,uEye.z)-vW);float NV=clamp(dot(N,V),0.,1.),fr=pow(1.-NV,2.4),beat=.75+.25*sin(uT*3.2+vF.z*9.);int m=int(vM.x+.5);vec3 c;float a;
        if(m==13){vec2 q=(abs(N.y)>.6?vW.xz:abs(N.x)>abs(N.z)?vW.zy:vW.xy)*1.35;float w=max(fwidth(q.x),fwidth(q.y)),e=1.-smoothstep(.0,.045+w*1.5,hex(q));e*=1.-smoothstep(.25,.7,w);c=vC*(fr*(.7+vF.x*1.5)+.02+vF.x*.25+e*(.17+vF.x*.9)*(.6+.4*sin(uT*1.4-vW.y*2.)));a=.03+fr*.16+vF.x*.1;if(uFront<.5){c*=.4;a*=.4;}}
        else if(m==5){float k=vF.w<.5?.25+.6*step(.5,fract(uT*.8)):1.;c=vC*(.8+vF.x*.8*beat)*k+vec3(.16)*k*pow(NV,3.);a=.7;if(uFront<.5)discard;}
        else{vec3 R=reflect(-V,N);float flow=smoothstep(.12,.0,abs(fract(vW.y*.16-uT*.09+vF.z)-.5));
          c=vC*(fr*1.05+.045+.09*flow+vF.x*(.06+.3*fr)*beat)*(.55+vF.y*1.1+vF.x*.12)+room(R,.12)*(.16+.7*fr);a=.2+.5*fr;if(uFront<.5){c=vC*(fr*.4+.02)*(.6+vF.y);a=.05;}}
        c+=vC*smoothstep(.45,0.,vCut-vW.y)*.9;c=mix(c,vec3(0.),clamp((length(vW-uEye)-uFar)/62.,0.,.9));if(uFlip<0.){float k=.45*exp(-vW.y*.3);c*=k;a*=k;}o=vec4(c*uDim,a*uDim);}`],
    // a polished floor with inlaid light around each zone
    floor: [`in vec2 aP;uniform mat4 uVP;out vec3 vW;void main(){vW=vec3(aP.x*80.,0.,aP.y*80.);gl_Position=uVP*vec4(vW,1.);}`,
      `in vec3 vW;uniform vec4 uZ[4];uniform float uA;${ROOM}${SHADOW}out vec4 o;
      float box(vec2 p,vec4 r){vec2 c=(r.xy+r.zw)*.5,h=(r.zw-r.xy)*.5-1.;vec2 d=abs(p-c)-h;return length(max(d,0.))+min(max(d.x,d.y),0.)-1.;}
      float n(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
      void main(){vec2 p=vW.xz;float r=length(p-vec2(0.,-1.)),fade=exp(-r*r/1100.);vec3 V=normalize(uEye-vW);float fr=pow(1.-max(V.y,0.),4.),sh=shade(vW,vec3(0.,1.,0.));
        vec2 g=abs(fract(p/2.4-.5)-.5)*2.4,w=fwidth(p);float seam=max(1.-smoothstep(w.x*.5,w.x*1.6,g.x),1.-smoothstep(w.y*.5,w.y*1.6,g.y)),far=1.-smoothstep(.12,.5,max(w.x,w.y));
        vec3 c=uBg*.7+(vec3(.034,.038,.042)+uCol*.008)*(.3+1.35*sh)*(.92+.16*n(floor(p/2.4)))*fade;c*=1.-.45*seam*far;c+=room(reflect(-V,vec3(0.,1.,0.)),.5)*(.05+.35*fr)*fade;
        for(int i=0;i<4;i++){float d=box(p,uZ[i]),f=fwidth(d);c+=uCol*(1.-smoothstep(.018,.03+f*1.2,abs(d)))*.95+uCol*exp(-abs(d)*3.2)*.13+uCol*(d<0.?.018:0.);}
        o=vec4(fog(c,vW),uA*mix(.72,.5,fr)*(1.-smoothstep(38.,72.,r)));}`]
  };
  // Line icons on a 24 by 24 grid, used by the interface and by the names on the map.
  const ICON = {
    decoy: 'M4 8c2.5-2 5.500-1.500 8 0 2.500-1.500 5.500-2 8 0v3.500c0 3.500-2 5.500-4.200 5.500-1.800 0-2.800-2-3.800-3-1 1-2 3-3.800 3C6 17 4 15 4 11.500zM7.800 11.300h2M14.200 11.300h2',
    wall: 'M4 5h16v14H4zM4 9.700h16M4 14.300h16M10 5v4.700M15 9.700v4.600M9 14.300V19', copy: 'M8.500 8.500H19V19H8.500zM5 15.500V5h10.500',
    sensor: 'M12 13.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M8.200 15.800a5.400 5.400 0 0 1 0-7.600M15.800 8.200a5.400 5.400 0 0 1 0 7.600M5.400 18.600a9.300 9.300 0 0 1 0-13.200M18.600 5.400a9.300 9.300 0 0 1 0 13.200',
    sweep: 'M12 3.500a8.500 8.500 0 1 0 8.500 8.500M12 8a4 4 0 1 0 4 4M12 12l6.500-6.500', cutoff: 'M7 4v16M17 4v16M2.500 12H7M17 12h4.500M10.300 9.500l3.400 5M13.700 9.500l-3.400 5',
    trip: 'M5 20V7M19 20V7M5 13.500h14M5 7l2-3M19 7l-2-3', snap: 'M13 3 5.500 13.500h6L10.500 21l8-10.500h-6z', doc: 'M6.500 3.500h7.500l4 4v13H6.500zM14 3.500v4h4M9.500 12h5.500M9.500 15.500h5.500'
  };
  root.Gear = { ICON, models, field: () => one(FIELD), shelf: () => one(SHELF), SRC, SUN: [.349, .857, .379] };
})(window);

// map3d.js: draws the network in 3D with plain WebGL2 (no libraries).
// Three views share the same machines: "city" (towers on a grid), "stars" (rings around the vault) and "stack" (glass floors).
// `share` says how much of each view is showing. It slides when the view changes, so machines glide to their new places.
(function (root) {
  'use strict';

  // ---------- small matrix helpers (column-major) ----------
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const perspective = (fov, aspect, near, far) => { const f = 1 / Math.tan(fov / 2), n = 1 / (near - far); return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * n, -1, 0, 0, 2 * far * near * n, 0]); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const look = (eye, at) => { const z = unit(sub(eye, at)), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return [new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]), x, y, z]; };
  const lerp = (a, b, t) => a + (b - a) * t, lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t);

  // ---------- each machine type is a few stacked boxes: [x, bottom, z, width, height, depth] ----------
  const MODEL = {
    pc: [[0, 0, 0, 1.15, .95, 1.15]], hub: [[0, 0, 0, 1.8, .5, 1.8], [0, .5, 0, .5, 2, .5]],
    gateway: [[-1.15, 0, 0, .65, 3.2, 1.1], [1.15, 0, 0, .65, 3.2, 1.1], [0, 3.2, 0, 3.2, .65, 1.3]],
    web: [[0, 0, 0, 1.6, 2.7, 1.6], [0, 2.7, 0, 1, .8, 1]], mail: [[0, 0, 0, 2, 1.9, 1.5], [.45, 1.9, 0, .8, 1, .8]],
    vpn: [[0, 0, 0, 1.5, 1.6, 1.5], [0, 1.6, 0, 1, 1.1, 1], [0, 2.7, 0, .4, 1.2, .4]],
    core: [[0, 0, 0, 2.6, .7, 2.6], [0, .7, 0, 1.8, 1.7, 1.8], [0, 2.4, 0, .5, 1.8, .5]], file: [[0, 0, 0, 1.7, 3.6, 1.7]],
    app: [[-.48, 0, 0, .84, 4.2, 1.6], [.48, 0, 0, .84, 3.3, 1.6]], db: [[0, 0, 0, 1.9, .95, 1.9], [0, 1.15, 0, 1.9, .95, 1.9], [0, 2.3, 0, 1.9, .95, 1.9]],
    print: [[0, 0, 0, 1.6, 1.4, 1.3]], backup: [[-.62, 0, 0, .84, 2.4, 1.5], [.62, 0, 0, .84, 2.4, 1.5]],
    login: [[0, 0, 0, 2.3, 1.2, 2.3], [0, 1.2, 0, 1.6, 3.4, 1.6], [0, 4.6, 0, .9, 1, .9]],
    jewel: [[0, 0, 0, 3.2, .6, 3.2], [0, .6, 0, 2.1, 5.4, 2.1], [0, 6, 0, 1.4, 1.5, 1.4], [0, 7.5, 0, .4, 1.8, .4]]
  };
  // Three machine styles: "hardware" and "glass" come from gear.js, "retro" is the set of plain boxes above.
  const DIM = { retro: { h: {}, w: {} } }; let { h: HEIGHT, w: WIDTH } = DIM.retro; for (const k in MODEL) { HEIGHT[k] = Math.max(...MODEL[k].map(p => p[1] + p[4])); WIDTH[k] = Math.max(...MODEL[k].map(p => Math.abs(p[0]) * 2 + Math.max(p[3], p[5]))); }
  const VIEWS = ['city', 'stars', 'stack'];
  // pitch, dist and yaw: where the camera starts. lift: height it looks at. wide and tall: how much room the view needs.
  const VIEW = { city: { pitch: .56, dist: 40, yaw: .5, lift: 0, wide: 1.32, tall: 0 }, stars: { pitch: .88, dist: 38, yaw: .5, lift: -2.6, wide: 1.34, tall: 1.04 }, stack: { pitch: .38, dist: 38, yaw: .5, lift: 11.5, wide: 1, tall: 1.05 } };
  const SIZE = { stars: { jewel: .35, login: .46, core: .62, pc: .8, all: .74 }, stack: { jewel: .46, login: .56, pc: .74, all: .66 } }, SIZE2 = { city: { pc: 1.42, all: 1.04 }, stars: { jewel: .66, login: .58, core: .72, pc: 1.22, all: .82 }, stack: { jewel: .78, login: .66, pc: 1.02, all: .76 } };
  const size = (kind, view) => { const T = opt.gear === 'retro' ? SIZE[view] : SIZE2[view]; return T ? T[kind] || T.all : 1; };

  // ---------- shaders ----------
  const HEAD = `#version 300 es\nprecision highp float;\n`;
  const FOG = `uniform vec3 uBg;uniform float uMix;uniform vec3 uEye;uniform float uFar;vec3 fog(vec3 c,vec3 w){float d=length(w-uEye);return mix(c,uBg,clamp((d-uFar)/62.,0.,.9));}`;
  const SRC = {
    box: [`in vec3 aP;in vec3 aN;in vec3 iP;in vec3 iS;in vec3 iC;in vec4 iF;in float iR;uniform mat4 uVP;uniform float uFlip;out vec3 vL,vN,vS,vC,vW;out vec4 vF;
      void main(){vec3 l=vec3(aP.x*iS.x,aP.y*iS.y,aP.z*iS.z);float c=cos(iR),s=sin(iR);vec3 w=vec3(l.x*c+l.z*s,l.y,-l.x*s+l.z*c)+iP;w.y*=uFlip;vL=l;vN=aN;vS=iS;vC=iC;vF=iF;vW=w;gl_Position=uVP*vec4(w,1.);}`,
      `in vec3 vL,vN,vS,vC,vW;in vec4 vF;uniform float uT,uWire,uDim;${FOG}out vec4 o;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
      void main(){vec3 q=vec3(vS.x*.5-abs(vL.x),min(vL.y,vS.y-vL.y),vS.z*.5-abs(vL.z));vec3 n=abs(vN);float e=n.x>.5?min(q.y,q.z):n.y>.5?min(q.x,q.z):min(q.x,q.y);
      float w=fwidth(e),edge=1.-smoothstep(.018,.03+w*1.4,e);
      if(uWire>.5){float along=n.y>.5?vL.x+vL.z:vL.y+vL.x+vL.z,dash=step(.42,fract(along*1.6+uT*.35));vec2 u=(n.x>.5?vL.zy:n.y>.5?vL.xz:vL.xy)*3.;float cell=smoothstep(.86,1.,max(abs(fract(u.x)-.5),abs(fract(u.y)-.5))*2.);o=vec4(vC*(edge*dash*1.5+cell*.22+.05),1.)*vF.w;return;}
      vec2 uv=n.x>.5?vL.zy:vL.xy;vec2 g=uv/vec2(.24,.3),id=floor(g),f=fract(g);float r=h(id+vF.z*17.+vN.xz*7.),lit=step(1.-vF.y,r)*step(.18,f.x)*step(f.x,.82)*step(.24,f.y)*step(f.y,.78)*(1.-n.y);
      lit*=.55+.45*sin(uT*(.4+r*1.5)+r*40.);float shade=n.y>.5?.2:n.x>.5?.075:.12;vec3 c=mix(uBg,vC,shade);
      c+=vC*lit*.95+vC*edge*(.8+vF.x*.5);
      if(vF.x>.01){float b=fract(uT*.55+vF.z),y=(vW.y*sign(vW.y+.001)-floor(0.))/8.;c+=vC*vF.x*(.22+.16*sin(uT*5.+vF.z*9.))+vC*vF.x*smoothstep(.05,0.,abs(fract(y*1.-b)-.5)-.0)*.0;c+=vC*vF.x*.7*smoothstep(.09,0.,abs(vL.y/vS.y-b));}
      if(vF.w<.5){float st=step(.5,fract((vL.x+vL.y+vL.z)*1.7));c=mix(uBg,vC,.1+.24*st)+vC*edge*.95;}
      o=vec4(fog(c,vW)*uDim,1.);}`],
    ground: [`in vec2 aP;uniform mat4 uVP;out vec3 vW;void main(){vW=vec3(aP.x*70.,0.,aP.y*70.);gl_Position=uVP*vec4(vW,1.);}`,
      `in vec3 vW;uniform vec3 uCol;uniform vec4 uZ[4];uniform float uT;${FOG}out vec4 o;
      float grid(vec2 p,float s,float t){vec2 g=abs(fract(p/s-.5)-.5)*s,w=fwidth(p)*t;vec2 l=1.-smoothstep(w*.4,w*1.3,g);return max(l.x,l.y);}
      float box(vec2 p,vec4 r){vec2 c=(r.xy+r.zw)*.5,h=(r.zw-r.xy)*.5-.6;vec2 d=abs(p-c)-h;return length(max(d,0.))+min(max(d.x,d.y),0.)-.6;}
      void main(){vec2 p=vW.xz;float r=length(p-vec2(0.,-1.)),fade=exp(-r*r/900.);vec3 c=uBg*.8;c+=uCol*(grid(p,1.,1.)*.05+grid(p,5.,1.2)*.13)*fade;
      for(int i=0;i<4;i++){float d=box(p,uZ[i]);float w=fwidth(d);c+=uCol*(1.-smoothstep(.02,.06+w,abs(d)))*.55+uCol*(d<0.?.045:0.)+uCol*exp(-max(d,0.)*2.2)*.05;}
      float sw=abs(r-mod(uT*4.,60.));c+=uCol*smoothstep(1.4,0.,sw)*.05*fade;o=vec4(fog(c,vW),(1.-uMix)*.8);}`],
    rings: [`in vec2 aP;uniform mat4 uVP;out vec3 vW;void main(){vW=vec3(aP.x*18.,0.,aP.y*18.);gl_Position=uVP*vec4(vW,1.);}`,
      `in vec3 vW;uniform vec3 uCol;uniform vec4 uR;uniform float uCut[5];uniform float uA,uT;out vec4 o;
      float ln(float d,float t){float w=fwidth(d)*t;return 1.-smoothstep(w*.4,w*1.4,abs(d));}
      void main(){vec2 p=vW.xz;float r=length(p),a=atan(p.y,p.x),c=0.;
      for(int i=0;i<4;i++){float d=r-uR[i];c+=ln(d,1.1)*.42+exp(-abs(d)*1.5)*.055;}
      for(int i=0;i<5;i++){if(uCut[i]>90.)break;vec2 n=vec2(cos(uCut[i]),sin(uCut[i]));float along=dot(p,n),side=dot(p,vec2(-n.y,n.x));if(along>8.9&&along<13.9)c+=ln(side,1.)*.3*step(.5,fract(along*1.6));}
      float k=fract(a/6.28318*72.),big=step(fract(a/6.28318*12.),.02);c+=step(k,.07)*smoothstep(17.35,17.3,r)*smoothstep(17.-big*.3,17.05-big*.3,r)*.4;
      float sw=fract((a+uT*.22)/6.28318);c+=pow(sw,5.)*smoothstep(1.,.97,sw)*.045*smoothstep(17.,16.,r)*smoothstep(3.,7.,r);
      o=vec4(uCol*c*uA,1.);}`],
    plate: [`in vec2 aP;in vec4 iP;uniform mat4 uVP;out vec2 vP;flat out vec2 vS;void main(){vS=iP.xy;vP=aP*iP.xy;gl_Position=uVP*vec4(vP.x,iP.z,vP.y,1.);}`,
      `in vec2 vP;flat in vec2 vS;uniform vec3 uCol;uniform float uA,uSmooth;out vec4 o;
      void main(){if(uSmooth>.5){vec2 e=vS-abs(vP);float k=.7;vec2 c0=max(k-e,0.);float d=e.x<k&&e.y<k?k-length(c0):min(e.x,e.y);if(d<0.)discard;float f=fwidth(d),sheen=smoothstep(.0,.5,1.-abs(fract((vP.x+vP.y*.6)*.045+.35)-.5)*3.);o=vec4(uCol*(.05+.05*sheen+exp(-d*1.1)*.13+(1.-smoothstep(.02,.05+f*1.3,d))*1.15)*uA,1.);return;}vec2 d2=vS-abs(vP);float d=min(d2.x,d2.y),w=fwidth(d);vec2 g=abs(fract(vP-.5)-.5),q=fwidth(vP),l=1.-smoothstep(q*.4,q*1.3,g);float corner=step(max(d2.x,d2.y),1.6);
      float c=.045+max(l.x,l.y)*.06+(1.-smoothstep(w*.8,w*2.2,d))*(.75+corner*.6)+exp(-d*1.6)*.08;o=vec4(uCol*c*uA,1.);}`],
    text: [`in vec3 aP;in vec2 aU;uniform mat4 uVP;out vec2 vU;void main(){vU=aU;gl_Position=uVP*vec4(aP,1.);}`, `in vec2 vU;uniform sampler2D uTex;uniform vec3 uCol;uniform float uA;out vec4 o;void main(){o=vec4(uCol,1.)*texture(uTex,vU).a*uA;}`],
    line: [`in vec2 aC;in vec3 iA0,iB0,iA1,iB1,iA2,iB2;in vec3 iT;uniform mat4 uVP;uniform vec3 uShare;uniform float uPx,uSmooth;uniform vec2 uRes;uniform sampler2D uLink;out vec4 vC,vK;out float vT,vY;out vec3 vW;
      void main(){vec3 a=iA0*uShare.x+iA1*uShare.y+iA2*uShare.z,b=iB0*uShare.x+iB1*uShare.y+iB2*uShare.z;vC=texelFetch(uLink,ivec2(int(iT.z),0),0);vK=texelFetch(uLink,ivec2(int(iT.z),1),0);vec4 A=uVP*vec4(a,1.),B=uVP*vec4(b,1.);A.w=max(A.w,.01);B.w=max(B.w,.01);
      vec2 d=(B.xy/B.w-A.xy/A.w)*uRes;d=normalize(d+1e-6);vec2 n=vec2(-d.y,d.x);vec4 P=aC.x<.5?A:B;float w=(uSmooth>.5?vK.y*1.8+4.:vK.y+2.)*uPx;P.xy+=(n*aC.y+d*(aC.x*2.-1.)*.3)*w/uRes*P.w*2.;vT=mix(iT.x,iT.y,aC.x);vY=aC.y*w/uPx;vW=aC.x<.5?a:b;gl_Position=P;}`,
      `in vec4 vC,vK;in float vT,vY;in vec3 vW;uniform float uT,uSmooth;${FOG}out vec4 o;void main(){float y=abs(vY);if(uSmooth>.5){float k=vK.y*.5+.35,c=exp(-y*y/(k*k)),h=exp(-y*y/(k*k*9.))*.16,q=fract(vT*vK.z-uT*vK.x),p=exp(-pow((q-.5)*(vK.x<0.?-1.:1.)*7.,2.)*(q>.5?2.6:.7));float d0=length(vW-uEye);o=vec4((vC.rgb*(c*(.34+p*1.15)+h*(1.+p))+vec3(.3)*c*p*p*p)*vC.a*(1.-clamp((d0-uFar)/62.,0.,.9)),1.);return;}float core=smoothstep(vK.y*.5+.9,vK.y*.5-.4,y),halo=exp(-y*y/(vK.y*vK.y+.5)*.9)*.22;float f=fract(vT*vK.z-uT*vK.x),p=smoothstep(.72,1.,f);float a=(core*(.42+p*1.5)+halo)*vC.a;float d=length(vW-uEye);o=vec4(vC.rgb*a*(1.-clamp((d-uFar)/62.,0.,.9)),1.);}`],
    sprite: [`in vec2 aC;in vec3 iP;in vec4 iS;in vec4 iC;uniform mat4 uVP;uniform vec3 uX,uY;out vec2 vC;out vec4 vCol;flat out float vK;out float vA;
      void main(){vC=aC;vCol=iC;vK=iS.z;vA=iS.w;vec3 p=iP;if(iS.z<.5)p+=uX*aC.x*iS.x+uY*aC.y*iS.y;else if(iS.z<1.5)p+=vec3(aC.x*iS.x,0.,aC.y*iS.x);else if(iS.z<2.5)p+=normalize(vec3(uX.x,0.,uX.z))*aC.x*iS.x+vec3(0.,(aC.y*.5+.5)*iS.y,0.);else if(iS.z<3.5||iS.z>4.5)p+=uX*aC.x*iS.x+uY*aC.y*iS.x;else p+=vec3(aC.x*iS.x,0.,aC.y*iS.x);gl_Position=uVP*vec4(p,1.);}`,
      `in vec2 vC;in vec4 vCol;flat in float vK;in float vA;uniform float uT;out vec4 o;void main(){float r=length(vC),a;if(vK>3.5){a=pow(max(0.,1.-r),2.4);o=vec4(vCol.rgb*vCol.a*a,1.);return;}if(vK<.5)a=exp(-r*r*5.)*.9+smoothstep(.2,0.,r)*.8;else if(vK<1.5||vK>2.5){float w=.03+fwidth(r);a=smoothstep(w*1.6,0.,abs(r-.9))+smoothstep(.9,.2,.9-r)*step(r,.9)*.16*vA;}else a=exp(-vC.x*vC.x*9.)*(1.-(vC.y*.5+.5))*.75*(.85+.15*sin(uT*2.+vC.y*14.));if(r>1.&&(vK<1.5||vK>2.5))discard;o=vec4(vCol.rgb*vCol.a*a,1.);}`],
    shell: [`in vec3 aP;in vec3 aB;in vec3 iP;in vec4 iS;in vec4 iC;uniform mat4 uVP;out vec3 vB;out vec4 vC;void main(){float c=cos(iS.w),s=sin(iS.w);vec3 l=vec3(aP.x*c+aP.z*s,aP.y,-aP.x*s+aP.z*c)*iS.x;vB=aB;vC=iC;gl_Position=uVP*vec4(iP+l,1.);}`,
      `in vec3 vB;in vec4 vC;out vec4 o;void main(){vec3 w=fwidth(vB),a=smoothstep(w*.4,w*1.7,vB);float e=1.-min(min(a.x,a.y),a.z);o=vec4(vC.rgb*(e*.62+.035)*vC.a,1.);}`],
    star: [`in vec4 aP;uniform mat4 uVP;uniform float uPx,uT;out float vA;void main(){gl_Position=uVP*vec4(aP.xyz,1.);gl_PointSize=(1.+aP.w*1.8)*uPx;vA=.35+.65*fract(aP.w*7.)*(.7+.3*sin(uT*aP.w*2.+aP.w*50.));}`, `in float vA;uniform vec3 uCol;uniform float uA;out vec4 o;void main(){float r=length(gl_PointCoord-.5);o=vec4(uCol*smoothstep(.5,.1,r)*vA*uA,1.);}`],
    sky: [`in vec2 aP;out vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,.9999,1.);}`, `in vec2 vP;uniform vec3 uBg,uCol;uniform vec3 uX,uY,uZv;uniform vec2 uTan;uniform float uMix;out vec4 o;void main(){vec3 d=normalize(uX*vP.x*uTan.x+uY*vP.y*uTan.y-uZv);float h=exp(-abs(d.y+.02)*7.);float neb=.5+.5*sin(d.x*3.+sin(d.z*4.+d.y*3.)*1.6);vec3 c=uBg+uCol*h*.16*(1.-uMix)+uCol*neb*neb*.045*uMix;o=vec4(c,1.);}`],
    // smooth glow: shrink the picture step by step, then grow it back
    bloom: [`in vec2 aP;out vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`, `in vec2 vU;uniform sampler2D uTex;uniform vec2 uDir;uniform float uMode;out vec4 o;vec3 t(vec2 d){return texture(uTex,vU+d*uDir).rgb;}
      void main(){vec3 c;if(uMode<1.5){c=(t(vec2(0.))*4.+t(vec2(-1.,-1.))+t(vec2(1.,-1.))+t(vec2(-1.,1.))+t(vec2(1.,1.)))/8.;if(uMode<.5){float l=max(c.r,max(c.g,c.b));c=min(c,vec3(6.))*smoothstep(.5,1.25,l);}}
      else c=(t(vec2(-2.,0.))+t(vec2(2.,0.))+t(vec2(0.,-2.))+t(vec2(0.,2.))+2.*(t(vec2(-1.,1.))+t(vec2(1.,1.))+t(vec2(1.,-1.))+t(vec2(-1.,-1.))))/12.;o=vec4(c,1.);}`],
    final: [`in vec2 aP;out vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`, `in vec2 vU;uniform sampler2D uTex,uGlow;uniform float uBloom,uT;out vec4 o;
      void main(){vec3 c=texture(uTex,vU).rgb+texture(uGlow,vU).rgb*uBloom;vec2 q=vU-.5;c*=1.-dot(q,q)*.7;float l=max(c.r,max(c.g,c.b));c+=max(0.,l-1.)*.22;vec3 k=max(c-.72,0.);c=min(c,.72)+.28*(1.-exp(-k*2.6));
      float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+fract(uT))*43758.5453);o=vec4(c+(n-.5)/200.,1.);}`],
    post: [`in vec2 aP;out vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`, `in vec2 vU;uniform sampler2D uTex,uGlow;uniform vec2 uDir;uniform float uMode,uBloom,uScan,uT,uLines;uniform vec3 uBg;out vec4 o;
      void main(){if(uMode<.5){vec3 c=texture(uTex,vU).rgb;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.34,.95,l),1.);return;}
      if(uMode<1.5){vec3 c=texture(uTex,vU).rgb*.227;c+=(texture(uTex,vU+uDir*1.385).rgb+texture(uTex,vU-uDir*1.385).rgb)*.316;c+=(texture(uTex,vU+uDir*3.23).rgb+texture(uTex,vU-uDir*3.23).rgb)*.07;o=vec4(c,1.);return;}
      vec3 c=texture(uTex,vU).rgb+texture(uGlow,vU).rgb*uBloom;vec2 q=vU-.5;c=mix(uBg*.6,c,1.-dot(q,q)*.95);c*=1.-uScan*.34*(.5+.5*cos(vU.y*uLines*6.2832));o=vec4(c,1.);}`]
  };

  // ---------- state ----------
  let gl, canvas, over, ctx, P = {}, V = {}, W = 1, H = 1, px = 1, fbo = {}, hdr = false, ok = false;
  let game = null, pos = [], linkPts = [], linkTex, segCount = 0, zones = [], fx = [], pulses = [], texts = null;
  const opt = { view: 'city', gear: 'retro', face: 'mono', auto: true, labels: 'smart', shape: 'diamond', arcs: true, rotate: true, glow: .8, scan: .5, quality: 'high', calm: false };
  let col = { bg: [0, .02, .01], main: [.2, 1, .5], dim: [.1, .6, .3], bad: [1, .2, .2], warn: [1, .7, .2], iso: [.7, .85, 1], good: [.7, 1, .8], css: {} };
  const cam = { yaw: .5, pitch: .56, dist: 40, tx: 0, ty: 1, tz: -1, _yaw: .5, _pitch: .56, _dist: 40, _tx: 0, _ty: 1, _tz: -1, idle: 0 };
  let eyeDist = 40, raw = [1, 0, 0], share = { city: 1, stars: 0, stack: 0 }, time = 0, sel = -1, hov = -1, vp = null, basis = null, eye = [0, 0, 0], slow = 0, font = '"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace', cb = {}, trace = false, inset = { l: 0, r: 0 }, hall = [], sun = null, crisp = 1, heavy = 0, sunMap = null, modernOk = false;

  // ---------- GL setup ----------
  function program(name, [vs, fs]) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, HEAD + src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(name + ': ' + gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(name + ': ' + gl.getProgramInfoLog(p));
    const u = {}, a = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const x = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[x] = gl.getUniformLocation(p, x); }
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < n; i++) { const x = gl.getActiveAttrib(p, i).name; a[x] = gl.getAttribLocation(p, x); }
    P[name] = { p, u, a };
  }
  // parts: [[attribute, size, per-instance?], ...] laid out one after another in one buffer
  function layout(name, prog, meshData, meshParts, instParts) {
    const v = { vao: gl.createVertexArray(), mesh: gl.createBuffer(), inst: gl.createBuffer(), stride: instParts.reduce((n, p) => n + p[1], 0), verts: 0 };
    gl.bindVertexArray(v.vao); gl.bindBuffer(gl.ARRAY_BUFFER, v.mesh); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(meshData), gl.STATIC_DRAW);
    const ms = meshParts.reduce((n, p) => n + p[1], 0); v.verts = meshData.length / ms; let o = 0; const at = P[prog].a;
    for (const [n, k] of meshParts) { if (at[n] !== undefined) { gl.enableVertexAttribArray(at[n]); gl.vertexAttribPointer(at[n], k, gl.FLOAT, false, ms * 4, o * 4); } o += k; }
    gl.bindBuffer(gl.ARRAY_BUFFER, v.inst); o = 0;
    for (const [n, k] of instParts) { if (at[n] !== undefined) { gl.enableVertexAttribArray(at[n]); gl.vertexAttribPointer(at[n], k, gl.FLOAT, false, v.stride * 4, o * 4); gl.vertexAttribDivisor(at[n], 1); } o += k; }
    gl.bindVertexArray(null); V[name] = v; return v;
  }
  const solid = (name, data) => layout(name, 'solid', data, [['aP', 3], ['aN', 3], ['aU', 4], ['aM', 2]], [['iP', 3], ['iS', 3], ['iR', 1], ['iC', 3], ['iF', 4]]);
  // Machines of a style are built the first time that style is shown.
  function wear(style) {
    if (style !== 'retro' && !modernOk) style = 'retro'; opt.gear = style;
    if (!DIM[style]) { const L = root.Gear.models(style), d = DIM[style] = { h: {}, w: {} }; for (const k in L) { d.h[k] = L[k].h; d.w[k] = L[k].w; solid(style + '_' + k, L[k].data); } }
    HEIGHT = DIM[style].h; WIDTH = DIM[style].w;
  }
  function boxMesh() { const out = []; for (const [n, u, v] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 1, 2].map(i => (n[i] + u[i] * a + v[i] * b) / 2); out.push(p[0], p[1] + .5, p[2], ...n); } return out; }
  function shellMesh(kind) {
    const out = [], tri = (a, b, c, hide) => [[a, [1, 0, 0]], [b, [0, 1, 0]], [c, [0, 0, 1]]].forEach(([p, w]) => out.push(...p, ...w.map((x, i) => x + (hide === i ? 9 : 0))));
    if (kind === 'cube') { for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) { const c = (a, b) => [0, 1, 2].map(i => (n[i] + u[i] * a + v[i] * b) * .72); tri(c(-1, -1), c(1, -1), c(1, 1), 1); tri(c(-1, -1), c(1, 1), c(-1, 1), 2); } }
    else if (kind === 'sphere') { const R = 10, S = 6, q = (i, j) => { const a = i / R * 6.2832, b = j / S * Math.PI; return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; }; for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { tri(q(i, j), q(i, j + 1), q(i + 1, j + 1), 1); tri(q(i, j), q(i + 1, j + 1), q(i + 1, j), 2); } }
    else if (kind === 'hex') { const q = (i, y) => [Math.cos(i * Math.PI / 3), y, Math.sin(i * Math.PI / 3)]; for (let i = 0; i < 6; i++) { tri(q(i, -.7), q(i + 1, -.7), q(i + 1, .7), 1); tri(q(i, -.7), q(i + 1, .7), q(i, .7), 2); } }
    else { const t = [0, 1.15, 0], b = [0, -1.15, 0], q = i => [Math.cos(i * Math.PI / 2), 0, Math.sin(i * Math.PI / 2)]; for (let i = 0; i < 4; i++) { tri(t, q(i), q(i + 1)); tri(b, q(i + 1), q(i)); } }
    return out;
  }
  function init(c, o, callbacks) {
    canvas = c; over = o; ctx = over.getContext('2d'); cb = callbacks || {};
    try {
      gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw Error('no webgl2');
      hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
      for (const k in SRC) program(k, SRC[k]);
      const quad = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
      layout('box', 'box', boxMesh(), [['aP', 3], ['aN', 3]], [['iP', 3], ['iS', 3], ['iC', 3], ['iF', 4], ['iR', 1]]);
      layout('ground', 'ground', quad, [['aP', 2]], []); layout('full', 'post', quad, [['aP', 2]], []); layout('sky', 'sky', quad, [['aP', 2]], []);
      layout('line', 'line', [0, -1, 1, -1, 1, 1, 0, -1, 1, 1, 0, 1], [['aC', 2]], [['iA0', 3], ['iB0', 3], ['iA1', 3], ['iB1', 3], ['iA2', 3], ['iB2', 3], ['iT', 3]]); layout('rings', 'rings', quad, [['aP', 2]], []); layout('plate', 'plate', quad, [['aP', 2]], [['iP', 4]]);
      layout('sprite', 'sprite', quad, [['aC', 2]], [['iP', 3], ['iS', 4], ['iC', 4]]);
      for (const k of ['diamond', 'cube', 'sphere', 'hex']) layout('shell_' + k, 'shell', shellMesh(k), [['aP', 3], ['aB', 3]], [['iP', 3], ['iS', 4], ['iC', 4]]);
      const st = []; let r = 7; const f = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 900; i++) { const a = f() * 6.283, z = f() * 2 - 1, R = 55 + f() * 30, q = Math.sqrt(1 - z * z); st.push(q * Math.cos(a) * R, z * R, q * Math.sin(a) * R, f()); }
      layout('star', 'star', st, [['aP', 4]], []); V.star.verts = 900;
      linkTex = gl.createTexture(); ok = true;
      try {
        for (const k in root.Gear.SRC) program(k, root.Gear.SRC[k]); layout('floor', 'floor', quad, [['aP', 2]], []); layout('final', 'final', quad, [['aP', 2]], []); layout('bloom', 'bloom', quad, [['aP', 2]], []); solid('field', root.Gear.field()); solid('shelf', root.Gear.shelf());
        const N = 2048; sunMap = { tex: gl.createTexture(), fb: gl.createFramebuffer(), N }; gl.bindTexture(gl.TEXTURE_2D, sunMap.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, N, N, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindFramebuffer(gl.FRAMEBUFFER, sunMap.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sunMap.tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        const S = root.Gear.SUN, [v] = look(S.map(x => x * 60), [0, 0, 0]), R = 30; sun = mul(new Float32Array([1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -1 / 60, 0, 0, 0, -1, 1]), v); modernOk = true;
      } catch (e) { modernOk = false; root.console && console.warn('The modern machines are not available, using the plain ones.', e.message); }
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
    } catch (e) { ok = false; root.console && console.warn('3D is not available, using the flat map.', e.message); }
    input(); return ok;
  }

  // ---------- the constellation: rings around the vault ----------
  // The vault, login server and core switch stand on the center axis. Around them: servers, then offices, then the internet edge.
  // Every department keeps its own slice of the circle, so links are short spokes or follow the space between two rings.
  const RING = { server: 6.8, hub: 10.2, pc: 12.5, edge: 15.1 }, TAU = Math.PI * 2;
  let plan = null, tower = null;
  const turnTo = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  function rings(s) {
    const D = s.depts.length, front = Math.PI / 2 - .35, slice = TAU / D, ang = [], rad = [], set = (id, a, r) => { ang[id] = a; rad[id] = r; };
    const hubAt = d => front + (d + .5) * slice; s.depts.forEach(([, code], d) => {
      const L = s.nodes.filter(n => n.group === code), pcs = L.filter(n => n.kind === 'pc'), step = Math.min(2.5 / RING.pc, slice * .8 / Math.max(1, pcs.length)); set(L.find(n => n.kind === 'hub').id, hubAt(d), RING.hub);
      pcs.forEach((n, i) => set(n.id, hubAt(d) + (i - (pcs.length - 1) / 2) * step + (pcs.length % 2 && i === (pcs.length - 1) / 2 ? step * .001 : 0), RING.pc));
    });
    // the gateway stands in front, the other edge machines in the gaps between departments
    const edge = s.nodes.filter(n => n.zone === 'edge' && n.kind !== 'gateway'), gaps = D > 3 ? [1, -1, 2] : D === 3 ? [1, -1, .28] : [1, .22, -.22]; set(s.nodes.find(n => n.kind === 'gateway').id, front, RING.edge); edge.forEach((n, i) => set(n.id, front + gaps[i] * slice, RING.edge));
    // servers: even spacing, turned to stay clear of the spokes, then swapped until linked machines face each other
    const srv = s.nodes.filter(n => n.zone === 'server' && n.kind !== 'core').map(n => n.id), M = srv.length, clear = o => Math.min(...srv.flatMap((_, i) => s.depts.map((__, d) => Math.abs(turnTo(o + i * TAU / M, hubAt(d))))));
    let off = 0, best = -1; for (let i = 0; i < 40; i++) { const o = i / 40 * TAU / M, c = clear(o); if (c > best) { best = c; off = o; } } const slot = [...srv], spin = i => off + i * TAU / M, far = (id, a) => s.near[id].reduce((c, m) => c + (ang[m] === undefined || rad[m] < RING.hub ? 0 : Math.abs(turnTo(a, ang[m]))), 0);
    for (let k = 0; k < 4; k++) for (let i = 0; i < M; i++) for (let j = i + 1; j < M; j++) if (far(slot[i], spin(j)) + far(slot[j], spin(i)) < far(slot[i], spin(i)) + far(slot[j], spin(j)) - 1e-6) [slot[i], slot[j]] = [slot[j], slot[i]];
    slot.forEach((id, i) => set(id, spin(i), RING.server)); plan = { ang, rad, cuts: s.depts.map((_, d) => front + d * slice) };
    return s.nodes.map(n => { if (n.kind === 'jewel') return [s.jewels.length > 1 ? (n.id === s.jewels[0] ? -2.4 : 2.4) : 0, 5, 0]; if (n.kind === 'login') return [0, .5, 0]; if (n.kind === 'core') return [0, -3.5, 0]; return [Math.cos(ang[n.id]) * rad[n.id], 0, Math.sin(ang[n.id]) * rad[n.id]]; });
  }
  // The path of one link: leave the ring, go around in the free lane between two rings, then turn in.
  function orbit(s, a, b, i) {
    const A = plan.ang[a], B = plan.ang[b], X = pos[a].stars, Y = pos[b].stars, same = s.nodes[a].group && s.nodes[a].group === s.nodes[b].group; if (A === undefined || B === undefined || same) return t => lerp3(X, Y, t);
    const r1 = plan.rad[a], r2 = plan.rad[b], lo = Math.min(r1, r2), hi = Math.max(r1, r2), d = turnTo(A, B), wide = Math.min(1, Math.abs(d) / .5), nudge = (i % 5 - 2) * .17;
    const lane = (lo === RING.edge ? 16.3 : hi === RING.edge && lo > RING.server ? 13.8 : hi === RING.server ? 5.2 : lo === RING.server ? 8.5 : 11.3) + nudge, st = (x, y, t) => ease(clamp((t - x) / (y - x), 0, 1));
    return t => { const r = lerp(lerp(r1, r2, ease(t)), t < .5 ? lerp(r1, lane, st(0, .2, t)) : lerp(lane, r2, st(.8, 1, t)), wide), q = A + d * lerp(ease(t), st(.08, .92, t), wide); return [Math.cos(q) * r, 0, Math.sin(q) * r]; };
  }

  // ---------- the floors: one glass plate per zone, internet at the bottom, vault on top ----------
  const RISE = 6.6;
  function floors(s) {
    const D = s.depts.length, srv = s.nodes.filter(n => n.zone === 'server' && n.kind !== 'core'), row = Math.ceil(srv.length / 2), hw = Math.max(D * 2.3 + .6, row * 2.15 + .6, 7.4), hd = 3.9, at = []; tower = { hw, hd };
    const edge = s.nodes.filter(n => n.zone === 'edge' && n.kind !== 'gateway'); for (const n of s.nodes) if (n.kind === 'gateway') at[n.id] = [0, 0, 0]; edge.forEach((n, i) => at[n.id] = [[-5, 5, 2.6][i], 0, [0, 0, -2.3][i]]);
    s.depts.forEach(([, code], d) => { const cx = (d - (D - 1) / 2) * 4.6; let i = 0; for (const n of s.nodes.filter(x => x.group === code)) at[n.id] = n.kind === 'hub' ? [cx, RISE, -1.9] : [cx + [-1.18, 1.18, -1.18, 1.18, 0][i], RISE, [.3, .3, 2.7, 2.7, 1.5][i++]]; });
    srv.forEach((n, i) => { const back = i < row, k = back ? row : srv.length - row; at[n.id] = [((back ? i : i - row) - (k - 1) / 2) * 4.3, RISE * 2, back ? -2.4 : 2.4]; });
    for (const n of s.nodes) { if (n.kind === 'core') at[n.id] = [0, RISE * 2, 0]; if (n.kind === 'login') at[n.id] = [s.jewels.length > 1 ? 0 : -2.8, RISE * 3, 0]; } s.jewels.forEach((j, i) => at[j] = [s.jewels.length > 1 ? (i ? 4.4 : -4.4) : 2.8, RISE * 3, 0]); return at;
  }

  // ---------- where machines stand in each view ----------
  function place(s) {
    const R = { r: root.Sim.hash(s.code + ':map') }, rnd = () => root.Sim.rnd(R), city = [];
    const by = z => s.nodes.filter(n => n.zone === z), D = s.depts.length, gap = D > 4 ? 7 : 7.8;
    const spots = { edge: [[-6.5, 12.2], [6.5, 12.2], [0, 10.2]] };
    let e = 0; for (const n of by('edge')) city[n.id] = n.kind === 'gateway' ? [0, 0, 14.2] : [spots.edge[e][0], 0, spots.edge[e++][1]];
    s.depts.forEach(([, code], d) => { const cx = (d - (D - 1) / 2) * gap; let i = 0; for (const n of s.nodes.filter(x => x.group === code)) city[n.id] = n.kind === 'hub' ? [cx, 0, 2.9] : [cx + [-2.1, 2.1, 0, -2.1, 2.1][i], 0, [5.3, 5.3, 6.4, 1.6, 1.6][i++]]; });
    const srv = by('server').filter(n => n.kind !== 'core'), row = Math.ceil(srv.length / 2); srv.forEach((n, i) => { const top = i < row, k = top ? row : srv.length - row; city[n.id] = [((top ? i : i - row) - (k - 1) / 2) * 5.6, 0, top ? -5.4 : -9.4]; });
    for (const n of s.nodes) { if (n.kind === 'core') city[n.id] = [0, 0, -1.9]; if (n.kind === 'login') city[n.id] = [s.jewels.length > 1 ? 0 : -4.2, 0, -15]; }
    s.jewels.forEach((j, i) => city[j] = s.jewels.length > 1 ? [i ? 5.6 : -5.6, 0, -15.6] : [1.6, 0, -15.6]);
    const wide = Math.max(D * gap / 2 + .2, 10), sw = Math.max(row * 2.8 + .8, 6); zones = [[-9.4, 8.7, 9.4, 16.2], [-wide, .2, wide, 7.9], [-sw, -11.6, sw, -.4], [-8.6, -18.6, 8.6, -12.6]];
    const stars = rings(s), stack = floors(s);
    pos = s.nodes.map((n, i) => ({ city: city[i] || [0, 0, 0], stars: stars[i], stack: stack[i], at: [0, 0, 0], rot: rnd() * 6.28, seed: rnd(), hot: 0, shut: n.iso ? 1 : 0, was: n.iso, snap: 0, hit: 0 }));
    // city streets bend once at a right angle. Ring links follow the rings. Floor links are streets on one floor, or cables between floors.
    const S = 32, seg = [], street = (A, B, y) => {
      const bend = rnd() < .5 ? [A[0], y, B[2]] : [B[0], y, A[2]], c = [], d1 = len(sub(bend, [A[0], y, A[2]])), d2 = len(sub([B[0], y, B[2]], bend)), T = d1 + d2 || 1;
      if (opt.gear !== 'retro') { const R = Math.min(1.3, d1 * .5, d2 * .5), a = [A[0], y, A[2]], b = [B[0], y, B[2]], u = d1 ? lerp3(bend, a, R / d1) : bend, v = d2 ? lerp3(bend, b, R / d2) : bend, L1 = d1 - R, L2 = d2 - R, arc = R * 1.6, all = L1 + L2 + arc || 1; for (let j = 0; j <= S; j++) { const w = j / S * all; if (w <= L1) c.push(lerp3(a, u, L1 ? w / L1 : 1)); else if (w >= L1 + arc) c.push(lerp3(v, b, L2 ? (w - L1 - arc) / L2 : 1)); else { const t = (w - L1) / arc; c.push(lerp3(lerp3(u, bend, t), lerp3(bend, v, t), t)); } } return c; }
      for (let j = 0; j <= S; j++) { const w = j / S * T; c.push(w < d1 ? [lerp(A[0], bend[0], w / d1), y, lerp(A[2], bend[2], w / d1)] : [lerp(bend[0], B[0], (w - d1) / (d2 || 1)), y, lerp(bend[2], B[2], (w - d1) / (d2 || 1))]); }
      let k = 1; while (k < S && k / S * T < d1) k++; if (d1 && d2) c[Math.min(k, S - 1)] = [...bend]; return c;       // one point exactly on the corner, so streets stay square
    };
    const curve = f => Array.from({ length: S + 1 }, (_, j) => f(j / S)), straight = (A, B) => curve(t => lerp3(A, B, t));
    linkPts = s.links.map(([a, b], i) => {
      const A = pos[a], B = pos[b], c = street(A.city, B.city, .09), up = A.stack[1] !== B.stack[1], lo = A.stack[1] < B.stack[1] ? a : b, top = q => [pos[q].stack[0], pos[q].stack[1] + (q === lo ? HEIGHT[s.nodes[q].kind] * size(s.nodes[q].kind, 'stack') : 0), pos[q].stack[2]], X = top(a), Y = top(b);
      return { a, b, city: c, stars: opt.arcs ? curve(orbit(s, a, b, i)) : straight(A.stars, B.stars), stack: !up ? street(A.stack, B.stack, A.stack[1] + .09) : opt.arcs ? curve(t => { const u = ease(t); return [lerp(X[0], Y[0], u), lerp(X[1], Y[1], t), lerp(X[2], Y[2], u)]; }) : straight(X, Y) };
    });
    linkPts.forEach((l, i) => { for (let j = 0; j < S; j++) { for (const v of VIEWS) seg.push(...l[v][j], ...l[v][j + 1]); seg.push(j / S, (j + 1) / S, i); } });
    segCount = seg.length / 21; if (ok) { gl.bindBuffer(gl.ARRAY_BUFFER, V.line.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seg), gl.STATIC_DRAW); }
    // background blocks
    decor = []; for (let i = 0; i < 420 && decor.length < 230; i++) { const a = rnd() * 6.283, r = 19 + rnd() * 34, x = Math.cos(a) * r, z = Math.sin(a) * r - 1; if (zones.some(q => x > q[0] - 1.6 && x < q[2] + 1.6 && z > q[1] - 1.6 && z < q[3] + 1.6)) continue; const h = .4 + Math.pow(rnd(), 3) * 5.5; decor.push([Math.round(x), Math.round(z), 1 + rnd() * 1.6, h, 1 + rnd() * 1.6, rnd()]); }
    // the modern hardware view stands in a dark data hall: rows of quiet racks around the network
    hall = []; if (opt.gear === 'hardware') for (let z = -38; z < 34; z += 5.4) for (let g = -42; g < 42; g += 7.6) { if (rnd() < .22) continue; const k = 3 + Math.floor(rnd() * 3); for (let i = 0; i < k; i++) { const x = g + i * 1.18, r = Math.hypot(x, z + 1); if (r < 18 || r > 41 || zones.some(q => x > q[0] - 2.4 && x < q[2] + 2.4 && z > q[1] - 2.6 && z < q[3] + 6)) continue; hall.push([x, z, rnd()]); } }
    signs();
  }
  let decor = [];
  function signs() {                                      // zone names painted on the ground
    if (!ok || !game) return; const names = ['INTERNET EDGE', 'OFFICES', 'SERVERS', 'VAULT'], c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'); x.scale(2, 2); x.fillStyle = '#fff'; x.font = opt.gear === 'retro' ? '100px VT323,"IBM Plex Mono",monospace' : '500 78px Saira,"IBM Plex Sans",sans-serif'; if (opt.gear !== 'retro' && 'letterSpacing' in x) x.letterSpacing = '6px'; x.textBaseline = 'middle'; const d = [];
    names.forEach((n, i) => { x.fillText(n, 4, 64 + i * 128); const w = Math.min(1020, x.measureText(n).width + 8) / 1024, z = zones[i], X = z[0] + .5, Z = z[3] + .15, h = 1.5, W = w * 1024 / 128 * h, v0 = i / 4, v1 = (i + 1) / 4; for (const [a, b] of [[0, 1], [1, 1], [1, 0], [0, 1], [1, 0], [0, 0]]) d.push(X + a * W, .03, Z + b * h, a * w, b ? v1 : v0); });
    if (!V.text) { V.text = { vao: gl.createVertexArray(), mesh: gl.createBuffer() }; texts = gl.createTexture(); }
    gl.bindVertexArray(V.text.vao); gl.bindBuffer(gl.ARRAY_BUFFER, V.text.mesh); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); const a = P.text.a; gl.enableVertexAttribArray(a.aP); gl.vertexAttribPointer(a.aP, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(a.aU); gl.vertexAttribPointer(a.aU, 2, gl.FLOAT, false, 20, 12); gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, texts); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  // ---------- frame buffers ----------
  function target(w, h, depth, samples) {
    const t = { w, h, fb: gl.createFramebuffer(), tex: null }, fmt = hdr ? gl.RGBA16F : gl.RGBA8; gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    if (samples) { t.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, t.rb); }
    else { t.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0); }
    if (depth) { t.db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.db); samples ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.db); }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && hdr) { hdr = false; return target(w, h, depth, samples); }
    return t;
  }
  function free(t) { if (!t) return; gl.deleteFramebuffer(t.fb); t.tex && gl.deleteTexture(t.tex); t.rb && gl.deleteRenderbuffer(t.rb); t.db && gl.deleteRenderbuffer(t.db); }
  function resize() {
    const r = canvas.getBoundingClientRect(), high = opt.quality === 'high', want = Math.min(root.devicePixelRatio || 1, high ? 2 : 1.25), d = Math.min(want, Math.sqrt(5.4e6 / Math.max(1, r.width * r.height))) * crisp; const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)), od = Math.min(root.devicePixelRatio || 1, 2);
    W = r.width; H = r.height; const ow = Math.round(W * od), oh = Math.round(H * od); if (over.width !== ow || over.height !== oh) { over.width = ow; over.height = oh; } ctx.setTransform(od, 0, 0, od, 0, 0);
    if (!ok || (canvas.width === w && canvas.height === h && fbo.key === opt.quality)) return; px = d; canvas.width = w; canvas.height = h;
    for (const k of ['ms', 'main', 'a', 'b', 'g0', 'g1', 'g2', 'g3', 'g4', 'g5']) free(fbo[k]); fbo = { key: opt.quality };
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); fbo.ms = target(w, h, true, n); fbo.main = target(w, h, false, 0); if (high) for (let i = 0; i < 6; i++) fbo['g' + i] = target(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1), false, 0);
    if (high) { fbo.a = target(w >> 2 || 1, h >> 2 || 1, false, 0); fbo.b = target(w >> 2 || 1, h >> 2 || 1, false, 0); }
  }

  // ---------- camera ----------
  const blend = () => { const e = raw.map(ease), t = e[0] + e[1] + e[2] || 1; VIEWS.forEach((v, i) => share[v] = e[i] / t); };
  const mixed = f => { let x = 0, y = 0, z = 0; for (const v of VIEWS) if (share[v]) { const p = f(v), k = share[v]; x += p[0] * k; y += p[1] * k; z += p[2] * k; } return [x, y, z]; };
  let low = 0;                                            // height covered at the bottom, eased so the map glides
  function camera(dt) {
    low += ((inset.b || 0) - low) * (opt.calm ? 1 : 1 - Math.exp(-dt * 6)); const sky = (inset.t || 0) + 28;                    // the header, and room for the highest name
    VIEWS.forEach((v, i) => { const to = v === opt.view ? 1 : 0; raw[i] += (to - raw[i]) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(raw[i] - to) < .002) raw[i] = to; }); blend();
    const of = k => VIEWS.reduce((c, v) => c + VIEW[v][k] * share[v], 0), fit = Math.max(1, of('wide') / Math.max(.35, (W - inset.l - inset.r) / H), 1 + low / H * .5 * share.city, H / Math.max(H * .3, H - low - sky) * of('tall'));
    cam.idle += dt; if (opt.rotate && !opt.calm && cam.idle > 4 && !cam.lock) cam.yaw += opt.view === 'stack' || (opt.gear === 'hardware' && opt.view === 'city') ? dt * .05 * Math.cos(time * .15) : dt * .045;       // floors and hardware only sway, because they read best from the front
    const k = 1 - Math.exp(-dt * 9); for (const a of ['yaw', 'pitch', 'dist', 'tx', 'ty', 'tz']) cam['_' + a] += (cam[a] - cam['_' + a]) * k;
    eyeDist = cam._dist * Math.min(2.4, fit); const at = [cam._tx, cam._ty + of('lift'), cam._tz], d = cam._dist * Math.min(2.4, fit), cp = Math.cos(cam._pitch); eye = [at[0] + Math.sin(cam._yaw) * cp * d, at[1] + Math.sin(cam._pitch) * d, at[2] + Math.cos(cam._yaw) * cp * d]; if (share.city > .5) eye[1] = Math.max(.8, eye[1]);
    const [v, x, y, z] = look(eye, at), fov = .72, pr = perspective(fov, W / H, .5, 220); pr[8] = (inset.r - inset.l) / W; pr[9] = -(low * lerp(1, .8, share.city) - sky * (1 - share.city)) / H; basis = { x, y, z, tan: [Math.tan(fov / 2) * W / H, Math.tan(fov / 2)] }; vp = mul(pr, v);
  }
  const project = p => { const w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15]; if (w < .1) return null; return [((vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12]) / w * .5 + .5) * W, (.5 - (vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13]) / w * .5) * H, w]; };
  const along = (l, t) => { const S = l.city.length - 1, f = clamp(t, 0, 1) * S, i = Math.min(S - 1, Math.floor(f)), u = f - i, e = k => mixed(v => l[v][k]); return lerp3(e(i), e(i + 1), u); };

  // ---------- what each machine looks like right now (only shows what the player knows) ----------
  function look2(n) {
    const f = n.inf && n.inf.known ? n.inf : null;
    if (n.busy === 'restore') return { c: col.good, hot: .35, lit: .15, tag: 'REBUILD' };
    if (f && f.locked) return { c: col.bad, hot: .5, lit: 0, solid: 0, tag: 'LOCKED' };
    if (f) return { c: col.bad, hot: 1, lit: .5, tag: 'INFECTED' };
    if (n.iso) return { c: col.iso, hot: 0, lit: .06, tag: 'ISOLATED' };
    if (game.t - n.alert < root.Sim.ALERT && n.alert > n.checked) return { c: col.warn, hot: .55, lit: .4, tag: 'ALERT' };
    return { c: n.kind === 'jewel' ? col.good : col.main, hot: 0, lit: n.kind === 'jewel' ? .62 : .42, tag: n.patched ? 'PATCHED' : '' };
  }

  // ---------- one frame ----------
  function frame(now, dt) {
    if (!game) return; resize(); if (W < 4 || H < 4) return; time += opt.calm ? dt * .25 : dt; camera(dt);
    const m = share.stars, ground = 1 - m, modern = ok && opt.gear !== 'retro', items = {}, fields = [], halo = [], boxes = [], cages = [], shells = [], spr = [], dark = c => c.map((v, i) => lerp(col.bg[i], v, .5));
    pos.forEach((p, i) => { const n = game.nodes[i]; p.at = mixed(v => p[v]); if (!opt.calm) p.at[1] += Math.sin(time * .6 + p.seed * 20) * .07 * m; p.scale = VIEWS.reduce((c, v) => c + size(n.kind, v) * share[v], 0); p.turn = opt.gear === 'retro' ? m * (time * .12 + p.rot) : m * (cam._yaw + .3 * Math.sin(time * .35 + p.seed * 20)); p.look = look2(n); p.h = HEIGHT[n.kind] * p.scale; p.base = p.at[1] - p.h * .5 * m; });
    pos.forEach((p, i) => {
      const n = game.nodes[i], k = p.look, s = p.scale, c = Math.cos(p.turn), sn = Math.sin(p.turn), pick = i === sel ? .35 : i === hov ? .2 : 0;
      const j = n.busy && game.jobs.find(j => j.node === i), q = j ? Math.min(1, j.t / j.time) : 0, cut = j && j.tool === 'restore' ? p.base + p.h * (.04 + .96 * q) : 0; p.hit = Math.max(0, p.hit - dt * 1.3); p.snap = Math.max(0, p.snap - dt * 1.8);
      if (modern) (items[n.kind] ||= []).push(p.at[0], p.base, p.at[2], s, s, s, p.turn, ...k.c, k.hot + pick * .5 + p.hit * 2.2, k.lit + p.hit, p.seed, cut ? 100 + cut : k.solid === 0 ? 0 : 1);
      else for (const b of MODEL[n.kind]) boxes.push(p.at[0] + (b[0] * c + b[2] * sn) * s, p.base + b[1] * s, p.at[2] + (-b[0] * sn + b[2] * c) * s, b[3] * s, b[4] * s, b[5] * s, ...k.c, k.hot + pick, k.lit, p.seed, k.solid === 0 ? 0 : 1, p.turn);
      const w = WIDTH[n.kind] * s, mid = [p.at[0], p.base + p.h / 2, p.at[2]];
      // the shield rises while a crew works on it, slams shut with a flash, and sinks again when the machine is reconnected
      const up = n.iso ? j && j.tool === 'connect' ? 1 - q * .7 : 1 : j && j.tool === 'isolate' ? .12 + .4 * q : 0; if (n.iso && !p.was) p.snap = 1; p.was = n.iso; p.shut += (up - p.shut) * (opt.calm ? 1 : 1 - Math.exp(-dt * (up === 1 ? 17 : 9)));
      if (p.shut > .03 && modern) fields.push(p.at[0], p.base - .08 - .1 * m, p.at[2], w + .55, (p.h + .5) * p.shut, w + .55, p.turn, ...col.iso, p.snap, 0, p.seed, 1);
      else if (p.shut > .03) cages.push(p.at[0], p.base - .1 * m, p.at[2], w + .7, (p.h + .6) * p.shut, w + .7, ...col.iso, 0, 0, 0, .9 + p.snap, p.turn);
      if (p.snap > .02) spr.push(p.at[0], p.base + .1, p.at[2], w * .8 + (1 - p.snap) * 3.2, 1, 1, 1, ...col.iso, p.snap * 1.1);
      // defenses: a decoy floats beside its machine, a sensor blinks on top, a tripwire circles the base
      if (n.def && n.def.decoy) { const a = p.turn + 2.3, r = w * .5 + .85; shells.push(p.at[0] + Math.cos(a) * r, p.base + .95 + .12 * Math.sin(time * 1.3 + p.seed * 9), p.at[2] + Math.sin(a) * r, .52, 0, 0, time * .7, ...col.good, 1.1); }
      if (n.def && n.def.sensor) { const b = .5 + .5 * Math.sin(time * 3 + p.seed * 9); spr.push(p.at[0], p.base + p.h + .35, p.at[2], .55, .55, 0, 0, ...col.good, .5 + .7 * b, p.at[0], p.base + p.h + .35, p.at[2], .5 + .5 * b, 1, 1, 0, ...col.good, .8 * (1 - b)); }
      if (n.trip) for (const y of [.12, p.h * .4]) spr.push(p.at[0], p.base + y, p.at[2], w * .72 + .55 + .06 * Math.sin(time * 6), 1, 1, .3, ...col.warn, .9);
      if (m > .02 && (modern ? i === sel || (k.hot > .4 && opt.gear === 'glass') : n.kind !== 'pc' || k.hot > .4 || i === sel)) shells.push(...mid, Math.max(w, p.h) * (n.kind === 'jewel' ? .72 : .66), 0, 0, time * .2 + p.rot, ...k.c, m * (k.hot > .4 ? 1.2 : n.kind === 'jewel' ? .9 : i === sel ? .8 : .3));
      if (modern) { if (ground > .1) spr.push(p.at[0], p.base + .04, p.at[2], w * 1.15 + 1.1, 1, 4, 0, ...k.c, ground * (opt.gear === 'glass' ? .3 : .13 + k.hot * .4)); if (k.hot > .4) halo.push(...mid, Math.max(w, p.h) * 1.5 + 1, 1, 5, 0, ...k.c, .34 + .1 * Math.sin(time * 3.4 + p.seed * 9)); }
      else if (k.hot > .4) spr.push(...mid, w * 1.9, p.h * .9 + 1, 0, 0, ...k.c, .22 + .1 * Math.sin(time * 4 + p.seed * 9));
      if (n.kind === 'jewel') { spr.push(p.at[0], p.base, p.at[2], 1.5 * s + .5, share.city * 15 + share.stack * 7 + .01, 2, 0, ...k.c, .42 * ground); spr.push(p.at[0], m > .5 ? mid[1] : p.base + .06, p.at[2], lerp(3, 2, m) + .12 * Math.sin(time * 1.5), 1, m > .5 ? 3 : 1, 0, ...k.c, modern ? .26 : .5); }
      if (n.patched && !(n.inf && n.inf.known) && !n.iso && n.busy !== 'restore') spr.push(p.at[0], m > .5 ? mid[1] : p.base + .05, p.at[2], w * .78 + .3, 1, m > .5 ? 3 : 1, 0, ...col.good, modern ? .15 : .3);
      if (i === sel) spr.push(p.at[0], m > .5 ? mid[1] : p.base + .07, p.at[2], (w * .85 + .9) * (1 + .04 * Math.sin(time * 5)), 1, m > .5 ? 3 : 1, modern ? .4 : 1, ...col.good, modern ? .6 : .95);
      if (j) {
        if (j.tool === 'scan') { const y = p.base + p.h * (.5 - .5 * Math.cos(q * TAU * 1.5)), r = (q * 2) % 1; for (const o of [0, .1, .2]) spr.push(p.at[0], y - o, p.at[2], w * .8 + .25, 1, 1, 2.6 - o * 9, ...col.good, .85 - o * 3); spr.push(p.at[0], m > .5 ? mid[1] : p.base + .08, p.at[2], 1 + r * lerp(4, 7, share.city), 1, m > .5 ? 3 : 1, 1, ...col.good, (1 - r) * .8); }
        else if (j.tool === 'restore') { const y = modern ? cut : p.base + q * p.h; spr.push(p.at[0], y, p.at[2], w * .74 + .2, 1, 1, 2, ...col.good, .85, p.at[0], y, p.at[2], w * .6, 4, 2, 0, ...col.good, .45); }
        else if (j.tool === 'patch') for (const o of [0, .5]) { const r = (q * 2 + o) % 1; spr.push(p.at[0], p.base + p.h * (1 - r) + .06, p.at[2], lerp(w * 1.25, w * .78 + .3, r), 1, 1, .5, ...col.good, .25 + r * .75); }
        else spr.push(p.at[0], p.base, p.at[2], w * .7, 3, 2, 0, ...col.iso, .5);
      }
    });
    // a wall stands on every link that crosses the edge of its department or zone
    if (game.walls && game.walls.length) for (const l of linkPts) { const A = root.Sim.area(game.nodes[l.a]), B = root.Sim.area(game.nodes[l.b]); if (A === B) continue; for (const [key, t] of [[A, .3], [B, .7]]) { if (!game.walls.includes(key)) continue; const g = along(l, t), u = sub(along(l, t + .03), along(l, t - .03)), flat = Math.abs(u[1]) > Math.hypot(u[0], u[2]), box = flat ? [g[0], g[1], g[2], 1.5, .14, 1.5, 0] : [g[0], g[1] - (m > .5 ? .75 : .1), g[2], 1.9, 1.55, .2, Math.atan2(u[0], u[2])]; if (modern) fields.push(...box, ...col.good, .22, 0, .5, 1); else cages.push(...box.slice(0, 6), ...col.good, 0, 0, 0, .9, box[6]); } }
    if (share.city > .02 && !modern) for (const d of decor) boxes.push(d[0], -.02, d[1], d[2], d[3] * share.city + .001, d[4], ...dark(col.dim).map(v => v * .62), 0, .13, d[5], 1, 0);
    // pulses running along links, and expanding rings
    for (let i = pulses.length - 1; i >= 0; i--) { const u = pulses[i]; u.t += dt / u.time; if (u.t < 0) continue; if (u.t >= 1) { pulses.splice(i, 1); const p = pos[u.to]; if (p) fx.push({ id: u.to, t: 0, c: u.c, r: 3.4 }); continue; } const l = linkPts[u.link]; if (!l) continue; for (let j = 0; j < 7; j++) { const t = u.t - j * .035; if (t < 0) break; const q = along(l, l.a === u.from ? t : 1 - t); spr.push(q[0], q[1] + .12, q[2], .85 - j * .09, .85 - j * .09, 0, 0, ...u.c, 1 - j * .13); } }
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], p = pos[f.id]; f.t += dt * 1.3; if (f.t >= 1 || !p) { fx.splice(i, 1); continue; } spr.push(p.at[0], m > .5 ? p.base + p.h / 2 : p.base + .1, p.at[2], .8 + f.t * f.r, 1, m > .5 ? 3 : 1, 1, ...f.c, (1 - f.t) * 1.2); }

    if (ok) draw(m, boxes, cages, shells, spr, modern && items, fields, halo); else flat(); labels(m);
    // keep it smooth: first draw a little less sharply, and only then drop the expensive effects
    if (ok && opt.auto && dt > .04 && dt < .5) { if (++slow > 45) { slow = 0; if (crisp > .62) crisp *= .86; else if (opt.quality === 'high') { opt.quality = 'fast'; crisp = 1; cb.slow && cb.slow(); } } } else slow = Math.max(0, slow - .5);
  }
  const use = (name, set) => { const p = P[name]; gl.useProgram(p.p); const u = p.u; if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp); if (u.uBg) gl.uniform3fv(u.uBg, col.bg); if (u.uMix) gl.uniform1f(u.uMix, 1 - share.city); if (u.uEye) gl.uniform3fv(u.uEye, eye); if (u.uFar) gl.uniform1f(u.uFar, Math.max(34, eyeDist * .98)); if (u.uT) gl.uniform1f(u.uT, time); if (u.uCol) gl.uniform3fv(u.uCol, col.main); set && set(u); };
  const put = (v, data) => { gl.bindBuffer(gl.ARRAY_BUFFER, v.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); gl.bindVertexArray(v.vao); return data.length / v.stride; };
  const machines = (items, each) => { for (const k in items) { const v = V[opt.gear + '_' + k]; if (v) each(v, items[k]); } };
  function sunlight(items) {                              // where the light reaches: one picture of the scene from the lamp's side
    gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, sunMap.fb); gl.viewport(0, 0, sunMap.N, sunMap.N); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    const p = P.depth; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, sun); gl.uniform1f(p.u.uFlip, 1); machines(items, (v, d) => { const n = put(v, d); gl.drawArraysInstanced(gl.TRIANGLES, 0, v.verts, n); }); gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  const lit = (name, flip, soft, more) => use(name, u => { gl.uniform1f(u.uFlip, flip); gl.uniform1f(u.uDim, 1); if (u.uSh) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sunMap.tex); gl.uniform1i(u.uSh, 2); gl.uniformMatrix4fv(u.uSun, false, sun); gl.uniform1f(u.uSoft, soft); gl.activeTexture(gl.TEXTURE0); } more && more(u); });
  // Glass is drawn one machine at a time, far to near: first the inside of the back walls, then the front.
  function glassy(list, flip) {
    const one = (v, d) => { put(v, d); for (const front of [0, 1]) { gl.uniform1f(P.glass.u.uFront, front); gl.cullFace((front === 1) === (flip > 0) ? gl.BACK : gl.FRONT); gl.drawArraysInstanced(gl.TRIANGLES, 0, v.verts, 1); } };
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.CULL_FACE); lit('glass', flip, 0); list.sort((a, b) => b.d - a.d).forEach(x => one(x.v, x.data)); gl.disable(gl.CULL_FACE);
  }
  const queue = (v, data, out) => { for (let i = 0; i < data.length; i += 14) { const d = data.slice(i, i + 14); out.push({ v, data: d, d: len(sub([d[0], d[1] + d[4], d[2]], eye)) }); } };
  function draw(m, boxes, cages, shells, spr, items, fields, halo) {
    const high = opt.quality === 'high', hard = items && opt.gear === 'hardware', soft = hard && high && m < .5 ? 1 : 0, clear = []; if (items && !hard) machines(items, (v, d) => queue(v, d, clear)); if (items) queue(V.field, fields, clear); if (soft) sunlight(items);
    const out = fbo.ms; gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, out.w, out.h); gl.clearColor(...col.bg, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    use('sky', u => { gl.uniform3fv(u.uX, basis.x); gl.uniform3fv(u.uY, basis.y); gl.uniform3fv(u.uZv, basis.z); gl.uniform2fv(u.uTan, basis.tan); }); gl.bindVertexArray(V.sky.vao); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use('star', u => { gl.uniform1f(u.uPx, px); gl.uniform1f(u.uA, .18 + .5 * (1 - share.city)); }); gl.bindVertexArray(V.star.vao); gl.drawArrays(gl.POINTS, 0, V.star.verts); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    const nb = put(V.box, boxes), solids = flip => { lit('solid', flip, soft); machines(items, (v, d) => { const n = put(v, d); gl.drawArraysInstanced(gl.TRIANGLES, 0, v.verts, n); }); };
    const sign = a => { if (!texts) return; gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE); use('text', u => { gl.uniform1f(u.uA, .62 * a); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texts); gl.uniform1i(u.uTex, 0); }); gl.bindVertexArray(V.text.vao); gl.drawArrays(gl.TRIANGLES, 0, 24); gl.depthMask(true); };
    if (share.city > .02 && items) {
      if (high) { if (hard) solids(-1); else { glassy(clear.filter(x => x.v !== V.field), -1); gl.depthMask(true); } }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); lit('floor', 1, soft, u => { gl.uniform4fv(u.uZ, zones.flat()); gl.uniform1f(u.uA, share.city * (high ? 1 : 1.25)); }); gl.bindVertexArray(V.floor.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); sign(share.city); gl.disable(gl.BLEND);
    }
    if (hard) { solids(1); if (share.city > .02 && hall.length) { const q = col.dim, n = put(V.shelf, hall.flatMap(h => [h[0], 0, h[1], 1, share.city, 1, 0, q[0] * .8, q[1] * .8, q[2] * .8, 0, .3, h[2], 1])); gl.uniform1f(P.solid.u.uDim, .4); gl.drawArraysInstanced(gl.TRIANGLES, 0, V.shelf.verts, n); } }
    if (share.city > .02 && !items) {
      if (high) { use('box', u => { gl.uniform1f(u.uFlip, -1); gl.uniform1f(u.uWire, 0); gl.uniform1f(u.uDim, .75); }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, nb); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); use('ground', u => gl.uniform4fv(u.uZ, zones.flat())); gl.bindVertexArray(V.ground.vao); gl.drawArrays(gl.TRIANGLES, 0, 6);
      sign(share.city);
      gl.disable(gl.BLEND);
    }
    if (nb) { gl.bindVertexArray(V.box.vao); use('box', u => { gl.uniform1f(u.uFlip, 1); gl.uniform1f(u.uWire, 0); gl.uniform1f(u.uDim, 1); }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, nb); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    if (m > .02) { use('rings', u => { gl.uniform4f(u.uR, 3, RING.server, RING.hub, RING.edge); gl.uniform1fv(u.uCut, [...plan.cuts, 99, 99, 99, 99, 99].slice(0, 5)); gl.uniform1f(u.uA, m); }); gl.bindVertexArray(V.rings.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    if (share.stack > .02) { const n = put(V.plate, [0, 1, 2, 3].flatMap(i => [tower.hw, tower.hd, RISE * i - .02, 0])); use('plate', u => { gl.uniform1f(u.uA, share.stack); gl.uniform1f(u.uSmooth, items ? 1 : 0); }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n); }
    // link colors live in a tiny texture: row 0 = color, row 1 = flow speed, width, dash density
    const risk = game.nodes.map(n => root.Sim.atRisk(game, n.id)), N = linkPts.length, t = new Float32Array(N * 8); linkPts.forEach((l, i) => {
      const a = game.nodes[l.a], b = game.nodes[l.b], ia = a.inf && a.inf.known, ib = b.inf && b.inf.known, cut = root.Sim.offline(a) || root.Sim.offline(b), near = l.a === sel || l.b === sel || l.a === hov || l.b === hov;
      let c = col.main, al = near ? 1 : .5, sp = .16, w = near ? 1.7 : 1.05, den = 1.4, dir = 1;
      const tr = ia && a.inf.traced && a.inf.from === l.b ? -1 : ib && b.inf.traced && b.inf.from === l.a ? 1 : 0;
      if (tr) { c = col.bad; al = items ? 1.05 : 1.25; sp = .75; w = 2.2; den = 3; dir = tr; } else if (ia && ib) { c = col.bad; al = .75; sp = .3; } else if (risk[l.a].includes(l.b) || risk[l.b].includes(l.a)) { c = col.warn; al = items ? .62 : 1; sp = .4; w = items ? 1.4 : 1.7; den = 2.2; dir = risk[l.a].includes(l.b) ? 1 : -1; } else if (cut) { al = near ? .4 : .13; sp = 0; if (near) c = col.iso; }
      t.set([...c, al], i * 4); t.set([sp * dir, w, den * dir, 0], (N + i) * 4);
    });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, linkTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, 2, 0, gl.RGBA, gl.FLOAT, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    use('line', u => { gl.uniform1f(u.uPx, px); gl.uniform2f(u.uRes, out.w, out.h); gl.uniform1i(u.uLink, 0); gl.uniform3f(u.uShare, share.city, share.stars, share.stack); gl.uniform1f(u.uSmooth, items ? 1 : 0); }); gl.bindVertexArray(V.line.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, segCount);
    if (shells.length) { const v = V['shell_' + opt.shape] || V.shell_diamond, n = put(v, shells); use('shell'); gl.drawArraysInstanced(gl.TRIANGLES, 0, v.verts, n); }
    if (cages.length) { const n = put(V.box, cages); use('box', u => { gl.uniform1f(u.uFlip, 1); gl.uniform1f(u.uWire, 1); gl.uniform1f(u.uDim, 1); }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n); }
    if (spr.length) { const n = put(V.sprite, spr); use('sprite', u => { gl.uniform3fv(u.uX, basis.x); gl.uniform3fv(u.uY, basis.y); }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n); }
    if (items && halo.length) { gl.disable(gl.DEPTH_TEST); const n = put(V.sprite, halo); use('sprite', u => { gl.uniform3fv(u.uX, basis.x); gl.uniform3fv(u.uY, basis.y); }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n); gl.enable(gl.DEPTH_TEST); }
    if (clear.length) glassy(clear, 1);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const main = fbo.main; { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, main.fb); gl.blitFramebuffer(0, 0, main.w, main.h, 0, 0, main.w, main.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    if (items) return finish(high && opt.glow > 0);
    gl.bindVertexArray(V.full.vao); const pass = (to, tex, mode, dx, dy) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height); use('post', u => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uMode, mode); gl.uniform2f(u.uDir, dx, dy); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, high ? fbo.a.tex : tex); gl.uniform1i(u.uGlow, 1); gl.uniform1f(u.uBloom, high ? opt.glow * 1.5 : 0); gl.uniform1f(u.uScan, opt.scan); gl.uniform1f(u.uLines, H / 3); }); gl.drawArrays(gl.TRIANGLES, 0, 6); };
    // while blurring, slot 1 must not hold the texture being written
    if (high) { const g = opt.glow; if (g > 0) { const a = fbo.a, b = fbo.b, safe = fbo.a; fbo.a = fbo.main; pass(a, main.tex, 0, 0, 0); for (let i = 1; i < 4; i++) { pass(b, a.tex, 1, i / a.w, 0); pass(a, b.tex, 1, 0, i / a.h); } fbo.a = safe; } } pass(null, main.tex, 2, 0, 0); gl.activeTexture(gl.TEXTURE0);
  }

  function finish(glow) {
    const paint = (to, tex, mode, k = 1) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.viewport(0, 0, to.w, to.h); use('bloom', u => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.tex); gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uMode, mode); gl.uniform2f(u.uDir, .5 / tex.w * k, .5 / tex.h * k); }); gl.drawArrays(gl.TRIANGLES, 0, 6); };
    gl.bindVertexArray(V.bloom.vao); const N = 6; if (glow) { for (let i = 0; i < N; i++) paint(fbo['g' + i], i ? fbo['g' + (i - 1)] : fbo.main, i ? 1 : 0, 2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = N - 1; i > 0; i--) paint(fbo['g' + (i - 1)], fbo['g' + i], 2, 1.2); gl.disable(gl.BLEND); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.bindVertexArray(V.final.vao); use('final', u => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, glow ? fbo.g0.tex : fbo.main.tex); gl.uniform1i(u.uGlow, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fbo.main.tex); gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uBloom, glow ? opt.glow * .3 : 0); }); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
  }

  // ---------- labels, selection marks and the flat fallback, on a 2D canvas above the map ----------
  function flat() { ctx.clearRect(0, 0, W, H); ctx.fillStyle = col.css.bg; ctx.fillRect(0, 0, W, H); ctx.lineWidth = 1; const loop = L => { ctx.strokeStyle = col.css.dim; ctx.globalAlpha = .45; ctx.beginPath(); L.forEach((p, i) => { const q = project(p); if (q) i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.stroke(); ctx.globalAlpha = 1; };
    if (share.stars > .5) for (const r of [3, RING.server, RING.hub, RING.edge]) loop(Array.from({ length: 49 }, (_, i) => [Math.cos(i / 48 * TAU) * r, 0, Math.sin(i / 48 * TAU) * r])); if (share.stack > .5) for (let i = 0; i < 4; i++) loop([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, z]) => [x * tower.hw, i * RISE, z * tower.hd]));
    for (const l of linkPts) { ctx.strokeStyle = col.css.dim; ctx.beginPath(); for (let i = 0; i <= 14; i++) { const q = project(along(l, i / 14)); if (q) i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); } ctx.stroke(); } pos.forEach((p, i) => { const q = project([p.at[0], p.base, p.at[2]]), t = project([p.at[0], p.base + p.h, p.at[2]]); if (!q || !t) return; const r = 6 + WIDTH[game.nodes[i].kind] * 4; ctx.fillStyle = col.css.bg; ctx.strokeStyle = `rgb(${p.look.c.map(v => v * 255 | 0)})`; ctx.lineWidth = p.look.hot ? 3 : 1.5; ctx.fillRect(q[0] - r / 2, t[1], r, q[1] - t[1]); ctx.strokeRect(q[0] - r / 2, t[1], r, q[1] - t[1]); }); }
  const face = () => opt.face === 'sans' ? '"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif' : font;
  const icons = {};
  function labels(m) {
    if (ok) ctx.clearRect(0, 0, W, H); const list = [], boxes = [];
    pos.forEach((p, i) => {
      const n = game.nodes[i], k = p.look, big = n.kind === 'jewel' ? 3 : ['gateway', 'core', 'login', 'backup'].includes(n.kind) ? 2 : n.kind === 'pc' ? 0 : 1, known = k.tag && k.tag !== 'PATCHED', marks = [n.trip && 'trip', ...['decoy', 'sensor', 'copy'].filter(d => n.def && n.def[d])].filter(Boolean);
      let pr = i === sel ? 100 : i === hov ? 90 : known ? 60 + big : n.busy ? 50 : big * 10; if (n.kind === 'jewel') pr = Math.max(pr, 70); if (marks.length) pr = Math.max(pr, 45);
      if (opt.labels === 'none' && i !== sel && i !== hov) return; if (opt.labels === 'smart' && pr < 10) return;
      const top = project([p.at[0], p.base + p.h + .25, p.at[2]]); if (!top) return; list.push({ i, n, k, pr, top, known, marks });
    });
    list.sort((a, b) => b.pr - a.pr || a.top[2] - b.top[2]); ctx.textBaseline = 'middle'; const fs = Math.round(13 * (opt.text || 1));
    for (const l of list) {
      const { n, k, top } = l, tag = l.known ? k.tag : l.pr >= 90 && k.tag ? k.tag : ''; ctx.font = `500 ${fs}px ${face()}`; const w1 = ctx.measureText(n.name).width, w2 = tag ? ctx.measureText(' ' + tag).width : 0, w3 = l.marks.length * (fs + 4), w = w1 + w2 + w3 + 12, h = fs + 9, inside = top[0] > inset.l && top[0] < W - inset.r, x = clamp(top[0] - w / 2, (inside ? inset.l : 0) + 4, W - w - 4 - (inside ? inset.r : 0)), y = top[1] > (inset.t || 0) ? Math.max((inset.t || 0) + 4, top[1] - 14 - h) : top[1] - 14 - h;
      if (boxes.some(b => x < b[0] + b[2] + 3 && x + w + 3 > b[0] && y < b[1] + b[3] + 2 && y + h + 2 > b[1]) && l.pr < 90) continue; boxes.push([x, y, w, h]);
      const c = `rgb(${k.c.map(v => v * 255 | 0)})`; ctx.strokeStyle = c; ctx.globalAlpha = .7; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(top[0], y + h); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = col.css.plate; if (opt.face === 'sans') { ctx.beginPath(); ctx.roundRect(x + .5, y + .5, w - 1, h - 1, 5); ctx.fill(); if (l.pr >= 50) { ctx.globalAlpha = .85; ctx.strokeStyle = c; ctx.stroke(); ctx.globalAlpha = 1; } } else { ctx.fillRect(x, y, w, h); if (l.pr >= 50) { ctx.strokeStyle = c; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1); } }
      ctx.fillStyle = l.known || l.pr >= 90 ? col.css.ink : col.css.text; ctx.fillText(n.name, x + 6, y + h / 2 + 1); if (tag) { ctx.fillStyle = l.known ? `rgb(${k.c.map(v => (v * .82 + .18) * 255 | 0)})` : col.css.text; ctx.fillText(' ' + tag, x + 6 + w1, y + h / 2 + 1); }
      l.marks.forEach((d, q) => { ctx.save(); ctx.translate(x + 9 + w1 + w2 + q * (fs + 4), y + (h - fs) / 2); ctx.scale(fs / 24, fs / 24); ctx.strokeStyle = `rgb(${(d === 'trip' ? col.warn : col.good).map(v => v * 255 | 0)})`; ctx.lineWidth = 2.2; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(icons[d] ||= new Path2D(root.Gear.ICON[d])); ctx.restore(); });
    }
    // zone names beside each ring or floor, on the left of the screen or else the right, left out when a machine name is in the way
    const zone = (t, spots, a) => { for (const p of spots) { const q = project(p); if (!q || q[0] < inset.l || q[0] > W - inset.r) continue; const w = ctx.measureText(t).width + 8, h = fs + 4, x = clamp(q[0] - w / 2, inset.l + 4, W - inset.r - w - 4), y = q[1] - h / 2; if (boxes.some(b => x < b[0] + b[2] + 2 && x + w + 2 > b[0] && y < b[1] + b[3] && y + h > b[1])) continue; boxes.push([x, y, w, h]); ctx.globalAlpha = a; ctx.fillStyle = col.css.bg; ctx.fillRect(x, y, w, h); ctx.fillStyle = col.css.text; ctx.fillText(t, x + 4, q[1] + 1); ctx.globalAlpha = 1; return; } };
    ctx.font = `500 ${Math.round(fs * .85)}px ${face()}`;
    if (m > .6) for (const [t, r] of [['VAULT', 3], ['SERVERS', RING.server], ['OFFICES', RING.hub], ['EDGE', RING.edge]]) zone(t, [-1, 1, -.94, .94].map(d => { const a = Math.atan2(basis.x[2] * Math.sign(d), basis.x[0] * Math.sign(d)) + (Math.abs(d) < 1 ? .3 : 0); return [Math.cos(a) * r, 0, Math.sin(a) * r]; }), (m - .6) * 2.5);
    if (share.stack > .6) ['INTERNET EDGE', 'OFFICES', 'SERVERS', 'VAULT'].forEach((t, i) => zone(t, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * tower.hw, i * RISE, z * tower.hd]).sort((a, b) => (project(a) || [0])[0] - (project(b) || [0])[0]).filter((_, k) => k === 0 || k === 3), (share.stack - .6) * 2.5));
    // progress arcs for running jobs
    for (const j of game.jobs) { const p = pos[j.node], q = p && project([p.at[0], p.base + p.h * .5, p.at[2]]); if (!q) continue; const r = clamp(320 / q[2], 12, 26); ctx.lineWidth = 4; ctx.strokeStyle = col.css.plate; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.stroke(); ctx.lineWidth = 2.5; ctx.strokeStyle = col.css.ink; ctx.beginPath(); ctx.arc(q[0], q[1], r, -1.571, -1.571 + 6.283 * Math.min(1, j.t / j.time)); ctx.stroke(); }
  }

  // ---------- mouse, touch and wheel ----------
  function pickAt(x, y) { let best = -1, bd = 1e9; pos.forEach((p, i) => { const n = game.nodes[i], w = WIDTH[n.kind] * p.scale * .62, a = project([p.at[0], p.base, p.at[2]]), b = project([p.at[0], p.base + p.h, p.at[2]]); if (!a || !b) return; const real = w / a[2] * H / (2 * basis.tan[1]), r = Math.max(13, real), t = clamp((a[1] - y) / Math.max(1, a[1] - b[1]), 0, 1), d = Math.hypot(x - lerp(a[0], b[0], t), y - lerp(a[1], b[1], t)); if (d > r + 5) return; const score = d <= Math.max(4, real * .7) ? a[2] : 1000 + d; if (score < bd) { bd = score; best = i; } }); return best; }
  function input() {
    const pts = new Map(); let moved = 0, pinch = 0, last = null, clickT = 0; const at = e => { const r = over.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pan = (dx, dy) => { if (opt.view === 'stack') { cam.ty = clamp(cam.ty + dy * cam.dist / 700, -11, 13); dy = 0; } const k = cam.dist / 700, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); cam.tx = clamp(cam.tx - (dx * c + dy * s) * k, -20, 20); cam.tz = clamp(cam.tz - (-dx * s + dy * c) * k, -20, 18); cam.lock = true; };
    over.addEventListener('pointerdown', e => { over.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); moved = 0; cam.idle = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); last = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; } });
    over.addEventListener('pointermove', e => {
      const p = at(e); if (!pts.has(e.pointerId)) { const h = game && vp ? pickAt(...p) : -1; if (h !== hov) { hov = h; over.style.cursor = h < 0 ? 'grab' : 'pointer'; } return; }
      const o = pts.get(e.pointerId), dx = p[0] - o[0], dy = p[1] - o[1]; pts.set(e.pointerId, p); moved += Math.abs(dx) + Math.abs(dy); cam.idle = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; cam.dist = clamp(cam.dist * pinch / Math.max(20, d), 12, 74); pinch = d; pan(c[0] - last[0], c[1] - last[1]); last = c; }
      else if (moved > 5) { if (e.buttons & 6 || e.shiftKey) pan(dx, dy); else { cam.yaw -= dx * .0055; cam.pitch = clamp(cam.pitch + dy * .0045, .1, 1.35); } }
    });
    const up = e => { if (!pts.delete(e.pointerId)) return; if (e.type === 'pointerup' && moved <= 6 && !pts.size && game) { const p = at(e), i = pickAt(...p), dbl = performance.now() - clickT < 320; clickT = performance.now(); if (dbl && i >= 0) focus(i); cb.select && cb.select(i, e); } };
    over.addEventListener('pointerup', up); over.addEventListener('pointercancel', up); over.addEventListener('pointerleave', () => hov = -1); over.addEventListener('contextmenu', e => e.preventDefault());
    over.addEventListener('wheel', e => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(clamp(e.deltaY, -120, 120) * .0014), 12, 74); cam.idle = 0; }, { passive: false });
  }
  function focus(i) { const p = pos[i]; if (!p) return; const q = p[opt.view]; cam.tx = q[0]; cam.ty = opt.view === 'city' ? 1 : q[1] - VIEW[opt.view].lift + (opt.view === 'stack' ? 1 : 0); cam.tz = q[2]; cam.dist = opt.view === 'city' ? 20 : 17; cam.lock = true; cam.idle = 0; }
  function home() { const v = VIEW[opt.view]; cam.tx = 0; cam.ty = opt.view === 'city' ? 1 : 0; cam.tz = opt.view === 'city' ? -1 : 0; cam.dist = v.dist; cam.pitch = v.pitch; cam.yaw = v.yaw + TAU * Math.round((cam.yaw - v.yaw) / TAU); cam.lock = false; }

  root.Map3D = {
    init, frame, focus, home, cam, opt, project, pickAt,
    get is3d() { return ok; }, get positions() { return pos; }, get share() { return share; },
    set(s) { game = s; sel = hov = -1; pulses = []; fx = []; place(s); }, state(s) { game = s; },
    select(i) { sel = i; }, view(v) { v = VIEWS.includes(v) ? v : 'city'; if (v === opt.view) return; opt.view = v; home(); }, snap() { raw = VIEWS.map(v => v === opt.view ? 1 : 0); blend(); for (const a of ['yaw', 'pitch', 'dist', 'tx', 'ty', 'tz']) cam['_' + a] = cam[a]; },
    theme(c) { col = c; }, insets(l, r, b = 0, t = 0) { inset = { l, r, b, t }; }, get inset() { return inset; }, options(o) { const arcs = opt.arcs, gear = opt.gear, sharp = opt.quality; Object.assign(opt, o); if (o.gear) { opt.gear = gear; if (o.gear !== gear) wear(ok ? o.gear : 'retro'); } if (o.quality && o.quality !== sharp) crisp = 1; if (game && (opt.arcs !== arcs || opt.gear !== gear)) { const keep = sel; place(game); sel = keep; } }, signs,
    turn(dx, dy) { cam.yaw += dx; cam.pitch = clamp(cam.pitch + dy, .1, 1.35); cam.idle = 0; }, zoom(f) { cam.dist = clamp(cam.dist * f, 12, 74); cam.idle = 0; },
    pulse(from, to, bad = true, delay = 0, time = .9) { const link = linkPts.findIndex(l => (l.a === from && l.b === to) || (l.b === from && l.a === to)); if (link >= 0) pulses.push({ link, from, to, t: -delay / time, time, c: bad ? col.bad : col.good }); },
    hit(id) { if (pos[id]) pos[id].hit = 1; },
    ring(id, kind = 'bad', r = 4) { fx.push({ id, t: 0, r, c: col[kind] || col.bad }); }
  };
})(window);

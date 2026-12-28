// What everything is made of.
//
// One physically based material covers plaster, stone, tile, wood, cloth,
// leaves and boats. It carries the art direction of the game: before a colour
// arrives, *everything* is bleached to chalk, and when a print is hung the
// print, and the ordinary colours of roofs and leaves, soak in from that spot
// with a wet front that dries behind it.
import * as THREE from '../../vendor/three.js'
import { K } from '../layout.js'

export const SPOTS = 64

/** Shared uniforms. The stage updates these once and every surface follows. */
export const shared = {
  time: { value: 0 },
  sun: { value: new THREE.Vector3(-0.42, 0.6, 0.55).normalize() },
  sunColour: { value: new THREE.Color(1, 0.93, 0.8) },
  haze: { value: new THREE.Color(0.7, 0.78, 0.86) },
  hazeSun: { value: new THREE.Color(1.0, 0.86, 0.66) },
  hazeDensity: { value: 0.0065 },
  detail: { value: null },
  prints: { value: null },
  spots: { value: new THREE.DataTexture(new Float32Array(SPOTS * 3 * 4), 3, SPOTS, THREE.RGBAFormat, THREE.FloatType) },
  caustic: { value: 1 },
  wash: { value: 0 },
  given: { value: 0 },
  lamps: { value: 0 },
  wet: { value: 0 }
}

export const NOISE = /* glsl */`
float hash21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
`

const DETAIL = /* glsl */`
in vec2 uv; out vec4 o;
${NOISE}
float wrap(vec2 i, float n){return hash21(mod(i,n)+n*3.7);}
float noise(vec2 p, float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wrap(i,n),wrap(i+vec2(1,0),n),f.x),mix(wrap(i+vec2(0,1),n),wrap(i+vec2(1,1),n),f.x),f.y);}
float fbm(vec2 p, float n){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*noise(p*n,n);p+=.37;n*=2.;a*=.5;}return s;}
vec3 cells(vec2 p, float n){p*=n;vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=i+g;vec2 r=g+vec2(wrap(q,n),wrap(q+7.3,n))-f;float d=dot(r,r);if(d<a){b=a;a=d;id=wrap(q+3.1,n);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b)-sqrt(a),id);}
void main(){
  vec2 q=uv+vec2(fbm(uv,6.),fbm(uv+.5,6.))*.06;
  float soft=fbm(uv,4.);
  float trowel=fbm(vec2(q.x*.5,q.y)+.2,8.)*.6+noise(vec2(q.x*8.,q.y*40.),40.)*.25+fbm(q,32.)*.3;
  float crack=smoothstep(.0,.07,cells(q,7.).y);
  float grit=fbm(uv,64.);
  o=vec4(soft,trowel,crack,grit);
}`

/** Tiling height fields for every surface, drawn once on the GPU. */
export function makeDetail(renderer, size = 1024) {
  const target = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, fragmentShader: 'precision highp float;' + DETAIL,
    vertexShader: 'in vec3 position; out vec2 uv; void main(){uv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}'
  }))
  quad.frustumCulled = false
  const scene = new THREE.Scene().add(quad)
  renderer.setRenderTarget(target); renderer.render(scene, new THREE.Camera()); renderer.setRenderTarget(null)
  quad.material.dispose(); quad.geometry.dispose()
  shared.detail.value = target.texture
}

/** Air: thicker near the water, warmer toward the sun. */
export const HAZE = /* glsl */`
uniform vec3 haze, hazeSun, sun; uniform float hazeDensity;
vec3 throughAir(vec3 c, vec3 world, vec3 eye){
  vec3 v=world-eye; float d=length(v); v/=max(d,1e-4);
  float h=max(world.y,0.)*.5+max(eye.y,0.)*.5;
  float f=1.-exp(-max(d-6.,0.)*hazeDensity*exp(-h*.028));
  float s=pow(max(dot(v,sun),0.),6.);
  return mix(c,mix(haze,hazeSun,s*.8),clamp(f,0.,1.));
}`

/** Light bounced up from ripples. The pattern is two drifting folded sine
 * fields, sharpened where they focus, as real caustics do. */
export const CAUSTIC = /* glsl */`
float causticAt(vec2 p, float t){
  mat2 m=mat2(.8,-.6,.6,.8); float s=0.,w=1.; vec2 q=p*1.6;
  for(int i=0;i<3;i++){q=m*q+vec2(sin(q.y*1.3+t*.9),cos(q.x*1.2-t*.7))*.55; s+=abs(sin(q.x)*sin(q.y))*w; w*=.6; q*=1.35;}
  return pow(clamp(1.-s*.62,0.,1.),3.2)*2.4;
}`

const VERTEX_HEAD = /* glsl */`
attribute vec4 info;
varying vec4 vInfo; varying vec3 vWorld; varying vec2 vMetre; varying vec3 vFlatN;
uniform float time;
`
const FRAGMENT_HEAD = /* glsl */`
precision highp sampler2DArray;
varying vec4 vInfo; varying vec3 vWorld; varying vec2 vMetre; varying vec3 vFlatN;
uniform float time, caustic, wash, wet, lamps, given; uniform vec3 sunColour; uniform sampler2D detail; uniform sampler2DArray prints; uniform sampler2D spots;
${HAZE}
${CAUSTIC}
${NOISE}
#ifdef FIGURE
uniform vec2 uGaze; uniform float uFace, uInky;
#endif
float sGloss, sHeight, sMetal, sGlow; vec2 sSlope; float sReveal, sFront;
vec4 tap(vec2 p){return texture2D(detail,p);}
// What the houses were painted before they went white.
const vec3 LIME[8]=vec3[8](vec3(.74,.43,.12),vec3(.68,.26,.22),vec3(.24,.43,.60),vec3(.36,.52,.33),vec3(.62,.24,.11),vec3(.80,.63,.25),vec3(.48,.34,.56),vec3(.16,.46,.44));
// Height of a surface, in millimetres or so.
float relief(int m, vec2 p){
  if(m==0){vec4 a=tap(p*.17),b=tap(p*.9); float chip=smoothstep(.30,.36,a.r+.06*b.r); return a.g*1.1+b.g*.45+chip*.9+(1.-smoothstep(.0,1.,tap(p*.11+.3).b))*-.7;}
  if(m==1){vec2 q=p*vec2(1.6,2.6); q.x+=.5*floor(mod(q.y,2.)); vec2 e=min(fract(q),1.-fract(q)); float j=smoothstep(.0,.05,min(e.x/1.6,e.y/2.6)*1.6); return j*1.5+tap(p*.6).r*1.1+tap(p*2.1).a*.5;}
  if(m==2){float c=abs(fract(p.x*4.2)-.5)*2.; float r=fract(p.y*2.7); return (1.-c*c)*3.2+r*1.4+tap(p*.8).a*.5;}
  if(m==3){float g=tap(vec2(p.x*.12,p.y*1.7)).g+.4*tap(vec2(p.x*.5,p.y*5.)).r; return g*1.3;}
  if(m==4){return sin(p.x*900.)*.06+sin(p.y*900.)*.06+tap(p*.7).r*.8;}
  if(m==9){vec2 q=p*vec2(4.,12.); q.x+=.5*floor(mod(q.y,2.)); vec2 e=min(fract(q),1.-fract(q)); return smoothstep(0.,.12,min(e.x,e.y*.6))*1.6+tap(p*2.).a*.6;}
  if(m==6){return tap(vec2(p.x*.2,p.y*2.)).g*.5;}
  if(m==11){return sin((p.x*8.+p.y*60.))*1.2;}
  if(m==15){return tap(p*6.).a*.10+tap(p*2.).r*.12;}
  if(m==16){return tap(vec2(p.x*22.,p.y*1.6)).a*1.5;}
  if(m==17||m==18){return (sin(p.x*2600.)+sin(p.y*2600.))*.02+tap(p*1.6).r*.9+tap(p*5.).g*.3;}
  if(m==20){return tap(p*3.).b*.4+tap(p*2.).r*.5;}
  if(m==21){return sin(p.y*900.)*.12+sin(p.x*700.)*.08;}
  return tap(p*1.3).a*.35;
}
vec3 natural(int m, vec2 p, float seed, float n){
  if(m==1) return mix(vec3(.56,.52,.46),vec3(.42,.40,.37),n);
  if(m==2) return mix(vec3(.52,.17,.075),vec3(.66,.29,.14),hash21(floor(p*vec2(4.2,2.7))+seed));
  if(m==3) return mix(vec3(.16,.075,.035),vec3(.29,.15,.07),n);
  if(m==4) return vec3(.78,.72,.6);
  if(m==5) return vec3(.03,.045,.06);
  if(m==6) return vec3(.05,.045,.05);
  if(m==7) return vec3(.05,.05,.055);
  if(m==8) return mix(vec3(.05,.12,.028),vec3(.11,.2,.045),n);
  if(m==9) return mix(vec3(.42,.2,.13),vec3(.55,.31,.2),hash21(floor(p*vec2(4.,12.))));
  if(m==10) return mix(vec3(.62,.035,.22),vec3(.8,.13,.36),n);
  if(m==11) return vec3(.42,.33,.2);
  if(m==12) return vec3(.95,.62,.2);
  if(m==13) return vec3(.8,.76,.68);
  if(m==14) return vec3(.86,.82,.74);
  if(m==15){ if(seed>.84&&seed<.88) return vec3(.47,.165,.115); vec3 s=mix(vec3(.78,.45,.31),vec3(.17,.07,.036),seed); return s*mix(.96,1.04,n); }
  if(m==16) return seed>.5?mix(vec3(.42,.38,.34),vec3(.62,.58,.52),n):mix(vec3(.018,.009,.006),vec3(.16,.066,.028),seed*1.6+n*.12);
  if(m==17) return mix(vec3(.10,.15,.2),mix(vec3(.38,.3,.22),vec3(.84,.77,.64),smoothstep(.4,.9,seed)),smoothstep(.14,.3,seed));
  if(m==18) return seed<.15?vec3(.03,.032,.04):seed<.3?vec3(.018,.075,.085):seed<.5?vec3(.11,.09,.075):vec3(.17,.075,.04);
  if(m==20) return mix(vec3(.07,.032,.017),vec3(.16,.078,.04),n);
  if(m==21) return mix(vec3(.56,.4,.17),vec3(.76,.58,.29),n);
  return mix(vec3(.80,.755,.68),vec3(.86,.83,.77),n);
}
`
const SURFACE = /* glsl */`
{
  int m=int(vInfo.x+.5); vec2 p=vMetre; float seed=vInfo.w;
  float scale=.0042; vec2 e=vec2(.012,0.);

  float fade=1.-smoothstep(18.,80.,length(vViewPosition));
  sHeight=relief(m,p);
  sSlope=fade>0.?vec2(relief(m,p+e.xy)-sHeight,relief(m,p+e.yx)-sHeight)*scale/e.x*fade:vec2(0.);
  vec4 big=tap(p*.05+seed), mid=tap(p*.31+seed*2.);
  float n=clamp(mid.r*1.2-.1,0.,1.);
  vec3 own=natural(m,p,seed,n);
  // Lacuna, bleached. A little warmth, a little dust, no colour at all.
  float dust=.86+.12*big.r-.1*(1.-mid.b)*float(m==0);
  vec3 chalk=vec3(.90,.872,.815)*dust*(m==5?.42:m==8||m==10?.80:m==2?.9:m==3?.86:m==7?.55:1.);
  chalk*=.93+.12*mid.g;
  // At the end the lagoon gives the old limewash back, and it spreads from the water.
  float back=0.; vec3 lime=vec3(.86,.83,.77);
  #if !defined(FIGURE)&&!defined(FOLK)
  if(given>0.){ back=smoothstep(0.,16.,given-distance(vWorld.xz,vec2(12.,-219.))+10.*(big.r-.5)); lime=mix(lime,LIME[int(fract(seed*7.31)*7.99)],back*.86); if(m==0) chalk=mix(chalk,lime*dust*(.93+.12*mid.g),back); }
  #endif
  sGloss=m==5?.12:m==6?.36:m==7?.5:m==13?.3:m==12?.28:m==4?.92:m==8?.62:.9-.12*mid.a;
  if(m==15) sGloss=.50-.1*mid.a; if(m==16) sGloss=.42; if(m==19) sGloss=.06; if(m==20) sGloss=.5; if(m==17||m==18||m==21) sGloss=.93;
  sMetal=m==12?1.:0.; sGlow=0.;
  // Has colour reached this point yet?
  sReveal=0.; sFront=0.; vec4 a=vec4(-1.),b=vec4(0.),cc=vec4(0.);
  int id=int(vInfo.y+.5);
  if(vInfo.y>-.5){
    a=texelFetch(spots,ivec2(0,id),0); b=texelFetch(spots,ivec2(1,id),0); cc=texelFetch(spots,ivec2(2,id),0);
    #ifdef FIGURE
    a.y=1e4;
    #endif
    float edge=distance(vWorld,b.xyz)+(big.r+mid.g-1.)*2.2+(tap(p*1.7).r-.5)*.5;
    #ifdef FOLK
    edge=.5+big.r*.6;
    #endif
    float reach=
    #if !defined(FIGURE)&&!defined(FOLK)
      vInfo.z>0.?(a.z>=vInfo.z?cc.z:-1.):
    #endif
      a.y;
    sReveal=(1.-smoothstep(reach-.12,reach+.12,edge));
    sFront=sReveal*smoothstep(reach-2.6,reach,edge)*step(.001,reach);
  } else if(vInfo.y<-1.5) sReveal=1.;
  if(back>0.&&m!=0&&m!=4&&m!=6&&m!=14&&m!=17) sReveal=max(sReveal,back);
  vec3 col=mix(chalk,own,sReveal);
  #ifdef FIGURE
  if(m==15&&seed<.84){ // a little blood near the surface, and Neris's freckles
    vec2 fr=p*vec2(330.,330.); vec2 fi=floor(fr); float fh=hash21(fi); float fd=length(fract(fr)-.5-.3*(vec2(hash21(fi+3.),hash21(fi+9.))-.5));
    float band=uFace*(1.-smoothstep(.012,.034,abs(p.y-1.432)))*(1.-smoothstep(.05,.1,abs(p.x))); col*=1.-.4*step(.62,fh)*(1.-smoothstep(.14,.36,fd))*band; col=mix(col,col*vec3(1.12,.78,.74),(1.-smoothstep(.0,.03,length(vec2(abs(p.x)-.062,p.y-1.418))))*.5*uFace);
  }
  if(m==19){ vec2 q=vMetre-uGaze; float r=length(q); vec3 iris=seed<.3?vec3(.09,.16,.05):seed<.5?vec3(.11,.045,.014):seed<.65?vec3(.05,.1,.13):vec3(.13,.15,.16);
    col=mix(vec3(.78,.74,.69),iris*(1.+1.4*smoothstep(.12,.4,r)),(1.-smoothstep(.46,.50,r))); col=mix(col,vec3(.004),(1.-smoothstep(.2,.235,r))); col=mix(col,vec3(.01),(1.-smoothstep(.0,.05,abs(r-.48)))*.7); col*=mix(1.,.45,smoothstep(.15,.75,vMetre.y)); }
  #endif
  bool wears=m==0||m==4||m==6||m==14||m==17;
  if(wears&&a.x>=0.&&sReveal>0.){
    vec2 q=p*a.w+cc.xy; vec4 t=texture(prints,vec3(q*vec2(1.,1.5),floor(a.x+.5))); t.rgb*=t.rgb;
    float ink=smoothstep(.06,.4,t.a), metal=smoothstep(.62,.95,t.a);
    // Ink sits in the plaster: thinner on the high spots, gone where it chipped.
    float hold=m==0?mix(.86,1.,mid.g)*(1.-.5*smoothstep(.62,.8,tap(p*.17).r+.1*mid.a)):1.;
    vec3 ground=m==0?lime*dust:vec3(.88,.84,.76);
    col=mix(chalk,mix(ground,t.rgb,ink*hold),sReveal);
    sMetal=max(sMetal,metal*sReveal); sGloss=mix(sGloss,m==0?.72:sGloss-.1,ink*sReveal); sGloss=mix(sGloss,.3,metal*sReveal);
  }
  #ifdef FIGURE
  if(vInfo.y<-1.5&&m==4) col=vec3(.74,.66,.52)*(.9+.14*mid.g);
  if(m==4||m==17){ // old splashes of ink
    vec2 sg=p*26.+tap(p*2.).rg*.7, si=floor(sg); float sh=hash21(si+3.); vec2 sc2=fract(sg)-.5-.35*(vec2(hash21(si+5.),hash21(si+8.))-.5); float dot_=(1.-smoothstep(-.02,.05,length(sc2)-.27*fract(sh*37.)))*step(.8,sh); vec3 ic=.5+.5*cos(6.283*(hash21(si+1.)+vec3(0.,.33,.67))); if(vInfo.y<-1.5) col=mix(col,ic*ic*vec3(.75,.5,.65)+.02,dot_*.85*uInky); }
  float ao=vInfo.z; col*=mix(.42,1.,ao*ao);
  #endif
  #ifdef FOLK
  col*=mix(.5,1.,vInfo.z*vInfo.z);
  #endif
  // Tide line, splashes and moss at the foot of anything in the canal.
  float tide=(1.-smoothstep(.02,.62,vWorld.y+(mid.r-.5)*.35))*step(-.5,vWorld.y);
  if(m==0||m==1||m==9){col*=mix(1.,.55,tide*.8); col=mix(col,col*vec3(.62,.8,.62),tide*sReveal*.7); sGloss=mix(sGloss,.35,tide);}
  // The wet front dries behind itself.
  col*=1.-.32*sFront; sGloss=mix(sGloss,.16,sFront*.85);
  // Rain on Carnival night.
  float up=clamp(vFlatN.y,0.,1.); sGloss=mix(sGloss,.12+.2*mid.r,wet*(.45+.55*up)); col*=1.-.3*wet;
  // Lamps behind the glass, after dark. Not every room is in.
  if(m==5&&lamps>.01){ float room=hash21(floor(vWorld.xz*.42)+floor(vWorld.y*.36)*7.3); sGlow=lamps*step(.36,room)*(.45+.9*fract(room*17.))*(.8+.2*mid.g); }
  diffuseColor.rgb=col;
}
`

/** The one material. `extra` adds vertex motion for boats, cloth and birds. */
export function cityMaterial({ move = '', head = '', side = THREE.FrontSide, defines = {}, uniforms = {}, skinning = false } = {}) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, side, roughness: 1, metalness: 0, envMapIntensity: 1 })
  material.defines = { ...material.defines, ...defines }
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERTEX_HEAD + head)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo=info; vMetre=uv;\n' + move)
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
        { vec4 wp=vec4(transformed,1.); 
          #ifdef USE_INSTANCING
          wp=instanceMatrix*wp;
          #endif
          vWorld=(modelMatrix*wp).xyz; vFlatN=inverseTransformDirection(transformedNormal,viewMatrix); }`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAGMENT_HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sGloss,.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sMetal;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        { vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vMetre),s1=dFdy(vMetre);
          vec3 S=q0*s1.y-q1*s0.y, T=q1*s0.x-q0*s1.x; float d=s0.x*s1.y-s0.y*s1.x; float k=sign(d);
          float lS=length(S), lT=length(T);
          if(lS>1e-12&&lT>1e-12) normal=normalize(normal-(S/lS*sSlope.x+T/lT*sSlope.y)*k); }`)
      .replace('#include <opaque_fragment>', /* glsl */`
        { vec3 wn=inverseTransformDirection(normal,viewMatrix);
          vec3 from=vec3(sun.x,-sun.y,sun.z); float facing=max(dot(wn,normalize(from*vec3(1.,1.4,1.)))+.25,0.)*(1.-max(wn.y,0.));
          float low=exp(-max(vWorld.y,0.)*.42)*smoothstep(-.1,.35,vWorld.y);
          if(caustic*low*facing>.01){
            vec2 cp=vec2(dot(vWorld.xz,vec2(.78,.62)),vWorld.y*1.15+dot(vWorld.xz,vec2(-.62,.78))*.35);
            float fadeC=1.-smoothstep(14.,46.,length(vViewPosition));
            outgoingLight+=diffuseColor.rgb*vec3(1.,.95,.82)*causticAt(cp*1.15,time)*low*facing*caustic*1.5*fadeC;
          } }
        #ifdef FIGURE
        { vec3 wn=inverseTransformDirection(normal,viewMatrix); float nl=dot(wn,sun); int fm=int(vInfo.x+.5); vec3 toEye=normalize(cameraPosition-vWorld); float edge=pow(clamp(1.-dot(wn,toEye),0.,1.),3.);
          vec3 sc=sunColour*.32;
          if(fm==15){ float w=clamp((nl+.45)/1.45,0.,1.)-clamp(nl,0.,1.); outgoingLight+=diffuseColor.rgb*vec3(1.,.34,.2)*w*sc*.55+vec3(.9,.35,.2)*diffuseColor.r*edge*sc*.10; }
          else if(fm==16){ outgoingLight+=vec3(.5,.3,.18)*edge*clamp(nl+.5,0.,1.)*sc*.09; }
          else if(fm==4||fm==17||fm==18||fm==21){ outgoingLight+=diffuseColor.rgb*edge*clamp(nl+.6,0.,1.)*sc*.35; } }
        #endif
        outgoingLight+=vec3(2.6,1.18,.36)*sGlow;
        outgoingLight=throughAir(outgoingLight,vWorld,cameraPosition);
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'city' + move + head + JSON.stringify(defines)
  return material
}

/** Shadows need the same vertex motion. */
export function depthMaterial({ move = '', head = '', uniforms = {} }) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { time: shared.time }, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 info; uniform float time; varying vec4 vInfo; varying vec2 vMetre;' + head)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + move)
  }
  m.customProgramCacheKey = () => 'cityDepth' + move + head
  return m
}
void K

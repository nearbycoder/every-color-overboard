// The lens: ambient occlusion, bloom, filmic tone, a little grain.
import * as THREE from '../../vendor/three.js'

const VERT = 'in vec3 position; out vec2 uv; void main(){uv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}'
const pass = (fragmentShader, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: 'precision highp float; precision highp sampler2D; in vec2 uv; out vec4 o;' + fragmentShader, uniforms, depthTest: false, depthWrite: false })

// The occlusion passes run at half size, so their pixel centres fall on the corner of four depth texels, and rounding
// would choose a different one from row to row. Lean the same way every time, and stand where the depth was read.
const TEXEL = 'vec2 texel(sampler2D depth, vec2 p){ vec2 s=vec2(textureSize(depth,0)); return (floor(p*s+.25)+.5)/s; }'

export class Post {
  constructor(renderer, { ao = true, samples = 4, bloom = 5 } = {}) {
    this.renderer = renderer; this.useAo = ao; this.levels = bloom
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad)
    const half = { type: THREE.HalfFloatType, depthBuffer: false }
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples })
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)
    this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, format: THREE.RedFormat }); this.aoBlur = this.ao.clone()
    this.mips = Array.from({ length: bloom }, () => new THREE.WebGLRenderTarget(4, 4, half)); this.ups = Array.from({ length: bloom - 1 }, () => new THREE.WebGLRenderTarget(4, 4, half))
    this.uAo = { depth: { value: this.main.depthTexture }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, size: { value: new THREE.Vector2() } }
    this.mAo = pass(/* glsl */`
      uniform sampler2D depth; uniform mat4 inv, proj; uniform vec2 size;
      ${TEXEL}
      vec3 at(vec2 p){p=texel(depth,p); float z=textureLod(depth,p,0.).r; vec4 q=inv*vec4(p*2.-1.,z*2.-1.,1.); return q.xyz/q.w;}
      void main(){
        float z=textureLod(depth,texel(depth,uv),0.).r; if(z>=1.){o=vec4(1.);return;}
        vec3 p=at(uv); vec2 px=1./size;
        vec3 r=at(uv+vec2(px.x,0.))-p,l=p-at(uv-vec2(px.x,0.)),u=at(uv+vec2(0.,px.y))-p,d=p-at(uv-vec2(0.,px.y));
        // The flatter neighbour on each side, but never one from beyond the edge of the picture.
        bool right=uv.x+px.x<1.&&(uv.x-px.x<0.||abs(r.z)<abs(l.z)), above=uv.y+px.y<1.&&(uv.y-px.y<0.||abs(u.z)<abs(d.z));
        vec3 n=normalize(cross(right?r:l,above?u:d));
        float R=mix(.35,1.5,smoothstep(3.,16.,-p.z)); float rp=min(R*proj[1][1]/-p.z*.5,.22);
        float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283, occ=0.;
        for(int i=0;i<4;i++){ float t=a+float(i)*1.5708; vec2 dir=vec2(cos(t)*size.y/size.x,sin(t)); float top=.08;
          for(int k=1;k<=4;k++){ vec2 q=uv+dir*rp*(float(k)-.5*fract(a*7.+float(i)*.37))/4.; if(q!=clamp(q,0.,1.)) break; vec3 v=at(q)-p; float len=length(v); float h=dot(v,n)/max(len,1e-4); float w=1.-smoothstep(R*.6,R*1.5,len); top=max(top,h*w);} occ+=top-.08; }
        o=vec4(clamp(1.-occ*.42,0.,1.));
      }`, this.uAo)
    this.uBlur = { map: { value: null }, depth: { value: this.main.depthTexture }, px: { value: new THREE.Vector2() } }
    this.mBlur = pass(/* glsl */`uniform sampler2D map, depth; uniform vec2 px; ${TEXEL} void main(){ float z=textureLod(depth,texel(depth,uv),0.).r, s=0.,w=0.; for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 q=uv+(vec2(x,y)+.5)*px; float k=exp(-abs(textureLod(depth,texel(depth,q),0.).r-z)*(4000.*(1.-z)+300.)*2.)+.0001; s+=texture(map,q).r*k; w+=k;} o=vec4(s/w); }`, this.uBlur)
    this.uDown = { map: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }
    this.mDown = pass(/* glsl */`uniform sampler2D map; uniform vec2 px; uniform float first; vec3 t(vec2 d){vec3 c=min(texture(map,uv+d*px).rgb,vec3(24.)); if(first>.5){float b=max(c.r,max(c.g,c.b)); c*=smoothstep(1.05,2.6,b);} return c;} void main(){ vec3 c=t(vec2(0.))*.25+(t(vec2(1,1))+t(vec2(-1,1))+t(vec2(1,-1))+t(vec2(-1,-1)))*.125+(t(vec2(2,0))+t(vec2(-2,0))+t(vec2(0,2))+t(vec2(0,-2)))*.0625; o=vec4(c,1.); }`, this.uDown)
    this.uUp = { map: { value: null }, base: { value: null }, px: { value: new THREE.Vector2() } }
    this.mUp = pass(/* glsl */`uniform sampler2D map, base; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(2.-abs(float(x)))*(2.-abs(float(y)))/16.; c+=texture(map,uv+vec2(x,y)*px).rgb*w;} o=vec4(texture(base,uv).rgb+c*.9,1.); }`, this.uUp)
    this.uOut = { map: { value: this.main.texture }, bloom: { value: null }, ao: { value: this.aoBlur.texture }, useAo: { value: ao ? 1 : 0 }, exposure: { value: 1 }, time: { value: 0 }, fade: { value: 0 }, fadeTo: { value: new THREE.Color(1, 1, 1) }, vignette: { value: 0.3 }, white: { value: 0 } }
    this.mOut = pass(/* glsl */`
      uniform sampler2D map, bloom, ao; uniform float useAo, exposure, time, fade, vignette, white; uniform vec3 fadeTo;
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      void main(){
        vec3 c=texture(map,uv).rgb; if(useAo>.5){float a=texture(ao,uv).r; c*=mix(vec3(a),vec3(1.),smoothstep(.9,3.,max(c.r,max(c.g,c.b)))*.6)*mix(vec3(1.03,1.,.98),vec3(1.),a);}
        c+=texture(bloom,uv).rgb*.085;
        c=aces(min(c,vec3(1000.))*exposure*1.12*vec3(1.045,1.,.935));
        c=pow(max(c,0.),vec3(1./2.2));
        float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.12);
        c=mix(c,c*c*(3.-2.*c),.16);
        vec2 q=uv-.5; c*=1.-vignette*dot(q,q)*1.3;
        c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
        o=vec4(mix(c,fadeTo,fade),1.);
      }`, this.uOut)
  }
  resize(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h)
    const a = this.useAo ? [Math.ceil(w / 2), Math.ceil(h / 2)] : [2, 2]
    this.ao.setSize(...a); this.aoBlur.setSize(...a); this.uAo.size.value.set(...a)
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); this.ups.forEach((m, i) => m.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)))
  }
  run(material, target) { this.quad.material = material; this.renderer.setRenderTarget(target); this.renderer.render(this.scene, this.cam) }
  render(scene, camera, time) {
    const r = this.renderer
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera)
    if (this.useAo) {
      this.uAo.inv.value.copy(camera.projectionMatrixInverse); this.uAo.proj.value.copy(camera.projectionMatrix); this.run(this.mAo, this.ao)
      this.uBlur.map.value = this.ao.texture; this.uBlur.px.value.set(1 / this.ao.width, 1 / this.ao.height); this.run(this.mBlur, this.aoBlur)
    }
    let from = this.main
    this.mips.forEach((m, i) => { this.uDown.map.value = from.texture; this.uDown.px.value.set(1 / from.width, 1 / from.height); this.uDown.first.value = i ? 0 : 1; this.run(this.mDown, m); from = m })
    for (let i = this.ups.length - 1; i >= 0; i--) { this.uUp.map.value = from.texture; this.uUp.base.value = this.mips[i].texture; this.uUp.px.value.set(1 / from.width, 1 / from.height); this.run(this.mUp, this.ups[i]); from = this.ups[i] }
    this.uOut.bloom.value = from.texture; this.uOut.time.value = time
    this.run(this.mOut, null)
  }
}

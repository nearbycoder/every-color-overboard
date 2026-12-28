// The canal: a true planar mirror of the city, broken up by moving ripples,
// blended by Fresnel over deep green water.
import * as THREE from '../../vendor/three.js'
import { shared, HAZE } from './surface.js'

export class Water {
  constructor(renderer, scale = 0.5) {
    this.renderer = renderer
    this.scale = scale
    this.camera = new THREE.PerspectiveCamera()
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0, generateMipmaps: false })
    this.matrix = new THREE.Matrix4()
    this.uniforms = {
      ...shared, mirror: { value: this.target.texture }, mirrorMatrix: { value: this.matrix }, lit: { value: 1 },
      stain: { value: null }, stainRect: { value: new THREE.Vector4(0, 0, 1, 1) }, stainOn: { value: 0 }, wakes: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)) }
    }
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`uniform mat4 mirrorMatrix; varying vec4 vMirror; varying vec3 vWorld; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz; vMirror=mirrorMatrix*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`
        varying vec4 vMirror; varying vec3 vWorld; uniform sampler2D mirror, detail, stain; uniform float time, stainOn, lit; uniform vec4 stainRect; uniform vec3 sunColour; uniform vec4 wakes[6];
        ${HAZE}
        float sq(float v){return v*v;}
        vec2 slope(vec2 p){
          vec2 a=texture2D(detail,p*.045+time*vec2(.006,.004)).ra-.5, b=texture2D(detail,p*.13-time*vec2(.011,.007)).ar-.5, c=texture2D(detail,p*vec2(.42,.36)+time*vec2(.02,-.026)).ra-.5;
          return a*.55+b*.35+c*.24;
        }
        void main(){
          vec3 v=cameraPosition-vWorld; float d=length(v); v/=d;
          vec2 s=slope(vWorld.xz)*mix(.22,.05,smoothstep(8.,90.,d));
          for(int i=0;i<6;i++){vec2 q=vWorld.xz-wakes[i].xy; float age=time-wakes[i].z; if(age<6.&&age>0.){float r=length(q); float w=sin((r-age*1.3)*9.)*exp(-sq((r-age*1.3)*1.6))*exp(-age*.7)*wakes[i].w; s+=q/max(r,.01)*w*.22;}}
          vec3 n=normalize(vec3(-s.x,1.,-s.y));
          float f=.02+.98*pow(clamp(1.-dot(n,v),0.,1.),5.); f=mix(f,1.,.10);
          vec2 uv=vMirror.xy/vMirror.w; uv+=s*vec2(.16,.42)*clamp(9./d+.16,.12,.62);
          // Reflections smear vertically the further they travel.
          vec3 r=vec3(0.); float tot=0.; float smear=.004+.012*smoothstep(4.,60.,d);
          for(int i=-2;i<=2;i++){float w=1.-abs(float(i))*.28; r+=texture2D(mirror,uv+vec2(0.,float(i)*smear)).rgb*w; tot+=w;}
          r/=tot;
          float murk=texture2D(detail,vWorld.xz*.02).r;
          vec3 deep=mix(vec3(.012,.085,.088),vec3(.03,.15,.135),murk)*(.4+.1*sunColour);
          vec3 h=normalize(v+sun); float sp=pow(max(dot(n,h),0.),900.)*18.+pow(max(dot(n,h),0.),120.)*.25;
          vec3 c=deep;
          if(stainOn>0.){ vec2 q=(vWorld.xz-stainRect.xy)*stainRect.zw+s*.004; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 t=texture2D(stain,q); t.rgb*=t.rgb; vec2 m=smoothstep(vec2(0.),vec2(.05),q)*(1.-smoothstep(vec2(.95),vec2(1.),q)); float k=smoothstep(.05,.4,t.a)*m.x*m.y*stainOn; c=mix(c,t.rgb*(.25+.14*sunColour)*(.8+.2*max(dot(n,sun),0.)),k); f=mix(f,f*.62,k);} }
          c=mix(c,r,clamp(f*1.05,0.,1.))+sunColour*sp*.14;
          c=throughAir(c,vWorld,cameraPosition);
          gl_FragColor=vec4(c,1.);
        }`
    }))
    this.mesh.frustumCulled = false
    this.clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02)]
    this.wake = 0
  }
  resize(w, h) { this.target.setSize(Math.max(4, w * this.scale | 0), Math.max(4, h * this.scale | 0)) }
  ring(x, z, strength = 1) { this.uniforms.wakes.value[this.wake++ % 6].set(x, z, shared.time.value, strength) }

  reflect(scene, camera, hidden = []) {
    const r = this.renderer, c = this.camera
    // Mirror the camera through y = 0 and keep its handedness, as a second eye under the water.
    const pos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), rot = new THREE.Matrix4().extractRotation(camera.matrixWorld)
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(pos), up = new THREE.Vector3(0, 1, 0).applyMatrix4(rot)
    c.position.set(pos.x, -pos.y, pos.z); c.up.set(-up.x, up.y, -up.z).negate(); c.up.set(up.x, -up.y, up.z).negate()
    c.lookAt(look.x, -look.y, look.z)
    c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse); c.updateMatrixWorld()
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
    const show = hidden.map(o => o.visible); hidden.forEach(o => { o.visible = false }); this.mesh.visible = false
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false
    r.clippingPlanes = this.clip
    r.setRenderTarget(this.target); r.clear(); r.render(scene, c); r.setRenderTarget(null)
    r.clippingPlanes = []
    r.shadowMap.autoUpdate = auto; this.mesh.visible = true; hidden.forEach((o, i) => { o.visible = show[i] })
  }
}

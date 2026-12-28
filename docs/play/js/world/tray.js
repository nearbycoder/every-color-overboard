// The tray on the quay: the box, the pots, and a real film of ink on water.
import * as THREE from '../../vendor/three.js'
import { Mason, MAT, random } from './mason.js'
import { cityMaterial, shared, CAUSTIC } from './surface.js'
import { QUAY, canal } from './city.js'

export const TRAY = { y: 1.46, w: 1.5, h: 1, x: 0, z: 0 }
const RIPPLES = 8

/** Where the shop is moored. It begins on the quay; after that it is a barge, and goes where the work is. */
export const SITE = { s: 0, turn: 0, m: new THREE.Matrix4(), inv: new THREE.Matrix4(), at: new THREE.Vector3() }
export const S = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z).applyMatrix4(SITE.m)
export function moor(s) {
  SITE.s = s; if (s) { const c = canal(s); SITE.at.set(c.x, 0, c.z); SITE.turn = Math.atan2(-c.tx, -c.tz) } else { SITE.at.set(0, 0, 0); SITE.turn = 0 }
  SITE.m.makeRotationY(SITE.turn).setPosition(SITE.at); SITE.inv.copy(SITE.m).invert()
}

export class Tray {
  constructor(press) {
    this.group = new THREE.Group()
    const m = new Mason(), rnd = random(4), wall = 0.055, deep = 0.17, W = TRAY.w / 2, H = TRAY.h / 2, y = TRAY.y
    // `info.y` of -2 means "always in colour": Neris's own things never faded.
    m.paint(MAT.wood, -2); m.seed = 0.2
    const y0 = y - deep, y1 = y + 0.05
    m.box(-W - wall, y0, H, W + wall, y1, H + wall); m.box(-W - wall, y0, -H - wall, W + wall, y1, -H); m.box(-W - wall, y0, -H, -W, y1, H, 'fb'); m.box(W, y0, -H, W + wall, y1, H, 'fb')
    m.box(-W - 0.12, y0 - 0.05, -H - 0.12, W + 0.12, y0, H + 0.12)
    for (const x of [-W - 0.02, W - 0.06]) for (const z of [-H - 0.02, H - 0.06]) m.box(x, QUAY, z, x + 0.08, y0 - 0.05, z + 0.08)
    m.box(-W, QUAY + 0.2, -0.03, W, QUAY + 0.26, 0.03)
    m.paint(MAT.iron, -2); for (const x of [-W - wall - 0.004, W + wall - 0.05]) for (const z of [-H - wall - 0.004, H + wall - 0.05]) m.box(x, y0 + 0.02, z, x + 0.054, y1 + 0.004, z + 0.054)
    // The side table for the pots.
    m.paint(MAT.wood, -2); m.seed = 0.6
    m.box(W + 0.16, y - 0.2, -0.56, W + 0.74, y - 0.15, 0.62)
    for (const x of [W + 0.2, W + 0.64]) for (const z of [-0.5, 0.5]) m.box(x, QUAY, z, x + 0.06, y - 0.2, z + 0.06)
    const body = new THREE.Mesh(m.geometry(), cityMaterial()); body.castShadow = body.receiveShadow = true; this.group.add(body)

    this.pots = []
    const pot = new Mason(); pot.paint(MAT.ceramic, -2)
    pot.lathe([[0, 0], [0.075, 0], [0.098, 0.03], [0.104, 0.1], [0.088, 0.145], [0.074, 0.158], [0.088, 0.172], [0.09, 0.182], [0.08, 0.186], [0.07, 0.178], [0.066, 0.15]], 28)
    const potGeometry = pot.geometry(), inkGeometry = new THREE.CircleGeometry(0.069, 24).rotateX(-Math.PI / 2)
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(); g.position.set(W + 0.31 + (i % 2) * 0.27, y - 0.15, -0.42 + (i >> 1) * 0.32 + (i % 2) * 0.06); g.rotation.y = rnd() * 6
      const shell = new THREE.Mesh(potGeometry, cityMaterial()); shell.castShadow = shell.receiveShadow = true
      const ink = new THREE.Mesh(inkGeometry, new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 })); ink.position.y = 0.158
      const drip = new THREE.Mesh(dripGeometry(rnd), new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.8 })); drip.castShadow = false
      g.add(shell, ink, drip); g.userData = { ink, drip, lift: 0 }; this.pots.push(g); this.group.add(g)
    }
    // Water.
    this.u = { film: { value: press.texture }, caustic: shared.caustic, time: shared.time, sun: shared.sun, detail: shared.detail, rip: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) }, guide: { value: new THREE.Vector4(0, 0, 0, 0) }, guideDir: { value: new THREE.Vector4(1, 0, 0, 0) }, stir: { value: 0 }, spin: { value: new THREE.Vector2(1, 0) } }
    this.ripple = 0
    const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1 })
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBath; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBath=uv; vW=(modelMatrix*vec4(position,1.)).xyz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec2 vBath; varying vec3 vW; uniform sampler2D film, detail; uniform float time, stir; uniform vec3 sun; uniform vec2 spin; vec3 spun(vec3 v){return vec3(v.x*spin.x+v.z*spin.y,v.y,v.z*spin.x-v.x*spin.y);} uniform vec4 rip[${RIPPLES}], guide, guideDir;
        ${CAUSTIC}
        vec4 fInk; vec2 fSlope;
        vec2 waves(vec2 p){ vec2 s=(texture2D(detail,p*.16+time*.004).ra-.5)*.016+(texture2D(detail,p*.5-time*vec2(.009,.006)).ar-.5)*.012*(1.+stir*3.);
          for(int i=0;i<${RIPPLES};i++){ float age=time-rip[i].z; if(age<0.||age>2.4) continue; vec2 q=p-rip[i].xy; float r=length(q), w=(r-age*.42); s+=q/max(r,.01)*cos(w*58.)*exp(-w*w*150.)*exp(-age*2.)*rip[i].w*.11; }
          return s; }`)
        .replace('#include <color_fragment>', /* glsl */`
          vec2 bp=vec2(vBath.x*1.5,vBath.y); fSlope=waves(bp);
          vec2 look=vBath+fSlope*vec2(.02,.03);
          fInk=texture2D(film,look); fInk.rgb*=fInk.rgb;
          float cover=smoothstep(.06,.42,fInk.a), metal=smoothstep(.62,.95,fInk.a);
          vec2 e=min(vBath,1.-vBath)*vec2(1.5,1.); float rim=min(e.x,e.y);
          // Under the film: the pale floor of the tray, and the shadow the ink throws on it.
          float shade=smoothstep(.06,.42,textureLod(film,look+vec2(-.024,.036),3.).a);
          float well=.45+.55*smoothstep(0.,.13,rim);
          vec3 floorC=vec3(.62,.61,.53)*well*(1.-.4*shade)+vec3(.22,.21,.16)*causticAt(bp*5.,time*1.3)*.45*(1.-shade)*well;
          diffuseColor.rgb=mix(floorC,fInk.rgb,cover);
          diffuseColor.rgb*=1.-.3*(1.-smoothstep(0.,.018,rim));
          // Snap guides, drawn as light on the water.
          if(guide.z>0.){ vec2 q=bp-guide.xy; float a=abs(q.y*guideDir.x-q.x*guideDir.y), b=abs(dot(q,guideDir.xy)); float px=.0016;
            float line=max((1.-smoothstep(px*.7,px*1.7,a))*step(.5,fract(dot(q,guideDir.xy)*22.)),0.); float ring=(1.-smoothstep(px*.8,px*2.,abs(length(q)-guide.w)));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),max(line*guideDir.z,ring)*guide.z*.8); void_(b); }`.replace('void_(b);', ''))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.55,.22,metal);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace('#include <normal_fragment_maps>', /* glsl */`
          { vec2 px=vec2(1.)/vec2(textureSize(film,0)); float l=texture2D(film,look-vec2(px.x,0.)).a-texture2D(film,look+vec2(px.x,0.)).a, d=texture2D(film,look-vec2(0.,px.y)).a-texture2D(film,look+vec2(0.,px.y)).a;
            float g=texture2D(detail,bp*3.).a-.5; vec2 sl=fSlope*1.2+vec2(l,d)*.12+metal*g*.35;
            normal=normalize((viewMatrix*vec4(spun(normalize(vec3(-sl.x,1.,sl.y))),0.)).xyz); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*(1.-metal)*mix(.3,.12,cover);') // light off the pale houses
        .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal=normalize((viewMatrix*vec4(spun(normalize(vec3(-fSlope.x,1.,fSlope.y))),0.)).xyz);')
    }
    const plane = new THREE.PlaneGeometry(TRAY.w, TRAY.h).rotateX(-Math.PI / 2)
    this.surface = new THREE.Mesh(plane, mat); this.surface.position.set(TRAY.x, TRAY.y, TRAY.z); this.surface.receiveShadow = true; this.group.add(this.surface)
  }
  /** Follow the mooring. On the water there is a deck underfoot. */
  settle() { this.group.position.copy(SITE.at); this.group.rotation.y = SITE.turn; this.u.spin.value.set(Math.cos(SITE.turn), Math.sin(SITE.turn)); this.barge ??= barge(this.group); this.barge.visible = SITE.s > 0 }
  ring(x, y, strength = 1) { this.u.rip.value[this.ripple++ % RIPPLES].set(x, y, shared.time.value, strength) }
  /** Bath coordinates to the world, and back. */
  static world(x, y, lift = 0) { return S(TRAY.x + x - 0.75, TRAY.y + lift, TRAY.z + 0.5 - y) }
  static bath(p) { const q = p.clone().applyMatrix4(SITE.inv); return [q.x - TRAY.x + 0.75, 0.5 - (q.z - TRAY.z)] }
}

/** A flat old lighter with the shop on it. */
function barge(group) {
  const m = new Mason(), W = 3.05, near = 4.4, far = -1.16, D = QUAY
  m.paint(MAT.wood, -2)
  for (let i = 0; i < 15; i++) { const x = -W + i * (2 * W / 15); m.seed = (i * 0.37) % 1; m.box(x + 0.006, D - 0.07, far, x + 2 * W / 15 - 0.006, D, near) }
  m.paint(MAT.hull, -2); m.seed = 0.4
  m.box(-W - 0.09, -0.35, far - 0.09, W + 0.09, D - 0.02, far); m.box(-W - 0.09, -0.35, far, -W, D - 0.02, near); m.box(W, -0.35, far, W + 0.09, D - 0.02, near)
  m.paint(MAT.wood, -2); m.seed = 0.15
  m.box(-W - 0.13, D - 0.05, far - 0.14, W + 0.13, D + 0.05, far + 0.02); m.box(-W - 0.13, D - 0.05, far, -W + 0.03, D + 0.05, near); m.box(W - 0.03, D - 0.05, far, W + 0.13, D + 0.05, near)
  m.paint(MAT.iron, -2); for (const x of [-W + 0.35, W - 0.35]) m.at(x, D + 0.05, far + 0.09, 0, () => m.lathe([[0.05, 0], [0.045, 0.1], [0.075, 0.13], [0.07, 0.16], [0, 0.17]], 12))
  m.paint(MAT.rope, -2); for (let k = 0; k < 4; k++) m.at(-W + 0.5, D + 0.02 + k * 0.035, far + 0.62, k, () => m.tube(Array.from({ length: 19 }, (_, i) => [Math.cos(i / 18 * 6.283) * (0.21 - k * 0.012), 0, Math.sin(i / 18 * 6.283) * (0.21 - k * 0.012)]), 0.02, 6))
  m.paint(MAT.leather, -2); for (const x of [-2, 0, 2]) m.at(x, D - 0.36, far - 0.17, 0, () => m.tube(Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * 6.283) * 0.13, Math.sin(i / 12 * 6.283) * 0.13, 0]), 0.045, 8))
  const mesh = new THREE.Mesh(m.geometry(), cityMaterial()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh); return mesh
}

function dripGeometry(rnd) {
  // Runs of glaze down the outside of a pot.
  const m = new Mason(), n = 5 + (rnd() * 3 | 0)
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + rnd(), len = 0.03 + rnd() * 0.075, w = 0.007 + rnd() * 0.006
    const prof = t => { const y = 0.176 - t * len, r = y > 0.158 ? 0.089 : y > 0.145 ? 0.081 : 0.091 + (0.145 - y) * 0.3; return [Math.cos(a) * r, y, Math.sin(a) * r] }
    m.tube(Array.from({ length: 8 }, (_, k) => prof(k / 7)), t => w * (1 + (t > 0.8 ? 0.5 : 0)) * (t > 0.97 ? 0.4 : 1), 7)
  }
  m.lathe([[0.071, 0.168], [0.081, 0.1885], [0.0915, 0.183], [0.09, 0.173]], 28)
  return m.geometry()
}

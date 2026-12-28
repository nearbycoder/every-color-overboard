// The front page. The tray at the top is the game's own simulation and its own
// ink, drawn without the rest of the game. What you make there dresses the page.
import { Sim } from './play/js/sim.js'
import { K } from './play/js/layout.js'
import { patterns } from './play/js/words.js'
import { MARBLE } from './play/js/world/marble.glsl.js'

const $ = id => document.getElementById(id), root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = s => new Promise(r => setTimeout(r, s * 1000)), svg = (tag, set = {}, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in set) n.setAttribute(k, set[k]); n.append(...kids.flat().filter(Boolean)); return n }
let k = 41; const rnd = () => (k = k * 48271 % 2147483647) / 2147483647

// ---- The street
const W = 1600, H = 560, QUAY = 420, houses = []
const street = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'A row of twelve white houses on a canal' }), defs = svg('defs'), front = svg('g'), under = svg('g', { transform: `translate(0 ${QUAY * 2 + 26}) scale(1 -1)`, opacity: 0.32, 'aria-hidden': 'true' })
function arch(x, y, w, h, kind) { const m = x + w / 2; return kind ? `M${x} ${y + h}V${y + w * 0.62}Q${x + 1} ${y + w * 0.2} ${m} ${y - 5}Q${x + w - 1} ${y + w * 0.2} ${x + w} ${y + w * 0.62}V${y + h}Z` : `M${x} ${y + h}V${y + w * 0.5}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w * 0.5}V${y + h}Z` }
{
  let x = 14; const wide = [118, 104, 150, 112, 128, 164, 108, 138, 120, 152, 110, 134], tall = [232, 286, 252, 318, 226, 346, 272, 240, 308, 262, 330, 246]
  wide.forEach((w, i) => {
    const h = tall[i], y = QUAY - h, gothic = i % 3 === 2 || i === 5, n = w > 140 ? 3 : 2, rows = h > 300 ? 3 : 2, g = svg('g', { class: 'house' }), clip = `wall${i}`
    const circle = svg('circle', { class: 'front', cx: x + w * 0.5, cy: y + h * 0.35, r: 0 }); defs.append(svg('clipPath', { id: clip }, circle), svg('clipPath', { id: clip + 'r' }, svg('rect', { x: x + 0.9, y: y + 0.9, width: w - 1.8, height: h - 1 })))
    g.append(svg('rect', { class: 'plaster', x, y, width: w, height: h })); const cloth = svg('g', { 'clip-path': `url(#${clip})` }); g.append(svg('g', { 'clip-path': `url(#${clip}r)` }, cloth))
    const over = 7; if (i % 4 === 1) g.append(svg('path', { class: 'roof', d: `M${x - over} ${y}L${x + w / 2} ${y - 44}L${x + w + over} ${y}Z` })); else if (i === 5) { g.append(svg('path', { class: 'plaster', d: `M${x} ${y}${Array.from({ length: 7 }, (_, q) => `v-20q${w / 28} -14 ${w / 14} 0v20h${w / 14}`).join('')}` })) } else g.append(svg('path', { class: 'roof', d: `M${x - over} ${y}L${x + 9} ${y - 25}H${x + w - 9}L${x + w + over} ${y}Z` }))
    if (i % 3 === 0) g.append(svg('path', { class: 'plaster', d: `M${x + w * 0.7} ${y - 12}v-30h-3v-7h20v7h-3v36z` }))
    const gap = w / n, ww = Math.min(31, gap * 0.5), top = h - 108
    for (let r = 0; r < rows; r++) for (let c = 0; c < n; c++) {
      const wx = x + gap * (c + 0.5) - ww / 2, wh = top / rows * 0.56, wy = y + 24 + r * top / rows
      g.append(svg('path', { class: 'hole', d: arch(wx, wy, ww, wh, gothic) }), svg('path', { class: 'line', d: `M${wx - 4} ${wy + wh + 3}h${ww + 8}` }))
      if (!gothic && (r + c + i) % 2) for (const s of [-1, 1]) g.append(svg('path', { class: 'shut', d: `M${s < 0 ? wx - 12 : wx + ww + 1} ${wy + 9}h11v${wh - 9}h-11z` }))
      if (gothic && r === rows - 1) g.append(svg('path', { class: 'line', d: `M${wx - 7} ${wy + wh + 3}v-15h${ww + 14}v15${Array.from({ length: 5 }, (_, q) => `M${wx - 7 + (ww + 14) * (q + 1) / 6} ${wy + wh + 3}v-15`).join('')}` }))
    }
    const door = x + w * (i % 2 ? 0.62 : 0.16); g.append(svg('path', { class: 'hole', d: arch(door, QUAY - 74, 34, 74, gothic) }))
    const shopw = w * 0.42, sx = i % 2 ? x + 12 : x + w - shopw - 12; g.append(svg('path', { class: 'hole', d: `M${sx} ${QUAY - 20}v-42h${shopw}v42z` })); const awn = svg('path', { class: 'plaster', d: `M${sx - 4} ${QUAY - 68}h${shopw + 8}l7 20${Array.from({ length: 5 }, () => `q${-(shopw + 22) / 10} 9 ${-(shopw + 22) / 5} 0`).join('')}z` }); g.append(awn)
    front.append(g); houses.push({ g, cloth, circle, x, y, w, h, dressed: false }); x += w + (i % 5 === 4 ? 12 : 1.5)
  })
}
front.id = 'row'; under.append(svg('use', { href: '#row' }))
const boat = svg('g', { id: 'boat', tabindex: 0, role: 'button', 'aria-label': 'Osk, in his gondola', style: 'cursor:pointer' }, svg('path', { class: 'plaster', d: 'M700 486q-12 -6 -14 -24q8 15 28 18h176q24 -2 40 -20q-3 26 -26 32q-104 14 -204 -6z' }), svg('path', { class: 'line', d: 'M724 486q80 9 166 0M684 462l-7 -14M686 458l-9 -2M929 460q9 -9 5 -18' }), svg('path', { d: 'M864 480l3 -40q-3 -17 11 -20q14 3 11 20l4 40zM868 478v22', fill: '#20242c', stroke: '#20242c', 'stroke-width': 1.6 }), svg('path', { class: 'plaster', d: 'M866 443q-2 -22 12 -24q14 2 12 25l-6 12h-13z' }), svg('circle', { cx: 878, cy: 410, r: 8.5, fill: '#b98463', stroke: '#20242c', 'stroke-width': 1.5 }), svg('path', { class: 'plaster', d: 'M862 406h32q-3 -4 -8 -4l-1 -7h-14l-1 7q-5 0 -8 4z' }), svg('path', { class: 'line', d: 'M868 446l-18 14M888 446l-34 20M816 392l58 134', 'stroke-width': 3 }))
const birds = svg('g', {}, [[318, 0], [342, 3], [1010, 1], [1286, 0], [1312, 2]].map(([x, y]) => svg('g', { class: 'pigeon', tabindex: 0, role: 'button', 'aria-label': 'A pigeon' }, svg('rect', { x: x - 16, y: QUAY - 26, width: 34, height: 32, fill: 'transparent' }), svg('path', { class: 'plaster coat', d: `M${x - 9} ${QUAY - 4 + y / 2}q-6 -3 -8 1q5 -13 16 -12q2 -9 8 -8q4 1 5 5l4 2l-4 1q0 9 -9 12z` }), svg('path', { class: 'line', d: `M${x} ${QUAY - 3}v5M${x + 4} ${QUAY - 3}v5` })))); 
street.append(defs, svg('path', { fill: '#cbd9d6', d: `M0 ${QUAY + 12}H${W}V${H}H0Z` }), under, svg('path', { fill: '#dfe9e577', d: `M0 ${QUAY + 12}H${W}V${H}H0Z` }), front, svg('path', { class: 'plaster', d: `M-4 ${QUAY}H${W + 4}v13H-4Z` }), Array.from({ length: 9 }, (_, i) => svg('path', { class: 'line', opacity: 0.35, d: `M${40 + i * 173} ${466 + i * 37 % 70}q18 -5 36 0t36 0` })), birds, boat)
$('canal').append(street)

// ---- What Osk thinks
let hush; const osk = (text, who = 'Osk') => { $('osk').replaceChildren(Object.assign(document.createElement('b'), { textContent: who }), text); clearTimeout(hush); hush = setTimeout(() => $('osk').replaceChildren(), 6500) }
const REMARKS = ['Very nice. What colour is it?', 'I can\'t see colour, you know. I just happen to like the third house.', 'Forty years I\'ve rowed past that wall. First time I\'ve slowed down.', 'The pigeons will wear anything. Ask one.', 'Your aunt had a word she used to say to the water. It was her own name.', 'If you want it all white again, there\'s a bucket at the bottom. I wouldn\'t.', 'Go and play. I\'ll mind the boat.']
let said = 0; const talk = () => { osk(REMARKS[said++ % REMARKS.length]); if (!calm) boat.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(4px) rotate(.4deg)' }, { transform: 'none' }], { duration: 900 }) }
const press = (n, f) => { n.addEventListener('click', f); n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(e) } }) }
press(boat, talk)
for (const b of birds.children) press(b, () => { if (b.gone) return; b.gone = true; const at = b.children[1].getBBox().x; b.style.transform = `translate(${at > W / 2 ? 260 : -240}px, -430px) rotate(${at > W / 2 ? 14 : -14}deg)`; b.style.opacity = 0; if ([...birds.children].every(n => n.gone)) osk('That\'s all of them. They\'ll be back. They live here.'); setTimeout(() => { b.style.transform = ''; b.style.opacity = ''; b.gone = false }, calm ? 1500 : 7000) })

// ---- The tray
let prints = 0, sheet = null
async function tray() {
  const canvas = $('water'), gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false }); if (!gl) throw new Error('no WebGL 2')
  const wasm = (await WebAssembly.instantiate(await (await fetch('play/game.wasm')).arrayBuffer(), {})).instance.exports, sim = new Sim(wasm), { s } = sim
  sim.call('game_new', 1 + Date.now() % 1e6)
  // A shop that already has a comb and a few pots, and no story to tell here.
  for (const id of [0, 1, 4, 5, K.COMB, K.LONG_TEETH, K.RAKE, 24, K.TULIP, 11]) s.own[id] = 1
  s.pots.set([1, 2, 3, 4, 7, 8]); sim.live('game_resume'); sim.call('game_drag_tool', 1); s.story_wait = 1e9
  const shader = (type, text) => { const h = gl.createShader(type); gl.shaderSource(h, '#version 300 es\n' + text); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h }, program = gl.createProgram()
  gl.attachShader(program, shader(gl.VERTEX_SHADER, 'void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}'))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, MARBLE + /* glsl */`
    out vec4 colour; uniform vec2 size, origin, span; uniform float time, wet; uniform int samples; uniform vec4 cursor;
    float ripple(vec2 p){ float a=grain(p*5.+time*.16), b=grain(p*7.-time*.13+9.); return pow(max(1.-abs(a-b),0.),9.); }
    void main(){
      vec2 uv=gl_FragCoord.xy/size, px=1./size; vec4 sum=vec4(0.);
      for(int i=0;i<samples;i++){ vec2 j=samples==1?vec2(0.):fract(vec2(float(i)*.7548777+.5,float(i)*.5698403+.5))-.5; sum+=marble(origin+(uv+j*px)*span); }
      sum/=float(samples); float ink=smoothstep(.02,.4,sum.a), metal=smoothstep(.62,.95,sum.a); vec2 p=origin+uv*span;
      vec3 bare=mix(vec3(.80,.72,.585),vec3(.84,.775,.655),grain(p*3.));
      vec3 c=mix(bare,sum.rgb,ink*.97);
      if(wet>.5){ // light through moving water, and the ink's faint shadow on the floor of the tray
        float under=marble(p+vec2(-.007,.011)).a; c*=1.-.13*(1.-ink)*smoothstep(.02,.4,under);
        c+=ripple(p)*.085*vec3(1.,.95,.82); c*=.97+.05*grain(p*2.+time*.1);
        c+=metal*.35*ripple(p*2.2+.4);
        float d=distance(p,cursor.xy), w=1.5*span.x/size.x; c=mix(c,vec3(.02),cursor.z*.7*(1.-smoothstep(w*.7,w*1.6,abs(d-cursor.w))));
      } else c+=metal*.18*grain(p*26.);
      colour=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);
    }`)); gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program)); gl.useProgram(program)
  const u = Object.fromEntries(['marks', 'inks', 'baked', 'row', 'first', 'count', 'hasBaked', 'paper', 'size', 'origin', 'span', 'time', 'wet', 'samples', 'cursor'].map(n => [n, gl.getUniformLocation(program, n)]))
  const texture = (unit, w, h, data) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data); for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.NEAREST); return t }
  const swatches = new Float32Array(32 * 4); for (let i = 0; i <= K.INKS; i++) { for (let c = 0; c < 3; c++) swatches[i * 4 + c] = wasm.game_ink(i, c); swatches[i * 4 + 3] = wasm.game_ink(i, 3) / 8 }
  texture(1, 32, 1, swatches); texture(2, 1, 1, new Float32Array(4)); texture(0, K.MARKS * 3, 1, null); gl.uniform1i(u.marks, 0); gl.uniform1i(u.inks, 1); gl.uniform1i(u.baked, 2); gl.uniform3f(u.paper, 0.86, 0.82, 0.74)
  let origin = [0, 0], span = [1.5, 1]
  const fit = () => { const r = canvas.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 1600 / Math.max(r.width, r.height), 2), a = r.width / r.height; canvas.width = Math.round(r.width * q); canvas.height = Math.round(r.height * q); span = a > 1.5 ? [1.5, 1.5 / a] : [a, 1]; origin = [(1.5 - span[0]) / 2, (1 - span[1]) / 2]; stale = true }
  let stale = true, seen = -1; const cur = { x: 0.75, y: 0.5, show: 0 }
  const draw = (w, h, o, sp, wet, samples, time) => { gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, K.MARKS * 3, 1, gl.RGBA, gl.FLOAT, sim.marks()); gl.uniform1i(u.count, s.count); gl.uniform2f(u.size, w, h); gl.uniform2f(u.origin, ...o); gl.uniform2f(u.span, ...sp); gl.uniform1f(u.time, time); gl.uniform1f(u.wet, wet); gl.uniform1i(u.samples, samples); gl.uniform4f(u.cursor, cur.x, cur.y, cur.show, 0.045); gl.drawArrays(gl.TRIANGLES, 0, 3) }
  addEventListener('resize', fit); new ResizeObserver(fit).observe(canvas); fit()

  // Hands
  const point = e => { const r = canvas.getBoundingClientRect(); return [origin[0] + (e.clientX - r.left) / r.width * span[0], origin[1] + (1 - (e.clientY - r.top) / r.height) * span[1]] }
  let down = null, touched = false; const started = () => { if (!touched) { touched = true; $('hint').textContent = 'Now drag through it.' } }
  canvas.addEventListener('pointerdown', e => { if (e.button) return; const p = point(e); down = { p, at: [e.clientX, e.clientY], id: e.pointerId, touch: e.pointerType !== 'mouse' }; if (!down.touch) { canvas.setPointerCapture(e.pointerId); sim.live('game_press', ...p); down.on = true; started() } })
  canvas.addEventListener('pointermove', e => { const p = point(e); [cur.x, cur.y] = p; cur.show = e.pointerType === 'mouse' ? 1 : 0; if (!down) return; if (!down.on) { if (Math.abs(e.clientX - down.at[0]) > 8) { sim.live('game_begin', ...down.p); down.on = true; started() } else return } for (const q of e.getCoalescedEvents?.() || [e]) sim.live('game_drag', ...point(q)); down.moved = true })
  const up = e => { if (!down) return; if (!down.on && e.type === 'pointerup') { sim.live('game_press', ...down.p); started() } sim.live('game_release'); if (down.moved && Math.hypot(e.clientX - down.at[0], e.clientY - down.at[1]) > 40) $('hint').textContent = s.count > 14 ? 'It never comes out the same twice.' : 'It feathers. A few more drops, then lift the paper.'; down = null }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { cur.show = 0 })
  let turn = 0; const keysDrop = () => { turn++; sim.live('game_press', origin[0] + span[0] * (0.12 + 0.76 * (turn * 0.7548777 % 1)), origin[1] + span[1] * (0.2 + 0.68 * (turn * 0.5698403 % 1))); sim.live('game_release'); started() }
  canvas.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); if (!e.repeat) keysDrop() } else if (e.key === 'c' || e.key === 'C') { sim.live('game_sweep', 0.75, origin[1] + span[1] * (0.25 + 0.5 * rnd()), turn++ % 2 ? 1 : -1, 0) } else if (e.key === 'Enter') $('paper').click() })

  // Somebody's own name, said to the water.
  let typed = ''; addEventListener('keydown', e => { typed = (typed + e.key.toLowerCase()).slice(-6); if (typed === 'ilaria') ilaria() })
  const ilaria = async () => { scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); s.pots.set([14, 14, 1, 14, 14, 1]); s.pot = 0; s.rotate = 1; $('hint').textContent = 'Ilaria kept a little gold back. Only a little.'; for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 5 + ring * 3; i++) { const a = i / (5 + ring * 3) * 6.283 + ring; sim.live('game_press', 0.75 + Math.cos(a) * (0.1 + ring * 0.17), 0.5 + Math.sin(a) * (0.07 + ring * 0.11)); sim.live('game_release'); await wait(calm ? 0 : 0.06) } sim.call('game_drop_tool', 2); sim.live('game_press', 0.75, 0.42); sim.live('game_release'); sim.call('game_drop_tool', 0); await wait(1.4); s.pots.set([1, 2, 3, 4, 7, 8]) }

  // The paper
  const lift = async () => {
    if (!s.count || sheet) return; const button = $('paper'); button.disabled = true
    const mark = sim.call('game_pattern'), counts = {}, m = sim.marks(); for (let i = 0; i < s.count; i++) if (m[i * 12] === K.MARK_DROP && m[i * 12 + 1]) counts[m[i * 12 + 1]] = (counts[m[i * 12 + 1]] || 0) + m[i * 12 + 4] ** 2
    const flat = document.createElement('canvas'); flat.width = 1200; flat.height = 800; const cw = canvas.width, ch = canvas.height; canvas.width = 1200; canvas.height = 800; draw(1200, 800, [1.5, 0], [-1.5, 1], 0, 9, 0); flat.getContext('2d').drawImage(canvas, 0, 0); canvas.width = cw; canvas.height = ch; stale = true
    const url = URL.createObjectURL(await new Promise(r => flat.toBlob(r, 'image/webp', 0.88))); prints++
    const target = houses.find(h => !h.dressed) || houses[prints % houses.length]
    // Up out of the water, and away down the page.
    sheet = Object.assign(document.createElement('div'), { id: 'sheet' }); sheet.style.setProperty('--fresh', `url(${url})`); document.body.append(sheet); const top = Math.max(20, innerHeight * 0.16)
    for (let i = 0; i < 40 && s.count; i++) sim.call('game_skim'); if (s.count) { sim.call('game_new', prints + 5); for (const id of [0, 1, 4, 5, K.COMB, K.LONG_TEETH, K.RAKE, 24, K.TULIP, 11]) s.own[id] = 1; s.pots.set([1, 2, 3, 4, 7, 8]); sim.live('game_resume'); sim.call('game_drag_tool', 1); s.story_wait = 1e9 }
    $('hint').textContent = mark ? `That is ${/^[aeiou]/i.test(patterns[mark - 1][0]) ? 'an' : 'a'} ${patterns[mark - 1][0]}. ${mark > 14 ? 'You will only find it in Lacuna.' : 'Marblers really do make it, by hand.'}` : 'There it goes, down to the canal.'
    if (!calm) { await sheet.animate([{ transform: `translate(-50%, ${top + 260}px) rotateX(70deg) scale(1.15)`, opacity: 0 }, { transform: `translate(-50%, ${top}px) rotate(-1.5deg)`, opacity: 1 }], { duration: 800, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).finished; await wait(0.7) }
    const box = $('canal').getBoundingClientRect(), y = scrollY + box.top - Math.max(40, innerHeight - box.height) * 0.6; scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' }); $('canal').scrollTo({ left: (target.x + target.w / 2) / W * street.clientWidth - box.width / 2, behavior: calm ? 'auto' : 'smooth' }); await wait(calm ? 0.05 : 0.95)
    if (!calm) { const r = target.g.getBoundingClientRect(), b = sheet.offsetWidth; await sheet.animate([{ transform: `translate(-50%, ${top}px) rotate(-1.5deg)` }, { transform: `translate(${r.left + r.width / 2 - innerWidth / 2 - b / 2}px, ${r.top + r.height * 0.35 - sheet.offsetHeight / 2}px) scale(${r.width / b})`, opacity: 0.9 }], { duration: 750, easing: 'cubic-bezier(.5,0,.4,1)', fill: 'forwards' }).finished }
    sheet.remove(); sheet = null; dress(target, url); theme(url, counts, wasm); button.disabled = !s.count
  }
  press($('paper'), lift)

  const looked = new IntersectionObserver(([e]) => { looked.on = e.isIntersecting }); looked.on = true; looked.observe(canvas); let last = 0
  const frame = now => { requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!looked.on || document.hidden || sheet) return; for (let t = dt; t > 0; t -= 0.02) sim.step(Math.min(t, 0.02)); if (!calm || stale || s.touched !== seen || cur.moved) { draw(canvas.width, canvas.height, origin, span, 1, s.count < 90 ? 2 : 1, calm ? 0 : now / 1000 % 1000); seen = s.touched; stale = false } $('paper').disabled = s.count < 3 }
  requestAnimationFrame(frame)
  // Someone has just left, and the water is still moving.
  for (const [x, y, w] of [[0.94, 0.72, 0.5], [1.18, 0.55, 0.36], [1.3, 0.76, 0.2]]) { sim.live('game_press', origin[0] + x / 1.5 * span[0], origin[1] + y * span[1]); for (let t = 0; t < w; t += 0.05) sim.step(0.05); sim.live('game_release'); await wait(calm ? 0 : 0.28) }
}

function dress(h, url) {
  const first = !h.dressed; h.dressed = true; const old = h.cloth.lastChild, w = Math.max(h.w, h.h * 1.5) * 0.86, pic = svg('image', { href: url, x: h.x - (w - h.w) / 2 * rnd(), y: h.y, width: w * 1.2, height: w * 0.8 * 1.2, preserveAspectRatio: 'xMidYMid slice' })
  h.circle.setAttribute('r', 0); void h.circle.getBoundingClientRect(); h.cloth.append(pic); h.g.classList.add('dressed'); h.circle.style.r = Math.hypot(h.w, h.h) + 'px'; if (!first) h.circle.style.transitionDuration = '0s'; setTimeout(() => old?.remove(), 2600)
  const n = houses.filter(q => q.dressed).length; street.setAttribute('aria-label', `A row of houses on a canal. ${n} of 12 have a print of yours on them.`)
  $('street-h').textContent = n === 12 ? 'Twelve walls, none of them white' : n === 1 ? 'One wall down, eleven to go' : `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven'][n]} walls in colour`
  if (n === 1) { setTimeout(() => osk('Is that the bakery? It looks different. I couldn\'t tell you how.'), 1200); $('street-p').textContent = 'That one is yours. The rest of this page has started to pick it up too. Go back to the water whenever you like: there are eleven more, and Osk will talk to you if you tap his boat.' }
  if (n === 12) { for (const b of birds.children) b.querySelector('.coat').style.fill = 'var(--accent)'; const say = new Audio('media/voice.mp3'); say.volume = 0.8; say.play().catch(() => {}); osk(VOICE) }
}
const VOICE = document.querySelector('meta[name=voice]')?.content || 'Well. Look at that.'
/** The page takes its colours from the sheet. */
function theme(url, counts, wasm) {
  root.style.setProperty('--print', `url(${url})`); const lin = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, best = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([i]) => [0, 1, 2].map(c => wasm.game_ink(+i, c))), light = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  const dark = c => { let q = c; for (let i = 0; i < 20 && (0.83 + 0.05) / (light(q) + 0.05) < 5.2; i++) q = q.map(v => v * 0.86); return `rgb(${q.map(v => Math.round(lin(v) * 255))})` }, vivid = best.filter(c => Math.max(...c) - Math.min(...c) > 0.06); if (!vivid.length) return
  root.style.setProperty('--accent', dark(vivid[0])); root.style.setProperty('--leaf', dark(vivid[1] || vivid[0]))
}

// ---- The corner nobody dusts
press($('stamp'), () => { const n = (press.stamps = (press.stamps || 0) + 1), b = $('stamp'), i = document.createElement('i'); i.textContent = 'PAID'; i.style.cssText = `left:${20 + rnd() * 90}px;top:${-6 + rnd() * 26}px;rotate:${-16 + rnd() * 30}deg`; b.append(i); b.querySelector('b').textContent = n === 1 ? '1 debt, paid' : n === 2 ? '1 debt, paid twice' : 'Please stop'; if (n > 5) { b.querySelector('span').textContent = 'Filed.'; b.querySelector('b').textContent = 'In triplicate'; b.disabled = true } })
press($('bucket'), async () => {
  if ($('bucket').busy) return; $('bucket').busy = true; $('bucket').classList.add('tipped')
  if (!calm) { const c = Object.assign(document.createElement('canvas'), { id: 'rain', width: innerWidth, height: innerHeight }), g = c.getContext('2d'); document.body.append(c); const drops = Array.from({ length: 260 }, () => [Math.random() * c.width, Math.random() * c.height, 14 + Math.random() * 20]), end = performance.now() + 3200; const fall = now => { g.clearRect(0, 0, c.width, c.height); g.globalAlpha = Math.min(1, (end - now) / 700); g.strokeStyle = '#4c6a75'; g.lineWidth = 1.6; g.beginPath(); for (const d of drops) { d[1] += d[2]; d[0] -= d[2] * 0.12; if (d[1] > c.height) { d[1] = -30; d[0] = Math.random() * c.width * 1.1 } g.moveTo(d[0], d[1]); g.lineTo(d[0] + d[2] * 0.12, d[1] - d[2]) } g.stroke(); now < end ? requestAnimationFrame(fall) : c.remove() }; requestAnimationFrame(fall); await wait(1.2) }
  for (const h of houses) { h.circle.style.r = '0px'; h.dressed = false; h.g.classList.remove('dressed'); setTimeout(() => { if (!h.dressed) h.cloth.replaceChildren() }, 2400) } for (const p of ['--print', '--accent', '--leaf']) root.style.removeProperty(p); for (const b of birds.children) b.querySelector('.coat').style.fill = ''
  $('street-h').textContent = 'Twelve walls, all white'; $('street-p').textContent = 'Somebody emptied the bucket. It happens every Carnival. The water is still up there, and so is the ink.'; await wait(2); $('bucket').classList.remove('tipped'); $('bucket').busy = false
})
tray().catch(e => { console.error(e); $('hint').textContent = 'This browser cannot draw the water, so the tray up here is only a picture of one.'; $('paper').hidden = true })

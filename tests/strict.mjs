// Undefined shader maths, made visible on any machine.
//
// GLSL gives no answer for the power or root of a negative number, for
// smoothstep with its edges the wrong way round, or for the direction of
// nothing. One driver returns something sensible, and the
// next returns NaN and tears a face apart. So a test cannot trust the driver it
// happens to run on. This script goes into the page before the game does and
// gives every shader strict versions of those functions. With `strict.on(false)`
// they are the ordinary ones. With `strict.on(true)` they return an absurd
// number wherever the language gives no answer. Draw a frame both ways: any
// pixel that differs is standing on undefined ground.
export function strict() {
  const programs = [], sources = new Set(), T = ['float', 'vec2', 'vec3', 'vec4'], all = (t, e) => t === 'float' ? e : `any(${e})`
  const less = (t, a, b) => t === 'float' ? `(${a}<${b})` : `lessThan(${a},${t}(${b}))`, most = (t, a, b) => t === 'float' ? `(${a}<=${b})` : `lessThanEqual(${a},${t}(${b}))`
  const zero = (t, a) => t === 'float' ? `(${a}==0.)` : `equal(${a},${t}(0.))`, bad = (t, when, or) => `return strict_on>.5&&(${when})?${t}(1e30):${or};`
  const lib = ['uniform highp float strict_on;', ...T.flatMap(t => { const h = 'highp ' + t; return [
    `${h} s_pow(${h} a,${h} b){${bad(t, `${all(t, less(t, 'a', '0.'))}||(${all(t, zero(t, 'a'))}&&${all(t, most(t, 'b', '0.'))})`, 'pow(a,b)')}}`,
    `${h} s_sqrt(${h} a){${bad(t, all(t, less(t, 'a', '0.')), 'sqrt(a)')}}`, `${h} s_inversesqrt(${h} a){${bad(t, all(t, most(t, 'a', '0.')), 'inversesqrt(a)')}}`,
    `${h} s_log(${h} a){${bad(t, all(t, most(t, 'a', '0.')), 'log(a)')}}`, `${h} s_log2(${h} a){${bad(t, all(t, most(t, 'a', '0.')), 'log2(a)')}}`,
    `${h} s_acos(${h} a){${bad(t, all(t, less(t, '1.', 'abs(a)').replace(`lessThan(1.,${t}(abs(a)))`, `greaterThan(abs(a),${t}(1.))`)), 'acos(a)')}}`, `${h} s_asin(${h} a){${bad(t, all(t, less(t, '1.', 'abs(a)').replace(`lessThan(1.,${t}(abs(a)))`, `greaterThan(abs(a),${t}(1.))`)), 'asin(a)')}}`,
    `${h} s_smoothstep(${h} a,${h} b,${h} x){${bad(t, all(t, most(t, 'b', 'a')), 'smoothstep(a,b,x)')}}`, ...(t === 'float' ? [] : [`${h} s_smoothstep(highp float a,highp float b,${h} x){${bad(t, 'b<=a', 'smoothstep(a,b,x)')}}`]),
    ...(t === 'float' ? [] : [`${h} s_normalize(${h} a){${bad(t, 'dot(a,a)==0.', 'normalize(a)')}}`]) ] }),
  'highp float s_atan(highp float y,highp float x){return strict_on>.5&&x==0.&&y==0.?1e30:atan(y,x);} highp float s_atan(highp float a){return atan(a);}',
  ...['pow', 'sqrt', 'inversesqrt', 'log', 'log2', 'acos', 'asin', 'atan', 'smoothstep', 'normalize'].map(n => `#define ${n} s_${n}`), ''].join('\n')
  const G = WebGL2RenderingContext.prototype, source = G.shaderSource, link = G.linkProgram
  G.shaderSource = function (s, text) { sources.add(text); const lines = text.split('\n'); let at = 0; lines.forEach((l, i) => { if (/^\s*#(version|extension)/.test(l)) at = i + 1 }); lines.splice(at, 0, lib); source.call(this, s, lines.join('\n')) }
  G.linkProgram = function (p) { link.call(this, p); programs.push([this, p]) }
  window.strict = { on(yes) { for (const [gl, p] of programs) { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) continue; const was = gl.getParameter(gl.CURRENT_PROGRAM); gl.useProgram(p); gl.uniform1f(gl.getUniformLocation(p, 'strict_on'), yes ? 1 : 0); gl.useProgram(was) } }, sources: () => [...sources] }
}

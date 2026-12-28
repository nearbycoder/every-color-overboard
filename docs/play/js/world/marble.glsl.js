// The same backwards walk as src/marble.blood, written for the GPU.
// tests/marble.mjs holds the two to each other.

export const MARBLE = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D marks;      // three texels per mark, one row per bath
uniform int row;
uniform int first;            // marks before this one live in "baked"
uniform int count;
uniform sampler2D baked;
uniform bool hasBaked;
uniform sampler2D inks;       // rgb is linear colour, a is the ink's nature
uniform vec3 paper;

const vec2 BATH = vec2(1.5, 1.0);
// Ink pushed past the rim can be combed back in, so bakes keep a wide margin.
const vec2 MARGIN = vec2(0.3, 0.3);

float ease(float a, float b, float v) {
  float t = clamp((v - a) / (b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

// GLSL leaves the angle of nothing undefined. Blood says zero, so say zero.
float angle(vec2 d) { return d == vec2(0.0) ? 0.0 : atan(d.y, d.x); }

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

float drag(float s, float spacing, float tines, float reach) {
  float half_ = (tines - 1.0) * spacing * 0.5;
  float out_ = abs(s) - half_;
  if (out_ >= 0.0 || tines < 1.5) return exp(-max(out_, 0.0) / reach);
  float at = (s + half_) / spacing;
  float d = abs(at - floor(at + 0.5)) * spacing;
  float mid = spacing * 0.5;
  float up = exp((mid - d) / reach), top = exp(mid / reach);
  return (up + 1.0 / up) / (top + 1.0 / top);
}

bool stencil(vec2 mask, vec2 p) {
  float shape = mask.x;
  if (shape < 0.5) return true;
  vec2 q = (p - BATH * 0.5) * mask.y;
  if (shape < 1.5) return fract((q.x + q.y) * 0.5) < 0.5;
  if (shape < 2.5) return dot(q, q) < 1.0;
  vec2 c = abs(fract(q) - 0.5);
  return c.x + c.y < 0.36;
}

// Ink in the water is never flat. It thins toward the middle of a drop and
// banks up at the rim, and its grain is sheared by every later stroke, because
// "p" here is where this speck of pigment was when it first touched the bath.
vec4 pigment(float ink, vec2 p, vec2 centre, float edge) {
  vec4 c = texelFetch(inks, ivec2(int(ink + 0.5), 0), 0);
  float n = grain(p * 90.0 + ink * 17.0) * 0.6 + grain(p * 310.0) * 0.4;
  float body = 0.9 + 0.2 * smoothstep(0.55, 1.0, edge) + (n - 0.5) * 0.2;
  float nature = floor(c.a * 8.0 + 0.5);
  vec3 col = c.rgb;
  if (nature == 7.0) {
    float h = edge * 5.0 + ink;
    col = mix(col, 0.5 + 0.5 * cos(h + vec3(0.0, 2.1, 4.2)), 0.55);
  }
  // Dense ink is darker and richer. Thin ink lets the paper through.
  col = pow(max(col, 1e-4), vec3(body)) ;
  return vec4(col, nature == 3.0 ? 1.0 : 0.5);
}

// rgb: colour. a: 0 bare water, 0.5 ink, 1 metal.
vec4 marble(vec2 start) {
  vec2 p = start;
  vec4 sunk = vec4(paper, 0.0);
  bool hasSunk = false;
  int n = count;
  for (int i = first; i < count; i++) {
    vec4 m0 = texelFetch(marks, ivec2(i * 3, row), 0);
    if (m0.x == 5.0 && !stencil(texelFetch(marks, ivec2(i * 3 + 2, row), 0).xy, start)) { n = i; break; }
  }
  for (int i = n - 1; i >= first; i--) {
    vec4 m0 = texelFetch(marks, ivec2(i * 3, row), 0);
    vec4 m1 = texelFetch(marks, ivec2(i * 3 + 1, row), 0);
    vec2 d = p - m0.zw;
    if (m0.x == 1.0) {
      vec4 m2 = texelFetch(marks, ivec2(i * 3 + 2, row), 0);
      float far = dot(d, d);
      float r = m1.y == 0.0 ? m1.x : m1.x * (1.0 + m1.y * cos(m1.z * angle(d) + m1.w));
      if (far < r * r) {
        float edge = sqrt(far) / r;
        if (m2.y > 0.5) {
          if (!hasSunk && m0.y > 0.5) { sunk = pigment(m0.y, p, m0.zw, edge); hasSunk = true; }
          continue;
        }
        if (m0.y < 0.5 || (m2.x > 0.0 && edge > m2.x)) return sunk;
        return pigment(m0.y, p, m0.zw, m2.x > 0.0 ? edge / m2.x : edge);
      }
      if (m2.y < 0.5) p = m0.zw + d * sqrt(max(1.0 - r * r / max(far, 1e-12), 0.0));
    } else if (m0.x == 2.0) {
      vec4 m2 = texelFetch(marks, ivec2(i * 3 + 2, row), 0);
      float t = dot(d, m1.xy);
      float s = d.y * m1.x - d.x * m1.y;
      float g = ease(0.0, 1.7 * m1.w + 0.004, t) * (1.0 - ease(m1.z, m1.z + 0.02 + 0.3 * m1.w, t));
      if (g > 0.0) p -= m1.xy * (m1.w * g * drag(s, m2.x, m2.y, m2.z));
    } else if (m0.x == 3.0) {
      float a = -m1.x * exp(-dot(d, d) / (m1.y * m1.y));
      float c = cos(a), s = sin(a);
      p = m0.zw + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
    } else if (m0.x == 4.0) {
      p -= m1.xy * (m1.z * sin(m1.w * (p.y * m1.x - p.x * m1.y) + texelFetch(marks, ivec2(i * 3 + 2, row), 0).x));
    } else if (m0.x == 5.0) {
      if (hasSunk) return sunk;
      vec2 q = start - BATH * 0.5;
      p = BATH * 0.5 + vec2(q.x * m1.x - q.y * m1.y, q.x * m1.y + q.y * m1.x) + m1.zw;
    } else if (m0.x == 6.0) {
      float side = dot(d, m1.xy);
      if (side > 0.0) p -= 2.0 * side * m1.xy;
    }
  }
  if (hasBaked && first > 0) {
    vec4 b = textureLod(baked, (p + MARGIN) / (BATH + 2.0 * MARGIN), 0.0);
    b.rgb *= b.rgb;
    return b.a < 0.02 && hasSunk ? sunk : b;
  }
  return sunk;
}
`

// Native WebGPU (WGSL) shaders for the two-pass Vercel Ship-inspired backdrop:
// Pass 1 (FIELD_WGSL): 256x256 ping-pong damped 2D wave & fluid-density field.
// Pass 2 (SCENE_WGSL): Ray-marched liquid ferrofluid ring & droplets surrounding
//   a beveled optical-glass octahedron prism, studio softbox IBL, subtle spectral
//   dispersion, minimalist perspective tennis-court floor grid, and 4x4 Bayer dither.
//
// All uniform structs are strictly packed as vec4f to guarantee identical layout
// between Float32Array uploads and WGSL uniform alignment rules.

export const FIELD_WGSL = /* wgsl */ `
struct FieldUniforms {
  // x: invW, y: invH, z: time, w: dt
  u0: vec4f,
  // x: ptrU, y: ptrV, z: prevPtrU, w: prevPtrV
  u1: vec4f,
  // x: ptrSpeed, y: clickU, z: clickV, w: clickImpulse
  u2: vec4f,
  // x: ambientPulse, y: scrollVel, z: unused, w: unused
  u3: vec4f,
};

@group(0) @binding(0) var<uniform> fu: FieldUniforms;
@group(0) @binding(1) var prevTex: texture_2d<f32>;
@group(0) @binding(2) var prevSamp: sampler;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0)
  );
  let p = positions[vid];
  var out: VsOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

fn distToSegment(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let denom = max(dot(ba, ba), 1e-6);
  let h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
  return length(pa - ba * h);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let uv = in.uv;
  let texel = vec2f(fu.u0.x, fu.u0.y);

  let state = textureSampleLevel(prevTex, prevSamp, uv, 0.0);
  let cur = state.r;
  let prev = state.g;
  let prevEnergy = state.b;

  let l = textureSampleLevel(prevTex, prevSamp, uv + vec2f(-texel.x, 0.0), 0.0).r;
  let r = textureSampleLevel(prevTex, prevSamp, uv + vec2f( texel.x, 0.0), 0.0).r;
  let u = textureSampleLevel(prevTex, prevSamp, uv + vec2f(0.0, -texel.y), 0.0).r;
  let d = textureSampleLevel(prevTex, prevSamp, uv + vec2f(0.0,  texel.y), 0.0).r;

  // Unconditionally stable 2D damped wave equation (CFL factor 0.64 < 1.0)
  let lap = (l + r + u + d) * 0.25 - cur;
  var next = (cur * 2.0 - prev + lap * 0.64) * 0.966;

  // Continuous pointer trail injection
  let ptr = vec2f(fu.u1.x, fu.u1.y);
  let prevPtr = vec2f(fu.u1.z, fu.u1.w);
  let speed = fu.u2.x;
  if (speed > 0.0005 && ptr.x >= -0.05 && ptr.x <= 1.05 && ptr.y >= -0.05 && ptr.y <= 1.05) {
    let segDist = distToSegment(uv, prevPtr, ptr);
    let trail = exp(-segDist * segDist * 950.0) * min(speed * 11.5, 0.48);
    next = next + trail;
  }

  // Click / external rally shockwave impulse
  let clickImpulse = fu.u2.w;
  if (clickImpulse > 0.001) {
    let cPos = vec2f(fu.u2.y, fu.u2.z);
    let cd = length(uv - cPos);
    let ring = exp(-cd * cd * 520.0) * clickImpulse * 0.85;
    next = next + ring;
  }

  // Gentle scroll breath & boundary absorption
  let edgeX = min(uv.x, 1.0 - uv.x);
  let edgeY = min(uv.y, 1.0 - uv.y);
  let dampEdge = smoothstep(0.0, 0.06, min(edgeX, edgeY));
  next = clamp(next * dampEdge, -1.4, 1.4);

  let energy = clamp(max(prevEnergy * 0.955, abs(next) * 1.35 + fu.u3.y * 0.15), 0.0, 1.0);
  return vec4f(next, cur, energy, 1.0);
}
`;

export const SCENE_WGSL = /* wgsl */ `
struct SceneUniforms {
  // x: width, y: height, z: time, w: theme (0 = dark, 1 = light)
  u0: vec4f,
  // x: ptrX, y: ptrY, z: orbitX, w: orbitY
  u1: vec4f,
  // x: scroll, y: readingMode (0 = home, 1 = blog/quiet), z: focus, w: intro
  u2: vec4f,
  // x: pulse, y: pulsePhase, z: dpr, w: unused
  u3: vec4f,
};

@group(0) @binding(0) var<uniform> su: SceneUniforms;
@group(0) @binding(1) var fieldTex: texture_2d<f32>;
@group(0) @binding(2) var fieldSamp: sampler;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

const PI: f32 = 3.14159265359;
const COURT_COS: f32 = 0.91308894;
const COURT_SIN: f32 = 0.40776045;

// Hoisted per-frame droplet positions (set once per ray entering the bounding sphere)
var<private> gD1: vec3f;
var<private> gD2: vec3f;
var<private> gD3: vec3f;
var<private> gD4: vec3f;

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0)
  );
  let p = positions[vid];
  var out: VsOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

// 4x4 ordered Bayer matrix for crisp monochrome micro-dithering (Vercel Ship signature)
fn bayer4(coord: vec2f) -> f32 {
  let x = u32(coord.x) & 3u;
  let y = u32(coord.y) & 3u;
  let idx = y * 4u + x;
  var m = array<f32, 16>(
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0 - 0.5;
}

fn rotMat3(yaw: f32, pitch: f32, roll: f32) -> mat3x3f {
  let cy = cos(yaw); let sy = sin(yaw);
  let cp = cos(pitch); let sp = sin(pitch);
  let cr = cos(roll); let sr = sin(roll);
  let ry = mat3x3f(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  let rx = mat3x3f(1.0, 0.0, 0.0, 0.0, cp, -sp, 0.0, sp, cp);
  let rz = mat3x3f(cr, -sr, 0.0, sr, cr, 0.0, 0.0, 0.0, 1.0);
  return rz * rx * ry;
}

fn intersectSphere(ro: vec3f, rd: vec3f, radius: f32) -> vec2f {
  let b = dot(ro, rd);
  let c = dot(ro, ro) - radius * radius;
  let h = b * b - c;
  if (h < 0.0) {
    return vec2f(1e9, -1e9);
  }
  let s = sqrt(h);
  return vec2f(-b - s, -b + s);
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Exact beveled octahedron SDF (crisp geometric crystal prism core)
fn sdOctahedron(pIn: vec3f, s: f32) -> f32 {
  let p = abs(pIn);
  let m = p.x + p.y + p.z - s;
  var q: vec3f;
  if (3.0 * p.x < m) {
    q = p.xyz;
  } else if (3.0 * p.y < m) {
    q = p.yzx;
  } else if (3.0 * p.z < m) {
    q = p.zxy;
  } else {
    return m * 0.57735027;
  }
  let k = clamp(0.5 * (q.z - q.y + s), 0.0, s);
  return length(vec3f(q.x, q.y - s + k, q.z - k));
}

fn sdTorus(p: vec3f, t: vec2f) -> f32 {
  let q = vec2f(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

// Liquid magnetic ferrofluid: sculpted torus ring + 4 smoothly merging orbital droplets
fn sdFerrofluid(p: vec3f, t: f32, fieldH: f32, pulse: f32) -> f32 {
  let a = atan2(p.z, p.x);
  let ripple = sin(a * 3.0 - t * 0.55) * 0.045 + cos(a * 5.0 + t * 0.42) * 0.018;
  let rMod = 0.90 + cos(a * 2.0 + t * 0.35) * 0.04 + fieldH * 0.035;
  let tube = 0.088 + sin(a * 4.0 - t * 0.65) * 0.014 + pulse * 0.018;

  var q = p;
  q.y = q.y - ripple;
  var d = sdTorus(q, vec2f(rMod, tube));

  d = smin(d, length(p - gD1) - 0.17, 0.28);
  d = smin(d, length(p - gD2) - 0.14, 0.26);
  d = smin(d, length(p - gD3) - 0.125, 0.24);
  d = smin(d, length(p - gD4) - 0.105, 0.22);

  // Fine organic ferrofluid surface tension modulation (keeps reflections velvety & alive)
  let tension = sin(p.x * 11.0 + t * 0.5) * cos(p.y * 11.0 - t * 0.4) * sin(p.z * 11.0 + t * 0.35);
  return d + tension * (0.008 + abs(fieldH) * 0.012);
}

// Returns vec2f(distance, materialId) — 0.0 = crystal prism, 1.0 = ferrofluid
fn mapScene(
  wp: vec3f,
  toPrism: mat3x3f,
  toFerro: mat3x3f,
  t: f32,
  fieldH: f32,
  pulse: f32
) -> vec2f {
  let dPrism = sdOctahedron(toPrism * wp, 0.60) - 0.022;
  let dFerro = sdFerrofluid(toFerro * wp, t, fieldH, pulse);
  if (dPrism < dFerro) {
    return vec2f(dPrism, 0.0);
  }
  return vec2f(dFerro, 1.0);
}

fn calcNormal(
  wp: vec3f,
  toPrism: mat3x3f,
  toFerro: mat3x3f,
  t: f32,
  fieldH: f32,
  pulse: f32
) -> vec3f {
  let e = 0.0009;
  let k1 = vec3f( 1.0, -1.0, -1.0);
  let k2 = vec3f(-1.0, -1.0,  1.0);
  let k3 = vec3f(-1.0,  1.0, -1.0);
  let k4 = vec3f( 1.0,  1.0,  1.0);
  return normalize(
    k1 * mapScene(wp + k1 * e, toPrism, toFerro, t, fieldH, pulse).x +
    k2 * mapScene(wp + k2 * e, toPrism, toFerro, t, fieldH, pulse).x +
    k3 * mapScene(wp + k3 * e, toPrism, toFerro, t, fieldH, pulse).x +
    k4 * mapScene(wp + k4 * e, toPrism, toFerro, t, fieldH, pulse).x
  );
}

// Atmospheric Dusk (blue-hour indigo + warm amber-rose last light) &
// Dawn (crisp morning-mist blue + sunlit peach-gold) studio environment (IBL).
fn sampleStudio(dir: vec3f, theme: f32) -> vec3f {
  let y = dir.y * 0.5 + 0.5;
  let horiz = exp(-pow(max(abs(dir.y), 0.0001) * 3.8, 1.8));

  // Dusk: deep blue-hour nadir/zenith + warm amber-rose horizon glow
  let duskBase = mix(vec3f(0.002, 0.003, 0.008), vec3f(0.018, 0.028, 0.068), smoothstep(0.15, 0.95, y));
  let duskEnv = duskBase + vec3f(0.42, 0.145, 0.072) * horiz;

  // Dawn: deep slate-plum nadir, pale morning-mist sky zenith, warm peach-gold horizon
  let dawnBase = mix(vec3f(0.30, 0.29, 0.36), vec3f(0.88, 0.95, 1.08), smoothstep(0.05, 0.95, y));
  let dawnEnv = mix(dawnBase, vec3f(1.16, 0.80, 0.56), horiz * 0.72);

  var col = mix(duskEnv, dawnEnv, theme);

  // Crisp negative-fill flags (essential for sharp liquid-metal & glass definition in dawn mode)
  let flagA = smoothstep(0.30, 0.85, dot(dir, normalize(vec3f(-0.90, -0.22, -0.38))));
  let flagB = smoothstep(0.36, 0.88, dot(dir, normalize(vec3f(0.86, -0.30, 0.42))));
  let negCol = mix(vec3f(0.001, 0.0015, 0.004), vec3f(0.020, 0.024, 0.038), theme);
  col = mix(col, negCol, clamp((flagA * 0.9 + flagB * 0.82) * mix(0.62, 0.92, theme), 0.0, 0.94));

  // Primary tall architectural overhead-left softbox (cool moonlight in dusk, warm morning sun in dawn)
  let keyDot = max(dot(dir, normalize(vec3f(-0.56, 0.68, 0.48))), 0.0);
  let keySoft = pow(max(keyDot, 0.0001), 7.0);
  let keyBlade = smoothstep(0.91, 0.975, keyDot);
  let keyTint = mix(vec3f(0.88, 0.93, 1.0), vec3f(1.0, 0.94, 0.84), theme);
  col = col + keyTint * (keySoft * mix(0.78, 0.52, theme) + keyBlade * mix(3.9, 2.5, theme));

  // Razor-sharp horizontal reflection ribbon catching the warm horizon glow
  let hb = (dir.y - 0.08 + dir.x * 0.16) * 24.0;
  let horizonBand = exp(-(hb * hb));
  let bandTint = mix(vec3f(1.0, 0.62, 0.36), vec3f(1.0, 0.82, 0.64), theme);
  col = col + bandTint * horizonBand * mix(0.95, 0.42, theme);

  // Secondary rim strip (upper right back)
  let rimDot = max(dot(dir, normalize(vec3f(0.80, 0.36, -0.48))), 0.0);
  let rimSharp = smoothstep(0.93, 0.985, rimDot);
  let rimTint = mix(vec3f(0.74, 0.82, 1.0), vec3f(0.80, 0.90, 1.0), theme);
  col = col + rimTint * (pow(max(rimDot, 0.0001), 10.0) * mix(0.55, 0.32, theme) + rimSharp * mix(2.7, 1.4, theme));

  // Warm last-light lower bounce card so undersides carry subtle amber-rose warmth
  let bounceDot = max(dot(dir, normalize(vec3f(0.32, -0.72, 0.60))), 0.0);
  let bounceTint = mix(vec3f(0.96, 0.52, 0.28), vec3f(0.98, 0.78, 0.60), theme);
  col = col + bounceTint * pow(max(bounceDot, 0.0001), 7.5) * mix(0.46, 0.28, theme);

  return col;
}

fn lineMask(dist: f32, halfW: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(max(halfW - aa, 0.0), halfW + aa, dist);
}

// 8-shot looping rally alternating smoothly inside the singles court lines
fn rallyPoint(idxIn: f32) -> vec2f {
  let wrapped = idxIn - floor(idxIn / 8.0) * 8.0;
  let idx = clamp(i32(wrapped), 0, 7);
  var pts = array<vec2f, 8>(
    vec2f(-0.78, -2.95),
    vec2f( 0.82,  2.85),
    vec2f( 0.74, -2.82),
    vec2f(-0.88,  2.32),
    vec2f(-0.62, -2.92),
    vec2f( 0.66,  1.42),
    vec2f(-0.84, -2.18),
    vec2f( 0.46,  2.96)
  );
  return pts[idx];
}

fn courtToWorld(q: vec2f, height: f32) -> vec3f {
  return vec3f(q.x * COURT_COS + q.y * COURT_SIN, -1.26 + height, -q.x * COURT_SIN + q.y * COURT_COS);
}

// Evaluate exact 3D position along a single shot a -> b for u in [0, 1].
// Splits cleanly at u = 0.70 (exact court bounce) and peaks gently at u = 1.0 (strike).
fn shotPosWorld(a: vec2f, b: vec2f, u: f32) -> vec3f {
  let q = mix(a, b, u);
  var h: f32 = 0.0;
  if (u <= 0.70) {
    let s = u / 0.70;
    let oneMinus = 1.0 - s;
    h = 0.58 * 4.0 * s * oneMinus + 0.24 * oneMinus * oneMinus;
  } else {
    let s = (u - 0.70) / 0.30;
    h = 0.24 * (2.0 * s - s * s);
  }
  return courtToWorld(q, 0.022 + h);
}

// Closest distance from ray (ro, rd) to segment (a, b): returns (dist, rayT, segU)
fn raySeg(ro: vec3f, rd: vec3f, a: vec3f, b: vec3f) -> vec3f {
  let ba = b - a;
  let oa = a - ro;
  let b2 = max(dot(ba, ba), 1e-6);
  let rdotba = dot(rd, ba);
  let rdoa = dot(rd, oa);
  let badoa = dot(ba, oa);
  let denom = max(b2 - rdotba * rdotba, 1e-5);
  let s = clamp((rdotba * rdoa - badoa) / denom, 0.0, 1.0);
  let tRay = max(rdoa + s * rdotba, 0.0);
  let diff = (ro + rd * tRay) - (a + ba * s);
  return vec3f(length(diff), tRay, s);
}

// Evaluate a sub-arc [spanStart, spanEnd] of a shot using uniform steps anchored exactly
// at the endpoints, so bounce corners stay pinned dead-on the court floor without wobble.
fn evalArcSpan(
  ro: vec3f,
  rd: vec3f,
  a: vec2f,
  b: vec2f,
  spanStart: f32,
  spanEnd: f32,
  ageAtZero: f32,
  steps: i32,
  hitDist: f32,
  minDim: f32
) -> f32 {
  if (spanEnd <= spanStart + 1e-4) {
    return 0.0;
  }
  var alpha: f32 = 0.0;
  var prevPt = shotPosWorld(a, b, spanStart);
  let fSteps = f32(steps);
  for (var i: i32 = 1; i <= 10; i = i + 1) {
    if (i > steps) {
      break;
    }
    let ua = mix(spanStart, spanEnd, f32(i - 1) / fSteps);
    let ub = mix(spanStart, spanEnd, f32(i) / fSteps);
    let curPt = shotPosWorld(a, b, ub);
    let rs = raySeg(ro, rd, prevPt, curPt);
    if (rs.y < hitDist && rs.y > 0.1) {
      let uSeg = mix(ua, ub, rs.z);
      let age = clamp(ageAtZero - uSeg, 0.0, 2.0);
      let fade = exp(-age * 1.65) * (1.0 - smoothstep(0.95, 1.45, age));
      let px = max(rs.y * 1.05 / minDim, 0.0022);
      let ribbon = lineMask(rs.x, 0.0038 * (1.0 - min(age, 1.0) * 0.45), px * 1.15);
      alpha = max(alpha, ribbon * fade);
    }
    prevPt = curPt;
  }
  return alpha;
}

// Whisper-faint matte architectural floor plane in exact singles tennis-court proportions.
fn evalCourtFloor(ro: vec3f, rd: vec3f, fieldE: f32, theme: f32, reading: f32) -> f32 {
  if (rd.y >= -0.008) {
    return 0.0;
  }
  let floorY = -1.26;
  let t = (floorY - ro.y) / rd.y;
  if (t <= 0.1 || t > 26.0) {
    return 0.0;
  }
  let hit = ro + rd * t;
  // Subtle perspective yaw so the court lines sweep diagonally like an architectural study
  let q = vec2f(hit.x * COURT_COS - hit.z * COURT_SIN, hit.x * COURT_SIN + hit.z * COURT_COS);

  let minDim = max(min(su.u0.x, su.u0.y), 1.0);
  let aa = max(t * 1.15 / minDim, 0.003);
  let hw = 0.0058;

  // Singles court proportions (half-width 1.15, half-length 3.30, service line 1.78)
  let inLen = 1.0 - smoothstep(3.29, 3.32, abs(q.y));
  let inWid = 1.0 - smoothstep(1.14, 1.17, abs(q.x));
  let inSvc = 1.0 - smoothstep(1.77, 1.80, abs(q.y));

  let sidelines = lineMask(abs(abs(q.x) - 1.15), hw, aa) * inLen;
  let baselines = lineMask(abs(abs(q.y) - 3.30), hw, aa) * inWid;
  let netLine = lineMask(abs(q.y), hw * 1.25, aa) * (1.0 - smoothstep(1.42, 1.46, abs(q.x)));
  let serviceLines = lineMask(abs(abs(q.y) - 1.78), hw, aa) * inWid;
  let centerLine = lineMask(abs(q.x), hw, aa) * inSvc;
  // Subtle center service marks on each baseline
  let centerMark = lineMask(abs(q.x), hw, aa) * smoothstep(3.08, 3.10, abs(q.y)) * inLen;

  // Quieter surrounding architectural tile ticks so the court itself reads distinctly
  let gx = abs((q.x / 2.3 + 0.5) - floor(q.x / 2.3 + 0.5) - 0.5) * 2.3;
  let gz = abs((q.y / 2.3 + 0.5) - floor(q.y / 2.3 + 0.5) - 0.5) * 2.3;
  let outerGrid = max(lineMask(gx, hw * 0.65, aa), lineMask(gz, hw * 0.65, aa)) * 0.14;

  let lines = clamp(max(max(sidelines, baselines), max(max(netLine, serviceLines), max(centerLine, centerMark))) + outerGrid, 0.0, 1.0);
  let distFade = exp(-dot(hit.xz, hit.xz) * 0.022) * (1.0 - smoothstep(0.0, 26.0, t) * 0.55);
  let horizonFade = smoothstep(0.004, 0.09, -rd.y);
  return lines * distFade * horizonFade * (1.0 - reading * 0.72) * mix(0.56, 0.34, theme) * (1.0 + fieldE * 0.3);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let uv = in.uv;
  let res = su.u0.xy;
  let t = su.u0.z;
  let theme = su.u0.w;
  let ptr = su.u1.xy;
  let orbit = su.u1.zw;
  let scroll = su.u2.x;
  let reading = su.u2.y;
  let focus = su.u2.z;
  let intro = su.u2.w;
  let pulse = su.u3.x;

  let aspect = res.x / max(res.y, 1.0);
  let isPortrait = 1.0 - smoothstep(0.72, 1.05, aspect);
  let denomScale = mix(res.y, min(res.x * 1.12, res.y), isPortrait);
  let p = vec2f((uv.x - 0.5) * res.x, (0.5 - uv.y) * res.y) / max(denomScale, 1.0);

  // Sample interactive ping-pong GPU wave field
  let fieldSample = textureSampleLevel(fieldTex, fieldSamp, uv, 0.0);
  let fieldH = fieldSample.r;
  let fieldE = fieldSample.b;

  // Scroll choreography on landing page + calm retreat on /blog routes
  let s1 = smoothstep(0.0, 0.5, scroll);
  let s2 = smoothstep(0.55, 1.0, scroll);
  let offXHome = mix(mix(0.32, -0.34, s1), 0.24, s2) * clamp(aspect / 1.45, 0.72, 1.08);
  let offYHome = mix(mix(0.03, -0.02, s1), -0.04, s2);
  let offLand = mix(vec2f(offXHome, offYHome), vec2f(0.38, 0.22), reading);
  let offPort = mix(vec2f(0.0, mix(0.28, 0.14, s1)), vec2f(0.0, 0.26), reading);
  var offset = mix(offLand, offPort, isPortrait);
  offset.y = offset.y - (1.0 - intro) * 0.04;

  // Subtle refractive warp from the live wave field
  let cp = p - offset;
  let camZ = mix(mix(4.95, 5.75, s1), 6.5, reading) + isPortrait * 0.6 + (1.0 - intro) * 0.5;
  let ro = vec3f(ptr.x * 0.09, 0.18 - ptr.y * 0.07, camZ);
  let rd = normalize(vec3f(cp + vec2f(fieldH * 0.004, -fieldH * 0.004), -1.72));

  // Dusk (blue-hour indigo + rich warm amber-rose horizon) & Dawn (mist sky + sunlit peach horizon)
  let baseDark = vec3f(0.0018, 0.0030, 0.010);  // ~#070910 after ACES + gamma
  let baseLight = vec3f(1.07, 1.02, 0.93);      // ~#F5F0E8 after Reinhard + gamma

  let horizonY = rd.y + 0.03;
  let aboveH = smoothstep(-0.08, 0.42, horizonY);
  let belowH = 1.0 - smoothstep(-0.40, -0.02, horizonY);
  let horizBand = exp(-horizonY * horizonY * 26.0);
  let horizTight = exp(-horizonY * horizonY * 115.0);
  let horizX = exp(-cp.x * cp.x * 1.15);

  let dForm = length(cp * vec2f(0.88, 1.05));
  let glow = exp(-dForm * dForm * 2.6);

  // Dusk backdrop: midnight indigo zenith -> dusky violet-indigo -> warm amber-rose horizon -> dark floor
  var bgDark = mix(vec3f(0.014, 0.018, 0.048), baseDark, aboveH);
  bgDark = mix(bgDark, vec3f(0.0032, 0.0050, 0.013), belowH);
  bgDark = bgDark + vec3f(0.11, 0.038, 0.052) * horizBand * (0.55 + 0.45 * horizX);
  bgDark = bgDark + vec3f(0.28, 0.095, 0.042) * horizTight * (0.50 + 0.50 * horizX);
  bgDark = bgDark + vec3f(0.09, 0.042, 0.032) * glow * 0.55;

  // Dawn backdrop: pale cool morning-mist zenith -> warm blush peach horizon -> soft alabaster floor
  let dawnZenith = vec3f(0.90, 0.96, 1.05);
  var bgLight = mix(vec3f(1.04, 0.94, 0.84), dawnZenith, aboveH);
  bgLight = mix(bgLight, baseLight, belowH);
  let blush = vec3f(1.08, 0.78, 0.62);
  let gold = vec3f(1.18, 0.86, 0.60);
  bgLight = mix(bgLight, blush, horizBand * (0.38 + 0.30 * horizX));
  bgLight = mix(bgLight, gold, horizTight * (0.30 + 0.30 * horizX));
  bgLight = mix(bgLight, vec3f(0.94, 0.80, 0.70), glow * 0.16);

  var bg = mix(bgDark, bgLight, theme);

  // Faint atmospheric sheen where the pointer disturbs the GPU fluid field
  let fieldSheen = mix(vec3f(0.09, 0.065, 0.085), vec3f(-0.07, -0.06, -0.05), theme);
  bg = bg + fieldSheen * fieldE * (1.0 - reading * 0.65) * 0.6;

  // Minimalist matte perspective tennis-court floor lines (no reflections on floor)
  let floorLine = evalCourtFloor(ro, rd, fieldE, theme, reading);
  let lineTint = mix(vec3f(1.25, 1.28, 1.42), vec3f(0.09, 0.11, 0.17), theme);
  bg = mix(bg, lineTint, floorLine);

  var col = bg;
  var hitDist: f32 = 1e9;

  // Sculpture rotation matrices (prism and ferrofluid counter-precess smoothly)
  let toPrism = rotMat3(
    t * 0.18 + orbit.x + scroll * 1.9 + ptr.x * 0.28 + focus * 0.16,
    0.42 + sin(t * 0.14) * 0.12 + orbit.y + ptr.y * 0.22 - scroll * 0.25,
    0.18 + cos(t * 0.11) * 0.06
  );
  let toFerro = rotMat3(
    -t * 0.13 + orbit.x * 0.85 - scroll * 1.45 + ptr.x * 0.18,
    0.72 + cos(t * 0.12) * 0.10 + orbit.y * 0.85 + ptr.y * 0.16 + scroll * 0.35,
    -0.28 + sin(t * 0.09) * 0.08
  );

  // Fast bounding-sphere early exit
  let bound = intersectSphere(ro, rd, 1.48);
  if (bound.y > bound.x && bound.y > 0.0) {
    // Hoist orbital droplet trig outside the raymarch / normal / AO loops
    gD1 = vec3f(cos(t * 0.42) * 0.88, sin(t * 0.78) * 0.24, sin(t * 0.42) * 0.88);
    gD2 = vec3f(cos(t * 0.34 + 2.15) * 0.96, cos(t * 0.64 + 1.0) * 0.28, sin(t * 0.34 + 2.15) * 0.96);
    gD3 = vec3f(cos(-t * 0.48 + 4.1) * 0.78, sin(t * 0.58 + 2.4) * 0.34, sin(-t * 0.48 + 4.1) * 0.78);
    gD4 = vec3f(cos(-t * 0.27 + 5.2) * 1.04, cos(t * 0.51 + 3.6) * 0.16, sin(-t * 0.27 + 5.2) * 1.04);

    var dist = max(bound.x, 0.05);
    let tMax = bound.y;
    var hit = false;
    var matId: f32 = 0.0;

    for (var i: i32 = 0; i < 64; i = i + 1) {
      let wp = ro + rd * dist;
      let resMap = mapScene(wp, toPrism, toFerro, t, fieldH, pulse);
      if (resMap.x < 0.0011) {
        hit = true;
        matId = resMap.y;
        break;
      }
      dist = dist + resMap.x * 0.78;
      if (dist > tMax) {
        break;
      }
    }

    if (hit) {
      hitDist = dist;
      let hp = ro + rd * dist;
      let n = calcNormal(hp, toPrism, toFerro, t, fieldH, pulse);
      let V = -rd;
      let ndotv = clamp(dot(n, V), 0.0, 1.0);
      let reflDir = reflect(rd, n);
      let refl = sampleStudio(reflDir, theme);

      // Soft 3-tap AO (skipped when heavily dimmed on /blog reading routes)
      var ao: f32 = 1.0;
      if (reading < 0.9) {
        for (var j: i32 = 1; j <= 3; j = j + 1) {
          let stepD = f32(j) * 0.055;
          let sd = mapScene(hp + n * stepD, toPrism, toFerro, t, fieldH, pulse).x;
          ao = ao - (stepD - sd) * 1.45 / f32(j);
        }
        ao = clamp(ao, 0.35, 1.0);
      }

      if (matId < 0.5) {
        // Beveled optical-glass crystal octahedron prism reflecting dusk/dawn light
        let rg = refract(rd, n, 1.0 / 1.50);
        let refrEnv = sampleStudio(rg, theme);
        let refrFloor = evalCourtFloor(hp + rg * 0.03, rg, fieldE, theme, reading);
        let interior = mix(refrEnv, lineTint, refrFloor * 0.50);

        let tint = mix(vec3f(0.38, 0.43, 0.56), vec3f(0.84, 0.83, 0.86), theme);
        let fresnel = 0.07 + 0.93 * pow(max(1.0 - ndotv, 0.0001), 3.6);
        let edgeGlow = pow(max(1.0 - ndotv, 0.0001), 5.0);
        let duskEdgeTint = mix(vec3f(0.98, 0.72, 0.52), vec3f(0.86, 0.92, 1.0), smoothstep(-0.35, 0.45, n.y));

        var prismCol = mix(interior * tint, refl, fresnel * 0.92) * ao;
        if (theme < 0.5) {
          prismCol = prismCol + duskEdgeTint * edgeGlow * (0.50 + pulse * 0.28 + focus * 0.14) * (1.0 - theme * 2.0);
        } else {
          let dt = (theme - 0.5) * 2.0;
          prismCol = mix(prismCol, vec3f(0.07, 0.08, 0.12), edgeGlow * 0.48 * dt);
        }
        col = prismCol;
      } else {
        // Glossy liquid ferrofluid / midnight-indigo mercury (dusk) or liquid slate-titanium (dawn)
        let f0 = mix(0.18, 0.28, theme);
        let fresnel = f0 + (1.0 - f0) * pow(max(1.0 - ndotv, 0.0001), 4.0);
        let metalTint = mix(vec3f(0.86, 0.88, 0.96), vec3f(0.76, 0.77, 0.84), theme);
        let deepBase = mix(vec3f(0.004, 0.006, 0.014), vec3f(0.10, 0.11, 0.16), theme);
        let rim = pow(max(1.0 - ndotv, 0.0001), 4.6);

        var ferroCol = mix(deepBase, refl * metalTint, fresnel) * ao;

        let specKey = pow(max(dot(reflDir, normalize(vec3f(-0.56, 0.68, 0.48))), 0.0001), 64.0);
        let specTint = mix(vec3f(0.92, 0.95, 1.0), vec3f(1.0, 0.94, 0.86), theme);
        ferroCol = ferroCol + specTint * specKey * mix(2.2, 1.8, theme);
        let rimCol = mix(
          mix(vec3f(0.94, 0.58, 0.36), vec3f(0.70, 0.78, 0.96), smoothstep(-0.3, 0.45, n.y)),
          vec3f(0.09, 0.10, 0.15),
          theme
        );
        ferroCol = ferroCol + rimCol * rim * (0.30 + pulse * 0.22);
        col = ferroCol;
      }
    }
  }

  // Subtle 3D airborne rally ball & vertex-pinned 3D parabolic trajectory (no floor reflection)
  if (rd.y < 0.06 && reading < 0.96) {
    let rallyBound = intersectSphere(ro - vec3f(0.0, -0.95, 0.0), rd, 3.65);
    if (rallyBound.y > rallyBound.x && rallyBound.y > 0.0) {
      let rallyVis = (1.0 - reading * 0.85) * (1.0 - smoothstep(-0.01, 0.06, rd.y));
      let minDim = max(min(res.x, res.y), 1.0);

      let shotF = t / 1.95;
      let shotId = floor(shotF);
      let u = fract(shotF);
      let pPrev = rallyPoint(shotId - 1.0);
      let pCur = rallyPoint(shotId);
      let pNext = rallyPoint(shotId + 1.0);

      // Split strictly at the exact bounce vertex (u = 0.70) and strike vertex (u = 0.0)
      var arcAlpha: f32 = 0.0;
      arcAlpha = max(arcAlpha, evalArcSpan(ro, rd, pCur, pNext, 0.0, min(u, 0.70), u, 6, hitDist, minDim));
      if (u > 0.70) {
        arcAlpha = max(arcAlpha, evalArcSpan(ro, rd, pCur, pNext, 0.70, u, u, 4, hitDist, minDim));
      }
      // Trailing portion of previous shot (fades smoothly to zero after ~1.45 shots total)
      let prevStart = max(u - 0.45, 0.0);
      if (prevStart < 0.70) {
        arcAlpha = max(arcAlpha, evalArcSpan(ro, rd, pPrev, pCur, prevStart, 0.70, u + 1.0, 5, hitDist, minDim));
      }
      arcAlpha = max(arcAlpha, evalArcSpan(ro, rd, pPrev, pCur, max(prevStart, 0.70), 1.0, u + 1.0, 4, hitDist, minDim));

      let rbPos = shotPosWorld(pCur, pNext, u);
      let toRb = rbPos - ro;
      let proj = dot(toRb, rd);
      var ballAlpha: f32 = 0.0;
      if (proj > 0.1 && proj < hitDist) {
        let dRb = length(toRb - rd * proj);
        let pxB = max(proj * 1.15 / minDim, 0.0028);
        ballAlpha = 1.0 - smoothstep(0.022 - pxB, 0.022 + pxB, dRb);
      }

      let arcCol = mix(vec3f(0.92, 1.02, 0.34), vec3f(0.24, 0.30, 0.05), theme);
      let ballCol = mix(vec3f(1.15, 1.25, 0.38), vec3f(0.32, 0.40, 0.04), theme);
      col = mix(col, arcCol, arcAlpha * rallyVis * mix(0.82, 0.58, theme));
      col = mix(col, ballCol, ballAlpha * rallyVis * mix(0.98, 0.92, theme));
    }
  }

  // Calm readability veil on /blog and /blog/[slug], plus gentle scroll dim on writing rows
  let basePlain = mix(baseDark, baseLight, theme);
  let writingDim = (1.0 - reading) * smoothstep(0.16, 0.40, scroll) * (1.0 - smoothstep(0.72, 0.92, scroll)) * 0.36;
  let mobileScrim = isPortrait * (1.0 - reading) * (1.0 - smoothstep(0.0, 0.26, scroll)) * (1.0 - smoothstep(0.20, 0.56, 1.0 - uv.y)) * 0.55;
  col = mix(col, basePlain, clamp(reading * 0.76 + writingDim + mobileScrim, 0.0, 0.84));
  col = mix(basePlain, col, smoothstep(0.0, 1.0, intro));

  // Tone mapping (ACES filmic for dark obsidian, soft Reinhard shoulder for crisp studio white)
  let darkMapped = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  let lightMapped = col / (vec3f(1.0) + col * 0.16);
  col = mix(clamp(darkMapped, vec3f(0.0), vec3f(1.0)), clamp(lightMapped, vec3f(0.0), vec3f(1.0)), theme);

  // Linear -> sRGB gamma
  col = pow(max(col, vec3f(0.0)), vec3f(1.0 / 2.2));

  // Crisp 4x4 ordered Bayer dithering (prevents banding, adds tactile digital-print grain)
  let dither = bayer4(in.pos.xy) * mix(0.018, 0.012, theme);
  col = clamp(col + vec3f(dither), vec3f(0.0), vec3f(1.0));

  return vec4f(col, 1.0);
}
`;

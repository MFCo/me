// WebGL2 (GLSL ES 3.00) mirror fallback of the native WebGPU shader so browsers
// without navigator.gpu receive the exact same ferrofluid + prism aesthetic.

export const FALLBACK_VERT_GLSL = `#version 300 es
precision highp float;

const vec2 POSITIONS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);

void main() {
  gl_Position = vec4(POSITIONS[gl_VertexID], 0.0, 1.0);
}
`;

export const FALLBACK_FRAG_GLSL = `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec4 u0; // width, height, time, theme
uniform vec4 u1; // ptrX, ptrY, orbitX, orbitY
uniform vec4 u2; // scroll, reading, focus, intro
uniform vec4 u3; // pulse, pulsePhase, clickX, clickY

const float COURT_COS = 0.91308894;
const float COURT_SIN = 0.40776045;
vec3 gD1, gD2, gD3, gD4;

float bayer4(vec2 coord) {
  int x = int(coord.x) & 3;
  int y = int(coord.y) & 3;
  int idx = y * 4 + x;
  const float m[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0 - 0.5;
}

mat3 rotMat3(float yaw, float pitch, float roll) {
  float cy = cos(yaw), sy = sin(yaw);
  float cp = cos(pitch), sp = sin(pitch);
  float cr = cos(roll), sr = sin(roll);
  mat3 ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cp, -sp, 0.0, sp, cp);
  mat3 rz = mat3(cr, -sr, 0.0, sr, cr, 0.0, 0.0, 0.0, 1.0);
  return rz * rx * ry;
}

vec2 intersectSphere(vec3 ro, vec3 rd, float radius) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float h = b * b - c;
  if (h < 0.0) return vec2(1e9, -1e9);
  float s = sqrt(h);
  return vec2(-b - s, -b + s);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float sdOctahedron(vec3 pIn, float s) {
  vec3 p = abs(pIn);
  float m = p.x + p.y + p.z - s;
  vec3 q;
  if (3.0 * p.x < m) q = p.xyz;
  else if (3.0 * p.y < m) q = p.yzx;
  else if (3.0 * p.z < m) q = p.zxy;
  else return m * 0.57735027;
  float k = clamp(0.5 * (q.z - q.y + s), 0.0, s);
  return length(vec3(q.x, q.y - s + k, q.z - k));
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float sdFerrofluid(vec3 p, float t, float fieldH, float pulse) {
  float a = atan(p.z, p.x);
  float ripple = sin(a * 3.0 - t * 0.55) * 0.045 + cos(a * 5.0 + t * 0.42) * 0.018;
  float rMod = 0.90 + cos(a * 2.0 + t * 0.35) * 0.04 + fieldH * 0.035;
  float tube = 0.088 + sin(a * 4.0 - t * 0.65) * 0.014 + pulse * 0.018;

  vec3 q = p;
  q.y -= ripple;
  float d = sdTorus(q, vec2(rMod, tube));

  d = smin(d, length(p - gD1) - 0.17, 0.28);
  d = smin(d, length(p - gD2) - 0.14, 0.26);
  d = smin(d, length(p - gD3) - 0.125, 0.24);
  d = smin(d, length(p - gD4) - 0.105, 0.22);

  float tension = sin(p.x * 11.0 + t * 0.5) * cos(p.y * 11.0 - t * 0.4) * sin(p.z * 11.0 + t * 0.35);
  return d + tension * (0.008 + abs(fieldH) * 0.012);
}

vec2 mapScene(vec3 wp, mat3 toPrism, mat3 toFerro, float t, float fieldH, float pulse) {
  float dPrism = sdOctahedron(toPrism * wp, 0.60) - 0.022;
  float dFerro = sdFerrofluid(toFerro * wp, t, fieldH, pulse);
  return (dPrism < dFerro) ? vec2(dPrism, 0.0) : vec2(dFerro, 1.0);
}

vec3 calcNormal(vec3 wp, mat3 toPrism, mat3 toFerro, float t, float fieldH, float pulse) {
  const float e = 0.0009;
  const vec2 k = vec2(1.0, -1.0);
  return normalize(
    k.xyy * mapScene(wp + k.xyy * e, toPrism, toFerro, t, fieldH, pulse).x +
    k.yyx * mapScene(wp + k.yyx * e, toPrism, toFerro, t, fieldH, pulse).x +
    k.yxy * mapScene(wp + k.yxy * e, toPrism, toFerro, t, fieldH, pulse).x +
    k.xxx * mapScene(wp + k.xxx * e, toPrism, toFerro, t, fieldH, pulse).x
  );
}

vec3 sampleStudio(vec3 dir, float theme) {
  float y = dir.y * 0.5 + 0.5;
  float horiz = exp(-pow(max(abs(dir.y), 0.0001) * 3.8, 1.8));

  vec3 duskBase = mix(vec3(0.002, 0.003, 0.008), vec3(0.018, 0.028, 0.068), smoothstep(0.15, 0.95, y));
  vec3 duskEnv = duskBase + vec3(0.42, 0.145, 0.072) * horiz;

  vec3 dawnBase = mix(vec3(0.30, 0.29, 0.36), vec3(0.88, 0.95, 1.08), smoothstep(0.05, 0.95, y));
  vec3 dawnEnv = mix(dawnBase, vec3(1.16, 0.80, 0.56), horiz * 0.72);
  vec3 col = mix(duskEnv, dawnEnv, theme);

  float flagA = smoothstep(0.30, 0.85, dot(dir, normalize(vec3(-0.90, -0.22, -0.38))));
  float flagB = smoothstep(0.36, 0.88, dot(dir, normalize(vec3(0.86, -0.30, 0.42))));
  vec3 negCol = mix(vec3(0.001, 0.0015, 0.004), vec3(0.020, 0.024, 0.038), theme);
  col = mix(col, negCol, clamp((flagA * 0.9 + flagB * 0.82) * mix(0.62, 0.92, theme), 0.0, 0.94));

  float keyDot = max(dot(dir, normalize(vec3(-0.56, 0.68, 0.48))), 0.0);
  vec3 keyTint = mix(vec3(0.88, 0.93, 1.0), vec3(1.0, 0.94, 0.84), theme);
  col += keyTint * (pow(max(keyDot, 0.0001), 7.0) * mix(0.78, 0.52, theme) + smoothstep(0.91, 0.975, keyDot) * mix(3.9, 2.5, theme));

  float hb = (dir.y - 0.08 + dir.x * 0.16) * 24.0;
  float horizonBand = exp(-(hb * hb));
  col += mix(vec3(1.0, 0.62, 0.36), vec3(1.0, 0.82, 0.64), theme) * horizonBand * mix(0.95, 0.42, theme);

  float rimDot = max(dot(dir, normalize(vec3(0.80, 0.36, -0.48))), 0.0);
  vec3 rimTint = mix(vec3(0.74, 0.82, 1.0), vec3(0.80, 0.90, 1.0), theme);
  col += rimTint * (pow(max(rimDot, 0.0001), 10.0) * mix(0.55, 0.32, theme) + smoothstep(0.93, 0.985, rimDot) * mix(2.7, 1.4, theme));

  float bounceDot = max(dot(dir, normalize(vec3(0.32, -0.72, 0.60))), 0.0);
  col += mix(vec3(0.96, 0.52, 0.28), vec3(0.98, 0.78, 0.60), theme) * pow(max(bounceDot, 0.0001), 7.5) * mix(0.46, 0.28, theme);
  return col;
}

float lineMask(float dist, float halfW, float aa) {
  return 1.0 - smoothstep(max(halfW - aa, 0.0), halfW + aa, dist);
}

vec2 rallyPoint(float idxIn) {
  float wrapped = idxIn - floor(idxIn / 8.0) * 8.0;
  int idx = clamp(int(wrapped), 0, 7);
  const vec2 pts[8] = vec2[8](
    vec2(-0.78, -2.95),
    vec2( 0.82,  2.85),
    vec2( 0.74, -2.82),
    vec2(-0.88,  2.32),
    vec2(-0.62, -2.92),
    vec2( 0.66,  1.42),
    vec2(-0.84, -2.18),
    vec2( 0.46,  2.96)
  );
  return pts[idx];
}

vec3 courtToWorld(vec2 q, float height) {
  return vec3(q.x * COURT_COS + q.y * COURT_SIN, -1.26 + height, -q.x * COURT_SIN + q.y * COURT_COS);
}

vec3 shotPosWorld(vec2 a, vec2 b, float u) {
  vec2 q = mix(a, b, u);
  float h = 0.0;
  if (u <= 0.70) {
    float s = u / 0.70;
    float oneMinus = 1.0 - s;
    h = 0.58 * 4.0 * s * oneMinus + 0.24 * oneMinus * oneMinus;
  } else {
    float s = (u - 0.70) / 0.30;
    h = 0.24 * (2.0 * s - s * s);
  }
  return courtToWorld(q, 0.022 + h);
}

vec3 raySeg(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 ba = b - a;
  vec3 oa = a - ro;
  float b2 = max(dot(ba, ba), 1e-6);
  float rdotba = dot(rd, ba);
  float rdoa = dot(rd, oa);
  float badoa = dot(ba, oa);
  float denom = max(b2 - rdotba * rdotba, 1e-5);
  float s = clamp((rdotba * rdoa - badoa) / denom, 0.0, 1.0);
  float tRay = max(rdoa + s * rdotba, 0.0);
  return vec3(length((ro + rd * tRay) - (a + ba * s)), tRay, s);
}

float evalArcSpan(vec3 ro, vec3 rd, vec2 a, vec2 b, float spanStart, float spanEnd, float ageAtZero, int steps, float hitDist, float minDim) {
  if (spanEnd <= spanStart + 1e-4) return 0.0;
  float alpha = 0.0;
  vec3 prevPt = shotPosWorld(a, b, spanStart);
  float fSteps = float(steps);
  for (int i = 1; i <= 10; i++) {
    if (i > steps) break;
    float ua = mix(spanStart, spanEnd, float(i - 1) / fSteps);
    float ub = mix(spanStart, spanEnd, float(i) / fSteps);
    vec3 curPt = shotPosWorld(a, b, ub);
    vec3 rs = raySeg(ro, rd, prevPt, curPt);
    if (rs.y < hitDist && rs.y > 0.1) {
      float age = clamp(ageAtZero - mix(ua, ub, rs.z), 0.0, 2.0);
      float fade = exp(-age * 1.65) * (1.0 - smoothstep(0.95, 1.45, age));
      float px = max(rs.y * 1.05 / minDim, 0.0022);
      float ribbon = lineMask(rs.x, 0.0038 * (1.0 - min(age, 1.0) * 0.45), px * 1.15);
      alpha = max(alpha, ribbon * fade);
    }
    prevPt = curPt;
  }
  return alpha;
}

float evalCourtFloor(vec3 ro, vec3 rd, float fieldE, float theme, float reading) {
  if (rd.y >= -0.008) return 0.0;
  float t = (-1.26 - ro.y) / rd.y;
  if (t <= 0.1 || t > 26.0) return 0.0;
  vec3 hit = ro + rd * t;
  vec2 q = vec2(hit.x * COURT_COS - hit.z * COURT_SIN, hit.x * COURT_SIN + hit.z * COURT_COS);

  float minDim = max(min(u0.x, u0.y), 1.0);
  float aa = max(t * 1.15 / minDim, 0.003);
  float hw = 0.0058;

  float inLen = 1.0 - smoothstep(3.29, 3.32, abs(q.y));
  float inWid = 1.0 - smoothstep(1.14, 1.17, abs(q.x));
  float inSvc = 1.0 - smoothstep(1.77, 1.80, abs(q.y));

  float sidelines = lineMask(abs(abs(q.x) - 1.15), hw, aa) * inLen;
  float baselines = lineMask(abs(abs(q.y) - 3.30), hw, aa) * inWid;
  float netLine = lineMask(abs(q.y), hw * 1.25, aa) * (1.0 - smoothstep(1.42, 1.46, abs(q.x)));
  float serviceLines = lineMask(abs(abs(q.y) - 1.78), hw, aa) * inWid;
  float centerLine = lineMask(abs(q.x), hw, aa) * inSvc;
  float centerMark = lineMask(abs(q.x), hw, aa) * smoothstep(3.08, 3.10, abs(q.y)) * inLen;

  float gx = abs((q.x / 2.3 + 0.5) - floor(q.x / 2.3 + 0.5) - 0.5) * 2.3;
  float gz = abs((q.y / 2.3 + 0.5) - floor(q.y / 2.3 + 0.5) - 0.5) * 2.3;
  float outerGrid = max(lineMask(gx, hw * 0.65, aa), lineMask(gz, hw * 0.65, aa)) * 0.14;

  float lines = clamp(max(max(sidelines, baselines), max(max(netLine, serviceLines), max(centerLine, centerMark))) + outerGrid, 0.0, 1.0);
  float distFade = exp(-dot(hit.xz, hit.xz) * 0.022) * (1.0 - smoothstep(0.0, 26.0, t) * 0.55);
  float horizonFade = smoothstep(0.004, 0.09, -rd.y);
  return lines * distFade * horizonFade * (1.0 - reading * 0.72) * mix(0.56, 0.34, theme) * (1.0 + fieldE * 0.3);
}

void main() {
  vec2 res = u0.xy;
  float t = u0.z;
  float theme = u0.w;
  vec2 ptr = u1.xy;
  vec2 orbit = u1.zw;
  float scroll = u2.x;
  float reading = u2.y;
  float focus = u2.z;
  float intro = u2.w;
  float pulse = u3.x;

  vec2 uv = vec2(gl_FragCoord.x / res.x, 1.0 - gl_FragCoord.y / res.y);
  float aspect = res.x / max(res.y, 1.0);
  float isPortrait = 1.0 - smoothstep(0.72, 1.05, aspect);
  float denomScale = mix(res.y, min(res.x * 1.12, res.y), isPortrait);
  vec2 p = vec2((uv.x - 0.5) * res.x, (0.5 - uv.y) * res.y) / max(denomScale, 1.0);

  // Analytic fallback ripple matching the WebGPU ping-pong wave feel
  float cd = length(uv - u3.zw);
  float fieldH = pulse * sin(cd * 28.0 - u3.y * 6.0) * exp(-cd * 4.5);
  float fieldE = clamp(abs(fieldH) * 1.4, 0.0, 1.0);

  float s1 = smoothstep(0.0, 0.5, scroll);
  float s2 = smoothstep(0.55, 1.0, scroll);
  float offXHome = mix(mix(0.32, -0.34, s1), 0.24, s2) * clamp(aspect / 1.45, 0.72, 1.08);
  float offYHome = mix(mix(0.03, -0.02, s1), -0.04, s2);
  vec2 offLand = mix(vec2(offXHome, offYHome), vec2(0.38, 0.22), reading);
  vec2 offPort = mix(vec2(0.0, mix(0.28, 0.14, s1)), vec2(0.0, 0.26), reading);
  vec2 offset = mix(offLand, offPort, isPortrait);
  offset.y -= (1.0 - intro) * 0.04;

  vec2 cp = p - offset;
  float camZ = mix(mix(4.95, 5.75, s1), 6.5, reading) + isPortrait * 0.6 + (1.0 - intro) * 0.5;
  vec3 ro = vec3(ptr.x * 0.09, 0.18 - ptr.y * 0.07, camZ);
  vec3 rd = normalize(vec3(cp + vec2(fieldH * 0.004, -fieldH * 0.004), -1.72));

  vec3 baseDark = vec3(0.0018, 0.0030, 0.010);
  vec3 baseLight = vec3(1.07, 1.02, 0.93);

  float horizonY = rd.y + 0.03;
  float aboveH = smoothstep(-0.08, 0.42, horizonY);
  float belowH = 1.0 - smoothstep(-0.40, -0.02, horizonY);
  float horizBand = exp(-horizonY * horizonY * 26.0);
  float horizTight = exp(-horizonY * horizonY * 115.0);
  float horizX = exp(-cp.x * cp.x * 1.15);

  float dForm = length(cp * vec2(0.88, 1.05));
  float glow = exp(-dForm * dForm * 2.6);

  vec3 bgDark = mix(vec3(0.014, 0.018, 0.048), baseDark, aboveH);
  bgDark = mix(bgDark, vec3(0.0032, 0.0050, 0.013), belowH);
  bgDark += vec3(0.11, 0.038, 0.052) * horizBand * (0.55 + 0.45 * horizX);
  bgDark += vec3(0.28, 0.095, 0.042) * horizTight * (0.50 + 0.50 * horizX);
  bgDark += vec3(0.09, 0.042, 0.032) * glow * 0.55;

  vec3 bgLight = mix(vec3(1.04, 0.94, 0.84), vec3(0.90, 0.96, 1.05), aboveH);
  bgLight = mix(bgLight, baseLight, belowH);
  bgLight = mix(bgLight, vec3(1.08, 0.78, 0.62), horizBand * (0.38 + 0.30 * horizX));
  bgLight = mix(bgLight, vec3(1.18, 0.86, 0.60), horizTight * (0.30 + 0.30 * horizX));
  bgLight = mix(bgLight, vec3(0.94, 0.80, 0.70), glow * 0.16);

  vec3 bg = mix(bgDark, bgLight, theme);
  bg += mix(vec3(0.09, 0.065, 0.085), vec3(-0.07, -0.06, -0.05), theme) * fieldE * (1.0 - reading * 0.65) * 0.6;

  float floorLine = evalCourtFloor(ro, rd, fieldE, theme, reading);
  vec3 lineTint = mix(vec3(1.25, 1.28, 1.42), vec3(0.09, 0.11, 0.17), theme);
  bg = mix(bg, lineTint, floorLine);
  vec3 col = bg;
  float hitDist = 1e9;

  mat3 toPrism = rotMat3(
    t * 0.18 + orbit.x + scroll * 1.9 + ptr.x * 0.28 + focus * 0.16,
    0.42 + sin(t * 0.14) * 0.12 + orbit.y + ptr.y * 0.22 - scroll * 0.25,
    0.18 + cos(t * 0.11) * 0.06
  );
  mat3 toFerro = rotMat3(
    -t * 0.13 + orbit.x * 0.85 - scroll * 1.45 + ptr.x * 0.18,
    0.72 + cos(t * 0.12) * 0.10 + orbit.y * 0.85 + ptr.y * 0.16 + scroll * 0.35,
    -0.28 + sin(t * 0.09) * 0.08
  );

  vec2 bound = intersectSphere(ro, rd, 1.48);
  if (bound.y > bound.x && bound.y > 0.0) {
    gD1 = vec3(cos(t * 0.42) * 0.88, sin(t * 0.78) * 0.24, sin(t * 0.42) * 0.88);
    gD2 = vec3(cos(t * 0.34 + 2.15) * 0.96, cos(t * 0.64 + 1.0) * 0.28, sin(t * 0.34 + 2.15) * 0.96);
    gD3 = vec3(cos(-t * 0.48 + 4.1) * 0.78, sin(t * 0.58 + 2.4) * 0.34, sin(-t * 0.48 + 4.1) * 0.78);
    gD4 = vec3(cos(-t * 0.27 + 5.2) * 1.04, cos(t * 0.51 + 3.6) * 0.16, sin(-t * 0.27 + 5.2) * 1.04);

    float dist = max(bound.x, 0.05);
    bool hit = false;
    float matId = 0.0;
    for (int i = 0; i < 64; i++) {
      vec2 rm = mapScene(ro + rd * dist, toPrism, toFerro, t, fieldH, pulse);
      if (rm.x < 0.0011) {
        hit = true;
        matId = rm.y;
        break;
      }
      dist += rm.x * 0.78;
      if (dist > bound.y) break;
    }

    if (hit) {
      hitDist = dist;
      vec3 hp = ro + rd * dist;
      vec3 n = calcNormal(hp, toPrism, toFerro, t, fieldH, pulse);
      float ndotv = clamp(dot(n, -rd), 0.0, 1.0);
      vec3 reflDir = reflect(rd, n);
      vec3 refl = sampleStudio(reflDir, theme);

      float ao = 1.0;
      if (reading < 0.9) {
        for (int j = 1; j <= 3; j++) {
          float stepD = float(j) * 0.055;
          ao -= (stepD - mapScene(hp + n * stepD, toPrism, toFerro, t, fieldH, pulse).x) * 1.45 / float(j);
        }
        ao = clamp(ao, 0.35, 1.0);
      }

      if (matId < 0.5) {
        vec3 rg = refract(rd, n, 1.0 / 1.50);
        vec3 refrEnv = sampleStudio(rg, theme);
        float refrFloor = evalCourtFloor(hp + rg * 0.03, rg, fieldE, theme, reading);
        vec3 interior = mix(refrEnv, lineTint, refrFloor * 0.50);

        vec3 tint = mix(vec3(0.38, 0.43, 0.56), vec3(0.84, 0.83, 0.86), theme);
        float fresnel = 0.07 + 0.93 * pow(max(1.0 - ndotv, 0.0001), 3.6);
        float edgeGlow = pow(max(1.0 - ndotv, 0.0001), 5.0);
        vec3 duskEdgeTint = mix(vec3(0.98, 0.72, 0.52), vec3(0.86, 0.92, 1.0), smoothstep(-0.35, 0.45, n.y));

        vec3 prismCol = mix(interior * tint, refl, fresnel * 0.92) * ao;
        if (theme < 0.5) {
          prismCol += duskEdgeTint * edgeGlow * (0.50 + pulse * 0.28 + focus * 0.14) * (1.0 - theme * 2.0);
        } else {
          prismCol = mix(prismCol, vec3(0.07, 0.08, 0.12), edgeGlow * 0.48 * (theme - 0.5) * 2.0);
        }
        col = prismCol;
      } else {
        float f0 = mix(0.18, 0.28, theme);
        float fresnel = f0 + (1.0 - f0) * pow(max(1.0 - ndotv, 0.0001), 4.0);
        vec3 metalTint = mix(vec3(0.86, 0.88, 0.96), vec3(0.76, 0.77, 0.84), theme);
        vec3 deepBase = mix(vec3(0.004, 0.006, 0.014), vec3(0.10, 0.11, 0.16), theme);
        float rim = pow(max(1.0 - ndotv, 0.0001), 4.6);

        vec3 ferroCol = mix(deepBase, refl * metalTint, fresnel) * ao;

        float specKey = pow(max(dot(reflDir, normalize(vec3(-0.56, 0.68, 0.48))), 0.0001), 64.0);
        ferroCol += mix(vec3(0.92, 0.95, 1.0), vec3(1.0, 0.94, 0.86), theme) * specKey * mix(2.2, 1.8, theme);
        vec3 rimCol = mix(
          mix(vec3(0.94, 0.58, 0.36), vec3(0.70, 0.78, 0.96), smoothstep(-0.3, 0.45, n.y)),
          vec3(0.09, 0.10, 0.15),
          theme
        );
        ferroCol += rimCol * rim * (0.30 + pulse * 0.22);
        col = ferroCol;
      }
    }
  }

  if (rd.y < 0.06 && reading < 0.96) {
    vec2 rallyBound = intersectSphere(ro - vec3(0.0, -0.95, 0.0), rd, 3.65);
    if (rallyBound.y > rallyBound.x && rallyBound.y > 0.0) {
      float rallyVis = (1.0 - reading * 0.85) * (1.0 - smoothstep(-0.01, 0.06, rd.y));
      float minDim = max(min(res.x, res.y), 1.0);

      float shotF = t / 1.95;
      float shotId = floor(shotF);
      float u = fract(shotF);
      vec2 pPrev = rallyPoint(shotId - 1.0);
      vec2 pCur = rallyPoint(shotId);
      vec2 pNext = rallyPoint(shotId + 1.0);

      float arcAlpha = 0.0;
      arcAlpha = max(arcAlpha, evalArcSpan(ro, rd, pCur, pNext, 0.0, min(u, 0.70), u, 6, hitDist, minDim));
      if (u > 0.70) {
        arcAlpha = max(arcAlpha, evalArcSpan(ro, rd, pCur, pNext, 0.70, u, u, 4, hitDist, minDim));
      }
      float prevStart = max(u - 0.45, 0.0);
      if (prevStart < 0.70) {
        arcAlpha = max(arcAlpha, evalArcSpan(ro, rd, pPrev, pCur, prevStart, 0.70, u + 1.0, 5, hitDist, minDim));
      }
      arcAlpha = max(arcAlpha, evalArcSpan(ro, rd, pPrev, pCur, max(prevStart, 0.70), 1.0, u + 1.0, 4, hitDist, minDim));

      vec3 rbPos = shotPosWorld(pCur, pNext, u);
      vec3 toRb = rbPos - ro;
      float proj = dot(toRb, rd);
      float ballAlpha = 0.0;
      if (proj > 0.1 && proj < hitDist) {
        float dRb = length(toRb - rd * proj);
        float pxB = max(proj * 1.15 / minDim, 0.0028);
        ballAlpha = 1.0 - smoothstep(0.022 - pxB, 0.022 + pxB, dRb);
      }

      vec3 arcCol = mix(vec3(0.92, 1.02, 0.34), vec3(0.24, 0.30, 0.05), theme);
      vec3 ballCol = mix(vec3(1.15, 1.25, 0.38), vec3(0.32, 0.40, 0.04), theme);
      col = mix(col, arcCol, arcAlpha * rallyVis * mix(0.82, 0.58, theme));
      col = mix(col, ballCol, ballAlpha * rallyVis * mix(0.98, 0.92, theme));
    }
  }

  vec3 basePlain = mix(baseDark, baseLight, theme);
  float writingDim = (1.0 - reading) * smoothstep(0.16, 0.40, scroll) * (1.0 - smoothstep(0.72, 0.92, scroll)) * 0.36;
  float mobileScrim = isPortrait * (1.0 - reading) * (1.0 - smoothstep(0.0, 0.26, scroll)) * (1.0 - smoothstep(0.20, 0.56, 1.0 - uv.y)) * 0.55;
  col = mix(col, basePlain, clamp(reading * 0.76 + writingDim + mobileScrim, 0.0, 0.84));
  col = mix(basePlain, col, smoothstep(0.0, 1.0, intro));

  vec3 darkMapped = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  vec3 lightMapped = col / (vec3(1.0) + col * 0.16);
  col = mix(clamp(darkMapped, 0.0, 1.0), clamp(lightMapped, 0.0, 1.0), theme);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  col = clamp(col + vec3(bayer4(gl_FragCoord.xy) * mix(0.018, 0.012, theme)), 0.0, 1.0);
  fragColor = vec4(col, 1.0);
}
`;

// =====================================================================
// ECLIPSE SHADER — one full-canvas quad, no geometry.
//
// Space: origin at the disc's centre, 1.0 = the disc's radius.
// Night: a near-black moon covering the sun, so only its corona shows.
// Day:   the sun itself, in the hero blob's orange.
// Output is premultiplied, so the glow adds to the page behind it.
// =====================================================================
export const eclipseVertex = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const eclipseFragment = /* glsl */ `
precision highp float;

uniform vec2 uRes;        // canvas size, device px
uniform vec2 uCentre;     // disc centre, device px from bottom-left
uniform float uRadius;    // disc radius, device px
uniform float uTime;
uniform float uIgnite;    // 0..1 corona strength (comes on near the top of the rise)
uniform vec2 uPointer;    // where the light gathers, in disc space
uniform float uHeat;      // 0..1 cursor energy
uniform float uDay;       // 0 night, 1 day
uniform vec3 uAccent;
uniform vec3 uGlow;
uniform vec3 uHot;
uniform vec3 uBg;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 13.0) * 0.15;
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCentre) / uRadius;
  float r = length(p);
  vec2 dir = p / max(r, 1e-4);
  float d = max(r - 1.0, 0.0);
  float px = 1.5 / uRadius;                       // soft edge, ~1.5px

  // How much this direction faces the cursor
  float facing = max(dot(dir, normalize(uPointer + vec2(0.0, 1e-4))), 0.0);
  float beam = pow(facing, 10.0);

  // --- corona: long streamers combed outwards from the limb -----------
  float slow = fbm(vec3(dir * 2.6, uTime * 0.05));
  vec2 bent = dir + (slow - 0.5) * 0.35 * d * vec2(-dir.y, dir.x);
  float fine = noise(vec3(bent * 15.0, d * 1.3 - uTime * 0.22));
  float hair = noise(vec3(bent * 46.0, d * 2.2 - uTime * 0.3));
  float strands = 0.4 + 0.75 * fine * fine + 0.45 * hair * fine;

  float reach = 0.07 + 0.3 * smoothstep(0.28, 0.72, slow);
  reach *= 1.0 + beam * (0.35 + 0.9 * uHeat);
  float corona = exp(-d / reach) * strands * 0.8;
  float haze = exp(-d * 3.4) * 0.16;
  float limb = exp(-d * 55.0) * (0.55 + 0.7 * fine);
  // The "diamond ring": a bead of raw sunlight at the cursor's side
  float bead = exp(-d * 24.0) * pow(facing, 90.0) * (0.9 + 0.6 * uHeat);

  // Down at the horizon the light itself dims, so it cools through
  // orange instead of greying out
  float y = gl_FragCoord.y / uRes.y;
  float foot = smoothstep(0.0, 0.16, y);
  float light = (corona + haze + limb + bead) * uIgnite * foot;
  float outside = smoothstep(1.0 - px, 1.0 + px, r);

  vec3 fire = mix(uAccent, uGlow, smoothstep(0.35, 1.0, light));
  fire = mix(fire, uHot, smoothstep(0.95, 1.7, light));

  // --- the body --------------------------------------------------------
  // A sphere normal gives the surface relief some roundness
  float z = sqrt(max(1.0 - r * r, 0.0));
  float relief = fbm(vec3(p * 3.2, z * 3.2 + uTime * 0.03));
  float edge = pow(1.0 - z, 3.0);
  vec3 moon = uBg * 0.55 + uAccent * edge * (0.05 + 0.16 * beam) * relief * uIgnite;
  float swell = smoothstep(0.3, 0.95, relief + beam * edge * (0.15 + 0.3 * uHeat));
  vec3 sun = mix(uAccent, uGlow, swell * 0.35 + 0.4 * smoothstep(0.55, 1.0, p.y) * z);

  // --- compose (premultiplied) -----------------------------------------
  float a = clamp(light, 0.0, 1.0) * outside;
  vec4 night = vec4(fire * a, a);
  float dayA = clamp((corona + haze) * uIgnite * 0.7, 0.0, 1.0) * outside;
  vec4 day = vec4(mix(uAccent, uGlow, 0.35) * dayA, dayA);

  vec4 body = vec4(mix(moon, sun, uDay), 1.0) * (1.0 - outside);
  vec4 col = mix(night, day, uDay) + body;

  // Feather into the page: up by the links, and down at the horizon
  col *= smoothstep(1.0, 0.72, y) * smoothstep(0.0, 0.07, y);

  // A little dither, or the dark falloff shows bands
  float n = (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0;
  gl_FragColor = col + n * step(0.002, col.a);
}
`;

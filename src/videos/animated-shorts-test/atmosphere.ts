// Stage 6: selective atmosphere, tested one effect at a time via inputProps
// `{ atmosphere: { stage6: true, ao: 0, rays: 0, vignette: 0, haze: 0, grain: 0, particles: 0 } }`.
// Amounts are 0..1 dials; the defaults below are the A/B-accepted combination (see skill notes).
// Runs after the colour grade (display-referred), before film grain. Depth-aware: haze only touches
// far pixels, AO only darkens crevices, so Arka / the BOHONG stamp / the mecha silhouette stay clean.
import { Effect, EffectAttribute, BlendFunction } from "postprocessing";
import { Uniform } from "three";

export type AtmosphereToggles = {
  stage6: boolean; ao: number; rays: number; vignette: number; haze: number; grain: number; particles: number;
};
/** A/B-accepted defaults (stage 6). Individual props override these for one-effect tests. */
export const ATMOSPHERE_DEFAULTS: AtmosphereToggles = {
  stage6: false, ao: 0.3, rays: 0.3, vignette: 0.0, haze: 0.45, grain: 0.2, particles: 0.8,
};

const frag = /* glsl */ `
uniform float aoAmt;
uniform float raysAmt;
uniform float vigAmt;
uniform float hazeAmt;
uniform float timeF;   // frame number, for slow ray shimmer

vec3 atmEncode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
vec3 atmDecode(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
float distAt(vec2 uv) { return -getViewZ(readDepth(uv)); }

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec3 c = atmEncode(inputColor.rgb);
  float dist = -getViewZ(depth);
  float s = resolution.y / 1920.0;

  // --- soft AO: darken where neighbours are notably closer (crevices, under rails/awnings) ---
  if (aoAmt > 0.001 && dist < 400.0) {
    float occ = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.78539816 + 0.3927;
      vec2 suv = uv + vec2(cos(a), sin(a)) * (7.0 * s) * texelSize;
      float dn = distAt(suv);
      // neighbour closer than us by a margin that grows with distance = occluder
      occ += clamp((dist - dn) / (0.35 + dist * 0.012), 0.0, 1.0);
    }
    occ /= 8.0;
    float fade = 1.0 - smoothstep(90.0, 220.0, dist); // keep the far town clean
    c *= 1.0 - aoAmt * 0.38 * occ * fade;
  }

  // --- aerial haze: far town melts toward the horizon colour, foreground untouched ---
  if (hazeAmt > 0.001) {
    float h = smoothstep(55.0, 300.0, dist) * hazeAmt;
    vec3 hazeCol = vec3(0.74, 0.82, 0.93);
    c = mix(c, hazeCol, h * 0.42);
  }

  // --- sun rays: soft diagonal shafts from upper-left, only over bright/far areas ---
  if (raysAmt > 0.001) {
    vec2 p = uv;
    float band = sin((p.x * 0.72 + p.y * 1.35) * 22.0 + sin(timeF * 0.011) * 0.6);
    float shaft = smoothstep(0.55, 1.0, band) * smoothstep(0.15, 0.85, p.y) * (1.0 - smoothstep(0.55, 1.0, p.x));
    float farMask = smoothstep(25.0, 90.0, dist);
    c += vec3(1.0, 0.93, 0.78) * shaft * farMask * raysAmt * 0.10;
  }

  // --- extra vignette (grade already has one; stage-6 dial starts at 0) ---
  if (vigAmt > 0.001) {
    vec2 p = uv * 2.0 - 1.0;
    float r = length(p) * 0.70710678;
    c *= 1.0 - vigAmt * 0.45 * smoothstep(0.55, 1.0, r);
  }

  outputColor = vec4(atmDecode(clamp(c, 0.0, 1.0)), inputColor.a);
}`;

export class AtmosphereEffect extends Effect {
  constructor() {
    super("AtmosphereEffect", frag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([
        ["aoAmt", new Uniform(0)], ["raysAmt", new Uniform(0)], ["vigAmt", new Uniform(0)],
        ["hazeAmt", new Uniform(0)], ["timeF", new Uniform(0)],
      ]),
    });
  }
  set ao(v: number) { this.uniforms.get("aoAmt")!.value = v; }
  set rays(v: number) { this.uniforms.get("raysAmt")!.value = v; }
  set vignette(v: number) { this.uniforms.get("vigAmt")!.value = v; }
  set haze(v: number) { this.uniforms.get("hazeAmt")!.value = v; }
  set timeF(v: number) { this.uniforms.get("timeF")!.value = v; }
}

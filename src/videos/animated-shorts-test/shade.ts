// Stylised two-tone lighting for every world material (lighting.md 9.2, world part): albedo x mix(shadeCol, litCol,
// sunTerm), sunTerm = real shadow-map visibility x a soft N.L terminator. The sun visibility is captured inside three's
// own light loop (LFB), so nothing is computed twice. Character cards (cardShade) live in the CHAR agent's file and
// can import LFB / CHAR from here; world.ts sets every uniform below once per frame from LIGHTS.
import * as THREE from "three";

export const TONE = {
  uLitCol: { value: new THREE.Vector3(1.5, 1.44, 1.32) }, uShadeCol: { value: new THREE.Vector3(0.6, 0.58, 0.86) },
  uShadeLift: { value: new THREE.Vector3() }, uLambert: { value: 0.35 }, uSideK: { value: 0.84 }, uTerm: { value: 0.2 },
  uBounce: { value: new THREE.Vector3() }, // warm bounce on shaded faces turned to the camera (golden only; day = 0)
  uSat: { value: 1 }, // world albedo saturation around its luminance (characters are not twoTone, so unaffected)
  // Stage-2 lighting (own implementation, inspired by three-tone cel + painted scenery techniques):
  // warm terminator mid-band, sky-graded coloured shadows, sun-side rim on vertical faces.
  // uStage2 = 0 reproduces the stage-1 two-tone look exactly (A/B via inputProps lighting.stage2).
  uStage2: { value: 1 }, uMidCol: { value: new THREE.Vector3(1.04, 0.85, 0.68) },
  uRimCol: { value: new THREE.Vector3(0.5, 0.4, 0.24) }, uRimK: { value: 0.38 },
  // Stage-3 texture/props detail: procedural painted grain + blotches + waterline moss on every world
  // surface (own implementation). uStage3 = 0 reproduces the stage-2 look (A/B via inputProps detail.stage3).
  uStage3: { value: 1 },
};
/** character-card uniforms (lighting.md 9.2 cardShade); world.ts keeps them in sync with LIGHTS for cardshade.ts */
export const CHAR = {
  uCharTint: { value: new THREE.Vector3(1, 0.94, 0.92) }, uCharShade: { value: 0.86 }, uGrad: { value: 0.07 },
  uBodyGrad: { value: 0.2 }, uSideTint: { value: new THREE.Vector3(0.92, 0.9, 0.96) },
};

// directional light 0 = the sun = the only shadow caster (three sorts shadow-casting lights first). Only the
// UNROLLED index 0 compiles the shadow block, so sunVis is written once.
export const LFB = THREE.ShaderChunk.lights_fragment_begin
  .replace("directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]",
    "sunVis = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]")
  .replace("vDirectionalShadowCoord[ i ] ) : 1.0;", "vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= sunVis;");
if (!LFB.includes("directLight.color *= sunVis")) throw new Error("shade.ts: three lights_fragment_begin changed");

const TWO_TONE = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 sunV = directionalLights[ 0 ].direction;                               // view space, towards the sun
  vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float ndl = max( dot( geometryNormal, sunV ), 0.0 );
  float sunTerm = sunVis * smoothstep( 0.0, uTerm, ndl );                     // 0 = cast/form shadow, 1 = lit
  float skyK = mix( uSideK, 1.0, 0.5 + 0.5 * dot( geometryNormal, upV ) );    // up-facing a bit brighter
  vec3 lit = uLitCol * mix( 1.0, ndl, uLambert );                             // keep some cosine modelling
  float facing = max( dot( geometryNormal, geometryViewDir ), 0.0 );        // 1 = faces the lens
  vec3 alb = max( mix( vec3( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), diffuseColor.rgb, uSat ), 0.0 );
  if ( uStage3 > 0.5 ) {
    // stage-3 painted surface detail, triplanar by world normal so it sits on walls, roofs and ground alike:
    // broad brush blotches + fine grain break up flat albedo and texture tiling without new image assets
    vec3 wn = normalize( vWN3 );
    vec2 pc = abs( wn.y ) > 0.55 ? vWP3.xz : ( abs( wn.x ) > abs( wn.z ) ? vWP3.zy : vWP3.xy );
    // fade fine detail by pixel footprint: unfiltered hash grain aliases into floor
    // flicker at grazing angles / half-scale renders (Aldy: lantai kedip-kedip)
    float fw = max( fwidth( pc.x ), fwidth( pc.y ) );
    float fineK = 1.0 - smoothstep( 0.015, 0.07, fw );
    float blotch = noise3( pc * 0.55 ) * ( 1.0 - 0.38 * fineK ) + noise3( pc * 2.1 + 7.3 ) * 0.38 * fineK;
    float grain = mix( 0.5, hash3( floor( pc * 22.0 ) ), fineK );
    alb *= 0.92 + 0.16 * blotch;
    alb *= mix( vec3( 1.03, 1.0, 0.94 ), vec3( 0.96, 0.99, 1.05 ), blotch );        // warm/cool brush shift
    alb *= 0.965 + 0.07 * grain;
    if ( grain > 0.93 ) alb *= mix( 1.0, 0.9, fineK );                               // sparse dark speckle
    // damp moss band at the waterline on near-vertical stone (embankment walls, tower plinths)
    float vertK = 1.0 - abs( wn.y );
    float moss = vertK * ( 1.0 - smoothstep( 0.4, 1.9, vWP3.y ) ) * smoothstep( 0.35, 0.75, noise3( vWP3.xz * 0.8 + vWP3.y ) );
    alb = mix( alb, alb * vec3( 0.55, 0.85, 0.55 ), moss * 0.65 );
  }
  vec3 base = mix( uShadeCol, lit, sunTerm );
  if ( uStage2 > 0.5 ) {
    // three-tone: warm painted band where the surface turns away from the sun (terminator), lit side only
    float midBand = sunVis * smoothstep( 0.0, 0.1, ndl ) * ( 1.0 - smoothstep( 0.16, 0.42, ndl ) );
    base = mix( base, uMidCol * mix( 1.0, ndl, uLambert ), midBand * 0.75 );
    // coloured shadows: up-facing shade takes sky blue, side/down shade keeps warm ground bounce
    float upK = 0.5 + 0.5 * dot( geometryNormal, upV );
    vec3 shadeGrad = mix( vec3( 1.16, 0.92, 0.8 ), vec3( 0.86, 1.0, 1.3 ), upK );
    base *= mix( shadeGrad, vec3( 1.0 ), sunTerm );
    // sun-side rim on near-vertical faces (walls, towers, posts); ground/roofs excluded via verticalK
    float verticalK = 1.0 - abs( dot( geometryNormal, upV ) );
    vec2 nXZ = geometryNormal.xz; vec2 sXZ = sunV.xz;
    float rimSun = clamp( dot( nXZ / max( length( nXZ ), 1e-4 ), sXZ / max( length( sXZ ), 1e-4 ) ) * 0.5 + 0.5, 0.0, 1.0 );
    float fres = pow( 1.0 - facing, 3.0 );
    base += uRimCol * ( fres * rimSun * sunVis * verticalK * uRimK );
  }
  reflectedLight.directDiffuse = alb * ( base * skyK + uBounce * facing * clamp( 1.0 - dot( geometryNormal, upV ), 0.0, 1.0 ) * ( 1.0 - sunTerm ) )
    + uShadeLift * LIFT_K * ( 1.0 - sunTerm );
  reflectedLight.indirectDiffuse = vec3( 0.0 );                               // hemisphere/fill no longer used here
}
#endif
`;
const DECL = `#include <common>
uniform vec3 uLitCol; uniform vec3 uShadeCol; uniform vec3 uShadeLift; uniform float uLambert; uniform float uSideK; uniform float uTerm; uniform vec3 uBounce; uniform float uSat; uniform float uStage2; uniform vec3 uMidCol; uniform vec3 uRimCol; uniform float uRimK; uniform float uStage3;
varying vec3 vWP3; varying vec3 vWN3;
float hash3( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise3( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash3( i ), hash3( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash3( i + vec2( 0.0, 1.0 ) ), hash3( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }`;

/** Lambert (or Phong: its specular term is kept, masked by the shadow) -> two-tone. Call once per material. */
export function twoTone<T extends THREE.MeshLambertMaterial | THREE.MeshPhongMaterial>(m: T, liftK = 1): T {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TONE);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP3; varying vec3 vWN3;")
      .replace("#include <defaultnormal_vertex>", "#include <defaultnormal_vertex>\n\tvWN3 = normalize( mat3( modelMatrix ) * objectNormal );")
      .replace("#include <project_vertex>", `#include <project_vertex>
	{ vec4 wp3 = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		wp3 = instanceMatrix * wp3;
	#endif
	vWP3 = ( modelMatrix * wp3 ).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", DECL + `\n#define LIFT_K ${liftK.toFixed(3)}`)
      .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" + TWO_TONE);
  };
  m.customProgramCacheKey = () => "twoTone8stage3aa_" + liftK.toFixed(3);
  return m;
}

// ---------------- tone-map inversion ----------------
// The composer ends in PBR-Neutral tone mapping, so a colour written to the scene buffer is NOT what lands on screen
// (toe: -0.04 linear offset, shoulder above 0.76). Self-lit things whose on-screen colour is a measured target (sky,
// fog, river) are written as untone(target): the linear value that the Neutral curve maps onto the target.
const neutral = (c: number[]) => {
  const x = Math.min(c[0], c[1], c[2]), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  const v = c.map((k) => k - off), peak = Math.max(v[0], v[1], v[2]), S = 0.76;
  if (peak < S) return v;
  const d = 1 - S, np = 1 - (d * d) / (peak + d - S), g = 1 - 1 / (0.15 * (peak - np) + 1);
  return v.map((k) => (k * np) / peak * (1 - g) + np * g);
};
/** linear input that the Neutral tone map turns into the given on-screen colour (hex or THREE.Color, sRGB target) */
export const untone = (target: THREE.ColorRepresentation, out = new THREE.Color()) => {
  const t = new THREE.Color(target); // linear working space
  const tt = [t.r, t.g, t.b].map((k) => Math.min(k, 0.985));
  let c = tt.slice();
  for (let i = 0; i < 60; i++) { const y = neutral(c); c = c.map((k, j) => Math.max(0, k + (tt[j] - y[j]))); }
  return out.setRGB(c[0], c[1], c[2]);
};

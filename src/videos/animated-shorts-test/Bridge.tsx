// "The Bridge That Fell for a Song": our original 67 s short in the flat-characters-in-a-3D-toon-world style.
// One three.js world (world.ts) posed per frame from the story timeline (story.ts). Post chain (look-match pass):
//   InkPass (world ink lines, own pass) -> lens blur pre + main (thin-lens DOF per shot from dofAt) ->
//   [bloom (emissive only) + NEUTRAL tone mapping + colour grade] (one merged EffectPass), MSAA 4.
// Ink runs before the DOF so lines blur with what they belong to; bloom after the DOF so glows defocus with their
// source; the grade is display-referred, so it comes after tone mapping. Every pixel-sized parameter is specified at
// 1080x1920 and scaled with the output size, so stills at --scale 0.5 and the 1440x2560 final match.
// Place changes crossfade by stacking a second canvas for the fade frames; the hook ends on a 4-frame white flash.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { World, loadKit } from "./world";
import { InkPass, noInkFallback } from "./ink";
import { LensBlur, GrainEffect } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { Kit } from "./build";
import { TONE } from "./shade";
import { Pool, Actor, Fx as FxCard } from "./cast";
import { drawArka, drawBeamCard, drawBohong, drawMecha, ArkaPose } from "./arka";
import { fxContact } from "./toon";
import { AtmosphereEffect, AtmosphereToggles, ATMOSPHERE_DEFAULTS } from "./atmosphere";
import { NOINK } from "./ink";
import { TOTAL, FLASH_AT, SHOTS, layersAt, dofAt } from "./story";

export const BRIDGE_FRAMES = TOTAL;

/** A/B switches for test stills only (Remotion inputProps `{ post: { ink: false, ... } }`); everything is on by default. */
type PostToggles = { enabled: boolean; multisampling: number; ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
// The @react-three/postprocessing wrapper renders blank under Remotion (it builds its composer in
// useEffect + state, after the frame is captured). The imperative postprocessing composer below is
// built synchronously in useMemo and renders in useFrame priority 1, which Remotion captures correctly.
const toggles = (): PostToggles => ({ enabled: true, multisampling: 4, ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false, ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}) });

/**
 * Reversible fast-preview switches. Defaults preserve the final look exactly.
 * Preview example (540x960 output when combined with Remotion --scale=0.5):
 *   --props='{"post":{"enabled":false},"preview":{"enabled":true}}'
 * That uses dpr 0.35, basic shadows with a 1024px shadow map, and antialias off.
 * Explicit fields can override those preview defaults, e.g. shadows:false for the fastest draft.
 */
type PreviewToggles = { enabled: boolean; dpr: number; shadows: boolean | "basic" | "soft"; shadowMapSize: number; antialias: boolean };
/** Stage-2 lighting (three-tone terminator band, coloured shadows, rim light, PCFSoft shadows).
 *  On by default; A/B against stage 1 with inputProps `{ lighting: { stage2: false } }`. */
const stage2On = (): boolean => (getInputProps() as { lighting?: { stage2?: boolean } }).lighting?.stage2 !== false;
/** Stage-3 texture/props detail (procedural surface grain/moss, planters, quay planting, awnings, flower boxes).
 *  On by default; A/B against stage 2 with inputProps `{ detail: { stage3: false } }`. */
const stage3On = (): boolean => (getInputProps() as { detail?: { stage3?: boolean } }).detail?.stage3 !== false;
/** Stage-4 Arka character test: OFF by default in the bridge story; the ArkaStage4 composition turns it
 *  on via defaultProps, and `{ character: { stage4: false } }` returns exactly to the stage-3 scene. */
const stage4On = (): boolean => (getInputProps() as { character?: { stage4?: boolean } }).character?.stage4 === true;
/** Stage-5 camera/motion test: OFF by default; the ArkaStage5 composition turns it on via
 *  defaultProps (with character.stage4). `{ motion: { stage5: false } }` returns exactly to stage 4. */
const stage5On = (): boolean => (getInputProps() as { motion?: { stage5?: boolean } }).motion?.stage5 === true;
/** Stage-8 master: single continuous 450 f timeline (no loop reset), continuity rule enforced.
 *  OFF by default; ArkaStage8 turns it on. `{ master: { stage8: false } }` = exactly stage 7 beat. */
const stage8On = (): boolean => (getInputProps() as { master?: { stage8?: boolean } }).master?.stage8 === true;
/** Stage-6 selective atmosphere: OFF by default; ArkaStage6 turns it on via defaultProps
 *  (with character.stage4 + motion.stage5). `{ atmosphere: { stage6: false } }` = exactly stage 5.
 *  Individual dials (ao/rays/vignette/haze/grain/particles, 0..1) override the accepted defaults
 *  for one-effect A/B tests. Cloud render props MUST include all three stage switches, e.g.
 *  {"character":{"stage4":true},"motion":{"stage5":true},"atmosphere":{"stage6":true}} */
const atmosphere = (): AtmosphereToggles => {
  const a = (getInputProps() as { atmosphere?: Partial<AtmosphereToggles> }).atmosphere ?? {};
  return { ...ATMOSPHERE_DEFAULTS, ...a };
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (v: number) => 1 - (1 - clamp01(v)) ** 3;
/** Arka pose test timeline (150 f @30fps): stand -> run -> jump & catch beam -> BOHONG alert -> mecha silhouette.
 *  Background stays frozen on the stage-3 frame-200 framing so the character is what changes. */
const arkaAt = (f: number): { pose: ArkaPose; x: number; y: number; phase: number; blink: number; beamTilt: number; bohong: number; mecha: number; glow: number } => {
  const blink = (f >= 14 && f < 18) || (f >= 98 && f < 100) ? 1 : 0;
  if (f < 30) return { pose: "stand", x: 9.3, y: 6, phase: 0, blink, beamTilt: 0, bohong: 0, mecha: 0, glow: 0 };
  if (f < 60) { const u = (f - 30) / 30; return { pose: "run", x: 9.3 - 0.9 * u, y: 6, phase: ((f - 30) / 30) * 2.4, blink: 0, beamTilt: 0, bohong: 0, mecha: 0, glow: 0 }; }
  if (f < 90) {
    const u = (f - 60) / 30, jump = Math.sin(Math.PI * clamp01(u * 1.15)) * 1.5;
    return { pose: "catch", x: 8.4 - 0.2 * u, y: 6 + jump, phase: 0, blink: 0, beamTilt: 0.1 * Math.sin(u * 9) * (1 - u), bohong: 0, mecha: 0, glow: 0 };
  }
  if (f < 120) {
    const pop = easeOut((f - 94) / 6), pulse = 1 + 0.05 * Math.sin((f - 94) / 3);
    return { pose: "alert", x: 8.2, y: 6, phase: 0, blink, beamTilt: 0, bohong: f < 94 ? 0 : pop * pulse, mecha: 0, glow: 0 };
  }
  const u = (f - 120) / 30;
  return { pose: "watch", x: 8.2, y: 6, phase: 0, blink: f >= 132 && f < 136 ? 1 : 0, beamTilt: 0,
    bohong: Math.max(0, 1 - u * 2.2), mecha: easeOut(u * 1.6), glow: 0.55 + 0.45 * Math.sin(f / 4) };
};
/** ---- Stage 5: cinematic camera + motion timing (same 150 f beats, better easing) ----
 *  Beats: stand (slow orbit/dolly) -> anticipation crouch -> run (camera tracks) -> deeper crouch ->
 *  jump & catch (hang at apex, damped beam, camera tilts up) -> landing impact hold -> BOHONG whip
 *  push-in -> slow pull-back/orbit reveal of the mecha silhouette. All moves are small enough to keep
 *  Arka inside the TikTok safe zone and avoid motion sickness (max fov swing 34-42, roll <= 0.035). */
const smoother = (v: number) => { const x = clamp01(v); return x * x * x * (x * (6 * x - 15) + 10); };
const easeInOut = (v: number) => { const x = clamp01(v); return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2; };
const easeOutBack = (v: number) => { const x = clamp01(v), c = 1.70158; return 1 + (c + 1) * ((x - 1) ** 3) + c * ((x - 1) ** 2); };
const seg = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
type BeamState = { v: number; x: number; y: number; tilt: number };
type ArkaState = ReturnType<typeof arkaAt> & { squash: number; stretch: number; beam: BeamState };
const NO_BEAM: BeamState = { v: 0, x: 8.2, y: 12, tilt: 0 };
const arkaAt5 = (f: number): ArkaState => {
  const blink = (f >= 14 && f < 18) || (f >= 98 && f < 100) ? 1 : 0;
  // stand: breathing idle (tiny bob), anticipation crouch 24-30
  if (f < 30) {
    const crouch = smoother(seg(f, 24, 30));
    return { pose: f < 24 ? "stand" : "alert", x: 9.3, y: 6 + 0.02 * Math.sin(f / 5) - 0.06 * crouch,
      phase: 0, blink, beamTilt: 0, bohong: 0, mecha: 0, glow: 0, squash: 1 - 0.07 * crouch, stretch: 1 + 0.04 * crouch, beam: NO_BEAM };
  }
  // run: ease-in launch, steady middle, ease-out into the stop; stride phase follows distance
  if (f < 58) {
    const u = seg(f, 30, 58), dist = easeInOut(Math.min(1, u * 1.08));
    return { pose: "run", x: 9.3 - 0.9 * dist, y: 6, phase: dist * 2.4, blink: 0, beamTilt: 0,
      bohong: 0, mecha: 0, glow: 0, squash: 1, stretch: 1, beam: NO_BEAM };
  }
  // anticipation: deeper crouch 58-64, then jump with hang time at the apex, catch, fall, impact hold
  if (f < 96) {
    if (f < 64) {
      const crouch = smoother(seg(f, 58, 64));
      return { pose: "alert", x: 8.4, y: 6 - 0.09 * crouch, phase: 0, blink: 0, beamTilt: 0,
        bohong: 0, mecha: 0, glow: 0, squash: 1 - 0.1 * crouch, stretch: 1 + 0.06 * crouch, beam: NO_BEAM };
    }
    if (f < 88) {
      const u = seg(f, 64, 88);
      // parabola reshaped for hang time: fast rise, slow apex, fast fall
      const jump = Math.sin(Math.PI * (0.5 - 0.5 * Math.cos(Math.PI * clamp01(u)))) * 1.5;
      const stretch = 1 + 0.06 * Math.sin(Math.PI * clamp01(u * 1.6)) * (u < 0.5 ? 1 : 0.4);
      return { pose: "catch", x: 8.4 - 0.2 * smoother(u), y: 6 + jump, phase: 0, blink: 0,
        beamTilt: 0.12 * Math.sin(u * 10) * Math.exp(-3 * u), bohong: 0, mecha: 0, glow: 0,
        squash: 2 - stretch, stretch, beam: NO_BEAM };
    }
    // landing impact hold 88-96: squash then recover with a small overshoot
    const u = seg(f, 88, 96), squash = 1 - 0.09 * Math.sin(Math.PI * Math.min(1, u * 1.4)) + 0.02 * Math.sin(u * 9) * (1 - u);
    return { pose: "catch", x: 8.2, y: 6 - 0.05 * (1 - squash) * 4, phase: 0, blink: 0,
      beamTilt: 0.03 * Math.sin(u * 8) * (1 - u), bohong: 0, mecha: 0, glow: 0, squash, stretch: 2 - squash, beam: NO_BEAM };
  }
  // BOHONG: stamp pops with overshoot at 100, whip push-in handled by camera
  if (f < 120) {
    const pop = f < 100 ? 0 : easeOutBack(seg(f, 100, 108)), pulse = 1 + 0.04 * Math.sin((f - 100) / 3);
    return { pose: "alert", x: 8.2, y: 6, phase: 0, blink, beamTilt: 0,
      bohong: pop * pulse, mecha: 0, glow: 0, squash: 1, stretch: 1, beam: NO_BEAM };
  }
  // mecha reveal: slow slide-in, eye glow breathes, BOHONG fades
  const u = seg(f, 120, 150);
  return { pose: "watch", x: 8.2, y: 6, phase: 0, blink: f >= 132 && f < 136 ? 1 : 0, beamTilt: 0,
    bohong: Math.max(0, 1 - u * 2.4), mecha: smoother(seg(f, 120, 142)),
    glow: 0.55 + 0.45 * Math.sin(f / 4), squash: 1, stretch: 1, beam: NO_BEAM };
};

/** ---- Stage 8 master timeline: ONE continuous 450 f arc, continuity rule enforced ----
 *  Arka runs in from the screen-left edge (0-40) -> stands (40-105) -> runs to the catch
 *  point (105-140) while the steel beam is SEEN falling from above (125-165) -> jump &
 *  catch (150-185) -> landing hold (185-215) -> beam lowered to the ground and left there
 *  (215-245) -> BOHONG label pops (255, the only sudden appearance allowed) -> mecha slides
 *  out from behind the right tower (345-405) and stays. Nothing pops in or out. */
const arkaAt8 = (f: number): ArkaState => {
  const blink = (f >= 62 && f < 66) || (f >= 250 && f < 252) ? 1 : 0;
  const base = { phase: 0, blink, beamTilt: 0, bohong: 0, mecha: 0, glow: 0, squash: 1, stretch: 1, beam: NO_BEAM };
  // beam path: falls from above the frame, meets his hands, lowered, rests on the quay
  const beamAt = (arkaY: number): BeamState => {
    if (f < 125) return NO_BEAM;
    if (f < 165) { const u = seg(f, 125, 165); return { v: 1, x: 8.2, y: 12.6 - 3.4 * u * u, tilt: 0.1 * (1 - u) }; }
    if (f < 215) return { v: 1, x: 8.2, y: arkaY + 2.2, tilt: 0.05 * Math.sin((f - 165) / 4) * Math.exp(-(f - 165) / 25) };
    if (f < 245) { const u = smoother(seg(f, 215, 245)); return { v: 1, x: 8.2 - 0.5 * u, y: 8.2 - 1.95 * u, tilt: 0.03 * u }; }
    return { v: 1, x: 7.7, y: 6.25, tilt: 0.03 }; // fix1: beam sole on quay
  };
  if (f < 40) { const u = easeInOut(seg(f, 0, 40)); return { ...base, pose: "run", x: 11.2 - 1.9 * u, y: 6, phase: u * 7 }; }
  if (f < 105) { const crouch = smoother(seg(f, 98, 105));
    return { ...base, pose: f < 98 ? "stand" : "alert", x: 9.3, y: 6 + 0.02 * Math.sin(f / 5) - 0.06 * crouch,
      squash: 1 - 0.07 * crouch, stretch: 1 + 0.04 * crouch }; }
  if (f < 140) { const u = seg(f, 105, 140), dist = easeInOut(Math.min(1, u * 1.08));
    return { ...base, pose: "run", x: 9.3 - 0.9 * dist, y: 6, phase: dist * 2.4, beam: beamAt(6) }; }
  if (f < 150) { const crouch = smoother(seg(f, 140, 150));
    return { ...base, pose: "alert", x: 8.4, y: 6 - 0.09 * crouch, squash: 1 - 0.1 * crouch, stretch: 1 + 0.06 * crouch, beam: beamAt(6) }; }
  if (f < 185) { const u = seg(f, 150, 185);
    const jump = Math.sin(Math.PI * (0.5 - 0.5 * Math.cos(Math.PI * clamp01(u)))) * 1.5;
    const stretch = 1 + 0.06 * Math.sin(Math.PI * clamp01(u * 1.6)) * (u < 0.5 ? 1 : 0.4);
    return { ...base, pose: "catch", x: 8.4 - 0.2 * smoother(u), y: 6 + jump, squash: 2 - stretch, stretch, beam: beamAt(6 + jump) }; }
  if (f < 215) { const u = seg(f, 185, 215), squash = 1 - 0.09 * Math.sin(Math.PI * Math.min(1, u * 1.4)) + 0.02 * Math.sin(u * 9) * (1 - u);
    return { ...base, pose: "catch", x: 8.2, y: 6 - 0.05 * (1 - squash) * 4, squash, stretch: 2 - squash, beam: beamAt(6) }; }
  if (f < 245) return { ...base, pose: "catch", x: 8.2, y: 6, beam: beamAt(6) };
  if (f < 345) { const pop = f < 255 ? 0 : easeOutBack(seg(f, 255, 263)), pulse = 1 + 0.04 * Math.sin((f - 255) / 3);
    const fade = f < 320 ? 1 : Math.max(0, 1 - seg(f, 320, 345));
    return { ...base, pose: "alert", x: 8.2, y: 6, bohong: pop * pulse * fade, beam: beamAt(6) }; }
  const u = seg(f, 345, 450);
  return { ...base, pose: "watch", x: 8.2, y: 6, blink: f >= 392 && f < 396 ? 1 : 0,
    mecha: smoother(seg(f, 345, 405)), glow: 0.55 + 0.45 * Math.sin(f / 4), beam: beamAt(6) };
};
const camKeys8: { f: number; dolly: number; orbit: number; panX: number; panY: number; fov: number; roll: number }[] = [
  { f: 0,   dolly: 0.00, orbit: 0.50,  panX: 0.30,  panY: 0.00, fov: 41,   roll: 0 },
  { f: 40,  dolly: 0.50, orbit: -0.10, panX: 0.00,  panY: 0.00, fov: 40,   roll: 0.008 },
  { f: 105, dolly: 0.66, orbit: -0.20, panX: -0.08, panY: 0.06, fov: 39.5, roll: 0.01 },
  { f: 140, dolly: 0.88, orbit: -0.77, panX: -0.39, panY: 0.25, fov: 38.5, roll: -0.015 },
  { f: 165, dolly: 1.21, orbit: -0.94, panX: -0.44, panY: 0.55, fov: 37.5, roll: 0.02 },
  { f: 195, dolly: 1.10, orbit: -0.94, panX: -0.44, panY: 0.22, fov: 38,   roll: 0.01 },
  { f: 245, dolly: 1.10, orbit: -0.88, panX: -0.41, panY: 0.17, fov: 38,   roll: 0.008 },
  { f: 262, dolly: 1.32, orbit: -0.80, panX: -0.37, panY: 0.30, fov: 37,   roll: -0.03 },
  { f: 345, dolly: 1.15, orbit: -0.60, panX: -0.25, panY: 0.30, fov: 38.5, roll: -0.015 },
  { f: 450, dolly: 0.33, orbit: 0.39,  panX: 0.22,  panY: 0.39, fov: 42,   roll: 0.015 },
];
const camAt8 = (f: number) => {
  let a = camKeys8[0], b = camKeys8[camKeys8.length - 1];
  for (let i = 0; i < camKeys8.length - 1; i++) {
    if (f >= camKeys8[i].f && f <= camKeys8[i + 1].f) { a = camKeys8[i]; b = camKeys8[i + 1]; break; }
  }
  const u = seg(f, a.f, b.f), k = a.f === 245 ? easeOut(u) : smoother(u);
  const mixN = (x: number, y: number) => x + (y - x) * k;
  return { dolly: mixN(a.dolly, b.dolly), orbit: mixN(a.orbit, b.orbit), panX: mixN(a.panX, b.panX),
    panY: mixN(a.panY, b.panY), fov: mixN(a.fov, b.fov), roll: mixN(a.roll, b.roll) };
};
/** Stage-5 camera: offsets applied on top of the frozen stage-3 framing, in camera-local space.
 *  dolly = metres toward the look point, panX/panY = look-target shift (right/up), orbit = lateral
 *  camera slide (right), fov/roll absolute-ish deltas. Keyframed per beat with smootherstep blends. */
const camKeys5: { f: number; dolly: number; orbit: number; panX: number; panY: number; fov: number; roll: number }[] = [
  { f: 0,   dolly: 0.00,    orbit: 0.50,  panX: 0.11,  panY: 0.00,    fov: 41, roll: 0 },
  { f: 24,  dolly: 0.66,  orbit: -0.11, panX: -0.06, panY: 0.06,  fov: 39.5, roll: 0.012 },
  { f: 30,  dolly: 0.50,  orbit: -0.17, panX: -0.06, panY: -0.06, fov: 40, roll: 0.01 },
  { f: 58,  dolly: 0.88,  orbit: -0.77, panX: -0.39, panY: 0.19,  fov: 38.5, roll: -0.015 },
  { f: 64,  dolly: 0.77,  orbit: -0.83, panX: -0.39, panY: -0.11, fov: 39, roll: -0.01 },
  { f: 76,  dolly: 1.21,  orbit: -0.94, panX: -0.44, panY: 0.55,  fov: 37.5, roll: 0.02 },
  { f: 88,  dolly: 1.10,  orbit: -0.94, panX: -0.44, panY: 0.22,  fov: 38, roll: 0.01 },
  { f: 96,  dolly: 1.10,  orbit: -0.88, panX: -0.41, panY: 0.17, fov: 38, roll: 0.008 },
  { f: 100, dolly: 1.10,  orbit: -0.88, panX: -0.41, panY: 0.17, fov: 38, roll: 0.008 },
  { f: 106, dolly: 1.32,  orbit: -0.80, panX: -0.37, panY: 0.30,  fov: 37, roll: -0.03 },
  { f: 120, dolly: 1.29, orbit: -0.74, panX: -0.36, panY: 0.28, fov: 37.5, roll: -0.025 },
  { f: 150, dolly: 0.33,  orbit: 0.39,  panX: 0.22,  panY: 0.39,  fov: 42, roll: 0.015 },
];
const camAt5 = (f: number) => {
  let a = camKeys5[0], b = camKeys5[camKeys5.length - 1];
  for (let i = 0; i < camKeys5.length - 1; i++) {
    if (f >= camKeys5[i].f && f <= camKeys5[i + 1].f) { a = camKeys5[i]; b = camKeys5[i + 1]; break; }
  }
  // whip push-in 100-106 uses a sharper ease; everything else smootherstep
  const u = seg(f, a.f, b.f), k = a.f === 100 ? easeOut(u) : smoother(u);
  const mixN = (x: number, y: number) => x + (y - x) * k;
  return { dolly: mixN(a.dolly, b.dolly), orbit: mixN(a.orbit, b.orbit), panX: mixN(a.panX, b.panX),
    panY: mixN(a.panY, b.panY), fov: mixN(a.fov, b.fov), roll: mixN(a.roll, b.roll) };
};
const previewToggles = (): PreviewToggles => {
  const p = (getInputProps() as { preview?: Partial<PreviewToggles> }).preview ?? {};
  if (p.enabled) return { dpr: 0.35, shadows: "basic", shadowMapSize: 1024, antialias: false, ...p, enabled: true };
  return { dpr: 1, shadows: true, shadowMapSize: 4096, antialias: false, ...p, enabled: false };
};

/** Bloom for emissive sources only (depth.md 6.4). Its MIP chain always starts at 540x960 (half of 1080x1920),
 *  whatever the output size, so the glow keeps the same size relative to the frame (e-fold ~30 px at 1080p,
 *  ~1.5 % of the frame height) at 540, 1080 and 1440 widths. ADD blend: HDR-safe (SCREEN darkens values > 1). */
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("bridge kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

type Fx = { ink: InkPass; lens: LensBlur; bloom: BloomEffect; tone: ToneMappingEffect; grade: GradeEffect; grain: GrainEffect; atm: AtmosphereEffect };

/** Imperative equivalent of the template's R3F <EffectComposer> chain, in the same order:
 *  RenderPass -> InkPass -> lens pre -> lens main -> [bloom + neutral tone mapping + grade (+grain)].
 *  Convolution lens effects each get their own EffectPass, exactly as the wrapper's merge logic did. */
const PostChain: React.FC<{ fx: Fx; on: PostToggles; atm: AtmosphereToggles }> = ({ fx, on, atm }) => {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl, { multisampling: on.multisampling });
    c.addPass(new RenderPass(scene, camera));
    if (on.ink) c.addPass(fx.ink);
    if (on.lens && on.pre) c.addPass(new EffectPass(camera, fx.lens.pre));
    if (on.lens) c.addPass(new EffectPass(camera, fx.lens.main));
    const tail = [
      ...(on.bloom ? [fx.bloom] : []),
      fx.tone,
      ...(on.grade ? [fx.grade] : []),
    ];
    c.addPass(new EffectPass(camera, ...tail));
    if (atm.stage6) c.addPass(new EffectPass(camera, fx.atm)); // convolution: own pass, after grade
    if (on.grain || (atm.stage6 && atm.grain > 0)) c.addPass(new EffectPass(camera, fx.grain));
    return c;
  }, [gl, scene, camera, fx, on, atm]);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame((_, delta) => {
    composer.setSize(size.width, size.height);
    composer.render(delta);
  }, 1);
  return null;
};

/** Stage-6 dust: 90 soft motes seeded deterministically, drifting on sine paths around the quay. */
const DUST_N = 90;
const dustSeed = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const makeDust = (): THREE.Points => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DUST_N * 3), 3));
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,250,235,1)"); grad.addColorStop(0.5, "rgba(255,244,214,0.45)"); grad.addColorStop(1, "rgba(255,244,214,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const mat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 0.16, transparent: true, opacity: 0.35,
    depthWrite: false, sizeAttenuation: true, color: new THREE.Color(1.15, 1.05, 0.88) });
  const pts = new THREE.Points(geo, mat);
  pts.layers.set(NOINK); pts.frustumCulled = false; pts.renderOrder = 2; pts.visible = false;
  return pts;
};
const updateDust = (pts: THREE.Points, f: number, amount: number) => {
  const pos = pts.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < DUST_N; i++) {
    const bx = -3 + dustSeed(i, 1) * 20, by = 6.4 + dustSeed(i, 2) * 5.5, bz = -35 + dustSeed(i, 3) * 11;
    const sp = 0.5 + dustSeed(i, 4);
    pos.setXYZ(i,
      bx + Math.sin(f * 0.008 * sp + i) * 0.9 - (f * 0.004 * sp) % 3,
      by + Math.sin(f * 0.011 * sp + i * 2.1) * 0.45,
      bz + Math.cos(f * 0.006 * sp + i * 1.3) * 0.7);
  }
  pos.needsUpdate = true;
  (pts.material as THREE.PointsMaterial).opacity = 0.38 * amount;
};
const Inner: React.FC<{ id: number; kit: Kit; preview: PreviewToggles }> = ({ id, kit, preview }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const s3 = stage3On();
  const world = useMemo(() => {
    const w = new World(kit, s3);
    if (preview.enabled && preview.shadows) {
      w.root.traverse((o) => {
        if (o instanceof THREE.DirectionalLight && o.castShadow) {
          o.shadow.mapSize.set(preview.shadowMapSize, preview.shadowMapSize);
          o.shadow.map?.dispose();
          o.shadow.map = null;
        }
      });
    }
    return w;
  }, [kit, s3, preview.enabled, preview.shadows, preview.shadowMapSize]);
  const target = useMemo(() => new THREE.Vector3(), []);
  TONE.uStage2.value = stage2On() ? 1 : 0;
  TONE.uStage3.value = s3 ? 1 : 0;
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }), // film grain: post.grain, or stage-6 atmosphere.grain dial (scaled below)
    atm: new AtmosphereEffect(),
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const atm = useMemo(atmosphere, []);
  fx.atm.ao = atm.ao; fx.atm.rays = atm.rays; fx.atm.vignette = atm.vignette; fx.atm.haze = atm.haze; fx.atm.timeF = f;
  if (atm.stage6 && atm.grain > 0 && !on.grain) fx.grain.amount = 0.025 * atm.grain;
  const post = on.enabled ? <PostChain fx={fx} on={on} atm={atm} /> : null;
  const cam = camera as THREE.PerspectiveCamera;
  const s4 = stage4On();
  const s8 = s4 && stage8On();
  const s5 = s4 && (stage5On() || s8);
  const s6 = s5 && atm.stage6;
  const wf = s4 ? 200 : f; // stage-4 test: frozen stage-3 framing, Arka is what moves
  target.copy(world.update(s4 ? 2 : id, wf, cam, scene));
  if (s5) {
    // stage-5 camera move on top of the frozen framing, in camera-local space
    const k = s8 ? camAt8(f) : camAt5(f);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const fwdv = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    // tiny decaying shake on landing impact (88-94) and BOHONG stamp (100-104)
    const shake = s8
      ? (f >= 185 && f < 191 ? 0.05 * (1 - (f - 185) / 6) : 0) + (f >= 255 && f < 259 ? 0.04 * (1 - (f - 255) / 4) : 0)
      : (f >= 88 && f < 94 ? 0.05 * (1 - (f - 88) / 6) : 0) + (f >= 100 && f < 104 ? 0.04 * (1 - (f - 100) / 4) : 0);
    const shX = shake * Math.sin(f * 2.7), shY = shake * Math.cos(f * 3.4);
    cam.position.addScaledVector(fwdv, k.dolly).addScaledVector(right, k.orbit + shX).addScaledVector(up, shY);
    target.addScaledVector(right, k.panX).addScaledVector(up, k.panY);
    cam.up.set(0, 1, 0); cam.lookAt(target); cam.rotateZ(k.roll);
    cam.fov = k.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  noInkFallback(world.root);
  // ---- stage-4 Arka overlay (character cards on the NOINK layer, same pool as the cast) ----
  const s4kit = useMemo(() => ({
    pool: new Pool(),
    arka: new Actor(world.root),
    bohong: new FxCard(world.root),
    beam: new FxCard(world.root),
    mecha: new FxCard(world.root),
    blob: new FxCard(world.root),
    dust: makeDust(),
  }), [world]);
  if (s4) {
    const a: ArkaState = s8 ? arkaAt8(f) : s5 ? arkaAt5(f) : { ...arkaAt(f), squash: f >= 86 && f < 92 ? 0.95 : 1, stretch: 1, beam: NO_BEAM };
    const q = (v: number) => Math.round(v * 60) / 60;
    s4kit.arka.r = s4kit.pool.req(`arka|${a.pose}|${q(a.phase)}|${a.blink}|${q(a.beamTilt)}`, 1080, 1800, 1.8,
      (p) => drawArka(p, a.pose, a.phase, a.blink, a.beamTilt, s8));
    s4kit.arka.mesh.visible = true;
    s4kit.arka.mesh.position.set(a.x, a.y, -30.8);
    s4kit.arka.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z + 30.8), 0);
    s4kit.arka.mesh.scale.set(1.55 * a.stretch, 1.55 * a.squash, 1.55); // card yaw flips side view; mirror so he runs screen-right // screen-right is -x here
    s4kit.blob.r = s4kit.pool.req("blob|contact|arka", 128, 128, 1, (p) => fxContact(p, "#3a4066"));
    s4kit.blob.mesh.visible = true;
    s4kit.blob.mesh.position.set(a.x, 6.03, -30.8);
    s4kit.blob.mesh.rotation.set(-Math.PI / 2, 0, 0);
    const bs = a.pose === "run" ? 2.1 : a.pose === "catch" ? 0.9 : 1.35; // fix1 contact shadow
    s4kit.blob.mesh.scale.set(bs, bs * 0.75, 1);
    s4kit.beam.mesh.visible = s8 && a.beam.v > 0.02;
    if (s4kit.beam.mesh.visible) {
      const tq = Math.round(a.beam.tilt * 60) / 60;
      s4kit.beam.r = s4kit.pool.req(`beam|${tq}`, 640, 160, 1, (p) => drawBeamCard(p, tq));
      s4kit.beam.use(false);
      s4kit.beam.mesh.position.set(a.beam.x, a.beam.y, -30.7);
      s4kit.beam.mesh.quaternion.copy(cam.quaternion);
      s4kit.beam.mesh.scale.set(2.9, 0.72, 1);
    }
    s4kit.bohong.mesh.visible = a.bohong > 0.02;
    if (s4kit.bohong.mesh.visible) {
      s4kit.bohong.r = s4kit.pool.req("bohong", 640, 300, 1, drawBohong);
      s4kit.bohong.use(false);
      // stage-5 push-in framing; stage-6 shifts the stamp left/down and shrinks it a touch more
      // so the final G clears the banner pole during the whip push-in
      s4kit.bohong.mesh.position.set(s6 ? a.x - 0.15 : s5 ? a.x - 0.9 : a.x - 1.7, a.y + 3.15, -30.6) // fix1: label hugs the head; // screen-left is +x here
      s4kit.bohong.mesh.quaternion.copy(cam.quaternion);
      const bs5 = s6 ? 0.8 : s5 ? 0.88 : 1;
      s4kit.bohong.mesh.scale.set(2.3 * bs5 * a.bohong, 1.08 * bs5 * a.bohong, 1);
    }
    s4kit.mecha.mesh.visible = a.mecha > 0.02;
    if (s4kit.mecha.mesh.visible) {
      const gq = Math.round(a.glow * 12) / 12;
      s4kit.mecha.r = s4kit.pool.req(`mecha|${gq}`, 700, 900, 1, (p) => drawMecha(p, gq));
      s4kit.mecha.use(false);
      // slides in from behind the right tower, cropped by the frame edge, eye glowing
      s4kit.mecha.mesh.position.set(0.8 + 3.0 * a.mecha, 8.88, -22); // fix1: full-body mecha feet on quay y=6
      s4kit.mecha.mesh.quaternion.copy(cam.quaternion);
      s4kit.mecha.mesh.scale.set(4.7, 6.0, 1);
    }
    // stage-6 drifting dust/leaves in the quay air (deterministic per frame, NOINK, never over faces:
    // kept low-density and translucent, biased to the sides of the frame)
    s4kit.dust.visible = s6 && atm.particles > 0.01;
    if (s4kit.dust.visible) updateDust(s4kit.dust, f, atm.particles);
    s4kit.pool.flush();
    s4kit.arka.bind(); s4kit.blob.bind(); s4kit.beam.bind(); s4kit.bohong.bind(); s4kit.mecha.bind();
  } else {
    s4kit.arka.mesh.visible = false; s4kit.bohong.mesh.visible = false; s4kit.beam.mesh.visible = false;
    s4kit.mecha.mesh.visible = false; s4kit.blob.mesh.visible = false; s4kit.dust.visible = false;
  }
  // thin-lens focus: distance along the view axis to the shot's focus point (default: the camera's look target)
  const d = dofAt(wf);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f)); else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  gradeFor(fx.grade, SHOTS[id - 1].light);
  fx.grain.seed = f; // deterministic per frame
  return (
    <>
      <primitive object={world.root} dispose={null} />
      <primitive object={s4kit.dust} dispose={null} />
      {post}
    </>
  );
};

/** test stills only: inputProps `{ post: { dpr: 0.5 } }` forces the WebGL buffer size (R3F clamps dpr to >= 1 by default) */
const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const ShotView: React.FC<{ id: number; kit: Kit; alpha: number }> = ({ id, kit, alpha }) => {
  const preview = previewToggles();
  const dpr = preview.enabled ? preview.dpr : dprOverride();
  return (
    <AbsoluteFill style={{ opacity: alpha }}>
      <ThreeCanvas width={1080} height={1920} {...(dpr ? { dpr } : {})} shadows={preview.enabled ? preview.shadows : stage2On() ? "soft" : true}
        gl={{ antialias: preview.enabled ? preview.antialias : false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 40, near: 0.2, far: 1500 }}>
        <Inner id={id} kit={kit} preview={preview} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

export const BridgeShort: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  if (!kit) return null;
  // stage-7 fix: the template hook flash (f130) lands mid-mecha-reveal in the Arka tests; suppress there
  const flash = !stage4On() && f >= FLASH_AT && f < FLASH_AT + 4 ? [1, 0.75, 0.45, 0.2][f - FLASH_AT] : 0;
  return (
    <AbsoluteFill style={{ background: "#cfe3f2" }}>
      {(stage8On() ? [{ id: 2, alpha: 1 }] : layersAt(f)).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}
    </AbsoluteFill>
  );
};

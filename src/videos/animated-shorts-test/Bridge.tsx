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
import { drawArka, drawBohong, drawMecha, ArkaPose } from "./arka";
import { fxContact } from "./toon";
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

type Fx = { ink: InkPass; lens: LensBlur; bloom: BloomEffect; tone: ToneMappingEffect; grade: GradeEffect; grain: GrainEffect };

/** Imperative equivalent of the template's R3F <EffectComposer> chain, in the same order:
 *  RenderPass -> InkPass -> lens pre -> lens main -> [bloom + neutral tone mapping + grade (+grain)].
 *  Convolution lens effects each get their own EffectPass, exactly as the wrapper's merge logic did. */
const PostChain: React.FC<{ fx: Fx; on: PostToggles }> = ({ fx, on }) => {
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
      ...(on.grain ? [fx.grain] : []),
    ];
    c.addPass(new EffectPass(camera, ...tail));
    return c;
  }, [gl, scene, camera, fx, on]);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame((_, delta) => {
    composer.setSize(size.width, size.height);
    composer.render(delta);
  }, 1);
  return null;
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
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }), // film grain, OFF by default (inputProps post.grain): the reference measures no grain and it quadruples the file size
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const post = on.enabled ? <PostChain fx={fx} on={on} /> : null;
  const cam = camera as THREE.PerspectiveCamera;
  const s4 = stage4On();
  const wf = s4 ? 200 : f; // stage-4 test: frozen stage-3 framing, Arka is what moves
  target.copy(world.update(s4 ? 2 : id, wf, cam, scene));
  noInkFallback(world.root);
  // ---- stage-4 Arka overlay (character cards on the NOINK layer, same pool as the cast) ----
  const s4kit = useMemo(() => ({
    pool: new Pool(),
    arka: new Actor(world.root),
    bohong: new FxCard(world.root),
    mecha: new FxCard(world.root),
    blob: new FxCard(world.root),
  }), [world]);
  if (s4) {
    const a = arkaAt(f);
    const q = (v: number) => Math.round(v * 60) / 60;
    s4kit.arka.r = s4kit.pool.req(`arka|${a.pose}|${q(a.phase)}|${a.blink}|${q(a.beamTilt)}`, 1080, 1800, 1.8,
      (p) => drawArka(p, a.pose, a.phase, a.blink, a.beamTilt));
    s4kit.arka.mesh.visible = true;
    s4kit.arka.mesh.position.set(a.x, a.y, -30.8);
    s4kit.arka.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z + 30.8), 0);
    const squash = f >= 86 && f < 92 ? 0.95 : 1;
    s4kit.arka.mesh.scale.set(1.55, 1.55 * squash, 1.55); // card yaw flips side view; mirror so he runs screen-right // screen-right is -x here
    s4kit.blob.r = s4kit.pool.req("blob|contact|arka", 128, 128, 1, (p) => fxContact(p, "#3a4066"));
    s4kit.blob.mesh.visible = true;
    s4kit.blob.mesh.position.set(a.x, 6.03, -30.8);
    s4kit.blob.mesh.rotation.set(-Math.PI / 2, 0, 0);
    const bs = a.pose === "catch" ? 0.55 : 0.8;
    s4kit.blob.mesh.scale.set(bs, bs * 0.75, 1);
    s4kit.bohong.mesh.visible = a.bohong > 0.02;
    if (s4kit.bohong.mesh.visible) {
      s4kit.bohong.r = s4kit.pool.req("bohong", 640, 300, 1, drawBohong);
      s4kit.bohong.use(false);
      s4kit.bohong.mesh.position.set(a.x - 1.7, a.y + 3.9, -30.6);
      s4kit.bohong.mesh.quaternion.copy(cam.quaternion);
      s4kit.bohong.mesh.scale.set(2.3 * a.bohong, 1.08 * a.bohong, 1);
    }
    s4kit.mecha.mesh.visible = a.mecha > 0.02;
    if (s4kit.mecha.mesh.visible) {
      const gq = Math.round(a.glow * 12) / 12;
      s4kit.mecha.r = s4kit.pool.req(`mecha|${gq}`, 700, 900, 1, (p) => drawMecha(p, gq));
      s4kit.mecha.use(false);
      // slides in from behind the right tower, cropped by the frame edge, eye glowing
      s4kit.mecha.mesh.position.set(0.8 + 3.0 * a.mecha, 10.4, -22);
      s4kit.mecha.mesh.quaternion.copy(cam.quaternion);
      s4kit.mecha.mesh.scale.set(4.7, 6.0, 1);
    }
    s4kit.pool.flush();
    s4kit.arka.bind(); s4kit.blob.bind(); s4kit.bohong.bind(); s4kit.mecha.bind();
  } else {
    s4kit.arka.mesh.visible = false; s4kit.bohong.mesh.visible = false;
    s4kit.mecha.mesh.visible = false; s4kit.blob.mesh.visible = false;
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
  const flash = f >= FLASH_AT && f < FLASH_AT + 4 ? [1, 0.75, 0.45, 0.2][f - FLASH_AT] : 0;
  return (
    <AbsoluteFill style={{ background: "#cfe3f2" }}>
      {layersAt(f).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}
    </AbsoluteFill>
  );
};

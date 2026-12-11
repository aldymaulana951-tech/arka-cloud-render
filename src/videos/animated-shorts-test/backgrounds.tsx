// Episode 1 background package (Aldy 2026-12-11: "Buat latar baru untuk Episode 1", not the bridge forever).
// Four distinct, reusable 3D places built from the same kit as the bridge scene (Batch/lam two-tone
// materials, painted HD textures, Kenney props via kitClone, house() facades) and rendered through the
// same Tahap 1-6 post chain (ink -> lens DOF -> bloom+neutral+grade -> atmosphere -> grain), so the
// quality stages carry over. Preview composition ArkaEpisode1Backgrounds: 4 segments x 150 f, Arka
// RUNS IN from the frame edge in every place (continuity rule: nothing pops in; only the BOHONG
// label may appear suddenly). Segment beats preview each place's Episode 1 job:
//   1 Pasar Kota    (day)    pembuka: Arka masuk pasar, warga melintas di latar
//   2 Area Proyek   (golden) aksi balok: balok terlihat jatuh dari kait crane, ditangkap, diturunkan
//   3 Gang Malam    (night)  deteksi bohong: orang masuk dari kanan, label BOHONG pop di atasnya
//   4 Atap Gedung   (golden) cliffhanger: mecha keluar dari balik tangki air, mata sensor menyala
// Props: {"episode1":{"backgrounds":true},"character":{"stage4":true},"motion":{"stage5":true},
//         "atmosphere":{"stage6":true}}  (props override defaultProps, keep them complete)
// Fast preview adds {"post":{"enabled":false},"preview":{"enabled":true}}.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { loadKit } from "./world";
import { InkPass, NOINK, noInkFallback } from "./ink";
import { LensBlur, GrainEffect } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { Batch, Kit, V, boxGeo, house, kitClone, lam, quad, tri } from "./build";
import { awningHD, brick, cloudHD, cobbleHD, facadeHD, grassHD, planksHD, rep, rng, stoneHD } from "./paint";
import { TONE, CHAR, untone } from "./shade";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { Pool, Actor, Fx as FxCard } from "./cast";
import { drawArka, drawBeamCard, drawBohong, drawMecha, ArkaPose } from "./arka";
import { bodyFront, fxContact, townsfolk } from "./toon";
import { AtmosphereEffect, ATMOSPHERE_DEFAULTS } from "./atmosphere";

export const BG_FRAMES = 600; // 4 places x 150 f @30fps
const SEG = 150;
export const BG_PLACES = [
  { name: "Pasar Kota", job: "Pembuka — Arka warga biasa di tengah keramaian" },
  { name: "Area Proyek", job: "Aksi balok — kekuatan super pertama terlihat" },
  { name: "Gang Malam", job: "Deteksi bohong — label BOHONG hanya Arka yang melihat" },
  { name: "Atap Gedung", job: "Cliffhanger — mecha misterius mengawasi" },
] as const;

// ---------- small helpers ----------
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const seg = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
const smoother = (v: number) => { const x = clamp01(v); return x * x * x * (x * (6 * x - 15) + 10); };
const easeOut = (v: number) => 1 - (1 - clamp01(v)) ** 3;
const easeOutBack = (v: number) => { const x = clamp01(v), c = 1.70158; return 1 + (c + 1) * ((x - 1) ** 3) + c * ((x - 1) ** 2); };
const mixN = (a: number, b: number, k: number) => a + (b - a) * k;

type Mat = THREE.Material;
const M = {
  cobble: () => lam("ep1_cobble", () => ({ map: cobbleHD(), color: "#f2e4ce" })),
  cobbleDark: () => lam("ep1_cobbleDark", () => ({ map: cobbleHD(), color: "#8d99b8" })),
  concrete: () => lam("ep1_concrete", () => ({ map: stoneHD("ep1_conc", ["#cfc8ba", "#c2bbae", "#d8d1c2", "#b5ad9c"], "#8f887a"), color: "#e8e2d4" })),
  dirt: () => lam("ep1_dirt", () => ({ map: stoneHD("ep1_dirtT", ["#b08a5e", "#a37c52", "#bb9668", "#96714a"], "#7d5f3e") })),
  brick: () => lam("ep1_brick", () => ({ map: rep(brick(), 3, 2) })),
  brickDark: () => lam("ep1_brickDark", () => ({ map: rep(brick(), 3, 2), color: "#7e7f96" })),
  wood: () => lam("ep1_wood", () => ({ map: planksHD() })),
  woodDark: () => lam("ep1_woodDark", () => ({ map: planksHD(), color: "#9a7a5c" })),
  steel: () => lam("ep1_steel", () => ({ color: "#7d8894" })),
  steelDark: () => lam("ep1_steelDark", () => ({ color: "#454b57" })),
  crane: () => lam("ep1_crane", () => ({ color: "#d98a2b" })),
  roofDark: () => lam("ep1_roofDark", () => ({ map: stoneHD("ep1_roofT", ["#8d8fa0", "#7f8194", "#9a9cae", "#74768a"], "#5c5e70") })),
  grass: () => lam("ep1_grass", () => ({ map: grassHD(), color: "#eaffd9" })),
  sand: () => lam("ep1_sand", () => ({ color: "#e2c992" })),
  dark: () => lam("ep1_dark", () => ({ color: "#2c3040" })),
  white: () => lam("ep1_white", () => ({ color: "#f4ecd8" })),
  red: () => lam("ep1_red", () => ({ color: "#c2453a" })),
  orange: () => lam("ep1_orange", () => ({ color: "#e07b2a" })),
  teal: () => lam("ep1_teal", () => ({ color: "#2f7a7d" })),
  leaf: () => lam("ep1_leaf", () => ({ color: "#4c9a37" })),
};
const box = (b: Batch, mat: Mat, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile = 2) =>
  b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1), tile), mat);
const ground = (b: Batch, mat: Mat, x0: number, x1: number, z0: number, z1: number, y = 0, tile = 4) =>
  b.add(quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), (x1 - x0) / tile, (z1 - z0) / tile), mat);
const cyl = (b: Batch, mat: Mat, x: number, y: number, z: number, r: number, h: number, rTop = r) =>
  b.add(new THREE.CylinderGeometry(rTop, r, h, 14).translate(0, h / 2, 0), mat, new THREE.Matrix4().makeTranslation(x, y, z));
const ball = (b: Batch, mat: Mat, x: number, y: number, z: number, r: number, sy = 1) =>
  b.add(new THREE.SphereGeometry(r, 14, 10), mat, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(1, sy, 1)));
/** thin beam/cable between two points */
const strut = (b: Batch, mat: Mat, a: THREE.Vector3, c: THREE.Vector3, r: number) => {
  const d = new THREE.Vector3().subVectors(c, a), len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  b.add(new THREE.CylinderGeometry(r, r, len, 8), mat,
    new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), q, V(1, 1, 1)));
};
const propAt = (grp: THREE.Group, kit: Kit, name: string, x: number, y: number, z: number, h: number, yaw = 0) => {
  const o = kitClone(kit, name, h);
  if (!o) return;
  o.position.set(x, y, z); o.rotation.y = yaw;
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  grp.add(o);
};
/** crate stack + fruit/goods balls */
const crates = (b: Batch, x: number, z: number, n: number, seed: number, goods?: string[]) => {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const cx = x + (r() - 0.5) * 0.5, cz = z + (r() - 0.5) * 0.4, cy = Math.floor(i / 2) * 0.62;
    box(b, M.wood(), cx - 0.42, cx + 0.42, cy, cy + 0.6, cz - 0.42, cz + 0.42, 0.85);
    if (goods && i >= n - 2) for (let k = 0; k < 5; k++)
      ball(b, lam("ep1_goods" + goods[k % goods.length], () => ({ color: goods[k % goods.length] })),
        cx - 0.26 + (k % 3) * 0.26, cy + 0.68, cz - 0.14 + Math.floor(k / 3) * 0.28, 0.13);
  }
};
/** bunting string with triangle flags between two points */
const bunting = (b: Batch, a: THREE.Vector3, c: THREE.Vector3, sag: number, cols: string[]) => {
  const N = 14;
  let prev = a.clone();
  for (let i = 1; i <= N; i++) {
    const u = i / N, p = a.clone().lerp(c, u); p.y -= Math.sin(Math.PI * u) * sag;
    strut(b, M.dark(), prev, p, 0.015);
    if (i < N) {
      const q = a.clone().lerp(c, (i + 0.55) / N); q.y -= Math.sin(Math.PI * ((i + 0.55) / N)) * sag;
      b.add(tri(p, q, V((p.x + q.x) / 2, Math.min(p.y, q.y) - 0.42, (p.z + q.z) / 2)),
        lam("ep1_flag" + cols[i % cols.length], () => ({ color: cols[i % cols.length], side: THREE.DoubleSide })));
    }
    prev = p;
  }
};
/** glowing lamp bulb (basic material >1 so bloom picks it up) */
const bulb = (grp: THREE.Group, x: number, y: number, z: number, r: number, col = new THREE.Color(2.6, 1.7, 0.8)) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), new THREE.MeshBasicMaterial({ color: col, fog: false }));
  m.position.set(x, y, z); m.layers.set(NOINK); grp.add(m);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(r * 3.2, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.34, 0.12), transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
  halo.position.set(x, y, z); halo.layers.set(NOINK); halo.renderOrder = 3; grp.add(halo);
};

// ---------- place builders (ground y=0, Arka lane z=0, camera at +z) ----------
const buildPasar = (kit: Kit): THREE.Group => {
  const grp = new THREE.Group(), b = new Batch();
  ground(b, M.cobble(), -26, 26, -30, 16);
  ground(b, M.grass(), -60, 60, -60, -30, -0.02, 6);
  // shop-house row behind the market (facades face +z toward camera)
  house(b, -11.5, -16, 0, 9, 7, 8.4, 0, 0); house(b, -3.2, -16.5, 0, 7.5, 7, 10, 4, 0);
  house(b, 3.6, -16, 0, 7, 7, 8.4, 1, 0); house(b, 10.6, -16.5, 0, 8, 7, 11, 6, 0);
  house(b, -18.5, -15, 0.35, 8, 7, 9, 2, 0); house(b, 18, -15, -0.35, 8, 7, 9, 5, 0);
  // market stalls left/right, angled into the plaza; foreground stall edge for depth
  propAt(grp, kit, "stall-red", -5.4, 0, -4.8, 3.6, 0.5);
  propAt(grp, kit, "stall-green", 5.6, 0, -5.2, 3.6, -0.5);
  propAt(grp, kit, "stall-red", 7.4, 0, -1.2, 3.3, -0.9);
  propAt(grp, kit, "stall-green", -7.6, 0, -0.8, 3.3, 0.9);
  propAt(grp, kit, "cart", 4.6, 0, -3.4, 1.7, -0.6);
  propAt(grp, kit, "lantern", -4.4, 0, -7.5, 3.6); propAt(grp, kit, "lantern", 4.4, 0, -7.5, 3.6);
  propAt(grp, kit, "tree_oak", -10.5, 0, -9, 7); propAt(grp, kit, "tree_fat", 11, 0, -9.5, 6.4);
  propAt(grp, kit, "banner-red", -3.4, 0, -9.8, 4.6); propAt(grp, kit, "banner-green", 3.4, 0, -9.8, 4.6);
  crates(b, -5.2, -3.6, 4, 31, ["#e2483a", "#f2a03a", "#7ab648"]);
  crates(b, 5.6, -4.2, 4, 47, ["#f2d13a", "#e2483a", "#b565c8"]);
  crates(b, -7.6, 1.8, 3, 53, ["#7ab648", "#f2a03a"]);
  bunting(b, V(-8.5, 5.6, -7), V(8.5, 5.6, -7), 0.9, ["#d2453a", "#f2c13a", "#3a7ab6", "#4c9a37"]);
  bunting(b, V(-9.5, 6.2, -11), V(9.5, 6.2, -11), 1.1, ["#3a7ab6", "#f2c13a", "#d2453a"]);
  // striped awnings over stall fronts
  for (const [x, z, col, yaw] of [[-5.4, -3.5, "#c2453a", 0.5], [5.6, -3.9, "#2f6a43", -0.5]] as const) {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
    b.add(quad(V(-1.9, 3.1, 0), V(1.9, 3.1, 0), V(1.9, 2.55, 1.5), V(-1.9, 2.55, 1.5)),
      lam("ep1_awning" + col, () => ({ map: awningHD(col), side: THREE.DoubleSide })), m);
  }
  b.build(grp);
  return grp;
};

const buildProyek = (kit: Kit): THREE.Group => {
  const grp = new THREE.Group(), b = new Batch();
  ground(b, M.dirt(), -30, 30, -34, 16, 0, 5);
  ground(b, M.concrete(), -9, 9, -12, 8, 0.02, 4); // slab Arka stands on
  // warehouse behind, big sliding door half open (dark mouth = where things come from)
  const wh = lam("ep1_wh", () => ({ map: facadeHD("ep1_whF", 16, 9, { wall: "#cbb693", shutter: "#5a6a7a", brick: true }) }));
  box(b, wh, -13, 3, 0, 8.6, -19, -12.5, 0);
  box(b, M.steelDark(), -13.4, 3.4, 8.6, 9.15, -19.4, -12.1, 2); // roof slab
  box(b, M.dark(), -2.6, 1.8, 0, 5.4, -12.45, -12.3, 0); // open door darkness
  box(b, M.teal(), -6.8, -2.8, 0, 5.4, -12.35, -12.2, 1); // slid-open door panel
  for (let i = 0; i < 6; i++) box(b, M.steelDark(), -6.8 + i * 0.72, -6.55 + i * 0.72, 0, 5.4, -12.18, -12.14, 0);
  // tower crane right: mast, jib over the slab, counter-jib, cable + hook above catch point
  const cx = 6.4, cz = -7.5;
  for (const [dx, dz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]] as const)
    box(b, M.crane(), cx + dx - 0.09, cx + dx + 0.09, 0, 15.5, cz + dz - 0.09, cz + dz + 0.09, 0);
  for (let y = 1.2; y < 15.5; y += 1.55) {
    box(b, M.crane(), cx - 0.64, cx + 0.64, y, y + 0.12, cz - 0.64, cz - 0.52, 0);
    box(b, M.crane(), cx - 0.64, cx + 0.64, y, y + 0.12, cz + 0.52, cz + 0.64, 0);
    box(b, M.crane(), cx - 0.64, cx - 0.52, y, y + 0.12, cz - 0.64, cz + 0.64, 0);
    box(b, M.crane(), cx + 0.52, cx + 0.64, y, y + 0.12, cz - 0.64, cz + 0.64, 0);
  }
  box(b, M.crane(), -1.5, cx + 3.4, 15.5, 15.95, cz - 0.28, cz + 0.28, 0); // jib + counter-jib
  box(b, M.concrete(), cx + 2.5, cx + 3.4, 13.9, 15.5, cz - 0.7, cz + 0.7, 1); // counterweight
  box(b, M.steelDark(), cx - 0.5, cx + 0.5, 15.95, 17.3, cz - 0.5, cz + 0.5, 0); // apex
  strut(b, M.steelDark(), V(cx, 17.3, cz), V(-1.2, 15.9, cz), 0.035);
  strut(b, M.steelDark(), V(cx, 17.3, cz), V(cx + 3.2, 15.9, cz), 0.035);
  box(b, M.white(), cx - 1.15, cx - 0.45, 14.2, 15.5, cz + 0.3, cz + 1.0, 0); // cab
  // trolley + cable + hook: beam hangs/falls from here (catch point x=0.2)
  box(b, M.steelDark(), -0.05, 0.45, 15.15, 15.55, cz - 0.3, cz + 0.3, 0);
  strut(b, M.dark(), V(0.2, 15.15, cz), V(0.2, 10.6, cz), 0.03);
  box(b, M.steelDark(), 0.02, 0.38, 10.25, 10.6, cz - 0.12, cz + 0.12, 0); // hook block
  // scaffolding against warehouse left, planks + poles
  for (const sx of [-11.5, -8.5, -5.5]) for (const sz of [-11.6, -10.4]) cyl(b, M.steel(), sx, 0, sz, 0.06, 7.6);
  for (const y of [2.5, 5, 7.5]) box(b, M.wood(), -12, -5, y, y + 0.14, -11.8, -10.2, 1.2);
  // site dressing: beam stack, barrels, cones, sand pile, fence, crates, wheelbarrow-ish cart
  for (let i = 0; i < 3; i++) box(b, M.steel(), -7.6, -3.4, 0.18 + i * 0.42, 0.52 + i * 0.42, -4.6, -4.05, 1);
  for (const [x, z] of [[5.2, -3.2], [6, -3.7], [5.6, -2.5]] as const) cyl(b, M.teal(), x, 0, z, 0.42, 1.05);
  for (const [x, z] of [[-3.6, 2.6], [3.4, 3.1], [4.6, 0.6]] as const) {
    b.add(new THREE.ConeGeometry(0.34, 0.85, 12).translate(0, 0.425, 0), M.orange(), new THREE.Matrix4().makeTranslation(x, 0, z));
    box(b, M.white(), x - 0.2, x + 0.2, 0.34, 0.52, z - 0.2, z + 0.2, 0);
  }
  b.add(new THREE.ConeGeometry(2.3, 1.5, 18).translate(0, 0.75, 0), M.sand(), new THREE.Matrix4().makeTranslation(-9.5, 0, -6.5));
  for (const fx of [-9.5, 7.2]) box(b, M.steel(), fx, fx + 3.4, 0, 1.25, 6.4, 6.52, 1); // site fence, sides only
  crates(b, 8.8, -0.5, 4, 71);
  propAt(grp, kit, "cart", -5.4, 0, 0.8, 1.6, 0.7);
  propAt(grp, kit, "tree_cone", 13.5, 0, -13, 8); propAt(grp, kit, "tree_default", -16, 0, -11, 7.5);
  b.build(grp);
  return grp;
};

const buildGang = (kit: Kit): THREE.Group => {
  const grp = new THREE.Group(), b = new Batch();
  ground(b, M.cobbleDark(), -16, 16, -34, 16, 0, 3.5);
  // alley walls converging: tall brick blocks left/right, far end wall with lit doorway
  box(b, M.brickDark(), -14, -5.4, 0, 13, -26, 6, 3);
  box(b, M.brickDark(), 5.4, 14, 0, 14.5, -26, 6, 3);
  box(b, M.brickDark(), -13, 13, 0, 12, -30, -25.5, 3);
  box(b, M.dark(), -1.1, 1.1, 0, 3.6, -25.45, -25.3, 0); // far doorway
  bulb(grp, 0, 4.1, -25.1, 0.16);
  // lit windows punched on both walls (emissive planes, bloom picks them up)
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.25, 0.55), fog: false });
  const winMat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.95, 1.5), fog: false });
  const r = rng(99);
  for (const s of [-1, 1]) for (let i = 0; i < 16; i++) {
    const y = 2.6 + Math.floor(r() * 4) * 2.7, z = -22 + r() * 24;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), r() < 0.75 ? winMat : winMat2);
    w.position.set(s * 5.38, y, z); w.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2; w.layers.set(NOINK);
    grp.add(w);
  }
  // hanging lanterns on wires across the alley + wall lamps near Arka lane
  for (const [z, y] of [[-4, 6.4], [-10, 7], [-16, 7.6]] as const) {
    strut(b, M.dark(), V(-5.4, y + 0.7, z), V(0, y, z), 0.02);
    strut(b, M.dark(), V(0, y, z), V(5.4, y + 0.7, z), 0.02);
    for (const x of [-2.4, 0, 2.4]) { cyl(b, M.red(), x, y - 0.15 - Math.abs(x) * 0.06, z, 0.24, 0.34); bulb(grp, x, y - 0.32 - Math.abs(x) * 0.06, z, 0.13); }
  }
  propAt(grp, kit, "lantern", -3.9, 0, 2.2, 3.8); propAt(grp, kit, "lantern", 3.9, 0, -1.5, 3.8);
  bulb(grp, -3.9, 3.55, 2.2, 0.17); bulb(grp, 3.9, 3.55, -1.5, 0.17);
  // signs, crates, barrels, puddles, overhead wires, moon
  box(b, M.teal(), -5.35, -4.5, 3.4, 4.5, -6.4, -6.25, 0);
  box(b, M.red(), 4.55, 5.35, 3.9, 4.9, -8.4, -8.25, 0);
  crates(b, -3.6, -5.2, 4, 83); crates(b, 3.7, 1.6, 3, 89);
  for (const [x, z] of [[-3.8, -9.5], [3.9, -6]] as const) cyl(b, M.woodDark(), x, 0, z, 0.45, 1.1);
  const pud = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.45, 0.72), transparent: true, opacity: 0.75, fog: false });
  for (const [x, z, s] of [[-1.4, 2.8, 1.6], [1.8, -3.4, 1.2], [0.2, -8, 2]] as const) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(s, 22).rotateX(-Math.PI / 2), pud);
    p.position.set(x, 0.03, z); p.scale.set(1, 1, 0.55); p.layers.set(NOINK); grp.add(p);
  }
  strut(b, M.dark(), V(-5.4, 10.5, 3), V(5.4, 11.5, -6), 0.025);
  strut(b, M.dark(), V(-5.4, 11.8, -2), V(5.4, 10.8, -12), 0.025);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.55, 1.7), fog: false }));
  moon.position.set(7, 17, -60); moon.layers.set(NOINK); grp.add(moon);
  b.build(grp);
  return grp;
};

const buildAtap = (kit: Kit): THREE.Group => {
  const grp = new THREE.Group(), b = new Batch();
  ground(b, M.roofDark(), -15, 15, -16, 14, 0, 3.5); // rooftop slab
  // parapet around the roof edge (front low so subtitle/action stay clear)
  box(b, M.concrete(), -15, 15, 0, 1.05, -16, -15.4, 2);
  box(b, M.concrete(), -15, -14.4, 0, 1.05, -16, 10, 2);
  box(b, M.concrete(), 14.4, 15, 0, 1.05, -16, 10, 2);
  // water tank on legs, right side: the mecha slides out from behind it
  const tx = 5.9, tz = -6.5;
  for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]] as const)
    box(b, M.steelDark(), tx + dx - 0.11, tx + dx + 0.11, 0, 3.1, tz + dz - 0.11, tz + dz + 0.11, 0);
  strut(b, M.steelDark(), V(tx - 1.5, 0.2, tz + 1.5), V(tx + 1.5, 2.9, tz + 1.5), 0.05);
  strut(b, M.steelDark(), V(tx + 1.5, 0.2, tz + 1.5), V(tx - 1.5, 2.9, tz + 1.5), 0.05);
  cyl(b, M.teal(), tx, 3.1, tz, 2.15, 3.4);
  b.add(new THREE.ConeGeometry(2.45, 1.25, 18).translate(0, 0.62, 0), M.steelDark(), new THREE.Matrix4().makeTranslation(tx, 6.5, tz));
  for (let i = 0; i < 4; i++) box(b, M.steelDark(), tx - 2.18, tx + 2.18, 3.7 + i * 0.85, 3.82 + i * 0.85, tz + 1.9, tz + 2.02, 0);
  // stair bulkhead left (door Arka could come from), AC boxes, pipes, antenna, vents
  box(b, M.brick(), -11.5, -7.5, 0, 3.6, -10, -6, 2.5);
  box(b, M.steelDark(), -11.8, -7.2, 3.6, 3.95, -10.3, -5.7, 1.5);
  box(b, M.dark(), -8.6, -7.7, 0, 2.5, -5.95, -5.8, 0);
  for (const [x, z, s] of [[-4.5, -8.5, 1], [-2.2, -9.2, 0.8], [2.8, -10.5, 1.15]] as const) {
    box(b, M.steel(), x - s, x + s, 0, 1.25 * s, z - s * 0.7, z + s * 0.7, 1);
    cyl(b, M.steelDark(), x, 1.25 * s, z, 0.42 * s, 0.18);
  }
  strut(b, M.steel(), V(-7.5, 0.35, -5.5), V(4.5, 0.35, -5.5), 0.16);
  strut(b, M.steel(), V(4.5, 0.35, -5.5), V(4.5, 0.35, -2), 0.16);
  cyl(b, M.steelDark(), -6.2, 0, -12.5, 0.07, 7.5); // antenna mast
  for (const y of [5.6, 6.5, 7.3]) strut(b, M.steelDark(), V(-7.1, y, -12.5), V(-5.3, y, -12.5), 0.035);
  bulb(grp, -6.2, 7.65, -12.5, 0.13, new THREE.Color(3.2, 0.5, 0.4)); // aircraft warning light
  crates(b, -5.8, 1.8, 3, 97);
  propAt(grp, kit, "plant_bushLarge", -8.6, 0, 0.5, 1.5);
  propAt(grp, kit, "lantern", -3.6, 0, 3.4, 3.4); bulb(grp, -3.6, 3.2, 3.4, 0.15);
  // city skyline far behind/below roof level, lit windows at dusk
  const r = rng(1234);
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.2, 0.55), fog: false });
  for (let i = 0; i < 22; i++) {
    const x = -52 + i * 4.9 + (r() - 0.5) * 2, h = 7 + r() * 17, w = 3.4 + r() * 2.4, z = -34 - r() * 26;
    box(b, lam("ep1_sky" + (i % 4), () => ({ color: ["#5d6a8c", "#6d7595", "#525f82", "#7a7f9c"][i % 4] })),
      x - w / 2, x + w / 2, -14, h - 14, z - 2, z + 2, 0);
    for (let k = 0; k < 7; k++) {
      if (r() < 0.4) continue;
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.55), winMat);
      wm.position.set(x + (r() - 0.5) * (w - 1), -12 + r() * (h - 3), z + 2.03); wm.layers.set(NOINK); grp.add(wm);
    }
  }
  bunting(b, V(-7.5, 4.4, -5.8), V(4.6, 4.9, -5.2), 0.7, ["#f2c13a", "#d2453a", "#3a7ab6"]);
  b.build(grp);
  return grp;
};

// ---------- light presets per place ----------
type PlaceLight = { preset: LightPreset; sky: string[]; fog: string; fogNear: number; fogFar: number; sunDir: THREE.Vector3; grade: "day" | "golden"; clouds: boolean };
const NIGHT: LightPreset = {
  ...LIGHTS.golden, az: 40, el: 38,
  lit: [0.62, 0.7, 0.98], shade: [0.13, 0.15, 0.3], lift: [0.05, 0.06, 0.14], term: 0.16,
  mid: [0.42, 0.42, 0.66], rim: [0.5, 0.42, 0.3], rimK: 0.5,
  charTint: [0.82, 0.86, 1.0], charShade: 0.8, sideTint: [0.8, 0.85, 1.0],
  sunCol: "#a9c2ff", sunI: 1.6, sky: "#5a6fae", ground: "#3a3450", hemiI: 0.5,
};
const PLACE_LIGHTS: PlaceLight[] = [
  { preset: LIGHTS.day, sky: LOOK.day.sky.c, fog: LIGHTS.day.fog, fogNear: 30, fogFar: 320, sunDir: V(0.55, 0.85, 0.45).normalize(), grade: "day", clouds: true },
  { preset: LIGHTS.golden, sky: LOOK.golden.sky.c, fog: LIGHTS.golden.fog, fogNear: 34, fogFar: 340, sunDir: V(-0.75, 0.32, 0.35).normalize(), grade: "golden", clouds: true },
  { preset: NIGHT, sky: ["#2a3560", "#232c52", "#1b2347", "#141b3a", "#0e1430"], fog: "#1c2447", fogNear: 16, fogFar: 130, sunDir: V(0.4, 0.8, 0.3).normalize(), grade: "golden", clouds: false },
  { preset: LIGHTS.golden, sky: LOOK.golden.sky.c, fog: LIGHTS.golden.fog, fogNear: 40, fogFar: 420, sunDir: V(-0.85, 0.2, 0.25).normalize(), grade: "golden", clouds: true },
];
const CAMS = [
  { pos: V(0.6, 4.1, 20.5), look: V(0, 3.0, -6), fov: 42 },
  { pos: V(-0.8, 4.0, 21), look: V(0.4, 3.6, -6), fov: 43 },
  { pos: V(0, 3.6, 18.5), look: V(0, 3.1, -8), fov: 44 },
  { pos: V(-0.6, 4.3, 21.5), look: V(0.6, 3.4, -7), fov: 42 },
];

// ---------- post chain (same Tahap 1-6 chain as Bridge.tsx) ----------
type PostToggles = { enabled: boolean; multisampling: number; ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
const toggles = (): PostToggles => ({ enabled: true, multisampling: 4, ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false,
  ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}) });
type PreviewToggles = { enabled: boolean; dpr: number; shadows: boolean | "basic" | "soft"; shadowMapSize: number; antialias: boolean };
const previewToggles = (): PreviewToggles => {
  const p = (getInputProps() as { preview?: Partial<PreviewToggles> }).preview ?? {};
  if (p.enabled) return { dpr: 0.35, shadows: "basic", shadowMapSize: 1024, antialias: false, ...p, enabled: true };
  return { dpr: 1, shadows: true, shadowMapSize: 4096, antialias: false, ...p, enabled: false };
};
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};
type Fx = { ink: InkPass; lens: LensBlur; bloom: BloomEffect; tone: ToneMappingEffect; grade: GradeEffect; grain: GrainEffect; atm: AtmosphereEffect };
const PostChain: React.FC<{ fx: Fx; on: PostToggles }> = ({ fx, on }) => {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl, { multisampling: on.multisampling });
    c.addPass(new RenderPass(scene, camera));
    if (on.ink) c.addPass(fx.ink);
    if (on.lens && on.pre) c.addPass(new EffectPass(camera, fx.lens.pre));
    if (on.lens) c.addPass(new EffectPass(camera, fx.lens.main));
    c.addPass(new EffectPass(camera, ...(on.bloom ? [fx.bloom] : []), fx.tone, ...(on.grade ? [fx.grade] : [])));
    c.addPass(new EffectPass(camera, fx.atm));
    c.addPass(new EffectPass(camera, fx.grain));
    return c;
  }, [gl, scene, camera, fx, on]);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame((_, delta) => { composer.setSize(size.width, size.height); composer.render(delta); }, 1);
  return null;
};

// ---------- Arka beats per place (local frame 0..149) ----------
type Beat = { pose: ArkaPose; x: number; y: number; phase: number; blink: number; squash: number; stretch: number;
  beam: { v: number; x: number; y: number; tilt: number }; bohong: number; mecha: number; glow: number;
  other: { v: boolean; x: number; z: number; phase: number; variant: number } };
const NO_BEAM = { v: 0, x: 0.2, y: 10, tilt: 0 };
const beatAt = (place: number, lf: number): Beat => {
  const blink = lf >= 62 && lf < 66 ? 1 : 0;
  const base: Beat = { pose: "stand", x: -1.2, y: 0, phase: 0, blink, squash: 1, stretch: 1, beam: NO_BEAM,
    bohong: 0, mecha: 0, glow: 0, other: { v: false, x: 0, z: -6, phase: 0, variant: 1 } };
  // every place: Arka runs in from the left frame edge (continuity), stops left-of-centre
  const runIn = (stopX: number, dur = 45) => {
    const u = smoother(seg(lf, 0, dur));
    return { x: mixN(-8.2, stopX, u), phase: u * 6.5, running: lf < dur };
  };
  if (place === 0) { // pasar: run in, stand, shopper crosses behind (enters/exits via edges)
    const r = runIn(-1.4);
    const shopU = seg(lf, 15, 145);
    return { ...base, pose: r.running ? "run" : "stand", x: r.x, phase: r.phase,
      y: r.running ? 0 : 0.02 * Math.sin(lf / 5),
      other: { v: true, x: mixN(9.5, -9.5, shopU), z: -6.2, phase: shopU * 14, variant: 1 } };
  }
  if (place === 1) { // proyek: run in, beam falls from crane hook, catch, lower to slab
    const r = runIn(0.2, 50);
    let beam = NO_BEAM;
    if (lf >= 52 && lf < 84) { const u = seg(lf, 52, 84); beam = { v: 1, x: 0.2, y: mixN(10.1, 3.6, u * u), tilt: 0.08 * (1 - u) }; }
    else if (lf >= 84 && lf < 118) beam = { v: 1, x: 0.2, y: 3.55, tilt: 0.04 * Math.sin((lf - 84) / 4) * Math.exp(-(lf - 84) / 22) };
    else if (lf >= 118) { const u = smoother(seg(lf, 118, 144)); beam = { v: 1, x: mixN(0.2, -0.9, u), y: mixN(3.55, 0.42, u), tilt: 0.02 * u }; }
    if (r.running) return { ...base, pose: "run", x: r.x, phase: r.phase, beam };
    if (lf < 66) { const c = smoother(seg(lf, 56, 66)); return { ...base, pose: "alert", x: 0.2, y: -0.09 * c, squash: 1 - 0.1 * c, stretch: 1 + 0.06 * c, beam }; }
    if (lf < 96) { const u = seg(lf, 66, 96); const jump = Math.sin(Math.PI * (0.5 - 0.5 * Math.cos(Math.PI * clamp01(u)))) * 1.35;
      return { ...base, pose: "catch", x: 0.2, y: jump, beam: lf < 84 ? beam : { ...beam, y: jump + 3.55 } }; }
    return { ...base, pose: "catch", x: 0.2, beam };
  }
  if (place === 2) { // gang: Arka in from left, liar in from right, BOHONG pops above liar (allowed sudden)
    const r = runIn(-1.7);
    const liarU = smoother(seg(lf, 25, 70));
    const pop = lf < 82 ? 0 : easeOutBack(seg(lf, 82, 90)) * (1 + 0.04 * Math.sin((lf - 82) / 3));
    return { ...base, pose: r.running ? "run" : lf >= 76 ? "alert" : "stand", x: r.x, phase: r.phase,
      bohong: pop, other: { v: true, x: mixN(8.6, 2.15, liarU), z: -1.2, phase: liarU * 5, variant: 4 } };
  }
  // atap: run in, watch; mecha slides out from behind the water tank and stays
  const r = runIn(-1.6);
  return { ...base, pose: r.running ? "run" : lf >= 72 ? "watch" : "stand", x: r.x, phase: r.phase,
    mecha: smoother(seg(lf, 82, 132)), glow: 0.55 + 0.45 * Math.sin(lf / 4) };
};

const Inner: React.FC<{ kit: Kit; preview: PreviewToggles }> = ({ kit, preview }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const place = Math.min(3, Math.floor(f / SEG)), lf = f - place * SEG;
  const L = PLACE_LIGHTS[place];
  const rig = useMemo(() => {
    const root = new THREE.Group();
    const places = [buildPasar(kit), buildProyek(kit), buildGang(kit), buildAtap(kit)];
    places.forEach((p) => root.add(p));
    const skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 40, 20), skyMat);
    sky.renderOrder = -1; sky.frustumCulled = false; sky.layers.set(NOINK); root.add(sky);
    const sun = new THREE.DirectionalLight("#ffffff", 2.8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(preview.enabled ? preview.shadowMapSize : 4096, preview.enabled ? preview.shadowMapSize : 4096);
    sun.shadow.radius = 5;
    const hemi = new THREE.HemisphereLight("#dcecff", "#b49a78", 0.55);
    root.add(sun, sun.target, hemi);
    const clouds: THREE.Mesh[] = [];
    const dayMaps = [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud));
    const goldMaps = [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud));
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: dayMaps[i % 4], color: new THREE.Color(1.08, 1.08, 1.08), transparent: true, depthWrite: false, fog: false }));
      const a = -0.9 + i * 0.32, d = 190 + (i % 3) * 40, w = 62 + (i % 4) * 16;
      m.position.set(Math.sin(a) * d, 42 + (i % 4) * 13, -Math.cos(a) * d);
      m.scale.set(w, w / 2, 1); m.layers.set(NOINK);
      clouds.push(m); root.add(m);
    }
    return { root, places, sky, skyMat, sun, hemi, clouds, dayMaps, goldMaps,
      pool: new Pool(), arka: new Actor(root), other: new Actor(root),
      bohong: new FxCard(root), beam: new FxCard(root), mecha: new FxCard(root), blob: new FxCard(root) };
  }, [kit, preview.enabled, preview.shadowMapSize]);
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    grain: new GrainEffect({ amount: 0.025 * ATMOSPHERE_DEFAULTS.grain, cellPx: 1.5 }),
    atm: new AtmosphereEffect(),
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  fx.atm.ao = ATMOSPHERE_DEFAULTS.ao; fx.atm.rays = place === 2 ? 0.08 : ATMOSPHERE_DEFAULTS.rays;
  fx.atm.vignette = ATMOSPHERE_DEFAULTS.vignette; fx.atm.haze = place === 2 ? 0.15 : ATMOSPHERE_DEFAULTS.haze; fx.atm.timeF = f;

  // place visibility + light rig (Tahap 2/3 uniforms on, per-place preset)
  rig.places.forEach((p, i) => { p.visible = i === place; });
  const P = L.preset;
  TONE.uStage2.value = 1; TONE.uStage3.value = 1;
  TONE.uLitCol.value.set(...P.lit); TONE.uShadeCol.value.set(...P.shade); TONE.uShadeLift.value.set(...P.lift);
  TONE.uLambert.value = P.lambert; TONE.uSideK.value = P.sideK; TONE.uTerm.value = P.term;
  TONE.uBounce.value.set(...LOOK[L.grade].bounce); TONE.uSat.value = LOOK[L.grade].sat;
  TONE.uMidCol.value.set(...P.mid); TONE.uRimCol.value.set(...P.rim); TONE.uRimK.value = P.rimK;
  CHAR.uCharTint.value.set(...P.charTint); CHAR.uCharShade.value = P.charShade; CHAR.uGrad.value = P.charGrad;
  CHAR.uBodyGrad.value = P.bodyGrad; CHAR.uSideTint.value.set(...P.sideTint);
  const cam = camera as THREE.PerspectiveCamera;
  cam.layers.enable(NOINK);
  const c = CAMS[place], u = smoother(seg(lf, 0, SEG));
  cam.position.set(c.pos.x + mixN(0.7, -0.7, u), c.pos.y + mixN(0.25, -0.15, u), c.pos.z - u * 1.6);
  cam.up.set(0, 1, 0); cam.lookAt(c.look); cam.fov = c.fov; cam.near = 0.2; cam.far = 1400;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  rig.sky.position.copy(cam.position);
  L.sky.forEach((h, i) => untone(h, rig.skyMat.uniforms["c" + i].value));
  rig.skyMat.uniforms.e.value.set(...[3, 8, 16, 40].map((d) => THREE.MathUtils.degToRad(d)));
  scene.fog = new THREE.Fog(untone(L.fog, new THREE.Color()), L.fogNear, L.fogFar);
  scene.background = null;
  rig.sun.color.set(P.sunCol); rig.sun.intensity = P.sunI;
  rig.sun.position.copy(c.look).addScaledVector(L.sunDir, 90); rig.sun.target.position.copy(c.look);
  const sc = rig.sun.shadow.camera;
  sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 20; sc.far = 220; sc.updateProjectionMatrix();
  rig.sun.shadow.bias = P.bias; rig.sun.shadow.normalBias = P.normalBias * 2;
  rig.hemi.color.set(P.sky); rig.hemi.groundColor.set(P.ground); rig.hemi.intensity = P.hemiI;
  rig.clouds.forEach((m, i) => {
    m.visible = L.clouds;
    (m.material as THREE.MeshBasicMaterial).map = (L.grade === "day" ? rig.dayMaps : rig.goldMaps)[i % 4];
    m.lookAt(cam.position.x, m.position.y, cam.position.z);
  });
  gradeFor(fx.grade, L.grade);
  fx.lens.focus = cam.position.distanceTo(c.look); fx.lens.cInf = 0.55;
  fx.grain.seed = f;
  noInkFallback(rig.root);

  // ---- characters / signature cards ----
  const a = beatAt(place, lf);
  const q = (v: number) => Math.round(v * 60) / 60;
  rig.arka.r = rig.pool.req(`arka|${a.pose}|${q(a.phase)}|${a.blink}`, 1080, 1800, 1.8,
    (p) => drawArka(p, a.pose, a.phase, a.blink, 0, true));
  rig.arka.mesh.visible = true;
  rig.arka.mesh.position.set(a.x, a.y, 0);
  rig.arka.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z), 0);
  rig.arka.mesh.scale.set(1.55 * a.stretch, 1.55 * a.squash, 1.55);
  rig.blob.r = rig.pool.req("blob|contact|arka", 128, 128, 1, (p) => fxContact(p, "#3a4066"));
  rig.blob.mesh.visible = true;
  rig.blob.mesh.position.set(a.x, 0.03, 0);
  rig.blob.mesh.rotation.set(-Math.PI / 2, 0, 0);
  rig.blob.mesh.scale.set(0.8, 0.6, 1);
  // secondary person (shopper crossing pasar / liar entering gang) — always enters via an edge
  rig.other.mesh.visible = a.other.v;
  if (a.other.v) {
    const walking = place === 0 || lf < 70;
    rig.other.r = rig.pool.req(`folk|${a.other.variant}|${walking ? q(a.other.phase) : "stand"}`, 1080, 1800, 1.8,
      (p) => bodyFront(p, { ...townsfolk(a.other.variant), hat: "hair", hair: "#2a201a", dress: undefined },
        walking ? { mode: "march", phase: a.other.phase, expr: "neutral", blink: 0, seed: 7 }
                : { mode: "stand", expr: "nervous", blink: 0, seed: 7, look: -1 }));
    rig.other.mesh.position.set(a.other.x, 0, a.other.z);
    rig.other.mesh.rotation.set(0, Math.atan2(cam.position.x - a.other.x, cam.position.z - a.other.z), 0);
    const s = place === 0 ? 1.25 : 1.5;
    rig.other.mesh.scale.set(s, s, s);
  }
  rig.beam.mesh.visible = a.beam.v > 0.02;
  if (rig.beam.mesh.visible) {
    const tq = Math.round(a.beam.tilt * 60) / 60;
    rig.beam.r = rig.pool.req(`beam|${tq}`, 640, 160, 1, (p) => drawBeamCard(p, tq));
    rig.beam.use(false);
    rig.beam.mesh.position.set(a.beam.x, a.beam.y, -0.4);
    rig.beam.mesh.quaternion.copy(cam.quaternion);
    rig.beam.mesh.scale.set(2.9, 0.72, 1);
  }
  rig.bohong.mesh.visible = a.bohong > 0.02;
  if (rig.bohong.mesh.visible) {
    rig.bohong.r = rig.pool.req("bohong", 640, 300, 1, drawBohong);
    rig.bohong.use(false);
    rig.bohong.mesh.position.set(a.other.x, 4.35, a.other.z + 0.2); // arrow points down at the liar
    rig.bohong.mesh.quaternion.copy(cam.quaternion);
    rig.bohong.mesh.scale.set(2.3 * 0.8 * a.bohong, 1.08 * 0.8 * a.bohong, 1);
  }
  rig.mecha.mesh.visible = a.mecha > 0.02;
  if (rig.mecha.mesh.visible) {
    const gq = Math.round(a.glow * 12) / 12;
    rig.mecha.r = rig.pool.req(`mecha|${gq}`, 700, 900, 1, (p) => drawMecha(p, gq));
    rig.mecha.use(false);
    // slides out from behind the water tank (tank at x=6.8,z=-6.5), stays in frame
    rig.mecha.mesh.position.set(mixN(6.6, 3.35, a.mecha), 3.4, -4.7);
    rig.mecha.mesh.quaternion.copy(cam.quaternion);
    rig.mecha.mesh.scale.set(3.9, 5.0, 1);
  }
  rig.pool.flush();
  rig.arka.bind(); rig.other.bind(); rig.blob.bind(); rig.beam.bind(); rig.bohong.bind(); rig.mecha.bind();
  return (
    <>
      <primitive object={rig.root} dispose={null} />
      {on.enabled && <PostChain fx={fx} on={on} />}
    </>
  );
};

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("episode1 backgrounds kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

/** Preview composition: 4 places x 150 f, place label on top (subtitle-safe bottom stays empty),
 *  short fade to black between places (place change = edit, characters still enter visibly). */
export const ArkaEpisode1Backgrounds: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  const preview = previewToggles();
  if (!kit) return null;
  const place = Math.min(3, Math.floor(f / SEG)), lf = f - place * SEG;
  const fade = Math.min(1, lf / 8, Math.max(0, (SEG - lf) / 8));
  const labelIn = Math.min(1, lf / 10, Math.max(0, (70 - lf) / 12));
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0e14" }}>
      <ThreeCanvas width={1080} height={1920} {...(preview.enabled ? { dpr: preview.dpr } : {})}
        shadows={preview.enabled ? preview.shadows : "soft"}
        gl={{ antialias: preview.enabled ? preview.antialias : false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 40, near: 0.2, far: 1400 }}>
        <Inner kit={kit} preview={preview} />
      </ThreeCanvas>
      <div style={{ position: "absolute", top: 104, left: 0, right: 0, textAlign: "center",
        fontFamily: "Arial, Helvetica, sans-serif", color: "#fff",
        textShadow: "0 4px 18px rgba(0,0,0,0.6)", opacity: labelIn }}>
        <div style={{ fontSize: 64, fontWeight: 900, letterSpacing: 2 }}>{place + 1} • {BG_PLACES[place].name}</div>
        <div style={{ fontSize: 36, fontWeight: 700, marginTop: 8 }}>{BG_PLACES[place].job}</div>
      </div>
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: 1 - fade, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

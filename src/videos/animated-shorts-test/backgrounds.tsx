// Episode 1 background package (Aldy 2026-12-11: "Buat latar baru untuk Episode 1", not the bridge forever).
// Four distinct, reusable 3D places built from the same kit as the bridge scene (Batch/lam two-tone
// materials, painted HD textures, Kenney props via kitClone, house() facades) and rendered through the
// same Tahap 1-6 post chain (ink -> lens DOF -> bloom+neutral+grade -> atmosphere -> grain), so the
// // Preview composition ArkaEpisode1Backgrounds: ONE connected city strip (Aldy fix1: "seperti
// scene jembatan, semuanya saling terhubung dan tidak ada yang tiba-tiba" — no fade/teleport
// between places). Arka runs pasar -> gate/street -> proyek -> gate -> gang -> external stairs
// -> atap, camera following; every character/object enters and leaves visibly, only the BOHONG
// label may appear suddenly (close over the liar's head). Place beats preview each Episode 1 job:
//   1 Pasar Kota    (day)    pembuka: Arka masuk pasar, warga melintas di latar
//   2 Area Proyek   (golden) aksi balok: balok terlihat jatuh dari kait crane, ditangkap, diturunkan
//   3 Gang Malam    (night)  deteksi bohong: orang masuk dari kanan, label BOHONG pop di atasnya
//   4 Atap Gedung   (golden) cliffhanger: mecha keluar dari celah gelap di antara gedung, mata sensor menyala dulu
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
import { Pool, Fx as FxCard } from "./cast";
import { drawBohong, ArkaPose } from "./arka";
import { fxContact } from "./toon";
import { AtmosphereEffect, ATMOSPHERE_DEFAULTS } from "./atmosphere";

export const BG_FRAMES = 900; // one connected journey @30fps
/** world layout: place centres along +x, roof slab raised; connectors fill the gaps */
export const PLACE_X = [0, 26, 50, 80] as const;
export const ROOF_Y = 6;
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
  // clipped to pasar territory (world x<13): overlapping coplanar place grounds z-fought (Aldy: lantai kedip-kedip)
  ground(b, M.cobble(), -26, 13, -30, 16);
  ground(b, M.grass(), -60, 60, -60, -30, -0.06, 6);
  // shop-house row behind the market (facades face +z toward camera)
  house(b, -11.5, -16, 0, 9, 7, 8.4, 0, 0); house(b, -3.2, -16.5, 0, 7.5, 7, 10, 4, 0);
  house(b, 3.6, -16, 0, 7, 7, 8.4, 1, 0); house(b, 10.6, -16.5, 0, 8, 7, 11, 6, 0);
  house(b, -18.5, -15, 0.35, 8, 7, 9, 2, 0); house(b, 18, -15, -0.35, 8, 7, 9, 5, 0);
  // market stalls left/right, angled into the plaza; foreground stall edge for depth
  propAt(grp, kit, "stall-red", -5.4, 0, -4.8, 3.6, 0.5);
  propAt(grp, kit, "stall-green", 5.6, 0, -5.2, 3.6, -0.5);
  propAt(grp, kit, "stall-red", 8.4, 0, -2.9, 3.3, -0.9);
  propAt(grp, kit, "stall-green", -8.6, 0, -2.6, 3.3, 0.9);
  propAt(grp, kit, "cart", 4.6, 0, -3.4, 1.7, -0.6);
  propAt(grp, kit, "lantern", -4.4, 0, -7.5, 3.6); propAt(grp, kit, "lantern", 4.4, 0, -7.5, 3.6);
  propAt(grp, kit, "tree_oak", -10.5, 0, -9, 7); propAt(grp, kit, "tree_fat", 11, 0, -9.5, 6.4);
  propAt(grp, kit, "banner-red", -3.4, 0, -9.8, 4.6); propAt(grp, kit, "banner-green", 3.4, 0, -9.8, 4.6);
  crates(b, -5.2, -3.6, 4, 31, ["#e2483a", "#f2a03a", "#7ab648"]);
  crates(b, 5.6, -4.2, 4, 47, ["#f2d13a", "#e2483a", "#b565c8"]);
  crates(b, -9.2, 3.6, 3, 53, ["#7ab648", "#f2a03a"]);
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
  ground(b, M.dirt(), -13, 12, -34, 16, 0, 5); // world x 13..38, no overlap with pasar/gang grounds
  ground(b, M.concrete(), -9, 9, -12, 8, 0.055, 4); // slab Arka stands on, clear of dirt+road below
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
  propAt(grp, kit, "cart", -6.4, 0, -1.9, 1.6, 0.7);
  propAt(grp, kit, "tree_cone", 13.5, 0, -13, 8); propAt(grp, kit, "tree_default", -16, 0, -11, 7.5);
  b.build(grp);
  return grp;
};

const buildGang = (kit: Kit): THREE.Group => {
  const grp = new THREE.Group(), b = new Batch();
  ground(b, M.cobbleDark(), -12, 15, -34, 16, 0, 3.5); // world x 38..65
  // alley walls converging: tall brick blocks left/right, far end wall with lit doorway
  box(b, M.brickDark(), -14, -5.4, 0, 13, -26, -2.3, 3); // lane opening: Arka enters here, clear of the wall face
  box(b, M.brickDark(), 5.4, 14, 0, 14.5, -26, -2.3, 3); // lane opening: exit toward the stairs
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
  propAt(grp, kit, "lantern", -3.9, 0, 2.2, 3.8); propAt(grp, kit, "lantern", 4.55, 0, -5.2, 3.8);
  bulb(grp, -3.9, 3.55, 2.2, 0.17); bulb(grp, 4.55, 3.55, -5.2, 0.17);
  // signs, crates, barrels, puddles, overhead wires, moon
  box(b, M.teal(), -5.35, -4.5, 3.4, 4.5, -6.4, -6.25, 0);
  box(b, M.red(), 4.55, 5.35, 3.9, 4.9, -8.4, -8.25, 0);
  crates(b, -3.6, -5.2, 4, 83); crates(b, 4.35, -4.1, 3, 89); // clear of the exit lane to the stairs
  for (const [x, z] of [[-3.8, -9.5], [3.9, -6]] as const) cyl(b, M.woodDark(), x, 0, z, 0.45, 1.1);
  const pud = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.45, 0.72), transparent: true, opacity: 0.75, fog: false });
  for (const [x, z, s] of [[-1.4, 2.8, 1.6], [1.8, -3.4, 1.2], [0.2, -8, 2]] as const) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(s, 22).rotateX(-Math.PI / 2), pud);
    p.position.set(x, 0.06, z); p.scale.set(1, 1, 0.55); p.layers.set(NOINK); grp.add(p);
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
  // water tank on legs, far-left back corner (fix2: mecha now emerges from the dark gap
  // between the two rooftop buildings on the right, not from behind the tank)
  const tx = -12.6, tz = -12.8;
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
  crates(b, -6.6, -3.6, 3, 97);
  propAt(grp, kit, "plant_bushLarge", -8.6, 0, 0.5, 1.5);
  propAt(grp, kit, "lantern", -3.6, 0, 3.4, 3.4); bulb(grp, -3.6, 3.2, 3.4, 0.15);
  // two rooftop buildings flanking a DARK GAP (fix2, Aldy: "robotnya keluar dari
  // bayangan gelap di antara gedung"): the mecha wakes inside this gap (local x2.8..6.4,
  // z-14..-6.8) and steps forward-left out of it into the dusk light.
  const towerL = lam("ep1_towerL", () => ({ map: facadeHD("ep1_towerLF", 8, 9, { wall: "#8a7a68", shutter: "#46525e", brick: true }) }));
  const towerR = lam("ep1_towerR", () => ({ map: facadeHD("ep1_towerRF", 9, 11, { wall: "#7d6f63", shutter: "#3e4a56", brick: true }) }));
  box(b, towerL, -0.6, 2.8, 0, 8.6, -14, -6.8, 2.5); // left building
  box(b, M.steelDark(), -0.9, 3.1, 8.6, 9.0, -14.3, -6.5, 1.5); // its roof cap
  box(b, towerR, 6.4, 10.0, 0, 10.4, -14, -6.8, 2.5); // right building (taller)
  box(b, M.steelDark(), 6.1, 10.3, 10.4, 10.85, -14.3, -6.5, 1.5);
  // near-black depth inside the gap so it reads as a shadowed slot, not sunset sky:
  // solid dark back wall + dark inner side walls lining the slot
  box(b, M.dark(), 2.8, 6.4, 0, 11, -14.2, -13.9, 0);
  box(b, M.dark(), 2.8, 3.05, 0, 8.6, -14, -6.8, 0);
  box(b, M.dark(), 6.15, 6.4, 0, 10.4, -14, -6.8, 0);
  // a few lit windows on the two buildings (none inside the gap)
  const towerWin = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.2, 0.55), fog: false });
  const towerWin2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.95, 1.5), fog: false });
  for (const [wx, wy, wm] of [[0.4, 3.2, towerWin], [1.8, 5.6, towerWin2], [0.9, 7.4, towerWin],
      [7.5, 4.1, towerWin], [8.9, 6.8, towerWin], [8.0, 8.9, towerWin2]] as const) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.15), wm);
    w.position.set(wx, wy, -6.78); w.layers.set(NOINK); grp.add(w);
  }
  bulb(grp, 10.15, 11.15, -7.2, 0.13, new THREE.Color(3.2, 0.5, 0.4)); // warning light, right building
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
  // shadow zone (Aldy fix2: robot keluar dari bayangan gelap DI ANTARA GEDUNG): shadow
  // pools out of the gap between the two rooftop buildings; its front edge is the line
  // the mecha crosses into dusk light. Dark floor patch + gap veil, both NOINK.
  const shadowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.06, 0.11),
    transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const patchShape = new THREE.Shape();
  patchShape.moveTo(2.4, 14); patchShape.lineTo(6.8, 14); patchShape.lineTo(7.6, 1.6);
  patchShape.lineTo(0.6, 1.6); patchShape.closePath(); // shape y maps to -z: shadow spills from the gap mouth (z-14) to z-1.6
  const patch = new THREE.Mesh(new THREE.ShapeGeometry(patchShape), shadowMat);
  patch.rotation.x = -Math.PI / 2; patch.position.y = 0.06;
  patch.layers.set(NOINK); patch.renderOrder = 1; grp.add(patch);
  // gradient alpha so the shadow backdrop has no hard rectangle edge against the sky
  const grad = document.createElement("canvas"); grad.width = 256; grad.height = 64;
  const gtx = grad.getContext("2d")!;
  const lg = gtx.createLinearGradient(0, 0, 256, 0);
  lg.addColorStop(0, "rgba(10,12,24,0)"); lg.addColorStop(0.35, "rgba(10,12,24,0.62)");
  lg.addColorStop(1, "rgba(10,12,24,0.78)");
  gtx.fillStyle = lg; gtx.fillRect(0, 0, 256, 64);
  const vg = gtx.createLinearGradient(0, 0, 0, 64);
  vg.addColorStop(0, "rgba(0,0,0,1)"); vg.addColorStop(0.5, "rgba(0,0,0,0)");
  gtx.globalCompositeOperation = "destination-out"; gtx.fillStyle = vg; gtx.fillRect(0, 0, 256, 64);
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(17, 11),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(grad),
      transparent: true, depthWrite: false, fog: false }));
  backdrop.position.set(4.6, 4.6, -13.55); backdrop.scale.set(0.42, 1, 1); // veils only the gap slot backdrop.layers.set(NOINK); backdrop.renderOrder = 1;
  grp.add(backdrop);
  b.build(grp);
  return grp;
};

/** Connectors that make the four places ONE city: continuous road, two gates, street lamps,
 *  background houses, the building under the roof and the external staircase Arka climbs. */
const buildConnectors = (kit: Kit): THREE.Group => {
  const grp = new THREE.Group(), b = new Batch();
  ground(b, M.concrete(), -14, 68, -3.6, 5.2, 0.03, 4); // continuous road, clear above place grounds
  for (let x = -10; x < 66; x += 4) box(b, M.white(), x, x + 1.8, 0.045, 0.065, 0.75, 0.95, 0); // lane dashes
  ground(b, M.cobble(), 8, 13, -14, -3.6, 0.02, 4);
  ground(b, M.dirt(), 34, 38, -14, -3.6, 0.02, 4);
  // background houses stitching the skyline between places
  house(b, 13.5, -17, 0, 8, 7, 9, 3, 0); house(b, 40, -17.5, 0, 8.5, 7, 10, 5, 0);
  house(b, 63, -19, 0.3, 9, 8, 12, 1, 0);
  propAt(grp, kit, "tree_oak", 17, 0, -6, 6.5); propAt(grp, kit, "tree_fat", 36.5, 0, -6.5, 6);
  propAt(grp, kit, "tree_cone", 58.5, 0, -7, 7.5);
  // gates Arka runs through: pasar->proyek (x=12.5) and proyek->gang (x=38.5)
  for (const [gx, col] of [[12.5, M.teal()], [38.5, M.red()]] as const) {
    box(b, M.concrete(), gx - 0.35, gx + 0.35, 0, 5.4, -3.6, -2.9, 1);
    // no front post: it blocked the camera when Arka passed the gate
    box(b, col, gx - 0.45, gx + 0.45, 5.4, 6.15, -3.6, 3.2, 1);
    box(b, M.white(), gx - 0.5, gx + 0.5, 4.55, 5.35, -0.6, 1.8, 0); // blank sign board
    bulb(grp, gx, 5.05, -2.6, 0.14); bulb(grp, gx, 5.05, 2.8, 0.14);
  }
  // street lamps along the whole route
  for (const x of [-6, 6, 19, 32, 44, 56]) { propAt(grp, kit, "lantern", x, 0, -4.4, 3.8); bulb(grp, x, 3.6, -4.4, 0.15); }
  // building under the roof (roof slab local x65..95 at y=6) with lit windows
  const facade = lam("ep1_roofBld", () => ({ map: facadeHD("ep1_roofBldF", 18, 7, { wall: "#b7a58c", shutter: "#54626e", brick: true }) }));
  box(b, facade, 65, 93, 0, ROOF_Y - 0.06, -15, 1.55, 0); // front face BEHIND the staircase lane (z1.8+): Arka climbs outside the wall
  box(b, M.dark(), 70.2, 71.6, 0, 2.9, 1.55, 1.67, 0); // street door of the building
  bulb(grp, 70.9, 3.3, 1.9, 0.15);
  // external staircase gang->atap: 16 steps x59.5..67.5 rising 0->6 at z 1.8..4.6, railing outside
  for (let i = 0; i < 16; i++) {
    const x0 = 59.5 + i * 0.5, y1 = (i + 1) * (ROOF_Y / 16);
    box(b, M.concrete(), x0, x0 + 0.52, 0, y1, 1.8, 4.6, 1);
  }
  box(b, M.concrete(), 67.5, 70, ROOF_Y - 0.35, ROOF_Y - 0.03, 1.8, 4.6, 1); // landing, top below roof slab
  strut(b, M.steelDark(), V(59.4, 1.05, 4.55), V(67.6, ROOF_Y + 1.05, 4.55), 0.055); // handrail
  for (let i = 0; i <= 4; i++) {
    const x = 59.6 + i * 2, y = (x - 59.5) / 8 * ROOF_Y;
    strut(b, M.steelDark(), V(x, y, 4.55), V(x, y + 1.05, 4.55), 0.04);
  }
  crates(b, 57.8, 4.9, 3, 113);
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

// ---------- ONE connected journey beat (global frame 0..899) ----------
// Arka: pasar (0-85) -> gate/street -> proyek (160-300, beam) -> gate -> gang (375-470, BOHONG)
// -> street -> external stairs (545-610, climbs 0->6) -> atap (650-900, mecha). Nothing teleports:
// the liar walks in AND out, the beam stays on the slab, the mecha stays on the roof.
type Beat = { pose: ArkaPose; x: number; y: number; z: number; groundY: number; phase: number; blink: number; yaw: number;
  squash: number; stretch: number; beam: { v: number; x: number; y: number; tilt: number };
  bohong: number; mecha: number; mechaX: number; mechaZ: number; mechaShadow: number; glow: number;
  other: { v: boolean; x: number; y: number; z: number; yaw: number; phase: number; variant: number; walking: boolean } };
const NO_BEAM = { v: 0, x: 26.2, y: 10, tilt: 0 };
/** travel keyframes [frame, x, y, z]; smootherstep between stops, phase from distance */
// Route audited clear of walls/props (fix2, Aldy: "arkanya jalan nembus tembok"): front
// lane z~1.7 past the market stalls and project cart, into the slab from the front,
// out through the gang mouth with clearance from both wall faces and the exit crates,
// up the EXTERNAL staircase (building front face is behind it), then across the open
// roof lane. Every leg passes through a visible opening, never through a wall.
const TRAVEL: [number, number, number, number][] = [
  [0, -8.2, 0, 1.6], [45, -1.4, 0, 0.7], [85, -1.4, 0, 0.7],
  [118, 10.5, 0, 1.8], [145, 20.5, 0, 1.8], [160, 26.2, 0, 0], [300, 26.2, 0, 0],
  [332, 36.5, 0, 1.9], [375, 48.3, 0, 0.9], [470, 48.3, 0, 0.9],
  [508, 54.8, 0, 3.0], [545, 59.5, 0, 3.2], [610, 68, ROOF_Y, 3.2],
  [650, 78.4, ROOF_Y, -0.4], [900, 78.4, ROOF_Y, -0.4],
];
const travelAt = (f: number) => {
  let i = 0;
  while (i < TRAVEL.length - 2 && f > TRAVEL[i + 1][0]) i++;
  const [f0, x0, y0, z0] = TRAVEL[i], [f1, x1, y1, z1] = TRAVEL[i + 1];
  const u = smoother(seg(f, f0, f1));
  const x = mixN(x0, x1, u), y = mixN(y0, y1, u), z = mixN(z0, z1, u);
  // cumulative distance for run phase (stance foot planted): sum finished legs + current leg
  let dist = 0;
  for (let k = 0; k < i; k++) dist += Math.hypot(TRAVEL[k + 1][1] - TRAVEL[k][1], TRAVEL[k + 1][2] - TRAVEL[k][2]);
  dist += Math.hypot(x - x0, y - y0);
  const moving = Math.abs(x1 - x0) + Math.abs(y1 - y0) > 0.01 && f > f0 && f < f1;
  const yaw = Math.atan2(x1 - x0, (z1 - z0) + 4); // face travel direction, 3/4 to camera
  return { x, y, z, phase: dist / 2.85, moving, yaw };
};
const beatAt = (f: number): Beat => {
  const t = travelAt(f);
  const blink = (f >= 62 && f < 66) || (f >= 420 && f < 424) ? 1 : 0;
  let pose: ArkaPose = t.moving ? "run" : "stand";
  let y = t.y, squash = 1, stretch = 1;
  if (f >= 160 && f < 185) { const c = smoother(seg(f, 168, 185)); pose = "alert"; y = -0.09 * c; squash = 1 - 0.1 * c; stretch = 1 + 0.06 * c; }
  if (f >= 185 && f < 300) pose = "catch";
  if (f >= 185 && f < 225) { const u = seg(f, 185, 225); y = Math.sin(Math.PI * (0.5 - 0.5 * Math.cos(Math.PI * clamp01(u)))) * 1.35; }
  if (f >= 375 && f < 470) pose = f >= 398 ? "alert" : "stand";
  if (f >= 650) pose = "watch";
  // beam: hangs at crane hook, falls visibly, caught overhead, lowered onto slab, LEFT there
  let beam = NO_BEAM;
  if (f >= 150 && f < 200) { const u = seg(f, 150, 200); beam = { v: 1, x: 26.2, y: f < 165 ? 10.1 : mixN(10.1, 4.45, ((f - 165) / 35) ** 2), tilt: 0.06 * (1 - u) }; }
  else if (f >= 200 && f < 225) beam = { v: 1, x: 26.2, y: y + 3.1, tilt: 0.04 * Math.sin((f - 200) / 4) * Math.exp(-(f - 200) / 22) };
  else if (f >= 225 && f < 285) { const u = smoother(seg(f, 225, 285)); beam = { v: 1, x: mixN(26.2, 25.1, u), y: mixN(3.1, 0.305, u), tilt: 0.02 * u }; }
  else if (f >= 285) beam = { v: 1, x: 25.1, y: 0.305, tilt: 0.02 }; // sole on slab (slab top y=0.055), stays behind visibly
  // other person: shopper crosses pasar and exits left; the liar (mandor) walks in from
  // the gang exit FACING his travel direction, confronts Arka, then turns visibly and
  // flees the way he came, up the external staircase ahead of Arka, across the roof and
  // in through the bulkhead door. Yaw always matches movement (fix2: no walking backwards).
  let other: Beat["other"] = { v: false, x: 0, y: 0, z: -6.2, yaw: -1.25, phase: 0, variant: 1, walking: true };
  if (f < 175) { const u = seg(f, 10, 170); const x = mixN(9.5, -11, u);
    other = { v: true, x, y: 0, z: -6.2, yaw: -1.25, phase: (9.5 - x) / 2.4, variant: 1, walking: true }; }
  else if (f >= 330 && f < 645) {
    let x = 52.15, y = 0, z = -0.5, yaw = -1.25, walking = true, dist = 0;
    if (f < 395) { x = mixN(60.5, 52.15, smoother(seg(f, 330, 395))); yaw = -1.25; dist = 60.5 - x; }
    else if (f < 470) { walking = false; yaw = mixN(-1.25, -0.55, smoother(seg(f, 395, 418))); dist = 8.35; }
    else if (f < 508) { const u = smoother(seg(f, 470, 508));
      x = mixN(52.15, 56.8, u); z = mixN(-0.5, 2.6, u);
      yaw = mixN(-0.55, 1.3, smoother(seg(f, 470, 490))); dist = 8.35 + u * 5.6; }
    else if (f < 532) { const u = smoother(seg(f, 508, 532));
      x = mixN(56.8, 59.4, u); z = mixN(2.6, 3.2, u); yaw = 1.3; dist = 13.95 + u * 2.7; }
    else if (f < 588) { const u = smoother(seg(f, 532, 588));
      x = mixN(59.4, 67.9, u); y = mixN(0, ROOF_Y, u); z = 3.2; yaw = 1.3; dist = 16.65 + u * 10.4; }
    else if (f < 625) { const u = smoother(seg(f, 588, 625));
      x = mixN(67.9, 71.85, u); y = ROOF_Y; z = mixN(3.2, -4.5, u);
      yaw = Math.atan2(71.85 - 67.9, (-4.5 - 3.2) + 4); dist = 27.05 + u * 8.6; }
    else { const u = smoother(seg(f, 625, 645));
      x = 71.85; y = ROOF_Y; z = mixN(-4.5, -6.5, u); yaw = Math.PI; dist = 35.65 + u * 2; }
    other = { v: true, x, y, z, yaw, phase: dist / 2.6, variant: 4, walking };
  }
  const pop = f < 405 ? 0 : easeOutBack(seg(f, 405, 413)) * (1 + 0.04 * Math.sin((f - 405) / 3));
  const bohong = pop * (f < 470 ? 1 : Math.max(0, 1 - seg(f, 470, 500)));
  // mecha keluar dari bayangan gelap DI ANTARA GEDUNG (Aldy fix2): red sensor eye wakes
  // deep inside the dark gap between the two rooftop buildings first (650-690, body
  // near-black silhouette), then it steps forward-left out of the gap mouth across the
  // shadow edge into dusk light (690-800), feet planting on the roof; never pops/flys.
  const mecha = smoother(seg(f, 690, 800)); // step-out progress
  const mechaShadow = 1 - smoother(seg(f, 725, 800)); // stays swallowed until it nears the gap mouth
  const eyeWake = seg(f, 650, 685);
  return { pose, x: t.x, y, z: t.z, groundY: t.y, phase: t.phase, blink, yaw: t.yaw, squash, stretch, beam,
    bohong, mecha, mechaX: mixN(84.6, 82.7, mecha), mechaZ: mixN(-10.6, -4.5, mecha),
    mechaShadow, glow: (0.25 + 0.75 * eyeWake) * (0.55 + 0.45 * Math.sin(f / 4)), other };
};


// ---------- 3D volumetric characters (fix1: Aldy "buat jadi tampilan 3D, jangan 2D") ----------
// Original stylized humanoid from Three.js geometry: separate head/torso/arms/legs, jointed
// and animated. NOT voxel/blocky, human proportions with a slightly large head. Arka keeps
// teal hoodie / dark jeans / white sneakers. Origin = ground between the feet.
type Limb = { root: THREE.Group; joint: THREE.Group };
type HumanRig = { group: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  eyes: THREE.Mesh[]; armL: Limb; armR: Limb; legL: Limb; legR: Limb };
const solid = (name: string, col: string) => lam("ep1_3d_" + name, () => ({ color: col }));
const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: Mat,
  x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
};
const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14);
const ballGeo = (r: number) => new THREE.SphereGeometry(r, 20, 16);
const buildHuman = (o: { top: string; topDark: string; pants: string; shoes: string; skin: string; hair: string }): HumanRig => {
  const group = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 1.42; group.add(hips);
  const top = solid(o.top, o.top), topDark = solid(o.topDark, o.topDark), pants = solid(o.pants, o.pants),
    shoes = solid(o.shoes, o.shoes), skin = solid(o.skin, o.skin), hair = solid(o.hair, o.hair);
  const mkLeg = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 0.21, 0, 0); hips.add(root);
    part(root, capsule(0.165, 0.38), pants, 0, -0.34, 0); // thigh
    const joint = new THREE.Group(); joint.position.y = -0.68; root.add(joint);
    part(joint, capsule(0.13, 0.36), pants, 0, -0.31, 0); // shin
    part(joint, new THREE.BoxGeometry(0.25, 0.14, 0.5), shoes, 0, -0.66, 0.09); // sneaker
    part(joint, ballGeo(0.125), shoes, 0, -0.66, 0.33, 1, 0.62, 1); // toe
    part(joint, new THREE.BoxGeometry(0.27, 0.05, 0.54), solid("#d8d2c4", "#d8d2c4"), 0, -0.735, 0.09); // sole
    return { root, joint };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  part(hips, ballGeo(0.4), pants, 0, 0.02, 0, 1.02, 0.72, 0.8); // pelvis
  const torso = new THREE.Group(); torso.position.y = 0.06; hips.add(torso);
  part(torso, capsule(0.41, 0.52), top, 0, 0.46, 0, 1.06, 1, 0.8); // hoodie torso volume
  part(torso, new THREE.BoxGeometry(0.44, 0.3, 0.1), topDark, 0, 0.22, 0.32); // kangaroo pocket
  part(torso, new THREE.BoxGeometry(0.045, 0.72, 0.04), topDark, 0, 0.52, 0.345); // zipper
  part(torso, ballGeo(0.34), topDark, 0, 0.88, -0.3, 1.05, 0.8, 0.75); // hood behind neck
  for (const sd of [-1, 1]) {
    const ds = part(torso, new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8), solid("#e8e2d2", "#e8e2d2"), sd * 0.11, 0.68, 0.36);
    ds.rotation.x = 0.12;
  }
  const mkArm = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 0.5, 0.8, 0); torso.add(root);
    part(root, ballGeo(0.19), top, 0, 0, 0); // shoulder
    part(root, capsule(0.135, 0.32), top, 0, -0.28, 0); // upper arm sleeve
    const joint = new THREE.Group(); joint.position.y = -0.56; root.add(joint);
    part(joint, capsule(0.11, 0.3), top, 0, -0.24, 0); // forearm sleeve
    part(joint, ballGeo(0.13), skin, 0, -0.54, 0, 0.9, 1.05, 0.9); // hand
    return { root, joint };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  const head = new THREE.Group(); head.position.y = 1.06; torso.add(head);
  part(head, new THREE.CylinderGeometry(0.14, 0.16, 0.24, 12), skin, 0, -0.12, 0); // neck
  part(head, ballGeo(0.41), skin, 0, 0.22, 0, 0.94, 1.02, 0.92); // head volume
  part(head, ballGeo(0.43), hair, 0, 0.36, -0.05, 0.98, 0.78, 0.96); // hair cap
  part(head, ballGeo(0.3), hair, 0.08, 0.48, 0.2, 1.15, 0.5, 0.8); // swept fringe
  const eyes = [-1, 1].map((sd) => part(head, ballGeo(0.045), solid("#17141c", "#17141c"), sd * 0.145, 0.24, 0.365, 1, 1.25, 0.6));
  part(head, ballGeo(0.05), skin, 0, 0.13, 0.39, 0.8, 1, 0.8); // nose
  part(head, new THREE.BoxGeometry(0.16, 0.028, 0.03), solid("#8a4a3a", "#8a4a3a"), 0, -0.02, 0.375); // mouth
  for (const sd of [-1, 1]) part(head, ballGeo(0.09), skin, sd * 0.39, 0.2, 0, 0.45, 0.8, 0.7); // ears
  group.scale.setScalar(0.88); // ~2.65 m tall in scene units, feet soles at y~0
  return { group, hips, torso, head, eyes, armL, armR, legL, legR };
};
const poseHuman = (r: HumanRig, pose: ArkaPose | "walk", phase: number, f: number, blink: number) => {
  const sw = Math.sin(2 * Math.PI * phase), cw = Math.cos(2 * Math.PI * phase);
  r.hips.position.y = 1.42; r.hips.rotation.set(0, 0, 0); r.torso.rotation.set(0, 0, 0); r.head.rotation.set(0, 0, 0);
  for (const e of r.eyes) e.scale.y = blink ? 0.15 : 1.25;
  const setLimb = (l: Limb, rx: number, rz: number, jx: number) => { l.root.rotation.set(rx, 0, rz); l.joint.rotation.set(jx, 0, 0); };
  if (pose === "run" || pose === "walk") {
    const k = pose === "run" ? 1 : 0.55;
    setLimb(r.legL, -sw * 0.85 * k, 0.03, 0.3 + 0.95 * Math.max(0, -cw) * k);
    setLimb(r.legR, sw * 0.85 * k, -0.03, 0.3 + 0.95 * Math.max(0, cw) * k);
    setLimb(r.armL, sw * 0.75 * k, 0.16, -1.05 * k);
    setLimb(r.armR, -sw * 0.75 * k, -0.16, -1.05 * k);
    r.hips.position.y = 1.42 + 0.07 * Math.abs(cw) * k;
    r.torso.rotation.x = -0.17 * k; r.head.rotation.x = 0.1 * k;
  } else if (pose === "catch") {
    setLimb(r.legL, -0.32, 0.1, 0.42); setLimb(r.legR, 0.28, -0.1, 0.3);
    setLimb(r.armL, Math.PI - 0.38, 0.34, -0.18); setLimb(r.armR, Math.PI - 0.38, -0.34, -0.18);
    r.head.rotation.x = -0.34; r.torso.rotation.x = 0.06;
  } else if (pose === "alert") {
    setLimb(r.legL, -0.18, 0.07, 0.3); setLimb(r.legR, 0.14, -0.07, 0.24);
    setLimb(r.armL, -0.85, 0.3, -0.55); setLimb(r.armR, -0.85, -0.3, -0.55);
    r.hips.position.y = 1.36; r.head.rotation.z = 0.07;
  } else if (pose === "watch") {
    setLimb(r.legL, -0.06, 0.05, 0.1); setLimb(r.legR, 0.06, -0.05, 0.1);
    setLimb(r.armL, -0.5, 0.42, -1.15); setLimb(r.armR, -0.42, -0.42, -1.25);
    r.head.rotation.y = 0.45;
  } else {
    const idle = Math.sin(f / 9) * 0.035;
    setLimb(r.legL, -0.04, 0.045, 0.07); setLimb(r.legR, 0.04, -0.045, 0.07);
    setLimb(r.armL, idle, 0.13, -0.16); setLimb(r.armR, -idle, -0.13, -0.16);
    r.hips.position.y = 1.42 + Math.sin(f / 7) * 0.012;
  }
};
/** 3D steel I-beam with volume: two flanges + web + rivets. Origin at centre, sole y=-0.25. */
const buildBeam3D = (): THREE.Group => {
  const g = new THREE.Group();
  const steel = solid("#7d8894", "#7d8894"), dark = solid("#59636e", "#59636e"), lite = solid("#a7b2bd", "#a7b2bd");
  part(g, new THREE.BoxGeometry(2.9, 0.13, 0.58), lite, 0, 0.185, 0);
  part(g, new THREE.BoxGeometry(2.9, 0.13, 0.58), dark, 0, -0.185, 0);
  part(g, new THREE.BoxGeometry(2.9, 0.26, 0.13), steel, 0, 0, 0);
  for (let i = 0; i < 6; i++) for (const sd of [-1, 1])
    part(g, ballGeo(0.045), dark, -1.2 + i * 0.48, 0, sd * 0.075, 1, 1, 0.6);
  return g;
};
type MechaRig = { group: THREE.Group; legL: Limb; legR: Limb; armL: Limb; armR: Limb;
  head: THREE.Group; eyeMat: THREE.MeshBasicMaterial; coreMat: THREE.MeshBasicMaterial;
  mats: { mat: THREE.MeshLambertMaterial; base: THREE.Color }[] };
/** Original full-body 3D mecha: armoured legs with flat feet, pelvis, chest, pauldrons,
 *  jointed arms with claws, helm with one sensor slit (no face). Origin = ground. */
const buildMecha3D = (): MechaRig => {
  const group = new THREE.Group();
  // unique material keys so the shadow-emergence darkening never touches other cast
  const body = solid("mechaBody", "#232b45"), edge = solid("mechaEdge", "#3d4a70"), dark = solid("mechaDark", "#161b2b"),
    rim = solid("mechaRim", "#7183b3"), joint = solid("mechaJoint", "#0d1019");
  const mats = [body, edge, dark, rim, joint].map((m) => {
    const mat = m as unknown as THREE.MeshLambertMaterial;
    return { mat, base: mat.color.clone() };
  });
  const mkLeg = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 0.78, 2.05, 0); group.add(root);
    part(root, new THREE.BoxGeometry(0.78, 1.05, 0.95), side < 0 ? dark : body, 0, -0.52, 0); // thigh armour
    part(root, new THREE.BoxGeometry(0.6, 0.8, 0.18), edge, 0, -0.5, 0.52);
    const j = new THREE.Group(); j.position.y = -1.05; root.add(j);
    const disc = part(j, new THREE.CylinderGeometry(0.34, 0.34, 0.82, 18), joint, 0, 0, 0);
    disc.rotation.z = Math.PI / 2; // knee disc
    part(j, new THREE.BoxGeometry(0.66, 0.95, 0.8), side < 0 ? dark : body, 0, -0.52, -0.02); // shin
    part(j, new THREE.BoxGeometry(0.48, 0.72, 0.16), rim, 0, -0.5, 0.42);
    const piston = part(j, new THREE.CylinderGeometry(0.07, 0.07, 0.95, 10), rim, side * 0.42, -0.45, -0.3);
    piston.rotation.x = 0.1;
    part(j, new THREE.BoxGeometry(1.02, 0.26, 1.72), edge, 0, -0.87, 0.22); // wide flat foot, sole y=0 world
    part(j, new THREE.BoxGeometry(1.06, 0.09, 1.78), joint, 0, -0.985, 0.22); // sole plate
    return { root, joint: j };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  part(group, new THREE.BoxGeometry(1.85, 0.72, 1.05), dark, 0, 2.28, 0); // pelvis
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.35, 0.3), fog: false });
  part(group, ballGeo(0.17), coreMat as unknown as Mat, 0, 2.3, 0.56);
  const torso = new THREE.Group(); torso.position.y = 2.6; group.add(torso);
  const chest = part(torso, new THREE.CylinderGeometry(1.28, 0.92, 1.65, 4), body, 0, 0.82, 0, 1.12, 1, 0.72);
  chest.rotation.y = Math.PI / 4;
  part(torso, new THREE.BoxGeometry(1.7, 1.05, 0.34), edge, 0, 0.98, 0.62); // chest plate
  part(torso, ballGeo(0.24), coreMat as unknown as Mat, 0, 1.02, 0.84); // chest core
  for (const sd of [-1, 1]) part(torso, new THREE.BoxGeometry(0.5, 0.14, 0.1), joint, sd * 0.55, 0.42, 0.66);
  const mkArm = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 1.42, 1.42, 0); torso.add(root);
    part(root, ballGeo(0.62), edge, side * 0.18, 0.18, 0, 1.15, 0.85, 1.05); // pauldron
    part(root, new THREE.BoxGeometry(0.58, 0.95, 0.68), side < 0 ? dark : body, side * 0.1, -0.55, 0);
    const j = new THREE.Group(); j.position.set(side * 0.1, -1.05, 0); root.add(j);
    part(j, ballGeo(0.3), joint, 0, 0, 0); // elbow
    part(j, new THREE.BoxGeometry(0.66, 1.0, 0.76), side < 0 ? dark : body, 0, -0.55, 0); // forearm
    part(j, new THREE.BoxGeometry(0.5, 0.7, 0.16), rim, 0, -0.52, 0.42);
    for (let k = -1; k <= 1; k++) {
      const claw = part(j, new THREE.ConeGeometry(0.13, 0.62, 10), edge, k * 0.3, -1.32, 0.08);
      claw.rotation.x = Math.PI + 0.25; // claw fingers pointing down/forward
    }
    return { root, joint: j };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  const head = new THREE.Group(); head.position.y = 1.86; torso.add(head);
  part(head, new THREE.CylinderGeometry(0.34, 0.42, 0.4, 14), dark, 0, -0.18, 0); // neck
  part(head, ballGeo(0.62), body, 0, 0.34, 0, 0.92, 1.02, 0.95); // helm volume
  part(head, new THREE.BoxGeometry(1.12, 0.3, 0.5), edge, 0, 0.62, 0.34); // brow plate
  part(head, new THREE.ConeGeometry(0.3, 0.85, 4), edge, 0, 1.12, -0.05, 0.5, 1, 1.4); // crest fin
  for (const sd of [-1, 1]) {
    part(head, new THREE.BoxGeometry(0.24, 0.62, 0.7), edge, sd * 0.56, 0.12, 0.08); // cheek guard
    const ant = part(head, new THREE.CylinderGeometry(0.035, 0.05, 1.05, 8), rim, sd * 0.72, 0.95, -0.1);
    ant.rotation.z = -sd * 0.42;
    part(head, ballGeo(0.09), coreMat as unknown as Mat, sd * 0.94, 1.42, -0.1);
  }
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.45, 0.38), fog: false });
  part(head, new THREE.BoxGeometry(0.92, 0.2, 0.14), joint, 0, 0.34, 0.54); // sensor housing
  part(head, new THREE.BoxGeometry(0.8, 0.085, 0.06), eyeMat as unknown as Mat, 0, 0.34, 0.62); // sensor slit
  part(head, new THREE.BoxGeometry(0.42, 0.34, 0.3), dark, 0, -0.18, 0.42); // chin vent
  return { group, legL, legR, armL, armR, head, eyeMat, coreMat, mats };
};
const MECHA_SHADOW_COL = new THREE.Color(0.012, 0.014, 0.03); // near-black blue silhouette
const poseMecha = (m: MechaRig, step: number, moving: boolean, glow: number, shadow = 0) => {
  // body swallowed by shadow first; only the red sensor eye/core stay lit (eyes first)
  for (const { mat, base } of m.mats) mat.color.copy(base).lerp(MECHA_SHADOW_COL, shadow);
  const sw = moving ? Math.sin(step * Math.PI * 5) : 0;
  m.legL.root.rotation.x = -sw * 0.17; m.legR.root.rotation.x = sw * 0.17;
  m.legL.joint.rotation.x = 0.1 + 0.22 * Math.max(0, -Math.cos(step * Math.PI * 5)) * (moving ? 1 : 0);
  m.legR.joint.rotation.x = 0.1 + 0.22 * Math.max(0, Math.cos(step * Math.PI * 5)) * (moving ? 1 : 0);
  m.armL.root.rotation.set(sw * 0.12, 0, 0.14); m.armR.root.rotation.set(-sw * 0.12, 0, -0.14);
  m.armL.joint.rotation.x = -0.22; m.armR.joint.rotation.x = -0.22;
  m.head.rotation.y = -0.3 + Math.sin(step * 2) * 0.04;
  const k = 0.55 + glow * 0.75;
  m.eyeMat.color.setRGB(3.2 * k, 0.45 * k, 0.38 * k);
  m.coreMat.color.setRGB(2.4 * k, 0.35 * k, 0.3 * k);
};


// ---------- crowd (Aldy: "orang-orangnya kurang ramai") ----------
// Living 3D townsfolk/workers on visible entry/exit routes: market lanes both ways,
// browsers at stalls, road walkers, helmeted project workers who react to the beam,
// and only a couple of distant figures in the night alley (gang stays quiet/mysterious).
// Nobody pops in/out: walkers loop between off-screen ends, feet phase-locked to travel
// distance (contact, no skating), lanes stay behind Arka's lane so action/subtitle clear.
type CrowdMember = { rig: HumanRig; blob: THREE.Mesh; kind: "lane" | "stand" | "reactL" | "reactR" | "door";
  min: number; max: number; start: number; dir: number; speed: number; z: number; yaw: number; scale: number; seed: number };
const CROWD_LOOKS = [
  { top: "#c2453a", topDark: "#9c352c", pants: "#3a3f52", shoes: "#f4f1ea", skin: "#f0bd8f", hair: "#23202a" },
  { top: "#3a7ab6", topDark: "#2c5f8c", pants: "#4a4238", shoes: "#3a2e26", skin: "#e8b088", hair: "#17141c" },
  { top: "#e8a13a", topDark: "#c47f24", pants: "#2e4a5a", shoes: "#f4f1ea", skin: "#c98a5e", hair: "#2a201a" },
  { top: "#7a4a8c", topDark: "#5f386e", pants: "#33384a", shoes: "#2c2622", skin: "#f5c9a0", hair: "#3a2a1e" },
  { top: "#4c9a37", topDark: "#3a7a2b", pants: "#5a4a38", shoes: "#f4f1ea", skin: "#e8b088", hair: "#23202a" },
  { top: "#d96a8c", topDark: "#b44e6e", pants: "#3a4a6e", shoes: "#ffffff", skin: "#f0bd8f", hair: "#17141c" },
  { top: "#e8e2d2", topDark: "#c9c0aa", pants: "#6e3a3a", shoes: "#4a3a30", skin: "#c98a5e", hair: "#2a201a" },
  { top: "#2a8c8c", topDark: "#1f6e6e", pants: "#2e3a52", shoes: "#f4f1ea", skin: "#f5c9a0", hair: "#3a2a1e" },
];
const WORKER_LOOKS = [
  { top: "#e07b2a", topDark: "#b95f1c", pants: "#3a4252", shoes: "#33302c", skin: "#e8b088", hair: "#23202a" },
  { top: "#f2c13a", topDark: "#d9a424", pants: "#2e3a52", shoes: "#33302c", skin: "#c98a5e", hair: "#17141c" },
  { top: "#e07b2a", topDark: "#b95f1c", pants: "#4a4238", shoes: "#33302c", skin: "#f0bd8f", hair: "#2a201a" },
];
const buildCrowd = () => {
  const group = new THREE.Group();
  const blobGeo = new THREE.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x1c2036, transparent: true, opacity: 0.2, depthWrite: false, fog: false });
  const members: CrowdMember[] = [];
  let n = 0;
  const add = (kind: CrowdMember["kind"], look: typeof CROWD_LOOKS[number],
    o: Partial<CrowdMember> & { helmet?: string; bag?: string }) => {
    const rig = buildHuman(look);
    rig.group.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.receiveShadow = false; });
    if (o.helmet) { // safety helmet: flattened dome + brim on the head
      part(rig.head, ballGeo(0.45), solid("helm" + o.helmet, o.helmet), 0, 0.42, -0.02, 1, 0.62, 1);
      part(rig.head, new THREE.CylinderGeometry(0.5, 0.52, 0.06, 18), solid("helm" + o.helmet, o.helmet), 0, 0.4, -0.02);
    }
    if (o.bag) part(rig.armR.joint, new THREE.BoxGeometry(0.3, 0.42, 0.16), solid("bag" + o.bag, o.bag), 0.05, -0.82, 0.05);
    const blob = new THREE.Mesh(blobGeo, blobMat);
    blob.renderOrder = 1; blob.layers.set(NOINK); blob.scale.set(1.25, 1, 0.65);
    group.add(rig.group, blob);
    members.push({ rig, blob, kind, min: -13, max: 13, start: 0, dir: 1, speed: 0.9, z: -5, yaw: 0,
      scale: 0.85, seed: n * 37.7, ...o });
    n++;
  };
  // pasar: six walkers in lanes behind Arka, both directions, varied speed/look/bags
  const lanes: [number, number, number, number][] = [ // z, dir, speed, start
    [-3.1, 1, 1.05, -8], [-4.3, -1, 0.9, 6], [-5.7, 1, 0.8, -3],
    [-6.9, -1, 1.15, 10], [-8.7, 1, 0.7, 0], [-2.4, -1, 1.2, 3],
  ];
  lanes.forEach(([z, dir, speed, start], i) =>
    add("lane", CROWD_LOOKS[i % CROWD_LOOKS.length], { z, dir, speed, start, scale: 0.82 + (i % 3) * 0.045,
      bag: i % 2 ? ["#c2453a", "#3a7ab6", "#e8a13a"][i % 3] : undefined }));
  // pasar: browsers at stalls + vendor behind the red stall (idle sway, facing goods)
  add("stand", CROWD_LOOKS[5], { start: -4.1, z: -3.1, yaw: -0.65, scale: 0.84, bag: "#7a4a8c" });
  add("stand", CROWD_LOOKS[2], { start: 4.7, z: -3.7, yaw: 0.6, scale: 0.88 });
  add("stand", CROWD_LOOKS[0], { start: -5.5, z: -5.9, yaw: 0.35, scale: 0.86 });
  // jalan penghubung pasar->proyek: two walkers on the back lane (wrap ends off-screen)
  add("lane", CROWD_LOOKS[3], { min: -12, max: 37, start: 14, dir: 1, speed: 1.0, z: -5.4, scale: 0.85, bag: "#4c9a37" });
  add("lane", CROWD_LOOKS[6], { min: -12, max: 37, start: 30, dir: -1, speed: 0.9, z: -6.3, scale: 0.83 });
  // proyek: helmeted workers — two on routes, two reacting at the slab, one at the warehouse door
  add("lane", WORKER_LOOKS[0], { min: 16, max: 36, start: 20, dir: 1, speed: 0.85, z: -9.8, scale: 0.87, helmet: "#f2c13a" });
  add("lane", WORKER_LOOKS[1], { min: 16, max: 36, start: 33, dir: -1, speed: 0.75, z: -10.9, scale: 0.85, helmet: "#e07b2a" });
  add("reactL", WORKER_LOOKS[2], { start: 22.7, z: -2.7, scale: 0.88, helmet: "#f2c13a" });
  add("reactR", WORKER_LOOKS[0], { start: 30.3, z: -3.3, scale: 0.86, helmet: "#e8e2d2" });
  add("door", WORKER_LOOKS[1], { start: 25.4, z: -9.5, scale: 0.85, helmet: "#f2c13a" });
  // gang malam: only two distant slow figures — tetap sepi dan misterius
  add("lane", CROWD_LOOKS[3], { min: 40, max: 60, start: 46, dir: 1, speed: 0.5, z: -18.5, scale: 0.84 });
  add("lane", CROWD_LOOKS[1], { min: 40, max: 60, start: 55, dir: -1, speed: 0.45, z: -20.5, scale: 0.82 });
  return { group, members };
};
const updateCrowd = (crowd: ReturnType<typeof buildCrowd>, f: number, jf: number) => {
  for (const m of crowd.members) {
    let x = m.start, z = m.z, yaw = m.yaw, pose: ArkaPose | "walk" = "stand", phase = 0;
    if (m.kind === "lane") {
      const span = m.max - m.min, travelled = m.speed * (f / 30);
      x = m.min + (((m.start - m.min + m.dir * travelled) % span) + span) % span;
      pose = "walk"; phase = travelled / 2.4 + m.seed;
      yaw = m.dir > 0 ? 1.25 : -1.25;
    } else if (m.kind === "stand") {
      yaw = m.yaw + Math.sin(f / 55 + m.seed) * 0.14; // browsing sway
    } else if (m.kind === "door") { // walks out of the warehouse door and back in, visibly
      const u = Math.abs(((f / (30 * 13) + m.seed) % 2) - 1); // triangle 0..1
      z = -11.6 + u * 4.4; pose = "walk"; phase = (f / 30) * 0.62 / 2.4 + m.seed;
      yaw = ((f / (30 * 13) + m.seed) % 2) < 1 ? 2.9 : 0.15;
    } else { // slab workers react to the falling beam, then edge closer to inspect
      const side = m.kind === "reactL" ? -1 : 1;
      const back = smoother(seg(jf, 163, 195)), inspect = smoother(seg(jf, 300, 345));
      x = m.start + side * back * 1.1 - side * inspect * 1.7;
      pose = jf < 163 ? "stand" : jf < 300 ? "alert" : "watch";
      yaw = side < 0 ? 1.05 : -1.05; // face Arka / the beam
    }
    poseHuman(m.rig, pose, phase, f + m.seed * 10, 0);
    m.rig.group.position.set(x, -0.03, z);
    m.rig.group.rotation.y = yaw;
    m.rig.group.scale.setScalar(m.scale);
    m.blob.position.set(x, 0.085, z + 0.05);
  }
};

/** blended light between place presets as Arka crosses the connectors (no hard cuts) */
const lightAt = (x: number) => {
  let i = 0;
  while (i < 2 && x > PLACE_X[i + 1]) i++;
  const c0 = PLACE_X[i], c1 = PLACE_X[i + 1];
  const t = smoother(clamp01((x - (c0 + 9)) / Math.max(1, c1 - c0 - 18)));
  const A = PLACE_LIGHTS[i], B = PLACE_LIGHTS[i + 1];
  const arr = (a: number[], b: number[]) => a.map((v, k) => mixN(v, b[k], t));
  const col = (a: string, b: string) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  const P = A.preset, Q = B.preset;
  return { t, i, grade: (t < 0.5 ? A : B).grade, night: (i === 1 ? t : i === 2 ? 1 - t : 0),
    sky: A.sky.map((h, k) => "#" + col(h, B.sky[k]).getHexString()),
    fog: "#" + col(A.fog, B.fog).getHexString(),
    fogNear: mixN(A.fogNear, B.fogNear, t), fogFar: mixN(A.fogFar, B.fogFar, t),
    sunDir: A.sunDir.clone().lerp(B.sunDir, t).normalize(),
    preset: { ...P, lit: arr(P.lit, Q.lit), shade: arr(P.shade, Q.shade), lift: arr(P.lift, Q.lift),
      mid: arr(P.mid, Q.mid), rim: arr(P.rim, Q.rim), charTint: arr(P.charTint, Q.charTint),
      sideTint: arr(P.sideTint, Q.sideTint), term: mixN(P.term, Q.term, t), lambert: mixN(P.lambert, Q.lambert, t),
      sideK: mixN(P.sideK, Q.sideK, t), rimK: mixN(P.rimK, Q.rimK, t), charShade: mixN(P.charShade, Q.charShade, t),
      charGrad: mixN(P.charGrad, Q.charGrad, t), bodyGrad: mixN(P.bodyGrad, Q.bodyGrad, t),
      sunI: mixN(P.sunI, Q.sunI, t), hemiI: mixN(P.hemiI, Q.hemiI, t),
      bias: mixN(P.bias, Q.bias, t), normalBias: mixN(P.normalBias, Q.normalBias, t),
      sunCol: "#" + col(P.sunCol, Q.sunCol).getHexString(),
      sky: "#" + col(P.sky, Q.sky).getHexString(), ground: "#" + col(P.ground, Q.ground).getHexString() } };
};

const Inner: React.FC<{ kit: Kit; preview: PreviewToggles; journeyFrame?: number }> = ({ kit, preview, journeyFrame }) => {
  const f = useCurrentFrame();
  const jf = journeyFrame ?? f; // episode time-warp: dwell holds stretch journey beats
  const { camera, scene } = useThree();
  const a = beatAt(jf);
  const L = lightAt(a.x);
  const rig = useMemo(() => {
    const root = new THREE.Group();
    const places = [buildPasar(kit), buildProyek(kit), buildGang(kit), buildAtap(kit)];
    places.forEach((pl, i) => { pl.position.set(PLACE_X[i], i === 3 ? ROOF_Y : 0, 0); root.add(pl); });
    root.add(buildConnectors(kit));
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
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: dayMaps[i % 4], color: new THREE.Color(1.08, 1.08, 1.08), transparent: true, depthWrite: false, fog: false }));
      const w = 62 + (i % 4) * 16;
      m.position.set(-30 + i * 18, 42 + (i % 4) * 13, -190 - (i % 3) * 40);
      m.scale.set(w, w / 2, 1); m.layers.set(NOINK);
      clouds.push(m); root.add(m);
    }
    // 3D volumetric cast (no flat cards for people/beam/mecha any more)
    const arka3d = buildHuman({ top: "#1f6f6b", topDark: "#17514e", pants: "#2e3a52", shoes: "#f4f1ea", skin: "#f0bd8f", hair: "#23202a" });
    const other3d = buildHuman({ top: "#8c3a4a", topDark: "#6e2c3a", pants: "#3a3f4a", shoes: "#4a3a30", skin: "#e8b088", hair: "#2a201a" });
    const beam3d = buildBeam3D();
    const mecha3d = buildMecha3D();
    root.add(arka3d.group, other3d.group, beam3d, mecha3d.group);
    const crowd = buildCrowd(); root.add(crowd.group);
    return { root, places, sky, skyMat, sun, hemi, clouds, dayMaps, goldMaps, arka3d, other3d, beam3d, mecha3d, crowd,
      pool: new Pool(), bohong: new FxCard(root), blob: new FxCard(root),
      otherBlob: new FxCard(root), beamBlob: new FxCard(root), mechaBlob: new FxCard(root) };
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
  fx.atm.ao = ATMOSPHERE_DEFAULTS.ao;
  fx.atm.rays = mixN(ATMOSPHERE_DEFAULTS.rays, 0.08, L.night);
  fx.atm.vignette = ATMOSPHERE_DEFAULTS.vignette;
  fx.atm.haze = mixN(ATMOSPHERE_DEFAULTS.haze, 0.15, L.night);
  fx.atm.timeF = f;

  // blended light rig (Tahap 2/3 uniforms on, preset morphs along the route)
  const P = L.preset;
  TONE.uStage2.value = 1; TONE.uStage3.value = 1;
  TONE.uLitCol.value.set(P.lit[0], P.lit[1], P.lit[2]);
  TONE.uShadeCol.value.set(P.shade[0], P.shade[1], P.shade[2]);
  TONE.uShadeLift.value.set(P.lift[0], P.lift[1], P.lift[2]);
  TONE.uLambert.value = P.lambert; TONE.uSideK.value = P.sideK; TONE.uTerm.value = P.term;
  TONE.uBounce.value.set(...LOOK[L.grade].bounce); TONE.uSat.value = LOOK[L.grade].sat;
  TONE.uMidCol.value.set(P.mid[0], P.mid[1], P.mid[2]);
  TONE.uRimCol.value.set(P.rim[0], P.rim[1], P.rim[2]); TONE.uRimK.value = P.rimK;
  CHAR.uCharTint.value.set(P.charTint[0], P.charTint[1], P.charTint[2]);
  CHAR.uCharShade.value = P.charShade; CHAR.uGrad.value = P.charGrad;
  CHAR.uBodyGrad.value = P.bodyGrad;
  CHAR.uSideTint.value.set(P.sideTint[0], P.sideTint[1], P.sideTint[2]);
  // camera follows Arka through the connected city, slight orbit so 3D volume reads
  const cam = camera as THREE.PerspectiveCamera;
  cam.layers.enable(NOINK);
  const orbit = Math.sin(f / 140) * 2.2;
  // roof reveal: camera eases right so Arka (left) AND the shadow/tank (right) share
  // the frame; the sensor eye waking in the shadow must be visible, not off-frame
  const roofBlend = smoother(seg(jf, 635, 695));
  const look = V(mixN(a.x + 1.0, 81.6, roofBlend), a.groundY + 2.65, -5);
  cam.position.set(mixN(a.x + 0.6 + orbit, 81.2 + orbit * 0.15, roofBlend), a.groundY + 3.9, 16.8);
  cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = 42; cam.near = 1.2; cam.far = 750; // tight near/far: floor depth precision (anti z-fight)
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  rig.sky.position.copy(cam.position);
  L.sky.forEach((h, i) => untone(h, rig.skyMat.uniforms["c" + i].value));
  rig.skyMat.uniforms.e.value.set(...[3, 8, 16, 40].map((d) => THREE.MathUtils.degToRad(d)));
  scene.fog = new THREE.Fog(untone(L.fog, new THREE.Color()), L.fogNear, L.fogFar);
  scene.background = null;
  rig.sun.color.set(P.sunCol); rig.sun.intensity = P.sunI;
  // snap the shadow frustum centre to whole shadow texels (in light space) so the
  // shadow map does not swim across the floor as the camera/look target glides
  const texel = 56 / (preview.enabled ? preview.shadowMapSize : 4096);
  const lu = V(0, 1, 0).cross(L.sunDir).normalize(), lv = L.sunDir.clone().cross(lu).normalize();
  const snapped = look.clone()
    .addScaledVector(lu, Math.round(look.dot(lu) / texel) * texel - look.dot(lu))
    .addScaledVector(lv, Math.round(look.dot(lv) / texel) * texel - look.dot(lv));
  rig.sun.position.copy(snapped).addScaledVector(L.sunDir, 90); rig.sun.target.position.copy(snapped);
  const sc = rig.sun.shadow.camera;
  sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 50; sc.far = 135; sc.updateProjectionMatrix();
  rig.sun.shadow.bias = P.bias; rig.sun.shadow.normalBias = P.normalBias * 2;
  rig.hemi.color.set(P.sky); rig.hemi.groundColor.set(P.ground); rig.hemi.intensity = P.hemiI;
  rig.clouds.forEach((m, i) => {
    m.visible = L.night < 0.85;
    (m.material as THREE.MeshBasicMaterial).map = (L.grade === "day" ? rig.dayMaps : rig.goldMaps)[i % 4];
    (m.material as THREE.MeshBasicMaterial).opacity = 1 - L.night;
    m.lookAt(cam.position.x, m.position.y, cam.position.z);
  });
  gradeFor(fx.grade, L.grade);
  fx.lens.focus = cam.position.distanceTo(look); fx.lens.cInf = 0.55;
  fx.grain.seed = f;
  noInkFallback(rig.root);

  // ---- 3D cast placement ----
  poseHuman(rig.arka3d, a.pose, a.phase, f, a.blink);
  rig.arka3d.group.visible = true;
  rig.arka3d.group.position.set(a.x, a.y - 0.03, a.z);
  rig.arka3d.group.rotation.y = a.pose === "run" ? a.yaw : a.pose === "alert" ? 0.55 : a.pose === "watch" ? 0.75 : a.pose === "catch" ? 0.12 : 0.18;
  rig.arka3d.group.scale.set(0.88 * a.stretch, 0.88 * a.squash, 0.88);
  rig.blob.r = rig.pool.req("blob|contact|arka", 128, 128, 1, (p) => fxContact(p, "#3a4066"));
  rig.blob.mesh.visible = true;
  rig.blob.mesh.position.set(a.x, a.groundY + 0.085, a.z + 0.05);
  rig.blob.mesh.rotation.set(-Math.PI / 2, 0, 0);
  const air = Math.max(0, a.y - a.groundY);
  const bs = (a.pose === "run" ? 2.0 : 1.3) * Math.max(0.45, 1 - air * 0.35);
  rig.blob.mesh.scale.set(bs, bs * 0.52, 1);
  // secondary person walks in/out visibly (shopper, then liar)
  rig.other3d.group.visible = a.other.v;
  if (a.other.v) {
    poseHuman(rig.other3d, a.other.walking ? "walk" : "alert", a.other.phase, f, 0);
    rig.other3d.group.position.set(a.other.x, a.other.y - 0.03, a.other.z);
    rig.other3d.group.rotation.y = a.other.yaw; // body/face always along travel (fix2)
  }
  rig.otherBlob.r = rig.pool.req("blob|contact|other", 128, 128, 1, (p) => fxContact(p, "#3a4066"));
  rig.otherBlob.mesh.visible = a.other.v;
  rig.otherBlob.mesh.position.set(a.other.x, a.other.y + 0.085, a.other.z + 0.05);
  rig.otherBlob.mesh.rotation.set(-Math.PI / 2, 0, 0);
  rig.otherBlob.mesh.scale.set(1.4, 0.75, 1);
  updateCrowd(rig.crowd, f, jf);
  // 3D beam: falls from crane hook, caught in both hands, lowered sole-first onto the slab
  rig.beam3d.visible = a.beam.v > 0.02;
  rig.beam3d.position.set(a.beam.x, a.beam.y, 0.12);
  rig.beam3d.rotation.set(0, 0.08, a.beam.tilt);
  rig.beamBlob.r = rig.pool.req("blob|contact|beam", 128, 128, 1, (p) => fxContact(p, "#2e3248"));
  rig.beamBlob.mesh.visible = a.beam.v > 0.02 && a.beam.y < 1.6;
  rig.beamBlob.mesh.position.set(a.beam.x, 0.09, -0.3);
  rig.beamBlob.mesh.rotation.set(-Math.PI / 2, 0, 0);
  rig.beamBlob.mesh.scale.set(3.3, 0.85, 1);
  // BOHONG label: the ONLY sudden appearance, hugging the liar's head (head top ~2.62 m)
  rig.bohong.mesh.visible = a.bohong > 0.02;
  if (rig.bohong.mesh.visible) {
    rig.bohong.r = rig.pool.req("bohong", 640, 300, 1, drawBohong);
    rig.bohong.use(false);
    rig.bohong.mesh.position.set(a.other.x, a.other.y + 3.14, a.other.z + 0.2);
    rig.bohong.mesh.quaternion.copy(cam.quaternion);
    rig.bohong.mesh.scale.set(1.66 * a.bohong, 0.78 * a.bohong, 1);
  }
  // 3D mecha emerges FROM THE DARK GAP BETWEEN THE BUILDINGS: sensor eye wakes inside
  // the gap (jf 650-690, near-black silhouette), then heavy steps carry it forward-left
  // out of the gap mouth into dusk light (690-800), flat feet planting; it stays.
  rig.mecha3d.group.visible = jf >= 648;
  if (rig.mecha3d.group.visible) {
    const moving = a.mecha > 0.01 && a.mecha < 0.99;
    poseMecha(rig.mecha3d, a.mecha, moving, a.glow, a.mechaShadow);
    const bob = moving ? Math.abs(Math.sin(a.mecha * Math.PI * 5)) * 0.05 : 0;
    rig.mecha3d.group.position.set(a.mechaX, ROOF_Y + bob, a.mechaZ);
    rig.mecha3d.group.rotation.y = mixN(-0.62, -0.38, a.mecha); // turns toward Arka as it emerges
    rig.mechaBlob.r = rig.pool.req("blob|contact|mecha", 128, 128, 1, (p) => fxContact(p, "#23263c"));
    rig.mechaBlob.mesh.visible = true;
    rig.mechaBlob.mesh.position.set(a.mechaX, ROOF_Y + 0.09, a.mechaZ + 0.15);
    rig.mechaBlob.mesh.rotation.set(-Math.PI / 2, 0, 0);
    rig.mechaBlob.mesh.scale.set(3.6, 1.5, 1);
  } else rig.mechaBlob.mesh.visible = false;
  rig.pool.flush();
  rig.blob.bind(); rig.bohong.bind();
  rig.otherBlob.bind(); rig.beamBlob.bind(); rig.mechaBlob.bind();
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

/** Preview: ONE connected city, camera follows Arka pasar->proyek->gang->tangga->atap.
 *  Place label (text only) changes as he arrives; the world itself never cuts or fades. */
export const ArkaEpisode1Backgrounds: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  const preview = previewToggles();
  if (!kit) return null;
  const zone = f < 145 ? 0 : f < 360 ? 1 : f < 640 ? 2 : 3;
  const zoneStart = [0, 145, 360, 640][zone];
  const labelIn = Math.min(1, (f - zoneStart) / 12, Math.max(0, (zoneStart + 95 - f) / 14));
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0e14" }}>
      <ThreeCanvas width={1080} height={1920} {...(preview.enabled ? { dpr: preview.dpr } : {})}
        shadows={preview.enabled ? preview.shadows : "soft"}
        gl={{ antialias: preview.enabled ? preview.antialias : false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 42, near: 1.2, far: 750 }}>
        <Inner kit={kit} preview={preview} />
      </ThreeCanvas>
      <div style={{ position: "absolute", top: 104, left: 0, right: 0, textAlign: "center",
        fontFamily: "Arial, Helvetica, sans-serif", color: "#fff",
        textShadow: "0 4px 18px rgba(0,0,0,0.6)", opacity: labelIn }}>
        <div style={{ fontSize: 64, fontWeight: 900, letterSpacing: 2 }}>{zone + 1} • {BG_PLACES[zone].name}</div>
        <div style={{ fontSize: 36, fontWeight: 700, marginTop: 8 }}>{BG_PLACES[zone].job}</div>
      </div>
    </AbsoluteFill>
  );
};

/** Episode 1 (150 s implemented cut): the SAME connected 3D journey, time-warped so
 *  dialogue/narration dwell at each place while travel/action keep readable speed.
 *  Anchors [episodeFrame, journeyFrame]: pasar hook+intro, run to proyek, beam catch
 *  (slow-motion fall), run to gang, BOHONG confrontation, liar leaves, stairs, roof
 *  mecha cliffhanger. Continuity unchanged: every entry/exit stays visible, only the
 *  BOHONG label pops. Full 5-minute script: quality-upgrade/episode1/naskah-episode1.md */
export const EP1_FRAMES = 4500; // 150 s @30fps implemented; target episode 5 menit
const EP1_WARP: [number, number][] = [
  [0, 0], [120, 45], [720, 85], [1020, 160], [1200, 200], [1740, 300],
  [2040, 375], [2340, 398], [2610, 406], [3150, 470], [3450, 545], [3900, 650],
  [4350, 765], [4500, 900],
];
export const ep1JourneyFrame = (f: number): number => {
  let i = 0;
  while (i < EP1_WARP.length - 2 && f > EP1_WARP[i + 1][0]) i++;
  const [f0, j0] = EP1_WARP[i], [f1, j1] = EP1_WARP[i + 1];
  return j0 + (j1 - j0) * clamp01((f - f0) / Math.max(1, f1 - f0));
};

/** Bare connected world for Episode 1 (no place labels; episode1.tsx adds audio,
 *  subtitles, series identity and end card). */
export const ArkaEpisode1World: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  const preview = previewToggles();
  if (!kit) return null;
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0e14" }}>
      <ThreeCanvas width={1080} height={1920} {...(preview.enabled ? { dpr: preview.dpr } : {})}
        shadows={preview.enabled ? preview.shadows : "soft"}
        gl={{ antialias: preview.enabled ? preview.antialias : false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 42, near: 1.2, far: 750 }}>
        <Inner kit={kit} preview={preview} journeyFrame={ep1JourneyFrame(f)} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

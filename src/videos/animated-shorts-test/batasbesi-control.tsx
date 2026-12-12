// DI BALIK BATAS BESI Episode 1 — Bagian C: ruang kontrol / Damar (beat 2250-3600).
// Standalone world (own ThreeCanvas, like ArkaEpisode1World) so the integrator can
// crossfade it over the stadium world during f2250-2550. Prop `frame` is the EPISODE
// frame (0..3599); outside the beat the pose clamps to the beat ends.
// Continuity: Damar walks in visibly from the corridor through the sliding door,
// camera follows through the same doorway; nothing pops in. Feet are phase-locked
// to travel distance and planted on the single floor plane (no coplanar overlaps,
// tight near/far -> no floor flicker). Lower third stays floor/desk edge only,
// free for subtitles.
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, getInputProps } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";

export const BATAS_BESI_CONTROL = { start: 2250, end: 3600, transitionEnd: 2550 } as const;

// ---------- helpers ----------
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const seg = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
const smoother = (v: number) => { const x = clamp01(v); return x * x * x * (x * (6 * x - 15) + 10); };
const easeOut = (v: number) => 1 - (1 - clamp01(v)) ** 3;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

type Mat = THREE.Material;
const matCache = new Map<string, Mat>();
const lam = (col: string) => {
  let m = matCache.get("l" + col);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: col }); matCache.set("l" + col, m); }
  return m;
};
const bas = (col: string) => {
  let m = matCache.get("b" + col);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: col, fog: false }); matCache.set("b" + col, m); }
  return m;
};
const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: Mat,
  x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
};
const box = (parent: THREE.Object3D, mat: Mat, w: number, h: number, d: number,
  x: number, y: number, z: number) => part(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14);
const ball = (r: number) => new THREE.SphereGeometry(r, 20, 16);
const cyl = (parent: THREE.Object3D, mat: Mat, r: number, h: number, x: number, y: number, z: number, rTop = r) =>
  part(parent, new THREE.CylinderGeometry(rTop, r, h, 16), mat, x, y, z);

// ---------- Damar (24, insinyur mecha Aegis): volumetric jointed 3D human ----------
type Limb = { root: THREE.Group; joint: THREE.Group };
type DamarRig = {
  group: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  armL: Limb; armR: Limb; legL: Limb; legR: Limb;
  eyes: THREE.Mesh[]; brows: THREE.Mesh[]; mouthO: THREE.Mesh; mouthGrin: THREE.Group;
  wrench: THREE.Group;
};
const buildDamar = (): DamarRig => {
  const group = new THREE.Group();
  const jacket = lam("#1b707c"), jacketDark = lam("#0d3d45"), shirt = lam("#d8d3c4"),
    pants = lam("#232936"), boots = lam("#2b2119"), skin = lam("#e8b088"), hair = lam("#1d1712"),
    accent = lam("#e07b2a"), steel = lam("#9aa6b2"), steelDark = lam("#59636e");
  const hips = new THREE.Group(); hips.position.y = 1.42; group.add(hips);
  const mkLeg = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 0.21, 0, 0); hips.add(root);
    part(root, capsule(0.165, 0.38), pants, 0, -0.34, 0);
    const joint = new THREE.Group(); joint.position.y = -0.68; root.add(joint);
    part(joint, capsule(0.13, 0.36), pants, 0, -0.31, 0);
    part(joint, new THREE.BoxGeometry(0.26, 0.16, 0.52), boots, 0, -0.65, 0.1); // boot
    part(joint, ball(0.13), boots, 0, -0.66, 0.34, 1, 0.62, 1);
    part(joint, new THREE.BoxGeometry(0.28, 0.06, 0.56), steelDark, 0, -0.735, 0.1); // sole, plants at y~0
    return { root, joint };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  part(hips, ball(0.4), pants, 0, 0.02, 0, 1.02, 0.72, 0.8);
  box(hips, steelDark, 0.72, 0.13, 0.5, 0, 0.22, 0); // tool belt
  box(hips, accent, 0.2, 0.26, 0.12, -0.42, 0.05, 0.1); // pouch
  box(hips, jacketDark, 0.18, 0.22, 0.12, 0.42, 0.06, 0.08);
  const torso = new THREE.Group(); torso.position.y = 0.06; hips.add(torso);
  part(torso, capsule(0.42, 0.52), jacket, 0, 0.46, 0, 1.08, 1, 0.82); // jacket volume
  part(torso, capsule(0.34, 0.44), shirt, 0, 0.44, 0.14, 0.82, 1, 0.72); // open jacket front / shirt
  box(torso, accent, 0.9, 0.09, 0.06, 0, 0.72, 0.34); // Aegis chest stripe
  box(torso, lam("#f2ead2"), 0.2, 0.28, 0.04, -0.3, 0.5, 0.38); // ID badge
  box(torso, accent, 0.2, 0.07, 0.045, -0.3, 0.6, 0.38);
  part(torso, ball(0.34), jacketDark, 0, 0.9, -0.28, 1.05, 0.75, 0.7); // collar/hood rest
  const mkArm = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 0.52, 0.8, 0); torso.add(root);
    part(root, ball(0.2), jacket, 0, 0, 0);
    part(root, capsule(0.14, 0.32), jacket, 0, -0.28, 0);
    box(root, accent, 0.3, 0.08, 0.3, 0, -0.42, 0); // sleeve band
    const joint = new THREE.Group(); joint.position.y = -0.56; root.add(joint);
    part(joint, capsule(0.115, 0.3), jacket, 0, -0.24, 0); // forearm (sleeve rolled)
    part(joint, ball(0.135), skin, 0, -0.55, 0, 0.9, 1.05, 0.9); // hand
    return { root, joint };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  // wrench gripped in the right hand: shaft + open jaw (torus arc) + ring end
  const wrench = new THREE.Group();
  wrench.position.set(0, -0.58, 0.05); wrench.rotation.x = 0.5;
  armL.joint.add(wrench);
  const shaft = cyl(wrench, steel, 0.045, 0.62, 0, -0.18, 0); shaft.scale.z = 0.55;
  const jaw = part(wrench, new THREE.TorusGeometry(0.13, 0.05, 10, 20, 4.2), steel, 0, -0.56, 0);
  jaw.rotation.z = 2.4; jaw.scale.z = 0.7;
  const ring = part(wrench, new THREE.TorusGeometry(0.09, 0.04, 10, 18), steelDark, 0, 0.16, 0);
  ring.scale.z = 0.7;
  // head: swept hair, headset earpiece + mic, brows/eyes/mouths for expression beats
  const head = new THREE.Group(); head.position.y = 1.08; torso.add(head);
  part(head, new THREE.CylinderGeometry(0.14, 0.17, 0.26, 12), skin, 0, -0.13, 0);
  part(head, ball(0.41), skin, 0, 0.22, 0, 0.94, 1.04, 0.92);
  part(head, ball(0.43), hair, 0, 0.38, -0.06, 0.98, 0.76, 0.96); // hair cap
  part(head, ball(0.3), hair, 0.1, 0.5, 0.18, 1.2, 0.48, 0.8); // swept fringe
  part(head, ball(0.22), hair, -0.3, 0.34, -0.18, 0.7, 0.9, 0.9);
  const eyes = [-1, 1].map((sd) =>
    part(head, ball(0.05), lam("#17141c"), sd * 0.145, 0.25, 0.365, 1, 1.3, 0.6));
  const brows = [-1, 1].map((sd) => {
    const b = box(head, hair, 0.19, 0.045, 0.05, sd * 0.15, 0.4, 0.325); // alis tertanam di wajah
    b.rotation.z = sd * -0.08; return b;
  });
  part(head, ball(0.05), skin, 0, 0.13, 0.39, 0.8, 1, 0.8); // nose
  const mouthO = part(head, new THREE.TorusGeometry(0.065, 0.028, 10, 18), lam("#7a3b2e"), 0, -0.03, 0.305); // menempel wajah
  const mouthGrin = new THREE.Group(); mouthGrin.position.set(0, 0.02, 0.30); head.add(mouthGrin); // menempel wajah
  const grinArc = part(mouthGrin, new THREE.TorusGeometry(0.13, 0.032, 10, 20, Math.PI), lam("#7a3b2e"), 0, 0, 0);
  grinArc.rotation.z = Math.PI; // arc opens upward = smile curve
  box(mouthGrin, lam("#ffffff"), 0.17, 0.05, 0.02, 0, -0.045, 0.005); // teeth
  for (const sd of [-1, 1]) part(head, ball(0.09), skin, sd * 0.39, 0.2, 0, 0.45, 0.8, 0.7); // ears
  part(head, new THREE.CylinderGeometry(0.11, 0.11, 0.07, 14), steelDark, -0.42, 0.22, 0)
    .rotation.z = Math.PI / 2; // headset earpiece
  const mic = cyl(head, steelDark, 0.018, 0.34, -0.36, 0.02, 0.2);
  mic.rotation.set(0.9, 0, -0.5);
  group.scale.setScalar(0.92); // ~2.7 m in scene units, soles at y~0
  return { group, hips, torso, head, armL, armR, legL, legR, eyes, brows, mouthO, mouthGrin, wrench };
};


// ---------- operator (duduk di konsol, headset; menjawab "Siap.") ----------
type OperatorRig = { group: THREE.Group; head: THREE.Group; mouth: THREE.Mesh;
  armL: Limb; armR: Limb };
const buildOperator = (): OperatorRig => {
  const group = new THREE.Group();
  const uniform = lam("#1d2c4e"), uniformDark = lam("#141f38"), skin = lam("#c98a5e"),
    hair = lam("#17141c"), pants = lam("#232936"), accent = lam("#39d8a8");
  const hips = new THREE.Group(); hips.position.y = 0.88; group.add(hips);
  part(hips, ball(0.38), pants, 0, 0, 0, 1.02, 0.7, 0.82);
  for (const sd of [-1, 1]) { // paha duduk ke depan, betis turun, sepatu di lantai
    const thigh = part(hips, capsule(0.15, 0.34), pants, sd * 0.2, -0.06, 0.3);
    thigh.rotation.x = Math.PI / 2.15;
    part(hips, capsule(0.115, 0.34), pants, sd * 0.22, -0.48, 0.56);
    part(hips, new THREE.BoxGeometry(0.24, 0.13, 0.46), lam("#2b2119"), sd * 0.22, -0.8, 0.66);
  }
  const torso = new THREE.Group(); torso.position.y = 0.08; hips.add(torso);
  part(torso, capsule(0.4, 0.5), uniform, 0, 0.44, 0, 1.05, 1, 0.8);
  box(torso, accent, 0.62, 0.08, 0.05, 0, 0.66, 0.34); // strip dada operator
  box(torso, lam("#f2ead2"), 0.18, 0.24, 0.04, -0.27, 0.44, 0.35); // ID badge
  const mkArm = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 0.48, 0.78, 0); torso.add(root);
    part(root, ball(0.19), uniform, 0, 0, 0);
    part(root, capsule(0.13, 0.3), uniform, 0, -0.27, 0);
    const joint = new THREE.Group(); joint.position.y = -0.54; root.add(joint);
    part(joint, capsule(0.105, 0.28), uniformDark, 0, -0.23, 0);
    part(joint, ball(0.125), skin, 0, -0.52, 0, 0.9, 1.05, 0.9);
    return { root, joint };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  const head = new THREE.Group(); head.position.y = 1.04; torso.add(head);
  part(head, new THREE.CylinderGeometry(0.13, 0.15, 0.24, 12), skin, 0, -0.12, 0);
  part(head, ball(0.4), skin, 0, 0.21, 0, 0.94, 1.02, 0.92);
  part(head, ball(0.42), hair, 0, 0.36, -0.05, 0.98, 0.74, 0.96);
  for (const sd of [-1, 1]) {
    part(head, ball(0.045), lam("#17141c"), sd * 0.14, 0.23, 0.355, 1, 1.25, 0.6);
    const cup = part(head, ball(0.13), lam("#232836"), sd * 0.39, 0.2, 0, 0.55, 0.95, 0.85); // headset
    cup.castShadow = false;
  }
  part(head, ball(0.05), skin, 0, 0.12, 0.38, 0.8, 1, 0.8);
  const mouth = box(head, lam("#8a4a3a"), 0.15, 0.028, 0.05, 0, -0.03, 0.295); // tertanam separuh di wajah
  const boom = cyl(head, lam("#232836"), 0.02, 0.5, 0.3, 0.0, 0.3);
  boom.rotation.set(-0.55, 0, 1.1);
  group.scale.setScalar(0.9);
  return { group, head, mouth, armL, armR };
};

// ---------- miniature assembled mecha (desk/shelf dressing, dozens) ----------
const MINI_ACCENTS = ["#e07b2a", "#2f9aa8", "#c2453a", "#e8c13a", "#7a5fd0", "#4c9a37"];
const buildMiniMecha = (accentCol: string, variant: number): THREE.Group => {
  const g = new THREE.Group();
  const body = lam(variant % 3 === 0 ? "#d8dce2" : variant % 3 === 1 ? "#3d4658" : "#8a94a2");
  const acc = lam(accentCol), dark = lam("#232936");
  for (const sd of [-1, 1]) {
    box(g, dark, 0.09, 0.2, 0.11, sd * 0.08, 0.1, 0); // leg
    box(g, acc, 0.13, 0.05, 0.2, sd * 0.08, 0.025, 0.03); // foot
    box(g, body, 0.16, 0.13, 0.18, sd * 0.24, 0.52, 0); // pauldron
    const arm = box(g, body, 0.09, 0.26, 0.1, sd * 0.26, 0.34, 0);
    arm.rotation.z = sd * (variant % 2 ? 0.18 : -0.06);
    box(g, dark, 0.08, 0.1, 0.09, sd * 0.29, 0.18, 0.02); // fist
  }
  box(g, body, 0.34, 0.3, 0.22, 0, 0.42, 0); // chest
  box(g, acc, 0.2, 0.16, 0.04, 0, 0.44, 0.12); // chest plate
  part(g, ball(0.045), bas("#7fe8ff"), 0, 0.44, 0.15); // core
  box(g, dark, 0.26, 0.1, 0.16, 0, 0.24, 0); // pelvis
  box(g, body, 0.2, 0.18, 0.19, 0, 0.66, 0); // head
  box(g, bas("#ff5a4a"), 0.14, 0.035, 0.02, 0, 0.68, 0.1); // sensor slit
  const fin = box(g, acc, 0.03, 0.16, 0.12, 0, 0.82, -0.02); fin.rotation.x = -0.2; // crest
  box(g, dark, 0.24, 0.3, 0.1, 0, 0.46, -0.17); // backpack
  if (variant % 4 === 0) { // some hold a tiny rifle / tool
    const r = box(g, dark, 0.05, 0.05, 0.42, 0.29, 0.22, 0.16); r.rotation.x = 0.15;
  }
  g.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  return g;
};

// ---------- canvas textures (screen UI, floor) ----------
const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};
const screenTexture = () => canvasTex(1280, 800, (g) => {
  g.fillStyle = "#071422"; g.fillRect(0, 0, 1280, 800);
  g.strokeStyle = "rgba(80,180,230,0.16)"; g.lineWidth = 1;
  for (let x = 0; x < 1280; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 800); g.stroke(); }
  for (let y = 0; y < 800; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1280, y); g.stroke(); }
  g.fillStyle = "#0d2c46"; g.fillRect(0, 0, 1280, 84);
  g.fillStyle = "#bfeaff"; g.font = "900 44px Arial"; g.fillText("AEGIS // RUANG KONTROL", 36, 58);
  g.fillStyle = "#ff7a5c"; g.font = "900 40px Arial"; g.textAlign = "right";
  g.fillText("● ANOMALI", 1244, 58); g.textAlign = "left";
  // replay panel (left/centre): mini 3D scene sits on top of this frame
  g.strokeStyle = "#3fa8d8"; g.lineWidth = 4; g.strokeRect(36, 116, 604, 560);
  g.fillStyle = "#0a2036"; g.fillRect(40, 120, 596, 552);
  g.fillStyle = "#9fdcff"; g.font = "800 34px Arial";
  g.fillText("REPLAY SLOW-MO — PESERTA 099", 60, 168);
  g.fillStyle = "#ffd28a"; g.font = "800 30px Arial";
  g.fillText("PILAR BAJA 2,1 TON", 60, 646);
  // graph panel (right): 3D polyline sits on top
  g.strokeStyle = "#3fa8d8"; g.strokeRect(672, 116, 348, 560);
  g.fillStyle = "#0a2036"; g.fillRect(676, 120, 340, 552);
  g.fillStyle = "#9fdcff"; g.font = "800 32px Arial";
  g.fillText("VEKTOR KINETIK", 696, 168);
  g.strokeStyle = "rgba(120,200,240,0.35)"; g.lineWidth = 2;
  for (let i = 0; i < 5; i++) { const y = 240 + i * 90; g.beginPath(); g.moveTo(696, y); g.lineTo(996, y); g.stroke(); }
  g.fillStyle = "#ff7a5c"; g.font = "900 34px Arial";
  g.fillText("PUNCAK: MUSTAHIL", 696, 646);
  g.strokeStyle = "#2a5a7d"; g.lineWidth = 3; g.strokeRect(1052, 116, 192, 560);
  g.fillStyle = "#5f93b8"; g.font = "800 26px Arial";
  g.fillText("TELEMETRI", 1072, 168);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 3 ? "#39d8a8" : "#ffd28a"; g.fillRect(1072, 210 + i * 52, 60 + (i * 37) % 80, 16); }
  g.fillStyle = "#5f93b8"; g.font = "700 26px Arial";
  g.fillText("kamera stadion 04 • telemetri tersinkron • putar ulang otomatis", 36, 752);
});
const floorTexture = () => {
  const t = canvasTex(512, 512, (g) => {
    g.fillStyle = "#141a26"; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = "rgba(90,140,190,0.28)"; g.lineWidth = 3;
    g.strokeRect(2, 2, 508, 508);
    g.strokeStyle = "rgba(90,140,190,0.12)"; g.lineWidth = 1;
    for (let i = 128; i < 512; i += 128) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
    }
    g.fillStyle = "rgba(255,255,255,0.05)";
    for (let i = 0; i < 260; i++) g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 14);
  return t;
};

// ---------- room ----------
type RoomRig = {
  group: THREE.Group; doorL: THREE.Mesh; doorR: THREE.Mesh;
  leds: { m: THREE.MeshBasicMaterial; base: THREE.Color; seed: number }[];
  pillar: THREE.Group; pillarMats: THREE.MeshLambertMaterial[];
  miniRaka: THREE.Group; arrows: THREE.Group[]; graphSegs: THREE.Mesh[];
  graphDot: THREE.Mesh; scan: THREE.Mesh; screenLight: THREE.PointLight;
  blob: THREE.Mesh;
};
const buildRoom = (): RoomRig => {
  const group = new THREE.Group();
  const wall = lam("#232c3e"), wallDark = lam("#18202f"), panel = lam("#2c3850"),
    steel = lam("#5a6678"), steelDark = lam("#333d4e"), deskMat = lam("#2e3a52"),
    deskTop = lam("#43536e"), black = lam("#10141e");
  // ONE floor plane room+corridor (no coplanar overlaps -> no flicker)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 28),
    new THREE.MeshLambertMaterial({ map: floorTexture() }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 5.5);
  floor.receiveShadow = true; group.add(floor);
  // glowing guide strips, raised clear of the floor plane
  for (const x of [-2.5, 3.9]) box(group, bas("#1d7ea8"), 0.09, 0.025, 11, x, 0.03, 13.5).castShadow = false;
  box(group, bas("#1d7ea8"), 0.09, 0.025, 15, -3.4, 0.03, 0).castShadow = false;
  // back + side walls, ceiling with beams
  box(group, wallDark, 14.4, 7.6, 0.4, 0, 3.8, -8.0);
  box(group, wall, 0.4, 7.6, 16.8, -7.0, 3.8, 0);
  box(group, wall, 0.4, 7.6, 16.8, 7.0, 3.8, 0);
  box(group, wallDark, 14.4, 0.35, 16.8, 0, 7.45, 0);
  for (let i = 0; i < 4; i++) box(group, steelDark, 14, 0.32, 0.5, 0, 7.1, -6 + i * 4.2);
  for (let i = 0; i < 3; i++) // dim ceiling light strips
    box(group, bas("#9fd4f2"), 3.6, 0.06, 0.34, -2.6 + (i % 2) * 5.2, 7.24, -4.6 + i * 4.4).castShadow = false;
  // wall panel ribs + side glow strips
  for (let i = 0; i < 5; i++) {
    box(group, panel, 0.16, 6.4, 0.5, -6.75, 3.4, -6 + i * 3.1);
    box(group, panel, 0.16, 6.4, 0.5, 6.75, 3.4, -6 + i * 3.1);
  }
  box(group, bas("#155e7d"), 0.06, 0.1, 15, -6.76, 5.9, 0).castShadow = false;
  box(group, bas("#155e7d"), 0.06, 0.1, 15, 6.76, 5.9, 0).castShadow = false;
  // front wall with wide sliding-door opening x -1.8..3.2, header above y4.6
  box(group, wall, 5.6, 7.6, 0.4, -4.6, 3.8, 8.5);
  box(group, wall, 4.0, 7.6, 0.4, 5.2, 3.8, 8.5);
  box(group, wall, 5.0, 3.0, 0.4, 0.7, 6.1, 8.5);
  box(group, bas("#e07b2a"), 5.0, 0.14, 0.1, 0.7, 4.72, 8.26).castShadow = false; // door header stripe
  const doorMat = lam("#31405c");
  const doorL = box(group, doorMat, 2.5, 4.6, 0.22, -0.55, 2.3, 8.5);
  const doorR = box(group, doorMat, 2.5, 4.6, 0.22, 1.95, 2.3, 8.5);
  for (const d of [doorL, doorR]) { // door windows + stripe ride with the panels
    const win = box(d, bas("#7fc4e8"), 0.7, 1.1, 0.06, 0, 0.9, -0.14); win.castShadow = false;
    box(d, lam("#e07b2a"), 2.3, 0.16, 0.05, 0, -1.5, -0.14);
  }
  // corridor beyond the door (camera + Damar arrive through here)
  box(group, wallDark, 0.4, 5.4, 11, -2.9, 2.7, 14);
  box(group, wallDark, 0.4, 5.4, 11, 4.3, 2.7, 14);
  box(group, wallDark, 7.6, 0.35, 11, 0.7, 5.35, 14);
  box(group, wallDark, 7.6, 5.4, 0.4, 0.7, 2.7, 19.4);
  for (let i = 0; i < 3; i++)
    box(group, bas("#ffd9a0"), 1.7, 0.07, 0.3, 0.7, 5.14, 10.6 + i * 3.4).castShadow = false;
  for (let i = 0; i < 4; i++) { // corridor wall ribs / pipes
    box(group, panel, 0.18, 4.6, 0.45, -2.62, 2.5, 10.4 + i * 2.6);
    box(group, panel, 0.18, 4.6, 0.45, 4.02, 2.5, 10.4 + i * 2.6);
  }
  const pipe = cyl(group, steel, 0.14, 10.6, -2.45, 4.55, 14); pipe.rotation.x = Math.PI / 2;
  const pipe2 = cyl(group, lam("#8a5a34"), 0.1, 10.6, 3.85, 4.35, 14); pipe2.rotation.x = Math.PI / 2;

  // ----- big monitor wall + replay mini-scene on the screen -----
  box(group, black, 5.9, 3.85, 0.3, 0.2, 4.15, -7.72); // bezel
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 3.44),
    new THREE.MeshBasicMaterial({ map: screenTexture(), fog: false }));
  screen.position.set(0.2, 4.15, -7.55); group.add(screen);
  // side monitors (telemetry bars)
  const leds: RoomRig["leds"] = [];
  for (const sx of [-5.7, 5.9]) {
    box(group, black, 2.5, 2.9, 0.24, sx, 4.3, -7.74);
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 2.66), bas("#0a2036"));
    sm.position.set(sx, 4.3, -7.6); group.add(sm);
    for (let r = 0; r < 7; r++) for (let c = 0; c < 4; c++) {
      const col = ["#39d8a8", "#ffd28a", "#5cc8f2", "#ff7a5c"][(r + c) % 4];
      const m = new THREE.MeshBasicMaterial({ color: col, fog: false });
      const led = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.13), m);
      led.position.set(sx - 0.78 + c * 0.52, 5.32 - r * 0.34, -7.58);
      group.add(led);
      leds.push({ m, base: new THREE.Color(col), seed: r * 4 + c + (sx > 0 ? 40 : 0) });
    }
  }
  { // monitor siaran langsung: sumber suara Bung Adi jelas di kartu akhir
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#0c1626"; g.fillRect(0, 0, 512, 256);
    g.fillStyle = "#c2453a"; g.fillRect(0, 0, 512, 62);
    g.fillStyle = "#fff"; g.font = "900 40px Arial"; g.textAlign = "center";
    g.fillText("● SIARAN LANGSUNG", 256, 46);
    g.font = "900 58px Arial"; g.fillText("BUNG ADI", 256, 140);
    g.fillStyle = "#ffd28a"; g.font = "700 38px Arial";
    g.fillText("KOMENTATOR AEGIS", 256, 198);
    const tex = new THREE.CanvasTexture(cv);
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 1.13),
      new THREE.MeshBasicMaterial({ map: tex, fog: false }));
    bm.position.set(5.9, 5.55, -7.58); group.add(bm);
  }
  // replay ground line + mini Raka + falling pillar (3D, just in front of screen)
  const replayZ = -7.34;
  box(group, bas("#3fa8d8"), 3.1, 0.045, 0.05, -0.8, 3.05, replayZ).castShadow = false;
  for (let i = 0; i < 7; i++)
    box(group, bas("#2a6a94"), 0.05, 0.16, 0.05, -2.2 + i * 0.47, 3.13, replayZ).castShadow = false;
  const miniRaka = new THREE.Group(); miniRaka.position.set(-1.0, 3.07, replayZ); miniRaka.scale.setScalar(1.12); group.add(miniRaka);
  {
    const jaket = lam("#7a4a5e"), kulit = lam("#e8b088"), celana = lam("#3a4252");
    for (const sd of [-1, 1]) {
      const leg = part(miniRaka, capsule(0.07, 0.3), celana, sd * 0.11, 0.26, 0);
      leg.rotation.z = sd * 0.14;
      box(miniRaka, lam("#c9c2b2"), 0.13, 0.07, 0.24, sd * 0.16, 0.035, 0.04); // sepatu lusuh
      const arm = part(miniRaka, capsule(0.06, 0.28), jaket, sd * 0.3, 0.78, 0);
      arm.rotation.z = sd * 0.5;
    }
    part(miniRaka, capsule(0.21, 0.34), jaket, 0, 0.78, 0, 1.15, 1, 0.8); // jaket kedodoran
    part(miniRaka, ball(0.19), kulit, 0, 1.24, 0, 0.94, 1.02, 0.92);
    part(miniRaka, ball(0.2), lam("#17141c"), 0, 1.36, -0.03, 0.98, 0.72, 0.95);
    box(miniRaka, bas("#ffd28a"), 0.3, 0.09, 0.03, 0, 0.86, 0.17).castShadow = false; // nomor 099 band
    for (const sd of [-1, 1]) part(miniRaka, ball(0.028), lam("#17141c"), sd * 0.07, 1.26, 0.17, 1, 1.3, 0.6);
    box(miniRaka, lam("#8a4a3a"), 0.09, 0.025, 0.02, 0, 1.12, 0.175);
    miniRaka.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.castShadow = false; });
  }
  const pillar = new THREE.Group(); group.add(pillar);
  const pillarMats: THREE.MeshLambertMaterial[] = [];
  {
    const pm = new THREE.MeshLambertMaterial({ color: "#66727f", transparent: true });
    const pd = new THREE.MeshLambertMaterial({ color: "#59636e", transparent: true });
    pillarMats.push(pm, pd);
    cyl(pillar, pm, 0.135, 1.5, 0, 0, 0);
    cyl(pillar, pd, 0.17, 0.14, 0, 0.7, 0);
    cyl(pillar, pd, 0.17, 0.14, 0, -0.7, 0);
    const band = new THREE.MeshBasicMaterial({ color: "#e07b2a", transparent: true });
    box(pillar, band, 0.3, 0.13, 0.3, 0, 0.25, 0);
    pillarMats.push(band as unknown as THREE.MeshLambertMaterial);
    pillar.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.castShadow = false; });
  }
  // kinetic vector arrows bursting from Raka's shoulder at contact
  const arrows: THREE.Group[] = [];
  for (const ang of [0.5, 0.05, -0.45, 0.95]) {
    const a = new THREE.Group();
    a.position.set(-0.76, 4.12, replayZ + 0.06); a.rotation.z = ang;
    const shaft = cyl(a, bas("#ffd28a"), 0.035, 0.62, 0.36, 0, 0); shaft.rotation.z = Math.PI / 2;
    const tip = part(a, new THREE.ConeGeometry(0.11, 0.26, 12), bas("#ff9a3a"), 0.78, 0, 0);
    tip.rotation.z = -Math.PI / 2;
    a.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.castShadow = false; });
    arrows.push(a); group.add(a);
  }
  const scan = box(group, new THREE.MeshBasicMaterial({ color: "#9fdcff", transparent: true, opacity: 0.35, fog: false }),
    0.05, 2.5, 0.03, -2.3, 4.35, replayZ + 0.1);
  scan.castShadow = false;
  // kinetic graph polyline (segments re-aimed every frame, drawn with replay)
  const graphSegs: THREE.Mesh[] = [];
  for (let i = 0; i < 28; i++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1, 8), bas("#ffd28a"));
    s.position.z = replayZ + 0.05; group.add(s); graphSegs.push(s);
  }
  const graphDot = part(group, ball(0.085), bas("#ff7a5c"), 1.9, 3.1, replayZ + 0.08);
  graphDot.castShadow = false;

  // ----- console desk in front of Damar + side workbench -----
  box(group, deskMat, 4.9, 1.05, 0.95, -0.35, 0.62, -4.65);
  const deskTopMesh = box(group, deskTop, 5.1, 0.12, 1.1, -0.35, 1.2, -4.65);
  deskTopMesh.rotation.x = 0.06;
  for (let i = 0; i < 3; i++) { // small angled console screens
    const cs = box(group, black, 1.05, 0.68, 0.08, -1.9 + i * 1.55, 1.62, -4.95);
    cs.rotation.x = -0.32;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.55), bas(i === 1 ? "#123a52" : "#0d2c46"));
    face.position.set(-1.9 + i * 1.55, 1.64, -4.9); face.rotation.x = -0.32; group.add(face);
    for (let r = 0; r < 3; r++)
      box(group, bas(r === 1 ? "#ffd28a" : "#39d8a8"), 0.7 - r * 0.16, 0.05, 0.02,
        -1.98 + i * 1.55, 1.78 - r * 0.16, -4.86 + r * 0.05).castShadow = false;
  }
  for (let i = 0; i < 14; i++) // keyboard key glow strip
    box(group, bas(i % 3 ? "#2a7ea8" : "#ffd28a"), 0.13, 0.03, 0.13, -2.2 + i * 0.24, 1.29, -4.32).castShadow = false;
  // office chairs (offset from Damar's lane)
  for (const [cx, cz, yaw] of [[0.85, -3.3, 0.3], [2.25, -3.55, -0.5]] as const) {
    const chair = new THREE.Group(); chair.position.set(cx, 0, cz); chair.rotation.y = yaw; group.add(chair);
    box(chair, lam("#1d4a56"), 0.85, 0.14, 0.8, 0, 0.78, 0);
    const back = box(chair, lam("#1d4a56"), 0.85, 0.95, 0.14, 0, 1.32, 0.42); back.rotation.x = 0.12;
    cyl(chair, steel, 0.07, 0.72, 0, 0.4, 0);
    for (let i = 0; i < 5; i++) {
      const leg = box(chair, steelDark, 0.09, 0.07, 0.62, Math.sin(i / 5 * Math.PI * 2) * 0.3, 0.06, Math.cos(i / 5 * Math.PI * 2) * 0.3);
      leg.rotation.y = i / 5 * Math.PI * 2;
    }
  }
  // right workbench: miniature mecha row + disassembled parts + desk lamp
  box(group, deskMat, 3.4, 0.95, 1.15, 4.6, 0.55, -2.2);
  box(group, lam("#6e5234"), 3.6, 0.12, 1.3, 4.6, 1.08, -2.2);
  for (let i = 0; i < 6; i++) {
    const mini = buildMiniMecha(MINI_ACCENTS[i % 6], i + 2);
    mini.position.set(3.25 + i * 0.55, 1.14, -2.45 + (i % 2) * 0.42);
    mini.rotation.y = -0.5 + (i % 3) * 0.35; mini.scale.setScalar(0.92);
    group.add(mini);
  }
  const spareArm = box(group, lam("#d8dce2"), 0.14, 0.5, 0.16, 5.6, 1.2, -1.85); spareArm.rotation.z = 1.35;
  part(group, ball(0.17), lam("#3d4658"), 5.15, 1.28, -1.8); // spare mecha head
  box(group, bas("#ff5a4a"), 0.2, 0.04, 0.03, 5.15, 1.3, -1.64).castShadow = false;
  for (let i = 0; i < 5; i++) { // scattered tools / screws
    const t = cyl(group, steel, 0.03, 0.34, 3.6 + i * 0.42, 1.17, -1.82 + (i % 2) * 0.14);
    t.rotation.set(Math.PI / 2, 0, i * 0.7);
  }
  const lampArm = cyl(group, steelDark, 0.045, 1.15, 6.05, 1.65, -2.75); lampArm.rotation.z = 0.5;
  const lampHead = part(group, new THREE.ConeGeometry(0.3, 0.42, 16), lam("#e07b2a"), 5.72, 2.2, -2.6);
  lampHead.rotation.z = 0.9;
  part(group, ball(0.11), bas("#ffd9a0"), 5.58, 2.08, -2.55).castShadow = false;
  // mini mecha on the main console too (right end, clear of Damar)
  for (let i = 0; i < 5; i++) {
    const mini = buildMiniMecha(MINI_ACCENTS[(i + 3) % 6], i + 7);
    mini.position.set(3.35 + i * 0.5, 1.14, -1.78); // di workbench, tidak menghalangi wajah operator
    mini.rotation.y = 0.25 - i * 0.12; mini.scale.setScalar(0.98);
    group.add(mini);
  }
  // ----- shelves of miniature mecha: left wall 3 tiers x6, right wall 2 tiers x5 -----
  const shelf = (x: number, yaw: number, tiers: number[], z0: number, per: number, seed: number) => {
    for (const ty of tiers) {
      const board = box(group, steelDark, 0.85, 0.09, per * 0.95, x, ty, z0 + (per - 1) * 0.475);
      board.castShadow = false;
      for (let i = 0; i < per; i++) {
        const mini = buildMiniMecha(MINI_ACCENTS[(i + seed) % 6], i + seed);
        mini.position.set(x, ty + 0.045, z0 + i * 0.95);
        mini.rotation.y = yaw + ((i * 37 + seed) % 5 - 2) * 0.09;
        mini.scale.setScalar(1.05);
        group.add(mini);
      }
    }
    for (const pz of [z0 - 0.55, z0 + (per - 1) * 0.95 + 0.55])
      box(group, steel, 0.12, tiers[tiers.length - 1] + 1.1, 0.12, x, (tiers[tiers.length - 1] + 1.1) / 2, pz);
  };
  shelf(-6.35, Math.PI / 2, [1.15, 2.35, 3.55], -5.2, 6, 0); // 18 minis, faces into room
  // front-facing display tower left of the big screen: rows read in vertical framing
  for (const ty of [0.85, 1.85, 2.85, 3.85]) {
    box(group, steelDark, 1.85, 0.09, 0.7, -3.85, ty, -7.05).castShadow = false;
    for (let i = 0; i < 4; i++) {
      const mini = buildMiniMecha(MINI_ACCENTS[(i + ty * 2) % 6 | 0], i + (ty | 0));
      mini.position.set(-4.5 + i * 0.44, ty + 0.045, -7.05);
      mini.rotation.y = ((i * 29) % 5 - 2) * 0.08; mini.scale.setScalar(1.02);
      group.add(mini);
    }
  }
  for (const px of [-4.82, -2.88]) box(group, steel, 0.12, 4.9, 0.12, px, 2.45, -7.05);
  shelf(6.35, -Math.PI / 2, [1.15, 2.35], -5.6, 5, 3); // 10 minis
  // server racks flanking the monitor, blinking LEDs
  for (const rx of [-6.1, 6.1]) {
    box(group, black, 1.25, 4.6, 0.8, rx, 2.3, -7.15);
    for (let r = 0; r < 9; r++) {
      box(group, panel, 1.05, 0.34, 0.06, rx, 0.55 + r * 0.47, -6.73);
      for (let c = 0; c < 3; c++) {
        const col = ["#39d8a8", "#5cc8f2", "#ffd28a"][(r + c) % 3];
        const m = new THREE.MeshBasicMaterial({ color: col, fog: false });
        const led = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09), m);
        led.position.set(rx - 0.36 + c * 0.2, 0.55 + r * 0.47, -6.69);
        group.add(led);
        leds.push({ m, base: new THREE.Color(col), seed: r * 3 + c + (rx > 0 ? 90 : 60) });
      }
    }
  }
  // floor cables from desk to wall (static tubes, clear of Damar's lane)
  const cable = (pts: [number, number, number][], col: string) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.045, 8), lam(col));
    m.receiveShadow = true; group.add(m);
  };
  cable([[1.9, 0.06, -4.4], [3.1, 0.05, -3.6], [4.4, 0.05, -4.6], [5.8, 0.06, -6.6]], "#10141e");
  cable([[2.0, 0.06, -4.7], [3.4, 0.05, -5.4], [5.2, 0.05, -5.2], [6.0, 0.06, -6.7]], "#8a4a24");
  // contact blob under Damar (rides with him, above floor strips)
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.72, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x05070d, transparent: true, opacity: 0.42, depthWrite: false, fog: false }));
  blob.position.y = 0.055; blob.renderOrder = 2; blob.scale.set(1.25, 1, 0.7);
  group.add(blob);
  // ----- lights: monitor glow is the key light -----
  group.add(new THREE.HemisphereLight("#8fb8e8", "#1a1626", 1.25));
  const monitorDir = new THREE.DirectionalLight("#bfe6ff", 2.4);
  monitorDir.position.set(0.4, 5.2, -6.4);
  monitorDir.target.position.set(-1.4, 1.2, -1.5);
  monitorDir.castShadow = true;
  monitorDir.shadow.mapSize.set(2048, 2048);
  monitorDir.shadow.camera.left = -8; monitorDir.shadow.camera.right = 8;
  monitorDir.shadow.camera.top = 8; monitorDir.shadow.camera.bottom = -4;
  monitorDir.shadow.camera.near = 0.5; monitorDir.shadow.camera.far = 26;
  monitorDir.shadow.bias = -0.0004; monitorDir.shadow.normalBias = 0.03; monitorDir.shadow.radius = 4;
  group.add(monitorDir, monitorDir.target);
  const screenLight = new THREE.PointLight("#6fc4f2", 60, 18, 1.8);
  screenLight.position.set(0.2, 4.1, -6.2); group.add(screenLight);
  const corridorLight = new THREE.PointLight("#ffd9a0", 42, 15, 1.8);
  corridorLight.position.set(0.7, 4.4, 13.5); group.add(corridorLight);
  const lampLight = new THREE.PointLight("#ffb46a", 16, 7, 1.9);
  lampLight.position.set(5.5, 2.1, -2.5); group.add(lampLight);
  const ceilLight = new THREE.PointLight("#a8c8e8", 44, 22, 1.9);
  ceilLight.position.set(0, 6.6, 1.5); group.add(ceilLight);
  return { group, doorL, doorR, leds, pillar, pillarMats, miniRaka, arrows, graphSegs, graphDot, scan, screenLight, blob };
};

// ---------- timeline (episode frames) ----------
// Damar: corridor -> door -> console (2250-2650), stop/turn/surprise (2650-2900),
// study the replay, point wrench at graph (2900-3220), grin + nod (3220-3599).
const DAMAR_KEYS: [number, number, number][] = [ // [frame, x, z]
  [2250, -0.35, 11.6], [2450, -0.9, 6.2], [2650, -1.9, -3.05], [3599, -1.9, -3.05],
];
// Kamera multi-sudut: depan Damar saat bicara (dolly mundur dari koridor,
// close-up depan di konsol), depan operator saat "Siap.", over-shoulder ke
// monitor/grafik saat mempelajari replay, wide ruangan di kartu akhir.
// Perpindahan meluncur halus mengikuti pergantian pembicara.
type CamShot = { f: number; pos: (d: { x: number; z: number }) => THREE.Vector3;
  look: (d: { x: number; z: number }) => THREE.Vector3; fov: number };
const fixedCam = (f: number, pos: THREE.Vector3, look: THREE.Vector3, fov = 42): CamShot =>
  ({ f, pos: () => pos.clone(), look: () => look.clone(), fov });
const damarFront = (f: number, dx: number, dz: number, h = 2.6, lookH = 2.3, fov = 40): CamShot =>
  ({ f, pos: (d) => V(d.x + dx, h, d.z + dz), look: (d) => V(d.x, lookH, d.z), fov });
const CAM_SHOTS: CamShot[] = [
  damarFront(2375, 0.9, -6.2, 2.85, 2.35, 44), // depan Damar masuk pintu
  damarFront(2450, 1.3, -5.4, 2.7, 2.3), // dolly mundur, Damar bicara sambil jalan
  damarFront(2552, 2.3, -4.4, 2.6, 2.3),
  fixedCam(2566, V(2.25, 2.3, -7.0), V(2.25, 1.7, -3.55), 42), // tepat di depan operator: "Siap."
  fixedCam(2582, V(2.25, 2.3, -7.0), V(2.25, 1.7, -3.55), 42),
  fixedCam(2605, V(-0.2, 2.6, -6.8), V(-1.9, 2.35, -3.05), 40), // depan Damar di konsol
  fixedCam(2733, V(-0.5, 2.55, -6.2), V(-1.9, 2.35, -3.05), 40),
  fixedCam(2800, V(-3.5, 3.15, 0.9), V(0.2, 3.7, -7.3), 44), // over-shoulder ke replay + grafik
  fixedCam(2910, V(-3.3, 3.05, 0.2), V(0.2, 3.7, -7.3), 44),
  fixedCam(2975, V(-0.2, 2.6, -6.8), V(-1.9, 2.35, -3.05), 40), // kembali depan Damar
  fixedCam(3139, V(-0.45, 2.55, -6.3), V(-1.9, 2.35, -3.05), 40),
  fixedCam(3205, V(-0.85, 2.55, -6.7), V(-1.9, 2.3, -3.05), 40), // close-up seringai
  fixedCam(3450, V(-0.95, 2.5, -6.35), V(-1.9, 2.3, -3.05), 40),
  fixedCam(3510, V(4.7, 3.9, 4.7), V(-0.4, 2.4, -4.2), 47), // wide: Damar + operator + monitor siaran
  fixedCam(3599, V(4.2, 3.7, 4.1), V(-0.4, 2.4, -4.2), 47),
];
const DAMAR_TALK: [number, number][] = [[2430, 2552], [2586, 2733], [2778, 2946], [2982, 3139], [3174, 3311], [3330, 3450]];
const talkPulseC = (f: number, ranges: [number, number][]) =>
  ranges.some(([a, b]) => f >= a && f <= b) ? 0.55 + 0.45 * Math.sin(f * 1.65) : 0;
const keyLerp = <T,>(keys: [number, ...T[]][], f: number) => {
  let i = 0;
  while (i < keys.length - 2 && f > keys[i + 1][0]) i++;
  return { i, u: smoother(seg(f, keys[i][0], keys[i + 1][0])) };
};
const damarAt = (f: number) => {
  const { i, u } = keyLerp(DAMAR_KEYS, f);
  const [, x0, z0] = DAMAR_KEYS[i], [, x1, z1] = DAMAR_KEYS[i + 1];
  const x = mix(x0, x1, u), z = mix(z0, z1, u);
  let dist = 0;
  for (let k = 0; k < i; k++) dist += Math.hypot(DAMAR_KEYS[k + 1][1] - DAMAR_KEYS[k][1], DAMAR_KEYS[k + 1][2] - DAMAR_KEYS[k][2]);
  dist += Math.hypot(x - x0, z - z0);
  const walking = f > 2250 && f < 2650;
  // face travel (-z, slight 3/4) while walking, then turn profile toward the screen
  const yaw = mix(Math.PI - 0.28, 2.28, smoother(seg(f, 2620, 2880)));
  return { x, z, phase: dist / 2.3, walking, yaw };
};
// replay loop: pillar falls slow-mo, bounces off Raka's shoulder, lands, rewinds
const REPLAY_PERIOD = 210, REPLAY_START = 2580;
const replayAt = (f: number) => {
  const t = ((f - REPLAY_START) % REPLAY_PERIOD + REPLAY_PERIOD) % REPLAY_PERIOD / REPLAY_PERIOD;
  // keyframes [t, x, y, rotZ, opacity]
  const K: [number, number, number, number, number][] = [
    [0, -1.42, 5.6, 0.5, 0], [0.06, -1.4, 5.55, 0.5, 1],
    [0.42, -0.84, 4.55, 0.34, 1], // contact with shoulder
    [0.5, -0.46, 4.57, 0.40, 1], // pilar berat: recoil sangat sedikit, hampir tidak mantul
    [0.68, -0.05, 3.95, 1.28, 1],
    [0.8, 0.02, 3.22, 1.42, 1], // lands lying on replay ground
    [0.9, 0.02, 3.22, 1.42, 1], [1, -1.42, 5.6, 0.5, 0], // rewind fade (replay UI)
  ];
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], u = seg(t, a[0], b[0]);
  const ue = i === 1 ? u * u : i >= 3 && i <= 4 ? u * u : smoother(u); // gravity-ish fall/land
  return {
    t, x: mix(a[1], b[1], ue), y: mix(a[2], b[2], ue),
    rot: mix(a[3], b[3], ue), opacity: mix(a[4], b[4], u),
    contact: Math.exp(-(((t - 0.44) / 0.045) ** 2)), // spike pulse at impact
  };
};
const graphY = (u: number) => // kinetic curve: flat, impossible spike at contact, ringing decay
  3.38 + 0.1 * Math.sin(u * 9) + 1.62 * Math.exp(-(((u - 0.44) / 0.035) ** 2))
  + (u > 0.44 ? 0.34 * Math.sin((u - 0.44) * 46) * Math.exp(-(u - 0.44) * 5) : 0);

const Inner: React.FC<{ frame: number }> = ({ frame }) => {
  const f = Math.max(BATAS_BESI_CONTROL.start, Math.min(3599, frame));
  const { camera, scene } = useThree();
  const rig = useMemo(() => {
    const room = buildRoom();
    const damar = buildDamar();
    room.group.add(damar.group);
    const operator = buildOperator();
    operator.group.position.set(2.25, 0.02, -3.55);
    operator.group.rotation.y = Math.PI; // menghadap konsol/monitor
    room.group.add(operator.group);
    return { room, damar, operator };
  }, []);
  const { room, damar, operator } = rig;
  scene.background = new THREE.Color("#05080f");
  scene.fog = null;

  // ----- door slides open as Damar approaches -----
  const doorOpen = smoother(seg(f, 2250, 2420));
  room.doorL.position.x = mix(-0.55, -3.05, doorOpen);
  room.doorR.position.x = mix(1.95, 4.45, doorOpen);

  // ----- monitor replay + graph + LEDs -----
  const rp = replayAt(f);
  room.pillar.position.set(rp.x, rp.y, -7.34);
  room.pillar.rotation.z = rp.rot;
  for (const m of room.pillarMats) m.opacity = rp.opacity;
  room.miniRaka.rotation.z = -0.16 * rp.contact; // shoulder absorbs, barely budges
  room.miniRaka.position.y = 3.07 - 0.03 * rp.contact;
  room.arrows.forEach((a, i) => {
    const s = Math.max(0.001, rp.contact * (0.85 + i * 0.14));
    a.scale.setScalar(s); a.visible = rp.contact > 0.04;
  });
  room.scan.position.x = mix(-2.32, 0.05, rp.t);
  (room.scan.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.3 * rp.contact;
  const gx0 = 0.58, gx1 = 1.62;
  room.graphSegs.forEach((s, i) => {
    const u0 = i / 28, u1 = (i + 1) / 28;
    const drawn = rp.t >= u1;
    s.visible = drawn;
    if (!drawn) return;
    const p0 = V(mix(gx0, gx1, u0), graphY(u0), -7.29), p1 = V(mix(gx0, gx1, u1), graphY(u1), -7.29);
    s.position.copy(p0).add(p1).multiplyScalar(0.5);
    s.scale.set(1, p0.distanceTo(p1), 1);
    s.rotation.z = Math.atan2(p1.y - p0.y, p1.x - p0.x) - Math.PI / 2;
  });
  room.graphDot.position.set(mix(gx0, gx1, Math.min(rp.t, 1)), graphY(Math.min(rp.t, 1)), -7.26);
  room.screenLight.intensity = 72 + 52 * rp.contact;
  for (const led of room.leds) {
    const on = Math.sin(f / 7 + led.seed * 2.39) > -0.25 ? 1 : 0.22;
    led.m.color.copy(led.base).multiplyScalar(on);
  }

  // ----- Damar pose beats -----
  const d = damarAt(f);
  const surprise = smoother(seg(f, 2660, 2820)) * (1 - smoother(seg(f, 3060, 3260)));
  const study = smoother(seg(f, 2900, 3080)) * (1 - smoother(seg(f, 3260, 3420)));
  const grin = smoother(seg(f, 3220, 3400));
  const lean = 0.34 * surprise + 0.26 * study + 0.1 * grin; // condong ke layar
  const walkAmt = d.walking ? Math.min(1, seg(f, 2250, 2290)) * (1 - smoother(seg(f, 2560, 2650))) : 0;
  const sw = Math.sin(2 * Math.PI * d.phase), cw = Math.cos(2 * Math.PI * d.phase);
  damar.group.position.set(d.x, -0.02, d.z);
  damar.group.rotation.y = d.yaw;
  room.blob.position.x = d.x; room.blob.position.z = d.z + 0.05;
  // legs: stride phase-locked to distance; planted stance after arrival
  const legSwing = 0.62 * walkAmt;
  damar.legL.root.rotation.set(-sw * legSwing - 0.1 * (1 - walkAmt), 0, 0.05);
  damar.legR.root.rotation.set(sw * legSwing + 0.16 * (1 - walkAmt), 0, -0.05);
  damar.legL.joint.rotation.x = mix(0.34, 0.3 + 0.85 * Math.max(0, -cw), walkAmt);
  damar.legR.joint.rotation.x = mix(0.2, 0.3 + 0.85 * Math.max(0, cw), walkAmt);
  damar.hips.position.y = 1.42 + 0.055 * Math.abs(cw) * walkAmt - 0.07 * (surprise + study * 0.6);
  damar.hips.rotation.y = 0.12 * sw * walkAmt;
  damar.torso.rotation.x = 0.1 * walkAmt + lean;
  damar.torso.rotation.y = -0.14 * study + 0.08 * grin;
  // head: looks up at screen; small shake while studying, slow nod when grinning
  damar.head.rotation.x = -0.34 * (surprise + study) - 0.2 * grin + 0.05 * walkAmt
    + grin * 0.07 * Math.sin((f - 3400) / 16);
  damar.head.rotation.z = 0.14 * surprise + study * 0.1 * Math.sin(f / 11);
  damar.head.rotation.y = -0.22 * surprise - 0.15 * grin;
  { const talkK = talkPulseC(f, DAMAR_TALK) > 0 && !(f > 2820 && f < 2900) ? 1 : 0; // inti studi layar tetap menatap monitor
    if (talkK) { // menoleh tepat ke kamera shot depan saat bicara (Aldy)
      const headYCam = f < 2620 ? 0.14 : 0.43 + 0.14 * study - 0.08 * grin;
      damar.head.rotation.y = mix(damar.head.rotation.y, headYCam, 0.92);
      damar.head.rotation.x = mix(damar.head.rotation.x, -0.06, 0.85);
      damar.head.rotation.z = mix(damar.head.rotation.z, 0, 0.85);
    } }
  // expression: wide eyes + O mouth -> narrowed grin with teeth
  const blink = (f % 137) < 4 && surprise < 0.5 ? 0.12 : 1;
  for (const e of damar.eyes) e.scale.set(1 + 0.35 * surprise, (1.3 + 0.55 * surprise - 0.45 * grin) * blink, 0.6);
  damar.brows.forEach((b, i) => {
    const sd = i === 0 ? -1 : 1;
    b.position.y = 0.4 + 0.09 * surprise - 0.03 * grin;
    b.rotation.z = sd * (-0.08 - 0.3 * surprise + 0.42 * grin); // raised -> angled interested
  });
  const oScale = Math.max(0.001, surprise * (1 - grin));
  damar.mouthO.scale.set(oScale, oScale * 1.25, oScale);
  damar.mouthO.visible = oScale > 0.03;
  const damarTalk = talkPulseC(f, DAMAR_TALK);
  const gScale = Math.max(0.001, grin) * (1 + damarTalk * 0.35);
  damar.mouthGrin.scale.set(gScale, gScale, gScale);
  damar.mouthGrin.visible = grin > 0.03;
  // arms: walk swing (wrench in right hand); left hand plants on console edge;
  // right arm raises the wrench to point at the graph, then taps it in delight
  const point = study;
  const tap = grin * Math.max(0, Math.sin((f - 3380) / 9)) * (f < 3560 ? 1 : 0.3);
  damar.armL.root.rotation.set(
    mix(-1.5 * point - 0.55 * grin - 0.35 * tap - 0.3 * surprise, sw * 0.5, walkAmt), 0,
    0.16 + 0.3 * point + 0.18 * grin);
  damar.armL.joint.rotation.x = mix(-0.18 - 0.5 * tap, -0.85, walkAmt);
  damar.armR.root.rotation.set(
    mix(-0.95 * (surprise + study * 0.7), -sw * 0.55, walkAmt), 0, -0.16 - 0.22 * surprise);
  damar.armR.joint.rotation.x = mix(-0.25, -0.7, walkAmt);
  damar.wrench.rotation.x = 0.5 - 0.9 * point + 0.4 * tap;

  // ----- operator: mengetik, menoleh ke Damar, mengangguk saat "Siap." -----
  {
    const typing = 0.5 + 0.5 * Math.sin(f / 6);
    operator.armL.root.rotation.set(-0.85 + typing * 0.07, 0, 0.22);
    operator.armR.root.rotation.set(-0.85 + (1 - typing) * 0.07, 0, -0.22);
    operator.armL.joint.rotation.x = -0.55;
    operator.armR.joint.rotation.x = -0.55;
    const lookDamar = smoother(seg(f, 2500, 2560)) * (1 - smoother(seg(f, 2620, 2720)));
    operator.head.rotation.y = 0.45 * lookDamar * (1 - smoother(seg(f, 2552, 2562)) * (1 - smoother(seg(f, 2578, 2592)))); // saat "Siap." wajah lurus ke kamera
    const nod = f >= 2556 && f <= 2596 ? Math.sin((f - 2556) / 40 * Math.PI * 2) * 0.16 : 0;
    operator.head.rotation.x = 0.14 * (1 - lookDamar) + nod;
    const opTalk = f >= 2560 && f <= 2575 ? 0.55 + 0.45 * Math.sin(f * 1.65) : 0;
    operator.mouth.scale.y = 1 + opTalk * 2.2;
  }

  // ----- camera multi-sudut mengikuti pembicara -----
  let ci = 0;
  while (ci < CAM_SHOTS.length - 2 && f > CAM_SHOTS[ci + 1].f) ci++;
  const shotA = CAM_SHOTS[ci], shotB = CAM_SHOTS[ci + 1];
  const cu = smoother(seg(f, shotA.f, shotB.f));
  const cam = camera as THREE.PerspectiveCamera;
  cam.position.copy(shotA.pos(d).lerp(shotB.pos(d), cu));
  const look = shotA.look(d).lerp(shotB.look(d), cu);
  cam.up.set(0, 1, 0); cam.lookAt(look);
  cam.fov = mix(shotA.fov, shotB.fov, cu);
  cam.near = 0.5; cam.far = 90; // tight depth range: floor precision, no flicker
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  return <primitive object={room.group} dispose={null} />;
};

/** Ruang kontrol Damar, beat episode f2250-3600. `frame` = episode frame 0..3599.
 *  Full-canvas world: integrator crossfades over the stadium during 2250-2550. */
export const BatasBesiControlWorld: React.FC<{ frame: number }> = ({ frame }) => {
  const preview = (getInputProps() as { preview?: { enabled?: boolean } }).preview;
  return (
    <AbsoluteFill style={{ backgroundColor: "#05080f" }}>
      <ThreeCanvas width={1080} height={1920} {...(preview?.enabled ? { dpr: 0.5 } : {})}
        shadows gl={{ antialias: true, stencil: false, powerPreference: "high-performance" }}
        camera={{ fov: 44, near: 0.5, far: 90 }}>
        <Inner frame={frame} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

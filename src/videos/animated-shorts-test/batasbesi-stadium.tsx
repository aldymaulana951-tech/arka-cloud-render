// DI BALIK BATAS BESI — Episode 1 Bagian B: stadion Aegis Gauntlet (scene/karakter saja).
// Modul MANDIRI meniru pola backgrounds.tsx (Batch/lam dua-tone, humanoid 3D bersendi,
// fase kaki diikat jarak tempuh, lapisan lantai berjarak aman anti z-fighting, PostChain
// imperatif Tahap 1-6) tanpa mengedit backgrounds.tsx/Root.tsx/episode file/audio.
//
// Kontrak: <BatasBesiStadiumWorld frame={f} />  f = 0..3599 (30 fps).
// Beat yang ditangani modul ini: frame 0..2550 (0-85 dtk). Frame >2550 menahan pose
// akhir di ambang ruang kontrol (keramaian/ambient tetap hidup) agar parent bisa
// crossfade ke bagian berikutnya. Komponen ini full-screen (canvas sendiri, 1080x1920),
// parent cukup menaruhnya sebagai layer dunia + audio/subtitle di atasnya.
//
// Timeline beat:
//   0-210    peserta + Raka (099, ujung barisan depan) berjalan masuk dari terowongan ke garis start
//   210-600  barisan start, Raka kurus jaket kedodoran di antara peserta kekar pelindung karbon
//   600      BUZZER: lampu start merah -> hijau, semua meluncur
//   600-1330 lari + 3 rintangan hurdle; Raka sengaja menahan diri, tertinggal di belakang rombongan utama
//   1150-1400 drone siaran terlihat terbang masuk dari atas tribun, menukik, menghantam kabel penyangga pilar
//   1400-1500 kabel putus terlihat, pilar baja besar roboh dari asalnya di tepi jembatan
//   1500     pilar mengenai bahu kiri Raka di jembatan gantung di atas kolam busa bertegangan
//   1500-1675 pilar memantul seperti gabus, berbaring di dek belakang bebas rail/jalur Raka; Raka jatuh
//   1630-1750 Raka akting sakit, memegangi bahu
//   1750-2120 merangkak menyeberangi sisa jembatan + turunan menuju finis
//   2120     Raka finis urutan 10 (9 peserta sudah finis di depannya)
//   2120-2280 gerbang finis menutup di belakangnya; 4 peserta terakhir tertahan di luar
//   2250-2550 Raka bangkit, berjalan masuk koridor (transisi terlihat) menuju ruang kontrol
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, getInputProps } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, NOINK, noInkFallback } from "./ink";
import { LensBlur, GrainEffect } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { Batch, V, boxGeo, lam, quad } from "./build";
import { cloudHD, ctex, planksHD, rng, stoneHD } from "./paint";
import { TONE, CHAR, untone } from "./shade";
import { LIGHTS, LOOK } from "./lights";
import { AtmosphereEffect, ATMOSPHERE_DEFAULTS } from "./atmosphere";

export const BATAS_BESI_STADIUM_BEAT = {
  start: 0, buzzer: 600, droneHit: 1400, pillarContact: 1500,
  crawlStart: 1750, finish10th: 2120, corridorStart: 2250, end: 2550,
} as const;

// ---------- helpers ----------
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const seg = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
const smoother = (v: number) => { const x = clamp01(v); return x * x * x * (x * (6 * x - 15) + 10); };
const easeOut = (v: number) => 1 - (1 - clamp01(v)) ** 3;
const mixN = (a: number, b: number, k: number) => a + (b - a) * k;
type Key = [number, number]; // [frame, value]
/** keyframe interpolation; smooth=true smootherstep per segment, else linear (constant run speed) */
const keyAt = (keys: Key[], f: number, smooth = false): number => {
  if (f <= keys[0][0]) return keys[0][1];
  let i = 0;
  while (i < keys.length - 2 && f > keys[i + 1][0]) i++;
  const [f0, v0] = keys[i], [f1, v1] = keys[i + 1];
  const u = seg(f, f0, f1);
  return mixN(v0, v1, smooth ? smoother(u) : u);
};
const DECK_Y = 1.8; // suspension bridge deck height over the foam pool
/** ground height along the course: flat -> ramp up (26-29) -> sagging deck (29-45) -> ramp down (45-48) */
const groundYAt = (x: number): number => {
  if (x < 26) return 0;
  if (x < 29) return DECK_Y * smoother((x - 26) / 3);
  if (x <= 45) return DECK_Y - 0.12 * Math.sin((Math.PI * (x - 29)) / 16);
  if (x < 48) return DECK_Y * (1 - smoother((x - 45) / 3));
  return 0;
};
/** lanes compress toward the centre while crossing the bridge */
const laneZ = (z: number, x: number): number => {
  const bf = smoother(seg(x, 24, 29)) * (1 - smoother(seg(x, 45, 50)));
  return z * (1 - 0.2 * bf); // kompresi ringan: badan peserta tidak saling menembus di jembatan
};
const HURDLES = [7, 15, 23]; // rintangan dibentangkan: jarak 8 m, segmen lari bebas jelas antar-rintangan
const hurdleJumpY = (x: number): number => {
  let y = 0;
  for (const hx of HURDLES) { const d = (x - hx) / 1.15; y = Math.max(y, 0.95 * Math.exp(-d * d)); }
  return y;
};

// ---------- materials ----------
type Mat = THREE.Material;
const solid = (name: string, col: string) => lam("bb_" + name + col, () => ({ color: col }));
const M = {
  track: () => lam("bb_track", () => ({ map: stoneHD("bb_trackT", ["#647696", "#5f7292", "#6a7c9c", "#5a6d8c"], "#52647f"), color: "#d7e0ee" })),
  apron: () => lam("bb_apron", () => ({ map: stoneHD("bb_apronT", ["#c2bbae", "#bab2a2", "#c9c1b2", "#b3ab9c"], "#9d9687"), color: "#ece6da" })),
  concrete: () => lam("bb_conc", () => ({ map: stoneHD("bb_concT", ["#cfc8ba", "#c2bbae", "#d8d1c2", "#b5ad9c"], "#8f887a"), color: "#e8e2d4" })),
  stand: () => lam("bb_stand", () => ({ map: stoneHD("bb_standT", ["#8d99b4", "#7f8ba6", "#9aa5be", "#72809c"], "#5d6a84"), color: "#d5dcee" })),
  standDark: () => solid("standDark", "#46536e"),
  steel: () => solid("steel", "#7d8894"),
  steelDark: () => solid("steelDark", "#3d4552"),
  steelLite: () => solid("steelLite", "#a7b2bd"),
  deck: () => lam("bb_deck", () => ({ map: planksHD(), color: "#c9a87e" })),
  white: () => solid("white", "#f4f1ea"),
  dark: () => solid("dark", "#232836"),
  red: () => solid("red", "#c2453a"),
  orange: () => solid("orange", "#e07b2a"),
  teal: () => solid("teal", "#1f6f6b"),
  navy: () => solid("navy", "#1d2c4e"),
  gold: () => solid("gold", "#d9a441"),
  poolWall: () => solid("poolWall", "#2c4a66"),
  foamA: () => solid("foamA", "#bfe8f2"),
  foamB: () => solid("foamB", "#7fc9de"),
  foamC: () => solid("foamC", "#eaf7fa"),
  foamD: () => solid("foamD", "#4fa8c4"),
  corridor: () => lam("bb_corr", () => ({ map: stoneHD("bb_corrT", ["#9aa3b4", "#8b95a8", "#a8b0c0", "#7d879c"], "#646e82"), color: "#dde3ee" })),
  corridorFloor: () => lam("bb_corrF", () => ({ map: stoneHD("bb_corrFT", ["#4c586e", "#434f63", "#56637a", "#3a4457"], "#2e3747"), color: "#c4cede" })),
};
const box = (b: Batch, mat: Mat, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile = 2) =>
  b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1), tile), mat);
const groundQuad = (b: Batch, mat: Mat, x0: number, x1: number, z0: number, z1: number, y = 0, tile = 4) =>
  b.add(quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), (x1 - x0) / tile, (z1 - z0) / tile), mat);
const cylB = (b: Batch, mat: Mat, x: number, y: number, z: number, r: number, h: number, rTop = r) =>
  b.add(new THREE.CylinderGeometry(rTop, r, h, 14).translate(0, h / 2, 0), mat, new THREE.Matrix4().makeTranslation(x, y, z));
const ballB = (b: Batch, mat: Mat, x: number, y: number, z: number, r: number, sy = 1) =>
  b.add(new THREE.SphereGeometry(r, 12, 9), mat, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(1, sy, 1)));
const strutB = (b: Batch, mat: Mat, a: THREE.Vector3, c: THREE.Vector3, r: number) => {
  const d = new THREE.Vector3().subVectors(c, a), len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  b.add(new THREE.CylinderGeometry(r, r, len, 8), mat,
    new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), q, V(1, 1, 1)));
};
const strutMesh = (mat: Mat, a: THREE.Vector3, c: THREE.Vector3, r: number): THREE.Mesh => {
  const d = new THREE.Vector3().subVectors(c, a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  m.castShadow = true;
  return m;
};
const glowMat = (r: number, g: number, bl: number) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, bl), fog: false });
const bulb = (grp: THREE.Group, x: number, y: number, z: number, r: number, col = new THREE.Color(2.6, 1.7, 0.8)) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), new THREE.MeshBasicMaterial({ color: col, fog: false }));
  m.position.set(x, y, z); m.layers.set(NOINK); grp.add(m);
  return m;
};
/** canvas-texture sign plane (NOINK so no ink rectangle around signage) */
const signPlane = (w: number, h: number, tex: THREE.Texture): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.92, 0.92, 0.92), fog: false }));
  m.layers.set(NOINK);
  return m;
};
const textTex = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) =>
  ctex("bb_" + key, w, h, (g) => draw(g));

// ---------- 3D volumetric human (own module, pattern of backgrounds.tsx buildHuman) ----------
type Limb = { root: THREE.Group; joint: THREE.Group };
type HumanRig = { group: THREE.Group; tilt: THREE.Group; hips: THREE.Group; torso: THREE.Group;
  head: THREE.Group; eyes: THREE.Mesh[]; mouth: THREE.Mesh; armL: Limb; armR: Limb; legL: Limb; legR: Limb };
const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: Mat,
  x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
};
const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14);
const ballGeo = (r: number) => new THREE.SphereGeometry(r, 20, 16);
type HumanLook = { top: string; topDark: string; pants: string; shoes: string; skin: string; hair: string;
  bulk?: number; // 0.72 kurus .. 1.35 kekar
  jacket?: boolean; // jaket kedodoran (Raka)
  armor?: string; // warna aksen pelindung karbon (peserta kekar)
  bib?: string; // nomor dada/punggung
  helmet?: boolean;
};
const bibTex = (num: string, accent: string) => textTex("bib" + num, 256, 256, (g) => {
  g.fillStyle = "#f6f3ec"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = accent; g.lineWidth = 16; g.strokeRect(10, 10, 236, 236);
  g.fillStyle = "#1d2436"; g.font = "900 118px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(num, 128, 138);
});
const buildHuman = (o: HumanLook): HumanRig => {
  const bulk = o.bulk ?? 1;
  const group = new THREE.Group();
  const tilt = new THREE.Group(); group.add(tilt);
  const hips = new THREE.Group(); hips.position.y = 1.42; tilt.add(hips);
  const top = solid("top", o.top), topDark = solid("topD", o.topDark), pants = solid("pants", o.pants),
    shoes = solid("shoes", o.shoes), skin = solid("skin", o.skin), hair = solid("hair", o.hair);
  const carbon = solid("carbon", "#323b4a"), carbonLite = solid("carbonL", "#4a5568");
  const accent = o.armor ? solid("armor", o.armor) : topDark;
  const mkLeg = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 0.21 * Math.max(0.8, bulk), 0, 0); hips.add(root);
    part(root, capsule(0.165 * bulk, 0.38), pants, 0, -0.34, 0);
    if (o.armor) part(root, ballGeo(0.21 * bulk), carbon, 0, -0.3, 0.1, 1, 1.25, 0.75); // thigh guard
    const joint = new THREE.Group(); joint.position.y = -0.68; root.add(joint);
    part(joint, capsule(0.13 * bulk, 0.36), pants, 0, -0.31, 0);
    if (o.armor) {
      part(joint, ballGeo(0.16 * bulk), accent, 0, -0.04, 0.13, 1, 0.9, 0.7); // knee pad
      part(joint, capsule(0.145 * bulk, 0.3), carbonLite, 0, -0.34, 0.05); // shin guard
    }
    part(joint, new THREE.BoxGeometry(0.25, 0.14, 0.5), shoes, 0, -0.66, 0.09);
    part(joint, ballGeo(0.125), shoes, 0, -0.66, 0.33, 1, 0.62, 1);
    part(joint, new THREE.BoxGeometry(0.27, 0.05, 0.54), solid("sole", o.jacket ? "#8a7a63" : "#d8d2c4"), 0, -0.735, 0.09);
    if (o.jacket) { // sepatu lusuh: tambalan + tali lepas
      part(joint, new THREE.BoxGeometry(0.26, 0.05, 0.2), solid("patch", "#6e5a44"), 0, -0.58, 0.28);
      const lace = part(joint, new THREE.CylinderGeometry(0.016, 0.016, 0.3, 6), solid("lace", "#cbbfa4"), side * 0.16, -0.62, 0.3);
      lace.rotation.z = side * 0.9;
    }
    return { root, joint };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  part(hips, ballGeo(0.4), pants, 0, 0.02, 0, 1.02 * bulk, 0.72, 0.8 * bulk);
  if (o.armor) part(hips, new THREE.CylinderGeometry(0.44 * bulk, 0.46 * bulk, 0.2, 16), carbon, 0, 0.14, 0, 1, 1, 0.82); // belt
  const torso = new THREE.Group(); torso.position.y = 0.06; hips.add(torso);
  if (o.jacket) {
    // jaket kedodoran: badan jaket jauh lebih besar dari tubuh kurus di dalamnya
    part(torso, capsule(0.46, 0.62), top, 0, 0.42, 0, 1.12, 1, 0.88);
    part(torso, new THREE.CylinderGeometry(0.52, 0.58, 0.42, 16), top, 0, 0.02, 0, 1, 1, 0.85); // hem menggantung
    part(torso, new THREE.TorusGeometry(0.24, 0.09, 10, 18), topDark, 0, 0.92, 0.02).rotation.x = Math.PI / 2.3; // kerah longgar
    part(torso, ballGeo(0.34), topDark, 0, 0.86, -0.32, 1.05, 0.8, 0.75); // hood
    part(torso, new THREE.BoxGeometry(0.05, 0.8, 0.04), topDark, 0, 0.5, 0.42); // zipper
    for (const sd of [-1, 1]) {
      part(torso, new THREE.BoxGeometry(0.26, 0.3, 0.09), topDark, sd * 0.3, 0.14, 0.4); // kantong besar
      const ds = part(torso, new THREE.CylinderGeometry(0.022, 0.022, 0.4, 8), solid("draw", "#e8e2d2"), sd * 0.12, 0.66, 0.44);
      ds.rotation.x = 0.15;
    }
  } else {
    part(torso, capsule(0.41 * bulk, 0.52), top, 0, 0.46, 0, 1.06, 1, 0.8);
    if (o.armor) {
      part(torso, ballGeo(0.46 * bulk), carbon, 0, 0.52, 0.1, 1.08, 1.05, 0.72); // chest plate karbon
      part(torso, ballGeo(0.4 * bulk), carbonLite, 0, 0.5, -0.16, 1.05, 1, 0.6); // back plate
      part(torso, new THREE.BoxGeometry(0.5 * bulk, 0.09, 0.06), accent, 0, 0.68, 0.42 * bulk); // accent stripe
      const core = part(torso, ballGeo(0.075), glowMat(0.4, 1.8, 2.2) as unknown as Mat, 0, 0.52, 0.45 * bulk);
      core.castShadow = false;
    }
  }
  if (o.bib) {
    const tex = bibTex(o.bib, o.jacket ? "#c2453a" : (o.armor ?? "#3a7ab6"));
    const front = signPlane(0.52, 0.52, tex);
    front.position.set(0, 0.48, o.jacket ? 0.47 : 0.47 * bulk); front.rotation.x = -0.06; torso.add(front);
    const back = signPlane(0.52, 0.52, tex);
    back.position.set(0, 0.48, o.jacket ? -0.47 : -0.42 * bulk); back.rotation.y = Math.PI; torso.add(back);
  }
  const mkArm = (side: number): Limb => {
    const root = new THREE.Group(); root.position.set(side * 0.5 * Math.max(0.85, bulk), 0.8, 0); torso.add(root);
    if (o.armor) part(root, ballGeo(0.27 * bulk), carbon, side * 0.06, 0.08, 0, 1.1, 0.85, 1.05); // shoulder pad
    else part(root, ballGeo(o.jacket ? 0.21 : 0.19 * bulk), top, 0, 0, 0);
    part(root, capsule(o.jacket ? 0.175 : 0.135 * bulk, 0.32), o.armor ? carbonLite : top, 0, -0.28, 0);
    const joint = new THREE.Group(); joint.position.y = -0.56; root.add(joint);
    // lengan jaket kedodoran menutupi sebagian tangan Raka
    part(joint, capsule(o.jacket ? 0.165 : 0.11 * bulk, o.jacket ? 0.42 : 0.3), o.armor ? carbon : top, 0, o.jacket ? -0.3 : -0.24, 0);
    if (o.armor) part(joint, new THREE.BoxGeometry(0.2 * bulk, 0.34, 0.08), accent, 0, -0.26, 0.14 * bulk); // forearm guard stripe
    part(joint, ballGeo(0.13), o.armor ? carbonLite : skin, 0, -0.54, 0, 0.9, 1.05, 0.9); // hand / glove
    return { root, joint };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  const head = new THREE.Group(); head.position.y = 1.06; torso.add(head);
  part(head, new THREE.CylinderGeometry(0.13 * Math.max(0.8, bulk), 0.15, 0.24, 12), skin, 0, -0.12, 0);
  part(head, ballGeo(0.41), skin, 0, 0.22, 0, 0.94, 1.02, 0.92);
  if (o.helmet) {
    part(head, ballGeo(0.45), carbon, 0, 0.34, -0.04, 0.98, 0.82, 0.98); // helm karbon
    part(head, new THREE.BoxGeometry(0.62, 0.17, 0.1), glowMat(0.25, 0.9, 1.3) as unknown as Mat, 0, 0.26, 0.36); // visor
    part(head, new THREE.BoxGeometry(0.1, 0.3, 0.5), accent, 0, 0.66, -0.05); // crest stripe
    for (const sd of [-1, 1]) part(head, ballGeo(0.13), carbonLite, sd * 0.4, 0.18, 0, 0.5, 0.85, 0.8); // ear guard
  } else {
    part(head, ballGeo(0.43), hair, 0, 0.36, -0.05, 0.98, 0.78, 0.96);
    part(head, ballGeo(0.3), hair, 0.08, 0.48, 0.2, 1.15, 0.5, 0.8);
    if (o.jacket) { // rambut acak-acakan Raka
      part(head, ballGeo(0.2), hair, -0.24, 0.55, 0.05, 1, 0.7, 1);
      part(head, ballGeo(0.17), hair, 0.3, 0.5, -0.12, 1, 0.75, 1);
    }
  }
  const eyes = [-1, 1].map((sd) => part(head, ballGeo(0.045), solid("eye", "#17141c"), sd * 0.145, 0.24, 0.365, 1, 1.25, 0.6));
  part(head, ballGeo(0.05), skin, 0, 0.13, 0.39, 0.8, 1, 0.8);
  const mouth = part(head, new THREE.BoxGeometry(0.16, 0.028, 0.05), solid("mouth", "#8a4a3a"), 0, -0.02, 0.30); // tertanam separuh di wajah, tidak melayang/lepas
  for (const sd of [-1, 1]) part(head, ballGeo(0.09), skin, sd * 0.39, 0.2, 0, 0.45, 0.8, 0.7);
  group.scale.setScalar(0.88);
  return { group, tilt, hips, torso, head, eyes, mouth, armL, armR, legL, legR };
};

// ---------- poses ----------
type Pose = { hipsY: number; tiltX: number; tiltZ: number; torsoX: number; torsoZ: number;
  headX: number; headY: number; headZ: number;
  armL: [number, number, number]; armR: [number, number, number];
  legL: [number, number, number]; legR: [number, number, number] };
const P0: Pose = { hipsY: 1.42, tiltX: 0, tiltZ: 0, torsoX: 0, torsoZ: 0, headX: 0, headY: 0, headZ: 0,
  armL: [0, 0.13, -0.16], armR: [0, -0.13, -0.16], legL: [-0.04, 0.045, 0.07], legR: [0.04, -0.045, 0.07] };
const mkPose = (p: Partial<Pose>): Pose => ({ ...P0, ...p });
const lerpPose = (a: Pose, b: Pose, k: number): Pose => {
  const t = clamp01(k), L = (u: number, v: number) => mixN(u, v, t);
  const L3 = (u: [number, number, number], v: [number, number, number]): [number, number, number] =>
    [L(u[0], v[0]), L(u[1], v[1]), L(u[2], v[2])];
  return { hipsY: L(a.hipsY, b.hipsY), tiltX: L(a.tiltX, b.tiltX), tiltZ: L(a.tiltZ, b.tiltZ),
    torsoX: L(a.torsoX, b.torsoX), torsoZ: L(a.torsoZ, b.torsoZ),
    headX: L(a.headX, b.headX), headY: L(a.headY, b.headY), headZ: L(a.headZ, b.headZ),
    armL: L3(a.armL, b.armL), armR: L3(a.armR, b.armR), legL: L3(a.legL, b.legL), legR: L3(a.legR, b.legR) };
};
const applyPose = (r: HumanRig, p: Pose, blink = 0, pain = 0) => {
  r.tilt.rotation.set(p.tiltX, 0, p.tiltZ);
  r.hips.position.y = p.hipsY; r.hips.rotation.set(0, 0, 0);
  r.torso.rotation.set(p.torsoX, 0, p.torsoZ);
  r.head.rotation.set(p.headX, p.headY, p.headZ);
  const set = (l: Limb, a: [number, number, number]) => { l.root.rotation.set(a[0], 0, a[1]); l.joint.rotation.set(a[2], 0, 0); };
  set(r.armL, p.armL); set(r.armR, p.armR); set(r.legL, p.legL); set(r.legR, p.legR);
  for (const e of r.eyes) e.scale.y = blink ? 0.15 : pain > 0.5 ? 0.35 : 1.25;
  r.mouth.scale.set(1 + pain * 0.4, 1 + pain * 1.1, 1); // mulut meringis saat akting sakit, tetap menempel wajah
  r.mouth.rotation.z = pain * 0.35;
};
const poseIdle = (f: number, seed = 0): Pose => {
  const idle = Math.sin(f / 9 + seed) * 0.035;
  return mkPose({ hipsY: 1.42 + Math.sin(f / 7 + seed) * 0.012,
    armL: [idle, 0.13, -0.16], armR: [-idle, -0.13, -0.16] });
};
const poseRun = (phase: number, k = 1): Pose => {
  const sw = Math.sin(2 * Math.PI * phase), cw = Math.cos(2 * Math.PI * phase);
  return mkPose({ hipsY: 1.42 + 0.07 * Math.abs(cw) * k, torsoX: 0.17 * k, headX: -0.1 * k,
    legL: [-sw * 0.85 * k, 0.03, 0.3 + 0.95 * Math.max(0, -cw) * k],
    legR: [sw * 0.85 * k, -0.03, 0.3 + 0.95 * Math.max(0, cw) * k],
    armL: [sw * 0.75 * k, 0.16, -1.05 * k], armR: [-sw * 0.75 * k, -0.16, -1.05 * k] });
};
const poseWalk = (phase: number): Pose => poseRun(phase, 0.55);
const poseHurdle = (phase: number): Pose => mkPose({ hipsY: 1.5, torsoX: 0.32, headX: -0.16,
  legL: [-1.25, 0.05, 0.12], legR: [0.55, -0.08, 1.7],
  armL: [0.7, 0.5, -0.5], armR: [-0.9, -0.45, -0.7],
  ...(Math.sin(2 * Math.PI * phase) < 0 ? { legL: [0.55, 0.08, 1.7] as [number, number, number], legR: [-1.25, -0.05, 0.12] as [number, number, number] } : {}) });
const poseCrouchStart = (f: number, nervous = 0): Pose => mkPose({
  hipsY: 0.98, torsoX: 0.72, headX: -0.55, headY: nervous * Math.sin(f / 26) * 0.5,
  legL: [-0.95, 0.08, 1.55], legR: [0.62, -0.08, 1.15],
  armL: [-1.15, 0.22, -0.25], armR: [-1.15, -0.22, -0.25] });
const poseCelebrate = (f: number, seed = 0): Pose => {
  const b = Math.abs(Math.sin(f / 6 + seed));
  return mkPose({ hipsY: 1.42 + b * 0.14, headX: -0.18,
    armL: [Math.PI - 0.35, 0.45, -0.2], armR: [Math.PI - 0.35, -0.45, -0.2],
    legL: [-0.12, 0.1, 0.22], legR: [0.12, -0.1, 0.22] });
};
const poseFrustrated = (f: number, seed = 0): Pose => mkPose({
  hipsY: 1.36, torsoX: 0.22, headX: 0.42, headZ: Math.sin(f / 11 + seed) * 0.1,
  armL: [Math.PI - 0.9, 0.55, -2.2], armR: [Math.PI - 0.9, -0.55, -2.2],
  legL: [-0.14, 0.08, 0.3], legR: [0.14, -0.08, 0.3] });
/** tangan kanan memegangi bahu kiri (akting sakit Raka) */
const CLUTCH_R: [number, number, number] = [-0.98, -0.72, -2.2];
const poseHurtSit = (f: number): Pose => mkPose({
  hipsY: 0.52, torsoX: 0.3, torsoZ: 0.18, headX: 0.12, headZ: 0.22 + Math.sin(f / 8) * 0.04,
  legL: [-1.25, 0.22, 0.85], legR: [-1.05, -0.3, 1.25],
  armL: [0.55, 0.55, -0.15], armR: CLUTCH_R });
const poseCrawl = (phase: number): Pose => {
  const sw = Math.sin(2 * Math.PI * phase);
  return mkPose({ hipsY: 0.62, torsoX: 0.95, headX: -0.72, headZ: sw * 0.07,
    armL: [-1.25 + sw * 0.45, 0.3, -0.35], armR: CLUTCH_R,
    legL: [0.35 + sw * 0.4, 0.14, 1.65], legR: [0.35 - sw * 0.4, -0.14, 1.65] });
};
const poseStaggerWalk = (phase: number): Pose => {
  const p = poseWalk(phase);
  return { ...p, torsoX: 0.24, torsoZ: 0.12, headX: 0.22, headZ: 0.14, armR: CLUTCH_R };
};

// ---------- stadium / course / corridor (static Batch + dynamic refs) ----------
type Dyn = {
  crowd: THREE.Group; flags: THREE.Mesh[]; deck: THREE.Group; shutter: THREE.Mesh;
  startLights: THREE.MeshBasicMaterial[]; arcs: THREE.Group[]; anomalyMat: THREE.MeshBasicMaterial;
  corridorLights: THREE.MeshBasicMaterial[]; gateLight: THREE.MeshBasicMaterial;
  speedLines: THREE.LineSegments; dust: THREE.Mesh[]; debris: THREE.Mesh[]; posBoard: THREE.Mesh;
};
const bannerTex = (key: string, main: string, sub: string, bg = "#1d2c4e", fg = "#f6f3ec", accent = "#d9a441") =>
  textTex(key, 1024, 192, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 192);
    g.fillStyle = accent; g.fillRect(0, 0, 1024, 14); g.fillRect(0, 178, 1024, 14);
    g.fillStyle = fg; g.font = "900 84px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(main, 512, sub ? 78 : 98);
    if (sub) { g.font = "700 40px Arial"; g.fillStyle = accent; g.fillText(sub, 512, 148); }
  });
const screenTex = (key: string, title: string, col: string) => textTex(key, 512, 320, (g) => {
  g.fillStyle = "#0c1626"; g.fillRect(0, 0, 512, 320);
  g.strokeStyle = "#27405e"; g.lineWidth = 2;
  for (let x = 32; x < 512; x += 48) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 290); g.stroke(); }
  for (let y = 40; y < 320; y += 42) { g.beginPath(); g.moveTo(16, y); g.lineTo(496, y); g.stroke(); }
  g.strokeStyle = col; g.lineWidth = 6; g.beginPath();
  const r = rng(key.length * 77 + 13);
  for (let i = 0; i <= 12; i++) { const x = 24 + i * 39, y = 240 - r() * 150 - (i > 8 ? (i - 8) * 22 : 0); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  g.fillStyle = "#cfe6ff"; g.font = "800 34px Arial"; g.textAlign = "left"; g.fillText(title, 24, 36);
});
const buildStadium = (): { group: THREE.Group; dyn: Dyn } => {
  const grp = new THREE.Group(), b = new Batch();
  const dyn: Dyn = { crowd: new THREE.Group(), flags: [], deck: new THREE.Group(),
    shutter: new THREE.Mesh(), startLights: [], arcs: [],
    anomalyMat: glowMat(0.4, 0.05, 0.05), corridorLights: [], gateLight: glowMat(0.2, 1.6, 0.4),
    speedLines: new THREE.LineSegments(), dust: [], debris: [], posBoard: new THREE.Mesh() };

  // --- ground layers, non-overlapping territories, safe height gaps (anti flicker) ---
  groundQuad(b, M.apron(), -22, 26.5, -9.5, 9.5, -0.06, 5);
  groundQuad(b, M.apron(), 47.5, 66, -9.5, 9.5, -0.06, 5);
  groundQuad(b, M.apron(), 26.5, 47.5, -9.5, -5.7, -0.06, 5);
  groundQuad(b, M.apron(), 26.5, 47.5, 5.7, 9.5, -0.06, 5);
  groundQuad(b, M.track(), -15.5, 26.5, -5.2, 5.2, 0, 4);
  groundQuad(b, M.track(), 47.5, 58, -5.2, 5.2, 0, 4);
  for (let i = 0; i < 15; i++) { // lane lines
    const z = -4.2 + i * 0.6;
    box(b, solid("laneLine", "#aebdd2"), -15, 26.4, 0.03, 0.055, z - 0.022, z + 0.022, 0);
    box(b, solid("laneLine", "#aebdd2"), 47.6, 57.8, 0.03, 0.055, z - 0.022, z + 0.022, 0);
  }
  box(b, M.white(), -0.75, -0.35, 0.035, 0.065, -4.6, 4.6, 0); // start line
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) // checkered finish line x=52
    box(b, (i + j) % 2 ? M.dark() : M.white(), 51.7 + j * 0.32, 52.02 + j * 0.32, 0.035, 0.065, -4.5 + i * 0.75, -3.75 + i * 0.75, 0);
  // sponsor boards front (low, clear of action/subtitle), gap at the pool
  const boardTex = bannerTex("board", "AEGIS", "", "#f6f3ec", "#1d2c4e", "#c2453a");
  for (const [x0, x1] of [[-15, 25], [48.5, 57.5]] as const) {
    box(b, M.navy(), x0, x1, 0, 0.68, 6.7, 6.92, 2);
    for (let x = x0 + 2.5; x < x1 - 1; x += 5) {
      const p = signPlane(4.4, 0.58, boardTex); p.position.set(x, 0.35, 6.94); grp.add(p);
    }
  }

  // --- grandstand (back, z<0): tiers, roof truss, banner, booths, floodlights ---
  for (let row = 0; row < 9; row++) {
    const z0 = -9.6 - row * 1.35, y = 1.1 + row * 1.05;
    box(b, row % 2 ? M.stand() : M.standDark(), -20, 64, 0, y, z0 - 1.35, z0, 3);
  }
  box(b, M.standDark(), -20, 64, 10.6, 11.4, -22.4, -21.6, 3); // back wall top
  for (let x = -18; x <= 62; x += 8) { // roof columns + truss
    cylB(b, M.steelDark(), x, 10.4, -21.8, 0.22, 4.2);
    strutB(b, M.steelDark(), V(x, 14.4, -21.8), V(x, 12.6, -10.6), 0.14);
    strutB(b, M.steel(), V(x, 12.6, -10.6), V(x + 8, 14.4, -21.8), 0.07);
  }
  const roof = new THREE.Mesh(boxGeo(V(-21, 0, -11.2), V(65, 0.28, 0), 4), M.navy());
  roof.position.set(0, 13.9, -11.2); roof.rotation.x = 0.16; roof.castShadow = true; roof.receiveShadow = true; grp.add(roof);
  box(b, M.navy(), -20, 64, 0, 1.05, -9.7, -9.35, 3); // stand front wall
  const frontBanner = signPlane(30, 1.35, bannerTex("front", "AEGIS GAUNTLET", "", "#1d2c4e", "#f6f3ec", "#d9a441"));
  frontBanner.position.set(20, 1.85, -9.3); grp.add(frontBanner);
  for (const [x, label] of [[18, "KOMENTATOR"], [42, "AEGIS VIP"]] as const) { // booths in the stand
    box(b, M.steelDark(), x - 3.4, x + 3.4, 7.2, 7.5, -16.6, -13.4, 1);
    box(b, M.navy(), x - 3.4, x + 3.4, 10.1, 10.45, -16.6, -13.4, 1);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.5, 0.08),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 0.65, 0.85), transparent: true, opacity: 0.13, fog: false }));
    glass.position.set(x, 8.8, -13.45); glass.layers.set(NOINK); grp.add(glass);
    const s = signPlane(5.6, 0.8, bannerTex("booth" + label, label, "", "#f6f3ec", "#1d2c4e", "#d9a441"));
    s.position.set(x, 10.75, -13.4); grp.add(s);
  }
  for (const x of [-11, 24, 57]) { // floodlight towers
    cylB(b, M.steelDark(), x, 0, -8.6, 0.24, 13.5);
    box(b, M.steelDark(), x - 1.5, x + 1.5, 13.5, 14.7, -8.85, -8.4, 0);
    for (let i = 0; i < 4; i++) bulb(grp, x - 1.05 + i * 0.7, 14.1, -8.32, 0.21, new THREE.Color(1.5, 1.5, 1.4));
  }
  // flags on the roof edge (dynamic wave)
  const flagCols = ["#c2453a", "#d9a441", "#1f6f6b", "#3a7ab6", "#7a4a8c"];
  for (let i = 0; i < 9; i++) {
    const x = -14 + i * 9.5;
    cylB(b, M.steel(), x, 12.4, -10.9, 0.05, 2.6);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.0, 0.05),
      lam("bb_flag" + flagCols[i % 5], () => ({ color: flagCols[i % 5] })));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.0, 0.065), M.white());
    stripe.position.set(0.48, 0, 0); fl.add(stripe);
    fl.position.set(x + 0.87, 14.45, -10.9); fl.castShadow = true;
    dyn.flags.push(fl); grp.add(fl);
  }
  // distant city skyline behind the stand
  const rCity = rng(4242);
  for (let i = 0; i < 16; i++) {
    const x = -34 + i * 8.5 + (rCity() - 0.5) * 3, h = 12 + rCity() * 20;
    box(b, solid("city" + (i % 3), ["#93a5c2", "#a2b1ca", "#8799b8"][i % 3]), x - 2.6, x + 2.6, 0, h, -68 - rCity() * 16, -60 - rCity() * 16, 0);
  }

  // --- crowd: seated spectators, merged, gentle bob as one group ---
  {
    const cb = new Batch();
    const cols = ["#c2453a", "#3a7ab6", "#e8a13a", "#7a4a8c", "#4c9a37", "#d96a8c", "#e8e2d2", "#2a8c8c", "#d9a441", "#5a6d8c"];
    const skins = ["#f0bd8f", "#e8b088", "#c98a5e", "#f5c9a0"];
    const r = rng(20261211);
    for (let row = 0; row < 9; row++) {
      const z = -10.25 - row * 1.35, y = 1.1 + row * 1.05;
      for (let x = -19; x < 63; x += 1.02) {
        if ((x > 13.5 && x < 22.5 && row > 5) || (x > 37.5 && x < 46.5 && row > 5)) continue; // booths
        if (Math.abs(((x + 20) % 12)) < 0.55) continue; // aisles
        if (r() < 0.14) continue; // empty seats
        const jx = x + (r() - 0.5) * 0.3, col = cols[Math.floor(r() * cols.length)];
        const pants = ["#2e3a52", "#3a4252", "#4a4238", "#232836"][Math.floor(r() * 4)];
        cb.add(ballGeo(0.27), solid("crowdPants", pants),
          new THREE.Matrix4().compose(V(jx, y + 0.16, z + 0.05), new THREE.Quaternion(), V(1.05, 0.72, 0.9)));
        for (const sd of [-1, 1]) { // paha duduk ke depan + betis turun: penonton bervolume, bukan kartu
          cb.add(capsule(0.085, 0.3), solid("crowdPants", pants),
            new THREE.Matrix4().compose(V(jx + sd * 0.14, y + 0.14, z + 0.34),
              new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2.25, 0, sd * 0.08)), V(1, 1, 1)));
          cb.add(capsule(0.07, 0.26), solid("crowdPants", pants),
            new THREE.Matrix4().makeTranslation(jx + sd * 0.17, y - 0.08, z + 0.52));
          cb.add(ballGeo(0.09), solid("crowdShoe", "#33302c"),
            new THREE.Matrix4().compose(V(jx + sd * 0.17, y - 0.3, z + 0.58), new THREE.Quaternion(), V(0.85, 0.55, 1.5)));
        }
        cb.add(capsule(0.23, 0.34), solid("crowd", col),
          new THREE.Matrix4().makeTranslation(jx, y + 0.44, z));
        cb.add(ballGeo(0.185), solid("crowdSkin", skins[Math.floor(r() * skins.length)]),
          new THREE.Matrix4().makeTranslation(jx, y + 0.98, z));
        cb.add(ballGeo(0.19), solid("crowdHair", HAIRS[Math.floor(r() * HAIRS.length)]),
          new THREE.Matrix4().compose(V(jx, y + 1.07, z - 0.035), new THREE.Quaternion(), V(0.98, 0.72, 0.96)));
        const cheerArm = r() < 0.17;
        for (const sd of [-1, 1]) // lengan 3D: bersorak ke atas atau turun di sisi badan
          cb.add(capsule(0.07, 0.4), solid("crowd", col),
            new THREE.Matrix4().compose(V(jx + sd * 0.3, y + (cheerArm ? 0.95 : 0.5), z + 0.03),
              new THREE.Quaternion().setFromEuler(new THREE.Euler(cheerArm ? 0 : 0.18, 0, sd * (cheerArm ? -0.5 : 0.22))), V(1, 1, 1)));
      }
    }
    cb.build(dyn.crowd, false);
    grp.add(dyn.crowd);
    { // gaya referensi (orisinal): speed line, debu kaki, serpihan kontak, papan posisi
      const pts: number[] = [], rr = rng(4242);
      for (let i = 0; i < 16; i++) { const y = 0.35 + rr() * 1.6, z = -0.9 + rr() * 1.8, x = -rr() * 1.4;
        pts.push(x, y, z, x - 0.9 - rr() * 0.9, y, z); }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      dyn.speedLines = new THREE.LineSegments(lg,
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
      dyn.speedLines.visible = false; grp.add(dyn.speedLines);
      const dustMat = new THREE.MeshBasicMaterial({ color: 0xd8c49a, transparent: true, opacity: 0.16 });
      for (let i = 0; i < 10; i++) { const d = new THREE.Mesh(ballGeo(0.16), dustMat);
        d.visible = false; dyn.dust.push(d); grp.add(d); }
      const debMat = solid("debris", "#8b93a1");
      for (let i = 0; i < 12; i++) { const d = new THREE.Mesh(boxGeo(V(-0.045, -0.025, -0.035), V(0.045, 0.025, 0.035), 0), debMat);
        d.visible = false; dyn.debris.push(d); grp.add(d); }
      dyn.posBoard = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15),
        new THREE.MeshBasicMaterial({ map: bannerTex("pos10", "POSISI 10", "RAKA \u2022 099", "#1d2c4e", "#f6f3ec", "#d9a441") }));
      dyn.posBoard.position.set(52.6, 7.15, 0); dyn.posBoard.visible = false; grp.add(dyn.posBoard);
      const posBoard2 = dyn.posBoard.clone();
      posBoard2.position.set(51.55, 4.55, 4.75); posBoard2.rotation.y = Math.PI / 2;
      posBoard2.scale.setScalar(0.72); grp.add(posBoard2);
      (dyn as unknown as { posBoard2: THREE.Mesh }).posBoard2 = posBoard2;
    }
  }

  // --- tunnel mouth (participants enter visibly) + end wall ---
  box(b, M.standDark(), -16.4, -15.4, 0, 8.5, -9.5, -4.9, 2);
  box(b, M.standDark(), -16.4, -15.4, 0, 8.5, 4.9, 9.5, 2);
  box(b, M.standDark(), -16.4, -15.4, 4.4, 8.5, -4.9, 4.9, 2);
  box(b, M.dark(), -17.2, -16.35, 0, 4.4, -4.9, 4.9, 0); // tunnel darkness
  const tunSign = signPlane(8.6, 1.15, bannerTex("tunnel", "PESERTA", "", "#c2453a", "#f6f3ec", "#f6f3ec"));
  tunSign.position.set(-15.32, 5.15, 0); tunSign.rotation.y = Math.PI / 2; grp.add(tunSign);

  // --- hurdles (rintangan) ---
  for (const hx of HURDLES) {
    for (let i = 0; i < 9; i++)
      box(b, i % 2 ? M.white() : M.red(), hx - 0.09, hx + 0.09, 0.78, 0.98, -4.5 + i, -3.5 + i, 0);
    for (const z of [-4.4, -1.5, 1.5, 4.4]) {
      strutB(b, M.steelDark(), V(hx, 0, z), V(hx, 0.85, z), 0.045);
      box(b, M.steelDark(), hx - 0.4, hx + 0.4, 0, 0.07, z - 0.09, z + 0.09, 0);
    }
  }
  const hurdleSign = signPlane(5.2, 0.95, bannerTex("rintangan", "RINTANGAN", "", "#e07b2a", "#fff", "#fff"));
  hurdleSign.position.set(15, 2.6, -5.6); grp.add(hurdleSign);
  for (const z of [-5.6]) { cylB(b, M.steelDark(), 12.6, 0, z, 0.07, 2.2); cylB(b, M.steelDark(), 17.4, 0, z, 0.07, 2.2); }

  // --- foam pool (kolam busa bertegangan) ---
  box(b, M.poolWall(), 26.5, 47.5, -1.7, -1.55, -5.7, 5.7, 3); // pool floor
  box(b, M.poolWall(), 26.5, 47.5, -1.7, 0.12, -5.7, -5.25, 2);
  box(b, M.poolWall(), 26.5, 47.5, -1.7, 0.12, 5.25, 5.7, 2);
  box(b, M.poolWall(), 26.5, 27.0, -1.7, 0.12, -5.7, 5.7, 2);
  box(b, M.poolWall(), 47.0, 47.5, -1.7, 0.12, -5.7, 5.7, 2);
  box(b, M.gold(), 26.4, 47.6, 0.12, 0.2, -5.8, -5.2, 0); // hazard rim
  box(b, M.gold(), 26.4, 47.6, 0.12, 0.2, 5.2, 5.8, 0);
  {
    const fb = new Batch(); const r = rng(777);
    const foams = [M.foamA(), M.foamB(), M.foamC(), M.foamD()];
    for (let x = 27.6; x < 46.6; x += 0.92) for (let z = -4.7; z < 4.9; z += 0.92) {
      const s = 0.8 + r() * 0.14, y = -0.95 + r() * 0.55;
      fb.add(boxGeo(V(-s / 2, -s / 2, -s / 2), V(s / 2, s / 2, s / 2), 0),
        foams[Math.floor(r() * 4)],
        new THREE.Matrix4().compose(V(x + (r() - 0.5) * 0.15, y, z + (r() - 0.5) * 0.15),
          new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.35, r() * 0.8, (r() - 0.5) * 0.35)), V(1, 1, 1)));
    }
    fb.build(grp, false);
  }
  const poolSign = signPlane(7.6, 1.05, bannerTex("pool", "⚡ KOLAM BUSA BERTEGANGAN", "", "#f2c13a", "#1d2436", "#c2453a"));
  poolSign.position.set(37, 1.05, -5.95); grp.add(poolSign);
  // electric arcs over the foam (dynamic flicker)
  const arcMat = glowMat(0.5, 2.2, 2.8);
  const rArc = rng(99);
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const x0 = 29 + rArc() * 14, z0 = (i % 2 ? 1 : -1) * (3.9 + rArc() * 0.9);
    let p = V(x0, 0.15, z0);
    for (let k = 1; k <= 5; k++) {
      const q = V(x0 + k * 0.55, 0.15 + (k % 2 ? 0.55 : 0.05) + rArc() * 0.2, z0 + (rArc() - 0.5) * 0.5);
      const s = strutMesh(arcMat as unknown as Mat, p, q, 0.035); s.castShadow = false; s.layers.set(NOINK);
      g.add(s); p = q;
    }
    dyn.arcs.push(g); grp.add(g);
  }

  // --- ramps + suspension bridge deck (deck group sways after the cable snap) ---
  for (const [x0, x1, flip] of [[26, 29, 1], [45, 48, -1]] as const) {
    const len = Math.hypot(x1 - x0, DECK_Y);
    const ramp = new THREE.Mesh(boxGeo(V(-len / 2, -0.16, -3.6), V(len / 2, 0, 3.6), 2.5), M.deck());
    ramp.position.set((x0 + x1) / 2, DECK_Y / 2, 0);
    ramp.rotation.z = flip * Math.atan2(DECK_Y, x1 - x0);
    ramp.castShadow = true; ramp.receiveShadow = true; grp.add(ramp);
    for (const sd of [-1, 1]) {
      strutB(b, M.steel(), V(x0, flip > 0 ? 0.95 : DECK_Y + 0.95, sd * 3.55),
        V(x1, flip > 0 ? DECK_Y + 0.95 : 0.95, sd * 3.55), 0.055);
      box(b, M.steelDark(), Math.min(x0, x1), Math.max(x0, x1), -0.1, 0.35, sd * 3.6 - 0.14, sd * 3.6 + 0.14, 1);
    }
  }
  {
    const db = new Batch();
    for (let x = 29; x < 45; x += 0.82) { // deck planks following the sag
      const y = groundYAt(x + 0.41);
      box(db, M.deck(), x, x + 0.76, y - 0.17, y, -3.6, 3.6, 2.2);
    }
    for (const sd of [-1, 1]) { // rails + posts on the deck
      let prev = V(29, groundYAt(29) + 0.95, sd * 3.55);
      let prevMid = V(29, groundYAt(29) + 0.5, sd * 3.55);
      for (let x = 30.6; x <= 45.01; x += 1.6) {
        const y = groundYAt(Math.min(x, 45));
        strutB(db, M.steel(), prev, V(x, y + 0.95, sd * 3.55), 0.055);
        strutB(db, M.steel(), prevMid, V(x, y + 0.5, sd * 3.55), 0.035);
        strutB(db, M.steelDark(), V(x, y, sd * 3.55), V(x, y + 0.95, sd * 3.55), 0.045);
        prev = V(x, y + 0.95, sd * 3.55); prevMid = V(x, y + 0.5, sd * 3.55);
      }
    }
    db.build(dyn.deck);
    grp.add(dyn.deck);
  }
  for (const tx of [29, 45]) { // bridge towers
    for (const sd of [-1, 1]) {
      box(b, M.steelDark(), tx - 0.32, tx + 0.32, -0.4, 10, sd * 3.9 - 0.32, sd * 3.9 + 0.32, 1.2);
      box(b, M.red(), tx - 0.36, tx + 0.36, 9.2, 10.05, sd * 3.9 - 0.36, sd * 3.9 + 0.36, 0);
    }
    box(b, M.steelDark(), tx - 0.26, tx + 0.26, 6.4, 6.95, -3.9, 3.9, 1.2);
    box(b, M.steelDark(), tx - 0.26, tx + 0.26, 9.55, 10.05, -3.9, 3.9, 1.2);
    // TANPA palang silang di pintu jembatan (Aldy): jalur peserta bersih,
    // menara hanya tiang samping + balok atas di atas kepala.
  }
  for (const sd of [-1, 1]) { // main cables + hangers + anchor cables
    let prev = V(24.5, 0.3, sd * 4.4);
    const pts: THREE.Vector3[] = [prev, V(29, 9.9, sd * 3.85)];
    for (let i = 1; i <= 8; i++) {
      const x = 29 + (16 * i) / 8;
      pts.push(V(x, 4.35 + 5.55 * ((x - 37) / 8) ** 2, sd * 3.8));
    }
    pts.push(V(49.5, 0.3, sd * 4.4));
    for (let i = 1; i < pts.length; i++) strutB(b, M.steelDark(), pts[i - 1], pts[i], 0.07);
    for (let i = 2; i < pts.length - 2; i++)
      strutB(b, M.steel(), pts[i], V(pts[i].x, groundYAt(pts[i].x) + 0.95, sd * 3.55), 0.03);
    box(b, M.concrete(), 23.9, 25.1, -0.1, 0.55, sd * 4.4 - 0.6, sd * 4.4 + 0.6, 1);
    box(b, M.concrete(), 48.9, 50.1, -0.1, 0.55, sd * 4.4 - 0.6, sd * 4.4 + 0.6, 1);
  }
  // pillar base platform + hinge INSIDE the rail line (z=-2.55, rail z=-3.55):
  // pelat pangkal pilar tidak lagi menembus rail/dek (laporan Aldy: tembus jembatan)
  box(b, M.steelDark(), 41.9, 43.3, DECK_Y - 0.55, DECK_Y - 0.28, -3.15, -1.95, 0.8);
  box(b, M.gold(), 41.9, 43.3, DECK_Y - 0.28, DECK_Y - 0.14, -3.15, -1.95, 0);
  for (const dx of [-0.52, 0.52]) cylB(b, M.steel(), 42.6 + dx, DECK_Y - 0.14, -2.55, 0.09, 0.42);
  strutB(b, M.steel(), V(42.08, DECK_Y + 0.18, -2.55), V(43.12, DECK_Y + 0.18, -2.55), 0.07); // poros engsel
  const bridgeSign = signPlane(6.4, 0.95, bannerTex("bridge", "JEMBATAN GANTUNG", "", "#1d2c4e", "#f6f3ec", "#d9a441"));
  bridgeSign.position.set(37, 7.6, -4.35); grp.add(bridgeSign);

  // --- start gantry with buzzer lights ---
  for (const sd of [-1, 1]) box(b, M.steelDark(), -0.75, -0.25, 0, 5.6, sd * 5.7 - 0.25, sd * 5.7 + 0.25, 1); // tiang di luar lintasan: tidak menutup Raka
  box(b, M.steelDark(), -0.75, -0.25, 5.15, 5.75, -5.95, 5.95, 1);
  const startSign = signPlane(7.4, 1.05, bannerTex("start", "START", "", "#c2453a", "#fff", "#fff"));
  startSign.position.set(-0.18, 5.45, 0); startSign.rotation.y = Math.PI / 2; grp.add(startSign);
  for (let i = 0; i < 3; i++) {
    const mat = glowMat(2.4, 0.3, 0.25); dyn.startLights.push(mat);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), mat);
    lamp.position.set(-0.1, 4.55, -1.1 + i * 1.1); lamp.layers.set(NOINK); grp.add(lamp);
    box(b, M.dark(), -0.42, -0.12, 4.28, 4.82, -1.42 + i * 1.1, -0.78 + i * 1.1, 0);
  }

  // --- finish arch + closing gate (gerbang tutup setelah urutan 10) ---
  for (const sd of [-1, 1]) box(b, M.navy(), 51.7, 52.5, 0, 6.2, sd * 4.9 - 0.4, sd * 4.9 + 0.4, 1.2);
  box(b, M.navy(), 51.7, 52.5, 5.5, 6.45, -5.3, 5.3, 1.2);
  const finSign = signPlane(8.8, 1.2, bannerTex("finish", "FINISH — 10 TERCEPAT", "", "#1f6f6b", "#fff", "#d9a441"));
  finSign.position.set(52.58, 5.95, 0); finSign.rotation.y = Math.PI / 2; grp.add(finSign);
  const finSign2 = signPlane(8.8, 1.2, bannerTex("finish2", "FINISH — 10 TERCEPAT", "", "#1f6f6b", "#fff", "#d9a441"));
  finSign2.position.set(51.62, 5.95, 0); finSign2.rotation.y = -Math.PI / 2; grp.add(finSign2);
  box(b, M.steelDark(), 52.55, 53.15, 5.05, 5.6, -4.7, 4.7, 0.8); // shutter housing
  const shutterTex = textTex("shutter", 256, 512, (g) => {
    g.fillStyle = "#8b96a4"; g.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 42) { g.fillStyle = "#6d7885"; g.fillRect(0, y, 256, 9); g.fillStyle = "#a7b2bd"; g.fillRect(0, y + 9, 256, 5); }
    g.fillStyle = "#c2453a"; g.fillRect(0, 470, 256, 42);
  });
  const shutter = new THREE.Mesh(boxGeo(V(-0.09, -2.6, -4.55), V(0.09, 2.6, 4.55), 0),
    lam("bb_shutter", () => ({ map: shutterTex })));
  shutter.position.set(52.85, 7.7, 0); shutter.castShadow = true; shutter.receiveShadow = true;
  dyn.shutter = shutter; grp.add(shutter);
  const gateLamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), dyn.gateLight);
  gateLamp.position.set(52.85, 5.85, 0); gateLamp.layers.set(NOINK); grp.add(gateLamp);

  // --- building facade + corridor + control room ---
  box(b, M.corridor(), 57.8, 58.5, 0, 7.2, -7.5, 0, 2.5);
  box(b, M.corridor(), 57.8, 58.5, 0, 7.2, 2.4, 7.5, 2.5);
  box(b, M.corridor(), 57.8, 58.5, 3.7, 7.2, 0, 2.4, 2.5);
  box(b, M.navy(), 57.6, 58.7, 7.2, 7.75, -7.7, 7.7, 2);
  const doorSign = signPlane(6.8, 1.0, bannerTex("door", "RUANG KONTROL →", "", "#1d2c4e", "#f6f3ec", "#d9a441"));
  doorSign.position.set(57.72, 4.45, 1.2); doorSign.rotation.y = -Math.PI / 2; grp.add(doorSign);
  const aegisSign = signPlane(9.5, 1.5, bannerTex("aegisB", "AEGIS CORP", "", "#f6f3ec", "#1d2c4e", "#c2453a"));
  aegisSign.position.set(57.72, 6.3, -2.6); aegisSign.rotation.y = -Math.PI / 2; grp.add(aegisSign);
  // corridor: floor, back wall, cutaway front (pillars + low glass), partial ceiling
  box(b, M.corridorFloor(), 58.5, 80, -0.14, 0, -3.7, 3.7, 2.5);
  box(b, M.corridor(), 58.5, 92, 0, 5.4, -4.05, -3.7, 2.5);
  box(b, M.corridor(), 58.5, 92, 5.0, 5.45, -4.05, 2.3, 2.5); // ceiling slab (cutaway front)
  box(b, M.corridor(), 58.5, 92, 4.35, 5.0, 3.5, 3.85, 2.5); // front header band
  for (let x = 58.5; x <= 92; x += 5.6) {
    box(b, M.steelDark(), x - 0.18, x + 0.18, 0, 5.0, 3.45, 3.8, 0.8);
    box(b, M.steelDark(), x - 0.14, x + 0.14, 4.72, 5.0, -3.7, 3.7, 0.8); // ceiling beam
  }
  const glassRail = new THREE.Mesh(new THREE.BoxGeometry(33.5, 0.85, 0.06),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.72, 0.9), transparent: true, opacity: 0.32, fog: false }));
  glassRail.position.set(75.25, 0.43, 3.62); glassRail.layers.set(NOINK); grp.add(glassRail);
  box(b, M.steel(), 58.5, 92, 0.85, 0.95, 3.55, 3.7, 1);
  for (let x = 61; x < 80; x += 4.7) { // corridor light strips (chase toward control room)
    const mat = glowMat(1.7, 1.85, 2.0); dyn.corridorLights.push(mat);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.09, 0.3), mat);
    strip.position.set(x, 4.9, -1.2); strip.layers.set(NOINK); grp.add(strip);
    const wallStrip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.06), mat);
    wallStrip.position.set(x, 3.35, -3.66); wallStrip.layers.set(NOINK); grp.add(wallStrip);
  }
  const poster1 = signPlane(3.4, 1.7, bannerTex("poster1", "AEGIS GAUNTLET", "TEKNOLOGI DI ATAS SEGALANYA", "#1d2c4e", "#f6f3ec", "#d9a441"));
  poster1.position.set(64, 2.2, -3.66); grp.add(poster1);
  const poster2 = signPlane(3.4, 1.7, screenTex("poster2", "TELEMETRI PESERTA", "#39d0d8"));
  poster2.position.set(71.5, 2.2, -3.66); grp.add(poster2);
  const poster3 = signPlane(3.4, 1.7, bannerTex("poster3", "099", "PESERTA TERDAFTAR", "#f6f3ec", "#1d2436", "#c2453a"));
  poster3.position.set(77.2, 2.2, -3.66); grp.add(poster3);
  for (const x of [60.5, 67.5, 74.5]) { // corridor benches / crates, clear of Raka lane z~1
    box(b, M.steelDark(), x, x + 2.2, 0.42, 0.55, -3.45, -2.75, 0.8);
    box(b, M.steelDark(), x + 0.15, x + 0.35, 0, 0.42, -3.35, -2.85, 0);
    box(b, M.steelDark(), x + 1.85, x + 2.05, 0, 0.42, -3.35, -2.85, 0);
  }
  cylB(b, M.steel(), 59.3, 0, -3.2, 0.3, 1.05); cylB(b, M.teal(), 60.1, 0, -3.25, 0.3, 1.05);
  // control room glass partition x=80 with door opening z 0..2.1
  const glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.72, 0.9), transparent: true, opacity: 0.3, fog: false });
  for (const [z0, z1, y0, y1] of [[-3.7, 0, 0, 5], [2.1, 3.7, 0, 5], [0, 2.1, 3.6, 5]] as const) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.07, y1 - y0, z1 - z0), glassMat);
    g.position.set(80, (y0 + y1) / 2, (z0 + z1) / 2); g.layers.set(NOINK); grp.add(g);
  }
  box(b, M.steelDark(), 79.85, 80.15, 0, 5.0, -0.12, 0.12, 0.6);
  box(b, M.steelDark(), 79.85, 80.15, 0, 5.0, 1.98, 2.22, 0.6);
  box(b, M.steelDark(), 79.85, 80.15, 3.55, 5.0, 0, 2.1, 0.6);
  const ctrlSign = signPlane(5.6, 0.85, bannerTex("ctrl", "RUANG KONTROL", "", "#1d2c4e", "#f6f3ec", "#39d0d8"));
  ctrlSign.position.set(79.8, 4.35, 1.05); ctrlSign.rotation.y = -Math.PI / 2; grp.add(ctrlSign);
  // control room interior: floor, end wall, big screens, consoles, chairs
  box(b, M.corridorFloor(), 80, 92.5, -0.14, 0, -3.7, 3.7, 2.5);
  box(b, M.corridor(), 92.2, 92.6, 0, 5.4, -4.05, 3.9, 2.5);
  const scr1 = signPlane(5.4, 3.1, screenTex("scr1", "TELEMETRI 099", "#39d0d8"));
  scr1.position.set(84.2, 2.9, -3.66); grp.add(scr1);
  const scr2 = signPlane(4.2, 2.5, screenTex("scr2", "BEBAN STRUKTUR", "#d9a441"));
  scr2.position.set(89.6, 2.75, -3.66); grp.add(scr2);
  const anomaly = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.05), dyn.anomalyMat);
  anomaly.position.set(84.2, 1.02, -3.64); anomaly.layers.set(NOINK); grp.add(anomaly);
  const anomalyTex = signPlane(3.6, 1.05, textTex("anomaly", 512, 150, (g) => {
    g.clearRect(0, 0, 512, 150);
    g.fillStyle = "#fff"; g.font = "900 62px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("⚠ ANOMALI 099", 256, 78);
  }));
  (anomalyTex.material as THREE.MeshBasicMaterial).transparent = true;
  anomalyTex.position.set(84.2, 1.02, -3.6); grp.add(anomalyTex);
  for (const x of [83.2, 86.4, 89.6]) { // consoles + monitors + chairs
    box(b, M.steelDark(), x - 1.3, x + 1.3, 0, 0.95, -3.1, -2.15, 0.8);
    const mon = signPlane(1.7, 1.05, screenTex("mon" + x, "DATA", "#7fe08a"));
    mon.position.set(x, 1.62, -2.85); mon.rotation.x = -0.1; grp.add(mon);
    box(b, M.dark(), x - 0.42, x + 0.42, 0.55, 0.68, -1.55, -0.95, 0);
    box(b, M.dark(), x - 0.42, x + 0.42, 0.68, 1.5, -1.05, -0.92, 0);
    cylB(b, M.steel(), x, 0, -1.25, 0.07, 0.55);
  }
  for (let i = 0; i < 5; i++) bulb(grp, 81.5 + i * 2.4, 4.75, -3.55, 0.09,
    i % 2 ? new THREE.Color(0.4, 2.0, 2.4) : new THREE.Color(2.4, 1.2, 0.4));

  b.build(grp);
  return { group: grp, dyn };
};

// ---------- drone siaran (3D, rotor berputar, mata sensor) ----------
type DroneRig = { group: THREE.Group; rotors: THREE.Group[]; eyeMat: THREE.MeshBasicMaterial };
const buildDrone = (accentCol = "#c2453a"): DroneRig => {
  const group = new THREE.Group();
  const body = solid("droneBody", "#2c3444"), lite = solid("droneLite", "#4a5568"), accent = solid("droneAcc", accentCol);
  part(group, ballGeo(0.42), body, 0, 0, 0, 1.25, 0.62, 1);
  part(group, new THREE.BoxGeometry(0.95, 0.2, 0.62), lite, 0, 0.16, 0);
  part(group, new THREE.BoxGeometry(0.7, 0.12, 0.5), accent, 0, -0.2, 0);
  const eyeMat = glowMat(3.0, 0.4, 0.35);
  part(group, ballGeo(0.17), eyeMat as unknown as Mat, 0.48, -0.05, 0);
  part(group, new THREE.CylinderGeometry(0.1, 0.13, 0.22, 12), body, 0.3, -0.34, 0); // camera gimbal
  part(group, ballGeo(0.085), glowMat(0.4, 1.6, 2.2) as unknown as Mat, 0.3, -0.46, 0);
  const rotors: THREE.Group[] = [];
  for (const [dx, dz] of [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]] as const) {
    const arm = part(group, new THREE.CylinderGeometry(0.055, 0.055, 0.95, 8), lite, dx / 2, 0.1, dz / 2);
    arm.rotation.z = Math.PI / 2; arm.rotation.y = -Math.atan2(dz, dx);
    part(group, new THREE.CylinderGeometry(0.11, 0.13, 0.2, 10), body, dx, 0.14, dz);
    const rotor = new THREE.Group(); rotor.position.set(dx, 0.3, dz); group.add(rotor);
    for (let i = 0; i < 3; i++) {
      const blade = part(rotor, new THREE.BoxGeometry(0.92, 0.025, 0.11), solid("blade", "#171c26"), 0, 0, 0);
      blade.rotation.y = (i * Math.PI) / 3; blade.castShadow = false;
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.48, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.82, 0.95), transparent: true, opacity: 0.16, depthWrite: false, fog: false }));
    disc.layers.set(NOINK); rotor.add(disc);
    rotors.push(rotor);
    const leg = part(group, new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), lite, dx * 0.8, -0.36, dz * 0.8);
    leg.rotation.z = dx > 0 ? -0.25 : 0.25;
  }
  const fin = part(group, new THREE.BoxGeometry(0.34, 0.3, 0.05), accent, -0.55, 0.28, 0);
  fin.rotation.z = 0.35;
  return { group, rotors, eyeMat };
};

// ---------- pilar baja besar (I-beam column, origin = centre, local +y = length) ----------
const PILLAR_LEN = 8;
const buildPillar = (): THREE.Group => {
  const g = new THREE.Group();
  const steel = solid("pillar", "#6d7885"), dark = solid("pillarD", "#49525e"), lite = solid("pillarL", "#98a4b0");
  part(g, new THREE.BoxGeometry(0.62, PILLAR_LEN, 0.16), lite, 0, 0, 0.24);
  part(g, new THREE.BoxGeometry(0.62, PILLAR_LEN, 0.16), dark, 0, 0, -0.24);
  part(g, new THREE.BoxGeometry(0.16, PILLAR_LEN, 0.36), steel, 0, 0, 0);
  for (let i = 0; i < 7; i++) {
    const y = -PILLAR_LEN / 2 + 0.7 + i * 1.1;
    part(g, new THREE.BoxGeometry(0.7, 0.16, 0.66), i % 2 ? M.gold() : M.dark(), 0, y, 0); // hazard bands
    for (const sd of [-1, 1]) part(g, ballGeo(0.055), dark, sd * 0.2, y + 0.45, 0.34, 1, 1, 0.6);
  }
  part(g, new THREE.BoxGeometry(0.72, 0.22, 0.72), dark, 0, PILLAR_LEN / 2 + 0.1, 0); // top plate
  part(g, new THREE.BoxGeometry(0.72, 0.26, 0.72), dark, 0, -PILLAR_LEN / 2 - 0.1, 0); // base plate
  const warn = signPlane(0.58, 1.5, textTex("pillarWarn", 128, 320, (gc) => {
    gc.fillStyle = "#f2c13a"; gc.fillRect(0, 0, 128, 320);
    gc.fillStyle = "#1d2436"; gc.font = "900 44px Arial"; gc.textAlign = "center";
    gc.save(); gc.translate(64, 160); gc.rotate(-Math.PI / 2); gc.fillText("2,1 TON", 0, 16); gc.restore();
  }));
  warn.position.set(0, 1.6, 0.34); g.add(warn);
  return g;
};

// ---------- cast & timeline ----------
const keyBlend = (keys: Key[], f: number, smoothK = 0.45): number => {
  if (f <= keys[0][0]) return keys[0][1];
  let i = 0;
  while (i < keys.length - 2 && f > keys[i + 1][0]) i++;
  const [f0, v0] = keys[i], [f1, v1] = keys[i + 1];
  const u = seg(f, f0, f1);
  return mixN(v0, v1, mixN(u, smoother(u), smoothK));
};
type Runner = { rig: HumanRig; blob: THREE.Mesh; lane: number; kind: "ahead" | "behind";
  finishF: number; restX: number; restZ: number; restDur: number; seed: number; xKeys: Key[] };
const SKINS = ["#f0bd8f", "#e8b088", "#c98a5e", "#f5c9a0"];
const HAIRS = ["#23202a", "#17141c", "#2a201a", "#3a2a1e"];
const ACCENTS = ["#c2453a", "#3a7ab6", "#e8a13a", "#7a4a8c", "#4c9a37", "#d96a8c", "#2a8c8c", "#d9a441", "#e07b2a"];
const blobMesh = (r = 0.62): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x1c2036, transparent: true, opacity: 0.22, depthWrite: false, fog: false }));
  m.renderOrder = 1; m.layers.set(NOINK);
  return m;
};
const buildCast = (root: THREE.Group) => {
  const runners: Runner[] = [];
  const aheadFinish = [1520, 1595, 1670, 1745, 1820, 1895, 1970, 2045, 2095];
  // Raka JELAS paling belakang sebelum insiden (Aldy): 9 peserta depan sudah
  // melewati zona pilar (x>=45,8) sebelum pilar roboh f1400, melambat dan
  // menoleh kaget ke insiden, lalu finis satu-satu. Raka merangkak dan finis
  // TERAKHIR f2120 sebagai urutan 10 sebelum gerbang menutup.
  const aheadMid: Key[][] = [
    [[700, 12.00], [900, 25], [1200, 38.5], [1400, 50.2], [1500, 51.6]],
    [[700, 11.45], [900, 23.5], [1200, 37], [1400, 49.4], [1520, 50.6]],
    [[700, 10.90], [900, 22], [1200, 35.5], [1400, 48.6], [1540, 49.6]],
    [[700, 10.35], [900, 20.5], [1200, 34], [1400, 47.9], [1560, 48.8]],
    [[700, 9.80], [900, 19], [1200, 32.5], [1400, 47.2], [1580, 48.1]],
    [[700, 9.25], [900, 17.5], [1200, 31], [1400, 46.6], [1600, 47.5]],
    [[700, 8.70], [900, 16], [1200, 29.5], [1400, 46.1], [1620, 47]],
    [[700, 8.15], [900, 14.5], [1200, 28], [1400, 45.7], [1640, 46.6]],
    [[700, 7.60], [900, 13], [1200, 26.5], [1400, 45.3], [1660, 46.2]],
  ];
  const aheadNums = ["012", "027", "035", "048", "056", "063", "071", "084", "092"];
  for (let i = 0; i < 9; i++) { // 9 di depan: wajib agar Raka finis urutan 10 masuk akal
    const lane = -3.6 + i * 0.75, accent = ACCENTS[i % ACCENTS.length]; // lane depan maks 2,4: Raka di 4,35 tidak tertutup
    const rig = buildHuman({ top: "#2c3444", topDark: "#22262e", pants: "#232836", shoes: accent,
      skin: SKINS[i % 4], hair: HAIRS[i % 4], bulk: 1.13 + (i % 3) * 0.05, armor: accent,
      bib: aheadNums[i], helmet: true });
    rig.group.scale.setScalar(0.9);
    const blob = blobMesh(0.72);
    root.add(rig.group, blob);
    const restX = [56.9, 55.8, 54.7, 53.6, 57.2, 56.1, 55.0, 53.9, 54.5][i], restZ = [-4.4, -4.4, -4.4, -4.4, -3.3, -3.3, -3.3, -3.3, -2.2][i]; // grid istirahat belakang tanpa saling menembus, jalur koridor Raka bebas
    runners.push({ rig, blob, lane, kind: "ahead", finishF: aheadFinish[i], restX, restZ, restDur: 120, seed: i * 37.7,
      xKeys: [[0, -13.6 - (i % 4) * 0.5], [210, -0.6], [600, -0.6], ...aheadMid[i], [aheadFinish[i], 52.6],
        [aheadFinish[i] + 120, restX], [2550, restX]] });
  }
  const behindNums = ["105", "118"]; // dikurangi atas penilaian Aldy: total peserta visual 12
  const behindLanes = [-3.6, 2.4]; // baris kedua di belakang garis start, lane sama dgn peserta depan
  for (let i = 0; i < 2; i++) {
    const lane = behindLanes[i], accent = ACCENTS[(i + 4) % ACCENTS.length];
    const rig = buildHuman({ top: "#2c3444", topDark: "#22262e", pants: "#232836", shoes: accent,
      skin: SKINS[(i + 1) % 4], hair: HAIRS[(i + 2) % 4], bulk: 1.12 + i * 0.05, armor: accent,
      bib: behindNums[i], helmet: true });
    rig.group.scale.setScalar(0.9);
    const blob = blobMesh(0.72);
    root.add(rig.group, blob);
    runners.push({ rig, blob, lane, kind: "behind", finishF: 9999, restX: 50.2, restZ: lane, restDur: 260, seed: 300 + i * 41.3,
      xKeys: [[0, -15.6 - i * 0.4], [210, -2.9], [600, -2.9], [1100, 6.5 + i * 0.5], [1500, 14 + i * 0.6],
        [1900, 26 + i * 0.7], [2150, 36 + i * 0.6], [2320, 49.5 - i * 0.5], [2550, 49.5 - i * 0.5]] }); // selalu di belakang Raka, tidak finis
  }
  // Raka: kurus, jaket kedodoran, sepatu lusuh, nomor 099, lane terdepan kamera z=4,35 agar tidak tertutup pemain lain
  const raka = buildHuman({ top: "#7a8a4a", topDark: "#5d6b38", pants: "#4a4238", shoes: "#8a7358",
    skin: "#e8b088", hair: "#23202a", bulk: 0.72, jacket: true, bib: "099" });
  raka.group.scale.setScalar(0.86);
  const rakaBlob = blobMesh(0.6);
  root.add(raka.group, rakaBlob);
  const mkStaff = (top: string, x: number, z: number, scale = 0.88) => {
    const rig = buildHuman({ top, topDark: "#2c3444", pants: "#2e3a52", shoes: "#33302c",
      skin: SKINS[Math.floor(Math.abs(x)) % 4], hair: "#23202a", bulk: 0.95 });
    rig.group.scale.setScalar(scale);
    const blob = blobMesh(0.6);
    rig.group.position.set(x, -0.03, z);
    root.add(rig.group, blob);
    return { rig, blob };
  };
  const medic = mkStaff("#f2c13a", 52.8, -4.7);
  const official = mkStaff("#e07b2a", 56.9, 4.7);
  const operator = mkStaff("#1d2c4e", 84.2, -1.75);
  const commentator = mkStaff("#7a4a8c", 18, -14.35, 0.8);
  commentator.rig.group.position.y = 7.47;
  { // meja siaran + mikrofon + headset Bung Adi: sumber suara MC jelas saat disorot dari depan
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 0.8), solid("mcDesk", "#2c3444"));
    desk.position.set(18, 7.92, -13.72); desk.castShadow = true; root.add(desk);
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.09, 0.95), solid("mcDeskTop", "#43536e"));
    deskTop.position.set(18, 8.39, -13.72); root.add(deskTop);
    const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.85, 8), solid("micStand", "#232836"));
    micStand.position.set(18.5, 8.8, -13.95); micStand.rotation.z = 0.3; micStand.scale.y = 0.75; root.add(micStand);
    const micBall = new THREE.Mesh(ballGeo(0.13), solid("micBall", "#c2453a"));
    micBall.position.set(18.38, 9.18, -13.95); root.add(micBall);
    for (const sd of [-1, 1]) {
      const cup = new THREE.Mesh(ballGeo(0.13), solid("headset", "#232836"));
      cup.position.set(sd * 0.4, 0.22, 0); cup.scale.set(0.55, 0.95, 0.85);
      commentator.rig.head.add(cup);
    }
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.55, 8), solid("headset", "#232836"));
    boom.position.set(0.32, 0.02, 0.3); boom.rotation.z = 1.15; boom.rotation.x = -0.5;
    commentator.rig.head.add(boom);
  }
  const vip = mkStaff("#232836", 42, -14.9, 0.8);
  vip.rig.group.position.y = 7.47;
  return { runners, raka, rakaBlob, medic, official, operator, commentator, vip };
};
const RAKA_X: Key[] = [[0, -13.8], [210, -0.6], [600, -0.6], [680, 1.6], [800, 3.8], [980, 8.2],
  [1160, 14.2], [1310, 20.2], [1400, 26.8], [1450, 33.2], [1500, 39.9], [1620, 42.3], [1750, 42.6], [1950, 47.5],
  [2120, 52.6], [2250, 54.2], [2380, 63], [2550, 77.6]]; // tertinggal jauh dari rombongan sampai jembatan
const RAKA_Z: Key[] = [[0, 4.4], [210, 4.35], [1310, 4.35], [1450, 3.65], [1500, 3.65], [1620, 1.95], [2120, 1.95], [2300, 1.15], [2550, 1.05]];
const rakaPoseAt = (f: number, x: number): { pose: Pose; pain: number; yaw: number; airY: number } => {
  const jumpY = f > 600 && f < 1400 ? hurdleJumpY(x) : 0;
  let pose: Pose, yaw = 1.22, pain = 0;
  if (f < 210) { pose = poseWalk(x / 1.9); }
  else if (f < 420) { pose = poseIdle(f, 3); pose.headY = Math.sin(f / 34) * 0.55; yaw = 0.85; }
  else if (f < 600) { pose = lerpPose(poseIdle(f, 3), poseCrouchStart(f, 1), smoother(seg(f, 420, 540))); yaw = 1.05; }
  else if (f < 1500) {
    pose = poseRun(x / 2.3, 0.92);
    if (jumpY > 0.12) pose = lerpPose(pose, poseHurdle(x / 2.3), clamp01(jumpY / 0.8));
    if (f > 800 && f < 1010) pose.headY = -0.75 * Math.sin((Math.PI * (f - 800)) / 210); // sengaja melambat, melirik rombongan
    if (f > 1380) pose.headY = 0.6 * seg(f, 1380, 1490); // menengadah ke pilar yang roboh
  } else if (f < 1620) { // jatuh berguling ke depan, tangan mulai memegangi bahu
    const u = seg(f, 1500, 1620);
    const flail = mkPose({ hipsY: 0.85, armL: [2.6, 0.8, -0.4], armR: [2.2, -0.8, -0.6],
      legL: [-0.7, 0.2, 0.9], legR: [0.5, -0.2, 1.2], headX: 0.3 });
    pose = lerpPose(flail, poseHurtSit(f), smoother(seg(f, 1560, 1620)));
    // Jatuh tersungkur miring lalu duduk: TANPA roll 360 derajat (Aldy: Raka
    // berputar-putar seperti gasing). Pitch kecil + miring samping, lalu stabil.
    pose.tiltX = Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.55;
    pose.tiltZ = Math.sin(Math.PI * Math.min(1, u * 0.92)) * 0.85;
    pose.hipsY = mixN(1.05, 0.55, smoother(u));
    pain = seg(f, 1500, 1560); yaw = 1.3;
    return { pose, pain, yaw, airY: 0 }; // kaki/badan kontak dek saat jatuh
  } else if (f < 1750) { pose = poseHurtSit(f); pain = 1; yaw = 0.6; }
  else if (f < 2120) {
    pose = lerpPose(poseHurtSit(f), poseCrawl(x / 1.05), smoother(seg(f, 1750, 1830)));
    if (f > 2050) pose = lerpPose(pose, poseCrawl(x / 1.05), 1);
    pain = 0.9; yaw = 1.25;
  } else if (f < 2250) { // bangkit tertatih setelah finis
    const rise = mkPose({ hipsY: 1.38, torsoX: 0.26, torsoZ: 0.12, headX: 0.18, headZ: 0.14,
      armL: [-0.3, 0.4, -0.5], armR: CLUTCH_R, legL: [-0.18, 0.08, 0.3], legR: [0.16, -0.08, 0.26] });
    pose = lerpPose(poseCrawl(x / 1.05), rise, smoother(seg(f, 2120, 2240)));
    pain = 0.75; yaw = mixN(1.25, 0.9, seg(f, 2120, 2250));
  } else if (f < 2480) { pose = poseStaggerWalk(x / 1.85); pain = 0.55; yaw = 1.15; }
  else { // berhenti di kaca ruang kontrol, tangan kiri menempel kaca
    const reach = mkPose({ hipsY: 1.42, torsoX: 0.14, torsoZ: 0.1, headX: -0.12, headY: 0.25,
      armL: [-1.3, 0.25, -0.08], armR: CLUTCH_R, legL: [-0.1, 0.06, 0.14], legR: [0.1, -0.06, 0.14] });
    pose = lerpPose(poseStaggerWalk(x / 1.85), reach, smoother(seg(f, 2480, 2545)));
    pain = 0.45; yaw = mixN(1.15, 1.42, seg(f, 2480, 2550));
  }
  return { pose, pain, yaw, airY: jumpY };
};

// ---------- post chain (pola PostChain backgrounds.tsx, imperatif sinkron) ----------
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

// ---------- pillar / drone / camera keyframes ----------
const PILLAR_BASE = V(42.6, DECK_Y + 0.06, -2.55); // pangkal di platform, di dalam rail
const PILLAR_HALF = PILLAR_LEN / 2 + 0.23; // pusat -> ujung pelat pangkal/atas
const pillarAt = (f: number): { pos: THREE.Vector3; dir: THREE.Vector3 } => {
  // Kontak bahu Raka f1500: sumbu pilar lewat tepat di atas bahu kiri Raka
  // (39,77, ~3,95, 2,61); pangkal terangkat lepas engsel agar sudut pelat
  // pangkal tidak menggali dek/platform, ujung atas jauh di atas rail depan.
  const fallDir = (theta: number) => V(-0.452 * Math.sin(theta), Math.cos(theta), 0.892 * Math.sin(theta)).normalize();
  if (f < 1400) {
    const sway = Math.sin(f / 47) * 0.004;
    const dir = V(sway, 1, 0).normalize();
    return { pos: PILLAR_BASE.clone().addScaledVector(dir, PILLAR_HALF), dir };
  }
  if (f < 1500) { // roboh; pangkal terangkat+geser masuk, bebas dek/rail
    const u = seg(f, 1400, 1500);
    const theta = 1.265 * (u ** 1.7);
    const dir = fallDir(theta);
    const pivot = V(mixN(42.6, 42.2, u), mixN(DECK_Y + 0.06, 2.25, Math.sqrt(u)), mixN(-2.55, -2.2, Math.sqrt(u)));
    return { pos: pivot.addScaledVector(dir, PILLAR_HALF), dir };
  }
  // Pilar baja BERAT (Aldy): sesudah kontak bahu hampir TIDAK mantul — pusat
  // tidak pernah naik, hanya recoil pendek ke belakang lalu bergeser/
  // menggelinding berat dan berhenti berbaring di dek belakang (z~-1,9):
  // bebas rail, bebas jalur merangkak Raka. Efek gabus terbaca dari kontak
  // bahu + reaksi + grafik Damar, bukan lompatan tinggi.
  const keys: { f: number; pos: THREE.Vector3; dir: THREE.Vector3 }[] = [
    { f: 1500, pos: V(40.38, 3.52, 1.40), dir: V(-0.430, 0.301, 0.851).normalize() },
    { f: 1545, pos: V(40.46, 3.44, 1.08), dir: V(-0.40, 0.24, 0.88).normalize() },
    { f: 1600, pos: V(40.58, 3.02, 0.30), dir: V(0.10, 0.14, 0.98).normalize() },
    { f: 1660, pos: V(40.66, 2.55, -0.85), dir: V(0.68, 0.06, 0.73).normalize() },
    { f: 1725, pos: V(40.70, 2.20, -1.85), dir: V(0.97, 0.015, 0.24).normalize() },
    { f: 2550, pos: V(40.70, 2.20, -1.85), dir: V(0.97, 0.015, 0.24).normalize() },
  ];
  let i = 0;
  while (i < keys.length - 2 && f > keys[i + 1].f) i++;
  const a = keys[i], b = keys[i + 1], u = seg(f, a.f, b.f);
  const pos = a.pos.clone().lerp(b.pos, u);
  const dir = a.dir.clone().lerp(b.dir, u).normalize();
  // Penjaga collision: angkat pusat secukupnya agar seluruh sumbu pilar
  // (sampel tiap ~0,5 m + radius penampang 0,38) tidak menembus dek/rail.
  let lift = 0;
  const clear = 0.36 + 0.28 * Math.abs(dir.y); // sudut pelat saat pilar tegak-miring
  for (let sOff = -PILLAR_HALF; sOff <= PILLAR_HALF + 0.01; sOff += 0.42) {
    const px = pos.x + dir.x * sOff, py = pos.y + dir.y * sOff, pz = pos.z + dir.z * sOff;
    if (px > 28.5 && px < 45.5 && Math.abs(pz) < 3.6)
      lift = Math.max(lift, groundYAt(px) + clear - py);
    if (px > 28.5 && px < 45.5 && Math.abs(Math.abs(pz) - 3.55) < 0.42)
      lift = Math.max(lift, groundYAt(px) + 0.95 + clear - py);
  }
  pos.y += Math.max(0, lift);
  return { pos, dir };
};
// Drone menghantam kabel penyangga dari belakang (tepi rotor menyentuh kabel
// di ~(43,68, 10,08, -3,27)), terpental ke timur di ATAS menara jembatan,
// lalu jatuh mendarat di tanah bebas di timur kolam: tidak menembus
// dek/rail/kabel/menara/kolam.
const DRONE_X: Key[] = [[0, 8], [600, 16], [1000, 24], [1200, 30], [1330, 37], [1400, 43.12], [1440, 43.6], [1500, 46.8], [1560, 49.6], [1620, 50.6], [1660, 50.8], [2550, 50.8]];
const DRONE_Y: Key[] = [[0, 12.2], [600, 11.9], [1000, 11.2], [1200, 9.9], [1330, 10.15], [1400, 10.36], [1440, 10.9], [1500, 11.0], [1560, 7.5], [1620, 2.6], [1660, 1.15], [2550, 1.15]];
const DRONE_Z: Key[] = [[0, -18], [600, -17], [1000, -14], [1200, -8], [1330, -6.2], [1400, -4.38], [1440, -4.8], [1500, -4.6], [1560, -4.2], [1620, -3.9], [1660, -3.8], [2550, -3.8]];
// Kamera sinematik multi-sudut (penilaian Aldy: jangan cuma dari samping,
// sorot setiap yang bicara tepat di depan orangnya). Shot depan pembicara
// mengikuti tokohnya (dolly mundur di depan Raka, depan bilik Bung Adi),
// diselingi wide stadion, depan garis start, depan jembatan, aksi pilar,
// low front merangkak, depan finis, dan depan koridor. Perpindahan antar-shot
// meluncur halus (smootherstep), termotivasi pergantian pembicara/aksi.
type CamCtx = { rx: number; rz: number; gy: number };
type Shot = { f: number; pos: (c: CamCtx) => THREE.Vector3; look: (c: CamCtx) => THREE.Vector3; fov: number };
const fixedShot = (f: number, pos: THREE.Vector3, look: THREE.Vector3, fov = 42): Shot =>
  ({ f, pos: () => pos.clone(), look: () => look.clone(), fov });
const mcFront = (f: number, dist = 8.6): Shot => // tepat di depan Bung Adi di bilik komentator
  fixedShot(f, V(18, 9.3, -14.35 + dist), V(18, 9.05, -14.35), 44);
const rakaFront = (f: number, dist: number, h: number, side: number, lookH: number, fov = 40): Shot =>
  ({ f, pos: (c) => V(c.rx + dist, c.gy + h, c.rz + side), look: (c) => V(c.rx, c.gy + lookH, c.rz), fov });
const CAM_SHOTS: Shot[] = [
  fixedShot(0, V(22, 15, 36), V(0, 2, -2), 46), // wide stadion: peserta masuk terowongan
  mcFront(80), // Bung Adi membuka siaran, disorot dari depan
  mcFront(245, 7.6), // push-in pelan selama ejekan 099
  rakaFront(300, 5.6, 2.3, 0.6, 1.95), // depan Raka di garis start (dialog batin)
  rakaFront(455, 4.3, 2.1, 0.5, 1.95), // close-up mata/wajah Raka saat tekad
  rakaFront(545, 5.2, 1.7, 0.6, 1.35), // kamera turun mengikuti crouch start
  fixedShot(605, V(8.5, 3.4, 11), V(-0.6, 1.8, 0.5), 44), // depan garis start: buzzer, rombongan meluncur ke kamera
  { f: 642, pos: (c) => V(c.rx + 3.4, c.gy + 0.55, c.rz + 1.7), look: (c) => V(c.rx, c.gy + 0.3, c.rz), fov: 42 }, // close-up kaki lusuh menapak
  { f: 655, pos: (c) => V(c.rx - 7, c.gy + 7.5, c.rz + 19), look: (c) => V(c.rx + 6.5, c.gy + 1.2, c.rz - 3), fov: 48 }, // wide lomba: Raka foreground tertinggal, rombongan jauh di depan
  { f: 725, pos: (c) => V(c.rx - 7, c.gy + 7.5, c.rz + 19), look: (c) => V(c.rx + 6.5, c.gy + 1.2, c.rz - 3), fov: 48 },
  mcFront(770, 8.0), // Bung Adi: "099 masih santai di belakang"
  mcFront(805, 7.6),
  rakaFront(845, 6.0, 2.7, 2.0, 2.05), // depan Raka: "biar mereka duluan"
  rakaFront(945, 6.0, 2.7, 2.0, 2.05),
  mcFront(1005, 8.0), // Bung Adi: "tertinggal jauh"
  fixedShot(1085, V(28, 8.5, 26), V(38, 3.5, -1), 46), // wide depan jembatan + drone masuk
  fixedShot(1235, V(30, 8, 26), V(36, 3.2, 0), 46), // wide jembatan: peserta depan sudah menyeberang, Raka baru masuk
  rakaFront(1300, 6.0, 2.6, 2.4, 2.0), // depan Raka di jembatan (dialog batin)
  rakaFront(1395, 6.0, 2.6, 2.4, 2.05),
  fixedShot(1435, V(47, 6.5, 19), V(40.5, 3.6, 0), 44), // aksi: drone-kabel-pilar roboh
  fixedShot(1492, V(46, 4.2, 10.5), V(39.5, 2.4, 1.2), 44), // close-up kontak pilar-bahu (slow motion warp)
  fixedShot(1545, V(46, 5, 16), V(40.8, 2.8, 0.5), 44), // kontak bahu + pantulan
  rakaFront(1610, 4.2, 2.6, 7.0, 1.6), // depan Raka akting sakit
  rakaFront(1665, 4.0, 1.9, 1.3, 1.45), // close-up tangan memegang bahu
  rakaFront(1755, 5.4, 1.6, 1.6, 1.1), // low front: merangkak ke arah kamera
  rakaFront(2045, 5.4, 1.6, 1.6, 1.1),
  fixedShot(2095, V(59, 4.6, 15), V(52.4, 2, 0.5), 44), // depan finis: gerbang + urutan 10
  { f: 2185, pos: (c) => V(c.rx + 2.5, 2.7, c.rz + 6.5), look: (c) => V(c.rx, 1.8, c.rz), fov: 42 }, // depan Raka finis
  fixedShot(2260, V(56.8, 2.6, 2.2), V(54.4, 2.0, 1.6), 40), // berayun ke sumbu pintu koridor
  { f: 2325, pos: (c) => V(Math.min(c.rx + 6, 78.5), 2.6, c.rz + 1.2), look: (c) => V(c.rx, 2.0, c.rz), fov: 40 }, // depan Raka masuk koridor (narator)
  { f: 2550, pos: (c) => V(Math.min(c.rx + 5.6, 78.5), 2.5, 1.8), look: (c) => V(c.rx, 2.0, c.rz), fov: 40 },
];
const camAt = (f: number, ctx: CamCtx) => {
  let i = 0;
  while (i < CAM_SHOTS.length - 2 && f > CAM_SHOTS[i + 1].f) i++;
  const a = CAM_SHOTS[i], b = CAM_SHOTS[i + 1], u = smoother(seg(f, a.f, b.f));
  return { pos: a.pos(ctx).lerp(b.pos(ctx), u), look: a.look(ctx).lerp(b.look(ctx), u),
    fov: mixN(a.fov, b.fov, u) };
};
// rentang bicara dalam frame stadion (cue episode yang sudah di-warp)
const RAKA_TALK: [number, number][] = [[289, 420], [439, 551], [821, 938], [1294, 1398], [1686, 1732], [1929, 2042], [2178, 2252]];
const ADI_TALK: [number, number][] = [[8, 265], [564, 583], [637, 792], [976, 1097], [1116, 1262], [1426, 1517], [1567, 1667], [1774, 1908], [2064, 2166]];
const talkPulse = (f: number, ranges: [number, number][]) =>
  ranges.some(([a, b]) => f >= a && f <= b) ? 0.55 + 0.45 * Math.sin(f * 1.65) : 0;

// ---------- inner scene ----------
const Inner: React.FC<{ frame: number; preview: PreviewToggles }> = ({ frame, preview }) => {
  const f = Math.max(0, Math.min(2550, frame)); // beat frame
  const amb = frame; // ambient (crowd/flags/rotors) keeps living past 2550
  const { camera, scene } = useThree();
  const rig = useMemo(() => {
    const root = new THREE.Group();
    const { group: stadium, dyn } = buildStadium();
    root.add(stadium);
    const cast = buildCast(root);
    const drone = buildDrone("#c2453a"); drone.group.scale.setScalar(1.3); root.add(drone.group);
    const drone2 = buildDrone("#1f6f6b"); drone2.group.scale.setScalar(0.8); root.add(drone2.group);
    const droneBlob = blobMesh(0.85); root.add(droneBlob);
    const pillar = buildPillar(); root.add(pillar);
    const pillarBlob = blobMesh(0.7); root.add(pillarBlob);
    const cableMat = solid("cable", "#232836");
    const cableA = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), cableMat);
    const cableB = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), cableMat);
    cableA.castShadow = true; cableB.castShadow = true;
    root.add(cableA, cableB);
    // confetti + sparks (deterministic seeds)
    const confetti: { m: THREE.Mesh; seed: number[] }[] = [];
    const confCols = ["#c2453a", "#d9a441", "#1f6f6b", "#3a7ab6", "#d96a8c"];
    const rc = rng(31337);
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.018),
        lam("bb_conf" + confCols[i % 5], () => ({ color: confCols[i % 5], side: THREE.DoubleSide })));
      m.layers.set(NOINK); root.add(m);
      confetti.push({ m, seed: [rc(), rc(), rc(), rc()] });
    }
    const sparks: { m: THREE.Mesh; seed: number[] }[] = [];
    const sparkMat = glowMat(3.2, 1.7, 0.5);
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), sparkMat);
      m.layers.set(NOINK); root.add(m);
      sparks.push({ m, seed: [rc(), rc(), rc(), rc()] });
    }
    // sky dome + clouds + lights (siang)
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
    const clouds: THREE.Group[] = [];
    const dayMaps = [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud));
    const cloudMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.04, 1.06, 1.1), transparent: true, opacity: 0.92, depthWrite: false, fog: false });
    for (let i = 0; i < 9; i++) { // awan = gumpalan bola pipih 3D, bukan billboard datar
      const m = new THREE.Group();
      const w = 34 + (i % 4) * 9;
      for (let k = 0; k < 6; k++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), cloudMat);
        puff.position.set((k - 2.5) * w * 0.24, Math.sin(k * 1.7 + i) * w * 0.05, (k % 3 - 1) * w * 0.1);
        puff.scale.set(w * (0.34 - Math.abs(k - 2.5) * 0.035), w * 0.13, w * 0.2);
        puff.layers.set(NOINK); m.add(puff);
      }
      m.position.set(-30 + i * 18, 42 + (i % 4) * 13, -190 - (i % 3) * 40);
      clouds.push(m); root.add(m);
    }
    return { root, dyn, cast, drone, drone2, droneBlob, pillar, pillarBlob, cableA, cableB,
      confetti, sparks, sky, skyMat, sun, hemi, clouds, dayMaps };
  }, [preview.enabled, preview.shadowMapSize]);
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
  fx.atm.rays = ATMOSPHERE_DEFAULTS.rays;
  fx.atm.vignette = ATMOSPHERE_DEFAULTS.vignette;
  fx.atm.haze = ATMOSPHERE_DEFAULTS.haze;
  fx.atm.timeF = frame;

  // daylight preset (Tahap 2/3 uniforms)
  const P = LIGHTS.day;
  TONE.uStage2.value = 1; TONE.uStage3.value = 1;
  TONE.uLitCol.value.set(P.lit[0], P.lit[1], P.lit[2]);
  TONE.uShadeCol.value.set(P.shade[0], P.shade[1], P.shade[2]);
  TONE.uShadeLift.value.set(P.lift[0], P.lift[1], P.lift[2]);
  TONE.uLambert.value = P.lambert; TONE.uSideK.value = P.sideK; TONE.uTerm.value = P.term;
  TONE.uBounce.value.set(...LOOK.day.bounce); TONE.uSat.value = LOOK.day.sat;
  TONE.uMidCol.value.set(P.mid[0], P.mid[1], P.mid[2]);
  TONE.uRimCol.value.set(P.rim[0], P.rim[1], P.rim[2]); TONE.uRimK.value = P.rimK;
  CHAR.uCharTint.value.set(P.charTint[0], P.charTint[1], P.charTint[2]);
  CHAR.uCharShade.value = P.charShade; CHAR.uGrad.value = P.charGrad;
  CHAR.uBodyGrad.value = P.bodyGrad;
  CHAR.uSideTint.value.set(P.sideTint[0], P.sideTint[1], P.sideTint[2]);

  const cam = camera as THREE.PerspectiveCamera;
  cam.layers.enable(NOINK);
  const rx = keyBlend(RAKA_X, f, 0.35);
  const rzBase = keyBlend(RAKA_Z, f, 0.6);
  const rz = f > 2250 ? rzBase : laneZ(rzBase, rx);
  const { pos: camPos, look, fov: camFov } = camAt(f, { rx, rz, gy: groundYAt(rx) });
  cam.position.copy(camPos);
  cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = camFov; cam.near = 1.2; cam.far = 750;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  rig.sky.position.copy(cam.position);
  LOOK.day.sky.c.forEach((h, i) => untone(h, rig.skyMat.uniforms["c" + i].value));
  rig.skyMat.uniforms.e.value.set(...LOOK.day.sky.e.map((d) => THREE.MathUtils.degToRad(d)));
  scene.fog = new THREE.Fog(untone(P.fog, new THREE.Color()), 34, 340);
  scene.background = null;
  const sunDir = V(0.55, 0.85, 0.45).normalize();
  rig.sun.color.set(P.sunCol); rig.sun.intensity = P.sunI;
  const texel = 60 / (preview.enabled ? preview.shadowMapSize : 4096);
  const lu = V(0, 1, 0).cross(sunDir).normalize(), lv = sunDir.clone().cross(lu).normalize();
  const snapped = look.clone()
    .addScaledVector(lu, Math.round(look.dot(lu) / texel) * texel - look.dot(lu))
    .addScaledVector(lv, Math.round(look.dot(lv) / texel) * texel - look.dot(lv));
  rig.sun.position.copy(snapped).addScaledVector(sunDir, 90); rig.sun.target.position.copy(snapped);
  const sc = rig.sun.shadow.camera;
  sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 50; sc.far = 140; sc.updateProjectionMatrix();
  rig.sun.shadow.bias = P.bias; rig.sun.shadow.normalBias = P.normalBias * 2;
  rig.hemi.color.set(P.sky); rig.hemi.groundColor.set(P.ground); rig.hemi.intensity = P.hemiI;
  rig.clouds.forEach((m) => { m.rotation.set(0, 0, 0); }); // awan 3D orientasi tetap
  gradeFor(fx.grade, "day");
  fx.lens.focus = cam.position.distanceTo(look); fx.lens.cInf = 0.55;
  fx.grain.seed = frame;
  noInkFallback(rig.root);

  const { dyn, cast } = rig;
  const blink = (amb % 113) < 4 ? 1 : 0;
  // bridge sway after cable snap / pillar landing
  const sway = (f > 1400 ? 0.014 * Math.sin((f - 1400) / 6) * Math.exp(-(f - 1400) / 170) : 0)
    + (f > 1635 ? 0.008 * Math.sin((f - 1635) / 5) * Math.exp(-(f - 1635) / 90) : 0);
  dyn.deck.rotation.x = sway;
  const deckLift = (x: number, z: number) => (x > 28 && x < 46 ? -z * sway : 0); // rotasi.x dek: y -= z*sway

  // --- Raka ---
  const rp = rakaPoseAt(f, rx);
  const rGround = groundYAt(rx) + deckLift(rx, rz);
  { // Raka menoleh tepat ke kamera saat bicara (Aldy): kepala+mata eye-contact
    const talkK = RAKA_TALK.reduce((k, [a, b]) => Math.max(k, smoother(seg(f, a - 14, a + 10)) * (1 - smoother(seg(f, b - 10, b + 14)))), 0);
    if (talkK > 0) {
      const headYCam = f < 430 ? 0.61 : f < 600 ? 0.41 : f < 1620 ? 0.03 : f < 1760 ? 0.35 : f < 2100 ? 0.03 : -0.53;
      rp.pose.headY = mixN(rp.pose.headY, headYCam, talkK);
      rp.pose.headX = mixN(rp.pose.headX, f < 600 ? -0.12 : f > 1760 && f < 2100 ? -0.95 : -0.05, talkK);
      rp.pose.headZ = mixN(rp.pose.headZ, 0, talkK);
    }
  }
  applyPose(cast.raka, rp.pose, blink, rp.pain);
  { const tp = talkPulse(f, RAKA_TALK);
    if (tp > 0) cast.raka.mouth.scale.y *= 1 + tp * 0.9; }
  cast.raka.group.position.set(rx, rGround + 0.02 + rp.airY, rz); // sol tepat di dek, tidak tembus
  cast.raka.group.rotation.y = rp.yaw;
  cast.rakaBlob.position.set(rx, rGround + 0.035, rz + 0.05);
  const rBs = Math.max(0.5, 1 - rp.airY * 0.3);
  cast.rakaBlob.scale.set(1.5 * rBs, 1, 0.85 * rBs);

  // --- peserta kekar ---
  for (const rn of cast.runners) {
    const x = keyBlend(rn.xKeys, f, 0.4);
    let z = laneZ(rn.lane, x);
    { // menghindar pilar roboh/berbaring di dek belakang z~-2,45: swerve halus ke tengah
      const dodge = smoother(seg(x, 30, 35)) * (1 - smoother(seg(x, 45.5, 48.5))) * seg(f, 1050, 1200); // hindari platform pilar sejak sebelum roboh
      if (dodge > 0) z = mixN(z, Math.max(z, 0.1), dodge); // lane tengah bebas pilar berbaring + Raka merangkak
    }
    if (rn.kind === "ahead" && rn.lane > 0.8 && f > 1600 && f < 2120) { // menyalip Raka yang merangkak: geser ke tengah, tidak menembus badannya
      const prox = smoother(seg(x, rx - 5, rx - 2)) * (1 - smoother(seg(x, rx + 2, rx + 5))) * (1 - smoother(seg(x, 48, 51)));
      z = mixN(z, 0.75, prox); // lane salip tengah, bebas Raka dan pilar
    }
    if (rn.kind === "ahead" && x > 47) z = mixN(z, rn.restZ + 0.9, smoother(seg(x, 47, 51))); // jalur finis belakang terpisah per baris, Raka tidak tertutup
    if (rn.kind === "ahead" && f > rn.finishF) z = mixN(z, rn.restZ, smoother(seg(f, rn.finishF, rn.finishF + rn.restDur)));
    const jumpY = f > 600 && x < 26 ? hurdleJumpY(x) : 0;
    const gY = groundYAt(x) + deckLift(x, z);
    let pose: Pose, yaw = 1.22;
    if (f < 210) pose = poseWalk(x / 1.9 + rn.seed);
    else if (f < 420) { pose = poseIdle(f, rn.seed); yaw = 0.9; }
    else if (f < 600) { pose = lerpPose(poseIdle(f, rn.seed), poseCrouchStart(f), smoother(seg(f, 420, 540))); yaw = 1.05; }
    else if (rn.kind === "ahead" && f > rn.finishF + 130) {
      pose = f < rn.finishF + 700 ? poseCelebrate(f, rn.seed) : poseIdle(f, rn.seed);
      yaw = mixN(1.22, -0.5, smoother(seg(f, rn.finishF + 200, rn.finishF + 420))); // berbalik menonton finis
    } else if (rn.kind === "behind" && f > 2320) { pose = poseFrustrated(f, rn.seed); yaw = 1.3; }
    else {
      const speed = (keyBlend(rn.xKeys, Math.min(2550, f + 12), 0.4) - x) / 12;
      if (rn.kind === "ahead" && f > 1440 && f < 1780 && speed < 0.02 && x > 44) {
        // sudah melewati pilar: melambat, menoleh kaget ke insiden di belakang
        pose = poseIdle(f, rn.seed);
        pose.torsoX = 0.16; pose.headY = -0.95; pose.headX = -0.12;
        pose.armR = [-1.35, -0.4, -0.3]; // menunjuk insiden
      } else {
        pose = poseRun(x / 2.35 + rn.seed, Math.max(0.45, Math.min(1, speed / 0.055)));
        if (jumpY > 0.12) pose = lerpPose(pose, poseHurdle(x / 2.35 + rn.seed), clamp01(jumpY / 0.8));
        if (f > 1400 && f < 1700 && x > 29 && x < 46) pose.headY = -0.65; // menoleh ke insiden pilar
      }
    }
    applyPose(rn.rig, pose, (amb + Math.floor(rn.seed)) % 127 < 4 ? 1 : 0);
    rn.rig.group.position.set(x, gY + 0.02 + jumpY, z); // sol tepat di dek/tanah
    rn.rig.group.rotation.y = yaw;
    rn.blob.position.set(x, gY + 0.035, z + 0.05);
    const bs = Math.max(0.5, 1 - jumpY * 0.3);
    rn.blob.scale.set(1.6 * bs, 1, 0.9 * bs);
  }

  // --- staff / operator / komentator ---
  {
    const med = cast.medic;
    const mx = keyBlend([[0, 52.8], [2120, 52.8], [2280, 53.6], [2420, 54.6], [2550, 54.6]], f, 0.7);
    const mz = keyBlend([[0, -4.7], [2120, -4.7], [2280, -0.6], [2420, -2.6], [2550, -2.6]], f, 0.7);
    const moving = f > 2120 && f < 2420;
    applyPose(med.rig, moving ? poseWalk((mx + mz) / 1.6) : poseIdle(f, 7), blink);
    med.rig.group.position.set(mx, -0.03, mz);
    med.rig.group.rotation.y = moving ? Math.atan2(52.8 - mx + 0.4, 2.5) : -0.7;
    med.blob.position.set(mx, 0.085, mz + 0.05); med.blob.scale.set(1.4, 1, 0.8);
    const off = cast.official;
    const wave = f > 2050 && f < 2350;
    const offPose = poseIdle(f, 11);
    if (wave) offPose.armR = [Math.PI - 0.4 + Math.sin(f / 5) * 0.35, -0.5, -0.15];
    applyPose(off.rig, offPose, blink);
    off.rig.group.rotation.y = -0.85;
    off.blob.position.set(56.9, 0.085, 4.75); off.blob.scale.set(1.4, 1, 0.8);
    const op = cast.operator;
    const opPose = poseIdle(f, 17);
    if (f > 1500) { opPose.armR = [-1.5, -0.35, -0.25]; opPose.headY = 0.4; } // menunjuk layar anomali
    if (f > 2400) { opPose.headY = -0.7; } // menoleh ke Raka di kaca
    applyPose(op.rig, opPose, blink);
    op.rig.group.rotation.y = 0.25;
    op.blob.position.set(84.2, 0.085, -1.7); op.blob.scale.set(1.4, 1, 0.8);
    const com = cast.commentator;
    const comTalk = talkPulse(f, ADI_TALK);
    const comPose = poseIdle(f, 23);
    if (comTalk > 0) { // gestur siaran + menoleh tepat ke kamera saat bicara
      comPose.armR = [-1.15 + Math.sin(f / 7) * 0.22, -0.55, -0.55];
      comPose.armL = [-0.75, 0.4, -0.9];
      comPose.headX = Math.sin(f / 9) * 0.05;
      comPose.headY = -0.35; // badan yaw 0,35 -> wajah lurus ke kamera depan bilik
      comPose.headZ = 0;
    }
    applyPose(com.rig, comPose, blink);
    if (comTalk > 0) com.rig.mouth.scale.y *= 1 + comTalk * 1.1;
    com.rig.group.rotation.y = 0.35;
    com.blob.visible = false;
    const vip = cast.vip;
    const vipPose = poseIdle(f, 29);
    vipPose.armL = [-0.55, 0.75, -1.9]; vipPose.armR = [-0.55, -0.75, -1.9]; // tangan bersedekap
    applyPose(vip.rig, vipPose, blink);
    vip.rig.group.rotation.y = 0.2;
    vip.blob.visible = false;
  }

  // --- drone utama: terbang masuk terlihat, menghantam kabel, jatuh ke kolam busa ---
  {
    const dx = keyBlend(DRONE_X, f, 0.25), dy = keyBlend(DRONE_Y, f, 0.25), dz = keyBlend(DRONE_Z, f, 0.25);
    const dx2 = keyBlend(DRONE_X, Math.min(2550, f + 6), 0.25), dz2 = keyBlend(DRONE_Z, Math.min(2550, f + 6), 0.25);
    rig.drone.group.position.set(dx, dy, dz);
    if (f < 1400) {
      rig.drone.group.rotation.set(0.12 * seg(f, 1200, 1400), Math.atan2(-(dz2 - dz), Math.max(0.01, dx2 - dx)), -0.18 * seg(f, 1200, 1400));
    } else if (f < 1660) { // terpental lalu jatuh miring terkendali, bukan tumbling berputar
      const u = seg(f, 1400, 1660);
      rig.drone.group.rotation.set(0.12 + u * 0.55, 0.6 + u * 0.5, -0.18 + u * 0.65);
    } else {
      rig.drone.group.rotation.set(0.67, 1.1, 0.47); // mendarat miring di tanah, orientasi akhir = akhir jatuh
    }
    const spin = f < 1660 ? amb * 2.4 : 1660 * 2.4 + (1 - Math.exp(-(amb - 1660) / 45)) * 95;
    rig.drone.rotors.forEach((r, i) => { r.rotation.y = spin * (i % 2 ? -1 : 1); });
    const eyeK = f < 1400 ? 1 : f < 1750 ? (Math.sin(f / 3) > 0 ? 0.9 : 0.15) : 0.04;
    rig.drone.eyeMat.color.setRGB(3.0 * eyeK, 0.4 * eyeK, 0.35 * eyeK);
    const droneSurf = dx > 26.5 && dx < 47.5 && Math.abs(dz) > 3.6 ? 0.14
      : dx > 26 && dx < 48 && Math.abs(dz) <= 3.6 ? groundYAt(dx) : 0;
    rig.droneBlob.position.set(dx, droneSurf + 0.04, dz + 0.1);
    const dBs = Math.max(0.35, 1 - dy * 0.07);
    rig.droneBlob.scale.set(1.5 * dBs, 1, 1.1 * dBs);
    rig.droneBlob.visible = dy < 12;
    // drone kedua: patroli jauh di atas tribun sepanjang beat
    const d2x = 14 + Math.sin(amb / 420) * 16;
    rig.drone2.group.position.set(d2x, 15.2 + Math.sin(amb / 90) * 0.35, -17.5);
    rig.drone2.group.rotation.set(0.05, Math.atan2(Math.cos(amb / 420) * 3, 0.35), 0.08); // heading berbelok halus, tidak flip seketika
    rig.drone2.rotors.forEach((r, i) => { r.rotation.y = amb * 2.2 * (i % 2 ? -1 : 1); });
    rig.drone2.eyeMat.color.setRGB(0.4, 1.9, 2.3);
  }

  // --- pilar + kabel penyangga yang putus ---
  {
    const { pos, dir } = pillarAt(f);
    rig.pillar.position.copy(pos);
    { // basis stabil: sumbu Y = dir, roll dijaga konsisten thd dunia agar
      // label/tekstur pilar tidak berputar mengelilingi sumbunya sendiri
      const yA = dir.clone().normalize();
      const ref = Math.abs(yA.z) < 0.9 ? V(0, 0, 1) : V(1, 0, 0);
      const xA = new THREE.Vector3().crossVectors(yA, ref).normalize();
      const zA = new THREE.Vector3().crossVectors(xA, yA).normalize();
      const m = new THREE.Matrix4().makeBasis(xA, yA, zA);
      rig.pillar.quaternion.setFromRotationMatrix(m);
    }
    const blobSurf = pos.x > 28.5 && pos.x < 45.5 && Math.abs(pos.z) < 3.6 ? groundYAt(pos.x) : 0;
    rig.pillarBlob.position.set(pos.x, blobSurf + 0.04, pos.z);
    const horiz = Math.sqrt(Math.max(0, 1 - dir.y * dir.y));
    rig.pillarBlob.scale.set(1.2 + horiz * 5.2, 1, 0.9 + horiz * 0.5);
    rig.pillarBlob.rotation.y = -Math.atan2(dir.z, dir.x) * horiz;
    const towerTop = V(45, 9.9, -3.85);
    const pillarTop = pos.clone().addScaledVector(dir, PILLAR_HALF);
    const mid = towerTop.clone().lerp(pillarTop, 0.5);
    let endA = mid, endB = mid;
    if (f >= 1400) { // kabel putus: dua ujung jatuh berayun, terlihat jalurnya
      const u = easeOut(seg(f, 1400, 1520));
      const swing = Math.sin((f - 1400) / 14) * Math.exp(-(f - 1400) / 160) * 0.5;
      endA = V(mixN(mid.x, 44.7, u), mixN(mid.y, 5.4, u), mixN(mid.z, -3.75, u) + swing);
      endB = pillarTop.clone().add(V(0.7 * u, -1.9 * u, 0.5 * u + swing * 0.6));
    }
    const setCable = (m: THREE.Mesh, a: THREE.Vector3, c: THREE.Vector3) => {
      const d = new THREE.Vector3().subVectors(c, a);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.scale.set(1, Math.max(0.01, d.length()), 1);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    };
    setCable(rig.cableA, towerTop, endA);
    setCable(rig.cableB, pillarTop, endB);
  }

  // --- gerbang, lampu, keramaian, ambient ---
  {
    const gu = seg(f, 2120, 2280);
    dyn.shutter.position.y = mixN(7.7, 2.62, gu * gu) + (f > 2280 && f < 2340 ? Math.sin((f - 2280) / 6) * 0.03 * Math.exp(-(f - 2280) / 25) : 0);
    const gateRed = f >= 2120;
    const gk = gateRed ? (Math.sin(f / 5) > 0 ? 2.6 : 0.5) : 1.6;
    dyn.gateLight.color.setRGB(gateRed ? gk : 0.2, gateRed ? 0.3 : gk, 0.35);
    dyn.startLights.forEach((mat) => {
      if (f < 600) mat.color.setRGB(2.4, 0.3, 0.25);
      else mat.color.setRGB(0.3, 2.4, 0.5);
    });
    const hush = f > 1500 && f < 1640 ? 0.15 : 1; // jeda hening sesudah kontak pilar
    const cheer = hush * (0.02
      + 0.085 * Math.exp(-(((f - 680) / 130) ** 2))
      + 0.09 * Math.exp(-(((f - 1700) / 160) ** 2))
      + 0.1 * Math.exp(-(((f - 2220) / 180) ** 2)));
    dyn.speedLines.visible = f > 610 && f < 1400;
    if (dyn.speedLines.visible) dyn.speedLines.position.set(rx - 0.6, groundYAt(rx), rz);
    dyn.dust.forEach((d, i) => { const cyc = ((f + i * 7) % 28) / 28;
      d.visible = f > 610 && f < 1400;
      if (d.visible) { d.position.set(rx - 0.3 - cyc * 1.5, groundYAt(rx) + 0.1 + cyc * 0.35, rz + (i % 3 - 1) * 0.25);
        const sc = 0.45 + cyc * 1.1; d.scale.set(sc, sc * 0.6, sc); } });
    dyn.debris.forEach((d, i) => { const t = (f - 1500) / 30;
      d.visible = t >= 0 && t < 3.2;
      if (d.visible) { const a = i * 2.4;
        d.position.set(41.1 + Math.cos(a) * t * 0.9, Math.max(1.32, 2.1 + t * 1.1 - t * t * 0.55), 1.7 + Math.sin(a) * t * 0.9);
        d.rotation.set(t * 3 + i, t * 2, i); } });
    dyn.posBoard.visible = f >= 2120; (dyn as unknown as { posBoard2?: THREE.Mesh }).posBoard2 && ((dyn as unknown as { posBoard2: THREE.Mesh }).posBoard2.visible = f >= 2120);
    dyn.crowd.position.y = cheer * Math.abs(Math.sin(amb / 5));
    dyn.flags.forEach((fl, i) => {
      fl.rotation.y = Math.sin(amb / 16 + i * 1.7) * 0.38;
      fl.rotation.z = Math.sin(amb / 11 + i) * 0.08;
    });
    dyn.arcs.forEach((arc, i) => {
      arc.visible = ((amb * 7 + i * 13) % 9) < 5;
      const s = 0.9 + 0.25 * Math.sin(amb / 3 + i * 2.1);
      arc.scale.set(s, s, s);
    });
    if (f < 1500) dyn.anomalyMat.color.setRGB(0.08, 0.22, 0.3);
    else { const k = Math.sin(f / 4.5) > 0 ? 2.5 : 0.55; dyn.anomalyMat.color.setRGB(k, 0.22, 0.18); }
    dyn.corridorLights.forEach((mat, i) => {
      const chase = f > 2250 ? 0.65 + 0.85 * Math.max(0, Math.sin(f / 9 - i * 1.15)) : 1;
      mat.color.setRGB(1.7 * chase, 1.85 * chase, 2.0 * chase);
    });
    // confetti bursts: buzzer + finis Raka
    const bursts = [{ f0: 600, o: V(0, 5.7, 0) }, { f0: 2120, o: V(52.6, 5.9, 0) }];
    rig.confetti.forEach(({ m, seed }, i) => {
      const burst = bursts[i % 2], t = (f - burst.f0) / 30;
      m.visible = t >= 0 && t < 3.2;
      if (!m.visible) return;
      m.position.set(
        burst.o.x + (seed[0] - 0.5) * 7 * t + Math.sin(f / 7 + seed[3] * 9) * 0.3,
        burst.o.y + (1.6 + seed[1] * 2.2) * t - 2.6 * t * t,
        burst.o.z + (seed[2] - 0.5) * 8 * t);
      m.rotation.set(t * 1.6 + seed[0] * 7, t * 1.1 + seed[1] * 7, seed[2] * 7); // flutter pelan, bukan berputar liar
    });
    // sparks: drone menghantam kabel + pilar mengenai bahu
    const sparkBursts = [{ f0: 1400, o: V(43.68, 10.08, -3.27) }, { f0: 1500, o: V(39.85, 3.68, 2.55) }];
    rig.sparks.forEach(({ m, seed }, i) => {
      const burst = sparkBursts[i % 2], t = (f - burst.f0) / 30;
      m.visible = t >= 0 && t < 1.1;
      if (!m.visible) return;
      const ang = seed[0] * Math.PI * 2, spd = 1.2 + seed[1] * 3.2;
      m.position.set(
        burst.o.x + Math.cos(ang) * spd * t,
        burst.o.y + (seed[2] * 2.6 - 0.4) * t - 4.4 * t * t,
        burst.o.z + Math.sin(ang) * spd * t);
      const s = Math.max(0.25, 1 - t);
      m.scale.setScalar(s);
    });
  }

  return (
    <>
      <primitive object={rig.root} dispose={null} />
      {on.enabled && <PostChain fx={fx} on={on} />}
    </>
  );
};

export type BatasBesiStadiumWorldProps = { frame: number };
/** Dunia stadion Aegis Gauntlet Episode 1 Bagian B (beat frame 0..2550 dari 0..3599).
 *  Full-screen 1080x1920; parent menambahkan audio/subtitle/overlay di atasnya. */
export const BatasBesiStadiumWorld: React.FC<BatasBesiStadiumWorldProps> = ({ frame }) => {
  const preview = previewToggles();
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0e14" }}>
      <ThreeCanvas width={1080} height={1920} {...(preview.enabled ? { dpr: preview.dpr } : {})}
        shadows={preview.enabled ? preview.shadows : "soft"}
        gl={{ antialias: preview.enabled ? preview.antialias : false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 42, near: 1.2, far: 750 }}>
        <Inner frame={frame} preview={preview} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

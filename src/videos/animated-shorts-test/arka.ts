// Arka (stage 4): original lead for Aldy's Sunday serial. An ordinary-looking young man who hides
// classic physical superpowers (strength, speed, durability, far jumps) and sees a red "BOHONG" sign
// over liars that nobody else can see. No costume, no emblem, no age/lifespan link: teal hoodie,
// dark jeans, white sneakers, black swept hair, warm skin. Fixed seed = same head every episode.
// The mecha rival stays a mystery: only a dark silhouette + sensor eye, never a face or a taunt.
import { Pen, Outfit, Expr, bodyFront, bodySide, INK, shade, mix } from "./toon";

export const ARKA_SEED = 42;
export const ARKA: Outfit = {
  jacket: "#1f6f6b", // teal hoodie
  pants: "#2e3a52", // dark jeans
  boots: "#f4f1ea", // white sneakers
  hat: "hair",
  hair: "#23202a",
  skin: "#f0bd8f",
  belt: null,
  buttons: "#17514e",
};

export type ArkaPose = "stand" | "run" | "catch" | "alert" | "watch";

/** hoodie details over the bean torso (design space 600x1000, torso ~x211-389, y364-664):
 *  hood crescent behind the neck, zipper, drawstrings, kangaroo pocket. Front view only. */
const hoodieFront = (p: Pen) => {
  const dark = shade(ARKA.jacket, 0.72), darker = shade(ARKA.jacket, 0.55);
  // hood resting on the shoulders, peeking out both sides of the neck
  p.poly([[234, 446], [256, 408], [300, 398], [344, 408], [366, 446], [344, 464], [300, 450], [256, 464]], dark, 7);
  // zipper
  p.stroke([[300, 420], [300, 648]], 5, darker);
  for (let y = 436; y < 640; y += 22) p.dot(300, y, 2.6, "#cfd8d2");
  // drawstrings with aglets
  for (const s of [-1, 1]) {
    p.stroke([[300 + s * 26, 424], [300 + s * 34, 478], [300 + s * 30, 516]], 6, "#e8e2d2");
    p.ell(300 + s * 30, 524, 6, 9, "#c8c2ae", 3);
  }
  // kangaroo pocket
  p.poly([[248, 566], [352, 566], [338, 640], [262, 640]], shade(ARKA.jacket, 0.88), 6);
  p.stroke([[248, 566], [276, 604]], 5, darker);
  p.stroke([[352, 566], [324, 604]], 5, darker);
  // hem band
  p.stroke([[232, 646], [300, 658], [368, 646]], 7, dark);
};

/** side-view hoodie hints: hood bump behind the neck + pocket slash */
const hoodieSide = (p: Pen) => {
  const dark = shade(ARKA.jacket, 0.72);
  p.poly([[230, 452], [246, 408], [284, 400], [292, 444], [262, 466]], dark, 7);
  p.stroke([[318, 560], [344, 606]], 5, shade(ARKA.jacket, 0.55));
};

/** steel I-beam Arka catches overhead (front catch pose, hands up at ~y300 in design space) */
const beam = (p: Pen, tilt: number) => {
  const g = p.g;
  g.save();
  g.translate(300, 268);
  g.rotate(tilt);
  const steel = "#7d8894", dark = "#59636e", lite = "#a7b2bd";
  p.poly([[-252, -34], [252, -34], [252, -14], [-252, -14]], lite, 7); // top flange
  p.poly([[-252, 22], [252, 22], [252, 42], [-252, 42]], dark, 7); // bottom flange
  p.poly([[-252, -14], [252, -14], [252, 22], [-252, 22]], steel, 0); // web
  for (let x = -220; x <= 220; x += 55) p.dot(x, 4, 6, dark); // rivets
  p.stroke([[-252, -14], [252, -14]], 4, dark);
  p.stroke([[-252, 22], [252, 22]], 4, INK);
  g.restore();
};

/** one Arka drawing. phase drives the run cycle; blink 0..1; beamTilt for the catch. */
export const drawArka = (p: Pen, pose: ArkaPose, phase: number, blink: number, beamTilt = 0, hideBeam = false) => {
  const expr: Expr = pose === "stand" ? "smile" : pose === "run" ? "stern" : pose === "catch" ? "pained" : pose === "alert" ? "shock" : "stern";
  if (pose === "run") {
    bodySide(p, ARKA, { mode: "march", phase, expr, blink, stomp: 1.5, stride: 1.35, seed: ARKA_SEED });
    hoodieSide(p);
    return;
  }
  const mode = pose === "catch" ? "fall" : "stand";
  const look = pose === "alert" || pose === "watch" ? 1 : 0;
  const facing = pose === "watch" ? 1 : 0;
  bodyFront(p, ARKA, { mode, expr, blink, look, facing: facing as -1 | 0 | 1, seed: ARKA_SEED, headTilt: pose === "alert" ? -4 : 0 });
  hoodieFront(p);
  if (pose === "catch" && !hideBeam) beam(p, beamTilt);
};

/** Standalone steel I-beam card (canvas 640x160) for Stage 8 continuity: the beam is seen
 *  falling from above, caught, lowered to the ground and left there — never pops in/out. */
export const drawBeamCard = (p: Pen, tilt: number) => {
  const g = p.g;
  g.save();
  g.translate(320, 80);
  g.rotate(tilt);
  const steel = "#7d8894", dark = "#59636e", lite = "#a7b2bd";
  p.poly([[-300, -40], [300, -40], [300, -16], [-300, -16]], lite, 7);
  p.poly([[-300, 26], [300, 26], [300, 50], [-300, 50]], dark, 7);
  p.poly([[-300, -16], [300, -16], [300, 26], [-300, 26]], steel, 0);
  for (let x = -260; x <= 260; x += 65) p.dot(x, 5, 7, dark);
  p.stroke([[-300, -16], [300, -16]], 4, dark);
  p.stroke([[-300, 26], [300, 26]], 4, INK);
  g.restore();
};

/** "BOHONG" label + arrow only Arka can see, chosen by Aldy 2026-12-11 from
 *  six references (the only thing allowed to appear suddenly; everything else
 *  must enter visibly). Canvas 640x300 design space, pop handled by card scale. */
export const drawBohong = (p: Pen) => {
  const g = p.g;
  g.save();
  g.translate(320, 150);
  // dark label with red text and a downward arrow pointing at the liar
  g.fillStyle = "#141419";
  g.strokeStyle = "#000000";
  g.lineWidth = 8;
  g.beginPath();
  g.roundRect(-290, -125, 580, 180, 36);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(-55, 52);
  g.lineTo(55, 52);
  g.lineTo(0, 140);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "#ff4646";
  g.font = "900 112px Arial, Helvetica, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("BOHONG", 0, -32);
  g.restore();
};

/** mysterious mecha rival: dark angular silhouette, one sensor eye slit, antenna, shoulder armour.
 *  No face, no markings, no taunt. Canvas 700x900; glow = 0..1 eye pulse. */
export const drawMecha = (p: Pen, glow: number) => {
  const body = "#171a26", edge = "#2c3247", rim = "#4a5578";
  // far shoulder + arm (darker)
  p.poly([[470, 330], [640, 380], [660, 560], [560, 600], [500, 470]], "#10121c", 8);
  // torso: tapered angular chest
  p.poly([[210, 340], [490, 340], [540, 640], [450, 900], [250, 900], [160, 640]], body, 10);
  p.poly([[210, 340], [350, 300], [490, 340], [460, 470], [240, 470]], edge, 6); // chest plate
  p.stroke([[350, 470], [350, 760]], 7, "#0c0e16"); // centre seam
  for (const s of [-1, 1]) p.stroke([[350 + s * 40, 560], [350 + s * 120, 640]], 6, "#0c0e16"); // vents
  // near shoulder armour (big, cropped by frame edge in scene)
  p.poly([[60, 300], [250, 260], [300, 430], [210, 540], [70, 500]], edge, 10);
  p.poly([[60, 300], [250, 260], [272, 350], [90, 390]], rim, 0);
  // neck + head: angular helm, no face
  p.poly([[300, 300], [400, 300], [410, 350], [290, 350]], "#10121c", 6);
  p.poly([[255, 130], [445, 130], [470, 250], [410, 320], [290, 320], [230, 250]], body, 10);
  p.poly([[255, 130], [445, 130], [458, 190], [242, 190]], edge, 0); // brow plate
  p.poly([[330, 320], [370, 320], [362, 372], [338, 372]], "#10121c", 5); // chin vent
  // antenna fin
  p.poly([[428, 138], [512, 30], [528, 44], [462, 150]], edge, 7);
  p.dot(518, 38, 10 + 4 * glow, mix("#7a1616", "#ff3b30", glow));
  // sensor eye slit (the only "expression")
  const eyeCol = mix("#8f1d1d", "#ff4438", glow);
  p.poly([[268, 222], [432, 222], [420, 248], [280, 248]], "#0a0b12", 5);
  p.poly([[282, 230], [418, 230], [412, 242], [288, 242]], eyeCol, 0);
  p.dot(350, 236, 7 + 5 * glow, "#ffd9d4");
  // rim light down the lit side
  p.stroke([[445, 140], [468, 248], [412, 316]], 6, rim);
  p.stroke([[490, 348], [538, 636], [452, 892]], 6, rim);
};

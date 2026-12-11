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
    // fix1 (Aldy: run looked airborne): shorter stride + lower foot lift so the stance foot
    // reads planted; callers must tie phase to distance travelled (cycle = 2 steps).
    bodySide(p, ARKA, { mode: "march", phase, expr, blink, stomp: 1.12, stride: 1.15, seed: ARKA_SEED });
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

/** mysterious mecha rival, FULL BODY (fix1: Aldy rejected the legless floating torso).
 *  Original angular design: helm with one sensor-eye slit (no face), chest plate, big
 *  shoulder armour, jointed arms with claw hands, pelvis, armoured thighs/shins, piston
 *  details and wide flat feet whose soles sit at canvas y=882 so callers can plant them
 *  exactly on the ground/roof. Still a mystery: no markings, no taunt. Canvas 700x900. */
export const drawMecha = (p: Pen, glow: number) => {
  const body = "#1a1e2e", edge = "#303850", rim = "#5a6a96", dark = "#11141f", joint = "#0c0e16";
  // ---- legs first (behind torso): far leg darker, both feet flat on y=882 ----
  for (const s of [-1, 1]) {
    const hipX = 350 + s * 78, kneeX = 350 + s * 104, ankX = 350 + s * 118;
    const legCol = s < 0 ? dark : body, plate = s < 0 ? "#1c2133" : edge;
    // thigh armour
    p.poly([[hipX - 58, 560], [hipX + 58, 560], [kneeX + 46, 700], [kneeX - 52, 700]], legCol, 9);
    p.poly([[hipX - 58, 560], [hipX + 20, 560], [kneeX - 6, 700], [kneeX - 52, 700]], plate, 0);
    // knee joint disc + shin armour tapering to ankle
    p.dot(kneeX, 712, 34, joint); p.dot(kneeX, 712, 15, plate);
    p.poly([[kneeX - 48, 726], [kneeX + 44, 726], [ankX + 34, 846], [ankX - 40, 846]], legCol, 9);
    p.poly([[kneeX - 48, 726], [kneeX - 6, 726], [ankX - 12, 846], [ankX - 40, 846]], plate, 0);
    // piston rods beside the shin
    p.stroke([[kneeX + s * 52, 700], [ankX + s * 44, 838]], 9, "#3d4767");
    p.stroke([[kneeX + s * 52, 700], [ankX + s * 44, 838]], 3.5, rim);
    // wide flat foot with toe plate, sole exactly on the ground line
    p.poly([[ankX - 72, 846], [ankX + 66, 846], [ankX + 92, 882], [ankX - 86, 882]], plate, 8);
    p.stroke([[ankX - 86, 882], [ankX + 92, 882]], 7, "#05070c");
    p.stroke([[ankX - 40, 858], [ankX + 44, 858]], 5, joint);
  }
  // ---- pelvis / waist ----
  p.poly([[252, 500], [448, 500], [472, 592], [228, 592]], dark, 9);
  p.poly([[300, 512], [400, 512], [414, 580], [286, 580]], edge, 6);
  p.dot(350, 546, 13, mix("#7a1616", "#ff3b30", glow)); // waist core light
  // ---- arms: shoulder ball, upper arm, elbow, forearm, claw hand ----
  for (const s of [-1, 1]) {
    const shX = 350 + s * 205, elX = 350 + s * 252, wrX = 350 + s * 228;
    const armCol = s < 0 ? dark : body, plate = s < 0 ? "#1c2133" : edge;
    p.poly([[shX - 52, 356], [shX + 58, 368], [elX + 42, 512], [elX - 48, 500]], armCol, 9); // upper arm
    p.dot(elX, 522, 30, joint); p.dot(elX, 522, 13, plate); // elbow
    p.poly([[elX - 54, 536], [elX + 50, 536], [wrX + 40, 668], [wrX - 46, 668]], armCol, 9); // forearm
    p.poly([[elX - 54, 536], [elX - 8, 536], [wrX - 16, 668], [wrX - 46, 668]], plate, 0);
    for (let k = -1; k <= 1; k++) // three claw fingers
      p.poly([[wrX + k * 30 - 13, 668], [wrX + k * 30 + 13, 668], [wrX + k * 38, 736]], plate, 6);
  }
  // ---- torso: tapered angular chest over the pelvis ----
  p.poly([[222, 318], [478, 318], [508, 520], [452, 566], [248, 566], [192, 520]], body, 10);
  p.poly([[222, 318], [350, 282], [478, 318], [452, 452], [248, 452]], edge, 6); // chest plate
  p.poly([[286, 330], [414, 330], [428, 420], [272, 420]], "#232a42", 5); // inner chest panel
  p.dot(350, 376, 17, mix("#7a1616", "#ff4438", glow)); // chest core
  p.dot(350, 376, 7, "#ffd9d4");
  p.stroke([[350, 452], [350, 540]], 7, joint);
  for (const s of [-1, 1]) p.stroke([[350 + s * 44, 470], [350 + s * 118, 528]], 6, joint); // vents
  // ---- shoulder armour (big pauldrons over the arm joints) ----
  for (const s of [-1, 1]) {
    const cx = 350 + s * 212;
    p.poly([[cx - s * 96, 268], [cx + s * 84, 300], [cx + s * 96, 420], [cx + s * 10, 472], [cx - s * 88, 414]], edge, 10);
    p.poly([[cx - s * 96, 268], [cx + s * 84, 300], [cx + s * 90, 356], [cx - s * 80, 330]], rim, 0);
    p.stroke([[cx - s * 70, 392], [cx + s * 72, 414]], 6, joint);
  }
  // ---- neck + helm: angular, no face, one sensor-eye slit ----
  p.poly([[302, 282], [398, 282], [408, 330], [292, 330]], dark, 6);
  p.poly([[258, 118], [442, 118], [468, 236], [412, 308], [288, 308], [232, 236]], body, 10);
  p.poly([[258, 118], [442, 118], [456, 178], [244, 178]], edge, 0); // brow plate
  p.poly([[300, 118], [350, 74], [400, 118]], edge, 7); // crest fin
  p.poly([[330, 308], [370, 308], [362, 356], [338, 356]], dark, 5); // chin vent
  for (const s of [-1, 1]) { // cheek guards + side antennae
    p.poly([[350 + s * 92, 196], [350 + s * 118, 250], [350 + s * 66, 296], [350 + s * 54, 226]], edge, 6);
    p.stroke([[350 + s * 104, 150], [350 + s * 150, 66]], 7, edge);
    p.dot(350 + s * 152, 60, 8 + 3 * glow, mix("#7a1616", "#ff3b30", glow));
  }
  const eyeCol = mix("#8f1d1d", "#ff4438", glow);
  p.poly([[270, 208], [430, 208], [418, 236], [282, 236]], "#0a0b12", 5);
  p.poly([[284, 216], [416, 216], [410, 229], [290, 229]], eyeCol, 0);
  p.dot(350, 222, 7 + 5 * glow, "#ffd9d4");
  // rim light down the lit side
  p.stroke([[442, 128], [466, 234], [414, 304]], 6, rim);
  p.stroke([[478, 326], [506, 516]], 6, rim);
  p.stroke([[468, 714], [492, 844]], 5, rim);
};

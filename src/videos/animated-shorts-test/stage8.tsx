import React from "react";
import { AbsoluteFill, Audio, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { BridgeShort } from "./Bridge";

/** Stage 8 master (format/teknis final dari klip 15 detik — BUKAN Episode 1 lima menit).
 *  Satu alur kontinu 450 f tanpa loop reset; aturan kontinuitas Aldy ditegakkan di
 *  arkaAt8 (Bridge.tsx): Arka masuk dari tepi frame, balok terlihat jatuh dari atas lalu
 *  diturunkan ke tanah, mecha keluar dari balik menara; hanya label BOHONG yang tiba-tiba.
 *  Narator B natural resmi (public/arka-stage7/audio-mix.wav), subtitle safe zone TikTok.
 *  Reversible: { master: { stage8: false } } kembali ke beat Tahap 7; ArkaStage7 utuh.
 *  Props render WAJIB lengkap (props menimpa defaultProps):
 *  {"character":{"stage4":true},"motion":{"stage5":true},"atmosphere":{"stage6":true},"audio":{"stage7":true},"master":{"stage8":true}}
 *  Master laptop Aldy: --scale=1 --concurrency=2 --gl=angle --timeout=180000 */
const CUES: { from: number; to: number; text: string }[] = [
  { from: 6, to: 57, text: "Namanya Arka, warga biasa" },
  { from: 57, to: 105, text: "dengan rahasia besar." },
  { from: 108, to: 168, text: "Saat balok baja itu jatuh," },
  { from: 168, to: 226, text: "ia bergerak lebih cepat dari mata." },
  { from: 231, to: 285, text: "Ketika seseorang berbohong," },
  { from: 285, to: 342, text: "hanya Arka yang melihat tandanya." },
  { from: 345, to: 390, text: "Dan dari kegelapan," },
  { from: 390, to: 437, text: "ada yang terus mengawasinya." },
];

export const ArkaStage8: React.FC = () => {
  const f = useCurrentFrame();
  const on = (getInputProps() as { master?: { stage8?: boolean } }).master?.stage8 !== false;
  const cue = CUES.find((c) => f >= c.from && f < c.to);
  const cueIn = cue ? Math.min(1, (f - cue.from) / 6) : 0;
  const fade = Math.min(1, f / 10, Math.max(0, (450 - f) / 12));
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0e14" }}>
      <BridgeShort />
      {on && <Audio src={staticFile("arka-stage7/audio-mix.wav")} />}
      {on && f < 90 && (
        <div style={{ position: "absolute", top: 110, left: 0, right: 0, textAlign: "center",
          fontFamily: "Arial, Helvetica, sans-serif", color: "#fff",
          textShadow: "0 4px 18px rgba(0,0,0,0.55)", opacity: Math.min(1, f / 12, (90 - f) / 15) }}>
          <div style={{ fontSize: 92, fontWeight: 900, letterSpacing: 6 }}>ARKA</div>
          <div style={{ fontSize: 40, fontWeight: 700 }}>Rahasia yang Tak Terlihat</div>
        </div>
      )}
      {on && cue && (
        <div style={{ position: "absolute", bottom: 430, left: 50, right: 170, textAlign: "center",
          fontFamily: "Arial, Helvetica, sans-serif", fontSize: 64, fontWeight: 800, lineHeight: 1.25,
          color: "#fff", opacity: cueIn, transform: `translateY(${(1 - cueIn) * 14}px)` }}>
          <span style={{ backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 24,
            padding: "10px 26px", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>
            {cue.text}
          </span>
        </div>
      )}
      {on && f >= 405 && (
        <div style={{ position: "absolute", top: 110, left: 0, right: 0, textAlign: "center",
          fontFamily: "Arial, Helvetica, sans-serif", color: "#fff",
          textShadow: "0 4px 18px rgba(0,0,0,0.6)", opacity: Math.min(1, (f - 405) / 12) }}>
          <div style={{ fontSize: 52, fontWeight: 900 }}>Episode berikutnya</div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>Minggu • 19.30 WIB</div>
        </div>
      )}
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: 1 - fade, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

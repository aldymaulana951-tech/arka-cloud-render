import React from "react";
import { AbsoluteFill, Audio, Sequence, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { BridgeShort } from "./Bridge";

/** Stage 7: audio + subtitle test (15 s = stage-6 beat looped 3x under one narration arc).
 *  Reversible: { audio: { stage7: false } } removes audio/overlays; ArkaStage6 stays untouched.
 *  Cloud props MUST include every stage switch (props replace defaultProps):
 *  {"character":{"stage4":true},"motion":{"stage5":true},"atmosphere":{"stage6":true},"audio":{"stage7":true}}
 *  Audio asset to sync: public/arka-stage7/audio-mix.wav */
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

export const ArkaStage7: React.FC = () => {
  const f = useCurrentFrame();
  const on = (getInputProps() as { audio?: { stage7?: boolean } }).audio?.stage7 !== false;
  const cue = CUES.find((c) => f >= c.from && f < c.to);
  const cueIn = cue ? Math.min(1, (f - cue.from) / 6) : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: "#87b5d9" }}>
      {[0, 150, 300].map((from) => (
        <Sequence key={from} from={from} durationInFrames={150}>
          <BridgeShort />
        </Sequence>
      ))}
      {on && <Audio src={staticFile("arka-stage7/audio-mix.wav")} />}
      {on && f < 90 && (
        <div style={{ position: "absolute", top: 110, left: 0, right: 0, textAlign: "center",
          fontFamily: "Arial, Helvetica, sans-serif", color: "#fff",
          textShadow: "0 4px 18px rgba(0,0,0,0.55)", opacity: Math.min(1, f / 12, (90 - f) / 15) }}>
          <div style={{ fontSize: 92, fontWeight: 900, letterSpacing: 6 }}>ARKA</div>
          <div style={{ fontSize: 40, fontWeight: 700 }}>Tes Tahap 7 — Audio &amp; Subtitle</div>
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
    </AbsoluteFill>
  );
};

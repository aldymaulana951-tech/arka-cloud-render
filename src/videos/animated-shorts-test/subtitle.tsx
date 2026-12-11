import React from "react";

/** Subtitle bersama Arka (penilaian Aldy 2026-12-11: subtitle kegedean).
 *  Dulu Episode 1 60px dan Tahap 7/8 64px, bottom 430, pill padding 10x26 —
 *  cue panjang sampai 3-4 baris dan menutupi aksi.
 *  Sekarang 45px, bottom 370, area kiri 56 kanan 186 (aman rel tombol kanan
 *  TikTok dan caption bawah), pill ramping. Cue panjang dipecah otomatis
 *  menjadi potongan <=~68 karakter yang tampil bergantian dalam jendela cue
 *  yang sama, jadi tiap tampilan maksimal 2 baris nyaman tanpa mengubah
 *  teks, timing audio, atau cerita. */
export const SUBTITLE_FONT_SIZE = 45;
const MAX_CHARS_PER_CHUNK = 68;

const splitCue = (text: string): string[] => {
  if (text.length <= MAX_CHARS_PER_CHUNK) return [text];
  const words = text.split(" ");
  const chunks: string[] = [];
  let current = "";
  for (const word of words) {
    if (current && current.length + 1 + word.length > MAX_CHARS_PER_CHUNK) {
      chunks.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) chunks.push(current);
  // Seimbangkan: hindari potongan terakhir sangat pendek dengan memindah
  // satu kata dari potongan sebelumnya bila memungkinkan.
  if (chunks.length > 1) {
    const last = chunks[chunks.length - 1];
    const prev = chunks[chunks.length - 2];
    if (last.length < 18 && prev.includes(" ")) {
      const cut = prev.lastIndexOf(" ");
      chunks[chunks.length - 2] = prev.slice(0, cut);
      chunks[chunks.length - 1] = `${prev.slice(cut + 1)} ${last}`;
    }
  }
  return chunks;
};

export const ArkaSubtitle: React.FC<{
  cue: { from: number; to: number; text: string };
  frame: number;
}> = ({ cue, frame }) => {
  const chunks = splitCue(cue.text);
  const progress = Math.min(
    0.999,
    Math.max(0, (frame - cue.from) / Math.max(1, cue.to - cue.from)),
  );
  const index = Math.floor(progress * chunks.length);
  const chunkFrom = cue.from + (index * (cue.to - cue.from)) / chunks.length;
  const cueIn = Math.min(1, Math.max(0, (frame - chunkFrom) / 6));
  return (
    <div
      style={{
        position: "absolute",
        bottom: 370,
        left: 56,
        right: 186,
        textAlign: "center",
        fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: SUBTITLE_FONT_SIZE,
        fontWeight: 750,
        lineHeight: 1.22,
        color: "#fff",
        opacity: cueIn,
        transform: `translateY(${(1 - cueIn) * 10}px)`,
      }}
    >
      <span
        style={{
          backgroundColor: "rgba(0,0,0,0.52)",
          borderRadius: 18,
          padding: "7px 18px",
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
        }}
      >
        {chunks[index]}
      </span>
    </div>
  );
};

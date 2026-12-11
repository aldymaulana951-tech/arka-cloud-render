import React from "react";
import { AbsoluteFill, Audio, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { ArkaEpisode1World, EP1_FRAMES } from "./backgrounds";

/** Episode 1 "Balok Baja" — implemented cut 150 s (4500 f), BUKAN 5 menit penuh.
 *  Dunia terhubung 3D fix1 yang disetujui Aldy (pasar->proyek->gang->tangga->atap),
 *  time-warped untuk dialog. Narator B natural + dialog Arka/mandor + musik/SFX
 *  orisinal (public/arka-episode1/audio-mix.mp3 stereo 48 kHz (fix bisu: WAV mono diganti MP3 stereo, volume eksplisit), -16,9 LUFS). Naskah 5 menit lengkap
 *  + sisa Bagian B: quality-upgrade/episode1/naskah-episode1.md.
 *  Props render WAJIB lengkap (props menimpa defaultProps):
 *  {"episode1":{"full":true},"character":{"stage4":true},"motion":{"stage5":true},"atmosphere":{"stage6":true}}
 *  Laptop Aldy: --concurrency=2 --gl=angle --timeout=180000 */
const CUES: { from: number; to: number; text: string }[] = [
  {from: 9, to: 165, text: "Kalau balok baja seberat mobil jatuh dari crane... siapa yang berani menangkapnya dengan tangan kosong?"},
  {from: 180, to: 321, text: "Namanya Arka. Warga biasa, yang setiap pagi berlari melewati pasar ini."},
  {from: 345, to: 503, text: "Tidak ada yang tahu, tubuhnya jauh lebih kuat, lebih cepat, dan lebih tahan dari manusia biasa."},
  {from: 510, to: 607, text: "Biasa saja, Arka. Jangan sampai ada yang curiga."},
  {from: 630, to: 758, text: "Satu aturan yang selalu ia jaga: rahasianya tidak boleh diketahui siapa pun."},
  {from: 765, to: 880, text: "Pagi itu, dari arah area proyek, terdengar teriakan minta tolong."},
  {from: 900, to: 980, text: "Itu suara dari proyek! Bertahanlah!"},
  {from: 1035, to: 1164, text: "Pengait crane terlepas. Balok baja itu jatuh, tepat ke arah para pekerja."},
  {from: 1185, to: 1299, text: "Dan Arka... menangkapnya. Dengan kedua tangan."},
  {from: 1320, to: 1436, text: "Tenang! Semuanya mundur! Baloknya biar saya yang pegang!"},
  {from: 1470, to: 1598, text: "Para pekerja selamat. Tapi sekarang, semua mata tertuju pada Arka."},
  {from: 1605, to: 1748, text: "Ah, ini... baloknya ternyata ringan, kok. Kebetulan saja saya lewat."},
  {from: 1755, to: 1883, text: "Arka pergi sebelum ada yang sempat bertanya. Tapi ada satu hal yang mengganjal."},
  {from: 1890, to: 2018, text: "Pengait crane tidak lepas sendiri. Seseorang sengaja melepasnya."},
  {from: 2055, to: 2183, text: "Malamnya, di gang sempit itu, Arka menunggu orang yang ia curigai."},
  {from: 2190, to: 2273, text: "Berhenti. Kamu mandor proyek itu, kan?"},
  {from: 2355, to: 2431, text: "Iya, saya mandornya. Ada apa, Mas?"},
  {from: 2475, to: 2580, text: "Pengait crane tadi pagi. Kamu yang melepasnya, kan?"},
  {from: 2595, to: 2678, text: "Bukan saya! Saya tidak tahu apa-apa soal itu!"},
  {from: 2715, to: 2843, text: "Dan di situlah Arka melihatnya. Tanda yang hanya bisa dilihat olehnya."},
  {from: 2850, to: 2947, text: "Kamu berbohong. Aku bisa melihatnya."},
  {from: 2970, to: 3056, text: "Apa maksudmu?! Kamu ini siapa sebenarnya?!"},
  {from: 3075, to: 3173, text: "Arka tidak menjawab. Rahasianya tetap harus ia jaga."},
  {from: 3180, to: 3261, text: "Sudah, saya pergi saja! Jangan ikuti saya!"},
  {from: 3315, to: 3440, text: "Mandor itu kabur ke arah tangga gedung. Arka mengikutinya dari jauh."},
  {from: 3480, to: 3591, text: "Dia naik ke atap. Ada yang dia sembunyikan di atas sana."},
  {from: 3645, to: 3737, text: "Tapi di atap itu, bukan hanya mandor yang menunggu."},
  {from: 3810, to: 3895, text: "Suara apa itu... langkah kaki besi?"},
  {from: 3975, to: 4095, text: "Dari bayangan tangki air, sesuatu yang besar melangkah keluar."},
  {from: 4125, to: 4219, text: "Robot...? Siapa yang mengirimmu ke sini?"},
  {from: 4260, to: 4372, text: "Mesin itu tidak menjawab. Mata sensornya hanya menatap Arka."},
  {from: 4380, to: 4500, text: "Dan untuk pertama kalinya, Arka merasa... ada yang tahu rahasianya."},
];

export const ArkaEpisode1: React.FC = () => {
  const f = useCurrentFrame();
  const on = (getInputProps() as { episode1?: { full?: boolean } }).episode1?.full !== false;
  const cue = CUES.find((c) => f >= c.from && f < c.to);
  const cueIn = cue ? Math.min(1, (f - cue.from) / 6) : 0;
  const fade = Math.min(1, f / 12, Math.max(0, (EP1_FRAMES - f) / 18));
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0e14" }}>
      <ArkaEpisode1World />
      {on && <Audio src={staticFile("arka-episode1/audio-mix.mp3")} volume={1} />}
      {on && f >= 150 && f < 330 && (
        <div style={{ position: "absolute", top: 110, left: 0, right: 0, textAlign: "center",
          fontFamily: "Arial, Helvetica, sans-serif", color: "#fff",
          textShadow: "0 4px 18px rgba(0,0,0,0.55)", opacity: Math.min(1, (f - 150) / 14, (330 - f) / 18) }}>
          <div style={{ fontSize: 92, fontWeight: 900, letterSpacing: 6 }}>ARKA</div>
          <div style={{ fontSize: 40, fontWeight: 700 }}>Rahasia yang Tak Terlihat</div>
          <div style={{ fontSize: 36, fontWeight: 700, marginTop: 10 }}>Episode 1 • Balok Baja</div>
        </div>
      )}
      {on && cue && (
        <div style={{ position: "absolute", bottom: 430, left: 50, right: 170, textAlign: "center",
          fontFamily: "Arial, Helvetica, sans-serif", fontSize: 60, fontWeight: 800, lineHeight: 1.25,
          color: "#fff", opacity: cueIn, transform: `translateY(${(1 - cueIn) * 14}px)` }}>
          <span style={{ backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 24,
            padding: "10px 26px", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>
            {cue.text}
          </span>
        </div>
      )}
      {on && f >= EP1_FRAMES - 210 && (
        <div style={{ position: "absolute", top: 110, left: 0, right: 0, textAlign: "center",
          fontFamily: "Arial, Helvetica, sans-serif", color: "#fff",
          textShadow: "0 4px 18px rgba(0,0,0,0.6)", opacity: Math.min(1, (f - (EP1_FRAMES - 210)) / 14) }}>
          <div style={{ fontSize: 46, fontWeight: 900 }}>Ia bukan satu-satunya yang mengawasi.</div>
          <div style={{ fontSize: 52, fontWeight: 900, marginTop: 18 }}>Episode berikutnya</div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>Minggu • 19.30 WIB</div>
        </div>
      )}
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: 1 - fade, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

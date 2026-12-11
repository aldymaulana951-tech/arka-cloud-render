import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import { BatasBesiStadiumWorld } from "./batasbesi-stadium";
import { BatasBesiControlWorld } from "./batasbesi-control";
import { ArkaSubtitle } from "./subtitle";

export const BATAS_BESI_EP1_FRAMES = 3600; // 120 detik @30fps
const CUES: {from:number;to:number;text:string}[] = [
  {from:9,to:148,text:"Selamat datang di Turnamen Batas Besi! Seratus peserta, satu hadiah... dan peserta 099?"},
  {from:156,to:286,text:"Jaket kedodoran, sepatu lusuh. Raka, kamu salah masuk stadion, ya?"},
  {from:312,to:454,text:"Tahan, Raka. Utang bengkel Ayah harus lunas. Tapi jangan sampai mencolok."},
  {from:474,to:595,text:"Menang secukupnya. Kelihatan biasa saja. Itu rencananya."},
  {from:609,to:630,text:"Bersedia..."},
  {from:678,to:804,text:"Semua melesat! Kecuali... 099 masih santai di belakang!"},
  {from:828,to:923,text:"Pelan... biar mereka duluan. Aku cukup ikut finis."},
  {from:954,to:1052,text:"Raka tertinggal jauh! Apa dia menyerah sebelum jembatan?"},
  {from:1068,to:1186,text:"Sekarang jembatan gantung! Drone pengawas tepat di atas kepala mereka!"},
  {from:1212,to:1297,text:"Jangan lari terlalu cepat... jangan sampai kelihatan—"},
  {from:1320,to:1400,text:"Awas! Kabel drone putus! Pilar baja jatuh!"},
  {from:1458,to:1574,text:"Pilar 2.100 kilogram itu... memantul dari bahunya?!"},
  {from:1596,to:1650,text:"Aduh... bahuku...!"},
  {from:1698,to:1854,text:"Raka terjatuh! Dia merangkak! Penonton, ini menyedihkan... sekaligus luar biasa!"},
  {from:1878,to:2009,text:"Sedikit lagi... merangkak saja. Jangan berdiri terlalu cepat."},
  {from:2034,to:2152,text:"Dan Raka finis di urutan kesepuluh! Dengan merangkak!"},
  {from:2166,to:2252,text:"Sepuluh... cukup. Tidak ada yang curiga, kan?"},
  {from:2271,to:2408,text:"Tapi di balik sorak stadion, sepasang mata mulai mengawasi Raka."},
  {from:2430,to:2552,text:"Berhenti. Putar ulang rekaman jembatan itu. Pelan-pelan."},
  {from:2560,to:2575,text:"Siap."},
  {from:2586,to:2733,text:"Pilar 2.100 kilogram jatuh... lalu vektor kinetiknya menjadi nol."},
  {from:2778,to:2946,text:"Nol. Bukan berkurang. Berhenti total, 1 milimeter sebelum menyentuh jaketnya."},
  {from:2982,to:3139,text:"Bahu manusia tidak memantulkan baja. Kecuali ada gaya lain di sekelilingnya."},
  {from:3174,to:3311,text:"Peserta 099... Raka. Siapa kamu sebenarnya?"},
  {from:3330,to:3450,text:"Aku akan membuktikannya. Dengan teknologi. Secara adil."},
  {from:3468,to:3578,text:"Episode 2: Teori Logam dan Daging. Jangan lewatkan!"},
];
// Samakan beat visual stadion ke audio: buzzer f648, kontak pilar f1380.
const WARP: [number,number][] = [[0,0],[648,600],[1380,1500],[2250,2250],[2550,2550],[3599,3599]];
const stadiumFrame = (f:number) => {
  let i=0; while(i<WARP.length-2 && f>WARP[i+1][0]) i++;
  const [a,b]=WARP[i], [c,d]=WARP[i+1];
  return Math.round(b + (d-b)*Math.min(1,Math.max(0,(f-a)/Math.max(1,c-a))));
};
export const BatasBesiEpisode1: React.FC = () => {
  const f = useCurrentFrame();
  const cue = CUES.find(c=>f>=c.from && f<c.to);
  const cutFade = f>=2325 && f<2425 ? 1-Math.abs(f-2375)/50 : 0;
  const fade = Math.min(1, f/12, Math.max(0,(BATAS_BESI_EP1_FRAMES-f)/18));
  return (
    <AbsoluteFill style={{backgroundColor:"#0b0e14"}}>
      {f<2375 && <BatasBesiStadiumWorld frame={stadiumFrame(f)} />}
      {f>=2375 && <BatasBesiControlWorld frame={f} />}
      <Audio src={staticFile("batas-besi-episode1/audio-mix.mp3")} volume={1} />
      {f>=150 && f<330 && (
        <div style={{position:"absolute",top:110,left:40,right:40,textAlign:"center",fontFamily:"Arial, Helvetica, sans-serif",color:"#fff",textShadow:"0 4px 18px rgba(0,0,0,0.6)",opacity:Math.min(1,(f-150)/14,(330-f)/18)}}>
          <div style={{fontSize:76,fontWeight:900,letterSpacing:3}}>DI BALIK BATAS BESI</div>
          <div style={{fontSize:38,fontWeight:700}}>Episode 1 • Anomali di Garis Start</div>
        </div>)}
      {cue && <ArkaSubtitle cue={cue} frame={f} />}
      {f>=BATAS_BESI_EP1_FRAMES-210 && (
        <div style={{position:"absolute",top:110,left:40,right:40,textAlign:"center",fontFamily:"Arial, Helvetica, sans-serif",color:"#fff",textShadow:"0 4px 18px rgba(0,0,0,0.6)",opacity:Math.min(1,(f-(BATAS_BESI_EP1_FRAMES-210))/14)}}>
          <div style={{fontSize:52,fontWeight:900}}>Episode 2</div>
          <div style={{fontSize:44,fontWeight:700}}>Teori Logam dan Daging</div>
        </div>)}
      <AbsoluteFill style={{backgroundColor:"#000",opacity:Math.max(1-fade,cutFade),pointerEvents:"none"}} />
    </AbsoluteFill>
  );
};

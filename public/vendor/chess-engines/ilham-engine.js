/* Ilham — mesin catur "Agresif / Taktikal" (dari mesin_catur_agresif_taktikal_v2_2.html, blok <script id="eng-agr">), dipakai APA ADANYA; tanpa kode UI.
 * API: module.exports (searchBest, fromFEN, applyMove, ...). Lapisan UCI ada di ilham-uci.js. */
/* Mesin Catur — gaya Agresif / Taktikal
 * Mesin catur JavaScript mandiri (Node.js / Web Worker / browser).
 * Papan 0x88, make/unmake inkremental, evaluasi tapered, PVS + TT + pruning, buku pembukaan.
 */
"use strict";
// ===== PROFIL: Agresif / Taktikal =====
// Gaya: serangan raja, ancaman taktis, badai pawn, bidak lewat; menghindari remis lebih keras
// dan memilih jalur buku yang tajam (Sisilia, gambit, India Raja).
const STYLE=Object.freeze({
 id:'aggressive',name:'Agresif / Taktikal',
 pawnW:0.95,mobW:1.2,threatW:1.6,stormW:1.4,shieldW:0.9,kingAttackW:1.4,passW:1.15,tempo:14,
 lmrDiv:2.2,lmpScale:1,deltaM:210,razAdd:0,rfpM:85,futAdd:0,seeQ:60,seeC:80,chkExt:0,chkExtMax:99,chkNoLmr:0,kzOrd:2000,kzLmr:0,chkExtNP:0,contempt:14,legalSkip:1,qFilter:0,evalCache:1,lazyEval:0,lazyM:400,qLazyM:300,contempt2:0,qsChecks:1,lazyMargin:300,singular:1,probcut:1,chkSafe:1,timeDrop:1,bookRandom:0.9,gambitChance:0.35,gambitFlat:0.5,
 bookBonus:names=>/Sicilian|King's Gambit|Evans|Gambit|Dragon|Najdorf|Benko|Grand Prix|Smith-Morra|Vienna|King's Indian|Gruenfeld|Alekhine|Dutch|Trompowsky|Benoni|Bird/.test(names[0]||'')?5:0
});

// =====================================================================
//  MESIN INTI — papan 0x88, make/unmake inkremental, generator langkah
// =====================================================================
const MATE=32000,INF=33000,MAX_PLY=100,DEPTH=64,SEARCH_TIME_MS=2350;
const VALUES={p:100,n:320,b:335,r:500,q:900,k:20000};
const SEEV=[0,100,320,330,500,900,20000,0];
const NPV=[0,0,320,330,500,900,0,0];
const PHW=[0,0,1,1,2,4,0,0];
const CHARS='.PNBRQK..pnbrqk';
const ND=[33,31,18,14,-33,-31,-18,-14],KD=[1,-1,16,-16,15,-15,17,-17],BD=[15,17,-15,-17],RD=[1,-1,16,-16];
const FL_EP=1<<20,FL_CASTLE=1<<21,FL_DPP=1<<22,FL_CAP=1<<23,PROMO_MASK=15<<16;

function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return (t^t>>>14)|0;};}
const rngA=mulberry(0x1badf00d),rngB=mulberry(0x9e3779b9);
const ZL=new Int32Array(2048),ZH=new Int32Array(2048),ZCL=new Int32Array(16),ZCH=new Int32Array(16),ZEL=new Int32Array(128),ZEH=new Int32Array(128);
for(let i=0;i<2048;i++){ZL[i]=rngA();ZH[i]=rngB();}
for(let i=0;i<16;i++){ZCL[i]=rngA();ZCH[i]=rngB();}
for(let i=0;i<128;i++){ZEL[i]=rngA();ZEH[i]=rngB();}
const ZSL=rngA(),ZSH=rngB();

// ---- tabel nilai bidak + PST (rank 1 di baris pertama, sudut pandang Putih) ----
const MAT_MG=[0,100,320,335,500,950,0],MAT_EG=[0,118,305,325,540,980,0];
const PST_MG=[null,
 [0,0,0,0,0,0,0,0, 5,10,10,-20,-20,10,10,5, 5,-5,-10,0,0,-10,-5,5, 0,0,0,20,20,0,0,0, 5,5,10,25,25,10,5,5, 10,10,20,30,30,20,10,10, 50,50,50,50,50,50,50,50, 0,0,0,0,0,0,0,0],
 [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,5,5,0,-20,-40, -30,5,10,15,15,10,5,-30, -30,0,15,20,20,15,0,-30, -30,5,15,20,20,15,5,-30, -30,0,10,15,15,10,0,-30, -40,-20,0,0,0,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
 [-20,-10,-10,-10,-10,-10,-10,-20, -10,5,0,0,0,0,5,-10, -10,10,10,10,10,10,10,-10, -10,0,10,10,10,10,0,-10, -10,5,5,10,10,5,5,-10, -10,0,5,10,10,5,0,-10, -10,0,0,0,0,0,0,-10, -20,-10,-10,-10,-10,-10,-10,-20],
 [0,0,0,5,5,0,0,0, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 5,10,10,10,10,10,10,5, 0,0,0,0,0,0,0,0],
 [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,5,0,0,0,0,-10, -10,5,5,5,5,5,0,-10, 0,0,5,5,5,5,0,-5, -5,0,5,5,5,5,0,-5, -10,0,5,5,5,5,0,-10, -10,0,0,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
 [20,30,10,0,0,10,30,20, 20,20,0,0,0,0,20,20, -10,-20,-20,-20,-20,-20,-20,-10, -20,-30,-30,-40,-40,-30,-30,-20, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30]];
const KING_EG=[-50,-30,-30,-30,-30,-30,-30,-50, -30,-30,0,0,0,0,-30,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-20,-10,0,0,-10,-20,-30, -50,-40,-30,-20,-20,-30,-40,-50];
const PAWN_EG_R=[0,0,4,12,26,48,80,0];
const PMG=new Int16Array(2048),PEG=new Int16Array(2048);
(function(){
 for(let t=1;t<=6;t++)for(let s=0;s<128;s++){
  if(s&136)continue;
  const f=s&7,r=s>>4,iw=r*8+f,ib=(7-r)*8+f;
  let mg=MAT_MG[t]+PST_MG[t][iw],eg=MAT_EG[t]+(t===1?PAWN_EG_R[r]+((f===3||f===4)?2:0):t===6?KING_EG[iw]:PST_MG[t][iw]*(t===2?1.25:t===5?0.8:t===4?0.3:0.9));
  let mgb=MAT_MG[t]+PST_MG[t][ib],egb=MAT_EG[t]+(t===1?PAWN_EG_R[7-r]+((f===3||f===4)?2:0):t===6?KING_EG[ib]:PST_MG[t][ib]*(t===2?1.25:t===5?0.8:t===4?0.3:0.9));
  PMG[(t<<7)|s]=mg;PEG[(t<<7)|s]=Math.round(eg);
  PMG[((t|8)<<7)|s]=-mgb;PEG[((t|8)<<7)|s]=-Math.round(egb);
 }
})();

// ---- keadaan papan ----
const bd=new Int8Array(256);
let stm=0,castleR=0,epSq=-1,halfM=0,fullM=1,sp=0,hLo=0,hHi=0,pKey=0,mgS=0,egS=0,phase=0;
const kingSq=new Int16Array(2),pcnt=new Int8Array(16),npm=new Int32Array(2);
const castleMask=new Uint8Array(128).fill(15);
castleMask[0]=13;castleMask[4]=12;castleMask[7]=14;castleMask[112]=7;castleMask[116]=3;castleMask[119]=11;
const STK=2400;
const sCap=new Int8Array(STK),sCas=new Uint8Array(STK),sEp=new Int16Array(STK),sHalf=new Int16Array(STK),sLo=new Int32Array(STK),sHi=new Int32Array(STK),sPk=new Int32Array(STK),sMg=new Int32Array(STK),sEg=new Int32Array(STK),sPh=new Int16Array(STK),sMove=new Int32Array(STK);

function clearBoard(){
 bd.fill(0);stm=0;castleR=0;epSq=-1;halfM=0;fullM=1;sp=0;hLo=0;hHi=0;pKey=0;mgS=0;egS=0;phase=0;
 pcnt.fill(0);npm[0]=npm[1]=0;kingSq[0]=kingSq[1]=0;
}
function putPiece(p,s){
 bd[s]=p;const i=(p<<7)|s;hLo^=ZL[i];hHi^=ZH[i];mgS+=PMG[i];egS+=PEG[i];phase+=PHW[p&7];pcnt[p]++;
 if((p&7)===1)pKey^=ZL[i];else if((p&7)===6)kingSq[p>>3]=s;else npm[p>>3]+=NPV[p&7];
}
function finishSetup(){
 if(stm){hLo^=ZSL;hHi^=ZSH;}
 hLo^=ZCL[castleR];hHi^=ZCH[castleR];
 if(epSq>=0){hLo^=ZEL[epSq];hHi^=ZEH[epSq];}
}

// ---- serangan ----
function attacked(s,c){
 const o=c<<3;let t=c?s+15:s-15;
 if(!(t&136)&&bd[t]===(o|1))return true;
 t=c?s+17:s-17;if(!(t&136)&&bd[t]===(o|1))return true;
 for(let i=0;i<8;i++){
  t=s+ND[i];if(!(t&136)&&bd[t]===(o|2))return true;
  t=s+KD[i];if(!(t&136)&&bd[t]===(o|6))return true;
 }
 for(let i=0;i<4;i++){
  let d=BD[i];t=s+d;
  while(!(t&136)){const p=bd[t];if(p){if(p===(o|3)||p===(o|5))return true;break;}t+=d;}
  d=RD[i];t=s+d;
  while(!(t&136)){const p=bd[t];if(p){if(p===(o|4)||p===(o|5))return true;break;}t+=d;}
 }
 return false;
}
function inCheckNow(){return attacked(kingSq[stm],stm^1);}
// ---- bidak terikat (pin): langkah non-raja, non-EP, bukan dari petak terikat, saat tidak skak = pasti legal ----
let chkHint=-1;
const PIN=[];for(let i=0;i<MAX_PLY+8;i++)PIN.push(new Int32Array(10));
function calcPins(ply,c){
 const A=PIN[ply],ks=kingSq[c],own=c<<3,en=(c^1)<<3;let n=0;
 for(let i=0;i<8;i++){
  const d=i<4?BD[i]:RD[i-4];let t=ks+d,cand=-1;
  while(!(t&136)){
   const p=bd[t];
   if(p){
    if((p&24)===own){if(cand>=0)break;cand=t;}
    else{
     if(cand>=0){const ty=p&7;if(ty===5||(i<4?ty===3:ty===4))A[n++]=cand;}
     break;
    }
   }
   t+=d;
  }
 }
 return n;
}
function isPinned(ply,n,f){const A=PIN[ply];for(let i=0;i<n;i++)if(A[i]===f)return true;return false;}

// ---- generator langkah ----
const MV=[],SC=[];for(let i=0;i<MAX_PLY+8;i++){MV.push(new Int32Array(256));SC.push(new Int32Array(256));}
let gL=MV[0],gn=0;
function addM(f,t,pr,fl){gL[gn++]=f|(t<<8)|(pr<<16)|fl;}
function genMoves(pl,caps){
 gL=MV[pl];gn=0;
 const S=stm,o=S?-16:16,pr7=S?1:6,st=S?6:1;
 for(let s=0;s<120;s++){
  if(s&136){s+=7;continue;}
  const p=bd[s];if(!p||(p>>3)!==S)continue;
  const t=p&7,r=s>>4;
  if(t===1){
   let to=s+o;
   if(!bd[to]){
    if(r===pr7){addM(s,to,5,0);if(!caps){addM(s,to,2,0);addM(s,to,3,0);addM(s,to,4,0);}}
    else if(!caps){addM(s,to,0,0);if(r===st&&!bd[to+o])addM(s,to+o,0,FL_DPP);}
   }
   for(let dd=-1;dd<=1;dd+=2){
    to=s+o+dd;if(to&136)continue;const q=bd[to];
    if(q&&(q>>3)!==S){
     if(r===pr7){addM(s,to,5,FL_CAP);if(!caps){addM(s,to,2,FL_CAP);addM(s,to,3,FL_CAP);addM(s,to,4,FL_CAP);}}
     else addM(s,to,0,FL_CAP);
    }else if(!q&&to===epSq)addM(s,to,0,FL_CAP|FL_EP);
   }
  }else if(t===2||t===6){
   const D=t===2?ND:KD;
   for(let i=0;i<8;i++){
    const to=s+D[i];if(to&136)continue;const q=bd[to];
    if(!q){if(!caps)addM(s,to,0,0);}else if((q>>3)!==S)addM(s,to,0,FL_CAP);
   }
   if(t===6&&!caps){
    if(S===0&&s===4){
     if((castleR&1)&&!bd[5]&&!bd[6]&&bd[7]===4&&!attacked(4,1)&&!attacked(5,1)&&!attacked(6,1))addM(4,6,0,FL_CASTLE);
     if((castleR&2)&&!bd[3]&&!bd[2]&&!bd[1]&&bd[0]===4&&!attacked(4,1)&&!attacked(3,1)&&!attacked(2,1))addM(4,2,0,FL_CASTLE);
    }else if(S===1&&s===116){
     if((castleR&4)&&!bd[117]&&!bd[118]&&bd[119]===12&&!attacked(116,0)&&!attacked(117,0)&&!attacked(118,0))addM(116,118,0,FL_CASTLE);
     if((castleR&8)&&!bd[115]&&!bd[114]&&!bd[113]&&bd[112]===12&&!attacked(116,0)&&!attacked(115,0)&&!attacked(114,0))addM(116,114,0,FL_CASTLE);
    }
   }
  }else{
   const D=t===3?BD:t===4?RD:KD,n=t===5?8:4;
   for(let i=0;i<n;i++){
    const d=D[i];let to=s+d;
    while(!(to&136)){
     const q=bd[to];
     if(!q){if(!caps)addM(s,to,0,0);}
     else{if((q>>3)!==S)addM(s,to,0,FL_CAP);break;}
     to+=d;
    }
   }
  }
 }
 return gn;
}

// ---- make / unmake ----
function make(m){
 const f=m&255,t=(m>>8)&255,pr=(m>>16)&15,p=bd[f],cp=bd[t],tp=p&7,c=stm,k=sp;
 sCap[k]=cp;sCas[k]=castleR;sEp[k]=epSq;sHalf[k]=halfM;sLo[k]=hLo;sHi[k]=hHi;sPk[k]=pKey;sMg[k]=mgS;sEg[k]=egS;sPh[k]=phase;sMove[k]=m;
 hLo^=ZSL;hHi^=ZSH;
 if(epSq>=0){hLo^=ZEL[epSq];hHi^=ZEH[epSq];}
 hLo^=ZCL[castleR];hHi^=ZCH[castleR];
 halfM++;
 let i=(p<<7)|f;hLo^=ZL[i];hHi^=ZH[i];mgS-=PMG[i];egS-=PEG[i];bd[f]=0;pcnt[p]--;
 if(tp===1)pKey^=ZL[i];
 if(cp){
  i=(cp<<7)|t;hLo^=ZL[i];hHi^=ZH[i];mgS-=PMG[i];egS-=PEG[i];phase-=PHW[cp&7];pcnt[cp]--;halfM=0;
  if((cp&7)===1)pKey^=ZL[i];else npm[c^1]-=NPV[cp&7];
 }
 let np=p,nep=-1;
 if(tp===1){
  halfM=0;
  if(m&FL_EP){
   const cs=t+(c?16:-16),ep=bd[cs];i=(ep<<7)|cs;
   hLo^=ZL[i];hHi^=ZH[i];mgS-=PMG[i];egS-=PEG[i];pKey^=ZL[i];pcnt[ep]--;bd[cs]=0;
  }else if(pr){
   np=(c<<3)|pr;npm[c]+=NPV[pr];phase+=PHW[pr];
  }else if(m&FL_DPP){
   const e=(f+t)>>1,en=((c^1)<<3)|1;
   if(bd[t-1]===en||bd[t+1]===en)nep=e;
  }
 }else if(tp===6){
  kingSq[c]=t;
  if(m&FL_CASTLE){
   const rf=t>f?f+3:f-4,rt=t>f?f+1:f-1,r=bd[rf];
   i=(r<<7)|rf;hLo^=ZL[i];hHi^=ZH[i];mgS-=PMG[i];egS-=PEG[i];
   bd[rf]=0;bd[rt]=r;i=(r<<7)|rt;hLo^=ZL[i];hHi^=ZH[i];mgS+=PMG[i];egS+=PEG[i];
  }
 }
 bd[t]=np;i=(np<<7)|t;hLo^=ZL[i];hHi^=ZH[i];mgS+=PMG[i];egS+=PEG[i];pcnt[np]++;
 if((np&7)===1)pKey^=ZL[i];
 castleR&=castleMask[f]&castleMask[t];
 hLo^=ZCL[castleR];hHi^=ZCH[castleR];
 epSq=nep;if(nep>=0){hLo^=ZEL[nep];hHi^=ZEH[nep];}
 stm=c^1;sp=k+1;
}
function unmake(){
 const k=--sp,m=sMove[k],f=m&255,t=(m>>8)&255,pr=(m>>16)&15;
 stm^=1;const c=stm,cp=sCap[k];
 let p=bd[t];
 pcnt[p]--;
 if(pr){npm[c]-=NPV[pr];p=(c<<3)|1;}
 bd[f]=p;pcnt[p]++;
 if(m&FL_EP){
  bd[t]=0;const cs=t+(c?16:-16),ep=((c^1)<<3)|1;bd[cs]=ep;pcnt[ep]++;
 }else{
  bd[t]=cp;if(cp){pcnt[cp]++;if((cp&7)!==1)npm[c^1]+=NPV[cp&7];}
 }
 if((p&7)===6){
  kingSq[c]=f;
  if(m&FL_CASTLE){
   const rf=t>f?f+3:f-4,rt=t>f?f+1:f-1;bd[rf]=bd[rt];bd[rt]=0;
  }
 }
 castleR=sCas[k];epSq=sEp[k];halfM=sHalf[k];hLo=sLo[k];hHi=sHi[k];pKey=sPk[k];mgS=sMg[k];egS=sEg[k];phase=sPh[k];
}
function makeNull(){
 const k=sp;sCap[k]=0;sCas[k]=castleR;sEp[k]=epSq;sHalf[k]=halfM;sLo[k]=hLo;sHi[k]=hHi;sPk[k]=pKey;sMg[k]=mgS;sEg[k]=egS;sPh[k]=phase;sMove[k]=0;
 hLo^=ZSL;hHi^=ZSH;if(epSq>=0){hLo^=ZEL[epSq];hHi^=ZEH[epSq];}
 epSq=-1;halfM++;stm^=1;sp=k+1;
}
function unmakeNull(){
 const k=--sp;stm^=1;castleR=sCas[k];epSq=sEp[k];halfM=sHalf[k];hLo=sLo[k];hHi=sHi[k];
}

// ---- SEE (static exchange evaluation) ----
const SEEG=new Int32Array(40),SEER=new Int32Array(80);
function lva(t,c){
 const o=c<<3;let s=c?t+15:t-15;
 if(!(s&136)&&bd[s]===(o|1))return s;
 s=c?t+17:t-17;if(!(s&136)&&bd[s]===(o|1))return s;
 for(let i=0;i<8;i++){s=t+ND[i];if(!(s&136)&&bd[s]===(o|2))return s;}
 let bs=-1,rs=-1,qs=-1;
 for(let i=0;i<4;i++){
  let d=BD[i];s=t+d;
  while(!(s&136)){const p=bd[s];if(p){if(p===(o|3)){if(bs<0)bs=s;}else if(p===(o|5)){if(qs<0)qs=s;}break;}s+=d;}
  d=RD[i];s=t+d;
  while(!(s&136)){const p=bd[s];if(p){if(p===(o|4)){if(rs<0)rs=s;}else if(p===(o|5)){if(qs<0)qs=s;}break;}s+=d;}
 }
 if(bs>=0)return bs;if(rs>=0)return rs;if(qs>=0)return qs;
 for(let i=0;i<8;i++){s=t+KD[i];if(!(s&136)&&bd[s]===(o|6))return s;}
 return -1;
}
function see(m){
 const f=m&255,t=(m>>8)&255,pr=(m>>16)&15,fp=bd[f],c=fp>>3;
 let a=fp&7;const g=SEEG;let d=0;
 g[0]=(m&FL_EP)?100:SEEV[bd[t]&7];
 if(pr){g[0]+=SEEV[pr]-100;a=pr;}
 const tp=bd[t];bd[f]=0;
 let epS=-1,epP=0;if(m&FL_EP){epS=t+(c?16:-16);epP=bd[epS];bd[epS]=0;}
 let rn=0,cur=c;
 for(;;){
  d++;g[d]=SEEV[a]-g[d-1];
  if(Math.max(-g[d-1],g[d])<0)break;
  cur^=1;const s=lva(t,cur);if(s<0)break;
  const pc=bd[s];a=pc&7;SEER[rn++]=s;SEER[rn++]=pc;bd[s]=0;
  if(d>=30)break;
 }
 for(let i=rn-2;i>=0;i-=2)bd[SEER[i]]=SEER[i+1];
 bd[f]=fp;bd[t]=tp;if(epS>=0)bd[epS]=epP;
 while(--d>0)g[d-1]=-Math.max(-g[d-1],g[d]);
 return g[0];
}

// ---- perft (verifikasi generator) ----
function perftInternal(depth,pl){
 if(depth===0)return 1;
 const n=genMoves(pl,0),L=MV[pl],c=stm;let total=0;
 for(let i=0;i<n;i++){
  const m=L[i];make(m);
  if(!attacked(kingSq[c],c^1))total+=depth===1?1:perftInternal(depth-1,pl+1);
  unmake();
 }
 return total;
}

// =====================================================================
//  API EKSTERNAL — kompatibel dengan format posisi/langkah versi lama
//  posisi: {board:[64 (a1..h8) berisi 'P','n',... atau null], side:'w'|'b',
//           castle:{K,Q,k,q}, ep:-1|indeks, half, full, hashLo, hashHi}
//  langkah: {from,to,promotion?:'Q'|'R'|'B'|'N'|..., castle?:'K'|'Q'|'k'|'q', ep?:true}
// =====================================================================
const toSq=i=>((i>>3)<<4)|(i&7),fromSq=s=>((s>>4)<<3)+(s&7);
const sq=(f,r)=>r*8+f,file=i=>i%8,rank=i=>Math.floor(i/8);
const enemy=c=>c==='w'?'b':'w';
const isWhite=p=>typeof p==='string'&&p===p.toUpperCase();
const colorOf=p=>p==null?null:(isWhite(p)?'w':'b');
const PCODE={P:1,N:2,B:3,R:4,Q:5,K:6,p:9,n:10,b:11,r:12,q:13,k:14};
const PROMO_CH=['','','N','B','R','Q'],PROMO_CODE={Q:5,R:4,B:3,N:2,q:5,r:4,b:3,n:2};

function loadPosition(p){
 clearBoard();
 for(let i=0;i<64;i++){const x=p.board[i];if(x)putPiece(PCODE[x],toSq(i));}
 stm=p.side==='b'?1:0;
 castleR=(p.castle.K?1:0)|(p.castle.Q?2:0)|(p.castle.k?4:0)|(p.castle.q?8:0);
 epSq=p.ep>=0?toSq(p.ep):-1;halfM=p.half|0;fullM=p.full|0||1;
 finishSetup();
}
function exportPosition(){
 const board=Array(64).fill(null);
 for(let s=0;s<120;s++){if(s&136){s+=7;continue;}const p=bd[s];if(p)board[fromSq(s)]=CHARS[p];}
 return {board,side:stm?'b':'w',castle:{K:!!(castleR&1),Q:!!(castleR&2),k:!!(castleR&4),q:!!(castleR&8)},ep:epSq>=0?fromSq(epSq):-1,half:halfM,full:fullM,hashLo:hLo>>>0,hashHi:hHi>>>0};
}
const clonePos=p=>({board:p.board.slice(),side:p.side,castle:{...p.castle},ep:p.ep,half:p.half,full:p.full,hashLo:p.hashLo,hashHi:p.hashHi});
function posHash(p){loadPosition(p);return [hLo>>>0,hHi>>>0];}
function recomputePositionHash(p){const h=posHash(p);p.hashLo=h[0];p.hashHi=h[1];return h;}

function initial(){
 return fromFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
}
function fromFEN(fen){
 if(typeof fen!=='string')throw new Error('FEN harus berupa teks.');
 const parts=fen.trim().split(/\s+/);
 if(parts.length<4||parts.length>6)throw new Error('FEN harus memiliki 4–6 field.');
 const [placement,side,rightsText,epText,halfText='0',fullText='1']=parts;
 const rows=placement.split('/'),board=Array(64).fill(null);
 if(rows.length!==8)throw new Error('FEN harus memiliki tepat 8 rank.');
 for(let row=0;row<8;row++){
  let f=0,prevDigit=false;
  for(const ch of rows[row]){
   if(/[1-8]/.test(ch)){if(prevDigit)throw new Error('FEN tidak boleh memiliki angka kosong berurutan dalam satu rank.');f+=Number(ch);prevDigit=true;}
   else{if(!/[prnbqkPRNBQK]/.test(ch)||f>=8)throw new Error('Karakter atau jumlah petak FEN tidak valid.');board[sq(f++,7-row)]=ch;prevDigit=false;}
   if(f>8)throw new Error('Rank FEN melebihi 8 petak.');
  }
  if(f!==8)throw new Error('Setiap rank FEN harus berjumlah tepat 8 petak.');
 }
 if(side!=='w'&&side!=='b')throw new Error('Warna side-to-move FEN harus w atau b.');
 if(board.filter(x=>x==='K').length!==1||board.filter(x=>x==='k').length!==1)throw new Error('FEN harus memiliki tepat satu raja untuk setiap warna.');
 if(rightsText!=='-'&&(!/^[KQkq]+$/.test(rightsText)||new Set(rightsText).size!==rightsText.length))throw new Error('Castling rights FEN tidak valid.');
 const rights=rightsText==='-'?'':rightsText;
 const castle={K:rights.includes('K'),Q:rights.includes('Q'),k:rights.includes('k'),q:rights.includes('q')};
 if((castle.K||castle.Q)&&(board[4]!=='K'||(castle.K&&board[7]!=='R')||(castle.Q&&board[0]!=='R')))throw new Error('Castling rights Putih tidak sesuai posisi raja/benteng.');
 if((castle.k||castle.q)&&(board[60]!=='k'||(castle.k&&board[63]!=='r')||(castle.q&&board[56]!=='r')))throw new Error('Castling rights Hitam tidak sesuai posisi raja/benteng.');
 let ep=-1;
 if(epText!=='-'){
  if(!/^[a-h][36]$/.test(epText))throw new Error('En-passant square FEN tidak valid.');
  const ef=epText.charCodeAt(0)-97,er=Number(epText[1])-1;
  if((side==='w'&&er!==5)||(side==='b'&&er!==2))throw new Error('Rank en-passant tidak sesuai side-to-move.');
  ep=sq(ef,er);
  const cs=ep+(side==='w'?-8:8),os=ep+(side==='w'?8:-8),ex=side==='w'?'p':'P';
  if(board[ep]!==null||board[cs]!==ex||board[os]!==null)throw new Error('En-passant square tidak sesuai hasil langkah pion ganda terakhir.');
 }
 const half=Number(halfText),full=Number(fullText);
 if(!Number.isInteger(half)||half<0||!Number.isInteger(full)||full<1)throw new Error('Halfmove/fullmove counter FEN tidak valid.');
 const p={board,side,castle,ep,half,full};
 recomputePositionHash(p);return p;
}
function toFEN(p){
 let s='';
 for(let r=7;r>=0;r--){let e=0;for(let f=0;f<8;f++){const x=p.board[sq(f,r)];if(!x)e++;else{if(e){s+=e;e=0;}s+=x;}}if(e)s+=e;if(r)s+='/';}
 const c=(p.castle.K?'K':'')+(p.castle.Q?'Q':'')+(p.castle.k?'k':'')+(p.castle.q?'q':'');
 return s+' '+p.side+' '+(c||'-')+' '+(p.ep>=0?'abcdefgh'[file(p.ep)]+(rank(p.ep)+1):'-')+' '+p.half+' '+p.full;
}

// ---- konversi langkah ----
function extMove(m){
 const f=m&255,t=(m>>8)&255,pr=(m>>16)&15,o={from:fromSq(f),to:fromSq(t)};
 if(pr)o.promotion=stm?PROMO_CH[pr].toLowerCase():PROMO_CH[pr];
 if(m&FL_CASTLE)o.castle=stm?(t>f?'k':'q'):(t>f?'K':'Q');
 if(m&FL_EP)o.ep=true;
 return o;
}
function intLegal(pl){
 const n=genMoves(pl,0),L=MV[pl],c=stm,out=[];
 for(let i=0;i<n;i++){const m=L[i];make(m);if(!attacked(kingSq[c],c^1))out.push(m);unmake();}
 return out;
}
function findInternal(ext){
 const from=toSq(ext.from),to=toSq(ext.to),pr=ext.promotion?PROMO_CODE[ext.promotion]:0;
 for(const m of intLegal(0))if((m&255)===from&&((m>>8)&255)===to&&((m>>16)&15)===pr)return m;
 return 0;
}
function legalMoves(p,onlyCaptures=false){
 loadPosition(p);const out=[];
 for(const m of intLegal(0)){if(onlyCaptures&&!(m&FL_CAP)&&!((m>>16)&15))continue;out.push(extMove(m));}
 return out;
}
function applyMove(p,ext){
 loadPosition(p);const m=findInternal(ext);
 if(!m)throw new Error('Langkah ilegal: '+moveKey(ext));
 make(m);const n=exportPosition();
 if(p.side==='b')n.full=p.full+1;else n.full=p.full;
 return n;
}
function inCheck(p){loadPosition(p);return inCheckNow();}
function isCapture(p,m){return !!p.board[m.to]||!!m.ep;}
const moveKey=m=>m?`${m.from},${m.to},${m.promotion||''},${m.castle||''}`:'';
const sqName=i=>'abcdefgh'[file(i)]+(rank(i)+1);
const moveToUci=m=>m?sqName(m.from)+sqName(m.to)+(m.promotion?m.promotion.toLowerCase():''):'';
function positionKey(p){
 const rights=(p.castle.K?'K':'')+(p.castle.Q?'Q':'')+(p.castle.k?'k':'')+(p.castle.q?'q':'');
 let ep=-1;
 if(p.ep>=0){loadPosition(p);for(const m of intLegal(0))if(m&FL_EP){ep=p.ep;break;}}
 return p.board.map(x=>x||'.').join('')+' '+p.side+' '+(rights||'-')+' '+ep;
}
// kunci posisi (teks) -> hash internal, dipakai untuk riwayat pengulangan
function keyToHash(key){
 const parts=String(key).split(' ');let lo=0,hi=0;const b=parts[0]||'';
 for(let i=0;i<64&&i<b.length;i++){const c=PCODE[b[i]];if(c){const idx=(c<<7)|toSq(i);lo^=ZL[idx];hi^=ZH[idx];}}
 if(parts[1]==='b'){lo^=ZSL;hi^=ZSH;}
 const r=parts[2]||'-';let mask=0;
 if(r.includes('K'))mask|=1;if(r.includes('Q'))mask|=2;if(r.includes('k'))mask|=4;if(r.includes('q'))mask|=8;
 lo^=ZCL[mask];hi^=ZCH[mask];
 const ep=Number(parts[3]);if(ep>=0){const e=toSq(ep);lo^=ZEL[e];hi^=ZEH[e];}
 return [lo|0,hi|0];
}
function insufficientMaterial(p){
 const minors=[];
 for(let i=0;i<64;i++){
  const x=p.board[i];if(!x||x.toLowerCase()==='k')continue;
  const t=x.toLowerCase();if(t==='p'||t==='r'||t==='q')return false;
  minors.push({t,c:colorOf(x),sqc:(file(i)+rank(i))%2});
 }
 if(minors.length<=1)return true;
 if(minors.every(m=>m.t==='b')&&minors.every(m=>m.sqc===minors[0].sqc))return true;
 return false;
}
function perft(p,depth){loadPosition(p);return perftInternal(depth,0);}

// =====================================================================
//  EVALUASI — tapered MG/EG, cache struktur pawn, mobilitas, keamanan raja
// =====================================================================
const KZ=new Uint8Array(2*128*128);   // zona raja: KZ[(warnaRaja<<14)|(petakRaja<<7)|petak]
(function(){
 for(let k=0;k<2;k++)for(let ks=0;ks<128;ks++){
  if(ks&136)continue;
  for(let t=0;t<128;t++){
   if(t&136)continue;
   const df=Math.abs((t&7)-(ks&7)),dr=((t>>4)-(ks>>4))*(k?-1:1);
   if(df<=1&&dr>=-1&&dr<=2)KZ[(k<<14)|(ks<<7)|t]=1;
  }
 }
})();
const DIST=new Uint8Array(128*128);
(function(){for(let a=0;a<128;a++){if(a&136)continue;for(let b=0;b<128;b++){if(b&136)continue;DIST[(a<<7)|b]=Math.max(Math.abs((a&7)-(b&7)),Math.abs((a>>4)-(b>>4)));}}})();

const PASS_MG=[0,2,5,12,28,55,95,0],PASS_EG=[0,6,14,30,58,102,160,0];
const CONN_MG=[0,0,4,6,10,17,28,0];
const MOB_BASE=[0,0,4,5,6,10,0],MOB_MG=[0,0,4,4,2,1,0],MOB_EG=[0,0,4,5,4,2,0];
const ATT_W=[0,0,2,2,3,5,0];
const THR_MG=[0,0,28,28,42,52,0],THR_EG=[0,0,22,22,34,38,0];
const SHIELD=[0,12,7,2,0,0,0,0,0],STORM=[0,36,30,22,12,5,0,0,0];

// cache pawn
const PK_BITS=14,PK_SIZE=1<<PK_BITS,PK_MASK=PK_SIZE-1;
const pkKey=new Int32Array(PK_SIZE),pkMg=new Int16Array(PK_SIZE),pkEg=new Int16Array(PK_SIZE),pkOk=new Uint8Array(PK_SIZE);
const pkFmin=new Int8Array(PK_SIZE*20),pkFmax=new Int8Array(PK_SIZE*20),pkPass=new Int8Array(PK_SIZE*16),pkPn=new Uint8Array(PK_SIZE*2),pkSqc=new Uint8Array(PK_SIZE*4);
const tFmin=new Int8Array(20),tFmax=new Int8Array(20),tFc=new Int8Array(20);
const PWL=new Int16Array(16),EU=new Int32Array(2),EUA=new Int32Array(2),EBC=new Int32Array(2);
let pkIdx=0,evalPawnHits=0,evalPawnMiss=0;

function buildPawnData(idx){
 tFmin.fill(8);tFmax.fill(-1);tFc.fill(0);
 const sqc=[0,0,0,0];let n0=0,n1=0;
 for(let s=0;s<120;s++){
  if(s&136){s+=7;continue;}
  const p=bd[s];if(p!==1&&p!==9)continue;
  const c=p>>3,f=(s&7)+1,r=s>>4,o=c*10+f;
  if(r<tFmin[o])tFmin[o]=r;if(r>tFmax[o])tFmax[o]=r;tFc[o]++;
  sqc[c*2+((((s&7)+r)&1))]++;
  if(c)PWL[8+n1++]=s;else PWL[n0++]=s;
 }
 let mg=0,eg=0;const pas=idx*16;let pn0=0,pn1=0;
 for(let c=0;c<2;c++){
  const sg=c?-1:1,own=c?9:1,n=c?n1:n0,off=c?8:0,eo=(c^1)*10,oo=c*10,o=c?-16:16;
  for(let i=0;i<n;i++){
   const s=PWL[off+i],f=(s&7)+1,r=s>>4,rr=c?7-r:r;
   const hasAdj=tFc[oo+f-1]>0||tFc[oo+f+1]>0;
   let pm=0,pe=0;
   // passed?
   let passed=true;
   if(c){for(let a=f-1;a<=f+1;a++)if(tFmin[eo+a]<r){passed=false;break;}}
   else{for(let a=f-1;a<=f+1;a++)if(tFmax[eo+a]>r){passed=false;break;}}
   if(passed){if(c)pkPass[pas+8+pn1++]=s;else pkPass[pas+pn0++]=s;}
   if(!hasAdj){pm-=11;pe-=14;if(tFc[eo+f]===0){pm-=5;pe-=5;}}
   else{
    const sup=bd[s-o+1]===own||bd[s-o-1]===own,ph=bd[s+1]===own||bd[s-1]===own;
    if(sup||ph){const b=CONN_MG[rr]*(ph?1:0.7);pm+=b;pe+=b*1.2;}
    if(!passed){
     // backward: tak ada pawn kawan di samping/belakang dan petak depan dikuasai pawn lawan
     const adjMin=Math.min(tFmin[oo+f-1],tFmin[oo+f+1]),adjMax=Math.max(tFmax[oo+f-1],tFmax[oo+f+1]);
     const noSupport=c?(adjMax<r):(adjMin>r);
     const stop=s+o,att=c?(bd[stop-15]===1||bd[stop-17]===1):(bd[stop+15]===9||bd[stop+17]===9);
     if(noSupport&&att&&!sup){pm-=8;pe-=10;if(tFc[eo+f]===0){pm-=4;}}
    }
   }
   mg+=sg*pm;eg+=sg*pe;
  }
  // pawn berlipat
  for(let f=1;f<=8;f++){const k=tFc[oo+f];if(k>1){mg-=sg*10*(k-1);eg-=sg*22*(k-1);}}
 }
 pkPn[idx*2]=pn0;pkPn[idx*2+1]=pn1;
 for(let i=0;i<20;i++){pkFmin[idx*20+i]=tFmin[i];pkFmax[idx*20+i]=tFmax[i];}
 for(let i=0;i<4;i++)pkSqc[idx*4+i]=sqc[i];
 pkMg[idx]=Math.round(mg*STYLE.pawnW);pkEg[idx]=Math.round(eg*STYLE.pawnW);pkKey[idx]=pKey;pkOk[idx]=1;
}
function pawnLookup(){
 const idx=((pKey^(pKey>>>PK_BITS))&PK_MASK);
 if(!(pkOk[idx]&&pkKey[idx]===pKey)){evalPawnMiss++;buildPawnData(idx);}else evalPawnHits++;
 pkIdx=idx;return idx;
}

const KXK_PUSH=[100,70,40,10,10,40,70,100];
function centerDist(s){const f=s&7,r=s>>4;return Math.min(f,7-f)+Math.min(r,7-r);}
function evalKXK(strong){
 const sk=kingSq[strong],wk=kingSq[strong^1],o=strong<<3;
 let v=0;
 for(let t=1;t<=5;t++)v+=pcnt[o|t]*MAT_EG[t];
 v+=(3-centerDist(wk))*14+(7-DIST[(sk<<7)|wk])*6;
 // KBN vs K: dorong ke sudut sesuai warna gajah
 if(pcnt[o|2]===1&&pcnt[o|3]===1&&!pcnt[o|1]&&!pcnt[o|4]&&!pcnt[o|5]){
  let bsq=0;for(let s=0;s<120;s++){if(s&136){s+=7;continue;}if(bd[s]===(o|3)){bsq=(s&7)+(s>>4);break;}}
  const light=bsq&1,wf=wk&7,wr=wk>>4;
  const d1=light?Math.min(wf+(7-wr),(7-wf)+wr):Math.min(wf+wr,(7-wf)+(7-wr));
  v+=(7-d1)*20;
 }
 return strong?-v:v;
}

function evalFull(lo,hi){
 const wp=pcnt[1],bp=pcnt[9];
 // ---- pengetahuan materi ----
 if(!wp&&!bp){
  const wn=npm[0],bn=npm[1];
  if(wn<=330&&bn<=330)return 0;
  if(bn===0&&wn>0){if(pcnt[2]===2&&wn===640)return 0;return stm?-evalKXK(0):evalKXK(0);}
  if(wn===0&&bn>0){if(pcnt[10]===2&&bn===640)return 0;return stm?-evalKXK(1):evalKXK(1);}
 }
 let mg=mgS,eg=egS;
 const idx=pawnLookup(),fb=idx*20,pb=idx*16;
 mg+=pkMg[idx];eg+=pkEg[idx];
 if(lo!==-INF){ // lazy-eval tahap 2: materi+PST+pion sudah jauh di luar jendela => lewati mobilitas/ancaman/keamanan raja
  let p0=phase;if(p0>24)p0=24;if(p0<0)p0=0;
  const v1=((mg*p0+eg*(24-p0))/24)|0,s1=(stm?-v1:v1)+STYLE.tempo,M=lazyMarg;
  if(s1+M<=lo||s1-M>=hi){evLazy=true;return s1;}
 }
 EU[0]=EU[1]=0;EUA[0]=EUA[1]=0;EBC[0]=EBC[1]=0;const u=EU,ua=EUA,bishC=EBC,kw=kingSq[0],kb=kingSq[1];
 const kwz=(0<<14)|(kw<<7),kbz=(1<<14)|(kb<<7);
 const mobW=STYLE.mobW,thrW=STYLE.threatW;
 for(let s=0;s<120;s++){
  if(s&136){s+=7;continue;}
  const p=bd[s];if(!p)continue;
  const t=p&7;if(t===1||t===6)continue;
  const c=p>>3,sg=c?-1:1,ec=c^1,kz=ec?kbz:kwz,f=s&7,r=s>>4,rr=c?7-r:r;
  let cnt=0,att=0,sqa=0,thm=0,the=0;
  if(t===2){
   for(let i=0;i<8;i++){
    const to=s+ND[i];if(to&136)continue;const q=bd[to];
    if(q&&(q>>3)===c)continue;
    if(q){const qt=q&7;if(qt===4){thm+=16;the+=12;}else if(qt===5){thm+=22;the+=16;}}
    // petak diserang pawn lawan tidak dihitung
    if(c?(to>16&&(bd[to-15]===1||bd[to-17]===1)):(bd[to+15]===9||bd[to+17]===9)){if(KZ[kz|to])sqa++;continue;}
    cnt++;if(KZ[kz|to])sqa++;
   }
   // outpost
   if(rr>=3&&rr<=5){
    const own=c?9:1,sup=c?(bd[s+15]===own||bd[s+17]===own):(bd[s-15]===own||bd[s-17]===own);
    if(sup){
     const eo=ec*10,fa=f+1;
     const safe=c?(tFmin_get(fb,0,fa-1)>=r&&tFmin_get(fb,0,fa+1)>=r):(tFmax_get(fb,1,fa-1)<=r&&tFmax_get(fb,1,fa+1)<=r);
     if(safe){mg+=sg*(14+(f>=2&&f<=5?4:0));eg+=sg*8;}
    }
   }
  }else if(t===3){
   bishC[c]|=1<<((f+r)&1);
   for(let i=0;i<4;i++){
    const d=BD[i];let to=s+d;
    while(!(to&136)){
     const q=bd[to];
     if(q&&(q>>3)===c)break;
     if(q){const qt=q&7;if(qt===4){thm+=16;the+=12;}else if(qt===5){thm+=22;the+=16;}}
     const pawnAtt=c?(to>16&&(bd[to-15]===1||bd[to-17]===1)):(bd[to+15]===9||bd[to+17]===9);
     if(!pawnAtt)cnt++;
     if(KZ[kz|to])sqa++;
     if(q)break;to+=d;
    }
   }
   const n=pkSqc[idx*4+c*2+((f+r)&1)];
   if(n>3){const pen=(n-3)*3;mg-=sg*pen;eg-=sg*pen*1.3;}
  }else if(t===4){
   for(let i=0;i<4;i++){
    const d=RD[i];let to=s+d;
    while(!(to&136)){
     const q=bd[to];
     if(q&&(q>>3)===c)break;
     if(q&&(q&7)===5){thm+=20;the+=14;}
     cnt++;if(KZ[kz|to])sqa++;
     if(q)break;to+=d;
    }
   }
   const ownHas=pkFmax[fb+c*10+f+1]>=0,enHas=pkFmax[fb+ec*10+f+1]>=0;
   if(!ownHas){if(!enHas){mg+=sg*26;eg+=sg*12;}else{mg+=sg*13;eg+=sg*8;}
    const dk=f-(kingSq[ec]&7);if(dk>=-1&&dk<=1)mg+=sg*(enHas?8:14);}
   if(rr===6){if(((c?kw:kb)>>4)===(c?0:7)){mg+=sg*14;eg+=sg*26;}else{mg+=sg*5;eg+=sg*10;}}
  }else{
   for(let i=0;i<8;i++){
    const d=KD[i];let to=s+d;
    while(!(to&136)){
     const q=bd[to];
     if(q&&(q>>3)===c)break;
     cnt++;if(KZ[kz|to])sqa++;
     if(q)break;to+=d;
    }
   }
  }
  const m=(cnt-MOB_BASE[t])*mobW;
  mg+=sg*m*MOB_MG[t];eg+=sg*m*MOB_EG[t];
  if(thm){mg+=sg*thm*thrW;eg+=sg*the*thrW;}
  if(sqa){u[ec]+=ATT_W[t]+(sqa>1?1:0);ua[ec]++;}
  // ancaman pawn lawan terhadap bidak ini
  if(c?(s>16&&(bd[s-15]===1||bd[s-17]===1)):(bd[s+15]===9||bd[s+17]===9)){mg-=sg*THR_MG[t]*thrW;eg-=sg*THR_EG[t]*thrW;}
 }
 if(pcnt[3]>=2){mg+=28;eg+=45;}
 if(pcnt[11]>=2){mg-=28;eg-=45;}
 // ---- keamanan raja ----
 for(let c=0;c<2;c++){
  const ks=kingSq[c],kf=ks&7,kr=ks>>4,sg=c?-1:1,ec=c^1,krel=c?7-kr:kr;
  let sh=0;
  if(krel<=2){
   for(let fa=Math.max(0,kf-1);fa<=Math.min(7,kf+1);fa++){
    const f1=fa+1;let rp,dist;
    if(c===0){rp=pkFmin[fb+f1];dist=rp<8&&rp>kr?rp-kr:9;}
    else{rp=pkFmax[fb+10+f1];dist=rp>=0&&rp<kr?kr-rp:9;}
    if(dist<=3)sh+=SHIELD[dist];
    else sh-=pkFmax[fb+ec*10+f1]>=0?18:26;
    // badai pawn lawan
    let de;
    if(c===0){const e=pkFmin[fb+10+f1];de=e<8&&e>kr?e-kr:9;}
    else{const e=pkFmax[fb+f1];de=e>=0&&e<kr?kr-e:9;}
    if(de<=5)sh-=STORM[de]*(dist>3?1.4:1)*STYLE.stormW;
   }
  }
  mg+=sg*sh*STYLE.shieldW;
  // bahaya serangan
  const un=u[c];
  if(un>0){
   const hasQ=pcnt[(ec<<3)|5]>0;
   if(ua[c]>=2||hasQ&&ua[c]>=1){
    const danger=Math.min(520,un*un*0.42*STYLE.kingAttackW*(hasQ?1:0.55));
    mg-=sg*danger;eg-=sg*danger*0.2;
   }
  }
 }
 // ---- bidak lewat ----
 for(let c=0;c<2;c++){
  const sg=c?-1:1,ec=c^1,n=pkPn[idx*2+c],base=pb+c*8,ek=kingSq[ec],ok=kingSq[c],o=c?-16:16;
  for(let i=0;i<n;i++){
   const s=pkPass[base+i],r=s>>4,rr=c?7-r:r,f=s&7;
   let bm=PASS_MG[rr]*STYLE.passW,be=PASS_EG[rr]*STYLE.passW;
   const stop=s+o,q=bd[stop];
   if(q){if((q>>3)===ec){bm*=0.55;be*=0.6;}else{bm*=0.85;be*=0.85;}}
   else if(rr>=3&&!attacked(stop,ec)){be+=PASS_EG[rr]*0.12;}
   if(rr>=2){
    const w=rr-1;
    be+=(DIST[(ek<<7)|stop]*5-DIST[(ok<<7)|stop]*3)*w*0.6;
   }
   if(npm[ec]===0){
    // aturan kotak: raja lawan tak bisa mengejar
    const prom=(c?0:7)*16+f,steps=7-rr-(rr===1?1:0),dk=DIST[(ek<<7)|prom]-(stm===ec?1:0);
    if(dk>steps)be+=520+rr*20;
   }
   mg+=sg*bm;eg+=sg*be;
  }
 }
 // ---- skala endgame ----
 let ph=phase;if(ph>24)ph=24;if(ph<0)ph=0;
 let v=(mg*ph+eg*(24-ph))/24;
 let scale=64;
 if(!wp||!bp){
  // sisi tanpa pawn yang unggul sulit menang
  const strongW=v>0,sn=strongW?npm[0]:npm[1],wn2=strongW?npm[1]:npm[0],sp_=strongW?wp:bp;
  if(!sp_&&sn-wn2<=340)scale=10;
  else if(!sp_&&sn-wn2<=500)scale=32;
 }
 if(wp+bp>0&&pcnt[3]===1&&pcnt[11]===1&&pcnt[2]+pcnt[10]+pcnt[4]+pcnt[12]+pcnt[5]+pcnt[13]===0&&bishC[0]!==bishC[1])scale=Math.min(scale,34);
 v=v*scale/64;
 v=v|0;
 return (stm?-v:v)+STYLE.tempo;
}
// ---- cache evaluasi per posisi (256K entri) + lazy-eval di node biasa ----
const EC_BITS=18,EC_MASK=(1<<EC_BITS)-1,ecKey=new Int32Array(1<<EC_BITS),ecVal=new Int16Array(1<<EC_BITS).fill(-32500);
let evLazy=false,lazyMarg=250,ecHits=0,ecProbes=0;
function ecClear(){ecVal.fill(-32500);ecKey.fill(0);}
function evalCached(lo,hi){
 evLazy=false;
 if(!STYLE.evalCache)return evalFull(lo,hi);
 const i=hHi&EC_MASK;ecProbes++;
 if(ecKey[i]===hLo&&ecVal[i]!==-32500){ecHits++;return ecVal[i];}
 const v=evalFull(lo,hi);
 if(!evLazy){ecKey[i]=hLo;ecVal[i]=v;}
 return v;
}
function evaluate(){lazyMarg=STYLE.lazyM;return evalCached(-INF,INF);}
function evaluateW(lo,hi,M){lazyMarg=M;return evalCached(lo,hi);}
function tFmin_get(fb,c,f){return pkFmin[fb+c*10+f];}
function tFmax_get(fb,c,f){return pkFmax[fb+c*10+f];}
// evaluasi cepat (material + PST inkremental) untuk lazy-eval
function evalQuick(){
 let ph=phase;if(ph>24)ph=24;if(ph<0)ph=0;
 const v=((mgS*ph+egS*(24-ph))/24)|0;
 return stm?-v:v;
}

// =====================================================================
//  PENCARIAN — iterative deepening, aspiration, PVS, TT, null-move,
//  RFP/futility/razoring, LMP, LMR, SEE, quiescence, manajemen waktu
// =====================================================================
const TT_BITS=21,TT_SIZE=1<<TT_BITS;
const tChk=new Int32Array(TT_SIZE),tMove=new Int32Array(TT_SIZE),tScore=new Int16Array(TT_SIZE),tDepth=new Int8Array(TT_SIZE),tFlag=new Uint8Array(TT_SIZE),tEv=new Int16Array(TT_SIZE);
const F_LOWER=1,F_UPPER=2,F_EXACT=3;
let ttAge=0;
function ttProbe(){
 const b=hHi&(TT_SIZE-2);
 if(tFlag[b]&&tChk[b]===hLo)return b;
 if(tFlag[b+1]&&tChk[b+1]===hLo)return b+1;
 return -1;
}
function ttStore(depth,score,flag,move,ply,ev){
 if(stopFlag)return;
 if(ev===undefined)ev=NOEVAL;
 if(score>MATE-MAX_PLY)score+=ply;else if(score<-MATE+MAX_PLY)score-=ply;
 const b=hHi&(TT_SIZE-2);let i=-1,same=false;
 if(tFlag[b]&&tChk[b]===hLo)i=b;else if(tFlag[b+1]&&tChk[b+1]===hLo)i=b+1;
 if(i<0){
  // pilih slot dengan nilai terendah (kedalaman - umur)
  const v0=tFlag[b]?tDepth[b]-8*(((ttAge-(tFlag[b]>>2))&63)):-999,v1=tFlag[b+1]?tDepth[b+1]-8*(((ttAge-(tFlag[b+1]>>2))&63)):-999;
  i=v0<=v1?b:b+1;
 }else{
  same=true;
  if(!move)move=tMove[i];
  if(flag!==F_EXACT&&tDepth[i]>depth+2&&((ttAge-(tFlag[i]>>2))&63)===0&&tChk[i]===hLo){ // jangan timpa entri lebih dalam dengan batas
   if(tMove[i]===0&&move)tMove[i]=move;
   if(ev!==NOEVAL)tEv[i]=ev;
   return;
  }
 }
 tEv[i]=(ev!==NOEVAL)?ev:(same?tEv[i]:NOEVAL);
 tChk[i]=hLo;tMove[i]=move;tScore[i]=score;tDepth[i]=depth;tFlag[i]=flag|(ttAge<<2);
}
const fromTT=(s,ply)=>s>MATE-MAX_PLY?s-ply:s<-MATE+MAX_PLY?s+ply:s;
function ttClear(){tFlag.fill(0);tMove.fill(0);ttAge=0;}

// ---- tabel heuristik ----
const kil1=new Int32Array(MAX_PLY+8),kil2=new Int32Array(MAX_PLY+8);
const histT=new Int32Array(2*16384),cmv=new Int32Array(2048);
const cH1=new Int16Array(2048*2048),cH2=new Int16Array(2048*2048); // continuation history (1 & 2 ply)
const NOEVAL=-32500,evalStack=new Int16Array(MAX_PLY+8),curMv=new Int32Array(MAX_PLY+8),curPc=new Int32Array(MAX_PLY+8);
const QT=[];for(let i=0;i<MAX_PLY+8;i++)QT.push(new Int32Array(64));
const LMR=new Int8Array(64*64);
for(let d=1;d<64;d++)for(let m=1;m<64;m++)LMR[(d<<6)|m]=Math.floor(0.7+Math.log(d)*Math.log(m)/STYLE.lmrDiv);
const LMP_IMP=[0,5,8,13,20,29,40,53,68],LMP_NOT=[0,3,5,8,12,17,23,30,38];
if(STYLE.lmpScale!==1)for(let i=1;i<LMP_IMP.length;i++){LMP_IMP[i]=Math.round(LMP_IMP[i]*STYLE.lmpScale);LMP_NOT[i]=Math.round(LMP_NOT[i]*STYLE.lmpScale);}

let nodes=0,stopFlag=false,tEnd=0,nodeLimit=0,rootSide=0,selDepth=0,rootBest=0,rootBestScore=0,ttHits=0;
let rootMoves=[],rootScores=[];
function checkTime(){
 if(Date.now()>=tEnd||(nodeLimit&&nodes>=nodeLimit))stopFlag=true;
}
const drawScore=ply=>(ply&1)?STYLE.contempt:-STYLE.contempt;
function isRep(){
 const lim=sp-halfM;
 for(let i=sp-2;i>=0&&i>=lim;i-=2)if(sLo[i]===hLo&&sHi[i]===hHi)return true;
 return false;
}
const matDrawn=()=>!pcnt[1]&&!pcnt[9]&&npm[0]<=330&&npm[1]<=330;
function hasLegal(pl){
 const n=genMoves(pl,0),L=MV[pl],c=stm;
 for(let i=0;i<n;i++){make(L[i]);const ok=!attacked(kingSq[c],c^1);unmake();if(ok)return true;}
 return false;
}

// ---- urutan langkah ----
function scoreMoves(pl,n,ttm){
 const L=MV[pl],S=SC[pl],k1=kil1[pl],k2=kil2[pl],hb=stm<<14,c1=contKey(pl,1)*2048,c2=contKey(pl,2)*2048,u1=c1>=0,u2=c2>=0;
 const pm=pl>0?curMv[pl-1]:0,cm=pm?cmv[curPc[pl-1]*128+((pm>>8)&255)]:0;
 for(let i=0;i<n;i++){
  const m=L[i];let s;
  if(m===ttm)s=100000000;
  else if(m&(FL_CAP|PROMO_MASK)){
   const pr=(m>>16)&15,f=m&255,t=(m>>8)&255,a=bd[f]&7,v=(m&FL_EP)?1:(bd[t]&7);
   if(pr&&pr!==5)s=-3000000+pr;
   else{
    s=SEEV[v]*16-a+(pr?9000:0);
    if(SEEV[v]<SEEV[a]&&!pr)s+=(see(m)>=0?20000000:-2000000);else s+=20000000;
   }
  }else if(m===k1)s=15000000;
  else if(m===k2)s=14000000;
  else if(m===cm)s=13000000;
  else{
   s=histT[hb|(m&255)<<7|((m>>8)&255)];
   {const ck=(bd[m&255]<<7)|((m>>8)&255);if(u1)s+=cH1[c1+ck];if(u2)s+=cH2[c2+ck];}
   if(STYLE.kzOrd){const f=m&255,t=(m>>8)&255,a=bd[f]&7;
    if(a>=2&&a<=5){const k=kingSq[stm^1];if(Math.abs((t&7)-(k&7))<=2&&Math.abs((t>>4)-(k>>4))<=2)s+=STYLE.kzOrd;}}
  }
  S[i]=s;
 }
}
function pickMove(pl,i,n){
 const L=MV[pl],S=SC[pl];let bj=i,bs=S[i];
 for(let j=i+1;j<n;j++)if(S[j]>bs){bs=S[j];bj=j;}
 const m=L[bj];
 if(bj!==i){L[bj]=L[i];L[i]=m;S[bj]=S[i];S[i]=bs;}
 return m;
}
function histBonus(idx,b){
 const h=histT[idx];histT[idx]=h+b-((h*Math.abs(b))>>14);
}
function chBonus(a,i,b){const h=a[i];a[i]=h+b-((h*Math.abs(b))>>14);}
// kunci lanjutan langkah sebelumnya (bidak<<7|petak tujuan); -1 jika tak ada
function contKey(ply,back){const q=ply-back;if(q<0)return -1;const m=curMv[q];return m?((curPc[q]<<7)|((m>>8)&255)):-1;}
function quietHist(c,m,p1,p2,b){
 const f=m&255,t=(m>>8)&255;histBonus((c<<14)|(f<<7)|t,b);
 const key=(bd[f]<<7)|t;
 if(p1>=0)chBonus(cH1,p1*2048+key,b);if(p2>=0)chBonus(cH2,p2*2048+key,b);
}

// ---- quiescence ----
// saringan murah: langkah tenang yang mustahil memberi skak (langsung/tersingkap) dilewati tanpa make/unmake
function mayCheck(m,ks){
 const f=m&255,t=(m>>8)&255;
 if(m&FL_CASTLE)return true;
 const fx=(f&7)-(ks&7),fy=(f>>4)-(ks>>4);
 if(fx===0||fy===0||fx===fy||fx===-fy)return true; // bisa membuka garis (skak tersingkap)
 const tx=(t&7)-(ks&7),ty=(t>>4)-(ks>>4),ax=tx<0?-tx:tx,ay=ty<0?-ty:ty;
 switch(bd[f]&7){
  case 2:return (ax===1&&ay===2)||(ax===2&&ay===1);
  case 1:return ax===1&&ty===(stm?1:-1);
  case 3:return ax===ay;
  case 4:return tx===0||ty===0;
  case 5:return tx===0||ty===0||ax===ay;
 }
 return false;
}
function filterQ(ply,n,ks){
 const L=MV[ply];let k=0;
 for(let i=0;i<n;i++){const m=L[i];if((m&(FL_CAP|PROMO_MASK))||mayCheck(m,ks))L[k++]=m;}
 return k;
}
function qsearch(alpha,beta,ply,qd){
 const hint=chkHint;chkHint=-1;
 nodes++;
 if((nodes&2047)===0)checkTime();
 if(stopFlag)return 0;
 if(ply>selDepth)selDepth=ply;
 if(ply>=MAX_PLY-1)return evaluate();
 if(halfM>=100||matDrawn())return drawScore(ply);
 const inChk=hint>=0?hint===1:attacked(kingSq[stm],stm^1),pv=beta-alpha>1;
 let stand=-INF,best,ttm=0,qev=NOEVAL;const alpha0=alpha;
 const tti=ttProbe();
 if(tti>=0){
  ttm=tMove[tti];qev=tEv[tti];
  if(!pv){
   const s=fromTT(tScore[tti],ply),fl=tFlag[tti]&3;
   if(fl===F_EXACT||(fl===F_LOWER&&s>=beta)||(fl===F_UPPER&&s<=alpha))return s;
  }
 }
 if(!inChk){
  if(qev!==NOEVAL)stand=qev;
  else{
   const q=evalQuick();
   if(q-STYLE.lazyMargin>=beta&&!pv)return q;
   if(q+STYLE.lazyMargin<=alpha)stand=q;else{stand=pv||!STYLE.lazyEval?evaluate():evaluateW(alpha,beta,STYLE.qLazyM);if(!evLazy||pv||!STYLE.lazyEval)qev=stand;}
  }
  if(stand>=beta)return stand;
  if(stand>alpha)alpha=stand;
  best=stand;
 }else best=-MATE+ply;
 const allQuiet=inChk||qd<STYLE.qsChecks;
 let n=genMoves(ply,allQuiet?0:1);
 if(STYLE.qFilter&&allQuiet&&!inChk)n=filterQ(ply,n,kingSq[stm^1]);
 const L=MV[ply],S=SC[ply];
 for(let i=0;i<n;i++){
  const m=L[i];let s=0;
  if(m&(FL_CAP|PROMO_MASK)){
   const f=m&255,t=(m>>8)&255,pr=(m>>16)&15,a=bd[f]&7,v=(m&FL_EP)?1:(bd[t]&7);
   s=SEEV[v]*16-a+(pr?9000:0)+1000000;
   if(m===ttm)s+=50000000;
  }else if(m===ttm)s=50000000;
  S[i]=s;
 }
 let legal=0,bm=0,pn=-1;
 for(let i=0;i<n;i++){
  const m=pickMove(ply,i,n),f=m&255,t=(m>>8)&255,isNoisy=(m&(FL_CAP|PROMO_MASK))!==0;
  if(!isNoisy&&!inChk&&!mayCheck(m,kingSq[stm^1]))continue;
  if(!inChk){
   if(isNoisy){
    const pr=(m>>16)&15,v=(m&FL_EP)?1:(bd[t]&7);
    if(!pr&&stand+SEEV[v]+STYLE.deltaM<=alpha)continue;           // delta pruning
    if(SEEV[v]<SEEV[bd[f]&7]&&see(m)<0)continue;          // SEE negatif
   }
  }
  const c=stm;
  let skipL=false;
  if(STYLE.legalSkip&&!inChk&&(bd[f]&7)!==6&&!(m&FL_EP)){if(pn<0)pn=calcPins(ply,c);skipL=!isPinned(ply,pn,f);}
  make(m);
  if(!skipL&&attacked(kingSq[c],c^1)){unmake();continue;}
  legal++;
  if(!isNoisy&&!inChk){
   // langkah tenang hanya jika memberi skak
   if(!attacked(kingSq[stm],stm^1)){unmake();continue;}
  }
  curMv[ply]=m;curPc[ply]=bd[t];
  chkHint=(!isNoisy&&!inChk)?1:-1;
  const v=-qsearch(-beta,-alpha,ply+1,qd+1);
  unmake();
  if(stopFlag)return 0;
  if(v>best){best=v;bm=m;if(v>alpha){alpha=v;if(v>=beta)break;}}
 }
 if(inChk&&legal===0)return -MATE+ply;
 ttStore(0,best,best>=beta?F_LOWER:(best>alpha0?F_EXACT:F_UPPER),bm,ply,qev);
 return best;
}

// ---- pencarian utama ----
function search(depth,alpha,beta,ply,nullOk,excl){
 const hint=chkHint;chkHint=-1;
 const ex=excl|0;
 nodes++;
 if((nodes&1023)===0)checkTime();
 if(stopFlag)return 0;
 if(ply>selDepth)selDepth=ply;
 if(ply>=MAX_PLY-1)return evaluate();
 const pv=beta-alpha>1,inChk=hint>=0?hint===1:attacked(kingSq[stm],stm^1);
 if(halfM>=100){
  if(!inChk||hasLegal(ply))return drawScore(ply);
  return -MATE+ply;
 }
 if(matDrawn())return 0;
 if(isRep())return drawScore(ply);
 alpha=Math.max(alpha,-MATE+ply);beta=Math.min(beta,MATE-ply-1);
 if(alpha>=beta)return alpha;
 if(inChk&&ply<MAX_PLY-12)depth++;
 if(depth<=0){chkHint=inChk?1:0;return qsearch(alpha,beta,ply,0);}
 // ---- TT ----
 let ttm=0,tts=0,ttd=-1,ttf=0;
 const tti=ttProbe();
 if(tti>=0){
  ttm=tMove[tti];ttd=tDepth[tti];ttf=tFlag[tti]&3;tts=fromTT(tScore[tti],ply);
  if(!pv&&ttd>=depth&&!ex){
   if(ttf===F_EXACT||(ttf===F_LOWER&&tts>=beta)||(ttf===F_UPPER&&tts<=alpha)){ttHits++;return tts;}
  }
 }
 let se=-INF,improving=false,seLazy=false;
 if(!inChk){
  if(tti>=0&&tEv[tti]!==NOEVAL){se=tEv[tti];seLazy=false;}else{se=pv||!STYLE.lazyEval?evaluate():evaluateW(alpha,beta,STYLE.lazyM);seLazy=!pv&&STYLE.lazyEval&&evLazy;}
  evalStack[ply]=se;
  improving=ply>=2&&evalStack[ply-2]>NOEVAL&&se>evalStack[ply-2];
  let ev=se;
  if(tti>=0&&((ttf===F_EXACT)||(ttf===F_LOWER&&tts>se)||(ttf===F_UPPER&&tts<se)))ev=tts;
  if(!pv){
   if(depth<=3&&ev+190+STYLE.razAdd+130*(depth-1)<alpha&&alpha<MATE-200&&ev<MATE-200){
    const v=qsearch(alpha,beta,ply,0);if(v<=alpha)return v;
   }
   if(depth<=7&&ev-(STYLE.rfpM-(improving?20:0))*depth>=beta&&beta>-MATE+200&&ev<MATE-200)return ev;
   if(nullOk&&!ex&&depth>=3&&ev>=beta&&npm[stm]>0&&beta>-MATE+200&&(ply===0||curMv[ply-1]!==0)){
    const R=3+(depth/4|0)+Math.min(3,((ev-beta)/180)|0);
    curMv[ply]=0;curPc[ply]=0;
    makeNull();
    let v=-search(depth-R,-beta,-beta+1,ply+1,false);
    unmakeNull();
    if(stopFlag)return 0;
    if(v>=beta){
     if(v>MATE-200)v=beta;
     if(depth<10)return v;
     const vv=search(depth-R,beta-1,beta,ply,false);
     if(stopFlag)return 0;
     if(vv>=beta)return v;
    }
   }
  }
 }else evalStack[ply]=NOEVAL;
 // ---- ProbCut: tangkapan yang jelas menang pada kedalaman dangkal memotong cabang ----
 if(STYLE.probcut&&!pv&&!inChk&&!ex&&depth>=5&&beta<MATE-200&&beta>-MATE+200){
  const pb=beta+165;
  if(!(tti>=0&&ttd>=depth-3&&tts<pb)){
   const nc=genMoves(ply,1),LC=MV[ply],SCc=SC[ply];
   for(let i=0;i<nc;i++){const m=LC[i],v=(m&FL_EP)?1:(bd[(m>>8)&255]&7);SCc[i]=SEEV[v]*16-(bd[m&255]&7)+(((m>>16)&15)?9000:0);}
   const cc=stm;let pcn=-1;
   for(let i=0;i<nc;i++){
    const m=pickMove(ply,i,nc),f=m&255;
    if(((m>>16)&15)&&((m>>16)&15)!==5)continue;
    if(see(m)<pb-se)continue;
    const mp=bd[f];
    let skipL=false;
    if(STYLE.legalSkip&&!inChk&&(mp&7)!==6&&!(m&FL_EP)){if(pcn<0)pcn=calcPins(ply,cc);skipL=!isPinned(ply,pcn,f);}
    make(m);
    if(!skipL&&attacked(kingSq[cc],cc^1)){unmake();continue;}
    curMv[ply]=m;curPc[ply]=mp;
    let v=-qsearch(-pb,-pb+1,ply+1,0);
    if(!stopFlag&&v>=pb)v=-search(depth-4,-pb,-pb+1,ply+1,true);
    unmake();
    if(stopFlag)return 0;
    if(v>=pb){ttStore(depth-3,v,F_LOWER,m,ply,seLazy?NOEVAL:se);return v;}
   }
  }
 }
 if(depth>=5&&!ttm&&!inChk)depth--;
 // ---- perpanjangan singular: langkah TT jauh lebih baik dari semua alternatif ----
 let singExt=0;
 if(STYLE.singular&&!ex&&ply>0&&ply<60&&depth>=8&&ttm&&ttd>=depth-3&&(ttf&1)&&tts>-MATE+200&&tts<MATE-200){
  const sb=tts-2*depth;
  const v=search((depth-1)>>1,sb-1,sb,ply,false,ttm);
  if(stopFlag)return 0;
  if(v<sb)singExt=1;
  else if(sb>=beta)return sb;
 }
 // ---- generasi & urutan ----
 const n=genMoves(ply,0);
 scoreMoves(ply,n,ttm);
 const L=MV[ply],qt=QT[ply],c=stm,origAlpha=alpha,cp1=contKey(ply,1),cp2=contKey(ply,2);
 let best=-INF,bm=0,legal=0,nq=0,skipQ=false,pn=-1;
 for(let i=0;i<n;i++){
  const m=pickMove(ply,i,n),f=m&255,t=(m>>8)&255,pr=(m>>16)&15;
  if(m===ex)continue;
  const quiet=!(m&(FL_CAP|PROMO_MASK));
  let pq=false;
  if(!pv&&!inChk&&legal>0&&best>-MATE+200){
   if(quiet){
    const mc=STYLE.chkSafe&&depth<=3&&mayCheck(m,kingSq[stm^1]);
    if(skipQ&&!mc)continue;
    if(depth<=8&&nq>=(improving?LMP_IMP[depth]:LMP_NOT[depth])){if(!mc){skipQ=true;continue;}pq=true;}
    if(!pq&&depth<=6&&se+95+STYLE.futAdd+85*depth<=alpha&&m!==kil1[ply]&&m!==kil2[ply]){if(!mc)continue;pq=true;}
    if(!pq&&depth<=6&&see(m)<-STYLE.seeQ*depth){if(!mc)continue;pq=true;}
   }else if(depth<=5&&SC[ply][i]<0&&see(m)<-STYLE.seeC*depth)continue;
  }
  const mp=bd[f];
  let skipL=false;
  if(STYLE.legalSkip&&!inChk&&(mp&7)!==6&&!(m&FL_EP)){if(pn<0)pn=calcPins(ply,c);skipL=!isPinned(ply,pn,f);}
  const mcg=STYLE.legalSkip&&!(pr||(m&FL_EP))?mayCheck(m,kingSq[stm^1]):true; // skak mustahil => lewati attacked()
  make(m);
  if(!skipL&&attacked(kingSq[c],c^1)){unmake();continue;}
  const gives=mcg&&attacked(kingSq[stm],stm^1);
  if(pq&&!gives){unmake();continue;}
  legal++;
  curMv[ply]=m;curPc[ply]=mp;
  let nd=depth-1;let v;
  if(m===ttm&&singExt)nd++;
  if(STYLE.chkExt&&gives&&pv&&nd>0&&ply<40&&(legal<=STYLE.chkExtMax))nd++;
  else if(STYLE.chkExtNP&&gives&&!pv&&nd>0&&ply<30&&legal<=STYLE.chkExtNP&&depth<=6)nd++;
  if(legal===1)v=(chkHint=gives?1:0,-search(nd,-beta,-alpha,ply+1,true));
  else{
   let r=0;
   if(depth>=3&&legal>(pv?3:2)){
    if(quiet||SC[ply][i]<0){
     r=LMR[(Math.min(depth,63)<<6)|Math.min(legal,63)];
     if(!pv)r++;
     if(improving)r--;
     if(inChk)r--;
     if(quiet){
      let hv=histT[(c<<14)|(f<<7)|t];{const ck=(mp<<7)|t;if(cp1>=0)hv+=cH1[cp1*2048+ck];if(cp2>=0)hv+=cH2[cp2*2048+ck];}
      r-=Math.max(-2,Math.min(2,(hv/5000)|0));
      if(m===kil1[ply]||m===kil2[ply])r--;
      if(gives)r--;
      if(STYLE.kzLmr&&(bd[t]&7)>=2&&(bd[t]&7)<=5){const k=kingSq[stm];if(Math.abs((t&7)-(k&7))<=2&&Math.abs((t>>4)-(k>>4))<=2)r--;}
     }
     if(gives&&STYLE.chkNoLmr)r=0;
     if(r<0)r=0;if(r>nd-1)r=nd-1;
    }
   }
   v=(chkHint=gives?1:0,-search(nd-r,-alpha-1,-alpha,ply+1,true));
   if(v>alpha&&r>0)v=(chkHint=gives?1:0,-search(nd,-alpha-1,-alpha,ply+1,true));
   if(v>alpha&&v<beta)v=(chkHint=gives?1:0,-search(nd,-beta,-alpha,ply+1,true));
  }
  unmake();
  if(stopFlag)return 0;
  if(v>best){
   best=v;bm=m;
   if(v>alpha){
    alpha=v;
    if(alpha>=beta){
     if(quiet){
      if(m!==kil1[ply]){kil2[ply]=kil1[ply];kil1[ply]=m;}
      const b=Math.min(depth*depth,400)*2;
      quietHist(c,m,cp1,cp2,b);
      for(let j=0;j<nq;j++)quietHist(c,qt[j],cp1,cp2,-b);
      if(ply>0){const pm=curMv[ply-1];if(pm)cmv[curPc[ply-1]*128+((pm>>8)&255)]=m;}
     }
     break;
    }
   }
  }
  if(quiet&&nq<63)qt[nq++]=m;
 }
 if(!legal)return ex?alpha:(inChk?-MATE+ply:0);
 if(!ex)ttStore(depth,best,best>=beta?F_LOWER:(best>origAlpha?F_EXACT:F_UPPER),bm,ply,inChk||seLazy?NOEVAL:se);
 return best;
}

// ---- akar pencarian ----
function searchRoot(depth,alpha,beta){
 const n=rootMoves.length,c=stm,origAlpha=alpha;
 let best=-INF,bm=0;
 for(let i=0;i<n;i++){
  const m=rootMoves[i],f=m&255,t=(m>>8)&255,quiet=!(m&(FL_CAP|PROMO_MASK)),mp=bd[f];
  make(m);
  curMv[0]=m;curPc[0]=mp;
  let v;
  if(i===0)v=-search(depth-1,-beta,-alpha,1,true);
  else{
   let r=0;
   if(depth>=3&&i>=3&&quiet&&!attacked(kingSq[stm],stm^1)){
    r=LMR[(Math.min(depth,63)<<6)|Math.min(i+1,63)];
    const hv=histT[(c<<14)|(f<<7)|t];r-=Math.max(-2,Math.min(2,(hv/5000)|0));
    if(r<0)r=0;if(r>depth-2)r=depth-2;
   }
   v=-search(depth-1-r,-alpha-1,-alpha,1,true);
   if(v>alpha&&r>0)v=-search(depth-1,-alpha-1,-alpha,1,true);
   if(v>alpha&&v<beta)v=-search(depth-1,-beta,-alpha,1,true);
  }
  unmake();
  if(stopFlag)return best;
  rootScores[i]=v;
  if(v>best){best=v;bm=m;if(v>alpha){alpha=v;rootBest=m;rootBestScore=v;if(alpha>=beta)break;}}
 }
 if(best>origAlpha&&bm){
  // pindahkan langkah terbaik ke depan
  const k=rootMoves.indexOf(bm);if(k>0){rootMoves.splice(k,1);rootMoves.unshift(bm);const sc=rootScores[k];rootScores.splice(k,1);rootScores.unshift(sc);}
 }
 return best;
}

function pvFromTT(maxLen){
 const out=[],pl=MAX_PLY+3;
 for(let i=0;i<maxLen;i++){
  const tti=ttProbe();if(tti<0)break;
  const m=tMove[tti];if(!m)break;
  const n=genMoves(pl,0),L=MV[pl];let ok=false;
  for(let j=0;j<n;j++)if(L[j]===m){ok=true;break;}
  if(!ok)break;
  const c=stm;make(m);
  if(attacked(kingSq[c],c^1)){unmake();break;}
  out.push(m);
 }
 for(let i=out.length-1;i>=0;i--)unmake();
 return out;
}

let lastInfo={depth:0,score:0,nodes:0,ms:0,source:'search',pv:[],selDepth:0};
function think(opts){
 const t0=Date.now(),ms=opts.ms,maxDepth=Math.min(opts.depth||DEPTH,MAX_PLY-10);
 tEnd=t0+ms;nodeLimit=opts.nodes||0;stopFlag=false;nodes=0;selDepth=0;ttHits=0;
 rootSide=stm;ttAge=(ttAge+1)&63;
 for(let i=0;i<kil1.length;i++){kil1[i]=0;kil2[i]=0;}
 for(let i=0;i<histT.length;i++)histT[i]>>=2;
 const all=intLegal(0);
 rootMoves=all.slice();rootScores=new Array(all.length).fill(0);
 if(!all.length)return {move:0,score:0,depth:0};
 // urutan awal berdasarkan statik
 rootMoves.sort((a,b)=>rootOrder(b)-rootOrder(a));
 if(all.length===1&&!opts.analyze){lastInfo={depth:1,score:0,nodes:1,ms:0,source:'forced',pv:[all[0]],selDepth:1};return {move:all[0],score:0,depth:1};}
 const hard=ms,soft=ms*0.5;
 let bestMove=rootMoves[0],bestScore=0,doneDepth=0,prevBest=0,stable=0,prevScore=0;
 for(let d=1;d<=maxDepth;d++){
  let alpha=-INF,beta=INF,delta=22;const prev0=prevScore;
  if(d>=5){alpha=Math.max(-INF,prevScore-delta);beta=Math.min(INF,prevScore+delta);}
  rootBest=0;let v;
  for(;;){
   v=searchRoot(d,alpha,beta);
   if(stopFlag)break;
   if(v<=alpha&&alpha>-INF){beta=(alpha+beta)>>1;alpha=Math.max(-INF,alpha-delta);}
   else if(v>=beta&&beta<INF){beta=Math.min(INF,beta+delta);}
   else break;
   delta+=(delta>>1)+4;
   if(delta>700){alpha=-INF;beta=INF;}
  }
  if(stopFlag){
   // iterasi tak selesai: pakai langkah terbaik sementara hanya jika sudah ditemukan peningkatan
   if(rootBest&&d>1&&rootBest!==bestMove&&rootBestScore>prevScore+10){bestMove=rootBest;bestScore=rootBestScore;}
   break;
  }
  bestMove=rootMoves[0];bestScore=v;doneDepth=d;prevScore=v;
  ttStore(d,v,F_EXACT,bestMove,0);
  if(bestMove===prevBest)stable++;else stable=0;prevBest=bestMove;
  const el=Date.now()-t0;
  if(opts.onInfo)opts.onInfo({depth:d,score:v,nodes,ms:el,selDepth});
  if(Math.abs(v)>MATE-100&&d>=Math.min(maxDepth,(MATE-Math.abs(v))+2))break;
  if(opts.analyze)continue;
  let lim=soft;
  if(stable>=3)lim*=0.65;else if(stable===0&&d>6)lim*=1.45;
  if(STYLE.timeDrop&&d>=6&&prev0-v>=30)lim*=1.3;
  if(rootMoves.length>1&&rootScores.length>1&&d>=8&&rootScores[0]-Math.max(...rootScores.slice(1))>220)lim*=0.5;
  if(el>lim)break;
 }
 const pv=pvFromTT(Math.min(doneDepth,12));
 lastInfo={depth:doneDepth,score:bestScore,nodes,ms:Date.now()-t0,source:'search',pv,selDepth};
 return {move:bestMove,score:bestScore,depth:doneDepth};
}
function rootOrder(m){
 const t=(m>>8)&255,f=m&255;let s=0;
 if(m&FL_CAP)s+=10000+SEEV[(m&FL_EP)?1:(bd[t]&7)]*10-(bd[f]&7);
 if((m>>16)&15)s+=9000+((m>>16)&15);
 s+=PMG[(bd[f]<<7)|t]*(stm?-1:1)-PMG[(bd[f]<<7)|f]*(stm?-1:1);
 return s;
}

// ---- data buku pembukaan (jalur teori; tiap langkah divalidasi legal saat inisialisasi) ----
const OPENING_BOOK_LINES=[
 {name:"Italian Game · Giuoco Pianissimo",weight:9,uci:"e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 h2h3 a7a6"},
 {name:"Italian Game · Two Knights",weight:8,uci:"e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 c2c3 d7d6"},
 {name:"King's Gambit · Accepted",gm:"w",weight:4,a:"w",uci:"e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 h2h4 g5g4 f3e5"},
 {name:"Queen's Gambit · Accepted",gm:"w",weight:7,a:"w",uci:"d2d4 d7d5 c2c4 d5c4 g1f3 g8f6 e2e3 e7e6 f1c4 c7c5"},
 {name:"Ruy Lopez · Closed",weight:10,uci:"e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3"},
 {name:"Ruy Lopez · Berlin Defense",weight:8,uci:"e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 d2d4 e4d6 b5c6 d7c6 d4e5 d6f5 d1d8 e8d8"},
 {name:"Scotch Game",weight:8,a:"w",uci:"e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 f8c5 c1e3 d8f6 c2c3 g8e7"},
 {name:"Four Knights Game",weight:6,uci:"e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1b5 f8b4 e1g1 e8g8"},
 {name:"Petrov Defense",weight:7,uci:"e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5 f1d3 f8d6 e1g1 e8g8"},
 {name:"Sicilian Defense · Najdorf",weight:10,a:"b",uci:"e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e5 d4b3 c8e6 f2f3"},
 {name:"Sicilian Defense · Dragon",weight:8,a:"b",uci:"e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3 f8g7 f2f3 e8g8 d1d2 b8c6 e1c1"},
 {name:"Sicilian Defense · Sveshnikov",weight:8,a:"b",uci:"e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5 d4b5 d7d6 c1g5 a7a6 b5a3 b7b5"},
 {name:"Caro-Kann · Classical",weight:8,uci:"e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6"},
 {name:"Caro-Kann · Advance",weight:7,a:"w",uci:"e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6 f1e2 c6c5"},
 {name:"French Defense · Winawer",weight:7,a:"w",uci:"e2e4 e7e6 d2d4 d7d5 b1c3 f8b4 e4e5 c7c5 a2a3 b4c3 b2c3 g8e7"},
 {name:"French Defense · Advance",weight:7,a:"w",uci:"e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3 d8b6"},
 {name:"Queen's Gambit Declined",weight:9,uci:"d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 h7h6 g5h4 b7b6"},
 {name:"Slav Defense",weight:8,uci:"d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5 e2e3 e7e6 f1c4"},
 {name:"King's Indian Defense",weight:8,uci:"d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5 e1g1 b8c6"},
 {name:"Nimzo-Indian Defense",weight:8,uci:"d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1c2 e8g8 a2a3 b4c3 c2c3"},
 {name:"Grunfeld Defense",weight:7,uci:"d2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5 e2e4 d5c3 b2c3 f8g7"},
 {name:"London System",weight:8,uci:"d2d4 d7d5 c1f4 g8f6 e2e3 e7e6 g1f3 f8d6 f4g3 e8g8 f1d3 c7c5 c2c3 b8c6"},
 {name:"English Opening · Reversed Sicilian",weight:7,a:"b",uci:"c2c4 e7e5 b1c3 g8f6 g2g3 d7d5 c4d5 f6d5 f1g2 d5b6"},
 {name:"English Opening · Symmetrical",weight:6,uci:"c2c4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7 g1f3 g8f6 e1g1 e8g8"},
 {name:"Reti Opening",weight:6,a:"b",uci:"g1f3 d7d5 c2c4 d5d4 g2g3 c7c5 f1g2 b8c6 e1g1 g8f6"},
 {name:"Pirc Defense",weight:6,a:"w",uci:"e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f2f4 f8g7 g1f3 e8g8 c1e3"},
 {name:"Scandinavian Defense",weight:6,uci:"e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6 g1f3 c7c6"},
 {name:"Alekhine Defense",weight:5,a:"w",uci:"e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 c2c4 d5b6 f2f4"},
 {name:"Dutch Defense · Leningrad",weight:6,uci:"d2d4 f7f5 g2g3 g8f6 f1g2 g7g6 g1f3 f8g7 e1g1 e8g8 c2c4 d7d6 b1c3"},
 {name:"Catalan Opening",weight:6,uci:"d2d4 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2 f8e7 g1f3 e8g8 e1g1"},
 {name:"Vienna Game",weight:5,a:"w",uci:"e2e4 e7e5 b1c3 g8f6 f2f4 d7d5 f4e5 f6e4 g1f3"},
 {name:"Italian Game · Evans Gambit",gm:"w",weight:5,a:"w",uci:"e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5 d2d4 e5d4 e1g1"},
 {name:"Ruy Lopez · Open",weight:8,uci:"e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f6e4 d2d4 b7b5 a4b3 d7d5 d4e5 c8e6"},
 {name:"Ruy Lopez · Exchange",weight:6,uci:"e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6 e1g1 f7f6 d2d4 e5d4 f3d4 c6c5 d4b3 d8d1 f1d1"},
 {name:"Ruy Lopez · Chigorin",weight:8,uci:"e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 e8g8 c2c3 d7d6 h2h3 c6a5 b3c2 c7c5 d2d4 d8c7"},
 {name:"Scotch Game · Mieses",weight:6,a:"w",uci:"e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 d4c6 b7c6 e4e5 d8e7 d1e2 f6d5 c2c4 c8a6 b2b3 g7g6"},
 {name:"Philidor Defense",weight:5,uci:"e2e4 e7e5 g1f3 d7d6 d2d4 g8f6 b1c3 b8d7 f1c4 f8e7 e1g1 e8g8 d1e2 c7c6"},
 {name:"Bishop's Opening",weight:5,uci:"e2e4 e7e5 f1c4 g8f6 d2d3 c7c6 g1f3 d7d5 c4b3 f8d6 b1c3 e8g8 e1g1"},
 {name:"Sicilian Defense · Scheveningen",weight:8,uci:"e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e6 f1e2 f8e7 e1g1 e8g8 c1e3 a7a6 f2f4 d8c7"},
 {name:"Sicilian Defense · Taimanov",weight:7,uci:"e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 b8c6 b1c3 d8c7 c1e3 a7a6 f1e2 g8f6 e1g1 f8e7"},
 {name:"Sicilian Defense · Alapin",weight:6,uci:"e2e4 c7c5 c2c3 g8f6 e4e5 f6d5 d2d4 c5d4 g1f3 b8c6 c3d4 d7d6 f1c4 d5b6 c4b3 d6e5 f3e5"},
 {name:"Sicilian Defense · Closed",weight:5,uci:"e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7 d2d3 d7d6 f2f4 e7e6 g1f3 g8e7 e1g1 e8g8"},
 {name:"Sicilian Defense · Rossolimo",weight:7,uci:"e2e4 c7c5 g1f3 b8c6 f1b5 g7g6 b5c6 b7c6 e1g1 f8g7 f1e1 g8f6 e4e5 f6d5 d2d4 c5d4"},
 {name:"Sicilian Defense · Smith-Morra Gambit",gm:"w",weight:4,a:"w",uci:"e2e4 c7c5 d2d4 c5d4 c2c3 d4c3 b1c3 b8c6 g1f3 d7d6 f1c4 e7e6 e1g1 g8f6 d1e2 f8e7"},
 {name:"Sicilian Defense · Accelerated Dragon",weight:6,a:"b",uci:"e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6 b1c3 f8g7 c1e3 g8f6 f1c4 e8g8 c4b3 d7d6"},
 {name:"Sicilian Defense · Grand Prix Attack",weight:4,a:"w",uci:"e2e4 c7c5 b1c3 b8c6 f2f4 g7g6 g1f3 f8g7 f1b5 g8f6 e1g1 e8g8 d2d3 d7d6"},
 {name:"Sicilian Defense · Najdorf English Attack",weight:7,a:"wb",uci:"e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e6 f2f3 b7b5 d1d2 c8b7 g2g4 b8d7 e1c1"},
 {name:"French Defense · Classical",weight:7,uci:"e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7 g5e7 d8e7 f2f4 e8g8 g1f3 c7c5"},
 {name:"French Defense · Tarrasch",weight:7,uci:"e2e4 e7e6 d2d4 d7d5 b1d2 g8f6 e4e5 f6d7 f1d3 c7c5 c2c3 b8c6 g1e2 c5d4 c3d4 f7f6"},
 {name:"French Defense · Exchange",weight:4,uci:"e2e4 e7e6 d2d4 d7d5 e4d5 e6d5 g1f3 g8f6 f1d3 f8d6 e1g1 e8g8 b1c3 b8c6 c1g5 c8g4"},
 {name:"Caro-Kann · Panov Attack",weight:6,a:"w",uci:"e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 c2c4 g8f6 b1c3 e7e6 g1f3 f8e7 c4d5 f6d5 f1d3 b8c6 e1g1 e8g8"},
 {name:"Caro-Kann · Two Knights",weight:5,uci:"e2e4 c7c6 g1f3 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6 h2h4 h7h6 f3e5 g6h7 d1h5 g7g6 h5e2"},
 {name:"Pirc Defense · Classical",weight:5,uci:"e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 g1f3 f8g7 f1e2 e8g8 e1g1 c7c6 a2a4 b8d7"},
 {name:"Modern Defense",weight:4,uci:"e2e4 g7g6 d2d4 f8g7 b1c3 d7d6 g1f3 g8f6 f1e2 e8g8 e1g1 c7c6"},
 {name:"Alekhine Defense · Modern",weight:5,uci:"e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 g1f3 c8g4 f1e2 e7e6 e1g1 f8e7 c2c4 d5b6 b1c3 e8g8"},
 {name:"Queen's Gambit Declined · Orthodox",weight:9,uci:"d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7 a1c1 c7c6 f1d3 d5c4 d3c4 f6d5"},
 {name:"Queen's Gambit Declined · Tartakower",weight:7,uci:"d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 h7h6 g5h4 b7b6 c4d5 f6d5 h4e7 d8e7 c3d5 e6d5"},
 {name:"Queen's Gambit Declined · Exchange",weight:7,uci:"d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c4d5 e6d5 c1g5 c7c6 e2e3 f8e7 f1d3 b8d7 d1c2 e8g8 g1e2 f8e8"},
 {name:"Semi-Slav Defense",weight:7,uci:"d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 e7e6 e2e3 b8d7 f1d3 d5c4 d3c4 b7b5 c4d3 a7a6 e3e4 c6c5"},
 {name:"Slav Defense · Exchange",weight:5,uci:"d2d4 d7d5 c2c4 c7c6 c4d5 c6d5 g1f3 g8f6 b1c3 b8c6 c1f4 c8f5 e2e3 e7e6"},
 {name:"Nimzo-Indian Defense · Rubinstein",weight:8,uci:"d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5 g1f3 c7c5 e1g1 b8c6 a2a3 b4c3 b2c3 d5c4 d3c4 d8c7"},
 {name:"Queen's Indian Defense",weight:8,uci:"d2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7 f1g2 f8e7 e1g1 e8g8 b1c3 f6e4 d1c2 e4c3 c2c3 c7c5"},
 {name:"Bogo-Indian Defense",weight:6,uci:"d2d4 g8f6 c2c4 e7e6 g1f3 f8b4 c1d2 d8e7 g2g3 b8c6 b1c3 b4c3 d2c3 f6e4"},
 {name:"King's Indian Defense · Samisch",weight:6,uci:"d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 f2f3 e8g8 c1e3 e7e5 g1e2 c7c6 d1d2 b8d7"},
 {name:"King's Indian Defense · Fianchetto",weight:6,uci:"d2d4 g8f6 c2c4 g7g6 g2g3 f8g7 f1g2 e8g8 b1c3 d7d6 g1f3 b8d7 e1g1 e7e5 e2e4 c7c6"},
 {name:"Modern Benoni",weight:6,uci:"d2d4 g8f6 c2c4 c7c5 d4d5 e7e6 b1c3 e6d5 c4d5 d7d6 e2e4 g7g6 g1f3 f8g7 f1e2 e8g8 e1g1 f8e8"},
 {name:"Benko Gambit",gm:"b",weight:4,uci:"d2d4 g8f6 c2c4 c7c5 d4d5 b7b5 c4b5 a7a6 b5a6 c8a6 b1c3 d7d6 e2e4 a6f1 e1f1 g7g6 g2g3 f8g7 f1g2 e8g8"},
 {name:"Gruenfeld Defense · Russian System",weight:6,uci:"d2d4 g8f6 c2c4 g7g6 b1c3 d7d5 g1f3 f8g7 d1b3 d5c4 b3c4 e8g8 e2e4 c8g4 c1e3 f6d7"},
 {name:"Dutch Defense · Stonewall",weight:5,uci:"d2d4 f7f5 g2g3 g8f6 f1g2 e7e6 g1f3 f8e7 e1g1 e8g8 c2c4 d7d6 b1c3 d8e8"},
 {name:"London System · vs King's Indian",weight:5,uci:"d2d4 g8f6 c1f4 g7g6 e2e3 f8g7 h2h3 e8g8 g1f3 d7d6 f1e2 b8d7 e1g1"},
 {name:"Colle System",weight:5,uci:"d2d4 d7d5 g1f3 g8f6 e2e3 e7e6 f1d3 c7c5 b2b3 b8c6 e1g1 f8d6 c1b2 e8g8"},
 {name:"Trompowsky Attack",weight:4,a:"w",uci:"d2d4 g8f6 c1g5 f6e4 g5f4 d7d5 e2e3 c7c5 c2c3 b8c6 b1d2 e4d2 d1d2 e7e6"},
 {name:"English Opening · Anglo-Indian",weight:7,uci:"c2c4 g8f6 b1c3 e7e6 g1f3 b7b6 e2e4 c8b7 f1d3 c7c5"},
 {name:"English Opening · Botvinnik System",weight:6,uci:"c2c4 e7e5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7 e2e4 d7d6 g1e2 g8e7 e1g1 e8g8"},
 {name:"King's Indian Attack",weight:6,uci:"g1f3 d7d5 g2g3 g8f6 f1g2 c7c6 e1g1 c8g4 d2d3 b8d7 b1d2 e7e6 e2e4 f8e7 h2h3 g4h5"},
 {name:"Reti Opening · King's Indian Setup",weight:5,uci:"g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d4 e8g8 c2c4 d5c4 d1c2 a7a6"},
 {name:"Bird Opening",weight:3,uci:"f2f4 d7d5 g1f3 g8f6 e2e3 g7g6 f1e2 f8g7 e1g1 e8g8 d2d3 c7c5"},
 {name:"Larsen Opening",weight:3,uci:"b2b3 d7d5 c1b2 g8f6 e2e3 e7e6 g1f3 f8e7 f1e2 e8g8"},
 {name:"King's Gambit · Declined",gm:"w",weight:3,a:"w",uci:"e2e4 e7e5 f2f4 f8c5 g1f3 d7d6 c2c3 g8f6 d2d4 c5b6"},
 {name:"Vienna Game · Gambit",gm:"w",weight:4,a:"w",uci:"e2e4 e7e5 b1c3 g8f6 f2f4 e5f4 e4e5 f6h5 d2d4 g7g6 g1f3 f8g7"},
 {name:"Evans Gambit · Main Line",gm:"w",weight:4,a:"w",uci:"e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5 d2d4 e5d4 e1g1 g8f6 f3g5"},
 {name:"Englund Gambit · Main Line",gm:"b",weight:14,a:"b",uci:"d2d4 e7e5 d4e5 b8c6 g1f3 d8e7 c1f4 e7b4 f4d2 b4b2 d2c3 f8b4 d1d2 b4c3 d2c3 b2c3 b1c3 g8e7"},
 {name:"Englund Gambit · Qd5 Variation",gm:"b",weight:5,a:"b",uci:"d2d4 e7e5 d4e5 b8c6 g1f3 d8e7 d1d5 f7f6 e5f6 g8f6 d5b3 d7d5"},
 {name:"Englund Gambit · Hartlaub-Charlick Gambit",gm:"b",weight:5,a:"b",uci:"d2d4 e7e5 d4e5 d7d6 e5d6 f8d6 g1f3 g8f6 b1c3 e8g8"},
 {name:"Italian Game · Moller Attack Gambit",gm:"w",weight:9,a:"w",uci:"e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4 e5d4 c3d4 c5b4 b1c3 f6e4 e1g1 b4c3 d4d5 c3f6 f1e1 c6e7 e1e4 d7d6"},
 {name:"Two Knights · Fried Liver Attack",weight:8,a:"w",uci:"e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5 g5f7 e8f7 d1f3 f7e6 b1c3 c6b4 f3e4 c7c6 a2a3 b4a6 d2d4 a6c7"},
 {name:"Two Knights · Ng5 Attack (5...Na5)",weight:7,a:"w",uci:"e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 c6a5 c4b5 c7c6 d5c6 b7c6 b5e2 h7h6 g5f3 e5e4 f3e5 f8d6 d2d4 e4d3 e5d3 d8c7"},
 {name:"Scotch Gambit",gm:"w",weight:8,a:"w",uci:"e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f1c4 g8f6 e4e5 d7d5 c4b5 f6e4 f3d4 c8d7 b5c6 b7c6 e1g1 f8e7 f2f3"},
 {name:"King's Gambit · Kieseritzky Gambit",gm:"w",weight:7,a:"w",uci:"e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 h2h4 g5g4 f3e5 g8f6 f1c4 d7d5 e4d5 f8d6"},
 {name:"King's Gambit · Fischer Defense",gm:"w",weight:5,a:"w",uci:"e2e4 e7e5 f2f4 e5f4 g1f3 d7d6 f1c4 h7h6 d2d4 g7g5 h2h4 f8g7"},
 {name:"Danish Gambit",gm:"w",weight:6,a:"w",uci:"e2e4 e7e5 d2d4 e5d4 c2c3 d4c3 f1c4 c3b2 c1b2 d7d5 c4d5 g8f6"},
 {name:"French Defense · Winawer Qg4 Attack",weight:7,a:"w",uci:"e2e4 e7e6 d2d4 d7d5 b1c3 f8b4 e4e5 c7c5 a2a3 b4c3 b2c3 g8e7 d1g4 e8g8 f1d3 b8c6"},
 {name:"Blackmar-Diemer Gambit",gm:"w",weight:5,a:"w",uci:"d2d4 d7d5 e2e4 d5e4 b1c3 g8f6 f2f3 e4f3 g1f3 c8g4 h2h3 g4f3 d1f3 e7e6 f1d3 b8c6 c1e3"},
 {name:"Staunton Gambit",gm:"w",weight:4,a:"w",uci:"d2d4 f7f5 e2e4 f5e4 b1c3 g8f6 c1g5 b8c6 d4d5 c6e5 d1d4 e5f7 g5f6 e7f6 c3e4"},
 {name:"Latvian Gambit · Refutation",gm:"b",weight:3,a:"w",uci:"e2e4 e7e5 g1f3 f7f5 f3e5 d8f6 d2d4 d7d6 e5c4 f5e4 b1c3 f6g6 c1e3 g8f6"},
 {name:"King's Gambit · Bishop's Gambit",gm:"w",weight:5,uci:"e2e4 e7e5 f2f4 e5f4 f1c4 g8f6 b1c3 c7c6 d2d4 d7d5 e4d5 c6d5 c4b3 f8b4 g1e2 b8c6"},
 {name:"King's Gambit · Muzio Gambit",gm:"w",weight:4,uci:"e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 f1c4 g5g4 e1g1 g4f3 d1f3 d8f6 e4e5 f6e5 d2d3 f8h6 b1c3 g8e7 c1d2 b8c6"},
 {name:"King's Gambit · Modern Defense",gm:"w",weight:4,uci:"e2e4 e7e5 f2f4 e5f4 g1f3 d7d5 e4d5 g8f6 f1b5 c7c6 d5c6 b8c6 d2d4 f8d6"},
 {name:"King's Gambit · Cunningham Defense",gm:"w",weight:4,uci:"e2e4 e7e5 f2f4 e5f4 g1f3 f8e7 f1c4 g8f6 e4e5 f6g4 e1g1 g4e5 d2d4 e5g6"},
 {name:"King's Gambit · Falkbeer Counter-Gambit",gm:"b",weight:6,uci:"e2e4 e7e5 f2f4 d7d5 e4d5 e5e4 d2d3 g8f6 d3e4 f6e4 g1f3 f8c5 d1e2 d8e7"},
 {name:"Goering Gambit",gm:"w",weight:6,uci:"e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 c2c3 d4c3 f1c4 c3b2 c1b2 d7d5 c4d5 g8f6"},
 {name:"Scotch Gambit · Bc5 Line",gm:"w",weight:6,uci:"e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f1c4 f8c5 e1g1 d7d6 c2c3 g8f6 c3d4 c5b6 b1c3 e8g8"},
 {name:"Danish Gambit · Declined",gm:"w",weight:4,uci:"e2e4 e7e5 d2d4 e5d4 c2c3 d7d5 e4d5 d8d5 c3d4 b8c6 g1f3 c8g4"},
 {name:"Evans Gambit · Declined",gm:"w",weight:4,uci:"e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b6 a2a4 a7a6 b1c3 g8f6 c3d5 f6d5 e4d5 c6e7"},
 {name:"Evans Gambit · Lasker Defense",gm:"w",weight:5,uci:"e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5 d2d4 d7d6 d1b3 d8d7 d4e5 a5b6 f3g5 g8h6"},
 {name:"Petrov Defense · Cochrane Gambit",gm:"w",weight:4,uci:"e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f7 e8f7 d2d4 f6e4 f1d3 d6d5 d3e4 d5e4 d1h5"},
 {name:"Vienna Game · Frankenstein-Dracula",gm:"w",weight:4,uci:"e2e4 e7e5 b1c3 g8f6 f1c4 f6e4 d1h5 e4d6 c4b3 b8c6 c3b5 g7g6 h5f3 f7f5 f3d5 d8e7 b5c7 e8d8 c7a8 b7b6"},
 {name:"Sicilian Defense · Wing Gambit",gm:"w",weight:5,uci:"e2e4 c7c5 b2b4 c5b4 a2a3 d7d5 e4d5 d8d5 g1f3 e7e5 c1b2 b8c6"},
 {name:"Sicilian Defense · Morra Gambit · Classical",gm:"w",weight:5,uci:"e2e4 c7c5 d2d4 c5d4 c2c3 d4c3 b1c3 b8c6 g1f3 e7e6 f1c4 d8c7 e1g1 g8f6 d1e2 f8e7 f1d1 e6e5"},
 {name:"French Defense · Milner-Barry Gambit",gm:"w",weight:5,uci:"e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3 d8b6 f1d3 c5d4 c3d4 c8d7 e1g1 c6d4 f3d4 b6d4 b1c3"},
 {name:"Queen's Gambit · Accepted · Classical",gm:"w",weight:5,uci:"d2d4 d7d5 c2c4 d5c4 g1f3 g8f6 e2e3 e7e6 f1c4 c7c5 e1g1 a7a6"},
 {name:"Blackmar-Diemer Gambit · Euwe Defense",gm:"w",weight:4,uci:"d2d4 d7d5 e2e4 d5e4 b1c3 g8f6 f2f3 e4f3 g1f3 e7e6 c1g5 f8e7 f1d3 e8g8"},
 {name:"Trompowsky Attack · Vaganian Gambit",gm:"w",weight:4,uci:"d2d4 g8f6 c1g5 f6e4 g5f4 c7c5 f2f3 d8a5 c2c3 e4f6 d4d5 a5b6 d1c1 e7e6"},
 {name:"Reti Opening · Reti Gambit",gm:"w",weight:4,uci:"g1f3 d7d5 c2c4 d5c4 e2e3 g8f6 f1c4 e7e6 e1g1 c7c5"},
 {name:"Scandinavian Defense · Marshall Gambit",gm:"b",weight:6,uci:"e2e4 d7d5 e4d5 g8f6 c2c4 c7c6 d5c6 b8c6 g1f3 e7e5"},
 {name:"Scandinavian Defense · Icelandic Gambit",gm:"b",weight:5,uci:"e2e4 d7d5 e4d5 g8f6 c2c4 e7e6 d5e6 c8e6 d2d4 f8b4 b1c3 b4c3"},
 {name:"Scandinavian Defense · Portuguese Gambit",gm:"b",weight:5,uci:"e2e4 d7d5 e4d5 g8f6 d2d4 c8g4 f2f3 g4f5 c2c4 e7e6 d5e6 f5e6 b1c3 f8b4"},
 {name:"Elephant Gambit",gm:"b",weight:4,uci:"e2e4 e7e5 g1f3 d7d5 e4d5 e5e4 f3e5 g8f6 d2d4 f6d5"},
 {name:"Ruy Lopez · Marshall Gambit",gm:"b",weight:8,uci:"e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 e8g8 c2c3 d7d5 e4d5 f6d5 f3e5 c6e5 e1e5 c7c6 d2d3 e7d6 e5e1 d8h4 g2g3 h4h3"},
 {name:"Ruy Lopez · Schliemann Gambit",gm:"b",weight:6,uci:"e2e4 e7e5 g1f3 b8c6 f1b5 f7f5 b1c3 f5e4 c3e4 d7d5 e4g3 e5e4 f3e5 g8f6"},
 {name:"Budapest Gambit",gm:"b",weight:7,uci:"d2d4 g8f6 c2c4 e7e5 d4e5 f6g4 c1f4 b8c6 g1f3 f8b4 b1d2 d8e7 a2a3 g4e5"},
 {name:"Fajarowicz Gambit",gm:"b",weight:4,uci:"d2d4 g8f6 c2c4 e7e5 d4e5 f6e4 g1f3 f8b4 b1d2 b8c6"},
 {name:"Albin Counter-Gambit",gm:"b",weight:6,uci:"d2d4 d7d5 c2c4 e7e5 d4e5 d5d4 g1f3 b8c6 g2g3 c8g4 f1g2 d8d7"},
 {name:"Blumenfeld Gambit",gm:"b",weight:5,uci:"d2d4 g8f6 c2c4 e7e6 g1f3 c7c5 d4d5 b7b5 c1g5 e6d5 c4d5 h7h6 g5f6 d8f6 b1c3 d7d6"},
 {name:"Benko Gambit · Fianchetto",gm:"b",weight:4,uci:"d2d4 g8f6 c2c4 c7c5 d4d5 b7b5 c4b5 a7a6 b5a6 c8a6 b1c3 d7d6 g1f3 g7g6 g2g3 f8g7 f1g2 e8g8 e1g1 b8d7"},
 {name:"Englund Gambit · Soller Gambit",gm:"b",weight:5,uci:"d2d4 e7e5 d4e5 b8c6 g1f3 f7f6 e5f6 d8f6 b1c3 f8b4"},
 {name:"Bird Opening · From's Gambit",gm:"b",weight:4,uci:"f2f4 e7e5 f4e5 d7d6 e5d6 f8d6 g1f3 g7g5 g2g3 g5g4 f3h4 g8e7"}
];

// =====================================================================
//  BUKU PEMBUKAAN + ANTARMUKA PENCARIAN + TES REGRESI + WORKER
// =====================================================================
let bookIndex=null,bookReport={lineCount:0,positionCount:0,errors:[],validLines:[]};
const keyStr=()=>(hLo>>>0)+'_'+(hHi>>>0);
function uciSquare(t){return ('abcdefgh'.indexOf(t[0]))+8*(Number(t[1])-1);}
function uciToInternal(uci){
 const from=toSq(uciSquare(uci.slice(0,2))),to=toSq(uciSquare(uci.slice(2,4))),pr=uci.length>4?PROMO_CODE[uci[4]]:0;
 for(const m of intLegal(0))if((m&255)===from&&((m>>8)&255)===to&&((m>>16)&15)===pr)return m;
 return 0;
}
function buildOpeningBookIndex(){
 if(bookIndex)return bookIndex;
 const index=new Map(),errors=[],valid=[];let gambitCount=0;
 for(const line of OPENING_BOOK_LINES){
  loadPosition(initial());
  const steps=[];let ok=true;
  for(const uci of line.uci.trim().split(/\s+/)){
   const m=uciToInternal(uci);
   if(!m){errors.push({line:line.name,move:uci,ply:steps.length+1});ok=false;break;}
   steps.push({key:keyStr(),move:m,side:steps.length&1});make(m);
  }
  if(!ok)continue;
  valid.push(line.name);if(line.gm)gambitCount++;
  for(const st of steps){
   let e=index.get(st.key);if(!e){e=new Map();index.set(st.key,e);}
   let c=e.get(st.move);if(!c){c={weight:0,names:[],agg:false,gw:0,nw:0,gn:[],nn:[]};e.set(st.move,c);}
   if(line.a&&line.a.indexOf((st.side?'b':'w'))>=0)c.agg=true;
   c.weight+=line.weight;if(!c.names.includes(line.name))c.names.push(line.name);
   if(line.gm&&line.gm===(st.side?'b':'w')){c.gw+=line.weight;if(!c.gn.includes(line.name))c.gn.push(line.name);}
   else{c.nw+=line.weight;if(!c.nn.includes(line.name))c.nn.push(line.name);}
  }
 }
 bookIndex=index;bookReport={lineCount:valid.length,gambitCount,positionCount:index.size,errors,validLines:valid};
 return index;
}
// pilih langkah buku (posisi sudah dimuat di papan internal)
// keputusan gambit: satu lemparan per permainan (konstanta STYLE.gambitChance), tanpa loop/persentase
let gambitGame=null;
function bookPick(deterministic){
 const idx=buildOpeningBookIndex(),e=idx.get(keyStr());
 if(!e)return null;
 const legal=new Set(intLegal(0));let cands=[];
 for(const [m,d] of e)if(legal.has(m))cands.push({m,names:d.names,agg:d.agg,gw:d.gw,nw:d.nw,gn:d.gn,nn:d.nn,w:d.weight+(STYLE.bookBonus?STYLE.bookBonus(d.names):0)});
 if(!cands.length)return null;
 let gMode=0,flat=false;
 if(!deterministic&&STYLE.gambitChance>0){
  if(gambitGame===null)gambitGame=Math.random()<STYLE.gambitChance;
  const gc=cands.filter(c=>c.gw>0);
  if(gambitGame&&gc.length){
   // permainan gambit: hanya langkah dari jalur gambit milik pihak yang jalan; bobot diratakan agar variasi luas
   cands=gc.map(c=>({m:c.m,names:c.gn,agg:true,w:c.gw}));gMode=1;flat=true;
  }else if(!gambitGame){
   // permainan non-gambit: buang langkah yang hanya ada di jalur gambit (bila masih ada alternatif)
   const nc=cands.filter(c=>c.nw>0);
   if(nc.length)cands=nc.map(c=>({m:c.m,names:c.nn,agg:c.agg,w:c.nw+(STYLE.bookBonus?STYLE.bookBonus(c.nn):0)}));
  }
 }
 // repertoar agresif: bila ada langkah buku bertanda agresif untuk pihak yang jalan, hanya itu yang dipilih
 if(!gMode){const ag=cands.filter(c=>c.agg);if(ag.length)cands=ag;}
 let chosen;
 if(deterministic)chosen=cands.slice().sort((a,b)=>b.w-a.w||a.m-b.m)[0];
 else{
  const ex=flat?STYLE.gambitFlat:1/STYLE.bookRandom,ws=cands.map(c=>Math.pow(Math.max(1,c.w),ex));
  let tot=0;for(const w of ws)tot+=w;let r=Math.random()*tot;
  chosen=cands[cands.length-1];
  for(let i=0;i<cands.length;i++){r-=ws[i];if(r<=0){chosen=cands[i];break;}}
 }
 const nm=chosen.names.length?(gMode?chosen.names[(Math.random()*chosen.names.length)|0]:chosen.names[0]):'Opening Book';
 return {move:chosen.m,name:nm,candidates:cands.length,gambit:gMode};
}
function findOpeningBookMove(p,deterministic){
 loadPosition(p);const b=bookPick(deterministic);
 if(!b)return null;
 return {move:extMove(b.move),name:b.name,candidateCount:b.candidates};
}

// ---- antarmuka pencarian ----
let lastMoveSource='search',lastSearchMs=0,lastDepth=0,lastSearchDiagnostics={};
function uciFromInt(m){const f=fromSq(m&255),t=fromSq((m>>8)&255),pr=(m>>16)&15;return sqName(f)+sqName(t)+(pr?'nbrq'[pr-2]:'');}
function histToHash(x){
 if(typeof x==='string')return keyToHash(x);
 if(x&&typeof x.hashLo==='number')return [x.hashLo|0,x.hashHi|0];
 return null;
}
function newGame(){gambitGame=null;ttClear();ecClear();histT.fill(0);cmv.fill(0);cH1.fill(0);cH2.fill(0);pkOk.fill(0);}
function searchBest(p,maxDepth,history,opts){
 opts=opts||{};loadPosition(p);
 if(opts.book!==false){
  const b=bookPick(!!opts.deterministic);
  if(b){
   lastMoveSource='book';lastDepth=0;lastSearchMs=0;nodes=0;
   lastSearchDiagnostics={openingName:b.name,candidates:b.candidates,style:STYLE.id,gambit:b.gambit,gambitGame:gambitGame};
   const out=extMove(b.move);return out;
  }
 }
 // riwayat pengulangan: isi stack dengan hash posisi sebelumnya
 const hist=Array.isArray(history)?history:[];
 const keep=Math.min(hist.length,p.half|0,150),arr=keep>0?hist.slice(hist.length-keep):[];
 let n=arr.length;
 if(n){const h=histToHash(arr[n-1]);if(h&&h[0]===(hLo|0)&&h[1]===(hHi|0))n--;}
 let placed=0;
 for(let i=0;i<n;i++){const h=histToHash(arr[i]);if(!h){placed=0;break;}sLo[placed]=h[0];sHi[placed]=h[1];placed++;}
 sp=placed;
 const r=think({ms:opts.ms||SEARCH_TIME_MS,depth:maxDepth||DEPTH,nodes:opts.nodes,analyze:opts.analyze,onInfo:opts.onInfo});
 lastMoveSource='search';lastDepth=r.depth;lastSearchMs=lastInfo.ms;
 const nps=lastInfo.ms>0?Math.round(nodes*1000/lastInfo.ms):0;
 lastSearchDiagnostics={style:STYLE.id,score:lastInfo.score,selDepth:lastInfo.selDepth,nps,pv:lastInfo.pv.map(uciFromInt),ttHits,pawnHits:evalPawnHits,pawnMiss:evalPawnMiss};
 loadPosition(p);
 return r.move?extMove(r.move):null;
}
function analyzePosition(p,ms,history){
 const m=searchBest(p,DEPTH,history,{ms:ms||1000,book:false});
 return {move:m,uci:moveToUci(m),score:lastInfo.score,depth:lastInfo.depth,nodes,pv:lastSearchDiagnostics.pv};
}

// ---- tes regresi ----
const MOVEGEN_PERFT_TESTS=[
 {name:'Initial position',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',expected:[20,400,8902,197281]},
 {name:'Kiwipete',fen:'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',expected:[48,2039,97862,4085603]},
 {name:'Position 3 (en passant/pins)',fen:'8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',expected:[14,191,2812,43238]},
 {name:'Position 4 (promotion/castling)',fen:'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',expected:[6,264,9467,422333]},
 {name:'Position 5',fen:'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',expected:[44,1486,62379,2103487]},
 {name:'Position 6',fen:'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',expected:[46,2079,89890,3894594]}
];
function runMoveGenerationRegressionTests(maxDepth){
 const started=Date.now(),results=[],lim=maxDepth||3;
 for(const t of MOVEGEN_PERFT_TESTS){
  const p=fromFEN(t.fen);
  for(let d=1;d<=Math.min(lim,t.expected.length);d++){
   const got=perft(p,d);results.push({name:t.name+' d'+d,pass:got===t.expected[d-1],details:{got,expected:t.expected[d-1]}});
  }
 }
 return {pass:results.every(x=>x.pass),elapsedMs:Date.now()-started,results};
}
function runOpeningBookRegressionTests(){
 const started=Date.now(),results=[],check=(name,pass,details)=>results.push({name,pass,details});
 buildOpeningBookIndex();
 check('Semua jalur buku legal',bookReport.errors.length===0,{errors:bookReport.errors.slice(0,5)});
 check('Jumlah jalur memadai',bookReport.lineCount>=60,{lineCount:bookReport.lineCount,positionCount:bookReport.positionCount});
 const start=findOpeningBookMove(initial(),true);
 check('Variasi gambit memadai',bookReport.gambitCount>=40,{gambitCount:bookReport.gambitCount});
 check('Posisi awal punya langkah buku legal',!!start&&legalMoves(initial()).some(m=>moveKey(m)===moveKey(start.move)),{move:start&&moveToUci(start.move)});
 let bad=0,total=0;
 for(const [k,e] of bookIndex){total++;}
 const p=fromFEN('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3');
 const r=findOpeningBookMove(p,true);
 check('Transposisi dikenali (posisi Ruy/Italian/Scotch)',!!r,{move:r&&moveToUci(r.move),name:r&&r.name});
 check('Posisi di luar buku tidak mengembalikan langkah',findOpeningBookMove(fromFEN('4k3/8/8/8/8/8/8/4K2R w K - 0 1'))===null,{});
 return {pass:results.every(x=>x.pass),elapsedMs:Date.now()-started,results};
}
function runSearchRegressionTests(){
 const started=Date.now(),results=[],check=(name,pass,details)=>results.push({name,pass,details});
 const best=(fen,ms,hist)=>{const p=fromFEN(fen);const m=searchBest(p,DEPTH,hist||[],{ms:ms||400,book:false});return m?moveToUci(m):null;};
 check('Mat dalam 1 (Rd8#)',best('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1')==='d1d8',{});
 check('Mat dalam 1 (Qxf7#)',best('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')==='h5f7',{});
 check('Menghindari stalemate (Qg7#)',best('7k/8/5KQ1/8/8/8/8/8 w - - 0 1')==='g6g7',{});
 {const p=fromFEN('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');loadPosition(p);searchBest(p,DEPTH,[],{ms:200,book:false});check('Skor mat terdeteksi',lastInfo.score>MATE-10,{score:lastInfo.score});}
 check('Memakan bidak menggantung (Qxd5)',best('4k3/8/8/3q4/8/8/3Q4/4K3 w - - 0 1')==='d2d5',{});
 const dead=fromFEN('7k/8/8/8/8/8/8/K6N w - - 0 1');loadPosition(dead);
 check('Materi tidak cukup = seri',evaluate()===0,{score:evaluate()});
 const kxk=fromFEN('7k/8/8/8/8/8/8/KQ6 w - - 0 1');loadPosition(kxk);
 check('KQ vs K bernilai menang besar',evaluate()>600,{score:evaluate()});
 // buku tidak boleh merusak posisi yang sedang dicari (regresi bug indeks lazy)
 {const p=fromFEN('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');const m=searchBest(p,DEPTH,[],{ms:150});check('Langkah buku/pencarian sah untuk Hitam setelah 1.e4',!!m&&legalMoves(p).some(x=>moveKey(x)===moveKey(m)),{move:m&&moveToUci(m)});}
 // pengulangan: posisi awal dengan riwayat 3x ulang tidak boleh menyebabkan crash
 {const p=initial();const k=positionKey(p);const m=searchBest(p,DEPTH,[k,k,k,k],{ms:150,book:false});check('Riwayat pengulangan diterima',!!m,{move:m&&moveToUci(m)});}
 // taktik: garpu kuda
 check('Garpu kuda (Nc7+)',best('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',500)==='d5c7',{});
 {const p=fromFEN('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 9');
  const a=evaluate.call?(loadPosition(p),evaluate()):0;check('Evaluasi posisi wajar (|skor|<150)',Math.abs(a)<150,{score:a});}
 return {pass:results.every(x=>x.pass),elapsedMs:Date.now()-started,results};
}

// bangun indeks buku sekarang (bukan lazy): pembangunannya memakai papan internal dan akan menimpa posisi yang sedang dicari
buildOpeningBookIndex();

// ---- Web Worker / Node ----
if(typeof self!=='undefined'&&typeof document==='undefined'&&typeof self.postMessage==='function'){
 self.onmessage=event=>{
  const data=event.data||{};
  if(data.type==='newgame'){newGame();return;}
  if(data.type!=='search')return;
  try{
   const move=searchBest(data.position,DEPTH,data.history||[],{ms:data.ms,book:data.book!==false});
   self.postMessage({type:'result',token:data.token,move,nodes,depth:lastDepth,elapsed:lastSearchMs,source:lastMoveSource,diagnostics:lastSearchDiagnostics,score:lastInfo.score,style:STYLE.id});
  }catch(error){self.postMessage({type:'error',token:data.token,message:String(error&&error.message||error)});}
 };
}
if(typeof module!=='undefined'&&module.exports){
 module.exports={initial,fromFEN,toFEN,legalMoves,applyMove,inCheck,searchBest,analyzePosition,evaluate:p=>{if(p){loadPosition(p);}return evaluate();},perft,positionKey,moveKey,moveToUci,clonePos,insufficientMaterial,findOpeningBookMove,newGame,
  runMoveGenerationRegressionTests,runOpeningBookRegressionTests,runSearchRegressionTests,DEPTH,SEARCH_TIME_MS,STYLE,
  getState:()=>({nodes,lastDepth,lastSearchMs,lastMoveSource,lastSearchDiagnostics,score:lastInfo.score,pv:lastInfo.pv.map(uciFromInt)}),
  getBookReport:()=>(buildOpeningBookIndex(),bookReport)};
}

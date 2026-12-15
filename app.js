/* Bite Book: ice-fishing catch log for iPhone (home-screen web app).
   Phase 1: cartoon lake maps, tap or GPS pins with thumb fine-tuning and zoom, the catch form,
   on-phone storage, log list, edit/move/delete, and a CSV backup.
   Phase 2: Google Sheet sync (pins and counter taps copied to the Fishing Database Sheet, restore from it).
   Data files (rebuilt by ../build-app.ps1):
     data/lakes.json        cartoon maps made from DNR depth contours, with the numbers to place a GPS fix
     data/tackle-seed.json  Devin's tackle list; copied onto the phone on first run, then edited there */
(async function(){
"use strict";
const NAVY="#1E2A3A";
const $=s=>document.querySelector(s);
let uid=0;
const APP_VERSION=document.documentElement.dataset.version||"dev";

/* ---------- data ---------- */
/* Your Bite Book tackle list (Ice App/tackle-seed.json, injected at build time).
   Order is category > version > color. A version with no colors skips the color step. */
// filled in once the data loads (see "Tackle list" below); CATS is the picker's working copy
let CATS=[], REVIEW=new Set();
// colors your photo notes said might be wrong, keyed "version|color"; marked with a ? until renamed or confirmed
const DEFAULT_REVIEW=["Rattle Spoons|Green/Orange","Rattle Spoons|White/Pink","Rattle Baits|Clear/Ghost","Rattle Baits|Red/Orange"];
const catBy=n=>CATS.find(c=>c.name===n);
const subBy=(c,s)=>{const k=catBy(c);return k?k.subs.find(x=>x.name===s)||null:null;};
const firstColor=k=>{const s=k.subs.find(x=>x.colors.length);return s?s.colors[0]:null;};
// which drawing a category uses, by keyword, so a renamed or new category still gets a sensible picture
function kindOf(cat){const s=(cat||"").toLowerCase();if(/rap/.test(s))return"rap";if(/lipless|crank|trap/.test(s))return"lipless";if(/spoon/.test(s))return"spoon";if(/live|bait/.test(s))return"live";if(/jig/.test(s))return"jig";return"spoon";}

/* Color names -> drawing colors. Reads the words in a name like "Gold Fish Scale/Copper" or
   "Chartreuse/Black Spots (Frog)": color words become body/back/belly, and pattern words
   (spots, dots, tiger, stripe, hammered, glow, glitter, scale, red head, tail, spinner blade) add details. */
const HUE={"hot pink":"#EC4F8E",chrome:"#C9D6DA",silver:"#C9D6DA",gold:"#E8B23A",brass:"#CDA545",copper:"#C8693A",bronze:"#A8743A",brown:"#8A5A3A",amber:"#E0A040",red:"#D93A2E",purple:"#8A5BB8",pink:"#F59AB5",white:"#F7F6F0",chartreuse:"#C6DB2E",black:"#1E2A3A",yellow:"#F6D33A",orange:"#F28A3C",green:"#4F9A55",blue:"#3B7FC4",clear:"#E3ECEF",ghost:"#E3ECEF",glow:"#E6F9C8"};
const HUEKEYS=Object.keys(HUE).sort((a,b)=>b.length-a.length);
const PRESET={firetiger:{a:"#9CCB3B",b:"#2F6E3A",c:"#F28A3C",stripe:NAVY},perch:{a:"#F2C23C",b:"#2F5D50",c:"#FCE9B0",stripe:"#2F5D50"},"blue shiner":{a:"#B9D3EA",b:"#3B6FA4",c:"#F4F8F9"},"rainbow trout":{a:"#E8B23A",b:"#4F9A55",c:"#F59AB5",spot:NAVY},"mixed colors":{a:"#F59AB5",b:"#C6DB2E",c:"#F28A3C"}};
function mix(hex,t){const n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255,to=t<0?0:255,k=Math.abs(t);const f=v=>Math.round(v+(to-v)*k).toString(16).padStart(2,"0");return"#"+f(r)+f(g)+f(b);}
const colorCache={};
function lureColor(name){
  if(!name)return{a:"#E8B23A",b:"#B07A18",c:"#FFEDB5"};
  if(colorCache[name])return colorCache[name];
  let s=" "+name.toLowerCase().replace(/\(.*?\)/g," ").replace(/[\/\-]/g," / ")+" ";
  const o={};let m;
  const take=re=>{const r=s.match(re);if(r)s=s.replace(r[0]," ");return r;};
  let preset=null;for(const p in PRESET){if(s.includes(p)){preset=PRESET[p];s=s.replace(p," ");break;}}
  if(take(/\bwith spinner blade\b|\bspinner blade\b/))o.blade=true;
  if(take(/\bhammered\b/))o.hammer=true;
  if(take(/\b(holographic|glitter)\b/))o.sparkle=true;
  if(take(/\bfish scale\b|\bscale\b/))o.scale=true;
  if((m=take(/\b(hot pink|[a-z]+) (?:spots?|dots)\b/)))o.spot=m[1]==="color"?"multi":(HUE[m[1]]||NAVY);
  if((m=take(/\b([a-z]+) head\b/)))o.head=HUE[m[1]];
  if((m=take(/\b([a-z]+) tail\b/)))o.tail=HUE[m[1]];
  if((m=s.match(/\b(?:([a-z]+) )?(?:tiger|stripe)\b/))){
    const before=m[1]&&HUE[m[1]]?m[1]:null, earlier=HUEKEYS.some(k=>s.slice(0,m.index).includes(" "+k+" "));
    if(before&&earlier){o.stripe=HUE[before];s=s.replace(m[0]," ");}else{o.stripe=NAVY;s=s.replace(/\b(tiger|stripe)\b/," ");}
  }
  if(/\bglow\b/.test(s))o.glow=true;
  if(/\b(clear|ghost)\b/.test(s))o.clear=true;
  s=s.replace(/\b(plastic|marabou|with|large)\b/g," ");
  // color words in reading order; "glow" only counts as a color when it's on its own (Black/Glow)
  const cols=[];const parts=s.split("/");
  parts.forEach(part=>{const found=[];let rest=" "+part+" ";
    HUEKEYS.forEach(k=>{let i=rest.indexOf(" "+k+" ");while(i>=0){found.push([i,k]);rest=rest.slice(0,i+1)+" ".repeat(k.length)+rest.slice(i+1+k.length);i=rest.indexOf(" "+k+" ");}});
    found.sort((x,y)=>x[0]-y[0]);let keys=found.map(f=>f[1]);
    if(keys.length>1)keys=keys.filter(k=>k!=="glow");
    keys.forEach(k=>cols.push(HUE[k]));});
  let a,b,c;
  if(preset&&!cols.length){a=preset.a;b=preset.b;c=preset.c;}
  else{a=cols[0]||(preset?preset.a:"#E8B23A");b=cols[1]&&cols[1]!==a?cols[1]:mix(a,a===HUE.white?-.18:-.35);c=cols[2]||mix(a,.55);}
  if(preset){if(preset.stripe&&!o.stripe)o.stripe=preset.stripe;if(preset.spot&&!o.spot)o.spot=preset.spot;}
  return colorCache[name]=Object.assign({a,b,c},o);
}
const MULTI=["#EF5A3C","#1FA39A","#F6D33A","#3B7FC4","#F59AB5"];
// pattern details laid over a lure body, kept inside an ellipse (cx,cy,rx,ry) so nothing spills off the drawing
function deco(c,cx,cy,rx,ry){
  let g="";
  if(c.scale){for(let r=0;r<2;r++)for(let i=0;i<4;i++){const x=cx-rx*.6+i*rx*.38+(r?rx*.19:0),y=cy-ry*.25+r*ry*.42;g+=`<path d="M${x-2.4} ${y} q2.4 2.6 4.8 0" fill="none" stroke="${c.b}" stroke-width="1" opacity=".7"/>`;}}
  if(c.hammer){[[-.5,-.2],[-.15,.3],[.15,-.3],[.45,.1],[-.3,.05],[.25,.4]].forEach(p=>g+=`<ellipse cx="${cx+p[0]*rx}" cy="${cy+p[1]*ry}" rx="${rx*.11}" ry="${ry*.16}" fill="#fff" opacity=".38"/>`);}
  if(c.stripe){[-.45,-.15,.15,.45].forEach(t=>g+=`<path d="M${cx+t*rx} ${cy-ry*.75} q${-rx*.06} ${ry*.5} 0 ${ry*.95}" fill="none" stroke="${c.stripe}" stroke-width="${Math.max(1.6,rx*.1)}" stroke-linecap="round" opacity=".85"/>`);}
  if(c.spot){[[-.5,-.15],[-.2,.35],[.08,-.35],[.35,.2],[.55,-.12],[-.02,.08],[.25,-.02]].forEach((p,i)=>g+=`<circle cx="${cx+p[0]*rx}" cy="${cy+p[1]*ry}" r="${Math.max(1.1,Math.min(rx,ry)*.17)}" fill="${c.spot==="multi"?MULTI[i%MULTI.length]:c.spot}"/>`);}
  if(c.sparkle){[[-.45,-.25],[-.1,.3],[.2,-.3],[.5,.15],[.05,0]].forEach(p=>{const x=cx+p[0]*rx,y=cy+p[1]*ry;g+=`<path d="M${x} ${y-2.2} L${x+.6} ${y-.6} L${x+2.2} ${y} L${x+.6} ${y+.6} L${x} ${y+2.2} L${x-.6} ${y+.6} L${x-2.2} ${y} L${x-.6} ${y-.6}Z" fill="#fff" opacity=".95"/>`;});}
  return g;
}
function swatchStyle(c){
  const L=[];
  if(c.spot){const sc=i=>c.spot==="multi"?MULTI[i]:c.spot;[[30,32],[66,42],[42,70],[70,74]].forEach((p,i)=>L.push(`radial-gradient(circle at ${p[0]}% ${p[1]}%,${sc(i)} 0 3px,transparent 3.6px)`));}
  if(c.sparkle||c.hammer)[[28,40],[60,28],[50,66],[74,58]].forEach(p=>L.push(`radial-gradient(circle at ${p[0]}% ${p[1]}%,rgba(255,255,255,.9) 0 1.5px,transparent 2.2px)`));
  if(c.stripe)L.push(`repeating-linear-gradient(100deg,transparent 0 6px,${c.stripe} 6px 9px)`);
  if(c.head)L.push(`linear-gradient(90deg,${c.head} 0 30%,transparent 30%)`);
  L.push(`linear-gradient(135deg,${c.a} 0 45%,${c.b} 45% 62%,${c.tail||c.c} 62%)`);
  return `background:${L.join(",")};${c.glow?"box-shadow:0 0 0 3px #E2FFB0,0 0 10px 3px #CFFF8A;":""}${c.clear?"opacity:.6;":""}`;
}
const STRUCT=["Drop-off / break","Weed edge","Weed bed","Point","Hump","Inside turn","Flat","Basin","Rock pile","Suspended"];
const BOTTOM=["Mud","Sand","Gravel","Rock","Weeds"];
const FISH={
 "Walleye":{body:"#C2A552",back:"#7C7038",belly:"#F1E6BC",fin:"#A88D3E",tail:"#C2A552",pat:"walleye"},
 "Yellow Perch":{body:"#F2C23C",back:"#C99A1E",belly:"#FCEBB8",fin:"#EF5A3C",tail:"#E9B034",pat:"perch"},
 "Black Crappie":{body:"#D7EAE7",back:"#5E7C82",belly:"#F5FAF9",fin:"#3C5961",tail:"#AFC9C6",pat:"crappie"},
 "Bluegill":{body:"#2E9C8F",back:"#1E6F69",belly:"#F28A3C",fin:"#1E6F69",tail:"#2E9C8F",pat:"bluegill"},
 "Northern Pike":{body:"#5F9B5C",back:"#3F7340",belly:"#EAF1D2",fin:"#EF7A4C",tail:"#5F9B5C",pat:"pike"},
 "Largemouth Bass":{body:"#7FAE62",back:"#4F7A3E",belly:"#EEF2D9",fin:"#6A9450",tail:"#7FAE62",pat:"bass"},
 "Pumpkinseed":{body:"#F0A13A",back:"#C47A20",belly:"#F8D872",fin:"#1FA39A",tail:"#E8963A",pat:"pumpkin"},
 "Tiger Muskie":{body:"#CBD9A6",back:"#8FA46A",belly:"#F3F6E3",fin:"#EF7A4C",tail:"#CBD9A6",pat:"tiger"},
 "Smallmouth Bass":{body:"#B58A4C",back:"#7A5A2E",belly:"#EFE2C4",fin:"#9C7440",tail:"#B58A4C",pat:"smallie"},
 "Muskellunge":{body:"#B9C79A",back:"#7D8E5E",belly:"#F1F3E2",fin:"#C9744A",tail:"#B9C79A",pat:"musky"},
 "Other":{body:"#AFC4CC",back:"#7E95A0",belly:"#EEF4F6",fin:"#7E95A0",tail:"#AFC4CC",pat:"none"},
 "No bite":{skunk:true}
};
// species offered = that lake's DNR survey list, mapped to the drawings we have, plus Other and No bite
const DNRMAP={"walleye":"Walleye","yellow perch":"Yellow Perch","black crappie":"Black Crappie","bluegill":"Bluegill","northern pike":"Northern Pike","largemouth bass":"Largemouth Bass","smallmouth bass":"Smallmouth Bass","pumpkinseed":"Pumpkinseed","muskellunge":"Muskellunge","tiger muskellunge":"Tiger Muskie","lake trout":"Lake Trout","brook trout":"Brook Trout","rock bass":"Rock Bass","white bass":"White Bass","channel catfish":"Channel Catfish"};
const ORDER=["Walleye","Yellow Perch","Black Crappie","Bluegill","Northern Pike","Largemouth Bass","Smallmouth Bass","Pumpkinseed","Muskellunge","Tiger Muskie","Lake Trout","Brook Trout","Rock Bass","White Bass","Channel Catfish"];
/* Realistic fish pictures (2026-12-09), used in both looks. Made by Devin in an image generator, cut to transparent
   PNGs in app/fish/. A species without a picture falls back to its drawn cartoon fish below. */
const FISHPIC={"Walleye":"walleye","Yellow Perch":"yellow-perch","Black Crappie":"black-crappie","Bluegill":"bluegill","Northern Pike":"northern-pike","Largemouth Bass":"largemouth-bass","Smallmouth Bass":"smallmouth-bass","Pumpkinseed":"pumpkinseed","Muskellunge":"muskellunge","Tiger Muskie":"tiger-muskie","Lake Trout":"lake-trout","Brook Trout":"brook-trout","Rock Bass":"rock-bass","White Bass":"white-bass","Channel Catfish":"channel-catfish"};
/* The look: "natural" (modern natural, the default) or "cartoon". index.html sets it on <html> before the page draws. */
const THEME=document.documentElement.dataset.theme==="cartoon"?"cartoon":"natural";
function setTheme(t){try{localStorage.setItem("bb-theme",t);}catch(_){}location.reload();}
function speciesFor(lake){const dnr=(lake.species||[]).map(s=>s.trim());return ORDER.filter(s=>dnr.some(d=>DNRMAP[d]===s)).concat(["Other","No bite"]);}

/* ---------- drawings ---------- */
function treble(x,y){return `<g class="hk"><circle cx="${x}" cy="${y}" r="1.8"/><path d="M${x} ${y+1.8}v5"/><path d="M${x} ${y+6.8}q-1 5-5 4.5q-2-.4-1.6-2.6"/><path d="M${x} ${y+6.8}q1 5 5 4.5q2-.4 1.6-2.6"/></g>`}
function eye(x,y,r){r=r||3.2;return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x+.5}" cy="${y}" r="${r*.55}" fill="${NAVY}"/>`}
function lureSVG(cat,sub,colorName){
  const kind=kindOf(cat), v=(sub||"").toLowerCase(), c=lureColor(colorName); let g="";
  const halo=(cx,cy,rx,ry)=>c.glow?`<ellipse cx="${cx}" cy="${cy}" rx="${rx+4}" ry="${ry+4}" fill="#DFFFA8" opacity=".75"/>`:"";
  const op=c.clear?` opacity=".6"`:"";
  if(kind==="spoon"){
    const [rx,ry]=/slab/.test(v)?[33,8]:/rattle/.test(v)?[28,11]:/cast|jigging/.test(v)?[31,9.5]:/flutter/.test(v)?[30,13]:[30,12], cx=48, cy=22;
    const body=`M${cx-rx} ${cy} C${cx-rx} ${cy-ry*1.15} ${cx+rx*.6} ${cy-ry*1.25} ${cx+rx} ${cy} C${cx+rx*.6} ${cy+ry*1.25} ${cx-rx} ${cy+ry*1.15} ${cx-rx} ${cy}Z`;
    g+=halo(cx,cy,rx,ry)+`<g class="hk"><circle cx="${cx-rx-3}" cy="${cy}" r="2.4"/></g>`;
    g+=`<path d="${body}" fill="${c.a}"${op}/>`;
    g+=`<path d="M${cx-rx+4} ${cy-1} C${cx-rx+6} ${cy-ry*.9} ${cx+rx*.5} ${cy-ry*1.05} ${cx+rx-3} ${cy-1} C${cx+rx*.3} ${cy-ry*.35} ${cx-rx*.4} ${cy-ry*.3} ${cx-rx+4} ${cy-1}Z" fill="${c.b}"/>`;
    g+=`<ellipse cx="${cx-rx*.2}" cy="${cy+ry*.45}" rx="${rx*.45}" ry="${ry*.22}" fill="${c.c}" opacity=".85"/>`;
    g+=deco(c,cx,cy,rx*.8,ry*.8);
    if(/rattle/.test(v)) g+=`<circle cx="${cx}" cy="${cy}" r="${ry*.55}" fill="#fff" opacity=".85"/><circle cx="${cx-1.5}" cy="${cy}" r="1.2" fill="${NAVY}"/><circle cx="${cx+1.8}" cy="${cy+1}" r="1.2" fill="${NAVY}"/>`;
    g+=`<g class="hk"><circle cx="${cx+rx+3}" cy="${cy}" r="2.4"/></g>`+treble(cx+rx+3,cy+2.4);
    if(c.blade) g+=`<g class="hk"><circle cx="${cx+rx-6}" cy="${cy+9}" r="1.6"/></g><ellipse cx="${cx+rx-12}" cy="${cy+15}" rx="7" ry="3.6" transform="rotate(-20 ${cx+rx-12} ${cy+15})" fill="#E6EEF1"/><ellipse cx="${cx+rx-13}" cy="${cy+14.4}" rx="3.5" ry="1.4" transform="rotate(-20 ${cx+rx-13} ${cy+14.4})" fill="#fff"/>`;
  } else if(kind==="jig"){
    const tail=c.tail||c.c, r=/tungsten/.test(v)?7.5:8.5;
    g+=halo(34,22,r,r)+`<g class="hk"><circle cx="34" cy="${22-r-2}" r="2"/></g><circle cx="34" cy="22" r="${r}" fill="${c.a}"${op}/><circle cx="30" cy="19" r="${r*.35}" fill="${mix(c.a,.6)}" opacity=".8"/>`;
    g+=deco(c,34,22,r*.75,r*.75)+eye(31,23,2.4);
    if(/hair|feather|marabou/.test(v)){ g+=`<g class="hk"><path d="M${34+r} 22 h24 q7 0 7 7 q0 5-5 5"/></g>`; for(let i=0;i<7;i++){const yy=14+i*2.6; g+=`<path d="M42 22 Q60 ${yy} 84 ${yy-2+i*.8}" fill="none" stroke="${i%2?c.b:tail}" stroke-width="2.2" stroke-linecap="round"/>`;} }
    else if(/plastic/.test(v)&&/tail/.test(v)){ // plastic-tail jig: short ribbed body plus a curly tail in its own color
      g+=`<g class="hk"><path d="M${34+r} 22 h20 q7 0 7 7 q0 5-5 5"/></g><path d="M41 17.5 h18 q5 0 5 4.5 q0 4.5-5 4.5 h-18z" fill="${c.a}"/>`;
      if(c.stripe) g+=[45,50,55,60].map(x=>`<path d="M${x} 18 v8" stroke="${c.stripe}" stroke-width="1.8" stroke-linecap="round"/>`).join("");
      g+=`<path d="M64 22 q10-11 17-2 q4 7-5 9 q-6 1-4-5" fill="none" stroke="${tail}" stroke-width="4.4" stroke-linecap="round"${c.clear?' opacity=".55"':""}/>`;
    }
    else if(/plastic/.test(v)){ g+=`<g class="hk"><path d="M${34+r} 22 h24 q7 0 7 7 q0 5-5 5"/></g><path d="M42 18 h22 q6 0 6 4 q0 4-6 4 h-22z" fill="${c.b}"/><path d="M68 22 q10-10 16-2 q4 6-4 8 q-6 1-4-4" fill="none" stroke="${c.b}" stroke-width="4" stroke-linecap="round"/>`+[46,51,56,61].map(x=>`<path d="M${x} 18v8" stroke="${mix(c.b,.5)}" stroke-width="1.2"/>`).join("")+(c.sparkle?deco({sparkle:true},56,22,10,3):""); }
    else { g+=`<g class="hk"><path d="M${34+r} 22 h24 q7 0 7 7 q0 5-5 5"/></g><path d="M66 31 c2-3 7-3 8 0 c1 3-1 6-4 6 c-3 0-5-3-4-6z" fill="#F4E9C8"/><path d="M67 33h6M67 35.5h6" stroke="#D9C79A" stroke-width=".9"/>`; }
  } else if(kind==="lipless"){
    g+=halo(50,22,32,13)+`<path d="M18 22 C20 10 40 6 62 8 C74 9 82 14 84 22 C78 31 60 38 40 36 C28 34 18 30 18 22Z" fill="${c.a}"${op}/><path d="M24 15 C34 8 56 6 70 9 C78 11 82 15 83 19 C70 16 46 16 24 15Z" fill="${c.b}"${op}/><path d="M26 30 C40 36 62 34 78 26 C64 36 40 38 26 30Z" fill="${c.c}"${op}/>`;
    if(c.head) g+=`<path d="M18 22 C20 12 28 8.6 36 8.2 L36 35.4 C28 34 18 30 18 22Z" fill="${c.head}"/>`;
    g+=deco(c,54,22,22,9)+`${eye(28,20,3.4)}<g class="hk"><circle cx="34" cy="9" r="2"/></g>${treble(44,36)}${treble(70,32)}`;
  } else if(kind==="rap"){
    const ry=9;
    g+=halo(42,22,27,ry)+`<path d="M16 22 C22 ${22-ry} 50 ${22-ry-1} 68 ${22-ry*.6} L70 22 L68 ${22+ry*.6} C50 ${22+ry+1} 22 ${22+ry} 16 22Z" fill="${c.a}"${op}/><path d="M20 ${22-ry*.5} C32 ${22-ry*1.1} 52 ${22-ry*1.1} 68 ${22-ry*.6} C52 ${22-ry*.2} 34 ${22-ry*.2} 20 ${22-ry*.5}Z" fill="${c.b}"/><path d="M20 ${22+ry*.45} C34 ${22+ry} 54 ${22+ry} 68 ${22+ry*.6} C54 ${22+ry*.5} 34 ${22+ry*.6} 20 ${22+ry*.45}Z" fill="${c.c}"/>`;
    g+=deco(c,44,22,20,ry*.8)+`<path d="M68 22 L84 12 L80 22 L84 32Z" fill="${c.b}" opacity=".8"/>${eye(24,21,2.8)}<g class="hk"><circle cx="40" cy="${22-ry-1.5}" r="2"/><path d="M16 22 q-6 0-6 6 q0 4 4 4"/><path d="M70 22 q2 7-3 9"/></g>${treble(44,22+ry)}`;
  } else if(kind==="live"){
    const hook=`<g class="hk"><circle cx="20" cy="16" r="2"/><path d="M22 16 h40 q10 0 10 10 q0 8-8 8 q-6 0-6-6"/></g>`;
    const grub=(x,col,line,head)=>`<path d="M${x} 9 c4 0 6 4 6 8 c0 4-2 7-6 7 c-4 0-6-3-6-7 c0-4 2-8 6-8z" fill="${col}"/>`+[13,17,21].map(y=>`<path d="M${x-5} ${y} h10" stroke="${line}" stroke-width=".9"/>`).join("")+`<circle cx="${x}" cy="10.5" r="1.4" fill="${head}"/>`;
    if(/minnow/.test(v)) g+=`<path d="M18 24 C24 15 48 13 64 20 L78 13 L75 24 L78 35 L64 28 C48 35 24 33 18 24Z" fill="#B9C3B0"/><path d="M22 20 C34 14 52 14 64 20 C50 18 34 18 22 20Z" fill="#6F7A60"/><path d="M22 28 C34 32 52 31 64 28 C50 30 34 30 22 28Z" fill="#F1F2E6"/>${eye(24,22.5,2.6)}<g class="hk"><path d="M48 6 v8 q0 6-5 6 q-4 0-4-4"/><circle cx="48" cy="4.5" r="1.8"/></g>`;
    else if(/crawler|nightcrawl/.test(v)) g+=hook+`<path d="M14 30 c8-10 16 6 24-4 s14 6 22-4 s12 2 18-2" fill="none" stroke="#B9645A" stroke-width="5.5" stroke-linecap="round"/><path d="M30 27.5 h6" stroke="#E7A79A" stroke-width="5.5" stroke-linecap="round"/>`;
    else if(/mousie/.test(v)) g+=hook+[40,52].map(x=>grub(x,"#EFE6CF","#D2C29A","#8A7A5A")+`<path d="M${x} 24 q1 6 -2 10" fill="none" stroke="#D2C29A" stroke-width="1.2" stroke-linecap="round"/>`).join("");
    else if(/wiggler/.test(v)) g+=hook+[40,52].map(x=>grub(x,"#C99A62","#8A6236","#5A3E22")+`<path d="M${x-6} 13 l-3 -2 M${x-6} 17 l-3 0 M${x+6} 13 l3 -2 M${x+6} 17 l3 0" stroke="#8A6236" stroke-width="1" stroke-linecap="round"/>`).join("");
    else { const n=/spike|maggot/.test(v)?3:2, col=n===3?"#F4EEDC":"#F4E3B8"; g+=hook; for(let i=0;i<n;i++) g+=grub(40+i*10,col,"#D2BE8A","#5A4A3A"); }
  }
  if(THEME==="natural"){ // same shapes, lit like real metal and paint: a soft highlight from the top left and a small shadow
    const f="lf"+(++uid);
    return `<svg viewBox="0 0 100 46" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><filter id="${f}" x="-15%" y="-25%" width="130%" height="160%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.5" result="b"/><feSpecularLighting in="b" surfaceScale="3.2" specularConstant=".85" specularExponent="16" lighting-color="#FFFFFF" result="s"><feDistantLight azimuth="225" elevation="48"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/><feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".6" k4="0" result="lit"/><feDropShadow in="lit" dx="0" dy="1.3" stdDeviation="1.1" flood-color="#1E2620" flood-opacity=".28"/></filter></defs><g filter="url(#${f})">${g}</g></svg>`;
  }
  return `<svg viewBox="0 0 100 46" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${g}</svg>`;
}
function fishSVG(name){
  if(FISHPIC[name]) return `<svg viewBox="0 0 100 50" aria-hidden="true"><image href="fish/${FISHPIC[name]}.png" x="0" y="2.7" width="100" height="44.6" preserveAspectRatio="xMidYMid meet"/></svg>`;
  const f=FISH[name]; const id="fc"+(++uid);
  if(!f||f.skunk) return `<svg viewBox="0 0 100 50" aria-hidden="true"><ellipse cx="50" cy="30" rx="30" ry="11" fill="#EAF4F5"/><ellipse cx="50" cy="29" rx="22" ry="7.5" fill="#2B5D6B"/><path d="M38 28 q6-3 12 0 q6 3 12 0" fill="none" stroke="#7FC2C7" stroke-width="1.6" stroke-linecap="round"/><g class="hk"><path d="M50 4 v18"/></g><text x="66" y="16" font-family="Fredoka, sans-serif" font-size="11" font-weight="600" fill="#7E95A0">z z</text></svg>`;
  const body="M10 25 C22 9 60 8 77 22 L77 28 C60 42 22 41 10 25Z";
  let pat="";
  switch(f.pat){
    case "perch": pat=[30,40,50,60,69].map(x=>`<path d="M${x} 10 q-3 9 0 20" fill="none" stroke="#3E6150" stroke-width="5" stroke-linecap="round"/>`).join(""); break;
    case "crappie": pat=[[30,18],[38,22],[46,16],[52,26],[60,20],[34,30],[44,31],[56,32],[64,27],[68,22],[26,24],[49,21]].map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="1.8" fill="#3C5961"/>`).join(""); break;
    case "bluegill": pat=[40,50,60].map(x=>`<path d="M${x} 11 q-2 9 0 18" fill="none" stroke="#1E6F69" stroke-width="3.5" opacity=".6" stroke-linecap="round"/>`).join("")+`<ellipse cx="31" cy="23" rx="3.4" ry="3" fill="${NAVY}"/>`; break;
    case "pike": pat=[[34,18],[44,16],[54,17],[64,19],[38,26],[49,25],[59,26],[69,25],[44,32],[56,33]].map(p=>`<ellipse cx="${p[0]}" cy="${p[1]}" rx="3.2" ry="1.6" fill="#E3EEC3"/>`).join(""); break;
    case "bass": pat=`<path d="M24 24 l8-2 6 3 7-3 7 3 7-3 7 3 8-2" fill="none" stroke="#2F4F2F" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`; break;
    case "pumpkin": pat=`<path d="M17 21 q4-2 8 0 M18 25 q4-2 8 0 M19 29 q4-2 8 0" fill="none" stroke="#1FA39A" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="31" cy="23" rx="3" ry="2.6" fill="#EF5A3C"/>`+[46,56,64].map(x=>`<path d="M${x} 13 q-2 8 0 16" fill="none" stroke="#C47A20" stroke-width="3" opacity=".5"/>`).join(""); break;
    case "tiger": pat=[32,40,48,56,64,71].map(x=>`<path d="M${x} 11 l-5 9 l5 9" fill="none" stroke="#4D5D3A" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`).join(""); break;
    case "smallie": pat=[34,44,54,64].map(x=>`<path d="M${x} 12 q-2 8 0 16" fill="none" stroke="#6A4A22" stroke-width="3.5" opacity=".6" stroke-linecap="round"/>`).join(""); break;
    case "musky": pat=[[32,17],[40,22],[47,15],[54,24],[61,18],[67,24],[36,28],[50,30],[63,29],[70,19]].map(p=>`<ellipse cx="${p[0]}" cy="${p[1]}" rx="2.4" ry="1.7" fill="#4D5D3A"/>`).join(""); break;
    case "walleye": pat=[36,48,60].map(x=>`<path d="M${x} 10 q-4 7 0 12" fill="none" stroke="#7C7038" stroke-width="5" opacity=".55" stroke-linecap="round"/>`).join(""); break;
  }
  const big=f.pat==="walleye";
  return `<svg viewBox="0 0 100 50" aria-hidden="true"><defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs>
  <path d="M34 13 C40 3 56 4 63 14 Z" fill="${f.fin}"/><path d="M40 37 C44 44 52 44 54 37 Z" fill="${f.fin}"/>
  <path d="M76 25 L93 11 C89 19 89 31 93 39 Z" fill="${f.tail}"/>${big?`<path d="M90 33 C89 35 90 37 93 39 L85 34Z" fill="#fff"/>`:""}
  <path d="${body}" fill="${f.body}"/>
  <g clip-path="url(#${id})"><path d="M8 18 C24 6 60 6 80 18 L80 10 L8 10Z" fill="${f.back}" opacity=".55"/>${pat}<path d="M14 29 C30 39 58 39 78 28 L78 44 L14 44Z" fill="${f.belly}"/></g>
  <path d="M30 26 C34 31 38 31 41 28" fill="none" stroke="${f.fin}" stroke-width="3" stroke-linecap="round"/>
  ${eye(21,22,big?4.4:3.6)}<path d="M10.5 25.5 h5" stroke="${NAVY}" stroke-width="1.3" stroke-linecap="round"/></svg>`;
}


/* ---------- on-phone storage (IndexedDB) ----------
   Like a small workbook that lives inside the app: a "catches" sheet with one row per pin, and a
   "kv" sheet of single settings (your edited tackle list, last lure, last lake). Every change is
   written straight away, so closing the app never loses anything. */
const DB=await new Promise((res,rej)=>{
  const r=indexedDB.open("bitebook",1);
  r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore("catches",{keyPath:"id"});d.createObjectStore("kv");};
  r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error);
});
function req(store,mode,fn){return new Promise((res,rej)=>{const t=DB.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>res(r.result);t.onerror=t.onabort=()=>rej(t.error||new Error("storage failed"));});}
const dbAll=()=>req("catches","readonly",s=>s.getAll());
const kvGet=k=>req("kv","readonly",s=>s.get(k));
const kvSet=(k,v)=>req("kv","readwrite",s=>s.put(v,k)).catch(storageError);
// only the fields that belong to a catch get stored (not screen-only flags like "moving")
const FIELDS=["id","lakeId","lakeName","x","y","lat","lon","band","depthTyped","species","len","wt","lure","variant","color","struct","bottom","notes","createdAt","updatedAt","gps","synced"];
function record(c){const o={};FIELDS.forEach(f=>{if(c[f]!==undefined)o[f]=c[f];});o.struct=[...(c.struct||[])];return o;}
async function persist(c){try{await req("catches","readwrite",s=>s.put(record(c)));askPersist();syncSoon();return true;}catch(e){storageError(e);return false;}}
async function unpersist(id){try{await req("catches","readwrite",s=>s.delete(id));
  // a pin already on the Google Sheet gets moved to its Ice Deleted tab on the next sync
  if(syncUrl&&syncMap[id]){syncDeleted=[...new Set([...syncDeleted,id])];kvSet("syncDeleted",syncDeleted);}
  if(syncMap[id]){delete syncMap[id];kvSet("syncMap",syncMap);}
  syncSoon();return true;}catch(e){storageError(e);return false;}}
function storageError(e){console.error(e);toast("Couldn't save to the phone. Is storage full?");}
// iPhones can clear website storage after a few weeks unused unless the app asks to keep it
let persistAsked=false;
async function askPersist(){if(persistAsked||!navigator.storage||!navigator.storage.persist)return;persistAsked=true;try{await navigator.storage.persist();}catch(_){}}
const newId=()=>(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,10));
/* Google Sheet sync state (the sync section further down does the work). The link is pasted into the
   "saved on phone" sheet once; it lives only on this phone, never in the app's code. */
const SYNC_RE=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/;
let syncUrl=(await kvGet("syncUrl").catch(()=>null))||null; if(syncUrl&&!SYNC_RE.test(syncUrl))syncUrl=null;
let syncMap=(await kvGet("syncMap").catch(()=>null))||{};          // pin id -> fingerprint of the version last sent
let syncDeleted=(await kvGet("syncDeleted").catch(()=>null))||[];   // pins deleted here, still to be moved on the Sheet
let syncTaps=(await kvGet("syncTaps").catch(()=>null))||{};         // season key -> how many counter taps have been sent
let syncInfo=(await kvGet("syncInfo").catch(()=>null))||{};         // { okAt, failAt, error }
let syncBusy=false,syncAgain=false,syncTimer=0;

/* ---------- load data ---------- */
let LAKES, SEED;
try{
  [LAKES,SEED]=await Promise.all([fetch("data/lakes.json").then(r=>{if(!r.ok)throw new Error(r.status);return r.json();}),fetch("data/tackle-seed.json").then(r=>{if(!r.ok)throw new Error(r.status);return r.json();})]);
}catch(e){
  $("#boot").innerHTML=`<b>Couldn't load the lake maps.</b><span>Open Bite Book once with signal so it can save them for offline use.</span>`;return;
}

/* Tackle list. The phone keeps its own copy so your renames, adds and deletes stick. "known" remembers
   every item the seed file has ever had, so when the seed file gains a new lure later, only the new one
   is added; things you renamed or deleted don't come back. */
const tkey=(...p)=>p.join("|");
function seedKeys(seed){const k=[];seed.categories.forEach(c=>{k.push(tkey(c.name));c.subcategories.forEach(s=>{k.push(tkey(c.name,s.name));s.colors.forEach(n=>k.push(tkey(c.name,s.name,n)));});});return k;}
let tackleState=await kvGet("tackle");
if(!tackleState){
  CATS=SEED.categories.map(c=>({name:c.name,subs:c.subcategories.map(s=>({name:s.name,colors:s.colors.slice()}))}));
  REVIEW=new Set(DEFAULT_REVIEW);
  tackleState={known:seedKeys(SEED)};
}else{
  CATS=tackleState.cats; REVIEW=new Set(tackleState.review||[]);
  const known=new Set(tackleState.known||[]);
  SEED.categories.forEach(sc=>{
    let k=CATS.find(c=>c.name===sc.name);
    if(!k&&!known.has(tkey(sc.name))){k={name:sc.name,subs:[]};CATS.push(k);}
    sc.subcategories.forEach(ss=>{
      if(!k)return; let s=k.subs.find(x=>x.name===ss.name);
      if(!s&&!known.has(tkey(sc.name,ss.name))){s={name:ss.name,colors:[]};k.subs.push(s);}
      if(s)ss.colors.forEach(n=>{if(!s.colors.includes(n)&&!known.has(tkey(sc.name,ss.name,n)))s.colors.push(n);});
    });
  });
  seedKeys(SEED).forEach(x=>known.add(x)); tackleState.known=[...known];
}
function saveTackle(){tackleState.cats=CATS;tackleState.review=[...REVIEW];return kvSet("tackle",tackleState);}
saveTackle();

/* ---------- map geometry ---------- */
const svg=$("#map");
let cur=null, levels=[], R=Math.random, draft=null, adjust=null;
function parseLevels(lake){return lake.contours.map(c=>({d:c.d,rings:c.p.split("Z").filter(s=>s.trim()).map(s=>s.replace("M","").split("L").map(t=>t.split(",").map(Number)))})).sort((a,b)=>a.d-b.d);}
function depClass(d){const t=[5,10,15,20,30,40,60];let k=0;while(k<t.length&&d>=t[k])k++;return k;}
const LAKE_FIRST={"Johanna":1,"Nokomis":1,"Phalen":1};  // official names read "Lake ___"
// each lake's display name comes from lakes-in-app.json (build-app.ps1 copies it in as "title");
// the fallback below only covers lakes.json files built before that existed
function lakeTitle(l){if(l.title)return l.title;return /^Bde /.test(l.name)?l.name:(LAKE_FIRST[l.name]?"Lake "+l.name:l.name+" Lake");}
function pip(x,y,r){let ins=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const xi=r[i][0],yi=r[i][1],xj=r[j][0],yj=r[j][1];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))ins=!ins;}return ins;}
function depthAt(x,y){let best=null;for(const l of levels){if(l.rings.some(r=>pip(x,y,r)))best=l.d;}return best;}
// a lake with only a shoreline (no DNR depth contours) has one level: no band to give, so depth stays blank
function band(d){if(d===null||levels.length<2)return null;const i=levels.findIndex(l=>l.d===d);return i<levels.length-1?`${d}–${levels[i+1].d} ft`:`${d}+ ft`;}
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
/* GPS <-> map. Each map file carries the projection used to draw it (same math as build-maps.ps1):
   east-west degrees are shortened by cos(latitude), then everything is scaled to pixels per km. */
const KM_PER_DEG=111.32;
function toMap(lake,lat,lon){const p=lake.projection;return{x:p.offX+(lon-p.lonMin)*KM_PER_DEG*p.cosLat*p.pxPerKm,y:p.offY+(p.latMax-lat)*KM_PER_DEG*p.pxPerKm};}
function toLatLon(lake,x,y){const p=lake.projection;return{lat:+(p.latMax-(y-p.offY)/(KM_PER_DEG*p.pxPerKm)).toFixed(6),lon:+(p.lonMin+(x-p.offX)/(KM_PER_DEG*p.cosLat*p.pxPerKm)).toFixed(6)};}
function onWater(lake,x,y){const shore=lake.contours.find(c=>c.d===0);if(!shore)return false;return shore.p.split("Z").filter(s=>s.trim()).some(s=>pip(x,y,s.replace("M","").split("L").map(t=>t.split(",").map(Number))));}

function drawMap(){
  const W=360,H=440; let s="";
  s+=`<rect class="land" x="-200" y="-200" width="${W+400}" height="${H+400}"/>`;
  for(let i=0;i<14;i++){const x=R()*W,y=R()*H;if(depthAt(x,y)===null)s+=`<ellipse class="drift" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(14+R()*22).toFixed(1)}" ry="${(3+R()*3).toFixed(1)}"/>`;}
  const shore=cur.contours.find(c=>c.d===0).p;
  s+=`<defs><clipPath id="lakeClip"><path d="${shore}"/></clipPath></defs>`;
  levels.forEach((l,i)=>{const p=cur.contours.find(c=>c.d===l.d).p;s+=`<path class="dep${depClass(l.d)}" d="${p}"/>`;if(i>0)s+=`<path class="cline" d="${p}"/>`;});
  // ice cracks
  let cr="";for(let i=0;i<7;i++){let x=40+R()*280,y=60+R()*320,d=`M${x.toFixed(1)} ${y.toFixed(1)}`;for(let k=0;k<4;k++){x+=(R()-.5)*40;y+=(R()-.5)*26;d+=` L${x.toFixed(1)} ${y.toFixed(1)}`;}cr+=`<path class="crack" d="${d}"/>`;}
  s+=`<g clip-path="url(#lakeClip)">${cr}</g>`;
  s+=`<path class="shore" d="${shore}"/>`;
  // depth labels
  const maxC=levels[levels.length-1].d;
  const placed=[];
  levels.forEach(l=>{if(l.d===0||(maxC>30&&l.d%10!==0))return;const r=l.rings.reduce((a,b)=>b.length>a.length?b:a);
    for(const f of [.3,.55,.8,.1,.42,.67,.92]){const p=r[Math.floor(r.length*f)];if(placed.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<17))continue;placed.push(p);s+=`<text class="dlabel" x="${p[0].toFixed(1)}" y="${(p[1]+3).toFixed(1)}" text-anchor="middle">${l.d}</text>`;break;}});
  // trees on shore
  let trees=[];for(let i=0;i<600&&trees.length<34;i++){const x=8+R()*(W-16),y=14+R()*(H-28);const near=[[0,0],[10,0],[-10,0],[0,10],[0,-12]].every(o=>depthAt(x+o[0],y+o[1])===null);if(!near)continue;let close=false;for(let a=0;a<360;a+=45){if(depthAt(x+Math.cos(a*Math.PI/180)*28,y+Math.sin(a*Math.PI/180)*28)!==null){close=true;break;}}if(close&&!trees.some(t=>Math.hypot(t[0]-x,t[1]-y)<15))trees.push([x,y]);}
  // trees shrink a little as you zoom (.tsc), so the shore doesn't turn into a wall of giant pines
  trees.sort((a,b)=>a[1]-b[1]).forEach(([x,y],i)=>{const k=.8+R()*.5;s+=`<g class="tree" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="tsc"><g transform="scale(${k.toFixed(2)})"><rect class="trunk" x="-1.4" y="2" width="2.8" height="5"/><path class="${i%3?"tree-a":"tree-b"}" d="M0 -14 L8 3 L-8 3Z"/><path d="M0 -14 L-8 3 L-3 3Z" fill="#fff" opacity=".22"/><path d="M-2.6 -8.5 L0 -14 L2.6 -8.5 Q0 -7.5 -2.6 -8.5Z" fill="#fff"/></g></g></g>`;});
  s+=`<g id="pins"></g><g id="me"></g>`;
  svg.innerHTML=s;
}

/* ---------- zoom & pan ----------
   The map is one drawing in a 360 x 440 box. Zooming just shows a smaller window of it (the SVG viewBox),
   like zooming a picture. Pins, labels and lines are counter-scaled with CSS variables so they stay the same
   size on screen. */
const VB={w:360,h:440}, ZMAX=8;
let view={x:0,y:0,w:VB.w,h:VB.h};
const zoomLevel=()=>VB.w/view.w;
function clampView(v){const w=Math.min(VB.w,Math.max(VB.w/ZMAX,v.w)),h=w*VB.h/VB.w;return{x:Math.min(VB.w-w,Math.max(0,v.x)),y:Math.min(VB.h-h,Math.max(0,v.y)),w,h};}
function svgPointXY(cx,cy){const pt=svg.createSVGPoint();pt.x=cx;pt.y=cy;return pt.matrixTransform(svg.getScreenCTM().inverse());}
function screenScale(){const r=svg.getBoundingClientRect();return Math.min(r.width/view.w,r.height/view.h);}
// a view of width w where map point (ax,ay) sits under screen point (mx,my)
function viewAnchored(ax,ay,mx,my,w){const r=svg.getBoundingClientRect();w=Math.min(VB.w,Math.max(VB.w/ZMAX,w));const h=w*VB.h/VB.w,s=Math.min(r.width/w,r.height/h),ox=(r.width-w*s)/2,oy=(r.height-h*s)/2;return clampView({x:ax-(mx-r.left-ox)/s,y:ay-(my-r.top-oy)/s,w,h});}
function applyView(){
  svg.setAttribute("viewBox",`${view.x.toFixed(2)} ${view.y.toFixed(2)} ${view.w.toFixed(2)} ${view.h.toFixed(2)}`);
  const z=zoomLevel();
  svg.style.setProperty("--z",z.toFixed(3)); svg.style.setProperty("--ps",(1/z).toFixed(4)); svg.style.setProperty("--ts",(1/Math.sqrt(z)).toFixed(4));
  $("#zLabel").textContent=(Math.round(z*10)/10)+"×";
  $("#zIn").disabled=z>=ZMAX-0.01; $("#zOut").disabled=z<=1.01; $("#zFit").disabled=z<=1.01;
  // scale bar in feet: pick a round distance that draws 36-96 px long
  const s=screenScale(); if(!cur||!s) return;
  const ftPerPx=3280.84/(cur.projection.pxPerKm*s);
  let pick=[25,50,100,200,500,1000,2000,5000].filter(f=>f/ftPerPx<=96).pop()||25;
  $("#scaleLine").style.width=(pick/ftPerPx).toFixed(1)+"px"; $("#scaleTxt").textContent=pick.toLocaleString()+" ft";
}
function zoomBy(f,mx,my){
  const r=svg.getBoundingClientRect(); let a;
  if(mx===undefined){ // buttons: zoom around the pin you're moving, otherwise around the middle
    mx=r.left+r.width/2; my=r.top+r.height/2;
    a=adjust?{x:adjust.target.x,y:adjust.target.y}:svgPointXY(mx,my);
  } else a=svgPointXY(mx,my);
  view=viewAnchored(a.x,a.y,mx,my,view.w/f); applyView();
}
function fitView(){view={x:0,y:0,w:VB.w,h:VB.h};applyView();}
$("#zIn").addEventListener("click",()=>zoomBy(2));
$("#zOut").addEventListener("click",()=>zoomBy(.5));
$("#zFit").addEventListener("click",fitView);
window.addEventListener("resize",applyView);

/* ---------- state ---------- */
const catches=(await dbAll()).sort((a,b)=>(a.createdAt||"").localeCompare(b.createdAt||""));
let lastLure=(await kvGet("lastLure"))||{lure:null,variant:null,color:null};

function pinSVG(c,drop){
  const f=FISH[c.species]; const skunk=!f||f.skunk; const inner=skunk?"#9FB3BA":(f?f.body:"#fff"); const active=c.temp||c.moving;
  // .psc counter-scales the pin so it stays the same size on screen at any zoom
  return `<g class="pin${active?" active":""}" data-id="${c.id}" transform="translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})"><g class="psc"><g${drop?' class="drop"':""}>${active?'<circle class="tipring" cx="0" cy="0" r="8"/>':""}<g transform="scale(.85)"><ellipse cx="0" cy="0" rx="6" ry="2.2" fill="#1E2A3A" opacity=".25"/><path class="body" d="M0 0 C-9 -11 -12 -16 -12 -23 A12 12 0 1 1 12 -23 C12 -16 9 -11 0 0Z" fill="${active?"#EF5A3C":(skunk?"#5A6B78":"#F6B731")}"/><circle cx="0" cy="-23" r="7" fill="${c.species?inner:"#fff"}" stroke="#fff" stroke-width="1.5"/></g></g></g></g>`;
}
function renderPins(dropDraft){
  const g=$("#pins");
  const mine=catches.filter(c=>c.lakeId===cur.id).sort((a,b)=>(a.moving?1:0)-(b.moving?1:0)); // the pin being moved draws on top
  g.innerHTML=mine.map(c=>pinSVG(c,false)).join("")+(draft?pinSVG(Object.assign({},draft,{id:"draft",temp:true}),!!dropDraft):"");
  setTimeout(()=>g.querySelectorAll(".drop").forEach(d=>d.removeAttribute("class")),600); // never leave a pin mid-drop if animation stalls
}
function sizeText(c){return (c.len?` · ${c.len}"`:"")+(c.wt?` · ${c.wt} lb`:"");}
// the badge: catches saved on the phone, or, once the Google Sheet is connected, whether it's caught up
function setSync(){
  const n=catches.length,p=$("#syncPill");p.classList.remove("ok","wait");
  if(!syncUrl){$("#syncText").textContent=n?`${n} saved on phone`:"Saved on phone";p.classList.toggle("ok",n>0);}
  else{const w=syncWaiting();$("#syncText").textContent=syncBusy?"Syncing…":w?`${w} to sync`:"Synced to Sheet";p.classList.add(w&&!syncBusy?"wait":"ok");}
  const st=$("#gsStat");if(st)st.textContent=syncStatus();
}

/* ---------- toast ---------- */
var toastT;
function toast(msg){let t=$("#screen .toast");if(t)t.remove();t=document.createElement("div");t.className="toast";t.textContent=msg;$("#screen").appendChild(t);clearTimeout(toastT);toastT=setTimeout(()=>t.remove(),2200);}

/* ---------- sheet ---------- */
function timeLabel(iso){const d=iso?new Date(iso):new Date(),y=d.getFullYear()!==new Date().getFullYear();return d.toLocaleDateString(undefined,y?{month:"short",day:"numeric",year:"numeric"}:{month:"short",day:"numeric"})+" · "+d.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});}
/* ---------- drop + fine-tune ----------
   Dropping a pin starts "adjust" mode: drag anywhere on the map and the pin moves by the same amount,
   so your thumb never covers the tip. It stops at the shoreline. */
function startDrop(x,y,gps){
  closeDetail(); $("#hint").hidden=true;
  draft={x,y,species:null,len:"",wt:"",...stillInList(lastLure),struct:new Set(),bottom:null,notes:"",depthTyped:"",gps:gps||null,createdAt:new Date().toISOString()};
  enterAdjust(draft,"new",true);
}
// editing a saved catch reuses the same form: the draft starts as a copy and replaces the original on save
function startEdit(c){
  closeDetail();
  draft=Object.assign({},c,{struct:new Set(c.struct||[]),editingId:c.id,opened:true});
  openSheet();
}
function enterAdjust(target,kind,drop){
  adjust={target,kind,orig:{x:target.x,y:target.y}};
  if(kind==="move")target.moving=true;
  renderPins(drop);
  $("#fabRow").hidden=true;
  const old=$("#screen .adjustbar");if(old)old.remove();
  const bar=document.createElement("div");bar.className="adjustbar";bar.setAttribute("role","region");bar.setAttribute("aria-label","Fine-tune pin");
  const okLabel=kind==="move"?"Save spot":(target.opened?"Back to catch ›":"Log catch ›");
  const acc=target.gps&&kind==="new"&&!target.opened?`<p class="gpsacc">GPS put you here, give or take ${Math.round(target.gps.acc*3.281)} ft.</p>`:"";
  bar.innerHTML=`<div class="ab-top"><b>${kind==="move"?"Move this pin":"Fine-tune your pin"}</b><span id="abDepth"></span></div>${acc}<p>Drag anywhere on the map to nudge it, or tap where it should go. Pinch or tap + to zoom in.</p><div class="ab-btns"><button class="btn btn-ghost" type="button" id="abCancel">Cancel</button><button class="btn btn-save" type="button" id="abOk">${okLabel}</button></div>`;
  $("#viewMap").appendChild(bar);
  bar.querySelector("#abCancel").addEventListener("click",cancelAdjust);
  bar.querySelector("#abOk").addEventListener("click",confirmAdjust);
  updateAdjustBar();
}
function updateAdjustBar(){const el=$("#abDepth");if(el&&adjust){const b=band(depthAt(adjust.target.x,adjust.target.y));el.textContent=b?"~"+b:"";}}
function positionPin(){
  const t=adjust.target, id=t===draft?"draft":t.id, el=svg.querySelector(`.pin[data-id="${id}"]`);
  if(el)el.setAttribute("transform",`translate(${t.x.toFixed(1)} ${t.y.toFixed(1)})`);
  updateAdjustBar();
}
function nudgePin(du,dv){
  const t=adjust.target, nx=t.x+du, ny=t.y+dv;
  if(depthAt(nx,ny)!==null){t.x=nx;t.y=ny;}            // stay on the ice:
  else if(depthAt(nx,t.y)!==null){t.x=nx;}             // slide along the shoreline
  else if(depthAt(t.x,ny)!==null){t.y=ny;}             // instead of stopping dead
  positionPin();
}
function exitAdjust(){adjust=null;const b=$("#screen .adjustbar");if(b)b.remove();$("#fabRow").hidden=false;}
function cancelAdjust(){
  if(!adjust)return; const a=adjust;
  if(a.kind==="move"){a.target.x=a.orig.x;a.target.y=a.orig.y;a.target.moving=false;exitAdjust();renderPins();}
  else if(a.target.opened){a.target.x=a.orig.x;a.target.y=a.orig.y;exitAdjust();renderPins();openSheet();} // back to the form, pin where it was
  else{draft=null;exitAdjust();renderPins();}
}
function confirmAdjust(){
  const a=adjust; if(!a)return;
  if(a.kind==="move"){
    const c=a.target; c.moving=false; c.band=band(depthAt(c.x,c.y)); Object.assign(c,toLatLon(cur,c.x,c.y)); c.updatedAt=new Date().toISOString(); c.synced=false;
    exitAdjust(); renderPins(); renderLog();
    persist(c).then(ok=>{if(ok)toast("Pin moved · saved on phone");});
  } else { exitAdjust(); renderPins(); openSheet(); }
}
document.addEventListener("keydown",e=>{ // arrow keys nudge too (keyboard users, and handy on a computer)
  if(!adjust)return; const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]; if(!k)return;
  e.preventDefault(); const s=screenScale()||1; nudgePin(k[0]*3/s,k[1]*3/s);
});

/* ---------- the catch form: a tap-through, one question per screen ----------
   Fish → lure type → version → color → spot (depth, structure, bottom) → size and notes → check and save.
   Tapping a choice moves straight on, so a usual catch is a few taps. Everything after the fish can be
   skipped, and "Save now" works from any screen once a fish is picked. Editing a saved catch opens on the
   check screen; each row there jumps to its question and comes back. Big targets, because of gloves. */
const WSTEPS={fish:1,type:2,version:2,color:2,spot:3,size:4,review:5}, WGROUPS=["Fish","Lure","Spot","Size","Save"];
let wiz=null; // {step, hist:[steps to go Back through], jump:step opened from the check screen, last:last lure, dir}
function openSheet(){
  closeDetail();
  draft.band=band(depthAt(draft.x,draft.y));
  const resume=wiz&&draft.opened; // coming back from "Move the pin": pick up on the same screen
  if(!resume)wiz={step:draft.editingId?"review":"fish",hist:[],jump:null,dir:1,
    last:!draft.editingId&&draft.lure?{lure:draft.lure,variant:draft.variant,color:draft.color}:null};
  draft.opened=true;
  const scr=$("#screen");
  const scrim=document.createElement("div");scrim.className="scrim"; // no tap-to-close: a gloved bump shouldn't lose a catch
  const sh=document.createElement("div");sh.className="sheet wiz";sh.setAttribute("role","dialog");sh.setAttribute("aria-label",draft.editingId?"Edit catch":"Log a catch");
  sh.innerHTML=`<div class="sheet-head"><div class="grab"></div><div class="whead"><div class="wprog" id="wProg"></div><button class="linkbtn" type="button" id="wSaveNow" hidden>Save now</button><button class="wx" type="button" id="wClose" aria-label="Close">×</button></div><h3 id="wTitle" tabindex="-1"></h3><div class="sub" id="wSub"></div></div><div class="sheet-body" id="wBody"></div><div class="sheet-foot"><button class="btn btn-ghost" type="button" id="wBack">Back</button><button class="btn btn-save" type="button" id="wNext">Next ›</button></div>`;
  scr.appendChild(scrim);scr.appendChild(sh);
  sh.querySelector("#wClose").addEventListener("click",e=>closeWizard(e.currentTarget));
  sh.querySelector("#wSaveNow").addEventListener("click",saveSheet);
  sh.querySelector("#wBack").addEventListener("click",wizBack);
  sh.querySelector("#wNext").addEventListener("click",()=>{if(wiz.step==="review")saveSheet();else goStep(nextAfter(wiz.step));});
  renderStep();
}
// closing a new catch that already has a fish takes two taps
function closeWizard(b){
  if(draft&&draft.species&&!draft.editingId&&!b.dataset.armed){b.dataset.armed="1";b.textContent="Discard this catch?";setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.textContent="×";}},4000);return;}
  cancelSheet();
}
function nextAfter(st){
  let n;
  if(st==="fish")n="type";
  else if(st==="type")n=draft.lure?"version":"spot";
  else if(st==="version"){const s=draft.variant?subBy(draft.lure,draft.variant):null;n=s&&s.colors.length?"color":"spot";}
  else if(st==="color")n="spot";
  else if(st==="spot")n=draft.species==="No bite"?"review":"size";
  else n="review";
  if(wiz.jump&&WSTEPS[n]!==WSTEPS[wiz.jump])n="review"; // opened from the check screen: go back there once that question is done
  return n;
}
function goStep(n,fromReview){
  if(!wiz||n===wiz.step)return;
  wiz.hist.push(wiz.step);wiz.dir=1;
  if(fromReview)wiz.jump=n;
  if(n==="review"){wiz.jump=null;const i=wiz.hist.indexOf("review");if(i>=0)wiz.hist.length=i;} // Back from the check screen never loops through old jumps
  wiz.step=n;renderStep();
}
function wizBack(){
  if(!wiz.hist.length){closeWizard($("#wClose"));return;}
  wiz.step=wiz.hist.pop();wiz.dir=-1;if(wiz.step==="review")wiz.jump=null;renderStep();
}
// a tap on a choice shows it picked for a moment, then moves on
function autoNext(){const at=wiz.step;setTimeout(()=>{if(wiz&&wiz.step===at&&!lureEdit)goStep(nextAfter(at));},170);}
function firstNum(s){const m=String(s||"").match(/\d+(\.\d+)?/);return m?+m[0]:null;}
function renderStep(){
  const sh=$("#screen .sheet.wiz");if(!sh)return;
  lureEdit=false;editing=null;
  const st=wiz.step,g=WSTEPS[st],editingOld=!!draft.editingId,body=sh.querySelector("#wBody");
  sh.querySelector("#wProg").innerHTML=`<span class="wdots" aria-hidden="true">${WGROUPS.map((n,i)=>`<i class="${i+1<g?"done":i+1===g?"on":""}"></i>`).join("")}</span><span class="wstep">${g} of 5 · ${WGROUPS[g-1]}</span>`;
  const sn=sh.querySelector("#wSaveNow");sn.hidden=!draft.species||st==="review";sn.textContent=editingOld?"Save":"Save now";
  const k=draft.lure?catBy(draft.lure):null;
  const T={
    fish:["What did you catch?",`From the DNR survey of ${escapeHTML(cur.name)}`],
    type:["What were they on?","Tap a lure type"],
    version:["Which one?",escapeHTML(draft.lure||"")],
    color:["What color?",escapeHTML(draft.variant||"")],
    spot:["Where was it?",draft.band?`The map says <b>~${draft.band}</b> here`:"No map depth at this spot"],
    size:["How big?","All optional"],
    review:[editingOld?"Edit catch":"Check and save",[timeLabel(draft.createdAt),draft.gps?`From GPS ±${Math.round(draft.gps.acc*3.281)} ft`:""].filter(Boolean).join(" · ")]
  }[st];
  sh.querySelector("#wTitle").textContent=T[0];sh.querySelector("#wSub").innerHTML=T[1];
  let h="";
  if(st==="fish")h=`<div class="wgrid" id="spRow"></div>`;
  else if(st==="type")h=(wiz.last&&catBy(wiz.last.lure)?`<button class="wlast" type="button" id="wLast">${lureSVG(wiz.last.lure,wiz.last.variant||"",wiz.last.color||firstColor(catBy(wiz.last.lure)))}<span><small>Same as last time</small><b>${escapeHTML(wiz.last.variant||wiz.last.lure)}</b>${escapeHTML(wiz.last.color||"")}</span><i>›</i></button>`:"")
    +`<div class="wgrid" id="typeRow"></div>`+(draft.lure?`<button class="gslink wcenter" type="button" id="wNoLure">Don't record a lure</button>`:"");
  else if(st==="version"||st==="color")h=`<div class="lure-preview" id="lurePrev"></div><div class="wrowhead"><span>${st==="version"?"Versions":"Colors"} you own</span><button class="linkbtn" type="button" id="lureEditBtn" aria-pressed="false">Edit list</button></div><div class="${st==="version"?"wlist":"wswatches"}" id="${st==="version"?"varRow":"colRow"}"></div><div class="lure-editor" id="lureEditor" hidden></div>`;
  else if(st==="spot")h=`<div class="wsec"><div class="flabel">Depth<small>${draft.band?"Leave blank to use the map's depth":"Type it, or tap − and +"}</small></div><div class="stepper"><button class="tbtn minus" type="button" id="dMinus" aria-label="Shallower">−</button><label class="stepval" for="fDepth"><input id="fDepth" inputmode="decimal" autocomplete="off" placeholder="${draft.band?escapeHTML(draft.band.replace(" ft","")):"–"}" value="${escapeHTML(draft.depthTyped)}"><span>ft</span></label><button class="tbtn plus" type="button" id="dPlus" aria-label="Deeper">+</button></div></div>
    <div class="wsec"><div class="flabel">Structure<small>Pick any that fit</small></div><div class="wwrap" id="stRow"></div></div>
    <div class="wsec"><div class="flabel">Bottom</div><div class="wwrap" id="btRow"></div></div>`+(editingOld?"":`<button class="gslink wcenter" type="button" id="wMove">Move the pin</button>`);
  else if(st==="size")h=`<div class="wsize"><label for="fLen">Length<span class="bigin"><input id="fLen" inputmode="decimal" autocomplete="off" placeholder="–" value="${escapeHTML(draft.len)}"><em>in</em></span></label><label for="fWt">Weight<span class="bigin"><input id="fWt" inputmode="decimal" autocomplete="off" placeholder="–" value="${escapeHTML(draft.wt)}"><em>lb</em></span></label></div>
    <div class="notes"><label for="fNotes">Notes<textarea id="fNotes" placeholder="Marks on the flasher, jigging cadence, how it hit…">${escapeHTML(draft.notes)}</textarea></label></div>`;
  else{
    const depth=draft.depthTyped?`${draft.depthTyped} ft (you)`:(draft.band?`~${draft.band} (map)`:"Not recorded");
    const size=[draft.len?draft.len+'"':"",draft.wt?draft.wt+" lb":""].filter(Boolean).join(" · ");
    const rows=[["fish","Fish",draft.species?`${fishSVG(draft.species)}${escapeHTML(draft.species)}`:"Pick one"],
      ["type","Lure",draft.lure?escapeHTML(`${draft.lure} › ${lureText(draft)}`):"Not recorded"],
      ["spot","Depth",escapeHTML(depth)],
      ["spot","Structure",escapeHTML([[...draft.struct].join(", "),draft.bottom].filter(Boolean).join(" · "))||"Not recorded"]];
    if(draft.species!=="No bite")rows.push(["size","Size",size||"Not recorded"]);
    rows.push(["size","Notes",draft.notes?escapeHTML(draft.notes):"None"]);
    h=(FISHPIC[draft.species]?`<div class="wrevhero" aria-hidden="true">${fishSVG(draft.species)}</div>`:"")+`<div class="wrevs">${rows.map(r=>`<button class="wrev${r[2]==="Not recorded"||r[2]==="None"?" empty":""}" type="button" data-go="${r[0]}"><span class="k">${r[1]}</span><span class="v">${r[2]}</span><i>›</i></button>`).join("")}</div>`+(editingOld?"":`<button class="gslink wcenter" type="button" id="wMove">Move the pin</button>`);
  }
  body.innerHTML=`<div class="wpane${wiz.dir<0?" back":""}">${h}</div>`;body.scrollTop=0;
  // wire up this screen
  if(st==="fish")buildSpecies();
  if(st==="type"){
    buildTypes();
    const l=body.querySelector("#wLast");if(l)l.addEventListener("click",()=>{Object.assign(draft,stillInList(wiz.last));goStep(nextAfter("color"));});
    const n=body.querySelector("#wNoLure");if(n)n.addEventListener("click",()=>{draft.lure=draft.variant=draft.color=null;goStep(nextAfter("type"));});
  }
  if(st==="version"||st==="color"){body.querySelector("#lureEditBtn").addEventListener("click",()=>{lureEdit=!lureEdit;editing=null;refreshLure();});refreshLure();}
  if(st==="spot"){
    const inp=body.querySelector("#fDepth");
    inp.addEventListener("input",()=>{draft.depthTyped=inp.value.trim();updateFoot();});
    const step=d=>{const base=firstNum(inp.value)??firstNum(draft.band)??10;const v=Math.max(0,Math.round(base)+(inp.value.trim()?d:0)); /* the first tap starts from the map depth */inp.value=v;draft.depthTyped=String(v);updateFoot();};
    body.querySelector("#dMinus").addEventListener("click",()=>step(-1));
    body.querySelector("#dPlus").addEventListener("click",()=>step(1));
    body.querySelector("#stRow").innerHTML=STRUCT.map(s=>`<button class="chip" type="button" aria-pressed="${draft.struct.has(s)}" data-s="${s}">${s}</button>`).join("");
    body.querySelectorAll("#stRow .chip").forEach(b=>b.addEventListener("click",()=>{const s=b.dataset.s;if(draft.struct.has(s))draft.struct.delete(s);else draft.struct.add(s);b.setAttribute("aria-pressed",draft.struct.has(s));updateFoot();}));
    body.querySelector("#btRow").innerHTML=BOTTOM.map(s=>`<button class="chip" type="button" aria-pressed="${draft.bottom===s}" data-b="${s}">${s}</button>`).join("");
    body.querySelectorAll("#btRow .chip").forEach(b=>b.addEventListener("click",()=>{draft.bottom=draft.bottom===b.dataset.b?null:b.dataset.b;body.querySelectorAll("#btRow .chip").forEach(o=>o.setAttribute("aria-pressed",o.dataset.b===draft.bottom));updateFoot();}));
  }
  if(st==="size"){
    body.querySelector("#fLen").addEventListener("input",e=>{draft.len=e.target.value.trim();updateFoot();});
    body.querySelector("#fWt").addEventListener("input",e=>{draft.wt=e.target.value.trim();updateFoot();});
    body.querySelector("#fNotes").addEventListener("input",e=>{draft.notes=e.target.value.trim();updateFoot();});
  }
  if(st==="review")body.querySelectorAll(".wrev").forEach(b=>b.addEventListener("click",()=>goStep(b.dataset.go,true)));
  const mv=body.querySelector("#wMove");if(mv)mv.addEventListener("click",()=>{closeSheet();enterAdjust(draft,"new",false);});
  updateFoot();
  if(st==="fish"&&!draft.species)setTimeout(()=>{const f=body.querySelector(".card-chip");if(f)f.focus({preventScroll:true});},50);
}
// footer: Back (or Cancel on the first screen), and Next, Skip or Save depending on what's picked
function updateFoot(){
  const sh=$("#screen .sheet.wiz");if(!sh||!wiz)return;
  const st=wiz.step,back=sh.querySelector("#wBack"),next=sh.querySelector("#wNext");
  back.textContent=wiz.hist.length?"Back":"Cancel";
  if(st==="review"){next.hidden=false;next.classList.remove("skip");next.classList.add("final");next.textContent=draft.editingId?"Save changes":"Save catch";return;}
  next.classList.remove("final");next.hidden=st==="fish"&&!draft.species;
  const picked={fish:!!draft.species,type:!!draft.lure,version:!!draft.variant,color:!!draft.color,spot:!!(draft.depthTyped||draft.struct.size||draft.bottom),size:!!(draft.len||draft.wt||draft.notes)}[st];
  next.textContent=picked?"Next ›":"Skip ›";
  next.classList.toggle("skip",!picked);
}
function buildSpecies(){
  // an edited catch keeps its species even if it isn't on this lake's DNR list
  const list=speciesFor(cur); if(draft.species&&!list.includes(draft.species))list.unshift(draft.species);
  const row=$("#spRow");if(!row)return;
  row.innerHTML=list.map(s=>`<button class="card-chip" type="button" aria-pressed="${draft.species===s}" data-sp="${s}">${fishSVG(s)}<span>${s}</span></button>`).join("");
  row.querySelectorAll(".card-chip").forEach(b=>b.addEventListener("click",()=>{draft.species=b.dataset.sp;row.querySelectorAll(".card-chip").forEach(o=>o.setAttribute("aria-pressed",o.dataset.sp===draft.species));updateFoot();autoNext();}));
}
// last lure only carries over if it's still in your list (you might have renamed or deleted it since)
function stillInList(l){
  const s=l.lure&&l.variant?subBy(l.lure,l.variant):null;
  if(!s)return{lure:l.lure&&catBy(l.lure)?l.lure:null,variant:null,color:null};
  return{lure:l.lure,variant:l.variant,color:l.color&&s.colors.includes(l.color)?l.color:null};
}
let lureEdit=false, editing=null; // editing = {level:"sub"|"color", name}
function buildTypes(){
  const row=$("#typeRow");if(!row)return;
  // icon color: the first color in that type that isn't white or clear, so it shows up on the light chip
  const iconColor=k=>{for(const s of k.subs)for(const n of s.colors){const a=lureColor(n).a;if(a!==HUE.white&&a!==HUE.clear)return[s.name,n];}return[k.subs[0]?k.subs[0].name:"",firstColor(k)];};
  row.innerHTML=CATS.map(k=>`<button class="card-chip" type="button" aria-pressed="${draft.lure===k.name}" data-t="${escapeHTML(k.name)}">${lureSVG(k.name,...iconColor(k))}<span>${escapeHTML(k.name)}</span></button>`).join("");
  row.querySelectorAll(".card-chip").forEach(b=>b.addEventListener("click",()=>{if(draft.lure!==b.dataset.t){draft.lure=b.dataset.t;draft.variant=null;draft.color=null;}row.querySelectorAll(".card-chip").forEach(o=>o.setAttribute("aria-pressed",o.dataset.t===draft.lure));updateFoot();autoNext();}));
}
function refreshLure(){buildVariants();buildColors();buildEditor();buildPreview();updateFoot();}
function buildVariants(){
  const row=$("#varRow");if(!row)return;
  const k=catBy(draft.lure);if(!k){row.innerHTML="";return;}
  row.innerHTML=k.subs.map(s=>`<button class="chip${lureEdit?" editing":""}" type="button" aria-pressed="${draft.variant===s.name}" data-v="${escapeHTML(s.name)}">${escapeHTML(s.name)}${s.colors.length&&!lureEdit?`<small>${s.colors.length} color${s.colors.length>1?"s":""}</small>`:""}</button>`).join("")
    +(lureEdit?`<button class="chip add" type="button" data-add="sub">+ Add version</button>`:(k.subs.length?"":`<span class="empty-row">Nothing in ${escapeHTML(k.name)} yet. Tap Edit list to add one.</span>`));
  row.querySelectorAll("button[data-v]").forEach(b=>b.addEventListener("click",()=>{
    if(lureEdit){editing={level:"sub",name:b.dataset.v};buildEditor();return;}
    if(draft.variant!==b.dataset.v){draft.variant=b.dataset.v;draft.color=null;}
    row.querySelectorAll("button[data-v]").forEach(o=>o.setAttribute("aria-pressed",o.dataset.v===draft.variant));buildPreview();updateFoot();autoNext();
  }));
  const add=row.querySelector("[data-add]");if(add)add.addEventListener("click",()=>{editing={level:"sub",name:"",add:true};buildEditor();});
}
function buildColors(){
  const row=$("#colRow");if(!row)return;
  const s=draft.lure&&draft.variant?subBy(draft.lure,draft.variant):null;
  if(!s){row.innerHTML="";return;}
  row.innerHTML=s.colors.map(n=>`<button class="swatch${lureEdit?" editing":""}" type="button" aria-pressed="${draft.color===n}" data-c="${escapeHTML(n)}">${REVIEW.has(s.name+"|"+n)?`<em class="rv" title="Unsure from your photo">?</em>`:""}<i style="${swatchStyle(lureColor(n))}"></i>${escapeHTML(n)}</button>`).join("")
    +(lureEdit?`<button class="swatch add" type="button" data-add="color"><i></i>+ Add color</button>`:(s.colors.length?"":`<span class="empty-row">No colors for this one. Tap Edit list to add one.</span>`));
  row.querySelectorAll("button[data-c]").forEach(b=>b.addEventListener("click",()=>{
    if(lureEdit){editing={level:"color",name:b.dataset.c};buildEditor();return;}
    draft.color=b.dataset.c;row.querySelectorAll("button[data-c]").forEach(o=>o.setAttribute("aria-pressed",o.dataset.c===draft.color));buildPreview();updateFoot();autoNext();
  }));
  const add=row.querySelector("[data-add]");if(add)add.addEventListener("click",()=>{editing={level:"color",name:"",add:true};buildEditor();});
}
/* Edit list: add, rename or delete a version or color, saved on the phone straight away.
   A rename also relabels catches already logged with it (the usual reason to rename is fixing a
   misidentified color). A delete only takes it out of the picker; past catches keep their name. */
function buildEditor(){
  const box=$("#lureEditor"),btn=$("#lureEditBtn");if(!box||!btn)return;
  btn.textContent=lureEdit?"Done":"Edit list";btn.setAttribute("aria-pressed",lureEdit);
  if(!lureEdit){box.hidden=true;box.innerHTML="";return;}
  box.hidden=false;
  if(!editing){box.innerHTML=`<p>Tap a version or color to rename or delete it, or use + Add for something new. <em class="rv">?</em> marks colors your photo notes weren't sure about.</p>`;return;}
  const s=draft.variant?subBy(draft.lure,draft.variant):null, flagged=!editing.add&&editing.level==="color"&&s&&REVIEW.has(s.name+"|"+editing.name);
  const what=editing.level==="sub"?"version":"color";
  if(editing.level==="color"&&!s){editing=null;buildEditor();return;}
  box.innerHTML=`<label for="leName">${editing.add?`New ${what}${editing.level==="sub"?" in "+escapeHTML(draft.lure):" for "+escapeHTML(s.name)}`:`Rename ${what}`}</label><input id="leName" value="${escapeHTML(editing.name)}" autocomplete="off" autocapitalize="words" placeholder="${editing.level==="sub"?"e.g. Tear-drop Spoons":"e.g. Gold/Orange"}"><div class="le-btns"><button class="chip" type="button" id="leSave">${editing.add?"Add":"Save name"}</button>${flagged?`<button class="chip" type="button" id="leOk">Looks right</button>`:""}${editing.add?"":`<button class="chip del" type="button" id="leDel">Delete</button>`}<button class="chip" type="button" id="leCancel">Cancel</button></div><div class="err" id="leErr" hidden></div>`;
  const inp=box.querySelector("#leName");setTimeout(()=>inp.focus({preventScroll:true}),30);
  const done=()=>{editing=null;refreshLure();};
  box.querySelector("#leCancel").addEventListener("click",done);
  if(flagged)box.querySelector("#leOk").addEventListener("click",()=>{REVIEW.delete(s.name+"|"+editing.name);saveTackle();done();toast("Marked as confirmed");});
  box.querySelector("#leSave").addEventListener("click",()=>{
    const nv=inp.value.trim().replace(/\s+/g," "), old=editing.name, err=m=>{const e=box.querySelector("#leErr");e.textContent=m;e.hidden=false;};
    if(!nv){err(editing.add?"Type a name first.":"Type a name, or use Delete.");return;}
    if(nv.includes("|")){err("Names can't contain a | character.");return;}
    if(!editing.add&&nv===old){done();return;}
    const k=catBy(draft.lure), touched=[];
    if(editing.level==="sub"){
      if(k.subs.some(x=>x.name===nv)){err("That version already exists.");return;}
      if(editing.add){k.subs.push({name:nv,colors:[]});draft.variant=nv;draft.color=null;}
      else{
        k.subs.find(x=>x.name===old).name=nv;
        [...REVIEW].filter(r=>r.startsWith(old+"|")).forEach(r=>{REVIEW.delete(r);REVIEW.add(nv+r.slice(old.length));});
        catches.forEach(c=>{if(c.lure===draft.lure&&c.variant===old){c.variant=nv;touched.push(c);}});
        if(lastLure.lure===draft.lure&&lastLure.variant===old)lastLure.variant=nv;
        if(draft.variant===old)draft.variant=nv;
      }
    } else {
      if(s.colors.includes(nv)){err("That color already exists.");return;}
      if(editing.add){s.colors.push(nv);draft.color=nv;}
      else{
        s.colors[s.colors.indexOf(old)]=nv;REVIEW.delete(s.name+"|"+old);
        catches.forEach(c=>{if(c.lure===draft.lure&&c.variant===s.name&&c.color===old){c.color=nv;touched.push(c);}});
        if(lastLure.lure===draft.lure&&lastLure.variant===s.name&&lastLure.color===old)lastLure.color=nv;
        if(draft.color===old)draft.color=nv;
      }
    }
    saveTackle(); kvSet("lastLure",lastLure); touched.forEach(c=>{c.synced=false;persist(c);});
    done();renderPins();toast(editing&&editing.add?"Added":(touched.length?`Renamed · ${touched.length} logged catch${touched.length>1?"es":""} updated`:(old?"Renamed":"Added")));
  });
  if(!editing.add)box.querySelector("#leDel").addEventListener("click",()=>{
    const old=editing.name, k=catBy(draft.lure);
    if(editing.level==="sub"){k.subs=k.subs.filter(x=>x.name!==old);if(draft.variant===old){draft.variant=null;draft.color=null;}}
    else{s.colors=s.colors.filter(x=>x!==old);REVIEW.delete(s.name+"|"+old);if(draft.color===old)draft.color=null;}
    saveTackle();done();toast("Removed from your list");
  });
}
function lureText(c){if(!c.lure)return"";return [c.variant||c.lure,c.color].filter(Boolean).join(" · ");}
function buildPreview(){
  const p=$("#lurePrev");if(!p)return;
  const k=catBy(draft.lure);if(!k){p.innerHTML="";return;}
  const s=draft.variant?subBy(draft.lure,draft.variant):null;
  const art=lureSVG(draft.lure,draft.variant||(k.subs[0]?k.subs[0].name:""),draft.color||(s&&s.colors[0])||firstColor(k));
  p.innerHTML=`${art}<div class="t"><b>${escapeHTML(draft.variant||draft.lure)}</b>${draft.color?escapeHTML(draft.color):(draft.variant?(s&&s.colors.length?"Pick a color":"No color to pick for this one"):"Pick a version")}</div>`;
}
function closeSheet(){document.querySelectorAll("#screen .sheet, #screen .scrim").forEach(e=>e.remove());}
function cancelSheet(){draft=null;wiz=null;closeSheet();renderPins();}
function saveSheet(){
  // a problem sends you to the screen that has it
  const err=(msg,st)=>{toast(msg);if(wiz&&wiz.step!==st)goStep(st,wiz.step==="review");};
  if(!draft.species){err("Pick a fish, or \"No bite\", to save.","fish");return;}
  if(draft.wt&&!(+draft.wt>0)){err("Weight should be a number of pounds, like 3.4.","size");return;}
  if(draft.len&&!(+draft.len>0)){err("Length should be a number of inches, like 19.5.","size");return;}
  if(draft.depthTyped&&!(+draft.depthTyped>=0)){err("Depth should be a number of feet, like 18.","spot");return;}
  const now=new Date().toISOString(), old=draft.editingId?catches.find(k=>k.id===draft.editingId):null;
  const c={id:old?old.id:newId(),lakeId:old?old.lakeId:cur.id,lakeName:old?old.lakeName:lakeTitle(cur),x:draft.x,y:draft.y,band:band(depthAt(draft.x,draft.y)),
    species:draft.species,len:draft.len,wt:draft.wt,lure:draft.lure,variant:draft.variant,color:draft.color,struct:[...draft.struct],bottom:draft.bottom,
    depthTyped:draft.depthTyped,notes:draft.notes,gps:draft.gps||null,createdAt:draft.createdAt,updatedAt:old?now:undefined,synced:false,...toLatLon(cur,draft.x,draft.y)};
  persist(c).then(ok=>{
    if(!ok)return; // storageError already told you; the form stays open so nothing is lost
    if(old)catches[catches.indexOf(old)]=c; else catches.push(c);
    if(c.lure){lastLure={lure:c.lure,variant:c.variant,color:c.color};kvSet("lastLure",lastLure);}
    draft=null;wiz=null;closeSheet();renderPins();setSync();renderLog();
    toast(old?"Changes saved":(c.species==="No bite"?"Dead hole logged · saved on phone":"Logged · saved on phone"));
  });
}

/* ---------- detail ---------- */
function closeDetail(){const d=$("#screen .detail");if(d)d.remove();}
function showDetail(id){
  const c=catches.find(k=>k.id===id);if(!c)return;closeDetail();
  const el=document.createElement("div");el.className="detail";
  const depth=c.depthTyped?`${c.depthTyped} ft (you)`:`~${c.band} (DNR map)`;
  el.innerHTML=`<button class="x" type="button" aria-label="Close">×</button><div class="row1">${fishSVG(c.species)}<div><b>${escapeHTML(c.species)}${escapeHTML(sizeText(c))}</b><span style="font-size:.76rem;color:#4A5A6A">${timeLabel(c.createdAt)}</span></div></div>
  <dl class="kv"><dt>Lure</dt><dd>${c.lure?escapeHTML(`${c.lure} › ${lureText(c)}`):"Not recorded"}</dd><dt>Structure</dt><dd>${escapeHTML([c.struct.join(", "),c.bottom].filter(Boolean).join(" · "))||"Not recorded"}</dd><dt>Depth</dt><dd>${escapeHTML(depth)}</dd>${c.notes?`<dt>Notes</dt><dd>${escapeHTML(c.notes)}</dd>`:""}</dl>
  <div class="acts"><button class="btn btn-ghost mini" type="button" id="dEdit">Edit</button><button class="btn btn-ghost mini" type="button" id="dMove">Move pin</button><button class="btn btn-ghost mini del" type="button" id="dDel">Delete</button></div>`;
  el.querySelector(".x").addEventListener("click",closeDetail);
  el.querySelector("#dEdit").addEventListener("click",()=>startEdit(c));
  el.querySelector("#dMove").addEventListener("click",()=>{closeDetail();enterAdjust(c,"move",false);});
  // delete takes two taps, because a gloved thumb hits things by accident
  const del=el.querySelector("#dDel");
  del.addEventListener("click",()=>{
    if(!del.dataset.armed){del.dataset.armed="1";del.textContent="Tap again to delete";setTimeout(()=>{if(del.isConnected){delete del.dataset.armed;del.textContent="Delete";}},4000);return;}
    unpersist(c.id).then(ok=>{if(!ok)return;catches.splice(catches.indexOf(c),1);closeDetail();renderPins();setSync();renderLog();toast("Pin deleted");});
  });
  $("#viewMap").appendChild(el);
}
function escapeHTML(s){return String(s??"").replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));}

/* ---------- log ---------- */
let logFilter="All";
function renderLog(){
  const v=$("#viewLog");const mine=catches.filter(c=>c.lakeId===cur.id);const sp=["All",...new Set(mine.map(c=>c.species))];
  const list=mine.slice().reverse().filter(c=>logFilter==="All"||c.species===logFilter);
  v.innerHTML=`<div class="logtop"><b>${escapeHTML(lakeTitle(cur))}</b><button class="linkbtn" type="button" id="bBackup">Back up pins and counts (CSV)</button></div><div class="logfilter">${sp.map(s=>`<button class="chip" type="button" aria-pressed="${s===logFilter}" data-f="${escapeHTML(s)}">${escapeHTML(s)}</button>`).join("")}</div>`+
   list.map(c=>`<button class="logitem" type="button" data-id="${c.id}">${fishSVG(c.species)}<span><b>${escapeHTML(c.species)}${escapeHTML(sizeText(c))}</b></span><span class="l2">${escapeHTML(c.lure?lureText(c):"No lure noted")}<br>${escapeHTML([c.struct.join(", "),c.depthTyped?c.depthTyped+" ft":(c.band?"~"+c.band:"")].filter(Boolean).join(" · "))}<br>${timeLabel(c.createdAt)}</span></button>`).join("")+(list.length?"":`<p class="empty-row" style="padding:12px 4px">No catches on ${escapeHTML(lakeTitle(cur))} yet. Drop a pin on the map to log one.</p>`);
  v.querySelector("#bBackup").addEventListener("click",exportCSV);
  v.querySelectorAll(".logfilter .chip").forEach(b=>b.addEventListener("click",()=>{logFilter=b.dataset.f;renderLog();}));
  v.querySelectorAll(".logitem").forEach(b=>b.addEventListener("click",()=>{showTab("map");showDetail(b.dataset.id);}));
}
/* ---------- season counter ---------- */
/* A quick tally of every fish caught this winter, separate from the pins (pins are for patterns).
   A season runs July 1 to June 30, so one winter never splits across New Year's. Each season is its
   own record ("tally-2026-27"), so last winter's numbers stay on the phone when a new one starts.
   Every tap is also kept as a small event (time, species, +1/-1, lake) for future charts. */
const TALLY=[["Bluegill","Bluegill"],["Crappie","Black Crappie"],["Bass","Largemouth Bass"],["Pike","Northern Pike"],["Walleye","Walleye"],["Muskie","Muskellunge"],["Perch","Yellow Perch"],["Other","Other"]];
function seasonOf(d=new Date()){const y=d.getFullYear(),s=d.getMonth()>=6?y:y-1,e=String(s+1).slice(2);return{key:`${s}-${e}`,label:`Winter ${s}–${e}`};}
let tallySeason=seasonOf(),tally=(await kvGet("tally-"+tallySeason.key))||{counts:{},events:[]};
async function tallyFresh(){const s=seasonOf();if(s.key!==tallySeason.key){tallySeason=s;tally=(await kvGet("tally-"+s.key))||{counts:{},events:[]};}}
const tallyTotal=()=>TALLY.reduce((n,[k])=>n+(tally.counts[k]||0),0);
async function renderCount(){
  await tallyFresh();
  const v=$("#viewCount"),tot=tallyTotal();
  v.innerHTML=`<div class="tally-total"><small>Season total</small><span>${tallySeason.label}</span><b id="tTotal">${tot}</b><em>Every fish this winter, all lakes</em></div>`+
   TALLY.map(([k,art])=>{const n=tally.counts[k]||0;return `<div class="tally-row" data-k="${k}">${fishSVG(art).replace("<svg",'<svg class="fish"')}<span class="nm">${k}</span><span class="tally-ctl"><button class="tbtn minus" type="button" aria-label="One less ${k}"${n?"":" disabled"}>&minus;</button><span class="tnum" aria-live="polite">${n}</span><button class="tbtn plus" type="button" aria-label="One more ${k}">+</button></span></div>`;}).join("")+
   `<p class="tally-note">The counter is separate from your pins: tap + for every fish, and drop a pin only when you want to remember the pattern. Counts are saved on this phone and start fresh each July 1. The backup button on the Log tab includes them.</p>`;
  v.querySelectorAll(".tally-row").forEach(row=>{
    const k=row.dataset.k;
    row.querySelector(".plus").addEventListener("click",()=>tallyTap(row,k,1));
    row.querySelector(".minus").addEventListener("click",()=>tallyTap(row,k,-1));
  });
}
async function tallyTap(row,k,d){
  if(seasonOf().key!==tallySeason.key){await renderCount();return;}
  const n=Math.max(0,(tally.counts[k]||0)+d);if(n===(tally.counts[k]||0))return;
  tally.counts[k]=n;tally.events.push({t:new Date().toISOString(),sp:k,d,lake:cur&&cur.id});
  kvSet("tally-"+tallySeason.key,tally);askPersist();syncSoon(4000);setSync();
  const num=row.querySelector(".tnum");num.textContent=n;num.classList.remove("bump");void num.offsetWidth;num.classList.add("bump");
  row.querySelector(".minus").disabled=!n;$("#tTotal").textContent=tallyTotal();
  if(navigator.vibrate)navigator.vibrate(12);
}


/* ---------- personal bests: the trophy wall ---------- */
/* The Bests tab is a trophy wall (2026-12-10, after Buck Book's Trophy room): an oak-paneled wall of walnut frames, each
   holding a fish's picture above a brass plaque engraved with the fish, its size, and the lake and date.

   Two kinds of frame:
   1) The PERSONAL BEST of each fish: the biggest one on any lake, any winter. "Biggest" means longest; weight decides a
      tie, and is used alone when a fish has no length. Candidates are logged pins and wall fish (2) with a size. Devin
      can type his own best instead (a number he wants to correct). That entry is kept in kv "bests" and wins until he
      removes it. If a catch logged or edited after the entry beats it, the frame says so and offers to switch. An older
      bigger catch doesn't trigger the note, because typing a smaller number over it was a deliberate correction.
      Counter taps carry no size, so they never count.
   2) WALL FISH: any other fish Devin wants on the wall (his first walleye, a memorable one that wasn't his best). Each is
      kv "trophy:<id>" = { id, species, len, wt, date "YYYY-MM-DD", lake, notes, photo, createdAt, updatedAt, v }, with
      the picture inside. Size is optional; one with a size can become the best. When it is, it hangs once, as the best.

   Pictures for best frames that come from a pin or a typed entry live in kv "bestPic:<species>" as
   { sp, fish, id, blob, taken, added }. "fish" says which catch the picture belongs to: "typed" or "pin:<id>". It only
   shows while that catch is the best, so a bigger fish logged later gets an empty frame instead of the old fish's
   picture. All pictures are shrunk to 1600 px (about 0.3 MB) and stay on this phone: they aren't in the CSV backup or
   the Google Sheet (the originals are still in the phone's Photos). */
let bests=(await kvGet("bests").catch(()=>null))||{};   // species -> { len, wt, date "YYYY-MM-DD", lake, notes, at }
const BEST_SKIP=new Set(["Other","No bite"]);
const pos=v=>{const n=parseFloat(v);return n>0?n:0;};
// is fish a bigger than fish b? (each is { len, wt })
function biggerFish(a,b){
  const al=pos(a.len),bl=pos(b.len),aw=pos(a.wt),bw=pos(b.wt);
  if(al&&bl)return al!==bl?al>bl:aw>bw;
  if(aw&&bw&&!al&&!bl)return aw>bw;
  if(al!==bl)return al>bl;           // a length beats no length
  return aw>bw;
}
const kvRange=pre=>req("kv","readonly",s=>s.getAll(IDBKeyRange.bound(pre,pre+"￿")));
const TROPHY="trophy:";
let trophies=[];   // wall fish
try{trophies=((await kvRange(TROPHY))||[]).filter(t=>t&&t.id&&t.species&&t.photo&&t.photo.blob);}catch(e){console.warn("couldn't read the wall fish",e);}
async function putTrophy(t){try{await req("kv","readwrite",s=>s.put(t,TROPHY+t.id));askPersist();return true;}catch(e){storageError(e);return false;}}
async function delTrophy(t){try{await req("kv","readwrite",s=>s.delete(TROPHY+t.id));return true;}catch(e){storageError(e);return false;}}
const BESTPIC="bestPic:";
let bestPics={};   // species -> picture for a pin or typed best
try{for(const p of (await kvRange(BESTPIC))||[])if(p&&p.sp&&p.blob)bestPics[p.sp]=p;}catch(e){console.warn("couldn't read the best pictures",e);}
async function savePic(sp,p){
  try{if(p){await req("kv","readwrite",s=>s.put(p,BESTPIC+sp));bestPics[sp]=p;}else{await req("kv","readwrite",s=>s.delete(BESTPIC+sp));delete bestPics[sp];}return true;}
  catch(e){storageError(e);return false;}
}
const picUrls=new Map();   // picture id -> a blob: address for <img>, made once
const picSrc=p=>{if(!picUrls.has(p.id))picUrls.set(p.id,URL.createObjectURL(p.blob));return picUrls.get(p.id);};
const dropPic=p=>{if(p&&picUrls.has(p.id)){URL.revokeObjectURL(picUrls.get(p.id));picUrls.delete(p.id);}};

// a best candidate is a logged pin or a wall fish; these read either
const isTrophy=c=>!!(c&&c.photo);
const candDate=c=>isTrophy(c)?c.date||"":localDate(new Date(c.createdAt));
const candLake=c=>isTrophy(c)?c.lake||"":c.lakeName||lakeNameOf(c.lakeId);
function loggedBest(sp){let top=null;for(const c of [...catches,...trophies])if(c.species===sp&&(pos(c.len)||pos(c.wt))&&(!top||biggerFish(c,top)))top=c;return top;}
const bestSpecies=()=>{const s=new Set([...catches.map(c=>c.species),...trophies.map(t=>t.species),...Object.keys(bests)].filter(x=>x&&!BEST_SKIP.has(x)));
  const i=x=>{const n=ORDER.indexOf(x);return n<0?999:n;};return [...s].sort((a,b)=>i(a)-i(b)||a.localeCompare(b));};
const dayLabel=ymd=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd||"");return m?new Date(+m[1],m[2]-1,+m[3]).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):"";};
const sizeBits=f=>[pos(f.len)?`${f.len}"`:"",pos(f.wt)?`${f.wt} lb`:""];
// what a best frame shows: the typed entry if there is one, else the biggest catch
function bestFor(sp){
  const m=bests[sp],l=loggedBest(sp);
  if(m)return{sp,len:m.len,wt:m.wt,when:dayLabel(m.date),where:m.lake||"",manual:true,logged:l,beaten:!!(l&&biggerFish(l,m)&&(l.updatedAt||l.createdAt||"")>(m.at||""))};
  if(l)return{sp,len:l.len,wt:l.wt,when:dayLabel(candDate(l)),where:candLake(l),manual:false,logged:l};
  return{sp,none:true,count:catches.filter(c=>c.species===sp).length};
}
const bestTrophy=r=>!r.none&&!r.manual&&isTrophy(r.logged)?r.logged:null;   // the best is a wall fish: edit that fish itself
const fishKey=r=>r.manual?"typed":r.logged?"pin:"+r.logged.id:"";
const picFor=r=>{if(r.none)return null;const t=bestTrophy(r);if(t)return t.photo;const p=bestPics[r.sp];return p&&p.fish===fishKey(r)?p:null;};

// shrink a picked picture to 1600 px on its long side (a phone photo is 3-5 MB; this is about 0.3 MB)
async function shrinkPic(file){
  const u=URL.createObjectURL(file);
  try{
    const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=u;});
    const k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement("canvas");
    c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
    c.getContext("2d").drawImage(img,0,0,c.width,c.height);
    return await new Promise(r=>c.toBlob(r,"image/jpeg",.82));
  }finally{URL.revokeObjectURL(u);}
}
// when the picture was taken: the camera's own date stamp (EXIF DateTimeOriginal) if it has one, else null
async function exifDate(file){
  try{
    const b=new DataView(await file.slice(0,196608).arrayBuffer());
    if(b.getUint16(0)!==0xFFD8)return null;
    let o=2;
    while(o<b.byteLength-10){
      const m=b.getUint16(o),len=b.getUint16(o+2);
      if(m===0xFFE1&&b.getUint32(o+4)===0x45786966){
        const t=o+10,le=b.getUint16(t)===0x4949,g16=p=>b.getUint16(t+p,le),g32=p=>b.getUint32(t+p,le);
        const tag=(ifd,id)=>{const n=g16(ifd);for(let i=0;i<n;i++){const e=ifd+2+i*12;if(g16(e)===id)return e;}return -1;};
        const txt=e=>{const c=g32(e+4),off=g32(e+8);let s="";for(let i=0;i<c-1;i++)s+=String.fromCharCode(b.getUint8(t+off+i));return s;};
        const ifd0=g32(4);let dt=null;const ex=tag(ifd0,0x8769);
        if(ex>=0){const d=tag(g32(ex+8),0x9003);if(d>=0)dt=txt(d);}
        if(!dt){const d=tag(ifd0,0x0132);if(d>=0)dt=txt(d);}
        const x=dt&&dt.match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/);
        const ms=x?new Date(+x[1],x[2]-1,+x[3],+x[4],+x[5]).getTime():NaN;
        return ms>0&&ms<Date.now()+864e5?ms:null;
      }
      if((m&0xFF00)!==0xFF00)break;
      o+=2+len;
    }
  }catch(_){}
  return null;
}
let bestPickCb=null;   // what to do with the next picture picked from the phone
// bestPicWork: the picture still being read and shrunk (a second or two for a full-size photo). Save waits for it,
// so tapping Save right after picking never drops the picture (found building Shop Book, fixed here 2026-12-14).
let bestPicWork=null;
$("#bestPick").addEventListener("change",e=>{
  const f=(e.target.files||[])[0];e.target.value="";if(!f||!bestPickCb)return;
  const cb=bestPickCb;   // kept, so a sheet closed meanwhile just lets the picture go (its own isConnected check)
  toast("Reading the picture…");
  const job=(async()=>{
    try{const taken=await exifDate(f),blob=await shrinkPic(f);if(!blob)throw new Error("no picture");cb({id:newId(),blob,taken:taken||f.lastModified||Date.now(),hasDate:!!taken,added:Date.now()});}
    catch(err){console.warn(err);toast("That didn't look like a picture");}
  })().finally(()=>{if(bestPicWork===job)bestPicWork=null;});
  bestPicWork=job;
});
const bestPicsDone=async()=>{if(!bestPicWork)return;toast("Finishing the picture…");while(bestPicWork)await bestPicWork;};
const ICON_CAM='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="3" y="6.5" width="18" height="13" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M8.5 6.5 10 4h4l1.5 2.5"/></svg>';
const ICON_ADD='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const plaqueSize=f=>[pos(f.len)?`${f.len} in`:"",pos(f.wt)?`${f.wt} lb`:""].filter(Boolean).join(" · ");
// the engraved brass plaque: the fish in script, its size, then the lake and the day it was caught
const plaque=(sp,size,foot)=>`<span class="plaque"><span class="pl-name${sp.length>20?" long":sp.length>13?" mid":""}">${escapeHTML(sp)}</span>${size?`<span class="pl-size">${escapeHTML(size)}</span>`:""}${foot?`<span class="pl-date">${escapeHTML(foot)}</span>`:""}</span>`;
const foot=(lake,when)=>[lake,when].filter(Boolean).join(" · ");
// one frame: its picture on the mat (or the fish drawing and what to tap), the plaque on the bottom rail
function frameHTML(key,sp,p,size,ft,hint,label){
  return `<button class="tframe${p?"":" nopic"}" type="button" data-k="${escapeHTML(key)}" aria-label="${escapeHTML([sp,size,ft].filter(Boolean).join(", "))}. ${p?"Open the picture.":escapeHTML(hint)}"><span class="tmat">${p?`<img src="${picSrc(p)}" alt="">`:`${fishSVG(sp)}<span class="addpic">${hint.startsWith("Tap to add a picture")?ICON_CAM:""}${escapeHTML(hint)}</span>`}</span><span class="trail">${plaque(sp,size,ft)}</span></button>${label}`;
}
const byDay=(a,b)=>(b.date||"").localeCompare(a.date||"")||(b.createdAt||"").localeCompare(a.createdAt||"");
function renderBests(){
  const v=$("#viewBest");let html="",n=0;
  for(const sp of bestSpecies()){
    const r=bestFor(sp),bt=bestTrophy(r);
    if(!(r.none&&!r.count)){   // the best frame (a species with only unmeasured wall fish has none)
      n++;
      html+=`<figure class="trwall">${frameHTML("best:"+sp,sp,picFor(r),r.none?`${r.count} logged, no size yet`:plaqueSize(r),r.none?"":foot(r.where,r.when),r.none?"Tap to add its size":"Tap to add a picture",
        r.none?"":`<figcaption class="pb">Personal best${r.manual?" · your entry":""}</figcaption>`)}`+
        `${r.beaten?`<button class="beat" type="button" data-k="best:${escapeHTML(sp)}">A bigger one is logged: ${escapeHTML(sizeBits(r.logged).filter(Boolean).join(" · "))}. Tap to switch.</button>`:""}</figure>`;
    }
    for(const t of trophies.filter(t=>t.species===sp&&t!==bt).sort(byDay)){
      n++;html+=`<figure class="trwall">${frameHTML("t:"+t.id,sp,t.photo,plaqueSize(t),foot(t.lake,dayLabel(t.date)),"","")}</figure>`;
    }
  }
  v.innerHTML=`<div class="trtop"><b>Personal bests</b><small>${n?`${n} on the wall`:"All lakes, all winters"}</small></div>
    <button class="tr-add" type="button" id="bAdd">${ICON_ADD}Add a fish to the wall</button>`+
   (html||`<figure class="trwall"><div class="tframe nopic empty" aria-hidden="true"><span class="tmat">${fishSVG("Walleye")}</span><span class="trail">${plaque("Your first one","","")}</span></div><figcaption>Your biggest of each fish hangs here once you log a catch with a length or weight. Tap Add a fish to hang any fish you're proud of, with its picture, size, lake and date.</figcaption></figure>`);
  v.querySelectorAll("[data-k]").forEach(b=>b.addEventListener("click",()=>openFrame(b.dataset.k,b.classList.contains("beat"))));
  v.querySelector("#bAdd").addEventListener("click",()=>openTrophy(null));
}
// a tap on a frame: a picture opens full screen; an empty frame (or the "bigger one" note) opens its sheet
function openFrame(key,edit){
  if(key.startsWith("t:")){const t=trophies.find(x=>x.id===key.slice(2));if(!t)return;
    return edit?openTrophy(t):viewer(t.species,t.photo,plaque(t.species,plaqueSize(t),foot(t.lake,dayLabel(t.date))),()=>openTrophy(t));}
  const sp=key.slice(5),r=bestFor(sp),bt=bestTrophy(r),p=picFor(r),ed=()=>bt?openTrophy(bt):openBest(sp);
  if(edit||!p)return ed();
  viewer(sp,p,plaque(sp,plaqueSize(r),foot(r.where,r.when)),ed);
}
// full-screen picture with its plaque underneath
function viewer(sp,p,plq,onEdit){
  closeBest();
  const v=document.createElement("div");v.className="viewer bestviewer";v.setAttribute("role","dialog");v.setAttribute("aria-label",sp);
  v.innerHTML=`<div class="vtop"><button type="button" data-v="edit">Edit</button><button type="button" data-v="x" aria-label="Close">✕</button></div><img src="${picSrc(p)}" alt=""><div class="vbot">${plq}</div>`;
  v.addEventListener("click",e=>{const b=e.target.closest("[data-v]");if(!b)return;v.remove();if(b.dataset.v==="edit")onEdit();});
  $("#screen").appendChild(v);
}
let bestPending=null;   // a picture picked in the open sheet but not saved yet
function closeBest(){
  document.querySelectorAll("#screen .bestsheet, #screen .bestscrim, #screen .bestviewer").forEach(e=>e.remove());
  if(bestPending){dropPic(bestPending);bestPending=null;}bestPickCb=null;
}
// the sheet's shared parts: a scrim and sheet in place, and the picture block (Add / Change / Remove)
function bestSheetShell(html){
  closeBest();
  const scr=$("#screen"),scrim=document.createElement("div");scrim.className="scrim bestscrim";scrim.addEventListener("click",closeBest);
  const sh=document.createElement("div");sh.className="sheet bestsheet";sh.setAttribute("role","dialog");sh.innerHTML=html;
  scr.appendChild(scrim);scr.appendChild(sh);return sh;
}
function picBlock(sh,cur,opts){   // opts: { canRemove, hero, onPicked(p) }; returns () => the picture as it now stands
  let now;   // undefined = unchanged, null = removed, else a newly picked picture
  const el=sh.querySelector("#bPic");
  const draw=()=>{const ph=now===undefined?cur:now;
    el.innerHTML=ph?`<div class="trthumb"><img src="${picSrc(ph)}" alt=""></div><div class="picbtns"><button class="linkbtn" type="button" data-pa="pick">Change the picture</button>${opts.canRemove?`<button class="linkbtn" type="button" data-pa="rm">Remove it</button>`:""}</div>`
      :`${opts.hero||""}<button class="btn btn-ghost addpicbtn" type="button" data-pa="pick">${ICON_CAM}Add a picture</button>`;};
  draw();
  el.addEventListener("click",e=>{
    const a=e.target.closest("[data-pa]");if(!a)return;
    if(a.dataset.pa==="rm"){if(bestPending){dropPic(bestPending);bestPending=null;}now=null;draw();return;}
    bestPickCb=p=>{if(!sh.isConnected){dropPic(p);return;}if(bestPending)dropPic(bestPending);bestPending=now=p;draw();if(opts.onPicked)opts.onPicked(p);};
    $("#bestPick").value="";$("#bestPick").click();
  });
  return ()=>now;
}
const sizeOk=(len,wt)=>{
  if(len&&!(+len>0)){toast("Length should be a number of inches, like 19.5.");return false;}
  if(wt&&!(+wt>0)){toast("Weight should be a number of pounds, like 3.4.");return false;}
  return true;
};
const sizeFields=f=>`<div class="wsize"><label for="bLen">Length<span class="bigin"><input id="bLen" inputmode="decimal" autocomplete="off" placeholder="–" value="${escapeHTML(f.len??"")}"><em>in</em></span></label><label for="bWt">Weight<span class="bigin"><input id="bWt" inputmode="decimal" autocomplete="off" placeholder="–" value="${escapeHTML(f.wt??"")}"><em>lb</em></span></label></div>`;
const metaFields=f=>`<div class="notes bestmeta"><label for="bDate">Date caught<input id="bDate" type="date" value="${escapeHTML(f.date||"")}"></label><label for="bLake">Lake<input id="bLake" autocomplete="off" value="${escapeHTML(f.lake||"")}" placeholder="Lake"></label><label for="bNotes">Notes<input id="bNotes" autocomplete="off" value="${escapeHTML(f.notes||"")}" placeholder="Optional"></label></div>`;

// add (t = null) or edit a wall fish
function openTrophy(t){
  const isNew=!t,pre=t||{species:"",len:"",wt:"",date:localDate(new Date()),lake:cur?lakeTitle(cur):"",notes:""};
  const kinds=[...ORDER,...(t&&!ORDER.includes(t.species)?[t.species]:[])];
  const sh=bestSheetShell(`<div class="sheet-head"><div class="grab"></div><h3>${isNew?"Add a fish to the wall":escapeHTML(t.species)}</h3><div class="sub"><span>${isNew?"Its picture, the fish, then its size, lake and date":"On the wall"}</span></div></div>
  <div class="sheet-body">
    <div class="bestpic" id="bPic"></div>
    <div class="wwrap" role="group" aria-label="Fish">${kinds.map(s=>`<button class="chip" type="button" data-pick="${escapeHTML(s)}" aria-pressed="${s===pre.species}">${escapeHTML(s)}</button>`).join("")}</div>
    ${sizeFields(pre)}${metaFields(pre)}
    <p class="bestinfo">The plaque shows the size, lake and date. Size is optional; if this is the biggest of its kind, it becomes the personal best. The picture stays on this phone only (the original is still in your Photos).</p>
    ${isNew?"":`<button class="btn btn-ghost best-clear" type="button" id="bDel">Take it off the wall</button>`}
  </div>
  <div class="sheet-foot"><button class="btn btn-ghost" type="button" id="bCancel">Cancel</button><button class="btn btn-save final" type="button" id="bSave">${isNew?"Hang it":"Save"}</button></div>`);
  let pick=pre.species;
  const picNow=picBlock(sh,t?t.photo:null,{canRemove:false,onPicked:p=>{if(isNew&&p.hasDate)sh.querySelector("#bDate").value=localDate(new Date(p.taken));}});
  sh.querySelectorAll("[data-pick]").forEach(b=>b.addEventListener("click",()=>{pick=b.dataset.pick;sh.querySelectorAll("[data-pick]").forEach(o=>o.setAttribute("aria-pressed",o===b));}));
  sh.querySelector("#bCancel").addEventListener("click",closeBest);
  const del=sh.querySelector("#bDel");
  // taking a fish down takes two taps, like Delete on a pin
  if(del)del.addEventListener("click",async()=>{
    if(!del.dataset.armed){del.dataset.armed="1";del.textContent="Tap again to take it down";setTimeout(()=>{if(del.isConnected){delete del.dataset.armed;del.textContent="Take it off the wall";}},4000);return;}
    if(!(await delTrophy(t)))return;
    trophies=trophies.filter(x=>x!==t);dropPic(t.photo);closeBest();renderBests();toast("Taken off the wall (the picture is still in your Photos)");
  });
  sh.querySelector("#bSave").addEventListener("click",async()=>{
    await bestPicsDone();
    const g=id=>sh.querySelector(id).value.trim(),len=g("#bLen"),wt=g("#bWt"),np=picNow(),ph=np||(t&&t.photo);
    if(!ph){toast("Add a picture first");return;}
    if(!pick){toast("Pick the fish");return;}
    if(!sizeOk(len,wt))return;
    const now=new Date().toISOString();
    const rec={id:t?t.id:newId(),species:pick,len,wt,date:g("#bDate"),lake:g("#bLake"),notes:g("#bNotes"),
      photo:np?{id:np.id,blob:np.blob,taken:np.taken,added:np.added}:t.photo,createdAt:t?t.createdAt:now,updatedAt:now,v:1};
    if(!(await putTrophy(rec)))return;
    bestPending=null;if(np&&t)dropPic(t.photo);
    trophies=[...trophies.filter(x=>x!==t),rec];closeBest();renderBests();
    toast(isNew?`${pick} is on the wall`:"Saved");
    const el=$(`#viewBest [data-k="t:${CSS.escape(rec.id)}"]`)||$(`#viewBest [data-k="best:${CSS.escape(pick)}"]`);if(el)el.scrollIntoView({block:"center"});
  });
}
// edit a personal best that comes from a logged pin or a typed entry
function openBest(sp){
  const m=bests[sp],l=loggedBest(sp),shown=picFor(bestFor(sp));
  const pre=m||(l?{len:l.len,wt:l.wt,date:candDate(l),lake:candLake(l),notes:""}:{len:"",wt:"",date:localDate(new Date()),lake:cur?lakeTitle(cur):"",notes:""});
  const lt=l?sizeBits(l).filter(Boolean).join(" · "):"";
  const sh=bestSheetShell(`<div class="sheet-head"><div class="grab"></div><h3>${escapeHTML(sp)}</h3><div class="sub"><span>Personal best · ${m?"your entry":l?"biggest logged catch":"no size logged yet"}</span></div></div>
  <div class="sheet-body">
    <div class="bestpic" id="bPic"></div>
    ${sizeFields(pre)}${metaFields(pre)}
    <p class="bestinfo">${m?(l?`Your biggest logged ${escapeHTML(sp)} is ${escapeHTML(lt)}. Your entry shows instead until you remove it.`:`No ${escapeHTML(sp)} with a size is logged yet, so your entry is the best.`):(l?`From your pin on ${escapeHTML(pre.lake)}. Changing the size, date or lake keeps your numbers as this fish's best. The pin itself doesn't change.`:`Kept on this phone. If you later log a bigger one, its frame will offer to switch.`)} The picture stays on this phone only (the original is still in your Photos).</p>
    ${m?`<button class="btn btn-ghost best-clear" type="button" id="bClear">${l?`Use my logged catch instead (${escapeHTML(lt)})`:"Remove my entry"}</button>`:""}
  </div>
  <div class="sheet-foot"><button class="btn btn-ghost" type="button" id="bCancel">Cancel</button><button class="btn btn-save final" type="button" id="bSave">Save best</button></div>`);
  const picNow=picBlock(sh,shown,{canRemove:true,hero:FISHPIC[sp]?`<div class="wrevhero" aria-hidden="true">${fishSVG(sp)}</div>`:""});
  sh.querySelector("#bCancel").addEventListener("click",closeBest);
  const clr=sh.querySelector("#bClear");
  if(clr)clr.addEventListener("click",async()=>{
    delete bests[sp];kvSet("bests",bests);
    // the typed fish's picture moves to the logged pin (it's often the same fish, typed to correct a number). A wall
    // fish has its own picture, and with no catch left the fish leaves the wall, so in those cases the picture goes.
    const p=bestPics[sp];
    if(p&&p.fish==="typed"){if(l&&!isTrophy(l)){p.fish="pin:"+l.id;await savePic(sp,p);}else{await savePic(sp,null);dropPic(p);}}
    closeBest();renderBests();toast(l?"Back to your logged catch":"Entry removed");
  });
  sh.querySelector("#bSave").addEventListener("click",async()=>{
    await bestPicsDone();
    const g=id=>sh.querySelector(id).value.trim(),len=g("#bLen"),wt=g("#bWt"),np=picNow();
    if(!len&&!wt){toast("Add a length or a weight");return;}
    if(!sizeOk(len,wt))return;
    const vals={len,wt,date:g("#bDate"),lake:g("#bLake"),notes:g("#bNotes")};
    // only the picture changed on a logged catch: keep it a logged best, don't turn it into a typed entry
    const same=!!(!m&&l)&&["len","wt","date","lake","notes"].every(k=>String(vals[k])===String(pre[k]??""));
    if(!same){bests[sp]={...vals,at:new Date().toISOString()};kvSet("bests",bests);}
    const key=same?"pin:"+l.id:"typed",old=bestPics[sp];
    if(np){
      if(!(await savePic(sp,{sp,fish:key,id:np.id,blob:np.blob,taken:np.taken,added:np.added})))return;
      bestPending=null;if(old)dropPic(old);
    }else if(np===null){if(old&&(await savePic(sp,null)))dropPic(old);}
    else if(old&&old===shown&&old.fish!==key){old.fish=key;await savePic(sp,old);}   // the picture follows its fish into a typed entry
    askPersist();closeBest();renderBests();
    toast(same?(np===undefined?"Nothing changed":np?"Picture saved on phone":"Picture removed"):"Best saved on phone");
  });
}
function showTab(t){
  $("#viewMap").hidden=t!=="map";$("#viewLog").hidden=t!=="log";$("#viewCount").hidden=t!=="count";$("#viewBest").hidden=t!=="best";closeBest();
  ["Map","Log","Count","Best"].forEach(k=>$("#tab"+k).setAttribute("aria-selected",t===k.toLowerCase()));
  if(t==="log"){closeSheetIfOpen();renderLog();}
  if(t==="count"){closeSheetIfOpen();closeDetail();renderCount();}
  if(t==="best"){closeSheetIfOpen();closeDetail();renderBests();}
}
function closeSheetIfOpen(){if(adjust){if(adjust.kind==="new")adjust.target.opened=false;cancelAdjust();} if(draft)cancelSheet();}
$("#tabMap").addEventListener("click",()=>showTab("map"));
$("#tabLog").addEventListener("click",()=>showTab("log"));
$("#tabCount").addEventListener("click",()=>showTab("count"));
$("#tabBest").addEventListener("click",()=>showTab("best"));

/* ---------- map events ---------- */
/* One-finger drag pans the map (or nudges the pin in adjust mode), two fingers pinch-zoom,
   and a short touch with no movement counts as a tap. Pointer events cover touch, mouse and pen alike. */
const ptrs=new Map(); let gesture=null;
function tapAt(cx,cy,pinEl){
  const p=svgPointXY(cx,cy);
  if(adjust){if(depthAt(p.x,p.y)!==null){adjust.target.x=p.x;adjust.target.y=p.y;positionPin();}return;}
  if(pinEl){if(pinEl.dataset.id!=="draft")showDetail(pinEl.dataset.id);return;}
  if($("#screen .detail")){closeDetail();return;}
  if(depthAt(p.x,p.y)===null){toast("Tap on the lake to drop a pin");return;}
  startDrop(p.x,p.y,false);
}
svg.addEventListener("pointerdown",e=>{
  try{svg.setPointerCapture(e.pointerId);}catch(_){}
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===1){gesture={type:"one",sx:e.clientX,sy:e.clientY,lx:e.clientX,ly:e.clientY,moved:false,pin:e.target.closest?e.target.closest(".pin"):null};}
  else if(ptrs.size===2){const [a,b]=[...ptrs.values()],mx=(a.x+b.x)/2,my=(a.y+b.y)/2,an=svgPointXY(mx,my);gesture={type:"pinch",d:Math.max(Math.hypot(a.x-b.x,a.y-b.y),1),w:view.w,ax:an.x,ay:an.y};}
});
svg.addEventListener("pointermove",e=>{
  if(!ptrs.has(e.pointerId)||!gesture)return;
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(gesture.type==="pinch"){if(ptrs.size<2)return;const [a,b]=[...ptrs.values()],d=Math.max(Math.hypot(a.x-b.x,a.y-b.y),1);view=viewAnchored(gesture.ax,gesture.ay,(a.x+b.x)/2,(a.y+b.y)/2,gesture.w*gesture.d/d);applyView();return;}
  // small wiggles still count as a tap; once past 6 px the whole movement since touch-down applies, so nothing lags
  if(!gesture.moved){if(Math.hypot(e.clientX-gesture.sx,e.clientY-gesture.sy)<=6)return;gesture.moved=true;}
  const dx=e.clientX-gesture.lx, dy=e.clientY-gesture.ly; gesture.lx=e.clientX; gesture.ly=e.clientY;
  const s=screenScale()||1;
  if(adjust) nudgePin(dx/s,dy/s);
  else {view=clampView({x:view.x-dx/s,y:view.y-dy/s,w:view.w,h:view.h});applyView();}
});
function endPtr(e){
  if(!ptrs.has(e.pointerId))return; ptrs.delete(e.pointerId);
  const g=gesture;
  if(ptrs.size===0){gesture=null;if(g&&g.type==="one"&&!g.moved&&e.type==="pointerup")tapAt(e.clientX,e.clientY,g.pin);}
  else if(g&&g.type==="pinch"){const [p]=[...ptrs.values()];gesture={type:"one",sx:p.x,sy:p.y,lx:p.x,ly:p.y,moved:true,pin:null};} // lifting one finger of a pinch keeps dragging, never taps
}
svg.addEventListener("pointerup",endPtr); svg.addEventListener("pointercancel",endPtr);
// trackpad pinch (and ctrl + scroll wheel) zooms on a computer; a plain scroll still scrolls the page
svg.addEventListener("wheel",e=>{if(!e.ctrlKey)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*0.01),e.clientX,e.clientY);},{passive:false});
/* ---------- GPS: "Pin me here" ----------
   Asks the phone for one high-accuracy fix, turns lat/lon into a spot on the map, zooms in on it and
   starts a pin there to fine-tune. If you're standing on one of your other lakes, it switches maps. */
function showMe(p,acc){
  const r=acc/1000*cur.projection.pxPerKm; // accuracy circle in map units, so it grows with zoom like the real area
  $("#me").innerHTML=`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${Math.max(r,1).toFixed(1)}" fill="#3B7FC4" opacity=".14" stroke="#3B7FC4" stroke-opacity=".35" vector-effect="non-scaling-stroke"/><g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})"><g class="psc"><circle class="me-pulse" r="9"/><circle r="5.5" fill="#3B7FC4" stroke="#fff" stroke-width="2"/></g></g>`;
}
function setFab(busy){const b=$("#gpsBtn");b.disabled=busy;b.querySelector("span").textContent=busy?"Finding you…":"Pin me here";}
$("#gpsBtn").addEventListener("click",()=>{
  if(adjust||draft)return;
  if(!navigator.geolocation){toast("This phone isn't sharing its location");return;}
  setFab(true);
  navigator.geolocation.getCurrentPosition(pos=>{
    setFab(false);
    const {latitude:lat,longitude:lon,accuracy}=pos.coords, acc=Math.round(accuracy);
    let p=toMap(cur,lat,lon);
    if(!onWater(cur,p.x,p.y)){
      const other=LAKES.find(l=>l.id!==cur.id&&(q=>onWater(l,q.x,q.y))(toMap(l,lat,lon)));
      if(other){loadLake(other);p=toMap(cur,lat,lon);toast(`You're on ${lakeTitle(other)}. Switched maps.`);}
      else{
        const km=Math.hypot(p.x-VB.w/2,p.y-VB.h/2)/cur.projection.pxPerKm;
        if(km<1.5)showMe(p,acc);
        toast(km<1.5?`That fix lands on shore (±${Math.round(acc*3.281)} ft). Tap the map instead.`:`You're about ${(km*0.621).toFixed(km<16?1:0)} mi from ${lakeTitle(cur)}`);
        return;
      }
    }
    showMe(p,acc);
    const r=svg.getBoundingClientRect(); view=viewAnchored(p.x,p.y,r.left+r.width/2,r.top+r.height/2,VB.w/4); applyView();
    setTimeout(()=>startDrop(p.x,p.y,{lat:+lat.toFixed(6),lon:+lon.toFixed(6),acc}),300);
  },err=>{
    setFab(false);
    toast(err.code===1?"Location is off for Bite Book. Settings › Privacy › Location Services › Safari Websites.":"Couldn't get a GPS fix. Tap the map instead.");
  },{enableHighAccuracy:true,timeout:20000,maximumAge:5000});
});

/* ---------- backup: CSV of every catch ----------
   Its columns are the same as the Google Sheet's Ice Catches and Ice Counter Taps tabs. */
function csvCell(v){v=v==null?"":String(v);return /[",\r\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;}
const pad=n=>String(n).padStart(2,"0");
function localDate(d){return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;}
/* One file, blocks stacked top to bottom with a blank row between:
   1) pins (same columns as always, so row 1 is still the header Excel expects),
   2) season counts, every season on the phone with a total line each,
   3) every counter tap (time, species, +1/-1, lake), the detail behind the counts,
   4) personal bests (since 2026-12-09) and 5) wall fish (since 2026-12-10), each only when there is one. */
// The row builders are shared with the Google Sheet sync, so the Sheet's tabs and this file always match.
const CSV_HEAD=["Date","Time","Lake","DNR ID","Species","Length (in)","Weight (lb)","Lure type","Lure version","Color","Structure","Bottom","Depth (ft)","Depth source","Latitude","Longitude","GPS accuracy (ft)","Notes","Logged at","Edited at","ID"];
const TAP_HEAD=["Date","Time","Season","Species","Change","Lake","DNR ID"];
const hhmm=d=>`${pad(d.getHours())}:${pad(d.getMinutes())}`;
function catchRow(c){const d=new Date(c.createdAt);return[
  localDate(d),hhmm(d),c.lakeName||c.lakeId,c.lakeId,c.species,c.len,c.wt,c.lure,c.variant,c.color,(c.struct||[]).join("; "),c.bottom,
  // "10 to 15", not "10-15": Excel would read 10-15 as the date October 15
  c.depthTyped||(c.band||"").replace(" ft","").replace("–"," to "),c.depthTyped?"You":(c.band?"DNR map":""),c.lat,c.lon,c.gps?Math.round(c.gps.acc*3.281):"",c.notes,c.createdAt,c.updatedAt||"",c.id];}
const lakeNameOf=id=>{const l=(LAKES||[]).find(l=>l.id===id);return l?lakeTitle(l):(id||"");};
const seasonLabel=k=>`Winter ${k.slice(0,4)}–${k.slice(5)}`;
const tallyNames=t=>[...TALLY.map(([k])=>k),...Object.keys(t.counts||{}).filter(k=>!TALLY.some(([n])=>n===k))];
function tapRow(key,e){const d=new Date(e.t);return[localDate(d),hhmm(d),seasonLabel(key),e.sp,e.d>0?1:-1,lakeNameOf(e.lake),e.lake||""];}
// every season's counter on the phone, oldest first (the current season comes from memory, the freshest copy)
async function allTallies(){
  const keys=(await req("kv","readonly",s=>s.getAllKeys()).catch(()=>[])).filter(k=>/^tally-\d{4}-\d{2}$/.test(k));
  if(!keys.includes("tally-"+tallySeason.key)&&(tally.events.length||Object.keys(tally.counts).length))keys.push("tally-"+tallySeason.key);
  const out=[];for(const k of keys.sort()){const key=k.slice(6),t=key===tallySeason.key?tally:await kvGet(k);if(t&&t.counts)out.push({key,t});}
  return out;
}
async function exportCSV(){
  const seasons=await allTallies();
  const anyCount=seasons.some(s=>Object.values(s.t.counts).some(n=>n>0)||(s.t.events||[]).length);
  if(!catches.length&&!anyCount&&!Object.keys(bests).length&&!trophies.length){toast("Nothing to back up yet");return;}
  const rows=catches.slice().sort((a,b)=>(a.createdAt||"").localeCompare(b.createdAt||"")).map(catchRow);
  const out=[CSV_HEAD,...rows];
  if(anyCount){
    out.push([],["SEASON COUNTS"],["Season","Species","Count"]);
    for(const s of seasons){
      const names=tallyNames(s.t);
      names.forEach(k=>out.push([seasonLabel(s.key),k,s.t.counts[k]||0]));
      out.push([seasonLabel(s.key),"Total",names.reduce((n,k)=>n+(s.t.counts[k]||0),0)]);
    }
    out.push([],["COUNTER TAPS"],TAP_HEAD);
    for(const s of seasons)for(const e of (s.t.events||[]))out.push(tapRow(s.key,e));
  }
  // personal bests, as the Bests tab shows them (a typed entry or the biggest logged pin)
  const pb=bestSpecies().map(bestFor).filter(r=>!r.none);
  if(pb.length){out.push([],["PERSONAL BESTS"],["Species","Length (in)","Weight (lb)","Date","Lake","Source","Notes"]);
    for(const r of pb){const m=r.manual?bests[r.sp]:null;out.push([r.sp,r.len||"",r.wt||"",m?m.date:candDate(r.logged),r.where,m?"Typed in":isTrophy(r.logged)?"Wall fish":"Logged pin",m?m.notes:isTrophy(r.logged)?r.logged.notes||"":""]);}}
  // every wall fish (2026-12-10), without its picture (pictures stay on the phone)
  if(trophies.length){out.push([],["WALL FISH"],["Species","Length (in)","Weight (lb)","Date","Lake","Notes"]);
    for(const t of [...trophies].sort(byDay))out.push([t.species,t.len||"",t.wt||"",t.date||"",t.lake||"",t.notes||""]);}
  const csv="﻿"+out.map(r=>r.map(csvCell).join(",")).join("\r\n");
  const name=`bite-book-${localDate(new Date())}.csv`, file=new File([csv],name,{type:"text/csv"});
  // iPhone: the share sheet lets you save it to Files, AirDrop it, or email it to yourself
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:"Bite Book backup"});return;}catch(e){if(e.name==="AbortError")return;}}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);
}

/* ---------- Google Sheet sync ----------
   Once the link is pasted in, every new, edited, moved or deleted pin and every counter tap goes to the Fishing
   Database Sheet whenever the phone has signal, with nothing to remember. The Sheet's own script
   (Ice App\sheet\bite-book-sheet.gs) writes one row per pin and per tap, with the whole record in a hidden Data
   column, so a new phone can be restored from the Sheet.
   How it knows what to send (think of a "last sent" column beside each row):
   - pins: syncMap keeps a short fingerprint of each pin as last sent; any pin whose fingerprint differs goes again.
     That catches every kind of change, even a lure renamed in the tackle editor.
   - counter taps: they're only ever added, never edited, so syncTaps just counts how many of each season's taps
     have gone. A tap's ID on the Sheet is its exact time, so sending one twice never makes a duplicate row.
   - deleted pins wait in syncDeleted until the Sheet confirms it moved them to its Ice Deleted tab.
   The request is sent as plain text: that skips the browser's pre-check, which Apps Script can't answer. */
function fingerprint(c){const r=record(c);delete r.synced;const s=JSON.stringify(r);let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h.toString(36)+"."+s.length.toString(36);}
const syncPending=()=>catches.map(c=>({c,sig:fingerprint(c)})).filter(x=>syncMap[x.c.id]!==x.sig);
const tapsWaiting=()=>Math.max(0,tally.events.length-(syncTaps[tallySeason.key]||0));
const syncWaiting=()=>syncUrl?syncPending().length+syncDeleted.length+tapsWaiting():0;
const tapId=e=>`${e.t} ${e.sp} ${e.d>0?1:-1}`;
const blank=row=>row.map(v=>v==null?"":v); // empty cells, never the word "null"
// a burst of changes (a run of counter taps) goes as one request a few seconds after the last one
function syncSoon(ms=1500){if(!syncUrl)return;clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncNow(),ms);}
async function syncNow(manual){
  if(!syncUrl)return false;
  if(syncBusy){syncAgain=true;return false;}
  if(navigator.onLine===false){if(manual)toast("No signal right now. It'll sync when there is.");setSync();return false;}
  syncBusy=true;
  try{
    const todo=syncPending(),dels=[...syncDeleted],seasons=await allTallies(),taps=[];
    seasons.forEach(s=>{const ev=s.t.events||[];for(let i=Math.min(syncTaps[s.key]||0,ev.length);i<ev.length;i++)taps.push({key:s.key,i,e:ev[i]});});
    if(!todo.length&&!dels.length&&!taps.length&&!manual)return true;
    setSync();
    const n=Math.max(Math.ceil(todo.length/40),Math.ceil(taps.length/400),1); // keeps each request small
    for(let b=0;b<n;b++){
      const batch=todo.slice(b*40,b*40+40),tb=taps.slice(b*400,b*400+400),first=b===0;
      const body={format:"bite-book-sync",v:1,app:APP_VERSION,head:CSV_HEAD,
        catches:batch.map(x=>({id:x.c.id,row:blank(catchRow(x.c)),data:record(x.c)})),deleted:first?dels:[],
        tapHead:TAP_HEAD,taps:tb.map(x=>({id:tapId(x.e),row:blank(tapRow(x.key,x.e)),data:{season:x.key,t:x.e.t,sp:x.e.sp,d:x.e.d>0?1:-1,lake:x.e.lake||null}})),
        species:TALLY.map(([k])=>k)};
      const r=await fetch(syncUrl,{method:"POST",body:JSON.stringify(body),cache:"no-store"});
      const j=await r.json().catch(()=>null);
      if(!j||!j.ok)throw new Error((j&&j.error)||"the Sheet didn't answer");
      batch.forEach(x=>{syncMap[x.c.id]=x.sig;});
      tb.forEach(x=>{if((syncTaps[x.key]||0)<x.i+1)syncTaps[x.key]=x.i+1;});
      if(first){syncDeleted=syncDeleted.filter(id=>!dels.includes(id));kvSet("syncDeleted",syncDeleted);}
      if(j.resend){syncMap={};syncTaps={};syncAgain=true;} // the Sheet started fresh tabs (new columns): send everything again
      kvSet("syncMap",syncMap);kvSet("syncTaps",syncTaps);
      if(j.resend)break;
    }
    syncInfo={okAt:Date.now()};kvSet("syncInfo",syncInfo);
    if(manual)toast("Google Sheet is up to date");
    return true;
  }catch(e){
    console.warn("Google Sheet sync:",e);
    syncInfo={...syncInfo,failAt:Date.now(),error:String(e.message||e).slice(0,120)};kvSet("syncInfo",syncInfo);
    if(manual)toast("Couldn't reach the Google Sheet. It'll try again later.");
    return false;
  }finally{
    syncBusy=false;setSync();
    if(syncAgain){syncAgain=false;setTimeout(()=>syncNow(),400);}
  }
}
window.addEventListener("online",()=>syncNow());
document.addEventListener("visibilitychange",()=>{if(!document.hidden)syncNow();});
function syncStatus(){
  if(!syncUrl)return "";
  if(syncBusy)return "Sending to the Google Sheet…";
  const n=syncWaiting(),when=t=>timeLabel(new Date(t).toISOString());
  if(!n)return syncInfo.okAt?`Up to date · last sync ${when(syncInfo.okAt)}`:"Connected";
  return `${n} ${n===1?"change":"changes"} waiting for signal`+(syncInfo.failAt&&syncInfo.failAt>(syncInfo.okAt||0)?` · last try failed ${when(syncInfo.failAt)}`:"");
}
// Connecting checks the link first, so a typo, or Buck Book's link pasted by mistake, is caught on the spot.
async function connectSync(url){
  let j=null;
  try{const r=await fetch(url+"?action=ping",{cache:"no-store"});j=await r.json();}catch(e){console.warn(e);}
  if(!j)return "Couldn't reach that link. Check you have signal, and that the deployment's access is set to Anyone.";
  if(!j.ok||j.app!=="bite-book")return "That link works, but it isn't Bite Book's Sheet script (is it Buck Book's?). Paste the link from the Fishing Database's deployment.";
  if(url!==syncUrl){syncMap={};kvSet("syncMap",syncMap);syncDeleted=[];kvSet("syncDeleted",[]);syncTaps={};kvSet("syncTaps",syncTaps);} // a different Sheet gets everything
  syncUrl=url;await kvSet("syncUrl",url);syncInfo={};kvSet("syncInfo",syncInfo);
  toast(`Connected to "${String(j.sheet||"your Sheet").slice(0,40)}"`);
  setSync();syncNow();
  return "";
}
function disconnectSync(){syncUrl=null;req("kv","readwrite",s=>s.delete("syncUrl")).catch(()=>{});clearTimeout(syncTimer);setSync();toast("Google Sheet disconnected");}
/* Restore from the Sheet: for a new phone, or after iOS clears the app's storage. It only adds; nothing on the
   phone is deleted. A pin comes back if the phone doesn't have it, or if the Sheet's copy was edited more
   recently. Counter taps are merged by their exact time, so taps already on the phone aren't counted twice. */
const okId=id=>typeof id==="string"&&/^[A-Za-z0-9-]{6,64}$/.test(id);
const str=(v,n=500)=>typeof v==="string"?v.slice(0,n):undefined;
const num=v=>v===null||v===undefined||v===""?undefined:(isFinite(+v)?+v:undefined);
function cleanCatch(r){
  if(!r||!okId(r.id)||typeof r.lakeId!=="string"||!/^\d{8}$/.test(r.lakeId)||!isFinite(+r.x)||!isFinite(+r.y)||typeof r.createdAt!=="string")return null;
  const c={id:r.id,lakeId:r.lakeId,lakeName:str(r.lakeName,80),x:+r.x,y:+r.y,lat:num(r.lat),lon:num(r.lon),band:str(r.band,20)??null,depthTyped:num(r.depthTyped),
    species:str(r.species,40)||"Other",len:num(r.len),wt:num(r.wt),lure:str(r.lure,80)??null,variant:str(r.variant,80)??null,color:str(r.color,80)??null,
    struct:Array.isArray(r.struct)?r.struct.filter(s=>typeof s==="string").map(s=>s.slice(0,60)):[],bottom:str(r.bottom,60)??null,notes:str(r.notes,2000)??"",
    createdAt:r.createdAt.slice(0,40),updatedAt:str(r.updatedAt,40),gps:r.gps&&isFinite(+r.gps.acc)?{acc:+r.gps.acc}:null,synced:false};
  Object.keys(c).forEach(k=>{if(c[k]===undefined)delete c[k];});
  return c;
}
async function restoreFromSheet(){
  if(!syncUrl)return;
  if(navigator.onLine===false)return toast("Restoring needs signal");
  toast("Reading the Google Sheet…");
  let j;
  try{const r=await fetch(syncUrl+"?action=all",{cache:"no-store"});j=await r.json();if(!j||!j.ok)throw new Error(j&&j.error);}
  catch(e){console.error(e);return toast("Couldn't reach the Google Sheet");}
  try{
    let pins=0,taps=0;const gone=new Set(syncDeleted),edited=c=>c.updatedAt||c.createdAt||"";
    for(const raw of (Array.isArray(j.catches)?j.catches:[])){
      const c=cleanCatch(raw);if(!c||gone.has(c.id))continue;
      const mine=catches.find(k=>k.id===c.id);
      if(mine&&edited(mine)>=edited(c))continue;
      if(mine)Object.assign(mine,c);else catches.push(c);
      const k=mine||c;syncMap[k.id]=fingerprint(k);   // it's already on the Sheet as it is
      await persist(k);pins++;
    }
    catches.sort((a,b)=>(a.createdAt||"").localeCompare(b.createdAt||""));
    // counter taps, grouped by season
    const bySeason={};
    for(const t of (Array.isArray(j.taps)?j.taps:[])){
      if(!t||typeof t.season!=="string"||!/^\d{4}-\d{2}$/.test(t.season)||typeof t.t!=="string"||isNaN(Date.parse(t.t))||typeof t.sp!=="string")continue;
      (bySeason[t.season]=bySeason[t.season]||[]).push({t:t.t.slice(0,40),sp:t.sp.slice(0,30),d:+t.d>0?1:-1,lake:typeof t.lake==="string"&&/^\d{8}$/.test(t.lake)?t.lake:null});
    }
    for(const key of Object.keys(bySeason)){
      const isCur=key===tallySeason.key,t=isCur?tally:((await kvGet("tally-"+key))||{counts:{},events:[]});
      t.events=t.events||[];t.counts=t.counts||{};
      const have=new Set(t.events.map(tapId)),add=bySeason[key].filter(e=>!have.has(tapId(e)));
      if(!add.length)continue;
      add.forEach(e=>{have.add(tapId(e));t.events.push(e);t.counts[e.sp]=Math.max(0,(t.counts[e.sp]||0)+e.d);});
      t.events.sort((a,b)=>a.t.localeCompare(b.t));
      await kvSet("tally-"+key,t);syncTaps[key]=0;taps+=add.length; // order changed: send the season again (no duplicates, the IDs match)
    }
    kvSet("syncMap",syncMap);kvSet("syncTaps",syncTaps);
    renderPins();setSync();if(!$("#viewLog").hidden)renderLog();if(!$("#viewCount").hidden)renderCount();if(!$("#viewBest").hidden)renderBests();
    toast(pins||taps?`Restored ${pins} pin${pins===1?"":"s"} and ${taps} counter tap${taps===1?"":"s"}`:"Nothing new on the Google Sheet: this phone already has it all");
    syncNow();
  }catch(e){console.error(e);toast("The Google Sheet's data couldn't be read");}
}

/* ---------- "saved on phone" sheet ---------- */
const standalone=window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
function openInfo(){
  closeSheetIfOpen(); closeDetail(); closeLakePicker();
  const scr=$("#screen"), n=catches.length, lakes=new Set(catches.map(c=>c.lakeId)).size;
  const scrim=document.createElement("div");scrim.className="scrim lakescrim";scrim.addEventListener("click",closeLakePicker);
  const sh=document.createElement("div");sh.className="sheet lakesheet";sh.setAttribute("role","dialog");sh.setAttribute("aria-label","Saved on this phone");
  sh.innerHTML=`<div class="sheet-head"><div class="grab"></div><h3>Saved on this phone</h3><div class="sub"><span>${n} catch${n===1?"":"es"}${n?` on ${lakes} lake${lakes===1?"":"s"}`:""}</span></div></div>
  <div class="sheet-body info">
    <p>Everything you log saves on this iPhone the moment you tap Save, and it all works with no signal.</p>
    <div class="lookpick"><b>Look</b><div class="lookbtns" role="group" aria-label="Look"><button type="button" class="chip" data-look="natural" aria-pressed="${THEME==="natural"}">Modern natural</button><button type="button" class="chip" data-look="cartoon" aria-pressed="${THEME==="cartoon"}">Cartoon</button></div><span>Only changes how the app looks. Your catches and counts stay the same.</span></div>
    ${syncUrl?`<div class="gsheet on"><b>Google Sheet: on</b><span>Every pin and counter tap is copied to your Fishing Database Sheet on its own whenever the phone has signal. Nothing to do.</span><span class="gsstat" id="gsStat">${escapeHTML(syncStatus())}</span>
      <div class="gsbtns"><button type="button" class="btn btn-save mini" id="gsSync">Sync now</button><button type="button" class="btn btn-ghost mini" id="gsRestore">Restore from the Sheet</button></div>
      <button type="button" class="gslink" id="gsOff">Disconnect</button></div>`
    :`<div class="gsheet"><b>Google Sheet: off</b><span>Paste the web app link from the setup steps to copy every pin and counter tap to your Fishing Database Sheet automatically.</span>
      <div class="gsbtns"><input type="url" id="gsUrl" placeholder="https://script.google.com/…/exec" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Google Sheet web app link"><button type="button" class="btn btn-save mini" id="gsConnect">Connect</button></div>
      <p class="err" id="gsErr" hidden></p></div>`}
    <p>A spreadsheet file of every pin and count, to save to Files or email to yourself:</p>
    <button class="btn ${syncUrl?"btn-ghost":"btn-save"}" type="button" id="iCsv">Back up pins and counts (CSV)</button>
    <p id="iStore" class="muted">Checking storage…</p>
    ${standalone?"":`<p class="warn"><b>You're in Safari, not the app.</b> Tap Share, then "Add to Home Screen", and always open Bite Book from that icon. Catches logged here in Safari stay in Safari.</p>`}
    <p class="muted">Bite Book ${escapeHTML(APP_VERSION)}</p>
  </div>
  <div class="sheet-foot" style="grid-template-columns:1fr"><button class="btn btn-ghost" type="button" id="iClose">Close</button></div>`;
  scr.appendChild(scrim);scr.appendChild(sh);
  sh.querySelector("#iClose").addEventListener("click",closeLakePicker);
  sh.querySelector("#iCsv").addEventListener("click",exportCSV);
  sh.querySelectorAll("[data-look]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.look!==THEME)setTheme(b.dataset.look);}));
  if(syncUrl){
    sh.querySelector("#gsSync").addEventListener("click",()=>syncNow(true));
    sh.querySelector("#gsRestore").addEventListener("click",()=>{closeLakePicker();restoreFromSheet();});
    // disconnecting takes two taps, like Delete
    const off=sh.querySelector("#gsOff");
    off.addEventListener("click",()=>{
      if(!off.dataset.armed){off.dataset.armed="1";off.textContent="Tap again to stop syncing (nothing is deleted)";setTimeout(()=>{if(off.isConnected){delete off.dataset.armed;off.textContent="Disconnect";}},4000);return;}
      disconnectSync();openInfo();
    });
  }else{
    const go=sh.querySelector("#gsConnect"),inp=sh.querySelector("#gsUrl"),err=sh.querySelector("#gsErr");
    const fail=m=>{err.textContent=m;err.hidden=false;go.disabled=false;go.textContent="Connect";};
    go.addEventListener("click",async()=>{
      const url=inp.value.trim();err.hidden=true;
      if(!SYNC_RE.test(url))return fail("That isn't the web app link from the setup steps. It starts with https://script.google.com and ends with /exec.");
      go.disabled=true;go.textContent="Checking…";
      const m=await connectSync(url);
      if(m)return fail(m);
      if(sh.isConnected)openInfo();
    });
    inp.addEventListener("keydown",e=>{if(e.key==="Enter")go.click();});
  }
  (async()=>{let t="Storage: can't tell on this browser.";try{if(navigator.storage&&navigator.storage.persisted){const ok=await navigator.storage.persisted();t=ok?"Storage is protected: iOS won't clear it to free up space.":(standalone?"Storage isn't protected yet. It will ask after your first save.":"Storage isn't protected in Safari. Use the Home Screen app.");}}catch(_){}const el=sh.querySelector("#iStore");if(el)el.textContent=t;})();
}
$("#syncPill").addEventListener("click",openInfo);
/* ---------- lakes ---------- */
function loadLake(lake){
  closeSheetIfOpen(); closeDetail(); closeLakePicker();
  cur=lake; levels=parseLevels(lake); R=rng(+lake.id); logFilter="All";
  drawMap(); view={x:0,y:0,w:VB.w,h:VB.h}; applyView();
  kvSet("lastLake",lake.id);
  $("#lakeName").textContent=lakeTitle(lake)+" ▾";
  $("#lakeMeta").textContent=`${lake.town} · ${lake.acres} acres · deepest ${lake.maxDepth} ft`;
  svg.setAttribute("aria-label",`Cartoon depth map of ${lakeTitle(lake)}. Tap the lake to drop a pin.`);
  renderPins(); if(!$("#viewLog").hidden) renderLog();
}
function closeLakePicker(){document.querySelectorAll("#screen .lakesheet, #screen .lakescrim").forEach(e=>e.remove());}
function openLakePicker(){
  closeSheetIfOpen(); closeDetail();
  const scr=$("#screen");
  const scrim=document.createElement("div");scrim.className="scrim lakescrim";scrim.addEventListener("click",closeLakePicker);
  const sh=document.createElement("div");sh.className="sheet lakesheet";sh.setAttribute("role","dialog");sh.setAttribute("aria-label","Choose a lake");
  sh.innerHTML=`<div class="sheet-head"><div class="grab"></div><h3>Your lakes</h3><div class="sub"><span>Maps built from DNR depth contours</span></div></div><div class="sheet-body" style="gap:8px;padding:12px 16px">${LAKES.map(l=>{const n=catches.filter(c=>c.lakeId===l.id).length;return `<button class="lakerow" type="button" data-id="${l.id}" aria-pressed="${l.id===cur.id}"><b>${lakeTitle(l)}</b><span>${l.town} · ${l.acres} acres · deepest ${l.maxDepth} ft</span><em>${n?n+" pin"+(n>1?"s":""):""}</em></button>`;}).join("")}<p class="empty-row" style="padding:4px 0">Adding another lake takes one script run on your PC.</p></div><div class="sheet-foot" style="grid-template-columns:1fr"><button class="btn btn-ghost" type="button" id="bLakeClose">Close</button></div>`;
  scr.appendChild(scrim);scr.appendChild(sh);
  sh.querySelector("#bLakeClose").addEventListener("click",closeLakePicker);
  sh.querySelectorAll(".lakerow").forEach(b=>b.addEventListener("click",()=>{const l=LAKES.find(k=>k.id===b.dataset.id);loadLake(l);toast(lakeTitle(l)+" loaded");}));
}
$("#lakePick").addEventListener("click",openLakePicker);

/* ---------- start ---------- */
const lastLake=await kvGet("lastLake");
loadLake(LAKES.find(l=>l.id===lastLake)||LAKES[0]);
if(catches.some(c=>c.lakeId===cur.id))$("#hint").hidden=true;
setSync();
syncNow(); // anything logged with no signal goes to the Sheet now
$("#boot").remove();
if(!standalone){ // first visit in Safari: show how to install, since Safari and the icon keep separate data
  const b=document.createElement("div");b.className="installtip";
  b.innerHTML=`<b>Install Bite Book</b><span>Tap Share <svg viewBox="0 0 20 24" aria-hidden="true"><path d="M10 2v13M5.5 6.5 10 2l4.5 4.5M4 11H2.5v11h15V11H16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>, then "Add to Home Screen". Always open it from that icon: catches logged here in Safari stay in Safari.</span><button type="button" aria-label="Hide">×</button>`;
  b.querySelector("button").addEventListener("click",()=>b.remove());
  $("#screen").appendChild(b);
}

})();

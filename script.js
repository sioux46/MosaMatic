// Palettes prédéfinies (ordre c1, c2, c3, c4)
const mosaicPalettes = [
  [
    "#d05860",
    "#dccbcc",
    "#646d82",
    "#afc1c0"
  ],
  [
    "#e9a9b5",
    "#f5dfbd",
    "#a6c8df",
    "#b7d5bc"
  ],
  [
    "#a64029",
    "#dfb36a",
    "#75452d",
    "#ce792f"
  ],
  [
    "#245b91",
    "#f1e7cf",
    "#3a9fa6",
    "#d5a84b"
  ],
  [
    "#565c61",
    "#d5cec2",
    "#8d918b",
    "#b3a18b"
  ],
  [
    "#294b38",
    "#b9c99c",
    "#68865a",
    "#82704b"
  ],
  [
    "#163c60",
    "#a6d9df",
    "#367d9b",
    "#62b7b4"
  ],
  [
    "#d92732",
    "#f4f0e5",
    "#2052a0",
    "#f5ca30"
  ],
  [
    "#163c39",
    "#d7b36a",
    "#22282e",
    "#e8dfc8"
  ],
  [
    "#b75e45",
    "#edcfaf",
    "#864b3c",
    "#d69b79"
  ],
  [
    "#303030",
    "#e1e1e1",
    "#777777",
    "#aaaaaa"
  ],
  [
    "#ee3983",
    "#ffe34b",
    "#5738ce",
    "#24c5bf"
  ],
  [
    "#a9363d",
    "#e9e1d2",
    "#293e50",
    "#8c9c91"
  ],
  [
    "#8276b1",
    "#f3d68a",
    "#718b58",
    "#ded5c1"
  ],
  [
    "#a35d3c",
    "#e0b28a",
    "#456d69",
    "#67473b"
  ],
  [
    "#252842",
    "#737ba9",
    "#484d75",
    "#b7b5d2"
  ]
];

function currentPaletteColors() {
    return [1, 2, 3, 4].map(i => $('#color' + i).val().toLowerCase());
}

function syncPaletteSelect() {
    const colors = currentPaletteColors();
    const index = mosaicPalettes.findIndex(p => p.every((c, i) => c === colors[i]));
    $('#paletteSelect').val(index < 0 ? 'custom' : String(index));
}

function applyPaletteColors(colors) {
    // Couleurs uniquement : conserver le modèle et les nuances de chaque pièce.
    colors.forEach((color, i) => $('#color' + (i + 1)).val(color));
    updateNuances();
    syncPaletteSelect();
}

let timer = null;
let min = 33;
let max = 5000;

let formVisible = true;
const colGauche = 'col-md-6 col-sm-6'; // 'col-lg-6 col-md-7 col-sm-8'; // form
const colDroite = 'col-md-6 col-sm-6'; // 'col-lg-6 col-md-5 col-sm-4'; // mosaic
let mosaPixUnit = 0.002;

let gridLine = 2.5;//2.5;

let animPhase = 1;
let animFlage = true;
// vidéo

// Les coordonnées sont exprimées en cellules, indépendamment du zoom.
let lockedPieces = [];
let renderedLocks = new Map();

function refreshLockMarkers() { refreshCanvasLocks(); queueCanvas(); }
function togglePieceLock(event) { toggleCanvasLock(event); }
function unlockAllPieces() { lockedPieces=[]; renderedLocks.clear(); refreshLockMarkers(); }

// Tirage pondéré parmi les pièces qui peuvent réellement être placées.
function chooseWeightedPiece(pieces, grid, y, x, H, L) {
    const candidates = pieces.filter(p => p.weight > 0 &&
        canPlace(grid, y, x, p.h, p.w, H, L));
    const total = candidates.reduce((sum, p) => sum + p.weight, 0);
    if (!total) return null;
    let draw = Math.random() * total;
    for (const p of candidates) {
        draw -= p.weight;
        if (draw < 0) return p;
    }
    return candidates[candidates.length - 1];
}

function updateWeightControls() {
    $('#weightControls').toggle($('#weighting').prop('checked'));
    for (let i = 1; i <= 4; i++) {
        $('#weightValue' + i).text($('#weight' + i).val());
    }
}

// Photographie locale : échantillonnage et analyse des couleurs.
let photoImage = null, photoCells = null, photoPalette = [], photoRequest = 0;
// Cache borné à la dernière image et aux dernières dimensions.
let photoSampleCache=null, photoBackgroundCache=null, photoGenerationFidelity=0;
const MM_PERF_DEBUG=false;
const mmPerf={last:{},lastLog:0,frames:0,frameStart:0};
function mmMeasure(name,start){if(!MM_PERF_DEBUG)return;mmPerf.last[name]=Math.round((performance.now()-start)*10)/10;}
function mmReport(){
 if(!MM_PERF_DEBUG)return;
 const now=performance.now();
 if(!mmPerf.frameStart)mmPerf.frameStart=now;
 mmPerf.frames++;
 if(now-mmPerf.lastLog<2000)return;
 console.info('[MosaMagic perf]',{...mmPerf.last,renderFPS:Math.round(1000* Math.max(0,mmPerf.frames-1)/Math.max(1,now-mmPerf.frameStart)*10)/10});
 mmPerf.lastLog=now;mmPerf.frames=0;mmPerf.frameStart=now;
}
function photoActive() { return !!photoImage && $('#photoMode').prop('checked'); }
function photoHex(c) { return '#' + c.map(v => Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join(''); }
function photoRGB(h) { return [1,3,5].map(i=>parseInt(h.slice(i,i+2),16)); }
function photoDistance(a,b) { return a.reduce((sum,v,i)=>sum+(v-b[i])**2,0); }
function photoNearest(c,p) { return p.reduce((a,b)=>photoDistance(c,b)<photoDistance(c,a)?b:a); }
function photoSample(w,h) {
    const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,w,h);
    // Recadrage centré sans déformation.
    const scale=Math.max(w/photoImage.naturalWidth,h/photoImage.naturalHeight);
    const dw=photoImage.naturalWidth*scale, dh=photoImage.naturalHeight*scale;
    ctx.drawImage(photoImage,(w-dw)/2,(h-dh)/2,dw,dh);
    const d=ctx.getImageData(0,0,w,h).data;
    return Array.from({length:w*h},(_,i)=>[d[i*4],d[i*4+1],d[i*4+2]]);
}
function extractPhotoPalette() {
    const pixels=photoSample(64,64); let centers=[pixels[0]];
    while(centers.length<4) centers.push(pixels.reduce((a,b)=>Math.min(...centers.map(c=>photoDistance(b,c)))>Math.min(...centers.map(c=>photoDistance(a,c)))?b:a));
    for(let k=0;k<12;k++) {
        const sums=centers.map(()=>[0,0,0,0]);
        for(const p of pixels) { const i=centers.indexOf(photoNearest(p,centers)); p.forEach((v,j)=>sums[i][j]+=v); sums[i][3]++; }
        centers=centers.map((c,i)=>sums[i][3]?sums[i].slice(0,3).map(v=>v/sums[i][3]):c);
    }
    return centers.map(photoHex);
}
function photoRegion(x,y,w,h,L) {
    const samples=[];
    for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) samples.push(photoCells[j*L+i]);
    const mean=[0,1,2].map(k=>samples.reduce((s,c)=>s+c[k],0)/samples.length);
    return {mean,error:samples.reduce((s,c)=>s+photoDistance(c,mean),0)/samples.length/3};
}
function choosePhotoPiece(pieces,grid,y,x,H,L) {
    const fidelity=photoGenerationFidelity;
    const candidates=pieces.filter(p=>p.weight>0 && canPlace(grid,y,x,p.h,p.w,H,L));
    const scores=candidates.map(p=>p.weight*(1+0.8*(p.w*p.h-1))*Math.exp(-fidelity*photoRegion(x,y,p.w,p.h,L).error/350));
    let draw=Math.random()*scores.reduce((a,b)=>a+b,0);
    for(let i=0;i<scores.length;i++){draw-=scores[i];if(draw<0)return candidates[i];}
    return candidates[candidates.length-1] || null;
}
function refreshPhotoControls(){
    $('#photoControls').toggle($('#photoMode').prop('checked'));
    $('#photoOpacityValue').text($('#photoOpacity').val()+' %');
    $('#photoOpacity').prop('disabled',!$('#photoMode').prop('checked') || !$('#photoBackground').prop('checked'));
    $('#photoValue').text($('#photoFidelity').val()+' %');
    $('#photoStatus').text(!photoImage && canvasModel?.importedPhoto?'Recharge la photographie source pour afficher le fond.':photoImage?'Image locale chargée':canvasModel?.importedPhoto?'Composition importée — photographie source absente.':'Choisis une photographie.');
}
function fitPhoto(){
    if(!photoImage)return;
    const ratio=photoImage.naturalWidth/photoImage.naturalHeight;
    const n=Math.max(30,Math.min(dimensionLimit(),Number($('#width').val())||30));
    const w=Math.max(2,Math.round(ratio>=1?n:n*ratio)), h=Math.max(2,Math.round(ratio>=1?n/ratio:n));
    $('#square').prop('checked',w===h && !proportionsEnabled());
    proportionRatio=w/h; setDimensions(w,h); scheduleUpdate();
}

// Catégories numériques et anciens alias : mêmes identifiants internes c1-c4.
const ruleTypes={11:"c1",22:"c2",21:"c3",12:"c4",A:"c1",B:"c2",C:"c3",D:"c4"};
const ruleAliases={A:"11",B:"22",C:"21",D:"12"};
function normalizeRuleText(text){
 return text.split(/(\r?\n)/).map(raw=>{
  const i=raw.indexOf("#"), code=i<0?raw:raw.slice(0,i), comment=i<0?"":raw.slice(i);
  return code.replace(/^(\s*)([A-D])(?=\s*[!+>^@])/i,(_,space,type)=>space+ruleAliases[type.toUpperCase()])
   .replace(/([!+>^]\s*)([A-D])(?=\s*(?:~|$))/i,(_,op,type)=>op+ruleAliases[type.toUpperCase()])+comment;
 }).join("");
}
const rulePresets={custom:'',isolation:'11 ! 11\n11 ! 12',zones:'12 @ bord ~ 90\n21 @ centre ~ 90',group:'regroupement ~ 70',neighbors:'22 + 21 ~ 80\n11 ! 11'};
function parseRules(text){
 const rules=[]; const errors=[];
 text.split(/\r?\n/).forEach((raw,i)=>{
  const line=raw.split('#')[0].trim(); if(!line)return;
  const m=line.match(/^(11|22|21|12|[A-D])\s*([!+>^@])\s*(11|22|21|12|[A-D]|centre|bord|haut|bas|gauche|droite)(?:\s*~\s*(\d{1,3}))?$/i);
  const g=line.match(/^regroupement\s*~\s*(\d{1,3})$/i);
  if(g&&+g[1]<=100){rules.push({op:'group',strength:+g[1]});return;}
  if(!m || (m[2]==='@')===Object.prototype.hasOwnProperty.call(ruleTypes,m[3].toUpperCase()) || (m[4]!==undefined&&+m[4]>100)){errors.push('Ligne '+(i+1)+' : règle invalide');return;}
  rules.push({a:ruleTypes[m[1].toUpperCase()],op:m[2],b:m[2]==='@'?m[3].toLowerCase():ruleTypes[m[3].toUpperCase()],strength:m[4]===undefined?null:+m[4],line:i+1});
 });
 return {rules,errors};
}
function ruleNeighbors(grid,x,y,w,h,H,L){
 const n={left:new Set(),right:new Set(),up:new Set(),down:new Set()};
 for(let j=y;j<y+h;j++){if(x)n.left.add(grid[j][x-1]);if(x+w<L)n.right.add(grid[j][x+w]);}
 for(let i=x;i<x+w;i++){if(y)n.up.add(grid[y-1][i]);if(y+h<H)n.down.add(grid[y+h][i]);}
 n.all=new Set([...n.left,...n.right,...n.up,...n.down]);return n;
}
function ruleZone(zone,x,y,w,h,H,L){
 const a=(x+w/2)/L,b=(y+h/2)/H;
 return ({centre:a>=.25&&a<=.75&&b>=.25&&b<=.75,bord:x===0||y===0||x+w===L||y+h===H,haut:b<=.5,bas:b>=.5,gauche:a<=.5,droite:a>=.5})[zone];
}
function ruleSatisfied(r,type,n,x,y,w,h,H,L){
 if(r.op==='!')return !(type===r.a&&n.all.has(r.b)||type===r.b&&n.all.has(r.a));
 if(type!==r.a)return true;
 if(r.op==='@')return ruleZone(r.b,x,y,w,h,H,L);
 return (r.op==='+'?n.all:r.op==='>'?n.right:n.up).has(r.b);
}
function ruleScore(rules,p,grid,x,y,H,L){
 const n=ruleNeighbors(grid,x,y,p.w,p.h,H,L);let score=1;
 for(const r of rules){
  if(r.op==='group'){if(n.all.has(p.class))score*=1+r.strength/10;continue;}
  const ok=ruleSatisfied(r,p.class,n,x,y,p.w,p.h,H,L);
  if(r.strength===null){if(!ok&&(r.op==='!'||r.op==='@'))return 0; if(!ok)score*=.2;}
  else if(!ok)score*=Math.exp(-r.strength/20);
  // Encourager la satisfaction des obligations des pièces déjà posées.
  if(r.b===p.class&&['+','>','^'].includes(r.op)&&(r.op==='+'?n.all:r.op==='>'?n.left:n.down).has(r.a))score*=1+(r.strength??100)/15;
 }
 return score;
}
function ruleCheck(rules,grid,placed,H,L){
 const failures=new Map();
 for(const p of placed){const n=ruleNeighbors(grid,p.x,p.y,p.w,p.h,H,L);for(const r of rules){if(r.strength===null&&!ruleSatisfied(r,p.type,n,p.x,p.y,p.w,p.h,H,L))failures.set(r.line,(failures.get(r.line)||0)+1);}}
 return failures;
}
function refreshRules(){
 $('#ruleControls').toggle($('#rulesEnabled').prop('checked'));
 const parsed=parseRules($('#ruleText').val()||'');
 $('#ruleStatus').text(parsed.errors.join(' ; ')||parsed.rules.length+' règle(s) valide(s) — Magic pour appliquer.');
 return parsed;
}
function generateRuleGrid(H,L,pieces,photographic,weighting){
 const {rules,errors}=parseRules($('#ruleText').val()||'');
 if(errors.length){$('#ruleStatus').text(errors.join(' ; '));return;}
 const active=pieces.filter(p=>!weighting||p.weight>0);
 const attempts=Math.max(2,Math.min(24,Math.floor(400000/(H*L))));
 let reason='';
 for(let attempt=0;attempt<attempts;attempt++){
  const grid=Array.from({length:H},()=>Array(L).fill(null)), ids=Array.from({length:H},()=>Array(L).fill(null));
  const locks=new Map(), means=new Map(), placed=[];let id=0,failed=false;
  function put(p,x,y,lock){id++;placePiece(grid,y,x,p.h,p.w,p.class);placePiece(ids,y,x,p.h,p.w,id);placed.push({x,y,w:p.w,h:p.h,type:p.class});if(lock)locks.set(id,lock);else if(photographic)means.set(id,photoHex(photoRegion(x,y,p.w,p.h,L).mean));}
  for(const lock of lockedPieces){const p=pieces.find(p=>p.class===lock.type&&p.w===lock.w&&p.h===lock.h);if(!p||lock.x<0||lock.y<0||!canPlace(grid,lock.y,lock.x,p.h,p.w,H,L)){failed=true;reason='Pièce verrouillée incompatible avec les dimensions.';break;}put(p,lock.x,lock.y,lock);}
  if(failed)break;
  const fidelity=photographic?Number($('#photoFidelity').val())/100:0;
  for(let y=0;y<H&&!failed;y++)for(let x=0;x<L;x++){
   if(grid[y][x]!==null)continue;
   const candidates=active.filter(p=>canPlace(grid,y,x,p.h,p.w,H,L));
   const scores=candidates.map(p=>ruleScore(rules,p,grid,x,y,H,L)*(weighting?p.weight:25)*(photographic?(1+.8*(p.w*p.h-1))*Math.exp(-fidelity*photoRegion(x,y,p.w,p.h,L).error/350):1));
   const total=scores.reduce((a,b)=>a+b,0);if(!(total>0)){failed=true;reason='Aucun placement autorisé dans une zone.';break;}
   let draw=Math.random()*total;let k=0;while(k<scores.length-1&&draw>=scores[k])draw-=scores[k++];put(candidates[k],x,y,null);
  }
  if(failed)continue;
  const failures=ruleCheck(rules,grid,placed,H,L);
  if(failures.size){reason='Contraintes non satisfaites : lignes '+[...failures.keys()].join(', ');continue;}
  renderedLocks=locks;renderGrid(grid,H,L,ids,means);$('#ruleStatus').text('Composition valide — '+rules.length+' règle(s), '+(attempt+1)+' essai(s).');return;
 }
 $('#ruleStatus').text('Aucune solution trouvée. '+reason+' Mosaïque précédente conservée.');
}

function mutationPercent(){return Number($('#mutation').val());}
function refreshMutation(){ $('#mutationValue').text(mutationPercent()+' %'); }
// Ne modifier que des pièces entières, sans toucher au modèle de l’historique.
function mutateGrid(H,L,pieces,photographic,weighting,percent){
 const m=canvasModel, status=$('#mutationStatus');
 const candidates=Array.from(m.pieces.values()).filter(p=>!renderedLocks.has(p.id));
 const count=Math.round(candidates.length*percent/100);
 if(!count){status.text('Aucune pièce à modifier.');return;}
 const enabled=$('#rulesEnabled').prop('checked');
 const parsed=enabled?parseRules($('#ruleText').val()||''):{rules:[],errors:[]};
 if(parsed.errors.length){status.text(parsed.errors.join(' ; '));return;}
 const active=pieces.filter(p=>!weighting||p.weight>0);
 const attempts=enabled?Math.max(2,Math.min(24,Math.floor(400000/(H*L)))):1;
 const fidelity=photographic?Number($('#photoFidelity').val())/100:0;
 for(let attempt=0;attempt<attempts;attempt++){
  // Zone compacte autour d’une pièce tirée au hasard : moins de trous isolés.
  const seed=candidates[Math.floor(Math.random()*candidates.length)];
  const distance=p=>Math.abs(p.x+p.w/2-seed.x-seed.w/2)+Math.abs(p.y+p.h/2-seed.y-seed.h/2);
  const selected=new Set(candidates.slice().sort((a,b)=>distance(a)-distance(b)).slice(0,count).map(p=>p.id));
  const grid=Array.from({length:H},()=>Array(L).fill(null));
  const ids=Array.from({length:H},()=>Array(L).fill(null));
  const next=new Map(), locks=new Map();let id=0,failed=false;
  function put(p){const q={...p,id:++id};next.set(id,q);placePiece(grid,q.y,q.x,q.h,q.w,q.type);placePiece(ids,q.y,q.x,q.h,q.w,id);return id;}
  for(const p of m.pieces.values())if(!selected.has(p.id)){
   const n=put(p);if(renderedLocks.has(p.id))locks.set(n,renderedLocks.get(p.id));
  }
  for(let y=0;y<H&&!failed;y++)for(let x=0;x<L;x++){
   if(grid[y][x]!==null)continue;
   const options=active.filter(p=>canPlace(grid,y,x,p.h,p.w,H,L));
   const scores=options.map(p=>(enabled?ruleScore(parsed.rules,p,grid,x,y,H,L):1)*(weighting?p.weight:25)*(photographic?(1+.8*(p.w*p.h-1))*Math.exp(-fidelity*photoRegion(x,y,p.w,p.h,L).error/350):1));
   const total=scores.reduce((a,b)=>a+b,0);let p;
   if(total>0){let draw=Math.random()*total,k=0;while(k<scores.length-1&&draw>=scores[k])draw-=scores[k++];p=options[k];}
   else if(enabled){failed=true;break;}
   else p={w:1,h:1,class:'c0'};
   put({x,y,w:p.w,h:p.h,type:p.class,shade:Math.random()*2-1,photo:photographic&&p.class!=='c0'?photoHex(photoRegion(x,y,p.w,p.h,L).mean):undefined});
  }
  if(failed||enabled&&ruleCheck(parsed.rules,grid,next.values(),H,L).size)continue;
  renderedLocks=locks;canvasModel={...m,pieceGrid:ids,pieces:next};mountCanvas();historyQueue();
  status.text(count+' emplacement(s) de pièces sélectionné(s).');
  if(enabled)$('#ruleStatus').text('Mutation valide — '+parsed.rules.length+' règle(s).');
  return;
 }
 status.text('Mutation impossible : composition conservée.');
}
function globalSymmetryActive(){return $('#symmetryEnabled').prop('checked')&&['vertical','horizontal','double','central','radial'].includes($('#symmetryMode').val());}
// Migration des sauvegardes antérieures au menu « Aucune ».
function savedGlobalSymmetryMode(fields){
 if(fields.symmetry===false)return 'none';
 return fields.symmetryMode===undefined?(fields.symmetry===true?'vertical':'none'):fields.symmetryMode;
}
function savedSymmetryEnabled(fields){
 return typeof fields.symmetryEnabled==='boolean'?fields.symmetryEnabled:
   ['vertical','horizontal','double','central','radial'].includes(savedGlobalSymmetryMode(fields))||['vertical','horizontal','double','central','radial'].includes(fields.localShapeSymmetry);
}
function refreshSymmetry(){
 const enabled=$('#symmetryEnabled').prop('checked'), global=globalSymmetryActive();
 $('#symmetryControls').toggle(enabled);$('#globalSymmetryControls').toggle(global);
 $('#symmetryEnabled').attr('aria-expanded',String(enabled));
 $('#symmetryStatus').text('');
 refreshLocalOrientation();
}
function refreshLocalOrientation(){
 const active=$('#symmetryEnabled').prop('checked')&&$('#localShapeSymmetry').val()!=='none';
 $('#localOrientation').prop('disabled',!active);
 $('#btnOrientationMagic').prop('disabled',!active||$('#localOrientation').val()!=='random');
}
function symmetryKey(p){return [p.x,p.y,p.w,p.h].join(',');}
function symmetryOrbit(p,H,L,mode){
 const a={...p}, v=q=>({...q,x:L-q.x-q.w}), h=q=>({...q,y:H-q.y-q.h});
 const r=q=>({...q,x:L-q.y-q.h,y:q.x,w:q.h,h:q.w,type:q.type==='c3'?'c4':q.type==='c4'?'c3':q.type});
 const list=mode==='vertical'?[a,v(a)]:mode==='horizontal'?[a,h(a)]:mode==='double'?[a,v(a),h(a),h(v(a))]:mode==='central'?[a,h(v(a))]:[a,r(a),r(r(a)),r(r(r(a)))];
 return [...new Map(list.map(q=>[symmetryKey(q),q])).values()];
}
function generateSymmetricGrid(H,L,pieces,photographic,weighting,allowMutation){
 const mode=$('#symmetryMode').val(), colors=$('#symmetryColors').prop('checked'), status=$('#symmetryStatus');
 const fail=t=>status.text(t+' Composition conservée.');
 if(mode==='radial'&&H!==L)return fail('La symétrie radiale exige une mosaïque carrée.');
 const m=canvasModel, percent=mutationPercent();
 let partial=allowMutation&&m?.H===H&&m?.L===L&&percent<100;
 if(m?.importedPhoto&&!photographic&&$('#photoMode').prop('checked'))return fail('Recharge la photographie source.');
 const parsed=$('#rulesEnabled').prop('checked')?parseRules($('#ruleText').val()||''):{rules:[],errors:[]};
 if(parsed.errors.length)return fail(parsed.errors.join(' ; '));
 const orbit=p=>symmetryOrbit(p,H,L,mode), active=pieces.filter(p=>!weighting||p.weight>0);
 const byKey=new Map(m?.H===H&&m?.L===L?[...m.pieces.values()].map(p=>[symmetryKey(p),p]):[]);
 const locked=new Map(lockedPieces.map(p=>[symmetryKey(p),p]));
 // Les verrouillages préexistants doivent déjà former des orbites compatibles.
 for(const p of lockedPieces)for(const q of orbit(p)){
  const l=locked.get(symmetryKey(q));if(!l||l.type!==q.type||colors&&(l.color!==p.color||l.shade!==p.shade))return fail('Verrouillages incompatibles avec la symétrie.');
 }
 // Si la composition ne respecte pas encore la symétrie demandée,
 // régénérer toutes les pièces libres une seule fois, sans modifier le curseur.
 if(partial){
  for(const p of byKey.values()){
   if(orbit(p).some(q=>{const old=byKey.get(symmetryKey(q));return !old||old.type!==q.type||colors&&(old.shade!==p.shade||old.photo!==p.photo||(old.symColor||old.type)!==(p.symColor||p.type));})){
    partial=false;break;
   }
  }
 }
 let keep=[];
 if(partial){
  const free=[...byKey.values()].filter(p=>!locked.has(symmetryKey(p))), count=Math.round(free.length*percent/100);
  if(!count)return;
  const seed=free[Math.floor(Math.random()*free.length)], dist=p=>Math.abs(p.x+p.w/2-seed.x-seed.w/2)+Math.abs(p.y+p.h/2-seed.y-seed.h/2);
  const remove=new Set();for(const p of free.sort((a,b)=>dist(a)-dist(b))){if(remove.size>=count)break;for(const q of orbit(p))remove.add(symmetryKey(q));}
  keep=[...byKey.values()].filter(p=>!remove.has(symmetryKey(p)));
 }else keep=lockedPieces.map(p=>({...p,photo:byKey.get(symmetryKey(p))?.photo,symColor:byKey.get(symmetryKey(p))?.symColor}));
 const attempts=Math.max(2,Math.min(24,Math.floor(400000/(H*L)))), fidelity=Number($('#photoFidelity').val())/100;
 for(let attempt=0;attempt<attempts;attempt++){
  const grid=Array.from({length:H},()=>Array(L).fill(null)),ids=Array.from({length:H},()=>Array(L).fill(null)),next=new Map(),links=new Map();let id=0,failed=false;
  function put(p){const q={...p,id:++id};next.set(id,q);placePiece(grid,q.y,q.x,q.h,q.w,q.type);placePiece(ids,q.y,q.x,q.h,q.w,id);const l=locked.get(symmetryKey(q));if(l)links.set(id,l);}
  for(const p of keep){if(p.x<0||p.y<0||!canPlace(grid,p.y,p.x,p.h,p.w,H,L)){failed=true;break;}put(p);}
  if(failed)return fail('Pièces conservées incompatibles.');
  for(let y=0;y<H&&!failed;y++)for(let x=0;x<L;x++){
   if(grid[y][x]!==null)continue;
   const options=[];
   for(const p of active){const group=orbit({x,y,w:p.w,h:p.h,type:p.class});const cells=new Set();let score=1;
    for(const q of group){const a=active.find(a=>a.class===q.type);if(!a||q.x<0||q.y<0||!canPlace(grid,q.y,q.x,q.h,q.w,H,L)){score=0;break;}
     for(let yy=q.y;yy<q.y+q.h;yy++)for(let xx=q.x;xx<q.x+q.w;xx++){const k=yy*L+xx;if(cells.has(k))score=0;cells.add(k);}
     score*=Math.pow(ruleScore(parsed.rules,a,grid,q.x,q.y,H,L)*(weighting?a.weight:25)*(photographic?Math.exp(-fidelity*photoRegion(q.x,q.y,q.w,q.h,L).error/350):1),1/group.length);
    }if(score>0)options.push({group,score});
   }
   const total=options.reduce((s,o)=>s+o.score,0);if(!total){failed=true;break;}
   let draw=Math.random()*total,k=0;while(k<options.length-1&&draw>=options[k].score)draw-=options[k++].score;
   const group=options[k].group,shade=Math.random()*2-1,photo=photographic?photoHex(photoRegion(x,y,group[0].w,group[0].h,L).mean):undefined;
   for(const q of group)put({...q,shade:colors?shade:Math.random()*2-1,photo:colors?photo:photographic?photoHex(photoRegion(q.x,q.y,q.w,q.h,L).mean):undefined,symColor:colors?group[0].type:undefined});
  }
  if(failed||ruleCheck(parsed.rules,grid,next.values(),H,L).size)continue;
  renderedLocks=links;canvasModel={H,L,pieceGrid:ids,pieces:next};mountCanvas();historyQueue();status.text('Composition symétrique.');return;
 }
 fail('Aucune solution symétrique trouvée.');
}
function generateMosaicGrid(allowMutation=false) {

    let H = parseInt($('#height').val());
    let L = parseInt($('#width').val());


    let pieces = [
        { w: 1, h: 1, class: 'c1' },
        { w: 2, h: 2, class: 'c2' },
        { w: 2, h: 1, class: 'c3' },
        { w: 1, h: 2, class: 'c4' },
    ];

    if (!Number.isInteger(H) || !Number.isInteger(L) || H<2 || L<2 || H>dimensionLimit() || L>dimensionLimit()) return;
    const photographic = photoActive();
    if (photographic) {
      const start=performance.now();
      photoGenerationFidelity=Number($('#photoFidelity').val())/100;
      if(!photoSampleCache || photoSampleCache.image!==photoImage || photoSampleCache.L!==L || photoSampleCache.H!==H){
        photoSampleCache={image:photoImage,L,H,cells:photoSample(L,H)};
      }
      photoCells=photoSampleCache.cells;
      mmMeasure('analysePhotoMs',start);
    }
    const photoMeans = new Map();
    const weighting = $('#weighting').prop('checked');
    if (weighting || photographic) {
        pieces.forEach((p, i) => {
            // Les switches de catégories contrôlent uniquement le rendu,
            // dans tous les modes ; seuls les poids régissent la génération.
            p.weight = weighting ? Number($('#weight' + (i + 1)).val()) : 25;
        });
    }

    $('#mutationStatus').text('');
    if(globalSymmetryActive())return generateSymmetricGrid(H,L,pieces,photographic,weighting,allowMutation);
    if(allowMutation && canvasModel?.H===H && canvasModel?.L===L && mutationPercent()<100){
      if(mutationPercent()===0)return;
      if(canvasModel.importedPhoto && !photographic && $('#photoMode').prop('checked')){ $('#mutationStatus').text('Recharge la photographie source pour effectuer une mutation.');return; }
      return mutateGrid(H,L,pieces,photographic,weighting,mutationPercent());
    }
    if ($('#rulesEnabled').prop('checked')) return generateRuleGrid(H,L,pieces,photographic,weighting);

    let grid = Array.from({ length: H }, () => Array(L).fill(null));
    let pieceGrid = Array.from({ length: H }, () => Array(L).fill(null));
    let pieceId = 0;
    renderedLocks = new Map();
    lockedPieces = lockedPieces.filter(p => {
        if (!p || ![p.x,p.y,p.w,p.h].every(Number.isInteger) || p.x < 0 || p.y < 0 || !pieces.some(q => q.class === p.type && q.w === p.w && q.h === p.h) || !canPlace(grid,p.y,p.x,p.h,p.w,H,L)) return false;
        const id = ++pieceId;
        placePiece(grid,p.y,p.x,p.h,p.w,p.type);
        placePiece(pieceGrid,p.y,p.x,p.h,p.w,id);
        renderedLocks.set(id,p);
        return true;
    });
    for (let i = 0; i < H; i++) {
        for (let j = 0; j < L; j++) {
            if (grid[i][j] !== null) continue;
            let piece = photographic ? choosePhotoPiece(pieces, grid, i, j, H, L) : weighting
                ? chooseWeightedPiece(pieces, grid, i, j, H, L)
                : pieces[Math.floor(Math.random() * pieces.length)];
            pieceId++;
            if (!piece) {
                // Cellule vide : aucune forme autorisée ne tient ici.
                grid[i][j] = 'c0';
                pieceGrid[i][j] = pieceId;
                continue;
            }
            if (canPlace(grid, i, j, piece.h, piece.w, H, L)) {
                if (photographic) photoMeans.set(pieceId, photoHex(photoRegion(j,i,piece.w,piece.h,L).mean));
                placePiece(grid, i, j, piece.h, piece.w, piece.class);
                placePiece(pieceGrid, i, j, piece.h, piece.w, pieceId);
            } else {
                grid[i][j] = 'c1';
                pieceGrid[i][j] = pieceId;
            }
        }
    }
    renderGrid(grid, H, L, pieceGrid, photoMeans);
}

function renderGrid(grid, H, L, pieceGrid, photoMeans = new Map()) {
    const pieces = new Map();
    for (let y=0;y<H;y++) for(let x=0;x<L;x++) {
        const id=pieceGrid[y][x], lock=renderedLocks.get(id);
        if (!pieces.has(id)) pieces.set(id,{id,x,y,w:1,h:1,type:grid[y][x],shade:lock?lock.shade:Math.random()*2-1,photo:photoMeans.get(id)});
        const p=pieces.get(id); p.w=Math.max(p.w,x-p.x+1); p.h=Math.max(p.h,y-p.y+1);
    }
    const wasImportedPhoto=canvasModel?.importedPhoto;
    canvasModel={H,L,pieceGrid,pieces};
    if(wasImportedPhoto)refreshPhotoControls();
    mountCanvas();
    historyQueue();
}

function canPlace(grid, y, x, dh, dw, H, L) {
    if (y + dh > H || x + dw > L) return false;
    for (let i = y; i < y + dh; i++) {
        for (let j = x; j < x + dw; j++) {
            if (grid[i][j] !== null) return false;
        }
    }
    return true;
}

function placePiece(grid, y, x, dh, dw, cls) {
    for (let i = y; i < y + dh; i++) {
        for (let j = x; j < x + dw; j++) {
            grid[i][j] = cls;
        }
    }
}

// Une variation stable par pièce, du noir vers le blanc.
function nuanceColor(hex, variation, intensity) {
  const n = parseInt(hex.slice(1), 16);
  const amount = Math.min(1, Math.abs(variation) * intensity / 100);
  const target = variation < 0 ? 0 : 255;
  const channels = [n >> 16 & 255, n >> 8 & 255, n & 255];
  return `rgb(${channels.map(c => Math.round(c + (target - c) * amount)).join(',')})`;
}

function updateNuances() {
  $('#nuanceIntensity').prop('disabled', !$('#nuances').prop('checked'));
  $('#nuanceValue').text($('#nuanceIntensity').val() + ' %');
  queueCanvas();
}

////// Animation
// Une seule génération d'animation en vol, jusqu'au dessin Canvas.
let animationEpoch=0, animationCycle=null, animationStats=null;
function stopAnimation(){
  clearTimeout(timer);timer=null;animationEpoch++;animationCycle=null;animationStats=null;
}
function animationDelay(){
  const value=Number($('#anim2').val());
  return min*Math.pow(max/min,Math.max(0,Math.min(1,(value-min)/(max-min))));
}
function animationPlan(epoch,delay){
  if(epoch!==animationEpoch||!$('#anim').prop('checked'))return;
  timer=setTimeout(()=>{
    timer=null;
    if(epoch!==animationEpoch||!$('#anim').prop('checked'))return;
    if(rafId||canvasRAF){animationPlan(epoch,16);return;}
    animationCycle={epoch,start:performance.now(),generated:false};
    $('#submit').trigger('click');
    // Ne jamais modifier les switches de visibilité pendant l'animation.
    // animPhase et animFlage restent disponibles pour les anciennes sauvegardes.
    // Même si une génération est refusée ou ne change rien, terminer le cycle.
    if(!rafId){animationCycle.generated=true;queueCanvas();}
  },Math.max(0,delay));
}
function animagic(){
  stopAnimation();
  animationStats=MM_PERF_DEBUG?{start:performance.now(),generations:0,renders:0,cycles:0,total:0,max:0}:null;
  animationPlan(animationEpoch,animationDelay());
}
function animationDrawComplete(){
  const cycle=animationCycle;
  if(!cycle||!cycle.generated||rafId||cycle.epoch!==animationEpoch)return;
  animationCycle=null;
  const now=performance.now(),elapsed=now-cycle.start,delay=animationDelay(),stats=animationStats;
  if(stats){
    stats.cycles++;stats.total+=elapsed;stats.max=Math.max(stats.max,elapsed);
    const windowMs=now-stats.start;
    if(windowMs>=2000){
      const round=n=>Math.round(n*10)/10;
      console.info('[MosaMagic animation]',{intervalleMs:round(delay),cibleFPS:round(1000/delay),generationFPS:round(stats.generations*1000/windowMs),renderFPS:round(stats.renders*1000/windowMs),cycleMs:round(stats.total/stats.cycles),cycleMaxMs:round(stats.max),...mmPerf.last});
      animationStats={start:now,generations:0,renders:0,cycles:0,total:0,max:0};
    }
  }
  animationPlan(cycle.epoch,Math.max(0,delay-elapsed));
}


////// fullScreen
function handleDouble() {
    if ( formVisible ) {
       // Masquer colonne gauche avec slide
       $("#col-gauche").slideUp(400, function () {
           $("#col-droite")[0].classList.value = "col-12";
       });
   } else {
       $("#col-droite")[0].classList.value = colDroite;

       // Réafficher la colonne gauche
       window.scrollTo({
         top: document.documentElement.scrollHeight,
         behavior: 'smooth' // optional
       });

       $("#col-gauche").slideDown(400);
       setTimeout(function () {
         window.scrollTo({
                top: document.documentElement.scrollHeight,
                behavior: 'smooth' // optional
              });
          }, 400);

        }
        formVisible = !formVisible;
}

////////   requestAnimationFrame
let rafId = null, pendingMutation=false;
function scheduleUpdate(allowMutation=false) {
  if (rafId) {pendingMutation=pendingMutation&&allowMutation;return;}
  pendingMutation=allowMutation;
  rafId = requestAnimationFrame(() => {
    const start=performance.now();
    try{generateMosaicGrid(pendingMutation);}finally{mmMeasure('generationMs',start);rafId=null;if(animationCycle){animationCycle.generated=true;if(animationStats)animationStats.generations++;queueCanvas();}}
  });
}


function saveForm(name) {
  try {
    if (!canvasModel) throw new Error('Aucune mosaïque.');
    // Enregistrer le modèle affiché, sans déclencher de génération.
    localStorage.setItem('mosaic_' + name, JSON.stringify(makeMM(name.slice(0,255))));
  } catch(e) {
    if(name !== '_auto') alert('Sauvegarde impossible : ' + (e.name === 'QuotaExceededError' ? 'espace local insuffisant.' : e.message));
    else console.warn('Sauvegarde automatique impossible', e);
    return;
  }
  if ( name != "_auto" ) alert(name + ' enregistrée');
}

//////
function loadForm(name) {
  const saved = localStorage.getItem('mosaic_' + name);
  if (!saved) {
    alert('Pas de sauvegarde');
    return;
  }
  //refreshSaveSelect();
  let data;
  try { data = JSON.parse(saved); } catch(e) { alert("Sauvegarde illisible."); return; }
  if (!data || typeof data !== "object" || Array.isArray(data)) { alert("Sauvegarde invalide."); return; }
  if(data.format === "MosaMagic") {
    try { applyMM(validateMM(data), false); if(name !== "_auto") $("#saveName").val(name); } catch(e) { alert("Sauvegarde .mm invalide : " + e.message); }
    return;
  }
  stopAnimation();
  $("#mutation").val(100);refreshMutation();
  $('#localShapeSymmetry').val('none');$('#localShapeVariant').val('opposed');
  $('#localOrientation').val('uniform');$('#localOrientationSeed').val('1');
  $("#symmetryEnabled").prop("checked",false);$("#symmetryMode").val("none");$("#symmetryColors").prop("checked",true);refreshSymmetry();
  $("#proportions,#square").prop("checked",false);
  syncDimensionLimit();
  ++photoRequest; photoImage=null; photoPalette=[];
  $('#photoFile').val(''); $('#photoPreview').hide().removeAttr('src');
  $('#photoMode,#photoBackground').prop('checked',false); $('#photoOpacity').val(100); data.photoMode=false;
  $('#photoColors').val(data.photoColors || 'free'); refreshPhotoControls();
  lockedPieces = Array.isArray(data.lockedPieces) ? data.lockedPieces : [];
  $("#locking").prop("checked", data.locking ?? false);
  $("#fusion").prop("checked", data.fusion ?? true);
  for(let i=1;i<=4;i++) $('#fusion'+i).prop('checked',data['fusion'+i] ?? true);
  refreshFusionControls();
  $("#nuances").prop("checked", data.nuances ?? false);
  $("#nuanceIntensity").val(data.nuanceIntensity ?? 25);

  $('#weighting').prop('checked', data.weighting ?? false);
  for (let i = 1; i <= 4; i++) {
    $('#weight' + i).val(data['weight' + i] ?? 25);
  }
  updateWeightControls();
  $('#rulesEnabled').prop('checked',data.rulesEnabled===true);
  data.ruleText = normalizeRuleText(data.ruleText||'');
  $('#ruleText').val(data.ruleText);
  $('#rulePreset').val('custom');
  refreshRules();

  Object.keys(data).forEach(id => {
    if (/^(width|height)2?$/.test(id) || ["square","proportions","canvasMode"].includes(id)) return;
    if (["symmetryEnabled","symmetry","symmetryMode"].includes(id)) return;
    if (id === "paletteSelect") return; // Les couleurs sauvegardées font foi.
    const input = document.getElementById(id);
    if (!input || input.type === "file") return;

    if (input.type === 'checkbox') input.checked = data[id];
    else input.value = /^(width|height)2?$/.test(id) ? Math.min(dimensionLimit(), Math.max(2, Number(data[id]) || 2)) : data[id];

    // Forcer la mise à jour des éventuels listeners
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  });

  // Anciennes sauvegardes de paramètres : déduire le switch commun.
  $('#symmetryMode').val(savedGlobalSymmetryMode(data));
  if(!$('#symmetryMode').val())$('#symmetryMode').val('none');
  $('#symmetryEnabled').prop('checked',savedSymmetryEnabled(data));
  refreshSymmetry();
  const w = Number(data.width ?? data.width2) || 5, h = Number(data.height ?? data.height2) || 5;
  $("#proportions").prop("checked",data.proportions === true);
  $("#square").prop("checked",data.proportions !== true && (data.square ?? true));
  proportionRatio = validRatio(Number(data.proportionRatio)) ? Number(data.proportionRatio) : w/h;
  if(proportionsEnabled() && (w>dimensionLimit()||h>dimensionLimit())) {
    setDimensions(...proportionalDimensions(proportionRatio>=1?"width":"height",dimensionLimit(),dimensionLimit(),proportionRatio));
  } else setDimensions(w,h);
  syncDimensionLimit();
  syncPaletteSelect();
  refreshRules();

  if ( $("#anim")[0].checked ) animagic($("#anim2").val());
  $("#submit").trigger("click");
  historyAnimation=false; historyEditing=null; historyFlush(); historyAnimation=$("#anim").prop("checked"); historyButtons();
  if(name !== "_auto") $("#saveName").val(name);
}

//////
function listSaves() {
  return Object.keys(localStorage)
    .filter(k => k.startsWith('mosaic_'))
    .map(k => k.replace('mosaic_', ''));
}
function getSaveList() {
  return Object.keys(localStorage)
    .filter(k => k.startsWith('mosaic_'))
    .map(k => k.replace('mosaic_', ''))
    .sort();
}
function fillSaveMenu(id, action) {
  const list = document.getElementById(id);
  list.replaceChildren();
  const names = getSaveList();
  names.forEach(name => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dropdown-item' + (id === 'deleteSelect' ? ' text-danger' : '');
    button.textContent = name;
    button.addEventListener('click', () => action(name));
    list.appendChild(button);
  });
  if (!names.length) {
    const empty = document.createElement('small');
    empty.className = 'd-block px-3 py-1 text-muted';
    empty.textContent = 'Aucune sauvegarde locale';
    list.appendChild(empty);
  }
}
function refreshSaveSelect() {
  fillSaveMenu('loadSelect', loadForm);
}
//  delete
function deleteSave(name) {
  if (!localStorage.getItem('mosaic_' + name)) return;

  if (!confirm('Supprimer "' + name + '" ?')) return;

  localStorage.removeItem('mosaic_' + name);
  refreshSaveSelect();
  refreshDeleteSelect();

  if (document.getElementById('saveName').value === name) {
    document.getElementById('saveName').value = '';
  }
}

function refreshDeleteSelect() {
  fillSaveMenu('deleteSelect', deleteSave);
}
function refreshAllMenus() {
  refreshSaveSelect();
  refreshDeleteSelect();
}

// Menus intégrés au flux : pas de dépendance Bootstrap JS ni de rognage en paysage.
function initCommandMenus() {
  const toggles = Array.from(document.querySelectorAll('.mm-menu-toggle'));
  function closeMenus() {
    toggles.forEach(button => {
      document.getElementById(button.getAttribute('aria-controls')).hidden = true;
      button.setAttribute('aria-expanded', 'false');
    });
  }
  toggles.forEach(button => button.addEventListener('click', () => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const open = panel.hidden;
    closeMenus();
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }));
  document.addEventListener('click', event => {
    if (event.target.closest('.mm-menu-toggle')) return;
    const list = event.target.closest('.mm-command-list');
    if (!list || event.target.closest('button.dropdown-item')) closeMenus();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = toggles.find(button => button.getAttribute('aria-expanded') === 'true');
    if (!open) return;
    event.preventDefault();
    event.stopPropagation();
    closeMenus();
    open.focus();
  }, true);
}

function refreshFusionControls(){
  $('#fusionControls').toggle($('#fusion').prop('checked'));
}
// Tester la disposition normale, même lorsque la colonne gauche est masquée.
function hasTwoColumns() {
  const left = document.getElementById('col-gauche');
  if (!left || !left.parentElement) return false;
  const width = getComputedStyle(left).width;
  const rowWidth = left.parentElement.clientWidth;
  if (!rowWidth) return false;
  const ratio = width.endsWith('%') ? parseFloat(width) / 100 : parseFloat(width) / rowWidth;
  return ratio <= 0.51;
}
function resizeMosaic() {
  if (!hasTwoColumns() && !formVisible) {
    formVisible = true;
    $("#col-gauche").stop(true, false).show();
    $("#col-droite")[0].classList.value = colDroite;
    $("#this").css("backgroundColor", "#eee");
  }
  queueCanvas();
}
window.addEventListener('orientationchange', resizeMosaic);
window.addEventListener('resize', resizeMosaic);

$(document).ready(function () {
  syncDimensionLimit();
  $('#frameControlsToggle').on('change',function(){
    document.getElementById('frameControls').hidden = !this.checked;
    this.setAttribute('aria-expanded',String(this.checked));
  });
  $('#symmetryEnabled,#symmetryMode,#symmetryColors').on('change',function(){
    refreshSymmetry();
    if((this.id==='symmetryMode'||this.id==='symmetryColors') && globalSymmetryActive()) scheduleUpdate();
    historyQueue();
  });refreshSymmetry();
  $('#localShapeSymmetry,#localOrientation').on('change',refreshLocalOrientation);
  $('#btnOrientationMagic').on('click',function(){
    if(this.disabled)return;
    const old=Number($('#localOrientationSeed').val())>>>0;
    let next=(Math.random()*4294967296)>>>0;if(next===old)next=(old+1)>>>0;
    $('#localOrientationSeed').val(String(next)).trigger('change');
  });
  $('#mutation').on('input change',refreshMutation);refreshMutation();
  $(document).on('input change','#mosaicForm input:not(#frameControlsToggle), #mosaicForm select',queueCanvas);
  // Redessiner directement pour chaque switch, sans régénérer la composition.
  $('#fusion,#fusion1,#fusion2,#fusion3,#fusion4').on('input change',function(){
    if(this.id==='fusion')refreshFusionControls();
    queueCanvas();
  });
  refreshFusionControls();
  $('#photoMode').on('change',function(){refreshPhotoControls();historyQueue();});
  $('#photoBackground,#photoOpacity').on('input change',refreshPhotoControls);
  $('#photoFidelity').on('input change',function(){refreshPhotoControls();if(photoActive())scheduleUpdate();});
  $('#photoColors').on('change',function(){if(photoActive())updateNuances();});
  $('#photoFit').on('click',fitPhoto);
  $('#photoFile').on('change',function(){
    const file=this.files[0]; if(!file)return;
    const request=++photoRequest, url=URL.createObjectURL(file), img=new Image();
    img.onload=()=>{URL.revokeObjectURL(url);if(request!==photoRequest)return;photoImage=img;photoSampleCache=null;photoBackgroundCache=null;const start=performance.now();photoPalette=extractPhotoPalette();mmMeasure('paletteMs',start);
      const preview=document.createElement('canvas'); const scale=Math.min(1,160/Math.max(img.naturalWidth,img.naturalHeight));preview.width=Math.max(1,Math.round(img.naturalWidth*scale));preview.height=Math.max(1,Math.round(img.naturalHeight*scale));preview.getContext('2d').drawImage(img,0,0,preview.width,preview.height);$('#photoPreview').attr('src',preview.toDataURL()).show();refreshPhotoControls();
      $('#proportions').prop('checked',true);
      $('#square').prop('checked',false);
      if(photoActive())fitPhoto();
      else proportionRatio=Number($('#width').val())/Number($('#height').val());
      queueCanvas();historyQueue();};
    img.onerror=()=>{URL.revokeObjectURL(url);if(request===photoRequest)$('#photoStatus').text('Image illisible.');}; img.src=url;
  });
  refreshPhotoControls();
  $('#paletteSelect').on('change', function () {
    if (this.value !== 'custom' && mosaicPalettes[Number(this.value)]) {
      applyPaletteColors(mosaicPalettes[Number(this.value)]);
    }
  });
  $('#paletteRandom').on('click', function (event) {
    event.preventDefault();
    const current = $('#paletteSelect').val();
    const choices = mosaicPalettes.filter((p, i) => String(i) !== current);
    applyPaletteColors(choices[Math.floor(Math.random() * choices.length)]);
  });
  $('#paletteShuffle').on('click', function (event) {
    event.preventDefault();
    const colors = currentPaletteColors();
    const original = colors.join(',');
    for (let i = colors.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [colors[i], colors[k]] = [colors[k], colors[i]];
    }
    if (colors.join(',') === original) {
      const k = colors.findIndex(c => c !== colors[0]);
      if (k > 0) [colors[0], colors[k]] = [colors[k], colors[0]];
    }
    applyPaletteColors(colors);
  });
  $(document).on('input change', '#color1, #color2, #color3, #color4', syncPaletteSelect);
  syncPaletteSelect();



///////////////////
  $("#btnMosaMagic").on("click", () => {
    $("#submit").trigger("click");
  });

  $('#locking').on('change', refreshLockMarkers);
  $('#unlockAll').on('click', unlockAllPieces);
  $('#lockAll').on('click', lockAllPieces);
  $('#invertLocks').on('click', invertPieceLocks);
  initLockDrag();
  $("#mosaicContainer").on("click", (event) => {
    if ($('#locking').prop('checked')) return;
    if ( $("#anim")[0].checked ) $("#anim").trigger("click");
  });

  // screenshot
  document.getElementById("btnCapture").addEventListener("click", () => {
    if (!canvasModel) return;
    if ($('#exportResolution').val()==='svg') { exportSVG(); return; }
    const out=document.createElement('canvas'); drawCanvas(out,false,true,Number($('#exportResolution').val())||2048);
    const link=document.createElement('a'); link.href=out.toDataURL('image/png'); link.download='MosaMagic.png'; link.click();
  });

  initFileShare();
  initMosaicVideo();
  initMMFiles();

  // save
  window.addEventListener('beforeunload', () => {
    saveForm('_auto');
  });
  document.getElementById('saveBtn').addEventListener('click', () => {
    const name = document.getElementById('saveName').value.trim();
    if (!name) {
      alert('Veuillez donner un nom à la sauvegarde');
      return;
    }
    saveForm(name);
    refreshAllMenus();
  });
  initCommandMenus();
  const videoToggle = document.getElementById('videoToggle');
  const videoControls = document.getElementById('videoControls');
  videoToggle.addEventListener('click', () => {
    videoControls.hidden = !videoControls.hidden;
    videoToggle.setAttribute('aria-expanded', String(!videoControls.hidden));
  });

  /////////////////////////////////
  $("#btnZoom").on("click", function(e) {
    if (!hasTwoColumns() || $("#col-gauche").is(":animated")) return;
    if ( formVisible ) $("#this").css("backgroundColor", "#aaa");
    else $("#this").css("backgroundColor", "#eee");
    handleDouble();
  });

  // Echap : meme basculement que le bouton Zoom.
  $(document).on("keydown", function(e) {
    if (e.key !== "Escape" || e.repeat || e.originalEvent?.repeat ||
        e.originalEvent?.isComposing || e.isDefaultPrevented() ||
        $(e.target).closest("input, textarea, select, [contenteditable]:not([contenteditable=false])").length) return;
    if (!hasTwoColumns() || $("#col-gauche").is(":animated")) return;
    e.preventDefault();
    $("#btnZoom").trigger("click");
  });

  ////// Animation
  $(document).on("input", "#anim", function(e) {

    if ( this.checked ) {
      $("#submit").trigger("click");
      animagic($("#anim2").val());
    }
    else stopAnimation();
    queueCanvas(); // Actualiser les marqueurs même sans nouvelle génération.
  });

  $(document).on("input", "#anim2", function(e) {
    if ( $("#anim")[0].checked ) {
      animagic();
    }
  });

////// color
  $(document).on("input change", "#nuances, #nuanceIntensity", updateNuances);
  $(document).on("change", "#weighting", function () {
    updateWeightControls();
    historyQueue();
  });
  $(document).on("input change", "#weight1, #weight2, #weight3, #weight4", function () {
    updateWeightControls();
    historyQueue();
  });
  $(document).on("change", "#tilec1, #tilec2, #tilec3, #tilec4", function () {
    historyQueue();
  });
  updateWeightControls();
  // Synchronisation des champs numériques et des curseurs.
  for (const id of ['angle','frameAngle','frameSize','paddingSize','borderSize']) {
    $(document).on('input','#'+id,function(){ $('#'+id+'2').val(this.value); queueCanvas(); });
    $(document).on('input','#'+id+'2',function(){ $('#'+id).val(this.value); queueCanvas(); });
  }

  ////// H & L
  $(document).on("input", "#width,#width2,#height,#height2", function () {
    const n = this.id.endsWith('2') ? sliderToDimension(Number(this.value)) : Number(this.value);
    if (!this.value || !Number.isInteger(n) || n < 2) return;
    const axis = this.id.startsWith('width') ? 'width' : 'height';
    if (proportionsEnabled()) {
      setDimensions(...proportionalDimensions(axis,n,dimensionLimit(),proportionRatio));
    } else if ($('#square').prop('checked')) {
      setDimensions(n,n);
    } else {
      setDimensions(axis==='width'?n:Number($('#width').val()),axis==='height'?n:Number($('#height').val()));
    }
    // Ne pas régénérer lors de la validation d'une dimension déjà affichée.
    if (!canvasModel || canvasModel.L !== Number($('#width').val()) ||
        canvasModel.H !== Number($('#height').val())) scheduleUpdate();
  });
  $(document).on('change','#width,#height',function(){
    if (!this.value || Number(this.value)<2 || !Number.isInteger(Number(this.value))) {
      this.value=sliderToDimension(Number($('#'+this.id+'2').val()));
    }
    $(this).trigger('input');
  });
  $('#proportions').on('change',function(){
    if(this.checked){
      proportionRatio=Number($('#width').val())/Number($('#height').val());
      $('#square').prop('checked',false);
    }
  });

  $(document).on("input", "#square", function(e) {
    if (this.checked) $("#proportions").prop("checked",false);
    if ( $("#square")[0].checked && $("#width").val() != $("#height").val() ) {
      const n=Math.min(Number($("#width").val()),Number($("#height").val()));
      setDimensions(n,n);
      $("#submit").trigger("click");
    }
  });
//////

    //////              S U B M I T
  $("#mosaicForm").submit(function (event) {
      event.preventDefault();
      //manualMode = false;
    //  generateMosaicGrid();
    scheduleUpdate(true);  // requestAnimationFrame
  });

  // La composition initiale est restaurée après initialisation des contrôles.
  // $("#square").trigger("click");

  //$("#mosaicContainer").on( "click", function() {
  //  $("#anim").trigger("click");
  //});

  $("#col-droite")[0].classList.value = colDroite;
  $("#col-gauche")[0].classList.value = colGauche;

  // Changement de taille d'un div
  const observer = new ResizeObserver(queueCanvas);
  observer.observe($("#mosaicContainer")[0]);


  // charger les Menus
  refreshAllMenus();
  $('#rulesEnabled').on('change',function(){refreshRules();historyQueue();});
  $('#ruleText').on('input',function(){$('#rulePreset').val('custom');refreshRules();});
  $('#ruleText').on('change',historyQueue);
  $('#rulePreset').on('change',function(){if(this.value!=='custom')$('#ruleText').val(rulePresets[this.value]);refreshRules();historyQueue();});
  refreshRules();
  initHistory();
  // Restaurer uniquement une sauvegarde automatique complète au démarrage.
  // Les anciennes sauvegardes de paramètres restent accessibles via Charger.
  try {
    const saved = localStorage.getItem('mosaic__auto');
    const data = saved ? JSON.parse(saved) : null;
    if(data?.format === 'MosaMagic') applyMM(validateMM(data), false);
    else scheduleUpdate();
  } catch(e) {
    console.warn('Restauration automatique impossible', e);
    scheduleUpdate();
  }

});

// Moteur Canvas : aucune cellule DOM.
let canvasModel=null, canvasRAF=0, canvasGeometry=null;
function dimensionLimit(){return 500;}
let proportionRatio=1;
function proportionsEnabled(){return $('#proportions').prop('checked');}
function validRatio(r){return Number.isFinite(r)&&r>0;}
function clampDimension(n,max){return Math.max(2,Math.min(max,Math.round(n)||2));}
const DIMENSION_SLIDER_MAX=3000;
function sliderToDimension(position){
 return clampDimension(2*Math.pow(dimensionLimit()/2,position/DIMENSION_SLIDER_MAX),dimensionLimit());
}
function dimensionToSlider(n){
 return Math.round(DIMENSION_SLIDER_MAX*Math.log(clampDimension(n,dimensionLimit())/2)/Math.log(dimensionLimit()/2));
}
function setDimensions(w,h){
 const max=dimensionLimit();
 $('#width').val(clampDimension(w,max));
 $('#height').val(clampDimension(h,max));
 $('#width2').val(dimensionToSlider(w));
 $('#height2').val(dimensionToSlider(h));
 $('#width2').attr('aria-valuetext',String(clampDimension(w,max)));
 $('#height2').attr('aria-valuetext',String(clampDimension(h,max)));
}
function proportionalDimensions(axis,n,max,r){
 if(!validRatio(r))r=1;
 const k=axis==='width'?r:1/r;
 const lo=Math.min(max,Math.max(2,Math.ceil(2*k)));
 const hi=Math.max(lo,Math.min(max,Math.floor(max*k)));
 const primary=Math.max(lo,Math.min(hi,Math.round(n)||2));
 const secondary=clampDimension(primary/k,max);
 return axis==='width'?[primary,secondary]:[secondary,primary];
}
function syncDimensionLimit(){
 const max=dimensionLimit();
 const w=Number($('#width').val()),h=Number($('#height').val());
 $('#width,#height').attr('max',max);
 $('#width2,#height2').attr('max',DIMENSION_SLIDER_MAX);
 let dims=[w,h];
 if(proportionsEnabled() && (w>max||h>max||w<2||h<2)){
   dims=proportionalDimensions(proportionRatio>=1?'width':'height',Math.min(max,Math.max(w,h)),max,proportionRatio);
 } else if($('#square').prop('checked')) dims=[Math.min(w,h),Math.min(w,h)];
 setDimensions(...dims);
 return w!==Number($('#width').val())||h!==Number($('#height').val());
}
function queueCanvas(){if(canvasRAF)return;canvasRAF=requestAnimationFrame(()=>{canvasRAF=0;const c=document.getElementById('mosaicCanvas');if(c){const start=performance.now();drawCanvas(c,!$('#anim').prop('checked'),false);mmMeasure('dessinMs',start);if(animationStats)animationStats.renders++;else if($('#photoMode').prop('checked'))mmReport();}markMosaicVideoDirty();animationDrawComplete();});}
function refreshCanvasLocks(){ $('#mosaicContainer').toggleClass('mm-locking',$('#locking').prop('checked')); $('#lockControls').toggle($('#locking').prop('checked')||lockedPieces.length>0); }
function mountCanvas(){
 const m=canvasModel; document.documentElement.style.setProperty('--rows',m.H);document.documentElement.style.setProperty('--cols',m.L);
 if (!document.getElementById('mosaicCanvas')) $('#mosaicContainer').html('<canvas id="mosaicCanvas" style="display:block;width:100%;height:auto;" aria-label="Mosaïque"></canvas>');
 refreshCanvasLocks();queueCanvas();
}
function canvasPieceColor(p,palette,mode,intensity,settings=null){
 const lock=renderedLocks.get(p.id);if(lock)return lock.color;
 let base=palette[Number((p.symColor||p.type).slice(1))-1]||'#ffffff';
 if((settings?settings.photographic:(photoActive()||canvasModel?.importedPhoto && $('#photoMode').prop('checked')))&&p.photo){const pal=settings?settings.rgbPalette:(mode==='extracted'?photoPalette:palette).map(photoRGB);base=mode==='free'||!pal.length?p.photo:photoHex(photoNearest(photoRGB(p.photo),pal));}
 return nuanceColor(base,p.shade,intensity);
}
function roundedCell(ctx,x,y,w,h,r,append=false){
 const [a,b,c,d]=r;if(!append)ctx.beginPath();ctx.moveTo(x+a,y);ctx.lineTo(x+w-b,y);ctx.quadraticCurveTo(x+w,y,x+w,y+b);ctx.lineTo(x+w,y+h-c);ctx.quadraticCurveTo(x+w,y+h,x+w-c,y+h);ctx.lineTo(x+d,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-d);ctx.lineTo(x,y+a);ctx.quadraticCurveTo(x,y,x+a,y);ctx.closePath();
}
// Les 1×1 isolées utilisent de vrais arcs de cercle, de 0 à 100 %.
function roundedCircularCell(ctx,x,y,w,h,r,append=false){
 const a=r[0];
 if(!a){roundedCell(ctx,x,y,w,h,r,append);return;}
 if(!append)ctx.beginPath();
 ctx.moveTo(x+a,y);ctx.lineTo(x+w-a,y);
 ctx.arc(x+w-a,y+a,a,-Math.PI/2,0);
 ctx.lineTo(x+w,y+h-a);ctx.arc(x+w-a,y+h-a,a,0,Math.PI/2);
 ctx.lineTo(x+a,y+h);ctx.arc(x+a,y+h-a,a,Math.PI/2,Math.PI);
 ctx.lineTo(x,y+a);ctx.arc(x+a,y+a,a,Math.PI,3*Math.PI/2);ctx.closePath();
}
// Formes locales : sous-contours vectoriels dans le rectangle de la pièce.
// Coordonnées normalisées ; les deux miroirs utilisent de vrais demi-cercles
// pour les pièces carrées, et des demi-ellipses pour les rectangulaires.
function localShapeParts(mode,variant,t){
 const mix=(a,b)=>a+(b-a)*t;
 const staggered=variant==='staggered';
 const parts=[];
 const add=(x,y,w,h,mask,rx,ry)=>parts.push({x,y,w,h,mask,rx,ry});
 const transpose=()=>parts.map(p=>({x:p.y,y:p.x,w:p.h,h:p.w,mask:[p.mask[0],p.mask[3],p.mask[2],p.mask[1]],rx:p.ry,ry:p.rx}));
 if(mode==='vertical'||mode==='horizontal'){
   if(!staggered){
     add(0,0,.5,1,[0,1,1,0],.5*t,.5*t);
     add(.5,0,.5,1,[1,0,0,1],.5*t,.5*t);
   }else{
     const w=mix(1,.25);
     add(mix(0,.25),0,w,.5,[1,0,0,1],w*t,.25*t);
     add(1-mix(0,.25)-w,.5,w,.5,[0,1,1,0],w*t,.25*t);
   }
   return mode==='horizontal'?transpose():parts;
 }
 if(mode==='central'){
   // Deux demi-disques opposés par rotation de 180°, sur la diagonale.
   const w=mix(.5,staggered?.35:.5),h=mix(1,staggered?.175:.25);
   const x=mix(0,staggered?.075:0),y=mix(0,staggered?.2:.125);
   add(x,y,w,h,[1,1,0,0],w*t/2,h*t);
   add(1-x-w,1-y-h,w,h,[0,0,1,1],w*t/2,h*t);
   return parts;
 }
 // Quatre secteurs. Double miroir : angles arrondis vers le centre.
 // Radiale : les angles arrondis tournent de 90° d'un secteur au suivant.
 const boxes=[[0,0],[.5,0],[.5,.5],[0,.5]];
 const masks=mode==='double'?[[0,0,1,0],[0,0,0,1],[1,0,0,0],[0,1,0,0]]:[[0,1,0,0],[0,0,1,0],[0,0,0,1],[1,0,0,0]];
 const size=staggered?mix(.5,.3):.5, gap=(.5-size)/2;
 for(let i=0;i<4;i++)add(boxes[i][0]+gap,boxes[i][1]+gap,size,size,masks[i],size*t,size*t);
 return parts;
}
// Orientation locale stable : les quarts de tour portent sur le rectangle
// normalisé, sans déplacer ni échanger les dimensions des pièces.
function rotateLocalParts(parts){
 return parts.map(p=>({x:1-p.y-p.h,y:p.x,w:p.h,h:p.w,mask:[p.mask[3],p.mask[0],p.mask[1],p.mask[2]],rx:p.ry,ry:p.rx}));
}
function localPieceOrientation(p,mode,seed){
 if(mode==='alternate')return (Math.floor(p.x/p.w)+Math.floor(p.y/p.h))%2;
 if(mode!=='random')return 0;
 let n=(seed^Math.imul(p.x+1,0x9e3779b1)^Math.imul(p.y+1,0x85ebca77)^Math.imul(p.w+4*p.h,0xc2b2ae3d))>>>0;
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return (n^(n>>>16))&3;
}
// Géométrie commune aux tracés pleins et aux bords de fusion.
function localPartGeometry(p,x,y,w,h,inset){
 const left=x+p.x*w+inset,top=y+p.y*h+inset;
 const pw=p.w*w-2*inset,ph=p.h*h-2*inset;
 if(pw<=0||ph<=0)return null;
 const right=left+pw,bottom=top+ph;
 const rx=p.mask.map(v=>v?Math.min(pw,Math.max(0,p.rx*w-inset)):0);
 const ry=p.mask.map(v=>v?Math.min(ph,Math.max(0,p.ry*h-inset)):0);
 // Des deux angles d'un même côté, la somme des rayons ne dépasse pas le côté.
 const f=Math.min(1,pw/(rx[0]+rx[1]||pw),pw/(rx[2]+rx[3]||pw),ph/(ry[0]+ry[3]||ph),ph/(ry[1]+ry[2]||ph));
 for(let i=0;i<4;i++){rx[i]*=f;ry[i]*=f;}
 return {left,top,right,bottom,rx,ry};
}
// Quart d'ellipse exact, avec dégénérescence en segment si rayon nul.
function traceLocalPart(ctx,p,x,y,w,h,inset){
 const g=localPartGeometry(p,x,y,w,h,inset);if(!g)return false;
 const {left,top,right,bottom,rx,ry}=g;
 const corner=(cx,cy,i,a,b,ex,ey)=>{
   if(rx[i]>0&&ry[i]>0)ctx.ellipse(cx,cy,rx[i],ry[i],0,a,b);else ctx.lineTo(ex,ey);
 };
 ctx.moveTo(left+rx[0],top);ctx.lineTo(right-rx[1],top);
 corner(right-rx[1],top+ry[1],1,-Math.PI/2,0,right,top+ry[1]);
 ctx.lineTo(right,bottom-ry[2]);corner(right-rx[2],bottom-ry[2],2,0,Math.PI/2,right-rx[2],bottom);
 ctx.lineTo(left+rx[3],bottom);corner(left+rx[3],bottom-ry[3],3,Math.PI/2,Math.PI,left,bottom-ry[3]);
 ctx.lineTo(left,top+ry[0]);corner(left+rx[0],top+ry[0],0,Math.PI,3*Math.PI/2,left+rx[0],top);ctx.closePath();
 return true;
}
function drawLocalShape(ctx,svg,parts,x,y,w,h,bw,border,color,opacity){
 // Chaque sous-forme conserve ses propres bords, y compris au niveau de la coupe.
 // Limiter le bord pour que les petites sous-formes ne disparaissent pas.
 for(const p of parts){
   const inset=Math.min(bw,.45*Math.min(p.w*w,p.h*h));
   if(inset>0){
     if(svg)svg.mosaicLayer('border');ctx.fillStyle=border;ctx.beginPath();
     traceLocalPart(ctx,p,x,y,w,h,0);
     if(opacity<1){traceLocalPart(ctx,p,x,y,w,h,inset);ctx.fill('evenodd');}else ctx.fill();
   }
   if(opacity>0){
     if(svg)svg.mosaicLayer('fill');ctx.globalAlpha=svg?1:opacity;ctx.fillStyle=color;ctx.beginPath();
     if(traceLocalPart(ctx,p,x,y,w,h,inset))ctx.fill();ctx.globalAlpha=1;
   }
 }
}
// Fusion locale : seules les portions rectilignes réellement jointives
// entre deux pièces distinctes de même catégorie perdent leur bord.
// Les arcs, les contacts ponctuels et les coupes internes restent inchangés.
const LOCAL_JOIN_EPS=1e-8;
function localPartSides(g){
 const {left:l,top:t,right:r,bottom:b,rx,ry}=g;
 return [[t,l+rx[0],r-rx[1]],[r,t+ry[1],b-ry[2]],
         [b,l+rx[3],r-rx[2]],[l,t+ry[0],b-ry[3]]];
}
function localSubtractIntervals(a,b,contacts){
 const out=[];let start=a;
 for(const [lo,hi] of contacts.sort((u,v)=>u[0]-v[0])){
   if(hi<=start+LOCAL_JOIN_EPS)continue;
   if(lo>start+LOCAL_JOIN_EPS)out.push([start,lo]);
   start=Math.max(start,hi);
 }
 if(b>start+LOCAL_JOIN_EPS)out.push([start,b]);
 return out;
}
function localFusionTemplate(parts,w,h){
 const geometry=parts.map(p=>localPartGeometry(p,0,0,w,h,0));
 const sides=geometry.map(localPartSides),cache=new Map();
 return {geometry,sides,cache};
}
function localFusionPlan(template,p,m,orientationOf,templateFor){
 const {x,y,w,h,type,id}=p,{H,L,pieceGrid,pieces}=m;
 const neighbors=new Map();
 const add=(xx,yy)=>{
   if(xx<0||yy<0||xx>=L||yy>=H)return;
   const q=pieces.get(pieceGrid[yy][xx]);
   if(q&&q.id!==id&&q.type===type)neighbors.set(q.id,[q.x-x,q.y-y,orientationOf(q)]);
 };
 for(let i=0;i<w;i++){add(x+i,y-1);add(x+i,y+h);}
 for(let i=0;i<h;i++){add(x-1,y+i);add(x+w,y+i);}
 if(!neighbors.size)return null;
 const offsets=[...neighbors.values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const key=offsets.map(q=>q.join(',')).join(';');
 if(template.cache.has(key))return template.cache.get(key);
 let any=false;
 const plans=template.sides.map(sides=>{
   let joined=false;
   const exposed=sides.map(([fixed,a,b],side)=>{
     if(b-a<=LOCAL_JOIN_EPS)return [];
     const contacts=[];
     for(const [dx,dy,turn] of offsets)for(const other of templateFor(p,turn).sides){
       const [of,oa,ob]=other[(side+2)%4];
       const df=side%2?dx:dy,dt=side%2?dy:dx;
       if(Math.abs(fixed-of-df)>LOCAL_JOIN_EPS)continue;
       const lo=Math.max(a,oa+dt),hi=Math.min(b,ob+dt);
       if(hi-lo>LOCAL_JOIN_EPS)contacts.push([lo,hi]);
     }
     if(contacts.length){joined=true;return localSubtractIntervals(a,b,contacts);}
     return [[a,b]];
   });
   any ||= joined;
   return joined?exposed:null;
 });
 const result=any?plans:null;template.cache.set(key,result);return result;
}
function traceLocalExposed(ctx,g,exposed,x,y,cell){
 const {left:l,top:t,right:r,bottom:b,rx,ry}=g;
 const sides=localPartSides(g);
 const point=(xx,yy)=>[x+xx*cell,y+yy*cell];
 for(let side=0;side<4;side++)for(const [a,b] of exposed[side]){
   const fixed=sides[side][0];
   ctx.moveTo(...(side%2?point(fixed,a):point(a,fixed)));
   ctx.lineTo(...(side%2?point(fixed,b):point(b,fixed)));
 }
 const centers=[[l+rx[0],t+ry[0]],[r-rx[1],t+ry[1]],
                [r-rx[2],b-ry[2]],[l+rx[3],b-ry[3]]];
 const starts=[Math.PI,-Math.PI/2,0,Math.PI/2];
 for(let i=0;i<4;i++)if(rx[i]>0&&ry[i]>0){
   const [cx,cy]=centers[i],a=starts[i];
   ctx.moveTo(...point(cx+rx[i]*Math.cos(a),cy+ry[i]*Math.sin(a)));
   ctx.ellipse(...point(cx,cy),rx[i]*cell,ry[i]*cell,0,a,a+Math.PI/2);
 }
}
function drawFusedLocalShape(ctx,svg,parts,p,m,template,batch,offset,cell,bw,border,color,opacity,orientationOf,templateFor){
 const plan=localFusionPlan(template,p,m,orientationOf,templateFor);
 const x=offset+p.x*cell,y=offset+p.y*cell,w=p.w*cell,h=p.h*cell;
 if(!plan){drawLocalShape(ctx,svg,parts,x,y,w,h,bw,border,color,opacity);return;}
 for(let i=0;i<parts.length;i++){
   if(!plan[i]){drawLocalShape(ctx,svg,[parts[i]],x,y,w,h,bw,border,color,opacity);continue;}
   // Remplir jusqu'à la véritable jonction, avec la couleur d'origine.
   if(opacity>0){
     if(svg)svg.mosaicLayer('fill');ctx.globalAlpha=svg?1:opacity;ctx.fillStyle=color;ctx.beginPath();
     traceLocalPart(ctx,parts[i],x,y,w,h,0);ctx.fill();ctx.globalAlpha=1;
   }
 }
 batch.items.push({p,plan});
}
function drawFusedLocalBorders(ctx,svg,batches,offset,cell,bw,border){
 for(const batch of batches.values()){
   const parts=batch.parts;
   if(!batch.items.length)continue;
   // Tous les sous-contours d'une catégorie ont les mêmes dimensions.
   const {w,h}=batch.items[0].p;
   const inset=Math.min(bw,.45*Math.min(parts[0].w*w*cell,parts[0].h*h*cell));
   if(inset<=0)continue;
   if(!svg)ctx.save();
   ctx.beginPath();
   for(const {p,plan} of batch.items)for(let i=0;i<parts.length;i++)if(plan[i])
     traceLocalPart(ctx,parts[i],offset+p.x*cell,offset+p.y*cell,p.w*cell,p.h*cell,0);
   // Le trait est centré sur le contour mais rogné à l'empreinte exacte.
   // Ainsi aucun bord ne déborde dans les trous ou sur une autre catégorie.
   if(svg)svg.beginLocalBorderClip();else ctx.clip();
   ctx.beginPath();
   for(const {p,plan} of batch.items)for(let i=0;i<parts.length;i++)if(plan[i])
     traceLocalExposed(ctx,batch.template.geometry[i],plan[i],offset+p.x*cell,offset+p.y*cell,cell);
   ctx.strokeStyle=border;ctx.lineWidth=2*inset;
   if(svg)svg.endLocalBorderClip();else{
     ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();ctx.restore();
   }
 }
}
// Retour sur les contacts réellement fusionnés (affichage uniquement, pas de sauvegarde).
function updateLocalFusionStatus(fusion,localParts,bw,batches,enabled,visible,showGrid){
 const el=document.getElementById('fusionStatus');if(!el)return;
 const show=fusion&&!!localParts;
 el.hidden=!show;
 // Bootstrap d-block prévaut sur l'attribut hidden ; conserver un masquage effectif.
 el.style.display=show?'':'none';
 el.classList.toggle('d-block',show);
 if(!show){if(el.textContent)el.textContent='';return;}
 const names=['','11','22','21','12'];
 const counts=[0,0,0,0,0];for(const batch of batches.values())counts[Number(batch.type.slice(1))]+=batch.items.length;
 const status=bw<=0?'Fusion sans effet visible : Bords = 0.':names.slice(1).map((name,k)=>{
   const i=k+1,n=counts[i];
   return name+' : '+(!enabled[i]?'désactivée':!visible[i]?'masquée':n?n+' pièce'+(n>1?'s':''):'aucun contact');
 }).join(' · ')+(showGrid?' — Joins peut recouvrir les jonctions.':'');
 if(el.textContent!==status)el.textContent=status;
}
function drawCanvas(c,markers,exporting,resolution=2048,svg=null){
 const m=canvasModel;if(!m)return;const {H,L,pieceGrid,pieces}=m;
 const val=id=>Number($('#'+id).val())||0, checked=id=>$('#'+id).prop('checked');
 const width=exporting?1024:Math.max(1,document.getElementById('mosaicContainer').clientWidth), ratio=H/L;
 const unit=Math.min(width,width*ratio)*mosaPixUnit;
 const frame=Math.min(width*.2,val('frameSize')*unit), pad=Math.min(width*.2,val('paddingSize')*unit), offset=frame+pad;
 const cell=Math.max(.01,(width-2*offset)/L), height=H*cell+2*offset;
 const scale=exporting?resolution/Math.max(width,height):Math.min(window.devicePixelRatio||1,4096/Math.max(width,height),Math.sqrt(12000000/(width*height)));
 let ctx, sx=1, sy=1;
 if(svg){
   ctx=svg; svg.width=width; svg.height=height;
 }else{
 const cw=Math.max(1,Math.round(width*scale)),ch=Math.max(1,Math.round(height*scale));if(c.width!==cw)c.width=cw;if(c.height!==ch)c.height=ch;
 ctx=c.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,c.width,c.height);ctx.setTransform(c.width/width,0,0,c.height/height,0,0);
   sx=cw/width; sy=ch/height;
 }
 // SVG : géométrie exacte, sans quantification bitmap.
 const edgesX=Array.from({length:L+1},(_,i)=>svg?offset+i*cell:Math.round((offset+i*cell)*sx)/sx);
 const edgesY=Array.from({length:H+1},(_,i)=>svg?offset+i*cell:Math.round((offset+i*cell)*sy)/sy);
 const radius=Math.min(width/2,height/2,val('frameAngle')*unit);
 roundedCell(ctx,0,0,width,height,[radius,radius,radius,radius]);ctx.fillStyle=$('#frameColor').val();ctx.fill();
 ctx.save();if(checked('rogner'))ctx.clip();
 const innerR=Math.max(0,radius-frame);roundedCell(ctx,frame,frame,width-2*frame,height-2*frame,[innerR,innerR,innerR,innerR]);ctx.fillStyle=checked('back')?$('#backColor').val():'#fff';ctx.fill();
 const palette=currentPaletteColors(),mode=$('#photoColors').val(),intensity=checked('nuances')?val('nuanceIntensity'):0;
 const visible=[false,...[1,2,3,4].map(i=>checked('tilec'+i))], fusion=checked('fusion');
 const photoMode=checked('photoMode'), photographic=photoMode && (!!photoImage || m.importedPhoto);
 const colorSettings={photographic,rgbPalette:(mode==='extracted'?photoPalette:palette).map(photoRGB)};
 const showPhotoBackground=!!photoImage && photoMode && checked('photoBackground');
 // Seules les pièces sont translucides lorsque le fond photographique est activé.
 const opacity=checked('photoMode') && checked('photoBackground')?Math.max(0,Math.min(1,val('photoOpacity')/100)):1;
 if(showPhotoBackground){
   const x=edgesX[0],y=edgesY[0],w=edgesX[L]-x,h=edgesY[H]-y;
   if(w>0&&h>0){
     const scale=Math.max(w/photoImage.naturalWidth,h/photoImage.naturalHeight);
     const sw=w/scale,sh=h/scale;
     ctx.globalAlpha=1;
     if(svg || exporting){
       ctx.drawImage(photoImage,(photoImage.naturalWidth-sw)/2,(photoImage.naturalHeight-sh)/2,sw,sh,x,y,w,h);
     }else{
       const pw=Math.max(1,Math.round(w*sx)),ph=Math.max(1,Math.round(h*sy));
       let cache=photoBackgroundCache;
       if(!cache || cache.image!==photoImage || cache.pw!==pw || cache.ph!==ph || cache.sw!==sw || cache.sh!==sh){
         const bitmap=document.createElement('canvas');bitmap.width=pw;bitmap.height=ph;
         bitmap.getContext('2d').drawImage(photoImage,(photoImage.naturalWidth-sw)/2,(photoImage.naturalHeight-sh)/2,sw,sh,0,0,pw,ph);
         photoBackgroundCache=cache={image:photoImage,pw,ph,sw,sh,bitmap};
       }
       ctx.drawImage(cache.bitmap,x,y,w,h);
     }
     ctx.globalAlpha=1;
   }
 }
 const isVisible=p=>p.type!=='c0' && visible[Number(p.type.slice(1))];
 const fusionTypes=[false,...[1,2,3,4].map(i=>fusion&&checked('fusion'+i))];
 const colors=new Map(), keys=new Map();for(const p of pieces.values()){
   if(opacity>0 && isVisible(p))colors.set(p.id,canvasPieceColor(p,palette,mode,intensity,colorSettings));
   // Fusion par catégorie, indépendamment de la couleur photographique.
   keys.set(p.id,fusionTypes[Number(p.type.slice(1))]?p.type:p.id);
 }
 const angle=val('angle'), bw=cell*.45*val('borderSize')/100, rad=Math.min(cell/2,angle*unit), border=$('#borderColor').val();
 const localMode=$('#symmetryEnabled').prop('checked')?$('#localShapeSymmetry').val():'none', localVariant=$('#localShapeVariant').val();
 const localParts=angle>0&&['vertical','horizontal','double','central','radial'].includes(localMode)?localShapeParts(localMode,localVariant,Math.min(1,angle/100)):null;
 const localFusionBatches=new Map(),localTemplates=new Map();
 const orientationMode=$('#localOrientation').val(),orientationSeed=Number($('#localOrientationSeed').val())>>>0;
 const orientationOf=p=>localPieceOrientation(p,orientationMode,orientationSeed);
 const orientedParts=localParts?[localParts]:[];
 if(localParts&&orientationMode!=='uniform')for(let i=1;i<4;i++)orientedParts.push(rotateLocalParts(orientedParts[i-1]));
 const templateFor=(p,turn)=>{
   const key=p.type+':'+turn;
   if(!localTemplates.has(key))localTemplates.set(key,localFusionTemplate(orientedParts[turn],p.w,p.h));
   return localTemplates.get(key);
 };
 // En SVG, réunir les sous-tracés jointifs avant de les pixelliser.
 if(svg)svg.beginMosaic(opacity);
 for(let y=0;y<H;y++)for(let x=0;x<L;x++){
 const id=pieceGrid[y][x],p=pieces.get(id);if(!isVisible(p))continue;
 if(localParts){
   if(x===p.x&&y===p.y){
     const turn=orientationOf(p),parts=orientedParts[turn];
     if(bw>0&&fusionTypes[Number(p.type.slice(1))]){
       const key=p.type+':'+turn;let batch=localFusionBatches.get(key);
       if(!batch){batch={type:p.type,parts,template:templateFor(p,turn),items:[]};localFusionBatches.set(key,batch);}
       drawFusedLocalShape(ctx,svg,parts,p,m,batch.template,batch,offset,cell,bw,border,colors.get(id),opacity,orientationOf,templateFor);
     }else drawLocalShape(ctx,svg,parts,offset+x*cell,offset+y*cell,p.w*cell,p.h*cell,bw,border,colors.get(id),opacity);
   }
   continue;
 }
 // En SVG, une pièce non fusionnée est tracée d'un seul tenant,
 // sans aucune arête intermédiaire pour les 22, 21 et 12.
 const wholePiece=!!svg&&!fusionTypes[Number(p.type.slice(1))];
 if(wholePiece&&(x!==p.x||y!==p.y))continue;
 const k=keys.get(id), t=wholePiece||y===0||keys.get(pieceGrid[y-1][x])!==k, r=wholePiece||x===L-1||keys.get(pieceGrid[y][x+1])!==k,b=wholePiece||y===H-1||keys.get(pieceGrid[y+1][x])!==k,l=wholePiece||x===0||keys.get(pieceGrid[y][x-1])!==k;
 // Une 1×1 fusionnée conserve le tracé du groupe ; une 1×1 isolée
 // utilise sa géométrie carrée exacte pour être circulaire à 100 %.
 const singleRound=p.type==='c1'&&t&&r&&b&&l&&angle>0;
 const xx=singleRound?offset+x*cell:edgesX[x], yy=singleRound?offset+y*cell:edgesY[y];
 const w=singleRound?cell:edgesX[x+(wholePiece?p.w:1)]-xx, h=singleRound?cell:edgesY[y+(wholePiece?p.h:1)]-yy;
 if(w<=0||h<=0)continue;
 const cr=singleRound?cell/2*Math.min(1,angle/100):Math.min(rad,w/2,h/2);
 const corners=[t&&l?cr:0,t&&r?cr:0,b&&r?cr:0,b&&l?cr:0];
 const drawCell=singleRound?roundedCircularCell:roundedCell;
 const bx=Math.min(bw,w*.45), by=Math.min(bw,h*.45);
 const iw=w-(l?bx:0)-(r?bx:0),ih=h-(t?by:0)-(b?by:0);
 const ix=xx+(l?bx:0),iy=yy+(t?by:0);
 const inner=corners.map(v=>Math.min(iw/2,ih/2,Math.max(0,v-bw)));
 if(bw>0&&(t||r||b||l)){
   if(svg)svg.mosaicLayer('border');
   ctx.fillStyle=border;
   if(opacity<1){
     // Anneau uniquement : ne pas masquer la photo sous les pièces translucides.
     drawCell(ctx,xx,yy,w,h,corners);
     drawCell(ctx,ix,iy,iw,ih,inner,true);
     ctx.fill('evenodd');
   }else if(corners.some(Boolean)){drawCell(ctx,xx,yy,w,h,corners);ctx.fill();}
   else ctx.fillRect(xx,yy,w,h);
 }
 if(opacity>0){
   if(svg)svg.mosaicLayer('fill');
   ctx.globalAlpha=svg?1:opacity;
   ctx.fillStyle=colors.get(id);
   if(inner.some(Boolean)){drawCell(ctx,ix,iy,iw,ih,inner);ctx.fill();}
   else ctx.fillRect(ix,iy,iw,ih);
   ctx.globalAlpha=1;
 }
 }
 if(svg)svg.endMosaic();
 if(localFusionBatches.size)drawFusedLocalBorders(ctx,svg,localFusionBatches,offset,cell,bw,border);
 if(!exporting)updateLocalFusionStatus(fusion,localParts,bw,localFusionBatches,fusionTypes,visible,checked('box'));
 if(checked('box')){ctx.strokeStyle=$('#boxColor').val();ctx.lineWidth=cell*gridLine/150;ctx.beginPath();for(let x=0;x<=L;x++){ctx.moveTo(edgesX[x],edgesY[0]);ctx.lineTo(edgesX[x],edgesY[H]);}for(let y=0;y<=H;y++){ctx.moveTo(edgesX[0],edgesY[y]);ctx.lineTo(edgesX[L],edgesY[y]);}ctx.stroke();}
 if(markers){ctx.strokeStyle='#f5c542';ctx.lineWidth=2;for(const [id,p] of renderedLocks){if(!isVisible(pieces.get(id)))continue;ctx.strokeRect(edgesX[p.x],edgesY[p.y],edgesX[p.x+p.w]-edgesX[p.x],edgesY[p.y+p.h]-edgesY[p.y]);if(cell>=12){ctx.font='12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🔒',offset+(p.x+p.w/2)*cell,offset+(p.y+p.h/2)*cell);}}}
 ctx.restore();if(!exporting)canvasGeometry={width,height,offset,cell,edgesX,edgesY};
}
// Verrouiller toutes les pièces visibles, sans modifier la composition.
function lockAllPieces(){
 if(!canvasModel)return;
 const palette=currentPaletteColors(), mode=$('#photoColors').val();
 const intensity=$('#nuances').prop('checked')?Number($('#nuanceIntensity').val()):0;
 const visible=new Set(['c1','c2','c3','c4'].filter(type=>$('#tile'+type).prop('checked')));
 for(const p of canvasModel.pieces.values()){
   if(!visible.has(p.type)||renderedLocks.has(p.id))continue;
   const lock={x:p.x,y:p.y,w:p.w,h:p.h,type:p.type,shade:p.shade,color:canvasPieceColor(p,palette,mode,intensity)};
   lockedPieces.push(lock);renderedLocks.set(p.id,lock);
 }
 refreshLockMarkers();
}
// Une seule vérification de symétrie par opération de sélection.
function lockSelectionContext(){
 const m=canvasModel, palette=currentPaletteColors(),mode=$('#photoColors').val(),intensity=$('#nuances').prop('checked')?Number($('#nuanceIntensity').val()):0;
 const visible=new Set(['c1','c2','c3','c4'].filter(t=>$('#tile'+t).prop('checked')));
 const color=p=>canvasPieceColor(p,palette,mode,intensity);
 const symMode=$('#symmetryMode').val(),colors=$('#symmetryColors').prop('checked');
 const find=q=>{const a=m.pieces.get(m.pieceGrid[q.y]?.[q.x]);return a&&symmetryKey(a)===symmetryKey(q)&&a.type===q.type?a:null;};
 const symmetric=globalSymmetryActive()&&!(symMode==='radial'&&m.H!==m.L)&&[...m.pieces.values()].every(a=>symmetryOrbit(a,m.H,m.L,symMode).every(q=>{const b=find(q);return b&&(!colors||(a.shade===b.shade&&color(a)===color(b)));}));
 return {visible,color,group:p=>symmetric?symmetryOrbit(p,m.H,m.L,symMode).map(find):[p]};
}
function applyLockSelection(pieces,lock){
 if(!canvasModel)return;
 const {visible,color,group}=lockSelectionContext(),targets=new Map(),removed=new Set();
 for(const p of pieces){if(!p||!visible.has(p.type))continue;const orbit=group(p);if(orbit.some(q=>!visible.has(q.type)))continue;for(const q of orbit)targets.set(q.id,q);}
 for(const q of targets.values()){
   const old=renderedLocks.get(q.id),want=lock===null?!old:lock;
   if(!want&&old){removed.add(old);renderedLocks.delete(q.id);}
   else if(want&&!old){const item={x:q.x,y:q.y,w:q.w,h:q.h,type:q.type,shade:q.shade,color:color(q)};lockedPieces.push(item);renderedLocks.set(q.id,item);}
 }
 if(removed.size)lockedPieces=lockedPieces.filter(q=>!removed.has(q));
 refreshLockMarkers();historyQueue();
}
function pauseForLockSelection(){if($('#anim').prop('checked'))$('#anim').prop('checked',false).trigger('input');historyFlush();}
function invertPieceLocks(){if(!canvasModel)return;pauseForLockSelection();applyLockSelection(canvasModel.pieces.values(),null);}
function lockPoint(event){
 const c=document.getElementById('mosaicCanvas'),g=canvasGeometry;if(!c||!g)return null;
 const r=c.getBoundingClientRect();if(!r.width||!r.height)return null;
 return {x:(event.clientX-r.left)*g.width/r.width,y:(event.clientY-r.top)*g.height/r.height};
}
function lockPieceAt(point){
 const g=canvasGeometry,m=canvasModel;if(!point||!g||!m)return null;
 const locate=(edges,v)=>{let lo=0,hi=edges.length;while(lo<hi){const mid=(lo+hi)>>1;if(edges[mid]<=v)lo=mid+1;else hi=mid;}return lo-1;};
 const x=locate(g.edgesX,point.x),y=locate(g.edgesY,point.y);return m.pieces.get(m.pieceGrid[y]?.[x]);
}
function toggleCanvasLock(event){const p=lockPieceAt(lockPoint(event));if(p)applyLockSelection([p],!renderedLocks.has(p.id));}
function initLockDrag(){
 const host=document.getElementById('mosaicContainer');let drag=null;
 const clear=()=>{if(!drag)return;const d=drag;drag=null;d.overlay.remove();if(d.canvas.hasPointerCapture(d.id))d.canvas.releasePointerCapture(d.id);};
 host.addEventListener('pointerdown',e=>{
   if(!$('#locking').prop('checked')||!e.isPrimary||e.button!==0||e.target.id!=='mosaicCanvas')return;
   pauseForLockSelection();const p=lockPieceAt(lockPoint(e));if(!p||p.type==='c0'||!$('#tile'+p.type).prop('checked'))return;
   const overlay=document.createElement('div');overlay.className='mm-lock-rectangle';host.appendChild(overlay);
   drag={id:e.pointerId,canvas:e.target,overlay,model:canvasModel,start:lockPoint(e),cx:e.clientX,cy:e.clientY,lock:!renderedLocks.has(p.id),piece:p,moved:false};
   e.target.setPointerCapture(e.pointerId);e.preventDefault();
 });
 host.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;const d=drag;if(d.model!==canvasModel){clear();return;}
   if(Math.hypot(e.clientX-d.cx,e.clientY-d.cy)>5)d.moved=true;if(!d.moved)return;
   const p=lockPoint(e),g=canvasGeometry;if(!p||!g)return;
   const clamp=(v,max)=>Math.max(0,Math.min(max,v));const x=clamp(p.x,g.width),y=clamp(p.y,g.height);
   Object.assign(d.overlay.style,{display:'block',left:100*Math.min(x,d.start.x)/g.width+'%',top:100*Math.min(y,d.start.y)/g.height+'%',width:100*Math.abs(x-d.start.x)/g.width+'%',height:100*Math.abs(y-d.start.y)/g.height+'%'});
 });
 host.addEventListener('pointerup',e=>{
   if(!drag||drag.id!==e.pointerId)return;const d=drag,p=lockPoint(e),g=canvasGeometry;clear();
   if(d.model!==canvasModel||!$('#locking').prop('checked')||!p||!g)return;
   if(!d.moved&&Math.hypot(e.clientX-d.cx,e.clientY-d.cy)<=5){applyLockSelection([d.piece],d.lock);return;}
   const x1=Math.min(p.x,d.start.x),x2=Math.max(p.x,d.start.x),y1=Math.min(p.y,d.start.y),y2=Math.max(p.y,d.start.y);
   applyLockSelection([...canvasModel.pieces.values()].filter(q=>g.edgesX[q.x]<x2&&g.edgesX[q.x+q.w]>x1&&g.edgesY[q.y]<y2&&g.edgesY[q.y+q.h]>y1),d.lock);
 });
 host.addEventListener('pointercancel',clear);host.addEventListener('lostpointercapture',clear);
 $('#locking').on('change',clear);document.addEventListener('keydown',e=>{if(e.key==='Escape')clear();});
}


// Adaptateur vectoriel : mêmes opérations de dessin que le moteur Canvas.
function createSVGContext(){
 const elements=[], defs=[];
 let path=[], groups=0, mosaic=null;
 const num=n=>String(Number(n.toFixed(9)));
 const esc=v=>String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
 const cmd=(name,args)=>path.push(name+args.map(num).join(' '));
 // Les cellules d'une même couleur forment un seul tracé composé par couche.
 // Le moteur SVG ne lisse plus séparément leurs arêtes internes communes.
 const collect=(ctx,d,rule,curved)=>{
   const map=mosaic[mosaic.layer], color=ctx.fillStyle;
   const key=JSON.stringify([color,rule]);
   let batch=map.get(key);
   if(!batch){batch={color,rule,curved:false,paths:[]};map.set(key,batch);}
   batch.curved ||= curved;
   batch.paths.push(d);
 };
 const emit=map=>{
   for(const {color,rule,curved,paths} of map.values()){
     elements.push(`<path d="${paths.join(' ')}" fill="${esc(color)}"${rule==='evenodd'?' fill-rule="evenodd"':''}${curved?'':' shape-rendering="crispEdges"'}/>`);
   }
 };
 // Des tracés de couleurs différentes, même parfaitement jointifs, peuvent
 // laisser apparaître le fond après anticrénelage (notamment dans Inkscape).
 // Une sous-couche de traits de la couleur des pièces comble ces interstices.
 // Le clip composé conserve le contour exact, les trous et les arrondis.
 // L'opacité est appliquée une seule fois à l'ensemble des couleurs.
 const emitJoinedFills=map=>{
   if(map.size<=1){emit(map);return;}
   const id='mm-fill-footprint';
   const batches=[...map.values()].map(({color,paths},i)=>({color,d:paths.join(' '),id:'mm-fill-'+i}));
   defs.push(`<clipPath id="${id}" clipPathUnits="userSpaceOnUse"><path d="${batches.map(b=>b.d).join(' ')}" clip-rule="nonzero"/></clipPath>`);
   for(const b of batches)defs.push(`<path id="${b.id}" d="${b.d}" vector-effect="non-scaling-stroke"/>`);
   elements.push(`<g clip-path="url(#${id})">`);
   // Recouvrement dans les pixels de jonction, sous les couleurs d'origine.
   for(const b of batches)elements.push(`<use xlink:href="#${b.id}" fill="none" stroke="${esc(b.color)}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`);
   for(const b of batches)elements.push(`<use xlink:href="#${b.id}" fill="${esc(b.color)}"/>`);
   elements.push('</g>');
 };
 return {
   width:0,height:0,globalAlpha:1,fillStyle:'#000',strokeStyle:'#000',lineWidth:1,
   beginPath(){path=[];},moveTo(...a){cmd('M',a);},lineTo(...a){cmd('L',a);},
   quadraticCurveTo(x1,y1,x,y){if(x1===x&&y1===y)cmd('L',[x,y]);else cmd('Q',[x1,y1,x,y]);},closePath(){path.push('Z');},
   // Arcs de quart de cercle, précédés du point de départ par roundedCircularCell.
   arc(x,y,r,start,end){cmd('A',[r,r,0,0,1,x+r*Math.cos(end),y+r*Math.sin(end)]);},
   ellipse(x,y,rx,ry,rotation,start,end){cmd('A',[rx,ry,0,0,1,x+rx*Math.cos(end),y+ry*Math.sin(end)]);},
   beginMosaic(opacity){mosaic={opacity,layer:'border',border:new Map(),fill:new Map()};},
   mosaicLayer(layer){mosaic.layer=layer;},
   beginLocalBorderClip(){
     const id='mm-local-border-'+defs.length;
     defs.push(`<clipPath id="${id}" clipPathUnits="userSpaceOnUse"><path d="${path.join(' ')}"/></clipPath>`);
     elements.push(`<g clip-path="url(#${id})">`);
   },
   endLocalBorderClip(){
     elements.push(`<path d="${path.join(' ')}" fill="none" stroke="${esc(this.strokeStyle)}" stroke-width="${num(this.lineWidth)}" stroke-linecap="round" stroke-linejoin="round"/></g>`);
   },
   endMosaic(){
     emit(mosaic.border);
     if(mosaic.fill.size){
       if(mosaic.opacity<1)elements.push(`<g opacity="${num(mosaic.opacity)}">`);
       emitJoinedFills(mosaic.fill);
       if(mosaic.opacity<1)elements.push('</g>');
     }
     mosaic=null;
   },
   fill(rule){
     if(mosaic){collect(this,path.join(' '),rule==='evenodd'?'evenodd':'nonzero',path.some(c=>c[0]==='Q'||c[0]==='A'));return;}
     elements.push(`<path d="${path.join(' ')}" fill="${esc(this.fillStyle)}" fill-opacity="${num(this.globalAlpha)}"${rule==='evenodd'?' fill-rule="evenodd"':''}/>`);
   },
   fillRect(x,y,w,h){
     if(mosaic){collect(this,`M${num(x)} ${num(y)} H${num(x+w)} V${num(y+h)} H${num(x)} Z`,'nonzero',false);return;}
     elements.push(`<rect x="${num(x)}" y="${num(y)}" width="${num(Number(num(x+w))-Number(num(x)))}" height="${num(Number(num(y+h))-Number(num(y)))}" fill="${esc(this.fillStyle)}" fill-opacity="${num(this.globalAlpha)}" shape-rendering="crispEdges"/>`);},
   drawImage(img,sx,sy,sw,sh,x,y,w,h){
     const bitmap=document.createElement('canvas');
     const scale=Math.min(1,4096/Math.max(sw,sh));
     bitmap.width=Math.max(1,Math.round(sw*scale));bitmap.height=Math.max(1,Math.round(sh*scale));
     bitmap.getContext('2d').drawImage(img,sx,sy,sw,sh,0,0,bitmap.width,bitmap.height);
     elements.push(`<image x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" preserveAspectRatio="none" opacity="${num(this.globalAlpha)}" href="${bitmap.toDataURL('image/png')}"/>`);
   },
   stroke(){elements.push(`<path d="${path.join(' ')}" fill="none" stroke="${esc(this.strokeStyle)}" stroke-width="${num(this.lineWidth)}"/>`);},
   save(){elements.push('<g>');groups++;},
   clip(){const id='clip'+defs.length;defs.push(`<clipPath id="${id}"><path d="${path.join(' ')}"/></clipPath>`);elements.push(`<g clip-path="url(#${id})">`);groups++;},
   restore(){while(groups>0){elements.push('</g>');groups--;}},
   serialize(){return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${num(this.width)}" height="${num(this.height)}" viewBox="0 0 ${num(this.width)} ${num(this.height)}">\n<defs>${defs.join('')}</defs>\n${elements.join('\n')}\n</svg>`;}
 };
}
function exportSVG(){
 if(!canvasModel)return;
 const ctx=createSVGContext();
 drawCanvas(null,false,true,2048,ctx);
 const url=URL.createObjectURL(new Blob([ctx.serialize()],{type:'image/svg+xml;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='MosaMagic.svg';
 document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}


// Historique de session : le modèle généré est immuable après renderGrid.
// Les états partageant le même modèle ne dupliquent pas sa grille.
const historyStates = [];
let historyIndex = -1, historyRAF = 0, historyRestoring = false;
let historyEditing = null, historyAnimation = false;
const HISTORY_MAX = 31, HISTORY_BYTES = 64 * 1024 * 1024;
function historySnapshot(){
 const fields = {};
 document.querySelectorAll('#mosaicForm input:not([type=file]):not(#frameControlsToggle), #mosaicForm select, #mosaicForm textarea').forEach(el=>{
   if(el.id && el.id !== 'anim') fields[el.id]=el.type==='checkbox'?el.checked:el.value;
 });
 const locks=lockedPieces.map(p=>({...p}));
 return {fields, model:canvasModel, locks, links:Array.from(renderedLocks,([id,p])=>[id,lockedPieces.indexOf(p)]),
   ratio:proportionRatio, image:photoImage, palette:photoPalette.slice(), preview:$('#photoPreview').attr('src')||'',
   phase:animPhase, flag:animFlage};
}
function historyEqual(a,b){
 return a && a.model===b.model && a.image===b.image && a.ratio===b.ratio &&
   JSON.stringify([a.fields,a.locks,a.links,a.palette])===JSON.stringify([b.fields,b.locks,b.links,b.palette]);
}
function historyButtons(){
 $('#btnUndo').prop('disabled',historyIndex<=0 && !historyAnimation);
 $('#btnRedo').prop('disabled',historyAnimation || historyIndex>=historyStates.length-1);
}
function historyBytes(){
 const models=new Set(), images=new Set(); let bytes=0;
 for(const state of historyStates){
   bytes+=4096+state.locks.length*200+state.links.length*48+state.preview.length*2;
   const m=state.model;
   if(m&&!models.has(m)){models.add(m);bytes+=m.H*m.L*8+m.pieces.size*200;}
   const im=state.image;
   if(im&&!images.has(im)){images.add(im);bytes+=im.naturalWidth*im.naturalHeight*4;}
 }
 return bytes;
}
function historyCommit(){
 if(historyRestoring||!canvasModel||historyEditing||historyAnimation)return;
 const state=historySnapshot();
 if(historyEqual(historyStates[historyIndex],state))return;
 historyStates.splice(historyIndex+1);
 historyStates.push(state);historyIndex=historyStates.length-1;
 while(historyStates.length>1 && (historyStates.length>HISTORY_MAX || historyBytes()>HISTORY_BYTES)){
   historyStates.shift();historyIndex--;
 }
 historyButtons();
}
function historyQueue(){
 if(historyRestoring||historyRAF||historyEditing||historyAnimation)return;
 historyRAF=requestAnimationFrame(()=>{historyRAF=0;if(rafId){historyQueue();return;}historyCommit();});
}
function historyFlush(){
 if(historyRAF){cancelAnimationFrame(historyRAF);historyRAF=0;}
 if(rafId){cancelAnimationFrame(rafId);rafId=null;generateMosaicGrid(pendingMutation);if(animationCycle){animationCycle.generated=true;if(animationStats)animationStats.generations++;queueCanvas();}}
 if(historyRAF){cancelAnimationFrame(historyRAF);historyRAF=0;}
 historyCommit();
}
function historyRestore(state){
 historyRestoring=true;
 try{
   stopAnimation();historyAnimation=false;historyEditing=null;
   if(rafId){cancelAnimationFrame(rafId);rafId=null;}
   if(historyRAF){cancelAnimationFrame(historyRAF);historyRAF=0;}
   ++photoRequest;photoImage=state.image;photoCells=null;photoSampleCache=null;photoBackgroundCache=null;photoPalette=state.palette.slice();
   $('#photoFile').val('');
   if(state.preview)$('#photoPreview').attr('src',state.preview).show();
   else $('#photoPreview').hide().removeAttr('src');
   for(const [id,value] of Object.entries(state.fields)){
     const el=document.getElementById(id);if(!el)continue;
     if(el.type==='checkbox')el.checked=value;else el.value=value;
   }
   $('#anim').prop('checked',false);animPhase=state.phase;animFlage=state.flag;
   proportionRatio=state.ratio;
   setDimensions(Number($('#width').val()),Number($('#height').val()));
   lockedPieces=state.locks.map(p=>({...p}));
   renderedLocks=new Map(state.links.filter(([,i])=>i>=0).map(([id,i])=>[id,lockedPieces[i]]));
   canvasModel=state.model;canvasGeometry=null;
   refreshPhotoControls();updateWeightControls();refreshRules();refreshFusionControls();updateNuances();syncPaletteSelect();refreshMutation();refreshSymmetry();$('#mutationStatus').text('');mountCanvas();
 }finally{historyRestoring=false;historyButtons();}
}
function historyMove(delta){
 historyEditing=null;
 if(historyAnimation){stopAnimation();$('#anim').prop('checked',false);historyAnimation=false;queueCanvas();}
 historyFlush();
 const next=historyIndex+delta;
 if(next<0||next>=historyStates.length)return;
 historyIndex=next;historyRestore(historyStates[next]);
}
function initHistory(){
 // Capture avant les gestionnaires existants : clôturer la manipulation précédente.
 document.addEventListener('pointerdown',e=>{
   if(e.target!==historyEditing && (historyEditing||historyRAF||rafId)){historyEditing=null;historyFlush();}
 },true);
 document.addEventListener('input',e=>{
   const el=e.target;
   if(!el.matches('#mosaicForm input'))return;
   if(['range','number','color'].includes(el.type)){
     if(historyEditing!==el)historyEditing=el;
   }
   if(el.id==='anim' && el.checked){historyAnimation=true;historyButtons();}
 },true);
 // jQuery reçoit également les événements synthétiques de l'animation.
 $(document).on('input change','#mosaicForm input:not(#frameControlsToggle), #mosaicForm select',function(e){
   if(this.type==='file')return;
   if(this.id==='anim'){
     if(this.checked){historyAnimation=true;historyButtons();return;}
     historyAnimation=false;
   }
   if(e.type==='change' && historyEditing===this)historyEditing=null;
   historyQueue();
 });
 $(document).on('focusout','#mosaicForm input',function(){if(historyEditing===this){historyEditing=null;historyQueue();}});
 $(document).on('click','#paletteRandom,#paletteShuffle,#photoFit,#lockAll,#invertLocks,#unlockAll,#mosaicContainer',historyQueue);
 $('#btnUndo').on('click',()=>historyMove(-1));$('#btnRedo').on('click',()=>historyMove(1));
 document.addEventListener('keydown',e=>{
   if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.closest('input,textarea,select,[contenteditable=true]'))return;
   const key=e.key.toLowerCase();if(key!=='z'&&key!=='y')return;
   e.preventDefault();historyMove(key==='y'||e.shiftKey?1:-1);
 });
 historyQueue();
}

// Partage natif : même rendu que l'export, sans marqueurs de verrouillage.
function initFileShare(){
 const button=document.getElementById('btnShare');
 const controls=document.getElementById('shareControls');
 const status=document.getElementById('shareStatus');
 const format=document.getElementById('exportResolution');
 if(!window.isSecureContext || typeof navigator.share!=='function' ||
    typeof navigator.canShare!=='function' || typeof File!=='function')return;
 const isSVG=()=>format.value==='svg';
 const supports=svg=>{
   try{return navigator.canShare({files:[new File(['x'],svg?'MosaMagic.svg':'MosaMagic.png',
     {type:svg?'image/svg+xml':'image/png'})]});}catch(e){return false;}
 };
 const refresh=()=>{controls.hidden=!supports(isSVG());status.textContent='';};
 format.addEventListener('change',refresh);
 refresh();
 button.addEventListener('click',async()=>{
   if(!canvasModel || button.disabled)return;
   button.disabled=true;status.textContent='';
   try{
     const svg=isSVG();let file;
     if(svg){
       const ctx=createSVGContext();drawCanvas(null,false,true,2048,ctx);
       file=new File([ctx.serialize()],'MosaMagic.svg',{type:'image/svg+xml'});
     }else{
       const out=document.createElement('canvas');
       drawCanvas(out,false,true,Number(format.value)||2048);
       // Encodage synchrone pour conserver l'activation utilisateur (Safari).
       const data=out.toDataURL('image/png');
       if(!data.startsWith('data:image/png;base64,'))throw new Error('PNG indisponible');
       const binary=atob(data.slice(data.indexOf(',')+1));
       const bytes=new Uint8Array(binary.length);
       for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
       file=new File([bytes],'MosaMagic.png',{type:'image/png'});
     }
     const payload={files:[file]};
     if(!navigator.canShare(payload)){
       status.textContent='Ce fichier ne peut pas être partagé. Utilise Export.';return;
     }
     await navigator.share(payload);
   }catch(e){
     if(e.name!=='AbortError')status.textContent='Partage indisponible. Utilise Export.';
   }finally{button.disabled=false;}
 });
}

// Fichiers portables : géométrie exacte, sans image source ni grille redondante.
const MM_MAX_BYTES = 64 * 1024 * 1024;
function makeMM(name){
 const state=historySnapshot(), m=state.model;
 if(!m)throw new Error('Aucune mosaïque.');
 state.fields.width=String(m.L);state.fields.height=String(m.H);
 state.fields.width2=String(dimensionToSlider(m.L));state.fields.height2=String(dimensionToSlider(m.H));
 return {format:'MosaMagic',version:1,name,fields:state.fields,ratio:state.ratio,
   H:m.H,L:m.L,photographic:!!(photoActive()||m.importedPhoto && $('#photoMode').prop('checked')),
   palette:state.palette,pieces:Array.from(m.pieces.values(),p=>({...p,lock:renderedLocks.get(p.id)?.color})),
   phase:state.phase,flag:state.flag};
}
function validateMM(data){
 const fail=()=>{throw new Error('Structure ou valeurs incompatibles.');};
 const hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
 const color=v=>hex(v)||typeof v==='string'&&/^rgb\((\d{1,3}),(\d{1,3}),(\d{1,3})\)$/.test(v)&&v.match(/\d+/g).every(n=>Number(n)<=255);
 if(!data||data.format!=='MosaMagic'||data.version!==1)throw new Error('Format ou version non pris en charge.');
 const {H,L}=data;
 if(![H,L].every(n=>Number.isInteger(n)&&n>=2&&n<=dimensionLimit())||!Array.isArray(data.pieces)||data.pieces.length>H*L||!data.fields||typeof data.fields!=='object'||!validRatio(data.ratio)||typeof data.photographic!=='boolean'||!Array.isArray(data.palette)||data.palette.length>4||!data.palette.every(hex)||typeof data.name!=='string'||data.name.length>255)fail();
 const fields={};
 document.querySelectorAll('#mosaicForm input:not([type=file]):not(#frameControlsToggle), #mosaicForm select, #mosaicForm textarea').forEach(el=>{
   if(!el.id||el.id==='anim')return;
   const defaults={symmetryEnabled:savedSymmetryEnabled(data.fields),symmetryMode:'none',symmetryColors:true,photoBackground:false,photoOpacity:'100',localShapeSymmetry:'none',localShapeVariant:'opposed',localOrientation:'uniform',localOrientationSeed:'1'};
   const v=el.id==='symmetryMode'?savedGlobalSymmetryMode(data.fields):Object.prototype.hasOwnProperty.call(defaults,el.id)&&!Object.prototype.hasOwnProperty.call(data.fields,el.id)?defaults[el.id]:el.id==='mutation'&&!Object.prototype.hasOwnProperty.call(data.fields,el.id)?'100':/^fusion[1-4]$/.test(el.id)&&!Object.prototype.hasOwnProperty.call(data.fields,el.id)?true:data.fields[el.id];
   if(el.type==='checkbox'){if(typeof v!=='boolean')fail();}
   else if(typeof v!=='string')fail();
   else if(el.id==='localOrientationSeed'){if(!/^\d{1,10}$/.test(v)||Number(v)>4294967295)fail();}
   else if(el.type==='color'){if(!hex(v))fail();}
   else if(el.type==='range'||el.type==='number'){
     if(!v.trim()||!Number.isFinite(Number(v))||Number(v)<Number(el.min)||Number(v)>Number(el.max))fail();
   }else if(el.tagName==='SELECT'){if(!Array.from(el.options).some(o=>o.value===v))fail();}
   else if(v.length>4000)fail();
   fields[el.id]=v;
 });
 if(Number(fields.width)!==L||Number(fields.height)!==H)fail();
 const pieceGrid=Array.from({length:H},()=>Array(L).fill(null)),pieces=new Map(),locks=[],links=[];
 const shapes={c0:[1,1],c1:[1,1],c2:[2,2],c3:[2,1],c4:[1,2]};
 let covered=0;
 for(const p of data.pieces){
   if(!p||!Object.prototype.hasOwnProperty.call(shapes,p.type)||![p.id,p.x,p.y,p.w,p.h].every(Number.isSafeInteger)||p.id<1||pieces.has(p.id)||p.x<0||p.y<0||p.x+p.w>L||p.y+p.h>H||p.w!==shapes[p.type][0]||p.h!==shapes[p.type][1]||!Number.isFinite(p.shade)||Math.abs(p.shade)>1||p.photo!==undefined&&!hex(p.photo)||p.lock!==undefined&&(!color(p.lock)||p.type==='c0'))fail();
   if(p.symColor!==undefined&&!/^c[1-4]$/.test(p.symColor))fail();
   const q={id:p.id,x:p.x,y:p.y,w:p.w,h:p.h,type:p.type,shade:p.shade,photo:p.photo,symColor:p.symColor};
   for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++){if(pieceGrid[y][x]!==null)fail();pieceGrid[y][x]=p.id;covered++;}
   pieces.set(p.id,q);
   if(p.lock!==undefined){links.push([p.id,locks.length]);locks.push({x:p.x,y:p.y,w:p.w,h:p.h,type:p.type,shade:p.shade,color:p.lock});}
 }
 if(covered!==H*L)fail();
 return {name:data.name,fields,model:{H,L,pieceGrid,pieces,portable:true,importedPhoto:data.photographic},locks,links,ratio:data.ratio,image:null,palette:data.palette.slice(),preview:'',phase:Number.isInteger(data.phase)&&data.phase>=1&&data.phase<=5?data.phase:1,flag:data.flag!==false};
}
function applyMM(state, setName=true){
 historyEditing=null;
 if(historyAnimation){stopAnimation();historyAnimation=false;$('#anim').prop('checked',false);}
 historyFlush();
 historyRestore(state);
 if(setName) $('#saveName').val(state.name);
 historyCommit();
}
function initMMFiles(){
 const file=document.getElementById('mmFile'),status=document.getElementById('mmStatus');
 let statusTimer=null;
 const showStatus=(message='',temporary=false)=>{
   clearTimeout(statusTimer);statusTimer=null;
   status.textContent=message;
   if(temporary)statusTimer=setTimeout(()=>{status.textContent='';statusTimer=null;},3000);
 };
 $('#btnImportMM').on('click',()=>{showStatus();file.click();});
 $('#btnExportMM').on('click',async()=>{
   const button=document.getElementById('btnExportMM');
   if(button.disabled)return;
   button.disabled=true;showStatus();
   try{
     const name=($('#saveName').val().trim()||'MosaMagic').slice(0,255);
     const json=JSON.stringify(makeMM(name));
     const blob=new Blob([json],{type:'application/octet-stream'});
     if(blob.size>MM_MAX_BYTES)throw new Error('Fichier trop volumineux.');
     const filename=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/\.mm$/i,'')+'.mm';
     const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||
       (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
     if(mobile&&window.isSecureContext&&typeof navigator.share==='function'&&
        typeof navigator.canShare==='function'&&typeof File==='function'){
       const payload={files:[new File([blob],filename,{type:blob.type})]};
       let supported=false;
       try{supported=navigator.canShare(payload);}catch(e){}
       if(supported){
         try{await navigator.share(payload);showStatus('Partage .mm terminé.',true);return;}
         catch(e){if(e.name==='AbortError')return;}
       }
     }
     const url=URL.createObjectURL(blob),link=document.createElement('a');
     link.href=url;link.download=filename;
     document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
     showStatus('Fichier .mm préparé.',true);
   }catch(e){showStatus('Export impossible : '+e.message);}
   finally{button.disabled=false;}
 });
 file.addEventListener('change',async()=>{
   const selected=file.files[0];file.value='';if(!selected)return;
   $('#btnImportMM').prop('disabled',true);showStatus();
   try{
     if(selected.size>MM_MAX_BYTES)throw new Error('Fichier trop volumineux (64 Mio maximum).');
     const state=validateMM(JSON.parse(await selected.text()));
     applyMM(state);showStatus('Mosaïque importée. Tu peux la sauvegarder localement.',true);
   }catch(e){showStatus('Import impossible : '+e.message);}
   finally{$('#btnImportMM').prop('disabled',false);}
 });
}


// Safari iOS peut ignorer les restrictions de zoom du viewport.
// Ne bloquer que les gestes multipoints, jamais le défilement à un doigt.
function preventMosaicPageGesture(event) {
  if (event.cancelable) event.preventDefault();
}
['gesturestart', 'gesturechange'].forEach(type => {
  document.addEventListener(type, preventMosaicPageGesture, {passive: false});
});
['touchstart', 'touchmove'].forEach(type => {
  document.addEventListener(type, event => {
    if (event.touches.length > 1) preventMosaicPageGesture(event);
  }, {passive: false});
});

// Infobulles : survol souris ou appui tactile prolongé.
(() => {
  let pending = 0, expiry = 0, active = null, touch = null, suppress = null;
  const tip = document.createElement('div');
  tip.className = 'mm-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.id = 'mmTooltip';
  tip.hidden = true;
  document.body.appendChild(tip);
  function target(node) {
    const el = node instanceof Element ? node : null;
    return el?.closest('[data-mm-tip]') || el?.closest('label')?.control?.closest('[data-mm-tip]') || null;
  }
  function hide() {
    clearTimeout(pending); clearTimeout(expiry);
    if (active) {
      const ids = (active.getAttribute('aria-describedby') || '').split(/\s+/).filter(x => x && x !== tip.id);
      if (ids.length) active.setAttribute('aria-describedby', ids.join(' '));
      else active.removeAttribute('aria-describedby');
    }
    active = null; tip.hidden = true;
  }
  function arm(el, onShow) {
    hide();
    if (!el) return;
    pending = setTimeout(() => {
      if (!el.isConnected || !el.getClientRects().length) return;
      active = el; tip.textContent = el.dataset.mmTip; tip.hidden = false;
      el.setAttribute('aria-describedby', [el.getAttribute('aria-describedby'), tip.id].filter(Boolean).join(' '));
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + (r.width-w)/2)) + 'px';
      tip.style.top = Math.max(8, Math.min(innerHeight-h-8, r.top >= h+8 ? r.top-h-8 : r.bottom+8)) + 'px';
      if (onShow) onShow();
      expiry = setTimeout(hide, 3000);
    }, 600);
  }
  // Sur iOS, neutraliser le geste natif avant la sélection de texte.
  const appleTouch = /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let applePress = null;
  function touchControl(node) {
    const el = target(node);
    return el && el.matches('button,input[type="checkbox"],input[type="radio"]') ? el : null;
  }
  if (appleTouch) {
    document.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) { applePress = null; hide(); return; }
      const el = touchControl(e.target);
      if (!el || el.disabled || !e.cancelable) return;
      e.preventDefault();
      const t = e.changedTouches[0];
      applePress = {id:t.identifier,x:t.clientX,y:t.clientY,el,shown:false};
      arm(el, () => { if (applePress) applePress.shown = true; });
    }, {capture:true,passive:false});
    document.addEventListener('touchmove', e => {
      if (!applePress) return;
      const t = Array.from(e.changedTouches).find(t => t.identifier === applePress.id);
      if (t && Math.hypot(t.clientX-applePress.x,t.clientY-applePress.y)>10) {
        applePress = null; hide();
      }
    }, {passive:true});
    document.addEventListener('touchend', e => {
      if (!applePress || !Array.from(e.changedTouches).some(t => t.identifier === applePress.id)) return;
      const press = applePress; applePress = null; clearTimeout(pending);
      if (e.cancelable) e.preventDefault();
      if (!press.shown && press.el.isConnected && !press.el.disabled) press.el.click();
    }, {capture:true,passive:false});
    document.addEventListener('touchcancel', () => { applePress = null; hide(); });
    document.addEventListener('selectstart', e => {
      if (touchControl(e.target)) e.preventDefault();
    }, true);
  }
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'mouse' && target(e.target) !== target(e.relatedTarget)) arm(target(e.target));
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType === 'mouse' && target(e.target) !== target(e.relatedTarget)) hide();
  });
  document.addEventListener('pointerdown', e => {
    if (appleTouch && e.pointerType === 'touch') return;
    hide(); suppress = null; touch = null;
    const el = target(e.target);
    if (e.pointerType !== 'touch' || !el || !e.isPrimary) return;
    // Les champs à manipulation directe gardent leur comportement natif.
    if (el.matches('input:not([type="checkbox"]):not([type="radio"])')) return;
    touch = {id:e.pointerId,x:e.clientX,y:e.clientY,el,shown:false};
    arm(el, () => { if (touch) touch.shown = true; });
  }, true);
  document.addEventListener('pointermove', e => {
    if (touch && e.pointerId === touch.id && Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>10) { touch=null; hide(); }
  }, {passive:true});
  document.addEventListener('pointerup', e => {
    if (!touch || e.pointerId !== touch.id) return;
    clearTimeout(pending);
    if (touch.shown) suppress = touch.el;
    touch = null;
  }, true);
  document.addEventListener('pointercancel', () => { touch=null; hide(); });
  document.addEventListener('click', e => {
    if (suppress && target(e.target) === suppress) { e.preventDefault(); e.stopImmediatePropagation(); }
    suppress = null;
  }, true);
  document.addEventListener('contextmenu', e => {
    if ((touch && target(e.target) === touch.el) || (appleTouch && touchControl(e.target))) e.preventDefault();
  });
  document.addEventListener('scroll', () => { touch=null; applePress=null; hide(); }, true);
  window.addEventListener('resize', hide);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  document.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) arm(target(e.target)); });
  document.addEventListener('focusout', hide);
})();

// Vidéo locale : surface fixe, rendu export sans marqueurs, aucun état sauvegardé.
let mosaicVideoDirty = false;
function markMosaicVideoDirty(){ mosaicVideoDirty=true; }
function initMosaicVideo(){
 const el=id=>document.getElementById(id);
 const start=el('videoStart'),stop=el('videoStop'),download=el('videoDownload'),share=el('videoShare'),status=el('videoStatus');
 const settings=['videoResolution','videoFps','videoDuration','videoQuality'].map(el);
 const mode=el('videoMode');
 let active=null, file=null, pending=false;
 const supported=typeof MediaRecorder==='function' && typeof HTMLCanvasElement.prototype.captureStream==='function';
 const displaySupported=typeof MediaRecorder==='function' && typeof navigator.mediaDevices?.getDisplayMedia==='function';
 const available=()=>mode.value==='interface'?displaySupported:supported;
 const canShare=()=>{try{return !!(file&&navigator.canShare&&navigator.share&&navigator.canShare({files:[file]}));}catch(e){return false;}};
 function refresh(){const busy=!!active||pending;start.disabled=!available()||busy;stop.disabled=!active||active.stopping;mode.disabled=busy;settings.forEach(e=>e.disabled=busy);el('videoResolutionGroup').hidden=mode.value==='interface';download.disabled=!file||busy;share.disabled=busy||!canShare();}
 mode.addEventListener('change',()=>{refresh();status.textContent=available()?'':'Capture vidéo non prise en charge par ce navigateur.';});
 function finish(s){
   clearInterval(s.tick);clearTimeout(s.limit);s.cleanupCrop?.();s.stream.getTracks().forEach(t=>t.stop());
   if(active===s)active=null;
 }
 function requestStop(message){
   const s=active;if(!s||s.stopping)return;s.stopping=true;s.message=message||'';
   clearInterval(s.tick);clearTimeout(s.limit);refresh();status.textContent='Finalisation…';
   try{if(s.recorder.state!=='inactive')s.recorder.stop();}catch(e){finish(s);refresh();status.textContent='Arrêt vidéo impossible.';}
 }
 function paint(s){
   drawCanvas(s.render,false,true,s.resolution);
   const c=s.canvas,ctx=c.getContext('2d'),r=s.render;
   const scale=Math.min(c.width/r.width,c.height/r.height),w=r.width*scale,h=r.height*scale;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(r,(c.width-w)/2,(c.height-h)/2,w,h);
   mosaicVideoDirty=false;
 }
 start.addEventListener('click',async()=>{
   const display=mode.value==='interface';
   if(active||pending||!available()||(!display&&!canvasModel))return;
   let stream, cleanupCrop;
   try{
     const resolution=Number(settings[0].value),fps=Number(settings[1].value),duration=Number(settings[2].value),quality=settings[3].value;
     let render,canvas;
     const s={display,resolution,chunks:[],bytes:0,stopping:false,message:''};
     if(display){
       pending=true;refresh();status.textContent='Choisis l’onglet MosaMagic pour capturer uniquement le viewport…';
       stream=await navigator.mediaDevices.getDisplayMedia({
         video:{frameRate:{ideal:fps},displaySurface:'browser'},audio:false,
         preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude'
       });
     }else{
       render=document.createElement('canvas');canvas=document.createElement('canvas');
       drawCanvas(render,false,true,resolution);
       canvas.width=Math.max(2,Math.round(render.width/2)*2);canvas.height=Math.max(2,Math.round(render.height/2)*2);
       Object.assign(s,{render,canvas});paint(s);stream=canvas.captureStream(fps);
     }
     s.stream=stream;s.started=Date.now();
     const track=stream.getVideoTracks()[0];
     if(!track||track.readyState==='ended')throw new Error('Capture terminée.');
     const dimensions=track.getSettings?track.getSettings():{};
     // Diagnostic Safari : mesurer la capture et le viewport sans recadrage.
     const safariMac=display && /Macintosh/.test(navigator.userAgent) && /Safari\//.test(navigator.userAgent) && !/Chrome\/|Chromium\/|Edg\/|OPR\//.test(navigator.userAgent);
     function logSafariViewport(reason){
       if(!safariMac)return;
       const d=track.getSettings?track.getSettings():{},v=window.visualViewport;
       console.info('[MosaMagic Safari] Viewport', JSON.stringify({reason,
         capture:{width:d.width,height:d.height,displaySurface:d.displaySurface,frameRate:d.frameRate},
         viewport:{width:innerWidth,height:innerHeight},
         window:{width:outerWidth,height:outerHeight,x:screenX,y:screenY},
         visualViewport:v?{width:v.width,height:v.height,scale:v.scale,offsetLeft:v.offsetLeft,offsetTop:v.offsetTop}:null,
         devicePixelRatio:devicePixelRatio,
         screen:{width:screen.width,height:screen.height,availWidth:screen.availWidth,availHeight:screen.availHeight}
       }));
     }
     logSafariViewport('début');
     // Safari : recadrage expérimental de la fenêtre MosaMagic.
     let cropped=false;
     if(safariMac && dimensions.displaySurface==='window' && supported){
       const source=stream, video=document.createElement('video');
       let output, cropTimer;
       cleanupCrop=()=>{clearInterval(cropTimer);video.pause();video.srcObject=null;output?.getTracks().forEach(t=>t.stop());};
       try{
         video.muted=true;video.playsInline=true;video.srcObject=source;
         let timeout;
         try{await Promise.race([video.play(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Flux vidéo indisponible')),5000);})]);}finally{clearTimeout(timeout);}
         const geometry=()=>{
           const w=video.videoWidth,h=video.videoHeight,scale=w/window.innerWidth;
           const ch=Math.round(window.innerHeight*scale),y=h-ch;
           if(!w||!h||!Number.isFinite(scale)||ch<2||y<0||y>Math.max(300*scale,h*.4))throw new Error('Géométrie de capture incompatible');
           return {w,h:ch,y};
         };
         const g=geometry(),c=document.createElement('canvas');
         c.width=Math.max(2,Math.ceil(g.w/2)*2);c.height=Math.max(2,Math.ceil(g.h/2)*2);
         const ctx=c.getContext('2d');
         const draw=()=>{
           const r=geometry(),scale=(r.w===g.w&&r.h===g.h)?1:Math.min(c.width/r.w,c.height/r.h),w=Math.round(r.w*scale),h=Math.round(r.h*scale);
           ctx.imageSmoothingEnabled=scale!==1;
           ctx.imageSmoothingQuality='high';
           ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
           ctx.drawImage(video,0,r.y,r.w,r.h,Math.floor((c.width-w)/2),Math.floor((c.height-h)/2),w,h);
         };
         draw();output=c.captureStream(fps);
         if(!output.getVideoTracks().length||track.readyState==='ended')throw new Error('Flux recadré indisponible');
         stream=output;canvas=c;cropped=true;
         const release=cleanupCrop;
         cleanupCrop=()=>{release();source.getTracks().forEach(t=>t.stop());};
         s.cleanupCrop=cleanupCrop;
         cropTimer=setInterval(()=>{try{draw();}catch(e){if(active===s)requestStop('Recadrage interrompu.');}},1000/fps);
         console.info('[MosaMagic Safari] Recadrage',{sourceWidth:g.w,sourceHeight:video.videoHeight,cropY:g.y,width:c.width,height:c.height});
       }catch(e){cleanupCrop();cleanupCrop=null;stream=source;console.warn('[MosaMagic Safari] Recadrage indisponible',e);}
     }
     s.stream=stream;s.started=Date.now();

     const captureWarning=cropped?' — Viewport recadré (Safari).':display&&dimensions.displaySurface!=='browser'
       ? (dimensions.displaySurface?' — Les barres du navigateur ou le bureau peuvent être visibles.':' — Capture du viewport non confirmée.') : '';
     const macChrome=display && /Macintosh/.test(navigator.userAgent) && /Chrome\//.test(navigator.userAgent) && !/Edg\/|OPR\//.test(navigator.userAgent);
     const types=macChrome
       ? ['video/webm;codecs=vp8','video/webm;codecs=vp9','video/webm','video/mp4']
       : ['video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
     const mime=types.find(t=>typeof MediaRecorder.isTypeSupported==='function'&&MediaRecorder.isTypeSupported(t));
     // Débit cible proportionnel au nombre de pixels et à la fréquence effective.
     const qualityMbps=({standard:8,high:16,max:32})[quality]||16;
     const effectiveFps=canvas?fps:(dimensions.frameRate||fps);
     const pixels=(canvas?.width||dimensions.width||1920)*(canvas?.height||dimensions.height||1080);
     const options={videoBitsPerSecond:Math.round(Math.min(80000000,Math.max(1500000,qualityMbps*1000000*pixels/(1920*1080)*effectiveFps/30)))};
     if(mime)options.mimeType=mime;
     const recorder=new MediaRecorder(stream,options);s.recorder=recorder;
     console.info('[MosaMagic vidéo] Capture', {quality, targetBitrate:options.videoBitsPerSecond, outputWidth:canvas?.width||dimensions.width, outputHeight:canvas?.height||dimensions.height, macChrome, requestedMime:mime, actualMime:recorder.mimeType, width:dimensions.width, height:dimensions.height, frameRate:dimensions.frameRate, displaySurface:dimensions.displaySurface, bitrate:recorder.videoBitsPerSecond});
     recorder.ondataavailable=e=>{if(e.data.size){s.chunks.push(e.data);s.bytes+=e.data.size;if(s.bytes>=128*1024*1024&&active===s)requestStop('Limite mémoire atteinte.');}};
     recorder.onerror=e=>{if(display)console.error('[MosaMagic vidéo] Encodage',e.error||e);s.failed=true;requestStop('Erreur d’encodage.');};
     recorder.onstop=()=>{
       const finalSettings=display&&track.getSettings?track.getSettings():null;
       logSafariViewport('fin');
       finish(s);
       const type=recorder.mimeType||s.chunks[0]?.type||mime||'';
       if(display)console.info('[MosaMagic vidéo] Finalisation',{mime:type, durationSeconds:(Date.now()-s.started)/1000, bytes:s.bytes, chunks:s.chunks.length, failed:!!s.failed, finalSettings});
       if(!s.failed&&s.bytes&&/video\/(mp4|webm)/i.test(type)){
         const ext=/mp4/i.test(type)?'mp4':'webm';file=new File(s.chunks,(s.display?'MosaMagic-interface.':'MosaMagic.')+ext,{type:'video/'+ext});
         status.textContent=(s.message?s.message+' ':'')+'Vidéo '+ext.toUpperCase()+' prête ('+(file.size/1048576).toFixed(1)+' Mo).';
       }else status.textContent='Aucune vidéo exploitable.';
       s.chunks.length=0;refresh();
     };
     recorder.start(1000);active=s;pending=false;file=null;
     track.addEventListener('ended',()=>{if(active===s)requestStop('Capture terminée.');});refresh();
     status.textContent='Enregistrement : 0 s'+captureWarning;
     let lastSafariGeometry='';
     s.tick=setInterval(()=>{
       if(s.stopping)return;
       try{
         if(safariMac){
           const d=track.getSettings?track.getSettings():{};
           const geometry=[innerWidth,innerHeight,outerWidth,outerHeight,devicePixelRatio,d.width,d.height].join(':');
           if(geometry!==lastSafariGeometry){lastSafariGeometry=geometry;logSafariViewport('dimensions');}
         }
         if(!display&&mosaicVideoDirty)paint(s);
         // Une image identique maintient la durée des séquences immobiles.
         else if(!display){const ctx=canvas.getContext('2d');ctx.drawImage(render,(canvas.width-Math.min(canvas.width/render.width,canvas.height/render.height)*render.width)/2,(canvas.height-Math.min(canvas.width/render.width,canvas.height/render.height)*render.height)/2,Math.min(canvas.width/render.width,canvas.height/render.height)*render.width,Math.min(canvas.width/render.width,canvas.height/render.height)*render.height);}
         const elapsed=Math.floor((Date.now()-s.started)/1000);if(elapsed!==s.elapsed){s.elapsed=elapsed;status.textContent='Enregistrement : '+elapsed+' s'+captureWarning;}
       }catch(e){requestStop('Rendu vidéo interrompu.');}
     },display?250:1000/fps);
     if(duration)s.limit=setTimeout(()=>requestStop(),duration*1000);
   }catch(e){cleanupCrop?.();if(stream)stream.getTracks().forEach(t=>t.stop());active=null;pending=false;refresh();status.textContent=e.name==='NotAllowedError'||e.name==='AbortError'?'Capture annulée ou non autorisée.':'Enregistrement indisponible : '+(e.message||'erreur');}
 });
 stop.addEventListener('click',()=>requestStop());
 download.addEventListener('click',()=>{if(!file)return;const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);});
 share.addEventListener('click',async()=>{if(!canShare())return;try{await navigator.share({files:[file]});}catch(e){if(e.name!=='AbortError')status.textContent='Partage indisponible. Utilise Télécharger.';}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active&&!active.display)requestStop('Enregistrement arrêté en arrière-plan.');});
 refresh();if(!supported)status.textContent='Capture vidéo non prise en charge par ce navigateur.';
}

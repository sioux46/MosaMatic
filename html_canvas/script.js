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
    colors.forEach((color, i) => $('#color' + (i + 1)).val(color));
    updateNuances();
    syncPaletteSelect();
}

let manualMode = false;
let selectedPiece = { w: 1, h: 1, class: 'c1' };
let frameColor = "#444444";
let backColor = "#444444";
let borderColor = "#444444";
let frameSize = "6px";
let borderSize = "4px";
let paddingSize = "4px";
let timer = null;
let min = 100;
let max = 5000;
let tapTimer = null;
let tapDelay = 300; // délai max entre deux taps
let formVisible = true;
const colGauche = 'col-md-6 col-sm-6'; // 'col-lg-6 col-md-7 col-sm-8'; // form
const colDroite = 'col-md-6 col-sm-6'; // 'col-lg-6 col-md-5 col-sm-4'; // mosaic
let mosaPixUnit = 0.002;
let $frameSize = $("#frameSize");
let $frameSize2 = $("#frameSize2");
let flagSubmit = true;
const SIDE_UNITS = 100;
const MIN_VISIBLE_UNITS = 4;
let mosaic;
let jqMosaic;
let gridLine = 2.5;//2.5;
let gridGap = 4;//4;
let boxRgba = 'rgba(150,150,150,1)';
let boxColor = "#aaaaaa";
let animPhase = 1;
let animFlage = true;
// vidéo

// Les coordonnées sont exprimées en cellules, indépendamment du zoom.
let lockedPieces = [];
let renderedLocks = new Map();

function refreshLockMarkers() {
    if (canvasEnabled()) { refreshCanvasLocks(); queueCanvas(); return; }
    $('#lockMarkers').remove();
    $('#lockCount').text(lockedPieces.length + ' pièce(s) verrouillée(s)');
    $('#lockControls').toggle($('#locking').prop('checked') || lockedPieces.length > 0);
    const container = document.getElementById('mosaicContainer');
    const tiles = document.querySelectorAll('#mosaic .tile');
    if (!tiles.length || !lockedPieces.length) return;
    const layer = document.createElement('div');
    layer.id = 'lockMarkers';
    layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;';
    container.appendChild(layer);
    const origin = layer.getBoundingClientRect();
    const bounds = new Map();
    for (const tile of tiles) {
        if (tile.dataset.locked !== 'true') continue;
        const r = tile.getBoundingClientRect(), id = tile.dataset.pieceId;
        const b = bounds.get(id);
        bounds.set(id, b ? [Math.min(b[0],r.left),Math.min(b[1],r.top),Math.max(b[2],r.right),Math.max(b[3],r.bottom)] : [r.left,r.top,r.right,r.bottom]);
    }
    for (const b of bounds.values()) {
        const marker = document.createElement('div');
        marker.style.cssText = `position:absolute;left:${b[0]-origin.left}px;top:${b[1]-origin.top}px;width:${b[2]-b[0]}px;height:${b[3]-b[1]}px;box-shadow:inset 0 0 0 2px #f5c542;display:flex;align-items:center;justify-content:center;overflow:hidden;color:white;text-shadow:0 1px 3px black;font-size:12px;`;
        marker.textContent = '🔒';
        layer.appendChild(marker);
    }
}

function togglePieceLock(event) {
    if (canvasEnabled()) { toggleCanvasLock(event); return; }
    const tiles = Array.from(document.querySelectorAll('#mosaic .tile'));
    const tile = tiles.find(t => {
        const r = t.getBoundingClientRect();
        return getComputedStyle(t).visibility !== 'hidden' && event.clientX >= r.left && event.clientX < r.right && event.clientY >= r.top && event.clientY < r.bottom;
    });
    if (!tile || tile.classList.contains('c0')) return;
    const id = tile.dataset.pieceId;
    const group = tiles.filter(t => t.dataset.pieceId === id);
    if (tile.dataset.locked === 'true') {
        const lock = renderedLocks.get(Number(id));
        lockedPieces = lockedPieces.filter(p => p !== lock);
        renderedLocks.delete(Number(id));
        group.forEach(t => delete t.dataset.locked);
        updateNuances();
    } else {
        const L = Number(getComputedStyle(document.documentElement).getPropertyValue('--cols'));
        const indices = group.map(t => tiles.indexOf(t));
        const xs = indices.map(i => i % L), ys = indices.map(i => Math.floor(i / L));
        const x = Math.min(...xs), y = Math.min(...ys);
        const lock = {x,y,w:Math.max(...xs)-x+1,h:Math.max(...ys)-y+1,type:tile.classList[1],shade:Number(tile.dataset.nuance),color:tile.style.backgroundColor};
        lockedPieces.push(lock);
        renderedLocks.set(Number(id), lock);
        group.forEach(t => t.dataset.locked = 'true');
    }
    refreshLockMarkers();
}

function unlockAllPieces() {
    if (canvasEnabled()) { lockedPieces=[]; renderedLocks.clear(); refreshCanvasLocks(); queueCanvas(); return; }
    lockedPieces = [];
    renderedLocks.clear();
    document.querySelectorAll('#mosaic .tile[data-locked]').forEach(t => delete t.dataset.locked);
    updateNuances();
    refreshLockMarkers();
}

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
    const fidelity=Number($('#photoFidelity').val())/100;
    const candidates=pieces.filter(p=>p.weight>0 && canPlace(grid,y,x,p.h,p.w,H,L));
    const scores=candidates.map(p=>p.weight*(1+0.8*(p.w*p.h-1))*Math.exp(-fidelity*photoRegion(x,y,p.w,p.h,L).error/350));
    let draw=Math.random()*scores.reduce((a,b)=>a+b,0);
    for(let i=0;i<scores.length;i++){draw-=scores[i];if(draw<0)return candidates[i];}
    return candidates[candidates.length-1] || null;
}
function refreshPhotoControls(){
    $('#photoControls').toggle($('#photoMode').prop('checked'));
    $('#photoValue').text($('#photoFidelity').val()+' %');
    $('#photoStatus').text(photoImage?'Image locale chargée':'Choisis une photographie.');
}
function fitPhoto(){
    if(!photoImage)return;
    const ratio=photoImage.naturalWidth/photoImage.naturalHeight;
    const n=Math.max(30,Math.min(dimensionLimit(),Number($('#width').val())||30));
    const w=Math.max(2,Math.round(ratio>=1?n:n*ratio)), h=Math.max(2,Math.round(ratio>=1?n/ratio:n));
    $('#square').prop('checked',w===h && !proportionsEnabled());
    proportionRatio=w/h; setDimensions(w,h); scheduleUpdate();
}

function generateMosaicGrid() {

    let H = parseInt($('#height').val());
    let L = parseInt($('#width').val());

    let colors = {
        c1: $('#color1').val(), c2: $('#color2').val(),
        c3: $('#color3').val(), c4: $('#color4').val()
    };

    let pieces = [
        { w: 1, h: 1, class: 'c1' },
        { w: 2, h: 2, class: 'c2' },
        { w: 2, h: 1, class: 'c3' },
        { w: 1, h: 2, class: 'c4' },
    ];

    if (!Number.isInteger(H) || !Number.isInteger(L) || H<2 || L<2 || H>dimensionLimit() || L>dimensionLimit()) return;
    const photographic = photoActive();
    if (photographic) photoCells = photoSample(L,H);
    const photoMeans = new Map();
    const weighting = $('#weighting').prop('checked');
    if (weighting || photographic) {
        pieces.forEach((p, i) => {
            p.weight = $('#tilec' + (i + 1)).prop('checked')
                ? (weighting ? Number($('#weight' + (i + 1)).val()) : 25) : 0;
        });
    }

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
    renderGrid(grid, H, L, colors, pieceGrid, photoMeans);
}

function renderGrid(grid, H, L, colors, pieceGrid, photoMeans = new Map(), reuse = false) {
    if (!reuse) {
        const pieces = new Map();
        for (let y=0;y<H;y++) for(let x=0;x<L;x++) {
            const id=pieceGrid[y][x], lock=renderedLocks.get(id);
            if (!pieces.has(id)) pieces.set(id,{id,x,y,w:1,h:1,type:grid[y][x],shade:lock?lock.shade:Math.random()*2-1,photo:photoMeans.get(id)});
            const p=pieces.get(id); p.w=Math.max(p.w,x-p.x+1); p.h=Math.max(p.h,y-p.y+1);
        }
        canvasModel={grid,H,L,colors,pieceGrid,photoMeans,pieces};
    }
    if (canvasEnabled()) { mountCanvas(); return; }
    colors = Object.fromEntries(currentPaletteColors().map((c,i)=>["c"+(i+1),c]));
    let html = `<div id="mosaicGridOverlay"></div>
                <div id="mosaic" style="grid-template-columns: repeat(${L}, 1fr);">`;
    const shades = new Map();
    grid.flat().forEach((type, i) => {
        const id = pieceGrid[Math.floor(i / L)][i % L];
        const lock = renderedLocks.get(id);
        if (!shades.has(id)) shades.set(id, canvasModel.pieces.get(id).shade);
        html += `<div class="tile ${type}" data-piece-id="${id}" ${lock ? 'data-locked="true"' : ''} ${photoMeans.has(id) ? `data-photo-color="${photoMeans.get(id)}"` : ''} data-nuance="${shades.get(id)}" style="background-color:${colors[type] || "transparent"}; ${type === "c0" ? "visibility:hidden;" : ""} aspect-ratio: 1;"></div>`;
    });
    html += '</div>';

    document.documentElement.style.setProperty('--rows', H);
    document.documentElement.style.setProperty('--cols', L);
    $('#mosaicContainer').html(html);

    //++++++++++++++++++++++++++++
    mosaic = $("#mosaic")[0];
    jqMosaic = $("#mosaic");

    $(".tile").click(function () {
        if (!manualMode) return;
        let idx = $(".tile").index(this);
        let row = Math.floor(idx / L);
        let col = idx % L;
        placeManualPiece(row, col);
    });

    updateNuances();
    updateTileBorders();

    // tiles visibility
    if ( $("#tilec1")[0].checked )  $(".tile.c1").css("visibility", "visible");
    else $(".tile.c1").css("visibility", "hidden");
    if ( $("#tilec2")[0].checked )  $(".tile.c2").css("visibility", "visible");
    else $(".tile.c2").css("visibility", "hidden");
    if ( $("#tilec3")[0].checked )  $(".tile.c3").css("visibility", "visible");
    else $(".tile.c3").css("visibility", "hidden");
    if ( $("#tilec4")[0].checked )  $(".tile.c4").css("visibility", "visible");
    else $(".tile.c4").css("visibility", "hidden");

    for (const tile of document.querySelectorAll('#mosaic .tile[data-locked]')) {
        tile.style.backgroundColor = renderedLocks.get(Number(tile.dataset.pieceId)).color;
        tile.style.visibility = 'visible';
    }
    if (photoActive()) updateTileBorders();
    // Applique le cadre si nécessaire
    let bord = $("#mosaic").css("border-width");
    $("#mosaic, #mosaicGridOverlay").css("border", bord + " solid " + $("#frameColor").val());
    $("#mosaicGridOverlay").css("border-color", "rgba(0,0,0,0)");

    let mosaAngle = mosaPix($("#frameAngle").val()) + "px";
    $("#mosaic").css("border-radius", mosaAngle);
    let frameSize = mosaPix($("#frameSize").val()) + "px";
    $("#mosaic, #mosaicGridOverlay").css("border-width", frameSize);
    let paddingSize = mosaPix($("#paddingSize").val()) + "px";
    $("#mosaic, #mosaicGridOverlay").css("padding", paddingSize);

    let back = $("#back").get(0).checked;
    if ( back) $("#mosaic").css("background-color", $("#backColor").val());
    else $("#mosaic").css("background-color", "#fff");

    let rogner = $("#rogner").get(0).checked;
    if ( rogner )
          $("#mosaic, #mosaicGridOverlay").css("overflow", "clip");
    else  $("#mosaic, #mosaicGridOverlay").css("overflow", "visible");

    $('#mosaicGridOverlay').toggle($('#box').prop('checked'));

    document.documentElement.style.setProperty('--grid-line', calTilePx(gridLine) + "px");
    document.documentElement.style.setProperty('--grid-gap', calTilePx(gridGap) + "px");
    boxRgba = hexToRgb($("#boxColor").val());
    document.documentElement.style.setProperty('--box-rgba', boxRgba);
    document.documentElement.style.setProperty('--grid-offset-x', -calTilePx(1) + "px"); // '-1px');
    document.documentElement.style.setProperty('--grid-offset-y', -calTilePx(1) + "px"); // '-1px');
    refreshLockMarkers();
}
////////////////////////////////// E N D renderGrid

function updateTileBorders() {
    if (canvasEnabled()) { queueCanvas(); return; }
    if (!document.querySelector("#mosaic .tile")) return;
    const rootStyle = getComputedStyle(document.documentElement);
    const L = parseInt(rootStyle.getPropertyValue('--cols'), 10);
    const H = parseInt(rootStyle.getPropertyValue('--rows'), 10);
    let borderColor = $("#borderColor").val();
    let borderPix = mosaPix2();
    let radius = mosaPix($("#angle").val()) + "px";
    const fusion = $("#fusion").prop("checked");
    const tiles = document.querySelectorAll("#mosaic .tile");
    const getKey = tile => fusion ? (photoActive() ? tile.style.backgroundColor : tile.classList[1]) : tile.dataset.pieceId;

    //////           start $(".tile").each  /////////////////////
    $(".tile").each(function (index) {
      let tile = this;
      let row = Math.floor(index / L);
      let col = index % L;
      let cls = getKey(tile);

      let borders = {};

      // Vérifie chaque direction (haut, droite, bas, gauche)
      borders.top = row === 0 || getKey(tiles[index - L]) !== cls;
      borders.right = col === L - 1 || getKey(tiles[index + 1]) !== cls;
      borders.bottom = row === H - 1 || getKey(tiles[index + L]) !== cls;
      borders.left = col === 0 || getKey(tiles[index - 1]) !== cls;

      // Remember border width
      $(tile).attr("data-border-top", borders.top);
      $(tile).attr("data-border-right", borders.right);
      $(tile).attr("data-border-bottom", borders.bottom);
      $(tile).attr("data-border-left", borders.left);

      // Applique les bordures si nécessaires
      tile.style.borderTop = borders.top ? borderPix + " solid " + borderColor : "none";
      tile.style.borderRight = borders.right ?  borderPix + " solid " + borderColor : "none";
      tile.style.borderBottom = borders.bottom ?  borderPix + " solid " + borderColor : "none";
      tile.style.borderLeft = borders.left ?  borderPix + " solid " + borderColor : "none";

      // Coins arrondis
      tile.style.borderTopLeftRadius = borders.top && borders.left ? radius : "0";
      tile.style.borderTopRightRadius = borders.top && borders.right ? radius : "0";
      tile.style.borderBottomLeftRadius = borders.bottom && borders.left ? radius : "0";
      tile.style.borderBottomRightRadius = borders.bottom && borders.right ? radius : "0";

    }); ///////////////////////////    end $(".tile").each  //////////////////////////////////


}

function setupManualSelector() {
    let html = `
    <div id="manualPieceSelector">
        <button style="background:${$('#color1').val()}" onclick="setManualPiece(1,1,'c1')"></button>
        <button style="background:${$('#color2').val()}" onclick="setManualPiece(2,2,'c2')"></button>
        <button style="background:${$('#color3').val()}" onclick="setManualPiece(1,2,'c3')"></button>
        <button style="background:${$('#color4').val()}" onclick="setManualPiece(2,1,'c4')"></button>
    </div>`;
    $('#mosaicContainer').before(html);
}

function setManualPiece(w, h, cls) {
    selectedPiece = { w, h, class: cls };
}

function placeManualPiece(i, j) {
    let grid = $("#mosaic")[0].children;
    let L = parseInt($('#width').val());
    for (let r = 0; r < selectedPiece.h; r++) {
        for (let c = 0; c < selectedPiece.w; c++) {
            let idx = (i + r) * L + (j + c);
            if (grid[idx]) {
                grid[idx].style.backgroundColor = $('#' + selectedPiece.class).val();
                grid[idx].className = `tile ${selectedPiece.class}`;
            }
        }
    }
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

function changeRadius(val) {
    if (canvasEnabled()) {
        queueCanvas();
        return;
    }
    const radius = mosaPix(val) + "px";

    document.querySelectorAll("#mosaic .tile").forEach(t => {

        const top    = t.dataset.borderTop === "true";
        const right  = t.dataset.borderRight === "true";
        const bottom = t.dataset.borderBottom === "true";
        const left   = t.dataset.borderLeft === "true";

        t.style.borderTopLeftRadius =
            top && left ? radius : "0px";
        t.style.borderTopRightRadius =
            top && right ? radius : "0px";
        t.style.borderBottomLeftRadius =
            bottom && left ? radius : "0px";
        t.style.borderBottomRightRadius =
            bottom && right ? radius : "0px";
    });
}

// Une variation stable par pièce, du noir vers le blanc.
function nuanceColor(hex, variation, intensity) {
  const n = parseInt(hex.slice(1), 16);
  const amount = Math.min(1, Math.abs(variation) * intensity / 100);
  const target = variation < 0 ? 0 : 255;
  const channels = [n >> 16 & 255, n >> 8 & 255, n & 255];
  return `rgb(${channels.map(c => Math.round(c + (target - c) * amount)).join(',')})`;
}

function changeColor(color, val) {
    if (canvasEnabled()) { queueCanvas(); return; }
  const intensity = $('#nuances').prop('checked') ? Number($('#nuanceIntensity').val()) : 0;
  document.querySelectorAll('#mosaic .tile.' + color).forEach(tile => {
    if (tile.dataset.locked === "true") return;
    let base=val;
    if(photoActive() && tile.dataset.photoColor){
        const mode=$('#photoColors').val();
        const palette=mode==='extracted'?photoPalette:currentPaletteColors();
        base=mode==='free'||!palette.length?tile.dataset.photoColor:photoHex(photoNearest(photoRGB(tile.dataset.photoColor),palette.map(photoRGB)));
    }
    tile.style.backgroundColor = nuanceColor(base, Number(tile.dataset.nuance || 0), intensity);
  });
}

function updateNuances() {
  $('#nuanceIntensity').prop('disabled', !$('#nuances').prop('checked'));
  $('#nuanceValue').text($('#nuanceIntensity').val() + ' %');
  for (let i = 1; i <= 4; i++) changeColor('c' + i, $('#color' + i).val());
  if(photoActive() && $('#fusion').prop('checked')) updateTileBorders();
}

//////                    convert rgb <--> hexa
function rgbToHex(rgb) {
  // extrait les nombres de la chaîne "rgb(r, g, b)"
  const [r, g, b] = rgb.match(/\d+/g).map(Number);
  // convertit chaque composante en hex et pad avec un 0 si nécessaire
  const toHex = (n) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
// Exemple
// console.log(rgbToHex('rgb(12, 34, 56)')); // → #0c2238
function hexToRgb(hex) {
  // enlève le # si présent
  hex = hex.replace(/^#/, '');

  // gestion du format court #rgb
  if (hex.length === 3) {
    hex = hex.split('').map(c => c + c).join('');
  }
  const bigint = parseInt(hex, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;

  return `rgb(${r}, ${g}, ${b})`;
}
// Exemples
// console.log(hexToRgb("#0c2238")); // → rgb(12, 34, 56)
// console.log(hexToRgb("#fff"));    // → rgb(255, 255, 255)

function hexToRgba(hex, defaultAlpha = 1) {
  hex = hex.replace(/^#/, '');

  // formats courts (#rgb, #rgba)
  if (hex.length === 3 || hex.length === 4) {
    hex = hex
      .split('')
      .map(c => c + c)
      .join('');
  }

  let r, g, b, a = defaultAlpha;

  if (hex.length === 6) {
    // #rrggbb
    const bigint = parseInt(hex, 16);
    r = (bigint >> 16) & 255;
    g = (bigint >> 8) & 255;
    b = bigint & 255;
  } else if (hex.length === 8) {
    // #rrggbbaa
    const bigint = parseInt(hex, 16);
    r = (bigint >> 24) & 255;
    g = (bigint >> 16) & 255;
    b = (bigint >> 8) & 255;
    a = (bigint & 255) / 255;
  } else {
    throw new Error("Format hex invalide");
  }

  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
// exemples:
// hexToRgba("#f00");        // rgba(255, 0, 0, 1)
// hexToRgba("#f008");      // rgba(255, 0, 0, 0.53)
// hexToRgba("#ff000080");  // rgba(255, 0, 0, 0.5)
// hexToRgba("#00ff00", 0.3); // rgba(0, 255, 0, 0.3)

////// Animation
function animagic() {
  let value = parseFloat($("#anim2").val());       // valeur brute du slider
  let t = (value - min) / (max - min);         // normalisation 0 → 1
  let time = min * Math.pow(max / min, t);      // progression géométrique

  timer = setInterval(function() {
    $("#submit").trigger("click"); // génère la nouvelle mosaïque

    if ( animPhase == 5 ) animPhase = 1;
    let phase = animPhase;
    if ( !animFlage ) animPhase++;
    animFlage = !animFlage;
    let tileTipe = "#tilec" + phase;
    if (!lockedPieces.length && !photoActive()) $(tileTipe).trigger("click"); // préserver les pièces verrouillées
  }, time);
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
let rafId = null;
function scheduleUpdate() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    generateMosaicGrid();  // updateTileBorder();
    rafId = null;
  });
}


/////////////////////////////////  setBorderSize
function setBorderSize() {
    if (!mosaic) return; if (canvasEnabled()) { queueCanvas(); return; }


  const slider = document.getElementById("borderSize2");
  const sliderValue = parseInt(slider.value, 10);
  //const mosaicRect = mosaic.getBoundingClientRect();
  const mosaicRect = getContentBox(mosaic);
  const rows = parseInt(
    getComputedStyle(document.documentElement).getPropertyValue('--rows'), 10);
  const cols = parseInt(
    getComputedStyle(document.documentElement).getPropertyValue('--cols'), 10);

  // taille réelle d’un tile
  const tileSize = Math.min(
    mosaicRect.width / cols,
    mosaicRect.height / rows
  );


   //bordure maximale autorisée (reste visible au centre)
   const borderMaxPx = tileSize * 0.45; // 0.45

   // slider = pourcentage du maximum
   const borderPx = (sliderValue / 100) * borderMaxPx + "px";

  document.querySelectorAll(".tile").forEach(t => {
    if (t.dataset.borderTop === "true")    t.style.borderTopWidth    = borderPx;
    if (t.dataset.borderRight === "true")  t.style.borderRightWidth  = borderPx;
    if (t.dataset.borderBottom === "true") t.style.borderBottomWidth = borderPx;
    if (t.dataset.borderLeft === "true")   t.style.borderLeftWidth   = borderPx;
  });
}
/////////////////////////////////////////////////////////////

/////// carrelage on off (box)
/*function boxOn() {
  $(".tile").css({"box-shadow": "0 0 0 0.3px currentColor", "tansform": "translate(-0.3px, -0.3px)"});
}
function boxOff() {
  $(".tile").css({"box-shadow": "0 0 0 0", "tansform": "none"});
}*/

////// for redraw only
function mosaPix2() {
  const slider = document.getElementById("borderSize2");
  const sliderValue = parseInt(slider.value, 10);
  //const mosaicRect = mosaic.getBoundingClientRect();
  const mosaicRect = getContentBox(mosaic);
  const rows = parseInt(
    getComputedStyle(document.documentElement).getPropertyValue('--rows'), 10);
  const cols = parseInt(
    getComputedStyle(document.documentElement).getPropertyValue('--cols'), 10);

  ///// taille réelle d’un tile
  const tileSize = Math.min(
    mosaicRect.width / cols,
    mosaicRect.height / rows
  );

  // bordure maximale autorisée (reste visible au centre)
  const borderMaxPx = tileSize * 0.45;

  // slider = pourcentage du maximum
  const borderPx = (sliderValue / 100) * borderMaxPx;

  return borderPx + 'px';
}

//////
function saveForm(name) {
  const data = {};

  document.querySelectorAll('#mosaicForm input').forEach(input => {
    if (input.type === 'file') return;
    if (input.type === 'checkbox') {
      data[input.id] = input.checked;
    } else {
      data[input.id] = input.value;
    }
  });

  data.proportionRatio = proportionRatio;
  data.photoColors = $('#photoColors').val();
  data.lockedPieces = lockedPieces;
  data.paletteSelect = $("#paletteSelect").val();
  localStorage.setItem('mosaic_' + name, JSON.stringify(data));
  if ( name != "_auto" ) alert(name + '" enregistrée');
}

//////
function loadForm(name) {
  const saved = localStorage.getItem('mosaic_' + name);
  if (!saved) {
    alert('Pas de sauvegarde');
    return;
  }
  //refreshSaveSelect();
  const data = JSON.parse(saved);
  $("#canvasMode").prop("checked",data.canvasMode ?? true);
  $("#proportions,#square").prop("checked",false);
  syncDimensionLimit();
  ++photoRequest; photoImage=null; photoPalette=[];
  $('#photoFile').val(''); $('#photoPreview').hide().removeAttr('src');
  $('#photoMode').prop('checked',false); data.photoMode=false;
  $('#photoColors').val(data.photoColors || 'free'); refreshPhotoControls();
  lockedPieces = Array.isArray(data.lockedPieces) ? data.lockedPieces : [];
  $("#locking").prop("checked", data.locking ?? false);
  $("#fusion").prop("checked", data.fusion ?? true);
  $("#nuances").prop("checked", data.nuances ?? false);
  $("#nuanceIntensity").val(data.nuanceIntensity ?? 25);

  $('#weighting').prop('checked', data.weighting ?? false);
  for (let i = 1; i <= 4; i++) {
    $('#weight' + i).val(data['weight' + i] ?? 25);
  }
  updateWeightControls();

  Object.keys(data).forEach(id => {
    if (/^(width|height)2?$/.test(id) || ["square","proportions","canvasMode"].includes(id)) return;
    if (id === "paletteSelect") return; // Les couleurs sauvegardées font foi.
    const input = document.getElementById(id);
    if (!input || input.type === "file") return;

    if (input.type === 'checkbox') input.checked = data[id];
    else input.value = /^(width|height)2?$/.test(id) ? Math.min(dimensionLimit(), Math.max(2, Number(data[id]) || 2)) : data[id];

    // Forcer la mise à jour des éventuels listeners
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  });

  const w = Number(data.width ?? data.width2) || 5, h = Number(data.height ?? data.height2) || 5;
  $("#proportions").prop("checked",data.proportions === true);
  $("#square").prop("checked",data.proportions !== true && (data.square ?? true));
  proportionRatio = validRatio(Number(data.proportionRatio)) ? Number(data.proportionRatio) : w/h;
  if(proportionsEnabled() && (w>dimensionLimit()||h>dimensionLimit())) {
    setDimensions(...proportionalDimensions(proportionRatio>=1?"width":"height",dimensionLimit(),dimensionLimit(),proportionRatio));
  } else setDimensions(w,h);
  syncDimensionLimit();
  syncPaletteSelect();
  boxRgba = hexToRgba($("#boxColor").val(),1);
  document.documentElement.style.setProperty('--box-rgba', boxRgba);

  if ( $("#anim")[0].checked ) animagic($("#anim2").val());
  $("#submit").trigger("click");
  //alert(name + '" chargée');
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
function refreshSaveSelect() {
  const select = document.getElementById('loadSelect');
  select.innerHTML = '<option value="">Charger…</option>';

  getSaveList().forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });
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
  const select = document.getElementById('deleteSelect');
  select.innerHTML = '<option value="">Supprimer…</option>';

  getSaveList().forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });
}

// synchro
function refreshAllMenus() {
  refreshSaveSelect();
  refreshDeleteSelect();
  //toggleDeleteMenu();
}

function toggleDeleteMenu() {
  const select = document.getElementById('deleteSelect');
  select.disabled = getSaveList().length === 0;
}

function resizeMosaic() {
    const container = document.getElementById('mosaicContainer');

    // Force recalcul après rotation iOS
    container.style.width = '100%';
    container.style.maxWidth = '100%';

    // Si tu utilises un canvas
    const canvas = container.querySelector('canvas');
    if (canvas && !canvasEnabled()) {
        const rect = container.getBoundingClientRect();
        canvas.width  = rect.width;
        canvas.height = rect.width; // ou height si non carré
    }

    // relancer le rendu si nécessaire
    if (canvasEnabled()) queueCanvas();
    if (typeof drawMosaic === 'function') {
        drawMosaic();
    }
}

// iOS friendly
window.addEventListener('orientationchange', () => {
    setTimeout(resizeMosaic, 300);
});

window.addEventListener('resize', () => {
    setTimeout(resizeMosaic, 300);
});


//////////////////////////               video


  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const stream = typeof canvas.captureStream === "function" ? canvas.captureStream(30) : null; // 30 fps
  const recorder = stream && typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/webm") ? new MediaRecorder(stream, { mimeType: "video/webm" }) : null;

  let chunks = [];

  if (recorder) recorder.ondataavailable = e => chunks.push(e.data);

  if (recorder) recorder.onstop = () => {
    const blob = new Blob(chunks, { type: "video/webm" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "video.webm";
    a.click();
  };

let capturing = false;

function captureFrame() {
  if (capturing) return;
  capturing = true;

  html2canvas(mosaicContainer).then(snapshot => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(snapshot, 0, 0, canvas.width, canvas.height);
    capturing = false;
  });
}

  let interval;

  //*******  A remettre pour la video ************
  /*document.getElementById("start").onclick = () => {
    canvas.width = $("#mosaicContainer").width();
    canvas.height = $("#mosaicContainer").height();
    recorder.start();
    interval = setInterval(captureFrame, 1000 / 30);
  };
  document.getElementById("stop").onclick = () => {
    clearInterval(interval);
    recorder.stop();
  };*/

  function tileSizeOk() {
    if (canvasEnabled()) return true;
    const tile = document.querySelector(".tile");
    if (!tile) return true;
    const clientMinSize = Math.min( tile.clientWidth, tile.clientHeight );
    if ( clientMinSize < 1 ) return false;
    else return true;
  }

  ////// mosaic pix size unit
  function mosaPix(val) {
    if (!document.getElementById("mosaic")) return 0;
    const mosaic = $("#mosaic")[0];
    const mosaicRect = getContentBox(mosaic);
    if ( mosaicRect.height > mosaicRect.width ) return val * mosaPixUnit * mosaicRect.width;
    else return val * mosaPixUnit * mosaicRect.height;
  }

  ////// tile pix size unit
  function calTilePx(val) {
    if (!mosaic) return 0;
    const mosaicRect = getContentBox(mosaic);
    const tileSize = mosaicRect.height / $("#height").val();
    return tileSize / 150 * val;
  }

  ////// contenu sans margin ni padding
  function getContentBox(el) {
    const s = getComputedStyle(el);
    return {
      width: Math.max(
        0,
        el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
      ),
      height: Math.max(
        0,
        el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)
      )
    };
  }


  //***************************************** FIN FONCTIONS  **********

///////////////////////////////////////////////////////////////////                 //////
///////////////////////////////////////////////////////////////////  R  E  A  D  Y  //////
///////////////////////////////////////////////////////////////////                 //////
$(document).ready(function () {
  syncDimensionLimit();
  $('#canvasMode').on('change',function(){
    const resized=syncDimensionLimit();
    if (resized || (canvasModel && (canvasModel.H>dimensionLimit() || canvasModel.L>dimensionLimit()))) {scheduleUpdate();return;}
    if (!canvasModel) {scheduleUpdate();return;}
    const m=canvasModel;
    renderGrid(m.grid,m.H,m.L,m.colors,m.pieceGrid,m.photoMeans,true);
  });
  $(document).on('input change','#mosaicForm input, #mosaicForm select',function(){if(canvasEnabled())queueCanvas();});
  $('#photoMode').on('change',function(){refreshPhotoControls();scheduleUpdate();});
  $('#photoFidelity').on('input change',function(){refreshPhotoControls();if(photoActive())scheduleUpdate();});
  $('#photoColors').on('change',function(){if(photoActive())updateNuances();});
  $('#photoFit').on('click',fitPhoto);
  $('#photoFile').on('change',function(){
    const file=this.files[0]; if(!file)return;
    const request=++photoRequest, url=URL.createObjectURL(file), img=new Image();
    img.onload=()=>{URL.revokeObjectURL(url);if(request!==photoRequest)return;photoImage=img;photoPalette=extractPhotoPalette();
      const preview=document.createElement('canvas'); const scale=Math.min(1,160/Math.max(img.naturalWidth,img.naturalHeight));preview.width=Math.max(1,Math.round(img.naturalWidth*scale));preview.height=Math.max(1,Math.round(img.naturalHeight*scale));preview.getContext('2d').drawImage(img,0,0,preview.width,preview.height);$('#photoPreview').attr('src',preview.toDataURL()).show();refreshPhotoControls();if(photoActive())fitPhoto();};
    img.onerror=()=>{URL.revokeObjectURL(url);if(request===photoRequest)$('#photoStatus').text('Image illisible.');}; img.src=url;
  });
  refreshPhotoControls();
  $('#paletteSelect').on('change', function () {
    if (this.value !== 'custom' && mosaicPalettes[Number(this.value)]) {
      applyPaletteColors(mosaicPalettes[Number(this.value)]);
    }
  });
  $('#paletteRandom').on('click', function () {
    const current = $('#paletteSelect').val();
    const choices = mosaicPalettes.filter((p, i) => String(i) !== current);
    applyPaletteColors(choices[Math.floor(Math.random() * choices.length)]);
  });
  $('#paletteShuffle').on('click', function () {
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
  $("#btnMosaMagic").on("click", () => { $("#submit").trigger("click"); });

  $('#locking').on('change', refreshLockMarkers);
  $('#unlockAll').on('click', unlockAllPieces);
  $("#mosaicContainer").on("click", (event) => {
    if ($('#locking').prop('checked')) { togglePieceLock(event); return; }
    if ( $("#anim")[0].checked ) $("#anim").trigger("click");
    else $("#submit").trigger("click");
  });

  // screenshot
  document.getElementById("btnCapture").addEventListener("click", () => {
    if (canvasEnabled() && canvasModel) {
      const out=document.createElement('canvas'); drawCanvas(out,false,true,Number($('#exportResolution').val())||2048);
      const link=document.createElement('a'); link.href=out.toDataURL('image/png'); link.download='MosaMagic.png'; link.click(); return;
    }
    const node = document.getElementById("mosaicContainer");

    // to .png
    domtoimage.toPng(node, {filter: el => el.id !== "lockMarkers"})
    .then(dataUrl => {
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = "MosaMagic.png";
      link.click();
    })
    .catch(err => console.error(err));
  });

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
  // load
  document.getElementById('loadSelect').addEventListener('change', function () {
    if (!this.value) return;
    loadForm(this.value);
    this.value = '';
  });
  // delele
  document.getElementById('deleteSelect').addEventListener('change', function () {
    if (!this.value) return;
    deleteSave(this.value);
    this.value = '';
  });

  /////////////////////////////////
  $("#btnZoom").on("click", function(e) {
    if ( formVisible ) $("#this").css("backgroundColor", "#aaa");
    else $("#this").css("backgroundColor", "#eee");
    handleDouble();
  });

  ////// Animation
  $(document).on("input", "#anim", function(e) {

    if ( this.checked ) {
      $("#submit").trigger("click");
      animagic($("#anim2").val());
    }
    else clearInterval(timer);
  });

  $(document).on("input", "#anim2", function(e) {
    if ( $("#anim")[0].checked ) {
      let value = parseFloat($(this).val());       // valeur brute du slider
      let t = (value - min) / (max - min);         // normalisation 0 → 1
      let val = min * Math.pow(max / min, t);      // progression géométrique
      clearInterval(timer);
      time = val;
      animagic(val);
    }
  });

////// color
  $(document).on("input change", "#nuances, #nuanceIntensity", updateNuances);
  $(document).on("change", "#weighting", function () {
    updateWeightControls();
    scheduleUpdate();
  });
  $(document).on("input change", "#weight1, #weight2, #weight3, #weight4", function () {
    updateWeightControls();
    if ($('#weighting').prop('checked')) scheduleUpdate();
  });
  $(document).on("change", "#tilec1, #tilec2, #tilec3, #tilec4", function () {
    if ($('#weighting').prop('checked')) scheduleUpdate();
  });
  updateWeightControls();
  $(document).on("input", "#color1", function(e) {
    if(photoActive()) updateNuances(); else changeColor("c1", this.value);
  });
  $(document).on("input", "#color2", function(e) {
    if(photoActive()) updateNuances(); else changeColor("c2", this.value);
  });
  $(document).on("input", "#color3", function(e) {
    if(photoActive()) updateNuances(); else changeColor("c3", this.value);
  });
  $(document).on("input", "#color4", function(e) {
    if(photoActive()) updateNuances(); else changeColor("c4", this.value);
  });


  ////// angle
  $(document).on("input", "#angle", function(e) {
    changeRadius(this.value);
    $("#angle2").val(this.value);
  });
  $(document).on("input", "#angle2", function (e) {
    changeRadius(this.value);
    $("#angle").val(this.value);
  });

  ////// frameAngle
  $(document).on("input", "#frameAngle", function(e) {
    $("#mosaic").css("border-radius", mosaPix($("#frameAngle").val()) + "px");
    $("#frameAngle2").val(this.value);
  });
  $(document).on("input", "#frameAngle2", function (e) {
    $("#mosaic").css("border-radius", mosaPix($("#frameAngle2").val()) + "px");
    $("#frameAngle").val(this.value);
    if ( $("#frameAngle").val() == "0" )
          $("#mosaic").css("border-radius", 0);
  });

  ////// frameSize (border)
  $(document).on("input", "#frameSize", function(e) {
    if ( !tileSizeOk() && $frameSize2.val() < this.value ) $("#frameSize").val($frameSize2.val());
    else {
      $("#mosaic, #mosaicGridOverlay").css("border-width", mosaPix($frameSize.val()) + "px");
      $frameSize2.val(this.value);
      setBorderSize();
    }
  });
  $(document).on("input", "#frameSize2", function (e) {
    if ( !tileSizeOk() && $frameSize.val() < this.value ) $("#frameSize2").val($frameSize.val());
    else {
      $("#mosaic, #mosaicGridOverlay").css("border-width", mosaPix($frameSize2.val()) + "px");
      $frameSize.val(this.value);
      setBorderSize();
      if ( $frameSize.val() == "0" ) $("#mosaic, #mosaicGridOverlay").css("border-width", 0);
    }
  });

  ////// paddingSize
  $(document).on("input", "#paddingSize", function(e) {
    if ( !tileSizeOk() && $("#paddingSize2").val() < this.value ) $("#paddingSize").val($("#paddingSize2").val());
    else {
      $("#mosaic").css("padding", mosaPix($("#paddingSize").val()) + "px");
      $("#paddingSize2").val(this.value);
      setBorderSize();
      $("#mosaicGridOverlay").css("padding", $("#mosaic").css("padding"));
    }
  });
  $(document).on("input", "#paddingSize2", function (e) {
    if ( !tileSizeOk() && $("#paddingSize").val() < this.value ) $("#paddingSize2").val($("#paddingSize").val());
    else {
      $("#mosaic").css("padding", mosaPix($("#paddingSize2").val()) + "px");
      $("#paddingSize").val(this.value);
      setBorderSize();
      $("#mosaicGridOverlay").css("padding", $("#mosaic").css("padding"));
      if ( $("#paddingSize").val() == "0" ) $("#mosaic").css("padding", 0);
    }
  });

  ////// borderSize
  $(document).on("input", "#borderSize", function(e) {
    $("#borderSize2").val(this.value);
    setBorderSize();
  });
  $(document).on("input", "#borderSize2", function (e) {
    $("#borderSize").val(this.value);
    setBorderSize();
  });

  ////// H & L
  $(document).on("input", "#width,#width2,#height,#height2", function () {
    const n = Number(this.value);
    if (!this.value || !Number.isInteger(n) || n < 2) return;
    const axis = this.id.startsWith('width') ? 'width' : 'height';
    if (proportionsEnabled()) {
      setDimensions(...proportionalDimensions(axis,n,dimensionLimit(),proportionRatio));
    } else if ($('#square').prop('checked')) {
      setDimensions(n,n);
    } else {
      setDimensions(axis==='width'?n:Number($('#width').val()),axis==='height'?n:Number($('#height').val()));
    }
    scheduleUpdate();
  });
  $(document).on('change','#width,#height',function(){
    if (!this.value || Number(this.value)<2 || !Number.isInteger(Number(this.value))) {
      this.value=$('#'+this.id+'2').val();
    }
    $(this).trigger('input');
  });
  $('#proportions').on('change',function(){
    if(this.checked){
      proportionRatio=Number($('#width2').val())/Number($('#height2').val());
      $('#square').prop('checked',false);
    }
  });

  $(document).on("input", "#tilec1", function(e) {
    if  ( $("#tilec1")[0].checked )
            $(".c1").css("visibility", "visible");
    else  $('.c1:not([data-locked="true"])').css("visibility", "hidden");
  });

  $(document).on("input", "#tilec2", function(e) {
    if  ( $("#tilec2")[0].checked )
            $(".c2").css("visibility", "visible");
    else  $('.c2:not([data-locked="true"])').css("visibility", "hidden");
  });

  $(document).on("input", "#tilec3", function(e) {
    if  ( $("#tilec3")[0].checked )
            $(".c3").css("visibility", "visible");
    else  $('.c3:not([data-locked="true"])').css("visibility", "hidden");
  });

  $(document).on("input", "#tilec4", function(e) {
    if  ( $("#tilec4")[0].checked )
            $(".c4").css("visibility", "visible");
    else  $('.c4:not([data-locked="true"])').css("visibility", "hidden");
  });

  $(document).on("input", "#rogner", function(e) {
    if ( this.checked )
        $("#mosaic, #mosaicGridOverlay").css("overflow", "clip");
    else $("#mosaic, #mosaicGridOverlay").css("overflow", "visible");
  });

  $(document).on("input", "#pad", function(e) {
    if ( this.checked )
        $("#mosaic").css("padding", "4px");
    else $("#mosaic").css("padding", 0);
  });

  $(document).on("input", "#borderColor", function(e) {
    borderColor = this.value;
    $(".tile").css("border-color", borderColor);
  });

  $(document).on("input", "#frameColor", function(e) {
    frameColor = this.value;
    $("#mosaic").css("border-color", frameColor);
  });

  $(document).on("input", "#back", function(e) {
    if  ( $("#back")[0].checked )
            $("#mosaic").css("background-color", backColor);
    else  $("#mosaic").css("background-color", "#ffffff");
  });

$(document).on("input", "#backColor", function(e) {
    backColor = this.value;
    $("#mosaic").css("background-color", backColor);
  });

  $(document).on("input", "#boxColor", function(e) {
    boxColor = this.value;
    document.documentElement.style.setProperty('--box-rgba', hexToRgba(boxColor, 1));
  });

  $(document).on("change", "#fusion", function () {
    updateTileBorders();
  });

  $(document).on("input", "#square", function(e) {
    if (this.checked) $("#proportions").prop("checked",false);
    if ( $("#square")[0].checked && $("#width").val() != $("#height").val() ) {
      if ( Number($("#height").val()) > Number($("#width").val()) ) {
        $("#height").val($("#width").val());
        $("#height2").val($("#width").val());
      }
      else {
        $("#width").val($("#height").val());
        $("#width2").val($("#height").val());
      }
      $("#submit").trigger("click");
    }
  });
//////

  ////// box (carreaux)
  $("#box").on("change", function () {
    $("#mosaicGridOverlay").toggle(this.checked);
  });

    //////              S U B M I T
  $("#mosaicForm").submit(function (event) {
      event.preventDefault();
      //manualMode = false;
    //  generateMosaicGrid();
    scheduleUpdate();  // requestAnimationFrame
  });

  $("#toggleManualBtn").click(function () {
      manualMode = !manualMode;
      if (manualMode) {
          alert('Mode manuel activé : cliquez sur les cases pour placer des pièces.');
          setupManualSelector();
      } else {
          $("#manualPieceSelector").remove();
      }
  });

  //              P R I N T    mosaic
  $("#exportBtn").click(function () {
      html2canvas(document.querySelector("#mosaicContainer"), {ignoreElements: el => el.id === "lockMarkers"}).then(canvas => {
          let link = document.createElement('a');
          link.href = canvas.toDataURL("image/png");
          link.download = "mosaique.png";
          link.click();
      });
  });

  $("#clearBtn").click(() => {
    $("#mosaicContainer").html("");
  });

  $("#submit").trigger("click");
  $("#mosaic").css({border: "4px solid #444 !important"});
  // $("#square").trigger("click");

  //$("#mosaicContainer").on( "click", function() {
  //  $("#anim").trigger("click");
  //});

  $("#col-droite")[0].classList.value = colDroite;
  $("#col-gauche")[0].classList.value = colGauche;

  // Changement de taille d'un div
  const observer = new ResizeObserver(() => {
    if (canvasEnabled()) { queueCanvas(); return; }
    if (!$("#mosaic").length) return;
    console.log("Le div a changé de taille !");
    setBorderSize();
    changeRadius($("#angle").val());
    let mosaic = $("#mosaic");

    $("#mosaic").css("border-radius", mosaPix($("#frameAngle").val()) + "px");

    document.documentElement.style.setProperty('--grid-line', calTilePx(gridLine) + "px");
    document.documentElement.style.setProperty('--grid-gap', calTilePx(gridGap) + "px");
    boxRgba = hexToRgb($("#boxColor").val());
    document.documentElement.style.setProperty('--box-rgba', boxRgba);
    document.documentElement.style.setProperty('--grid-offset-x', -calTilePx(1) + "px"); //'-1px');
    document.documentElement.style.setProperty('--grid-offset-y', -calTilePx(1) + "px"); //'-1px');

    $("#mosaicGridOverlay").css("border", $("#mosaic").css("border"));
    $("#mosaicGridOverlay").css("border-color", "rgba(0,0,0,0)");

    $("#magicBlock").css("top", mosaic.height() - $("#mosaicContainer").height() + "px");
    refreshLockMarkers();
  });
  observer.observe($("#mosaicContainer")[0]);


  // charger les Menus
  refreshAllMenus();

});

// Moteur Canvas : aucune cellule DOM, modèle partagé avec le rendu HTML.
let canvasModel=null, canvasRAF=0, canvasGeometry=null;
function dimensionLimit(){return canvasEnabled()?500:200;}
let proportionRatio=1;
function proportionsEnabled(){return $('#proportions').prop('checked');}
function validRatio(r){return Number.isFinite(r)&&r>0;}
function clampDimension(n,max){return Math.max(2,Math.min(max,Math.round(n)||2));}
function setDimensions(w,h){
 const max=dimensionLimit();
 $('#width,#width2').val(clampDimension(w,max));
 $('#height,#height2').val(clampDimension(h,max));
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
 $('#width,#width2,#height,#height2').attr('max',max);
 let dims=[w,h];
 if(proportionsEnabled() && (w>max||h>max||w<2||h<2)){
   dims=proportionalDimensions(proportionRatio>=1?'width':'height',Math.min(max,Math.max(w,h)),max,proportionRatio);
 } else if($('#square').prop('checked')) dims=[Math.min(w,h),Math.min(w,h)];
 setDimensions(...dims);
 $('#exportControls').toggle(canvasEnabled());
 return w!==Number($('#width').val())||h!==Number($('#height').val());
}
function canvasEnabled(){return $('#canvasMode').prop('checked');}
function queueCanvas(){if(!canvasEnabled()||canvasRAF)return;canvasRAF=requestAnimationFrame(()=>{canvasRAF=0;const c=document.getElementById('mosaicCanvas');if(c&&canvasEnabled())drawCanvas(c,true,false);});}
function refreshCanvasLocks(){ $('#lockCount').text(lockedPieces.length+' pièce(s) verrouillée(s)'); $('#lockControls').toggle($('#locking').prop('checked')||lockedPieces.length>0); }
function mountCanvas(){
 const m=canvasModel; document.documentElement.style.setProperty('--rows',m.H);document.documentElement.style.setProperty('--cols',m.L);
 $('#mosaicContainer').html('<canvas id="mosaicCanvas" style="display:block;width:100%;height:auto;touch-action:manipulation" aria-label="Mosaïque"></canvas>');
 mosaic=document.getElementById('mosaicCanvas');jqMosaic=$(mosaic);refreshCanvasLocks();queueCanvas();
}
function canvasPieceColor(p,palette,mode,intensity){
 const lock=renderedLocks.get(p.id);if(lock)return lock.color;
 let base=palette[Number(p.type.slice(1))-1]||'#ffffff';
 if(photoActive()&&p.photo){const pal=mode==='extracted'?photoPalette:palette;base=mode==='free'||!pal.length?p.photo:photoHex(photoNearest(photoRGB(p.photo),pal.map(photoRGB)));}
 return nuanceColor(base,p.shade,intensity);
}
function roundedCell(ctx,x,y,w,h,r){
 const [a,b,c,d]=r;ctx.beginPath();ctx.moveTo(x+a,y);ctx.lineTo(x+w-b,y);ctx.quadraticCurveTo(x+w,y,x+w,y+b);ctx.lineTo(x+w,y+h-c);ctx.quadraticCurveTo(x+w,y+h,x+w-c,y+h);ctx.lineTo(x+d,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-d);ctx.lineTo(x,y+a);ctx.quadraticCurveTo(x,y,x+a,y);ctx.closePath();
}
function drawCanvas(c,markers,exporting,resolution=2048){
 const m=canvasModel;if(!m)return;const {H,L,pieceGrid,pieces}=m;
 const val=id=>Number($('#'+id).val())||0, checked=id=>$('#'+id).prop('checked');
 const width=exporting?1024:Math.max(1,document.getElementById('mosaicContainer').clientWidth), ratio=H/L;
 const unit=Math.min(width,width*ratio)*mosaPixUnit;
 const frame=Math.min(width*.2,val('frameSize')*unit), pad=Math.min(width*.2,val('paddingSize')*unit), offset=frame+pad;
 const cell=Math.max(.01,(width-2*offset)/L), height=H*cell+2*offset;
 const scale=exporting?resolution/Math.max(width,height):Math.min(window.devicePixelRatio||1,4096/Math.max(width,height),Math.sqrt(12000000/(width*height)));
 const cw=Math.max(1,Math.round(width*scale)),ch=Math.max(1,Math.round(height*scale));if(c.width!==cw)c.width=cw;if(c.height!==ch)c.height=ch;
 const ctx=c.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,c.width,c.height);ctx.setTransform(c.width/width,0,0,c.height/height,0,0);
 const radius=Math.min(width/2,height/2,val('frameAngle')*unit);
 roundedCell(ctx,0,0,width,height,[radius,radius,radius,radius]);ctx.fillStyle=$('#frameColor').val();ctx.fill();
 ctx.save();if(checked('rogner'))ctx.clip();
 const innerR=Math.max(0,radius-frame);roundedCell(ctx,frame,frame,width-2*frame,height-2*frame,[innerR,innerR,innerR,innerR]);ctx.fillStyle=checked('back')?$('#backColor').val():'#fff';ctx.fill();
 const palette=currentPaletteColors(),mode=$('#photoColors').val(),intensity=checked('nuances')?val('nuanceIntensity'):0;
 const visible=[false,...[1,2,3,4].map(i=>checked('tilec'+i))], fusion=checked('fusion'), photographic=photoActive();
 const colors=new Map(), keys=new Map();for(const p of pieces.values()){colors.set(p.id,canvasPieceColor(p,palette,mode,intensity));keys.set(p.id,fusion?(photographic?colors.get(p.id):p.type):p.id);}
 const bw=cell*.45*val('borderSize')/100, rad=Math.min(cell/2,val('angle')*unit), border=$('#borderColor').val();
 for(let y=0;y<H;y++)for(let x=0;x<L;x++){
 const id=pieceGrid[y][x],p=pieces.get(id);if(p.type==='c0'||(!visible[Number(p.type.slice(1))]&&!renderedLocks.has(id)))continue;
 const k=keys.get(id), t=y===0||keys.get(pieceGrid[y-1][x])!==k, r=x===L-1||keys.get(pieceGrid[y][x+1])!==k,b=y===H-1||keys.get(pieceGrid[y+1][x])!==k,l=x===0||keys.get(pieceGrid[y][x-1])!==k;
 const xx=offset+x*cell, yy=offset+y*cell, corners=[t&&l?rad:0,t&&r?rad:0,b&&r?rad:0,b&&l?rad:0];
 if(bw>0&&(t||r||b||l)){roundedCell(ctx,xx,yy,cell,cell,corners);ctx.fillStyle=border;ctx.fill();}
 const iw=cell-(l?bw:0)-(r?bw:0),ih=cell-(t?bw:0)-(b?bw:0);
 roundedCell(ctx,xx+(l?bw:0),yy+(t?bw:0),iw,ih,corners.map(v=>Math.min(iw/2,ih/2,Math.max(0,v-bw))));ctx.fillStyle=colors.get(id);ctx.fill();
 }
 if(checked('box')){ctx.strokeStyle=$('#boxColor').val();ctx.lineWidth=cell*gridLine/150;ctx.beginPath();for(let x=0;x<=L;x++){ctx.moveTo(offset+x*cell,offset);ctx.lineTo(offset+x*cell,offset+H*cell);}for(let y=0;y<=H;y++){ctx.moveTo(offset,offset+y*cell);ctx.lineTo(offset+L*cell,offset+y*cell);}ctx.stroke();}
 if(markers){ctx.strokeStyle='#f5c542';ctx.lineWidth=2;for(const p of renderedLocks.values()){ctx.strokeRect(offset+p.x*cell,offset+p.y*cell,p.w*cell,p.h*cell);if(cell>=12){ctx.font='12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🔒',offset+(p.x+p.w/2)*cell,offset+(p.y+p.h/2)*cell);}}}
 ctx.restore();if(!exporting)canvasGeometry={width,height,offset,cell};
}
function toggleCanvasLock(event){
 const c=document.getElementById('mosaicCanvas'),g=canvasGeometry,m=canvasModel;if(!c||!g||!m)return;
 const r=c.getBoundingClientRect(),x=Math.floor(((event.clientX-r.left)*g.width/r.width-g.offset)/g.cell),y=Math.floor(((event.clientY-r.top)*g.height/r.height-g.offset)/g.cell);
 if(x<0||y<0||x>=m.L||y>=m.H)return;const id=m.pieceGrid[y][x],p=m.pieces.get(id);if(p.type==='c0')return;
 if(renderedLocks.has(id)){const lock=renderedLocks.get(id);lockedPieces=lockedPieces.filter(q=>q!==lock);renderedLocks.delete(id);}else{if(!$('#tile'+p.type).prop('checked'))return;const lock={x:p.x,y:p.y,w:p.w,h:p.h,type:p.type,shade:p.shade,color:canvasPieceColor(p,currentPaletteColors(),$('#photoColors').val(),$('#nuances').prop('checked')?Number($('#nuanceIntensity').val()):0)};lockedPieces.push(lock);renderedLocks.set(id,lock);}
 refreshCanvasLocks();queueCanvas();
}

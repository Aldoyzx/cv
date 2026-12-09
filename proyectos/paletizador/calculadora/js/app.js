/* Interfaz: sección Calcular (medidas, tipo de armado, resultado y 3D) y sección Por qué (explicación). No guarda datos. */
(function(){
'use strict';
const { S, UI, ORIENT_LABEL, esc, fmt, pct, num, clampN, mm, STRATS, STRAT_KEYS, stratLimits, stratRules, evaluate, analyse, activePallets,
  rackFit, rackTag, rackAlert, isKit, kitParts, kitPart, kitAnalyse, interlock, mirror, excessTxt, excessAlert, LIMIT_TXT, KIT_COLORS, evalCache } = Engine;
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const $ = id => document.getElementById(id);
let toastT = 0;
function toast(msg){ const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(()=>{ t.hidden = true; }, 2600); }
const DEF_PALLETS = () => PAL_DATA.pallets.map(p => ({ ...p }));
const DEF_SETTINGS = { ...PAL_DATA.settings };
Engine.configure({ pallets:DEF_PALLETS(), settings:DEF_SETTINGS });
Object.assign(UI, { pal:'auto', sec:'calc', kitView:'all' });

function topSVG(pal, rects, title){
  const ex = (stratLimits(pal).excess ? pal.extra||0 : 0)/2, m = 6+ex, boards = 7, bw = pal.L/(boards*1.6);
  let s = `<svg viewBox="${-m} ${-m} ${pal.L+2*m} ${pal.W+2*m}" role="img" aria-label="${esc(title)}">`;
  if(ex>0) s += `<rect x="${-ex}" y="${-ex}" width="${pal.L+2*ex}" height="${pal.W+2*ex}" fill="none" stroke="var(--warn)" stroke-width="0.4" stroke-dasharray="1.5 1.2"/>`;
  s += `<rect x="0" y="0" width="${pal.L}" height="${pal.W}" fill="var(--surface-2)" stroke="var(--wood)" stroke-width="0.6"/>`;
  for(let i=0;i<boards;i++) s += `<rect x="${i*(pal.L-bw)/(boards-1)}" y="0" width="${bw}" height="${pal.W}" fill="var(--wood)" opacity="0.55"/>`;
  const w0 = rects[0] ? rects[0].w : 0;
  rects.forEach((r,i)=>{
    const out = r.x < -0.5 || r.y < -0.5 || r.x+r.w > mm(pal.L)+0.5 || r.y+r.d > mm(pal.W)+0.5;
    s += `<rect x="${r.x/10+0.4}" y="${r.y/10+0.4}" width="${r.w/10-0.8}" height="${r.d/10-0.8}" fill="${out?'var(--box-out)':boxFill(r, w0)}" stroke="${out?'var(--bad)':'var(--ink)'}" stroke-width="${out?0.9:0.35}" rx="0.6"/>`;
    if(r.w>=120 && r.d>=80) s += `<text x="${r.x/10+r.w/20}" y="${r.y/10+r.d/20}" font-size="${Math.min(r.w,r.d)/40}" text-anchor="middle" dominant-baseline="central" fill="#2A1E10" font-family="IBM Plex Mono, monospace">${r.k?'×'+r.k:i+1}</text>`;
  });
  s += `<text x="${pal.L/2}" y="${-m/2+0.5}" font-size="3.4" text-anchor="middle" fill="var(--muted)" font-family="IBM Plex Mono, monospace">${fmt(pal.L,0)} cm</text>`;
  s += `<text x="${-m/2+0.5}" y="${pal.W/2}" font-size="3.4" text-anchor="middle" fill="var(--muted)" font-family="IBM Plex Mono, monospace" transform="rotate(-90 ${-m/2+0.5} ${pal.W/2})">${fmt(pal.W,0)} cm</text>`;
  return s + '</svg>';
}
/* Colores de caja: ámbar = posición normal, azul = girada 90° en la capa, violeta = parada o de costado, rojo = sobresale */
const BOX_VAR = { H:'--box-a', W:'--box-c', L:'--box-c' };
function boxVar(r, w0){ return r.ori ? (r.ori!=='H' ? '--box-c' : r.rot ? '--box-b' : '--box-a') : (r.w===w0 ? '--box-a' : '--box-b'); }
function boxFill(r, w0){ return `var(${boxVar(r, w0)})`; }
function frontSVG(pal, opt){
  // Vista de frente del bloque parejo: la fila de columnas más cercana, con sus cajas apiladas
  const front = opt.rects.filter(r => r.y <= Math.min(...opt.rects.map(q=>q.y)) + 1).sort((a,b)=>a.x-b.x);
  const H = opt.loadH + pal.H, m = 6;
  let s = `<svg viewBox="${-m} ${-m} ${pal.L+2*m} ${H+2*m}" role="img" aria-label="Vista de frente del bloque">`;
  s += `<rect x="0" y="${H-pal.H}" width="${pal.L}" height="${pal.H}" fill="var(--wood)"/>`;
  front.forEach(r => { for(let i=0;i<r.k;i++){ const y = H - pal.H - (i+1)*r.hh;
    s += `<rect x="${r.x/10+0.3}" y="${y+0.3}" width="${r.w/10-0.6}" height="${r.hh-0.6}" fill="${boxFill(r)}" stroke="var(--ink)" stroke-width="0.35" rx="0.5"/>`; } });
  s += `<line x1="0" x2="${pal.L}" y1="${H-pal.H-opt.loadH}" y2="${H-pal.H-opt.loadH}" stroke="var(--ok)" stroke-width="0.6" stroke-dasharray="2 1.5"/>`;
  s += `<text x="${pal.L/2}" y="${-m/2+0.5}" font-size="3.4" text-anchor="middle" fill="var(--muted)" font-family="IBM Plex Mono, monospace">tope ${fmt(opt.totalH,0)} cm</text>`;
  return s + '</svg>';
}
function renderTops(pal, opt){
  if(opt.blocks){ $('tops').innerHTML = opt.blocks.map(b=>`<figure><figcaption><i class="kdot" style="background:var(${b.cv || KIT_COLORS[b.i%KIT_COLORS.length]})"></i>${esc(b.name)} · ${b.perLayer} por capa × ${b.layers}</figcaption>${topSVG(pal, b.rects, b.name)}</figure>`).join(''); return; }
  if(opt.struct){ $('tops').innerHTML = `<figure><figcaption>Planta · ×N = cajas por columna</figcaption>${topSVG(pal,opt.rects,'Planta del bloque')}</figure><figure><figcaption>Frente${opt.free?'':' · tope parejo'}</figcaption>${frontSVG(pal,opt)}</figure>`; return; }
  const il = interlock(pal, opt), even = il.rects;
  $('tops').innerHTML = `<figure><figcaption>Capas impares (1, 3, 5…)</figcaption>${topSVG(pal,opt.rects,'Capa impar')}</figure><figure><figcaption>Capas pares${opt.mixed?' · girada 180°':' · igual'}</figcaption>${topSVG(pal,even,'Capa par')}</figure>`;
}


/* ================== 3D ================== */
/* Librerías pesadas bajo demanda: el visor 3D (~600 KB) y el lector de Excel (~900 KB) se descargan solo al usarlos. */
const LIB_URL = { three:'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', xlsx:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js' };
const LIB_READY = { three:()=>typeof THREE!=='undefined', xlsx:()=>typeof XLSX!=='undefined' };
const libP = {};
function loadLib(key){
  if(LIB_READY[key]()) return Promise.resolve();
  if(!libP[key]) libP[key] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = LIB_URL[key]; s.async = true;
    s.onload = () => LIB_READY[key]() ? res() : rej(new Error(key));
    s.onerror = () => { delete libP[key]; s.remove(); rej(new Error(key)); };
    document.head.appendChild(s);
  });
  return libP[key];
}
const T = { ok:false, inited:false, loading:false, pending:null };
async function enable3D(){
  if(T.ok || T.loading) return;
  T.loading = true; const b = $('btn3D'); b.disabled = true; b.textContent = 'Cargando 3D…';
  try{
    await loadLib('three');
    T.ok = true;
    $('v3dOff').hidden = true; $('c3d').hidden = false; $('v3dTip').hidden = false; $('btn3Doff').hidden = false; $('threeWrap').classList.remove('off');
    if(!T.inited){ init3D(); T.inited = true; }
    last3D = null; draw3D(T.pending); resize3D();
  }catch(e){ b.textContent = 'Reintentar 3D'; toast('No se pudo cargar el visor 3D. Revisa tu conexión.'); }
  finally{ T.loading = false; b.disabled = false; if(!T.ok) b.textContent = 'Reintentar 3D'; else b.textContent = 'Ver en 3D'; }
}
function disable3D(){
  T.ok = false;
  $('c3d').hidden = true; $('v3dTip').hidden = true; $('btn3Doff').hidden = true; $('v3dOff').hidden = false; $('threeWrap').classList.add('off');
}
function init3D(){
  if(!T.ok){ $('threeWrap').innerHTML = '<div class="three-fallback">No se pudo cargar el visor 3D. El patrón por capa sigue disponible.</div>'; return; }
  const cv = $('c3d');
  T.renderer = new THREE.WebGLRenderer({ canvas:cv, antialias:true });
  T.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
  T.scene = new THREE.Scene(); T.group = new THREE.Group(); T.scene.add(T.group);
  T.camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
  T.scene.add(new THREE.AmbientLight(0xffffff, 0.62));
  const d1 = new THREE.DirectionalLight(0xffffff, 0.65); d1.position.set(3,5,4); T.scene.add(d1);
  const d2 = new THREE.DirectionalLight(0xffffff, 0.25); d2.position.set(-4,2,-3); T.scene.add(d2);
  T.ay=0.8; T.ax=0.5; T.dist=3.2; T.target=new THREE.Vector3();
  let drag=false, lx=0, ly=0;
  cv.addEventListener('pointerdown', e=>{ drag=true; lx=e.clientX; ly=e.clientY; cv.setPointerCapture(e.pointerId); });
  const end = ()=>{ drag=false; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointermove', e=>{ if(!drag) return; T.ay -= (e.clientX-lx)*0.007; T.ax = Math.max(0.05, Math.min(1.45, T.ax+(e.clientY-ly)*0.007)); lx=e.clientX; ly=e.clientY; cam(); });
  cv.addEventListener('wheel', e=>{ e.preventDefault(); T.dist = Math.max(0.6, Math.min(12, T.dist*(1+e.deltaY*0.0012))); cam(); }, { passive:false });
  new ResizeObserver(resize3D).observe($('threeWrap'));
}
function resize3D(){ if(!T.ok) return; const w=$('threeWrap').clientWidth, h=$('threeWrap').clientHeight; if(!w||!h) return; T.renderer.setSize(w,h,false); T.camera.aspect=w/h; T.camera.updateProjectionMatrix(); render3D(); }
function cam(){ const c=T.camera,t=T.target; c.position.set(t.x+T.dist*Math.sin(T.ay)*Math.cos(T.ax), t.y+T.dist*Math.sin(T.ax), t.z+T.dist*Math.cos(T.ay)*Math.cos(T.ax)); c.lookAt(t); render3D(); }
let raf=0; function render3D(){ if(!T.ok||raf) return; raf=requestAnimationFrame(()=>{ raf=0; T.renderer.render(T.scene,T.camera); }); }
let last3D = null;
function draw3D(data){
  T.pending = data;
  if(!T.ok) return;
  const sig = data ? JSON.stringify([UI.mode, data.opt.sets||0, data.opt.blocks?data.opt.blocks.map(b=>b.units+':'+b.layers):0, data.pal, data.opt.vkey, data.opt.units, data.opt.rects.length, data.opt.h, css('--surface-2')]) : 'none';
  if(sig===last3D) return; last3D = sig;
  T.renderer.setClearColor(new THREE.Color(css('--surface-2')||'#EEF1EF'), 1);
  while(T.group.children.length){ const o=T.group.children.pop(); o.traverse(n=>{ if(n.geometry) n.geometry.dispose(); if(n.material) n.material.dispose(); }); }
  if(!data){ render3D(); return; }
  const { pal, opt } = data, L = pal.L/100, W = pal.W/100, PH = pal.H/100;
  const wood = new THREE.Color(css('--wood')||'#9C6B3D');
  const nBoxes = opt.blocks ? opt.blocks.reduce((s,b)=>s+b.units,0) : opt.struct ? opt.rects.reduce((s,r)=>s+r.k,0) : opt.units;
  if(nBoxes > 6000){ $('v3dCap').textContent = `${fmt(nBoxes,0)} cajas: demasiadas para dibujar en 3D; revisa las medidas`; render3D(); return; }
  const edges = nBoxes <= 900, gC = new Map(), mC = new Map(), eMat = new THREE.LineBasicMaterial({color:0x2a1e10});
  const mkBox = (w,h,d,color) => {
    const gk = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}`; let g = gC.get(gk); if(!g){ g = { box:new THREE.BoxGeometry(w,h,d) }; gC.set(gk, g); }
    const ck = color.getHexString(); let mat = mC.get(ck); if(!mat){ mat = new THREE.MeshStandardMaterial({color, roughness:0.85}); mC.set(ck, mat); }
    const m = new THREE.Mesh(g.box, mat);
    if(edges){ if(!g.edge) g.edge = new THREE.EdgesGeometry(g.box); m.add(new THREE.LineSegments(g.edge, eMat)); }
    return m; };
  const runH = PH*0.62, deckH = PH-runH;
  [-1,0,1].forEach(i=>{ const r=mkBox(L,runH,W*0.12,wood); r.position.set(0,runH/2,i*(W/2-W*0.06)); T.group.add(r); });
  const boards=7, bw=L/(boards*1.6);
  for(let i=0;i<boards;i++){ const b=mkBox(bw,deckH,W,wood); b.position.set(-L/2+bw/2+i*(L-bw)/(boards-1), runH+deckH/2, 0); T.group.add(b); }
  const kA = new THREE.Color(css('--box-a')||'#F2A93B'), kB = new THREE.Color(css('--box-b')||'#2F8FD8'), kC = new THREE.Color(css('--box-c')||'#8E5BD9');
  const kOut = new THREE.Color(css('--box-out')||'#E5484D');
  const shade = (c, i) => i%2 ? c.clone().multiplyScalar(0.86) : c;   // capas alternas un poco más oscuras para contarlas
  const w0 = opt.rects[0] ? opt.rects[0].w : 0, hBox = opt.h/100; let placed=0;
  let drawn = 0;
  if(opt.struct) opt.rects.forEach(r => { for(let i=0;i<r.k && drawn < (opt.drawCap||Infinity);i++, drawn++){
      const hh = r.hh/100, b = mkBox(r.w/1000-0.004, hh-0.004, r.d/1000-0.004, shade(r.ori!=='H'?kC:r.rot?kB:kA, i));
      b.position.set(r.x/1000 - L/2 + r.w/2000, PH + i*hh + hh/2, r.y/1000 - W/2 + r.d/2000); T.group.add(b); } });
  if(opt.blocks){ let y0 = PH;
    opt.blocks.forEach(bk => { const col = new THREE.Color(css(bk.cv || KIT_COLORS[bk.i%KIT_COLORS.length])||'#F2A93B'), hb = bk.h/100; let left = bk.units;
      for(let ly=0; ly<bk.layers; ly++){ const rs = ly%2 && bk.rects.some(r=>r.w!==bk.rects[0].w) ? bk.rects.map(r=>mirror(r,pal)) : bk.rects;
        for(const r of rs){ if(left<=0) break; const c0 = r.ori ? new THREE.Color(css(boxVar(r))) : col; const b = mkBox(r.w/1000-0.004, hb-0.004, r.d/1000-0.004, ly%2 ? c0.clone().multiplyScalar(0.86) : c0);
          b.position.set(r.x/1000 - L/2 + r.w/2000, y0 + ly*hb + hb/2, r.y/1000 - W/2 + r.d/2000); T.group.add(b); left--; }
        }
      y0 += bk.layers*hb; }); }
  for(let ly=0; !opt.struct && !opt.blocks && ly<opt.layers && placed<opt.units; ly++){
    const rs = ly%2===1 ? interlock(pal, opt).rects : opt.rects;
    for(const r of rs){ if(placed>=opt.units) break;
      const out = r.x < -0.5 || r.y < -0.5 || r.x+r.w > mm(pal.L)+0.5 || r.y+r.d > mm(pal.W)+0.5;
      const b = mkBox(r.w/1000-0.004, hBox-0.004, r.d/1000-0.004, out ? kOut : shade(r.w===w0?kA:kB, ly));
      b.position.set(r.x/1000 - L/2 + r.w/2000, PH + ly*hBox + hBox/2, r.y/1000 - W/2 + r.d/2000); T.group.add(b); placed++; }
  }
  const gc = new THREE.Color(css('--line')||'#CBD2CD'); const grid = new THREE.GridHelper(Math.max(L,W)*3, 18, gc, gc); grid.position.y=-0.001; T.group.add(grid);
  const H = PH + opt.loadH/100; T.target.set(0, H*0.45, 0); T.dist = Math.max(L,W,H)*2.3;
  resize3D(); cam();
}


/* ================== PRODUCTO (solo en memoria: es una calculadora) ================== */
const MIN_DIM = 2;
const EMPTY = () => ({ H:'', W:'', L:'', kg:'', qty:'', fragile:false, maxStack:'', allowW:true, allowL:true, kit:false, parts:[] });
let P = EMPTY();
function product(){
  const qty = Math.round(num(P.qty, 0));
  const p = { id:'calc', name:'Producto', sku:'', H:num(P.H, NaN), W:num(P.W, NaN), L:num(P.L, NaN), kg:Math.max(0, num(P.kg, 0)),
    qty: qty > 0 ? qty : 1, hasQty: qty > 0, fragile:P.fragile, maxStack:Math.max(0, Math.round(num(P.maxStack, 0))),
    allowW:P.allowW, allowL:P.allowL, upright:!P.allowW && !P.allowL, part1:'Bulto 1',
    parts: P.kit ? P.parts.filter(x => [x.H,x.W,x.L].every(v => v >= MIN_DIM)).map(x => ({ name:x.name, H:x.H, W:x.W, L:x.L, kg:x.kg||0, q:Math.max(1, Math.round(x.q||1)) })) : [] };
  return p;
}
const validDims = p => [p.H, p.W, p.L].every(v => isFinite(v) && v >= MIN_DIM && v <= 1000);

function compute(){
  const p = product();
  if(!validDims(p)) return { p, invalid:true };
  if(isKit(p)){
    const K = kitAnalyse(p, UI.mode);
    const m = (UI.pal !== 'auto' && K.mixed.find(x => x.pal.id === UI.pal && x.n > 0)) || K.bestMixed;
    return { p, kit:true, K, m, pal: m ? m.pal : null, opt: m ? m.opt : null };
  }
  const an = analyse(p, UI.mode);
  let ev = UI.pal === 'auto' ? an.best : an.per.find(e => e.pallet.id === UI.pal);
  if(!ev) ev = an.best || an.per[0] || null;
  let opt = ev ? ev.best : null;
  if(ev && UI.ori){ const o = ev.options.find(x => x.vkey === UI.ori); if(o) opt = o; }
  return { p, an, ev, opt, pal: ev ? ev.pallet : null };
}
function baseTxt(o){
  if(o.blocks) return o.blocks.map((b, i) => `${i ? 'encima ' : 'base '}${b.perLayer} por capa × ${b.layers}`).join(' + ');
  if(o.struct) return `${o.ti} columnas de hasta ${o.hi} cajas · tope ${fmt(o.loadH, 0)} cm`;
  return `${o.perLayer} por capa × ${o.layers} capa${o.layers > 1 ? 's' : ''} de alto`;
}
function shortBase(o){ return o.blocks ? o.blocks.map(b => `${b.perLayer}×${b.layers}`).join(' + ') : o.struct ? `${o.ti} col.` : `${o.perLayer}×${o.layers}`; }
function lastTxt(p, o){
  const n = o.palletsNeeded, rest = p.qty % o.units;
  if(!isFinite(n)) return '';
  if(n === 1) return `1 parihuela con ${p.qty} und`;
  return rest ? `${n - 1} llenas + 1 con ${rest} und` : `${n} llenas`;
}

/* ================== 1. CALCULAR ================== */
let R = null;
function renderModes(){
  const p = R.p, ok = !R.invalid;
  $('modes').innerHTML = STRAT_KEYS.map(k => {
    let u = '—', unit = '';
    if(ok){
      if(R.kit){ const K = kitAnalyse(p, k), m = (UI.pal !== 'auto' && K.mixed.find(x => x.pal.id === UI.pal && x.n > 0)) || K.bestMixed; u = m ? m.n : 0; unit = 'juegos'; }
      else { const an = analyse(p, k), ev = UI.pal === 'auto' ? an.best : an.per.find(e => e.pallet.id === UI.pal); u = ev && ev.best.units ? ev.best.units : 0; unit = 'und'; }
    }
    return `<button type="button" class="mode" role="radio" aria-checked="${UI.mode === k}" data-mode="${k}"><b>${esc(STRATS[k].short)}</b><span class="u">${u}${unit ? ` <small>${unit}</small>` : ''}</span></button>`;
  }).join('');
  $('modeHint').textContent = STRATS[UI.mode].tag;
}
function renderPalSel(){
  const opts = `<option value="auto">La mejor automáticamente</option>` + activePallets().map(pl => `<option value="${esc(pl.id)}">${esc(pl.name)} ${fmt(pl.L, 0)}×${fmt(pl.W, 0)}</option>`).join('');
  const sel = $('palSel'); if(sel.innerHTML !== opts) sel.innerHTML = opts;
  if(UI.pal !== 'auto' && !activePallets().some(pl => pl.id === UI.pal)) UI.pal = 'auto';
  sel.value = UI.pal;
}
function renderResult(){
  const box = $('resCard'), p = R.p;
  if(R.invalid){
    const typed = [P.H, P.W, P.L].some(v => String(v).trim() !== '');
    box.innerHTML = `<div class="empty">${typed ? `Completa alto, ancho y largo (mínimo ${MIN_DIM} cm).` : 'Ingresa alto, ancho y largo para ver el resultado.'}</div>`;
    $('sumbar').hidden = true; draw3D(null); $('v3dCap').textContent = ''; return;
  }
  const o = R.opt, pal = R.pal;
  if(!o || !o.units || (R.kit && !R.m)){
    box.innerHTML = `<div class="empty"><b>No entra en ninguna parihuela</b><br>Revisa las medidas, otra parihuela o el tipo de armado.</div>`;
    $('sumbar').hidden = true; draw3D(null); $('v3dCap').textContent = ''; return;
  }
  const chips = [o.rack ? rackChip(o.rack) : '', o.usesExcess ? `<span class="chip warn">⚠ sobresale ${fmt(o.excessMax)} cm</span>` : '', p.kg > 0 ? '' : '<span class="chip warn">sin peso</span>', p.fragile ? `<span class="chip">frágil · máx. ${p.maxStack} encima</span>` : ''].join('');
  if(R.kit){
    const m = R.m, parts = kitParts(p);
    box.innerHTML = `<div class="big"><b>${m.n}</b><span>juego${m.n > 1 ? 's' : ''} por parihuela</span></div>
      <div class="line">${o.blocks.map(b => `${esc(b.name)}: ${b.units}`).join(' · ')}</div>
      <div class="sub">${parts.length} bultos por juego · parihuela ${esc(pal.name)} ${fmt(pal.L, 0)}×${fmt(pal.W, 0)} · ${esc(STRATS[UI.mode].short)}</div>
      <div class="facts"><div><small>Parihuelas</small><b>${p.hasQty ? o.palletsNeeded : '—'}</b></div><div><small>Alto total</small><b>${fmt(o.totalH, 0)} cm</b></div><div><small>Peso</small><b>${parts.every(x => x.kg > 0) ? fmt(o.weight, 0) + ' kg' : '—'}</b></div></div>
      ${p.hasQty ? `<div class="line">Para ${fmt(p.qty, 0)} juegos: ${o.palletsNeeded} parihuela${o.palletsNeeded > 1 ? 's' : ''}${isFinite(R.K.sepTotal) ? ` (por bulto separado serían ${R.K.sepTotal})` : ''}</div>` : '<div class="sub">Pon la cantidad para saber cuántas parihuelas necesitas.</div>'}
      <div class="chips">${chips}</div>`;
    setSum(`<b>${m.n}</b> juegos/parihuela${p.hasQty ? ` · <b>${o.palletsNeeded}</b> parih.` : ''}`, `${parts.length} bultos · ${fmt(o.totalH, 0)} cm de alto`);
  } else {
    box.innerHTML = `<div class="big"><b>${o.units}</b><span>und por parihuela</span></div>
      <div class="line">Base: ${baseTxt(o)}</div>
      <div class="sub">Parihuela ${esc(pal.name)} ${fmt(pal.L, 0)}×${fmt(pal.W, 0)} · ${esc(o.label.toLowerCase())} · ${esc(STRATS[UI.mode].short)}</div>
      <div class="facts"><div><small>Parihuelas</small><b>${p.hasQty ? o.palletsNeeded : '—'}</b></div><div><small>Alto total</small><b>${fmt(o.totalH, 0)} cm</b></div><div><small>Peso</small><b>${p.kg > 0 ? fmt(o.weight, 0) + ' kg' : '—'}</b></div></div>
      ${p.hasQty ? `<div class="line">Para ${fmt(p.qty, 0)} und: ${lastTxt(p, o)}</div>` : '<div class="sub">Pon la cantidad para saber cuántas parihuelas necesitas.</div>'}
      <div class="chips">${chips}</div>`;
    setSum(`<b>${o.units}</b> und/parihuela${p.hasQty ? ` · <b>${o.palletsNeeded}</b> parih.` : ''}`, `${baseTxt(o)} · ${fmt(o.totalH, 0)} cm`);
  }
  $('v3dCap').textContent = R.kit ? `${R.m.n} juegos · cada color es un bulto` : `${o.units} cajas`;
  if(!T.ok && !T.loading && !T.tried){ T.tried = true; enable3D().then(() => { $('zoomBox').hidden = !T.ok; }); }
  draw3D({ pal, opt:o });
}
function rackChip(r){ return r.status === 'ok' ? `<span class="chip ok">Rack ✓ ${r.perBay} por hueco</span>` : r.status === 'warn' ? '<span class="chip warn">⚠ rack al límite</span>' : '<span class="chip bad">✕ no entra en el rack</span>'; }
function setSum(main, sub){ $('sumTxt').innerHTML = `${main}<small>${esc(sub)}</small>`; $('sumbar').hidden = UI.sec !== 'calc'; }

/* ================== 2. POR QUÉ ================== */
function notesFor(){
  const p = R.p, o = R.opt, pal = R.pal, out = [];
  const N = (html, cls='') => out.push(`<div class="note ${cls}">${html}</div>`);
  N(`<b>${esc(STRATS[UI.mode].name)}:</b> ${esc(STRATS[UI.mode].desc)}`);
  if(R.kit){
    const m = R.m;
    N(`Orden de armado, de abajo hacia arriba: ${o.blocks.map((b, j) => `<b>${j + 1}. ${esc(b.name)}</b> ${b.units} und en ${b.layers} capa${b.layers > 1 ? 's' : ''} de ${b.perLayer}${b.last < b.perLayer ? ` (última con ${b.last})` : ''}`).join(' → ')}. Lo más pesado y grande va abajo; etiqueta cada bulto con “1/${kitParts(p).length}, 2/${kitParts(p).length}…” y el número de juego.`);
    if(o.blocks.some(b => b.last < b.perLayer)) N('<b>⚠ Capas incompletas:</b> rellena hacia el centro y pon una lámina de cartón antes del siguiente bloque.', 'warn');
    const K = R.K, sep = K.parts.map(x => x.best ? `${esc(x.name)}: ${x.best.best.units} und/parih. → ${x.best.best.palletsNeeded}` : `${esc(x.name)}: no entra`).join(' · ');
    N(`Si armas cada bulto por separado: ${sep}${isFinite(K.sepTotal) ? ` · total ${K.sepTotal} parihuelas` : ''}.${isFinite(K.sepTotal) ? (o.palletsNeeded < K.sepTotal ? ' Conviene <b>por juego</b>: menos parihuelas y cada una sale lista para despachar.' : o.palletsNeeded > K.sepTotal ? ' Conviene <b>por bulto</b> para almacenar; arma por juego al despachar.' : ' Ambas usan las mismas parihuelas; por juego facilita el despacho.') : ''}`);
    const noKg = kitParts(p).filter(x => !(x.kg > 0)).map(x => x.name);
    if(noKg.length) N(`<b>⚠ Falta el peso de:</b> ${esc(noKg.join(', '))}. Sin peso no se limita por carga.`, 'warn');
    out.push(rackAlert(o.rack));
    return out.join('');
  }
  const an = R.an, ev = R.ev;
  N(`${o.struct ? `${o.ti} columnas de hasta ${o.hi} cajas.` : o.blocks ? `${o.blocks.map(b => `${b.perLayer}×${b.layers}`).join(' + ')} (base + relleno).` : `Ti×Hi = ${o.ti}×${o.hi}: ${o.ti} cajas por capa y ${o.hi} capas.`} El límite lo pone ${LIMIT_TXT[o.limit] || 'la medida de la parihuela'}.`);
  if(an.best && (an.best.pallet.id !== pal.id || an.best.best.vkey !== o.vkey)) N(`Para este tipo de armado conviene la parihuela <b>${esc(an.best.pallet.name)}</b> con ${an.best.best.units} und.`);
  if(UI.mode !== 'max'){ const mx = analyse(p, 'max').best; if(mx && mx.best.units > o.units) N(`En “Máxima cantidad” entrarían ${mx.best.units} und (${mx.best.units - o.units} más), pero ${mx.best.usesExcess ? 'con carga que sobresale' : mx.best.key === 'M' || mx.best.key === 'V' ? 'mezclando cajas paradas y echadas' : 'con capa incompleta o al límite de alto y peso'}.`); }
  const n = o.palletsNeeded, rest = p.qty % o.units;
  if(p.hasQty && n > 1 && rest && rest < o.units * 0.5 && o.perLayer){ const each = Math.ceil(p.qty / n), lay = Math.ceil(each / o.perLayer);
    N(`Reparto parejo: en vez de ${n - 1} llenas + 1 con ${rest} und, arma ${n} parihuelas de ≈${each} und (${lay} capa${lay > 1 ? 's' : ''}). Mismo número de parihuelas, más bajas y sin una casi vacía.`); }
  if(o.free) N(`Armado mixto para llenar al máximo: ${o.struct.cols} columnas en ${o.struct.strips} franjas (${o.struct.mix}). Las columnas no llegan todas al mismo alto: arma cada franja completa, deja las más altas al centro y asegura con stretch film y esquineros.`);
  else if(o.topUp) N(`Relleno superior: sobre ${o.blocks[0].layers} capa${o.blocks[0].layers > 1 ? 's' : ''} de ${o.blocks[0].perLayer} van ${o.topUp.layers} capa${o.topUp.layers > 1 ? 's' : ''} con la caja ${String(o.topUp.label).toLowerCase()} (${o.topUp.add} und más). Pon una lámina de cartón entre ambos bloques.`);
  else if(o.struct) N(`Bloque parejo: ${o.struct.cols} columnas en ${o.struct.strips} franja${o.struct.strips > 1 ? 's' : ''} (${o.struct.mix}). Tope plano${o.struct.flat > 0.05 ? ` (diferencia máx. ${fmt(o.struct.flat)} cm)` : ''}, filas y columnas completas y lados al ras.`);
  else N(o.mixed ? 'Patrón trabado: la capa par se arma girada 180° respecto a la impar, así las cajas se amarran entre capas.' : 'Patrón en columna: cajas alineadas de capa a capa, con la mayor resistencia a compresión. Asegúralo con stretch film y esquineros.');
  if(p.fragile && o.mixed) N('Producto frágil con patrón trabado: las esquinas no apoyan sobre esquinas. Usa separadores de cartón entre capas.');
  if(['W','L'].includes(o.key)) N(`La caja va <b>${esc(o.label.toLowerCase())}</b>. Si el producto no lo permite, quítalo en “Posiciones permitidas”.`);
  if(!(p.kg > 0)) N('<b>⚠ Sin peso:</b> el cálculo no limita por carga ni da el peso de la parihuela.', 'warn');
  out.push(rackAlert(o.rack));
  if(o.usesExcess) out.push(excessAlert(o, pal, ev));
  return out.join('');
}
function renderInfo(){
  const ok = !R.invalid && R.opt && R.opt.units && (!R.kit || R.m);
  $('infoEmpty').hidden = ok; ['cNotes','cTops','cModes','cPal','cOri'].forEach(id => $(id).hidden = !ok);
  renderCfg();
  if(!ok) return;
  const p = R.p, o = R.opt, pal = R.pal;
  $('notes').innerHTML = notesFor();
  if(R.kit) $('tops').innerHTML = o.blocks.map(b => `<figure><figcaption><i class="kdot" style="background:var(${KIT_COLORS[b.i % KIT_COLORS.length]})"></i>${esc(b.name)} · ${b.perLayer} por capa × ${b.layers}</figcaption>${topSVG(pal, b.rects, b.name)}</figure>`).join('');
  else renderTops(pal, o);
  // comparación por tipo de armado
  $('tblModes').innerHTML = `<thead><tr><th>Tipo</th><th class="n">${R.kit ? 'Juegos' : 'Und'}</th><th class="n">Capa×capas</th><th class="n">Alto</th><th class="n">Parih.</th><th>Rack</th></tr></thead><tbody>${STRAT_KEYS.map(k => {
    let x = null;
    if(R.kit){ const K = kitAnalyse(p, k), m = (UI.pal !== 'auto' && K.mixed.find(z => z.pal.id === UI.pal && z.n > 0)) || K.bestMixed; x = m ? { u:m.n, o:m.opt } : null; }
    else { const an = analyse(p, k), ev = UI.pal === 'auto' ? an.best : an.per.find(e => e.pallet.id === UI.pal); x = ev && ev.best.units ? { u:ev.best.units, o:ev.best } : null; }
    return `<tr class="clk${k === UI.mode ? ' sel' : ''}" data-mode="${k}"><td><b>${esc(STRATS[k].short)}</b></td><td class="n"><b>${x ? x.u : '—'}</b></td><td class="n">${x ? esc(shortBase(x.o)) : 'no entra'}</td><td class="n">${x ? fmt(x.o.totalH, 0) : '—'}</td><td class="n">${x && p.hasQty ? x.o.palletsNeeded : '—'}</td><td>${x ? rackTag(x.o.rack) : ''}</td></tr>`;
  }).join('')}</tbody>`;
  $('rules').innerHTML = stratRules(UI.mode).map(t => `<i>${esc(t)}</i>`).join('') + `<i>Rack: alto ${fmt(S.settings.rackH, 0)} · fondo ${fmt(S.settings.rackD, 0)}–${fmt(S.settings.rackDMax, 0)} · largo ${fmt(S.settings.rackL, 0)} cm</i>`;
  // comparación por parihuela
  if(R.kit){
    $('tblPallets').innerHTML = `<thead><tr><th>Parihuela</th><th class="n">Medida</th><th class="n">Juegos</th><th class="n">Parih.</th><th class="n">Alto</th><th>Rack</th></tr></thead><tbody>${R.K.mixed.map(x => x.n
      ? `<tr class="clk${x.pal.id === pal.id ? ' sel' : ''}" data-pal="${esc(x.pal.id)}"><td><b>${esc(x.pal.name)}</b> ${x === R.K.bestMixed ? '<span class="tag">Mejor</span>' : ''}</td><td class="n">${fmt(x.pal.L, 0)}×${fmt(x.pal.W, 0)}</td><td class="n"><b>${x.n}</b></td><td class="n">${p.hasQty ? x.opt.palletsNeeded : '—'}</td><td class="n">${fmt(x.opt.totalH, 0)}</td><td>${rackTag(x.opt.rack)}</td></tr>`
      : `<tr><td><b>${esc(x.pal.name)}</b> <span class="tag bad">No entra un juego</span></td><td class="n">${fmt(x.pal.L, 0)}×${fmt(x.pal.W, 0)}</td><td colspan="4"></td></tr>`).join('')}</tbody>`;
    $('oriTitle').textContent = 'Bultos del juego'; $('orientCap').textContent = 'cada bulto armado por separado';
    $('tblOrient').innerHTML = `<thead><tr><th>Bulto</th><th class="n">Al×An×La</th><th class="n">×juego</th><th class="n">Peso</th><th>Parihuela</th><th class="n">Und/parih.</th><th class="n">Parih.</th></tr></thead><tbody>${R.K.parts.map(x => `<tr><td><i class="kdot" style="background:var(${KIT_COLORS[x.i % KIT_COLORS.length]})"></i><b>${esc(x.name)}</b></td><td class="n">${fmt(x.H)}×${fmt(x.W)}×${fmt(x.L)}</td><td class="n">${x.q}</td><td class="n">${x.kg > 0 ? fmt(x.kg) + ' kg' : '<span class="tag pend">falta</span>'}</td><td>${x.best ? esc(x.best.pallet.name) : '<span class="tag bad">No cabe</span>'}</td><td class="n">${x.best ? x.best.best.units : '—'}</td><td class="n">${x.best && p.hasQty ? x.best.best.palletsNeeded : '—'}</td></tr>`).join('')}</tbody>`;
    return;
  }
  const an = R.an, bestId = an.best ? an.best.pallet.id : null;
  $('tblPallets').innerHTML = `<thead><tr><th>Parihuela</th><th class="n">Medida</th><th class="n">Und</th><th class="n">Capa×capas</th><th class="n">Parih.</th><th class="n">Alto</th><th class="n">Peso</th><th>Rack</th></tr></thead><tbody>${an.per.map(e => { const x = e.best;
    return `<tr class="clk${e.pallet.id === pal.id ? ' sel' : ''}" data-pal="${esc(e.pallet.id)}"><td><b>${esc(e.pallet.name)}</b> ${e.pallet.id === bestId ? '<span class="tag">Mejor</span>' : ''}${x.units ? '' : ' <span class="tag bad">No cabe</span>'}</td><td class="n">${fmt(e.pallet.L, 0)}×${fmt(e.pallet.W, 0)}</td><td class="n"><b>${x.units}</b></td><td class="n">${x.units ? esc(shortBase(x)) : '—'}</td><td class="n">${x.units && p.hasQty ? x.palletsNeeded : '—'}</td><td class="n">${fmt(x.totalH, 0)}</td><td class="n">${p.kg > 0 ? fmt(x.weight, 0) : '—'}</td><td>${x.units ? rackTag(x.rack) : ''}</td></tr>`; }).join('')}</tbody>`;
  $('oriTitle').textContent = 'Posiciones de la caja'; $('orientCap').textContent = `en parihuela ${pal.name} · toca para usarla`;
  $('tblOrient').innerHTML = `<thead><tr><th>Posición</th><th class="n">Base</th><th class="n">Alto</th><th class="n">Und</th><th class="n">Capa×capas</th><th>Exceso</th></tr></thead><tbody>${R.ev.options.map(x => `<tr class="clk${x.vkey === o.vkey ? ' sel' : ''}" data-ori="${esc(x.vkey)}"><td><b>${esc(x.label)}</b> ${x === R.ev.best ? '<span class="tag out">mejor</span>' : ''}</td><td class="n">${fmt(x.base[0])}×${fmt(x.base[1])}</td><td class="n">${fmt(x.h)}</td><td class="n"><b>${x.units}</b></td><td class="n">${x.units ? esc(shortBase(x)) : '—'}</td><td>${x.usesExcess ? `<span class="tag warn">⚠ ${excessTxt(x)}</span>` : '<span class="hint">dentro</span>'}</td></tr>`).join('')}</tbody>`;
}
function renderCfg(){
  if($('cCfg').contains(document.activeElement)) return;
  const pf = [['name','Nombre','text'],['L','Largo'],['W','Ancho'],['H','Alto parih.'],['maxH','Alto máx.'],['maxKg','Carga kg'],['tare','Tara kg'],['extra','Exceso cm']];
  $('cfgPal').innerHTML = `<thead><tr><th>Usar</th>${pf.map(f => `<th>${f[1]}</th>`).join('')}</tr></thead><tbody>${S.pallets.map(pl => `<tr><td><input type="checkbox" data-pl="${esc(pl.id)}" data-k="on" ${pl.on !== false ? 'checked' : ''} aria-label="Usar ${esc(pl.name)}"></td>${pf.map(f => `<td><input type="${f[2] || 'number'}" ${f[2] ? '' : 'inputmode="decimal"'} data-pl="${esc(pl.id)}" data-k="${f[0]}" value="${esc(pl[f[0]])}" aria-label="${f[1]} ${esc(pl.name)}"></td>`).join('')}</tr>`).join('')}</tbody>`;
  const sf = [['rackH','Rack: alto máx. (cm)'],['rackD','Rack: fondo estándar (cm)'],['rackDMax','Rack: fondo máx. con alerta (cm)'],['rackL','Rack: largo de viga (cm)'],['rackGap','Rack: holgura (cm)'],['safeH','Modo seguro: alto máx. (cm)'],['safeKg','Modo seguro: % del peso']];
  $('cfgSet').innerHTML = sf.map(([k, l]) => `<div class="fld"><label for="st-${k}">${l}</label><input id="st-${k}" data-s="${k}" inputmode="decimal" value="${esc(S.settings[k])}"></div>`).join('')
    + `<label class="sw" style="grid-column:1/-1"><span>Permitir exceso sobre la parihuela<small>solo en “Máxima”, siempre con alerta y dentro del rack</small></span><input type="checkbox" data-s="allowExcess" ${S.settings.allowExcess ? 'checked' : ''}></label>`
    + `<button class="btn sm danger" type="button" id="cfgReset" style="grid-column:1/-1;justify-self:start">Volver al estándar</button>`;
}

/* ================== ORQUESTACIÓN ================== */
function renderAll(){
  R = compute();
  renderModes(); renderPalSel(); renderResult();
  $('infoDot').hidden = !(R.opt && R.opt.rack && R.opt.rack.status !== 'ok') && !(R.opt && R.opt.usesExcess);
  if(UI.sec === 'info') renderInfo();
}
let rT = 0;
function later(ms = 300){ clearTimeout(rT); rT = setTimeout(renderAll, ms); }
function setSec(sec){
  UI.sec = sec;
  $('tabCalc').setAttribute('aria-selected', String(sec === 'calc')); $('tabInfo').setAttribute('aria-selected', String(sec === 'info'));
  $('s-calc').hidden = sec !== 'calc'; $('s-info').hidden = sec !== 'info';
  if(sec === 'info'){ renderInfo(); $('sumbar').hidden = true; } else { renderAll(); setTimeout(resize3D, 0); }
  const h = sec === 'info' ? '#porque' : '#calcular'; if(location.hash !== h) history.replaceState(null, '', h);
  window.scrollTo({ top:0 });
}
function fillInputs(){
  document.querySelectorAll('#s-calc [data-k]').forEach(el => { el.value = P[el.dataset.k]; el.classList.remove('bad'); });
  $('iFrag').checked = P.fragile; $('stackBox').hidden = !P.fragile;
  $('iKit').checked = P.kit; $('kitBox').hidden = !P.kit; $('qtyU').textContent = P.kit ? 'juegos' : 'und';
  $('pW').setAttribute('aria-pressed', String(P.allowW)); $('pL').setAttribute('aria-pressed', String(P.allowL));
  renderKitList();
}
function renderKitList(){
  if($('kitList').contains(document.activeElement)) return;
  $('kitList').innerHTML = P.parts.map((x, i) => `<div class="kitrow"><span class="nm">Bulto ${i + 2}</span>
    ${[['H','Alto'],['W','Ancho'],['L','Largo'],['kg','Peso'],['q','× juego']].map(([k, l]) => `<div><div class="k">${l}</div><input data-ki="${i}" data-kk="${k}" inputmode="decimal" value="${x[k] ?? ''}" aria-label="${l} del bulto ${i + 2}"></div>`).join('')}
    <button class="btn sm danger del" type="button" data-kdel="${i}" aria-label="Quitar bulto ${i + 2}">✕</button></div>`).join('');
}
function wire(){
  $('tabCalc').addEventListener('click', () => setSec('calc'));
  $('tabInfo').addEventListener('click', () => setSec('info'));
  $('goInfo').addEventListener('click', () => setSec('info'));
  $('sumGo').addEventListener('click', () => setSec('info'));
  window.addEventListener('hashchange', () => { const s = location.hash === '#porque' ? 'info' : 'calc'; if(s !== UI.sec) setSec(s); });
  $('s-calc').addEventListener('input', e => {
    const el = e.target, k = el.dataset.k; if(!k) return;
    P[k] = el.value.replace(',', '.').slice(0, 12); UI.ori = null;
    if(['H','W','L'].includes(k)){ const v = num(P[k], NaN); el.classList.toggle('bad', String(P[k]).trim() !== '' && !(v >= MIN_DIM)); }
    $('err').textContent = '';
    later();
  });
  $('iFrag').addEventListener('change', e => { P.fragile = e.target.checked; $('stackBox').hidden = !P.fragile; later(0); });
  $('iKit').addEventListener('change', e => { P.kit = e.target.checked; $('kitBox').hidden = !P.kit; $('qtyU').textContent = P.kit ? 'juegos' : 'und'; if(P.kit && !P.parts.length) P.parts.push({ H:'', W:'', L:'', kg:'', q:1 }); renderKitList(); later(0); });
  [['pW','allowW'],['pL','allowL']].forEach(([id, k]) => $(id).addEventListener('click', () => { P[k] = !P[k]; $(id).setAttribute('aria-pressed', String(P[k])); UI.ori = null; later(0); }));
  $('kitAdd').addEventListener('click', () => { if(P.parts.length >= 8){ toast('Máximo 9 bultos por juego'); return; } P.parts.push({ H:'', W:'', L:'', kg:'', q:1 }); renderKitList(); const f = $('kitList').querySelector(`[data-ki="${P.parts.length - 1}"][data-kk="H"]`); if(f) f.focus(); });
  $('kitList').addEventListener('input', e => { const i = e.target.dataset.ki, k = e.target.dataset.kk; if(i == null || !P.parts[+i]) return; const v = num(e.target.value, NaN); P.parts[+i][k] = isFinite(v) ? v : ''; later(); });
  $('kitList').addEventListener('click', e => { const d = e.target.closest('[data-kdel]'); if(!d) return; P.parts.splice(+d.dataset.kdel, 1); renderKitList(); later(0); });
  $('modes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if(!b || b.dataset.mode === UI.mode) return; UI.mode = b.dataset.mode; UI.ori = null; renderAll(); });
  $('palSel').addEventListener('change', e => { UI.pal = e.target.value; UI.ori = null; renderAll(); });
  $('btnSample').addEventListener('click', () => { P = { ...EMPTY(), H:'22', W:'46', L:'62', kg:'6.8', qty:'480' }; UI.ori = null; fillInputs(); renderAll(); });
  $('btnClear').addEventListener('click', () => { P = EMPTY(); UI.ori = null; fillInputs(); renderAll(); $('iH').focus(); });
  // Por qué: tocar filas
  $('s-info').addEventListener('click', e => {
    const m = e.target.closest('tr[data-mode]'), pl = e.target.closest('tr[data-pal]'), or = e.target.closest('tr[data-ori]');
    if(m){ UI.mode = m.dataset.mode; UI.ori = null; renderAll(); return; }
    if(pl){ UI.pal = pl.dataset.pal; UI.ori = null; renderAll(); toast(`Parihuela: ${pl.querySelector('b').textContent}`); return; }
    if(or){ UI.ori = or.dataset.ori; renderAll(); return; }
    if(e.target.id === 'cfgReset'){ S.pallets = DEF_PALLETS(); S.settings = { ...DEF_SETTINGS }; evalCache.clear(); renderAll(); renderCfg(); toast('Estándar restaurado'); }
  });
  $('cCfg').addEventListener('input', e => {
    const el = e.target;
    if(el.dataset.pl){ const pl = S.pallets.find(x => x.id === el.dataset.pl); if(!pl) return; const k = el.dataset.k;
      if(el.type === 'checkbox') pl[k] = el.checked; else if(el.type === 'text') pl[k] = el.value.slice(0, 40) || 'Parihuela';
      else { const v = num(el.value, NaN); if(!isFinite(v) || v < 0) return; pl[k] = k === 'extra' ? Math.min(30, v) : v; } }
    else if(el.dataset.s){ const k = el.dataset.s;
      if(el.type === 'checkbox') S.settings[k] = el.checked ? 1 : 0;
      else { const v = num(el.value, NaN); if(!isFinite(v) || v <= 0) return; S.settings[k] = k === 'safeKg' ? Math.min(100, v) : v; }
      if(S.settings.rackDMax < S.settings.rackD) S.settings.rackDMax = S.settings.rackD; }
    else return;
    evalCache.clear(); later(350);
  });
  $('cCfg').addEventListener('change', () => { if(!$('cCfg').contains(document.activeElement)) renderCfg(); });
  $('btn3D').addEventListener('click', () => enable3D().then(() => { $('zoomBox').hidden = !T.ok; }));
  $('zIn').addEventListener('click', () => { if(T.ok){ T.dist = Math.max(0.6, T.dist * 0.82); cam(); } });
  $('zOut').addEventListener('click', () => { if(T.ok){ T.dist = Math.min(14, T.dist * 1.22); cam(); } });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { last3D = null; renderAll(); });
}

wire(); fillInputs();
setSec(location.hash === '#porque' ? 'info' : 'calc');
})();

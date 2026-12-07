/* Calculadora de Parihuelas · interfaz. Depende de js/data.js y js/engine.js. */
(function () {
  'use strict';

  const Engine = window.PalletEngine;
  const DATA = window.PALLET_DATA || { settings: {}, pallets: [], products: [] };
  const STATE_KEY = 'calc-parihuelas:estado:v1';
  const MINE_KEY = 'calc-parihuelas:mis-productos:v1';
  const LIMIT_TXT = {
    altura: 'la altura máxima', peso: 'el peso máximo de la parihuela',
    apilamiento: 'las cajas que soporta encima (frágil)', base: 'la base: la caja no entra',
  };

  /* ---------- utilidades ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, def = NaN) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : def; };
  const fmt = (n, d = 1) => Number.isFinite(n) ? (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('es-PE', { maximumFractionDigits: d }) : '—';
  const pct = (n) => Number.isFinite(n) ? Math.round(n * 100) + '%' : '—';
  const cssVar = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const uid = () => Math.random().toString(36).slice(2, 9);
  const storage = {
    get(key, def) { try { const v = JSON.parse(localStorage.getItem(key)); return v ?? def; } catch (e) { return def; } },
    set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* almacenamiento bloqueado: se sigue sin recordar */ } },
  };
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 2400); }

  /* ---------- datos ---------- */
  function normBox(d) {
    return {
      name: String(d.name || '').slice(0, 120), sku: String(d.sku || '').slice(0, 60),
      L: num(d.L), W: num(d.W), H: num(d.H), kg: num(d.kg, 0), qty: Math.round(num(d.qty, 1)),
      upright: !!d.upright, fragile: !!d.fragile, maxStack: Math.max(0, Math.round(num(d.maxStack, 0))),
    };
  }
  function normPallet(d, i) {
    return {
      id: String(d.id || 'pal-' + i), name: String(d.name || 'Parihuela ' + (i + 1)),
      L: num(d.L), W: num(d.W), H: num(d.H, 15), maxH: num(d.maxH, 180), maxKg: num(d.maxKg, 1000), tare: num(d.tare, 25),
    };
  }
  const PRESET_PALLETS = (DATA.pallets || []).map(normPallet).filter((p) => Engine.validatePallet(p).length === 0);
  const PRESET_PRODUCTS = (DATA.products || []).map(normBox).filter((b) => Engine.validateBox(b).length === 0);
  let mine = storage.get(MINE_KEY, []).filter((p) => p && p.id).map((p) => ({ id: String(p.id), ...normBox(p) }));

  const saved = storage.get(STATE_KEY, {});
  const state = {
    productKey: saved.productKey || (PRESET_PRODUCTS.length ? 'p:0' : 'free'),
    box: saved.box ? normBox(saved.box) : (PRESET_PRODUCTS[0] ? { ...PRESET_PRODUCTS[0] } : normBox({ L: 40, W: 30, H: 30, kg: 8, qty: 100 })),
    palletMode: saved.palletMode || 'auto',
    custom: saved.custom ? normPallet({ ...saved.custom, id: 'custom', name: 'Personalizada' }, 0) : normPallet({ id: 'custom', name: 'Personalizada', L: 120, W: 100, H: 15, maxH: 180, maxKg: 1000, tare: 25 }, 0),
    excessCm: Number.isFinite(saved.excessCm) ? saved.excessCm : Math.max(0, Math.min(30, num((DATA.settings || {}).excessCm, 0))),
    view: null, // fila elegida en las tablas: { palletId, optionId }
  };
  if (Engine.validateBox(state.box).length) state.box = normBox({ L: 40, W: 30, H: 30, kg: 8, qty: 100 });
  const persist = () => storage.set(STATE_KEY, { productKey: state.productKey, box: state.box, palletMode: state.palletMode, custom: state.custom, excessCm: state.excessCm });

  function palletsInUse() {
    const list = [...PRESET_PALLETS];
    if (state.palletMode === 'custom' && Engine.validatePallet(state.custom).length === 0) list.push(state.custom);
    return list;
  }

  /* ---------- cálculo ---------- */
  function compute() {
    const box = state.box;
    const pallets = palletsInUse();
    const cmp = Engine.compare(box, pallets, { excessCm: state.excessCm });
    let ev = state.palletMode === 'auto' ? cmp.best : cmp.results.find((r) => r.pallet.id === state.palletMode) || null;
    let opt = ev ? ev.best : null;
    if (state.view) {
      const vEv = cmp.results.find((r) => r.pallet.id === state.view.palletId);
      const vOpt = vEv && vEv.options.find((o) => o.id === state.view.optionId);
      if (vEv && vOpt) { ev = vEv; opt = vOpt; }
    }
    return { box, cmp, ev, opt };
  }

  /* ---------- formulario ---------- */
  const BOX_FIELDS = ['name', 'L', 'W', 'H', 'kg', 'qty', 'maxStack'];
  function fillBoxForm() {
    BOX_FIELDS.forEach((k) => { $(k).value = state.box[k] ?? ''; $(k).removeAttribute('aria-invalid'); });
    $('upright').checked = state.box.upright; $('fragile').checked = state.box.fragile;
    $('stackBox').hidden = !state.box.fragile; $('boxErr').textContent = '';
  }
  function readBoxForm() {
    const box = normBox({
      name: $('name').value.trim(), sku: state.box.sku, L: $('L').value, W: $('W').value, H: $('H').value,
      kg: $('kg').value === '' ? 0 : $('kg').value, qty: $('qty').value, upright: $('upright').checked,
      fragile: $('fragile').checked, maxStack: $('maxStack').value === '' ? 0 : $('maxStack').value,
    });
    ['L', 'W', 'H'].forEach((k) => $(k).setAttribute('aria-invalid', String(!(box[k] > 0))));
    $('qty').setAttribute('aria-invalid', String(!(box.qty >= 1)));
    return box;
  }
  function renderProductSelect() {
    const presets = PRESET_PRODUCTS.map((p, i) => `<option value="p:${i}">${esc(p.name)}${p.sku ? ' · ' + esc(p.sku) : ''}</option>`).join('');
    const own = mine.map((p) => `<option value="m:${esc(p.id)}">${esc(p.name)}</option>`).join('');
    $('product').innerHTML = `<option value="free">— Medidas libres —</option>`
      + (presets ? `<optgroup label="Preestablecidos">${presets}</optgroup>` : '')
      + (own ? `<optgroup label="Mis productos (este navegador)">${own}</optgroup>` : '');
    if (![...$('product').options].some((o) => o.value === state.productKey)) state.productKey = 'free';
    $('product').value = state.productKey;
    $('btnRemove').hidden = !state.productKey.startsWith('m:');
    $('btnExport').hidden = mine.length === 0;
  }
  function renderPalletSelect() {
    $('pallet').innerHTML = `<option value="auto">Automática (la mejor)</option>`
      + PRESET_PALLETS.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} · ${fmt(p.L, 0)}×${fmt(p.W, 0)}</option>`).join('')
      + `<option value="custom">Personalizada…</option>`;
    if (![...$('pallet').options].some((o) => o.value === state.palletMode)) state.palletMode = 'auto';
    $('pallet').value = state.palletMode;
    $('customPallet').hidden = state.palletMode !== 'custom';
    const c = state.custom;
    $('pL').value = c.L; $('pW').value = c.W; $('pH').value = c.H; $('pMaxH').value = c.maxH; $('pMaxKg').value = c.maxKg; $('pTare').value = c.tare;
    $('excess').value = state.excessCm;
  }

  /* ---------- resultado ---------- */
  const excessTxt = (o) => `+${fmt(o.excess[0])} cm de largo · +${fmt(o.excess[1])} cm de ancho`;
  const excessCell = (o) => o.usesExcess ? `<span class="tag warn">⚠ +${fmt(o.excessMax)} cm</span>` : '<span class="hint">dentro</span>';

  function renderResult(res) {
    const { box, cmp, ev, opt } = res;
    const out = $('result');
    if (!ev || !opt || opt.units === 0) {
      const why = state.palletMode === 'custom' && Engine.validatePallet(state.custom).length ? 'Revisa las medidas de la parihuela personalizada.' : 'La caja no entra en la parihuela con estas medidas. Prueba otra parihuela, permite exceso o revisa las medidas.';
      out.innerHTML = `<div><div class="eyebrow">Sin armado posible</div><h2>No entra ninguna caja</h2></div><div class="note bad">${why}</div>`;
      $('tops').innerHTML = '<div class="empty">Sin patrón que mostrar.</div>';
      renderTables(res); draw3D(null); return;
    }
    const pal = ev.pallet;
    const isAutoBest = cmp.best && cmp.best.pallet.id === pal.id && cmp.best.best.id === opt.id;
    const notes = [];
    if (opt.usesExcess) {
      const strict = ev.options.filter((o) => !o.usesExcess).reduce((a, b) => (!a || b.units > a.units ? b : a), null);
      notes.push(`<div class="note warn"><b>⚠ Sobresale de la parihuela:</b> la carga mide ${fmt(opt.footprint[0])}×${fmt(opt.footprint[1])} cm sobre ${fmt(pal.L, 0)}×${fmt(pal.W, 0)} (${excessTxt(opt)}; ≈${fmt(opt.excess[0] / 2)} y ${fmt(opt.excess[1] / 2)} cm por lado). Ganas ${opt.units - (strict ? strict.units : 0)} und frente al armado dentro de la medida${strict && strict.units ? ` (${strict.units} und)` : ''}. Úsalo solo donde haya espacio y asegura con stretch film y esquineros.</div>`);
    }
    notes.push(`<div class="note">Límite: ${LIMIT_TXT[opt.limit]}. ${opt.mixed ? 'Patrón trabado: arma las capas pares giradas 180° respecto a las impares.' : 'Patrón en columna: cajas alineadas capa sobre capa.'}</div>`);
    if (opt.key !== 'H') notes.push(`<div class="note">La caja va ${opt.label.toLowerCase()}. Si el producto no se puede acostar, marca “Este lado arriba”.</div>`);
    if (box.fragile && opt.mixed) notes.push('<div class="note">Frágil en patrón trabado: usa separadores de cartón entre capas.</div>');

    out.innerHTML = `
      <div>
        <div class="eyebrow">${isAutoBest ? 'Mejor opción' : 'Opción elegida'} · Parihuela ${esc(pal.name)} ${fmt(pal.L, 0)}×${fmt(pal.W, 0)}${opt.usesExcess ? ' · <span class="tag warn">⚠ con exceso</span>' : ''}</div>
        <h2>${opt.units} cajas por parihuela</h2>
        <p class="sub">${box.name ? esc(box.name) + ' · ' : ''}caja ${fmt(opt.base[0])}×${fmt(opt.base[1])} de base, ${opt.label.toLowerCase()} · ${opt.mixed ? 'trabado' : 'en columna'}${!isAutoBest && cmp.best ? ` · la mejor es ${esc(cmp.best.pallet.name)} con ${cmp.best.best.units} und` : ''}</p>
      </div>
      <div class="big-nums">
        <div><b>${opt.perLayer}</b><span>por capa</span></div>
        <div><b>${opt.layers}</b><span>capa${opt.layers === 1 ? '' : 's'}</span></div>
        <div><b>${opt.palletsNeeded}</b><span>parihuela${opt.palletsNeeded === 1 ? '' : 's'} para ${box.qty} und</span></div>
      </div>
      <div class="kpis">
        <div class="kpi"><div class="k">Última parihuela</div><div class="v">${opt.lastUnits} <small>und</small></div></div>
        <div class="kpi"><div class="k">Altura total</div><div class="v">${fmt(opt.totalH)} <small>/ ${fmt(pal.maxH, 0)} cm</small></div></div>
        <div class="kpi"><div class="k">Peso por parihuela</div><div class="v">${fmt(opt.weight, 0)} <small>/ ${fmt(pal.maxKg, 0)} kg</small></div></div>
        <div class="kpi"><div class="k">Uso de base</div><div class="v">${pct(opt.areaUtil)}</div></div>
        <div class="kpi"><div class="k">Uso de volumen</div><div class="v">${pct(opt.volUtil)}</div></div>
      </div>
      ${notes.join('')}`;
    renderTops(pal, opt);
    renderTables(res);
    $('v3dCap').textContent = `${opt.units} cajas${opt.usesExcess ? ' · en rojo las que sobresalen' : ''}`;
    draw3D({ pal, opt });
  }

  function renderTables({ cmp, ev, opt }) {
    const bestId = cmp.best ? cmp.best.pallet.id : null;
    $('tblPallets').innerHTML = `<thead><tr><th>Parihuela</th><th class="n">Medida</th><th>Orientación</th><th class="n">Por capa</th><th class="n">Capas</th><th class="n">Und</th><th class="n">Parihuelas</th><th class="n">Alto</th><th class="n">Peso</th><th>Exceso</th></tr></thead><tbody>${
      cmp.results.map((r) => {
        const o = r.best;
        return `<tr class="clk${ev && r.pallet.id === ev.pallet.id ? ' sel' : ''}" data-pal="${esc(r.pallet.id)}" data-opt="${o.id}">
          <td><b>${esc(r.pallet.name)}</b> ${r.pallet.id === bestId ? '<span class="tag">Mejor</span>' : ''}${o.units === 0 ? '<span class="tag bad">No cabe</span>' : ''}</td>
          <td class="n">${fmt(r.pallet.L, 0)}×${fmt(r.pallet.W, 0)}</td><td>${o.label}</td><td class="n">${o.perLayer}</td><td class="n">${o.layers}</td>
          <td class="n"><b>${o.units}</b></td><td class="n">${Number.isFinite(o.palletsNeeded) ? o.palletsNeeded : '—'}</td>
          <td class="n">${fmt(o.totalH)}</td><td class="n">${fmt(o.weight, 0)}</td><td>${o.units ? excessCell(o) : ''}</td></tr>`;
      }).join('')}</tbody>`;
    if (!ev) { $('tblOrient').innerHTML = ''; $('orientCap').textContent = ''; return; }
    $('orientCap').textContent = `en ${ev.pallet.name}`;
    $('tblOrient').innerHTML = `<thead><tr><th>Orientación</th><th class="n">Base</th><th class="n">Alto</th><th class="n">Por capa</th><th class="n">Capas</th><th class="n">Und</th><th class="n">Uso base</th><th>Patrón</th><th>Exceso</th></tr></thead><tbody>${
      ev.options.map((o) => `<tr class="clk${opt && o.id === opt.id ? ' sel' : ''}" data-pal="${esc(ev.pallet.id)}" data-opt="${o.id}">
        <td><b>${o.label}</b> ${o === ev.best ? '<span class="tag out">mejor aquí</span>' : ''}</td>
        <td class="n">${fmt(o.base[0])}×${fmt(o.base[1])}</td><td class="n">${fmt(o.h)}</td><td class="n">${o.perLayer}</td><td class="n">${o.layers}</td>
        <td class="n"><b>${o.units}</b></td><td class="n">${pct(o.areaUtil)}</td><td>${o.perLayer ? (o.mixed ? 'Trabado' : 'Columna') : '—'}</td><td>${o.units ? excessCell(o) : ''}</td></tr>`).join('')
    }</tbody>${state.box.upright ? '<tfoot><tr><td colspan="9" class="hint">Solo se evalúa “alto hacia arriba” porque está marcado “Este lado arriba”.</td></tr></tfoot>' : ''}`;
  }

  /* ---------- vista superior ---------- */
  const mirror = (r, pal) => ({ x: Engine.toMm(pal.L) - r.x - r.w, y: Engine.toMm(pal.W) - r.y - r.d, w: r.w, d: r.d });
  const isOut = (r, pal) => r.x < -0.5 || r.y < -0.5 || r.x + r.w > Engine.toMm(pal.L) + 0.5 || r.y + r.d > Engine.toMm(pal.W) + 0.5;
  function topSVG(pal, rects, title) {
    const ex = state.excessCm / 2, m = 6 + ex, boards = 7, bw = pal.L / (boards * 1.6);
    let s = `<svg viewBox="${-m} ${-m} ${pal.L + 2 * m} ${pal.W + 2 * m}" role="img" aria-label="${esc(title)}">`;
    if (ex > 0) s += `<rect x="${-ex}" y="${-ex}" width="${pal.L + 2 * ex}" height="${pal.W + 2 * ex}" fill="none" stroke="var(--warn)" stroke-width="0.4" stroke-dasharray="1.5 1.2"/>`;
    s += `<rect x="0" y="0" width="${pal.L}" height="${pal.W}" fill="var(--surface-2)" stroke="var(--wood)" stroke-width="0.6"/>`;
    for (let i = 0; i < boards; i++) s += `<rect x="${i * (pal.L - bw) / (boards - 1)}" y="0" width="${bw}" height="${pal.W}" fill="var(--wood)" opacity="0.55"/>`;
    const w0 = rects[0] ? rects[0].w : 0;
    rects.forEach((r, i) => {
      const out = isOut(r, pal);
      s += `<rect x="${r.x / 10 + 0.4}" y="${r.y / 10 + 0.4}" width="${r.w / 10 - 0.8}" height="${r.d / 10 - 0.8}" fill="${r.w === w0 ? 'var(--kraft)' : 'var(--kraft-2)'}" stroke="${out ? 'var(--bad)' : '#2A1E10'}" stroke-width="${out ? 0.9 : 0.35}" rx="0.6"/>`;
      if (r.w >= 120 && r.d >= 80) s += `<text x="${r.x / 10 + r.w / 20}" y="${r.y / 10 + r.d / 20}" font-size="${Math.min(r.w, r.d) / 40}" text-anchor="middle" dominant-baseline="central" fill="#2A1E10" font-family="IBM Plex Mono, monospace">${i + 1}</text>`;
    });
    s += `<text x="${pal.L / 2}" y="${-m / 2 + 0.5}" font-size="3.4" text-anchor="middle" fill="var(--muted)" font-family="IBM Plex Mono, monospace">${fmt(pal.L, 0)} cm</text>`;
    s += `<text x="${-m / 2 + 0.5}" y="${pal.W / 2}" font-size="3.4" text-anchor="middle" fill="var(--muted)" font-family="IBM Plex Mono, monospace" transform="rotate(-90 ${-m / 2 + 0.5} ${pal.W / 2})">${fmt(pal.W, 0)} cm</text>`;
    return s + '</svg>';
  }
  function renderTops(pal, opt) {
    const even = opt.mixed ? opt.rects.map((r) => mirror(r, pal)) : opt.rects;
    $('tops').innerHTML = `<figure><figcaption>Capas impares (1, 3, 5…)</figcaption>${topSVG(pal, opt.rects, 'Capa impar')}</figure>`
      + `<figure><figcaption>Capas pares${opt.mixed ? ' · giradas 180°' : ' · iguales'}</figcaption>${topSVG(pal, even, 'Capa par')}</figure>`;
  }

  /* ---------- 3D (opcional: si three.js no carga, el resto funciona igual) ---------- */
  const T = { ok: typeof window.THREE !== 'undefined', last: null };
  function init3D() {
    if (!T.ok) { $('threeWrap').innerHTML = '<div class="three-fallback">Vista 3D no disponible sin conexión. El patrón por capa sigue funcionando.</div>'; return; }
    const THREE = window.THREE, cv = $('c3d');
    try { T.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); }
    catch (e) { T.ok = false; $('threeWrap').innerHTML = '<div class="three-fallback">Este navegador no soporta la vista 3D.</div>'; return; }
    T.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    T.scene = new THREE.Scene(); T.group = new THREE.Group(); T.scene.add(T.group);
    T.camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
    T.scene.add(new THREE.AmbientLight(0xffffff, 0.62));
    const d1 = new THREE.DirectionalLight(0xffffff, 0.65); d1.position.set(3, 5, 4); T.scene.add(d1);
    const d2 = new THREE.DirectionalLight(0xffffff, 0.25); d2.position.set(-4, 2, -3); T.scene.add(d2);
    T.ay = 0.8; T.ax = 0.5; T.dist = 3.2; T.target = new THREE.Vector3();
    let drag = false, lx = 0, ly = 0;
    cv.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); });
    const end = () => { drag = false; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      T.ay -= (e.clientX - lx) * 0.007; T.ax = Math.max(0.05, Math.min(1.45, T.ax + (e.clientY - ly) * 0.007));
      lx = e.clientX; ly = e.clientY; camera3D();
    });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); T.dist = Math.max(0.6, Math.min(12, T.dist * (1 + e.deltaY * 0.0012))); camera3D(); }, { passive: false });
    if ('ResizeObserver' in window) new ResizeObserver(resize3D).observe($('threeWrap'));
    else window.addEventListener('resize', resize3D);
  }
  function resize3D() {
    if (!T.ok) return;
    const w = $('threeWrap').clientWidth, h = $('threeWrap').clientHeight;
    if (!w || !h) return;
    T.renderer.setSize(w, h, false); T.camera.aspect = w / h; T.camera.updateProjectionMatrix(); paint3D();
  }
  function camera3D() {
    const c = T.camera, t = T.target;
    c.position.set(t.x + T.dist * Math.sin(T.ay) * Math.cos(T.ax), t.y + T.dist * Math.sin(T.ax), t.z + T.dist * Math.cos(T.ay) * Math.cos(T.ax));
    c.lookAt(t); paint3D();
  }
  let raf = 0;
  function paint3D() { if (!T.ok || raf) return; raf = requestAnimationFrame(() => { raf = 0; T.renderer.render(T.scene, T.camera); }); }
  function draw3D(data) {
    if (!T.ok) return;
    const THREE = window.THREE;
    const sig = data ? JSON.stringify([data.pal, data.opt.id, data.opt.units, data.opt.rects.length]) : 'none';
    if (sig === T.last) return; T.last = sig;
    T.renderer.setClearColor(new THREE.Color(cssVar('--surface-2') || '#EEF1EF'), 1);
    while (T.group.children.length) {
      const o = T.group.children.pop();
      o.traverse((n) => { if (n.geometry) n.geometry.dispose(); if (n.material) n.material.dispose(); });
    }
    if (!data) { paint3D(); return; }
    const { pal, opt } = data;
    const L = pal.L / 100, W = pal.W / 100, PH = pal.H / 100;
    const wood = new THREE.Color(cssVar('--wood') || '#9C6B3D');
    const box = (w, h, d, color) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x2a1e10 })));
      return m;
    };
    const runH = PH * 0.62, deckH = PH - runH;
    [-1, 0, 1].forEach((i) => { const r = box(L, runH, W * 0.12, wood); r.position.set(0, runH / 2, i * (W / 2 - W * 0.06)); T.group.add(r); });
    const boards = 7, bw = L / (boards * 1.6);
    for (let i = 0; i < boards; i++) { const b = box(bw, deckH, W, wood); b.position.set(-L / 2 + bw / 2 + i * (L - bw) / (boards - 1), runH + deckH / 2, 0); T.group.add(b); }
    const kA = new THREE.Color(cssVar('--kraft') || '#C8A06A'), kB = new THREE.Color(cssVar('--kraft-2') || '#A97C45');
    const kOut = kA.clone().lerp(new THREE.Color(cssVar('--bad') || '#B8322A'), 0.45);
    const w0 = opt.rects[0] ? opt.rects[0].w : 0, hBox = opt.h / 100;
    let placed = 0;
    for (let ly = 0; ly < opt.layers && placed < opt.units; ly++) {
      const rs = opt.mixed && ly % 2 === 1 ? opt.rects.map((r) => mirror(r, pal)) : opt.rects;
      for (const r of rs) {
        if (placed >= opt.units) break;
        const b = box(r.w / 1000 - 0.004, hBox - 0.004, r.d / 1000 - 0.004, isOut(r, pal) ? kOut : (r.w === w0 ? kA : kB));
        b.position.set(r.x / 1000 - L / 2 + r.w / 2000, PH + ly * hBox + hBox / 2, r.y / 1000 - W / 2 + r.d / 2000);
        T.group.add(b); placed++;
      }
    }
    const gc = new THREE.Color(cssVar('--line') || '#CBD2CD');
    const grid = new THREE.GridHelper(Math.max(L, W) * 3, 18, gc, gc); grid.position.y = -0.001; T.group.add(grid);
    const H = PH + opt.loadH / 100;
    T.target.set(0, H * 0.45, 0); T.dist = Math.max(L, W, H) * 2.3;
    resize3D(); camera3D();
  }

  /* ---------- orquestación ---------- */
  let last = null;
  function update() {
    last = compute();
    renderResult(last);
    persist();
  }
  let timer = 0;
  const updateSoon = () => { clearTimeout(timer); timer = setTimeout(update, 120); };

  function summaryText() {
    if (!last || !last.opt || !last.opt.units) return 'Sin armado posible con estas medidas.';
    const { box, ev, opt } = last;
    return [
      `${box.name || 'Caja'} ${fmt(box.L)}×${fmt(box.W)}×${fmt(box.H)} cm, ${fmt(box.kg)} kg · ${box.qty} und`,
      `Parihuela ${ev.pallet.name} ${fmt(ev.pallet.L, 0)}×${fmt(ev.pallet.W, 0)}: ${opt.perLayer} por capa × ${opt.layers} capas = ${opt.units} und (${opt.label.toLowerCase()}, ${opt.mixed ? 'trabado' : 'en columna'})`,
      `Parihuelas: ${opt.palletsNeeded}${opt.lastUnits !== opt.units ? ` (la última con ${opt.lastUnits} und)` : ''} · alto ${fmt(opt.totalH)} cm · ${fmt(opt.weight, 0)} kg c/u`,
      ...(opt.usesExcess ? [`⚠ Sobresale: ${excessTxt(opt)}`] : []),
    ].join('\n');
  }
  async function copyText(text, okMsg) {
    try { await navigator.clipboard.writeText(text); toast(okMsg); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove(); toast(ok ? okMsg : 'No se pudo copiar');
    }
  }
  function exportMine() {
    const lines = mine.map((p) => `    { sku: ${JSON.stringify(p.sku || '')}, name: ${JSON.stringify(p.name)}, L: ${p.L}, W: ${p.W}, H: ${p.H}, kg: ${p.kg}, qty: ${p.qty}, upright: ${p.upright}, fragile: ${p.fragile}, maxStack: ${p.maxStack} },`);
    return lines.join('\n');
  }

  function wire() {
    $('product').addEventListener('change', (e) => {
      const v = e.target.value; state.productKey = v; state.view = null;
      if (v.startsWith('p:')) state.box = { ...PRESET_PRODUCTS[+v.slice(2)] };
      else if (v.startsWith('m:')) { const p = mine.find((x) => x.id === v.slice(2)); if (p) state.box = normBox(p); }
      fillBoxForm(); renderProductSelect(); update();
    });
    $('boxForm').addEventListener('submit', (e) => e.preventDefault());
    $('boxForm').addEventListener('input', (e) => {
      // Al cambiar medidas de un producto elegido, el nombre ya no le corresponde.
      if (state.productKey !== 'free' && e.target.id !== 'name') { $('name').value = ''; state.box.sku = ''; }
      const box = readBoxForm();
      $('stackBox').hidden = !box.fragile;
      const errors = Engine.validateBox(box);
      $('boxErr').textContent = errors.join(' ');
      if (errors.length) return;            // se mantiene el último resultado válido
      state.box = box; state.view = null;
      if (state.productKey !== 'free') { state.productKey = 'free'; renderProductSelect(); }
      updateSoon();
    });
    $('btnSave').addEventListener('click', () => {
      const box = readBoxForm();
      const errors = Engine.validateBox(box);
      if (errors.length) { $('boxErr').textContent = errors.join(' '); return; }
      if (!box.name) { box.name = `Caja ${fmt(box.L)}×${fmt(box.W)}×${fmt(box.H)}`; $('name').value = box.name; }
      const existing = mine.find((p) => p.name.toLowerCase() === box.name.toLowerCase());
      const item = { id: existing ? existing.id : uid(), ...box };
      mine = existing ? mine.map((p) => (p.id === item.id ? item : p)) : [...mine, item];
      mine.sort((a, b) => a.name.localeCompare(b.name, 'es'));
      storage.set(MINE_KEY, mine);
      state.box = box; state.productKey = 'm:' + item.id;
      renderProductSelect(); persist(); toast(existing ? 'Producto actualizado' : 'Guardado en mis productos');
    });
    $('btnRemove').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = '¿Seguro? Toca otra vez'; setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'Quitar de mis productos'; }, 3000); return; }
      delete btn.dataset.armed; btn.textContent = 'Quitar de mis productos';
      const id = state.productKey.slice(2);
      mine = mine.filter((p) => p.id !== id); storage.set(MINE_KEY, mine);
      state.productKey = 'free'; renderProductSelect(); persist(); toast('Quitado (las medidas siguen en pantalla)');
    });
    $('btnExport').addEventListener('click', () => copyText(exportMine(), 'Copiado: pégalo dentro de products en js/data.js'));

    $('pallet').addEventListener('change', (e) => { state.palletMode = e.target.value; state.view = null; renderPalletSelect(); update(); });
    $('customPallet').addEventListener('input', () => {
      const c = normPallet({ id: 'custom', name: 'Personalizada', L: $('pL').value, W: $('pW').value, H: $('pH').value, maxH: $('pMaxH').value, maxKg: $('pMaxKg').value, tare: $('pTare').value }, 0);
      const errors = Engine.validatePallet(c);
      $('palErr').textContent = errors.join(' ');
      if (errors.length) return;
      state.custom = c; state.view = null; updateSoon();
    });
    $('excess').addEventListener('input', (e) => {
      const v = num(e.target.value);
      if (!Number.isFinite(v) || v < 0 || v > 30) { $('palErr').textContent = 'El exceso va de 0 a 30 cm.'; return; }
      $('palErr').textContent = ''; state.excessCm = v; state.view = null; updateSoon();
    });

    ['tblPallets', 'tblOrient'].forEach((id) => $(id).addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-pal]'); if (!tr) return;
      state.view = { palletId: tr.dataset.pal, optionId: tr.dataset.opt }; update();
    }));
    $('btnCopy').addEventListener('click', () => copyText(summaryText(), 'Resultado copiado'));
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onTheme = () => { T.last = null; if (last) renderResult(last); };
      if (mq.addEventListener) mq.addEventListener('change', onTheme);
    }
  }

  if (!Engine) { document.body.insertAdjacentHTML('afterbegin', '<p class="err">No se cargó js/engine.js. Revisa que los archivos estén en su carpeta.</p>'); return; }
  init3D();
  renderProductSelect();
  renderPalletSelect();
  fillBoxForm();
  wire();
  update();
})();

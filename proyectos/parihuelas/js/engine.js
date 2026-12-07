/**
 * Motor de paletizado (sin dependencias).
 * Calcula el mejor armado de cajas iguales sobre una parihuela:
 * patrón por capa (cortes guillotina con orientaciones mixtas), capas, unidades y alertas de exceso.
 * Funciona en el navegador (window.PalletEngine) y en Node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PalletEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ORIENT_LABEL = { H: 'Alto hacia arriba', W: 'Acostada de lado', L: 'Parada de punta' };
  const MAX_STATES = 9000;   // límite de la programación dinámica; por encima se usa la heurística de bloques
  const CACHE_LIMIT = 300;

  // Se trabaja en milímetros enteros para evitar errores de coma flotante.
  const toMm = (cm) => Math.round(cm * 10);

  /** Posiciones alcanzables combinando largos a y b (patrones normales). */
  function normals(length, a, b) {
    const set = new Set([0]);
    for (let i = 0; i * a <= length; i++) {
      for (let j = 0; i * a + j * b <= length; j++) set.add(i * a + j * b);
    }
    return [...set].sort((x, y) => x - y);
  }

  /** Mayor valor del arreglo ordenado que no supera v. */
  function floorIn(sorted, v) {
    let lo = 0, hi = sorted.length - 1, res = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] <= v) { res = sorted[mid]; lo = mid + 1; } else hi = mid - 1;
    }
    return res;
  }

  function gridRects(x, y, ox, oy, a, b, out) {
    const nx = Math.floor(x / a), ny = Math.floor(y / b);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.push({ x: ox + i * a, y: oy + j * b, w: a, d: b });
  }

  /** Heurística para cajas muy pequeñas: rejilla simple o dos bloques con orientaciones distintas. */
  function twoBlock(X, Y, a, b) {
    let best = { n: -1, rects: [] };
    const tryPattern = (build) => { const out = []; build(out); if (out.length > best.n) best = { n: out.length, rects: out }; };
    tryPattern((o) => gridRects(X, Y, 0, 0, a, b, o));
    tryPattern((o) => gridRects(X, Y, 0, 0, b, a, o));
    for (let k = 1; k * a <= X; k++) tryPattern((o) => { gridRects(k * a, Y, 0, 0, a, b, o); gridRects(X - k * a, Y, k * a, 0, b, a, o); });
    for (let k = 1; k * b <= Y; k++) tryPattern((o) => { gridRects(X, k * b, 0, 0, a, b, o); gridRects(X, Y - k * b, 0, k * b, b, a, o); });
    return best;
  }

  /**
   * Mejor patrón de una capa: rectángulo X×Y (mm) lleno de cajas a×b (mm), girables 90°.
   * Programación dinámica sobre cortes guillotina en posiciones normales.
   */
  function layerPattern(X, Y, a, b) {
    if (a <= 0 || b <= 0 || X < Math.min(a, b) || Y < Math.min(a, b)) return { n: 0, rects: [] };
    const NX = normals(X, a, b), NY = normals(Y, a, b);
    if (NX.length * NY.length > MAX_STATES) return twoBlock(X, Y, a, b);

    const memo = new Map();
    const fx = (v) => floorIn(NX, v), fy = (v) => floorIn(NY, v);

    function solve(x, y) {
      const key = x * 100003 + y;
      const hit = memo.get(key);
      if (hit) return hit;
      const g1 = Math.floor(x / a) * Math.floor(y / b);
      const g2 = Math.floor(x / b) * Math.floor(y / a);
      let best = g1 >= g2 ? { n: g1, t: 'grid', rot: false } : { n: g2, t: 'grid', rot: true };
      const upper = Math.floor((x * y) / (a * b));
      if (best.n < upper) {
        for (const c of NX) {
          if (c === 0) continue;
          if (c * 2 > x) break;
          const n = solve(c, y).n + solve(fx(x - c), y).n;
          if (n > best.n) { best = { n, t: 'v', c }; if (n === upper) break; }
        }
      }
      if (best.n < upper) {
        for (const c of NY) {
          if (c === 0) continue;
          if (c * 2 > y) break;
          const n = solve(x, c).n + solve(x, fy(y - c)).n;
          if (n > best.n) { best = { n, t: 'h', c }; if (n === upper) break; }
        }
      }
      memo.set(key, best);
      return best;
    }

    function place(x, y, ox, oy, out) {
      const node = solve(x, y);
      if (node.n === 0) return;
      if (node.t === 'grid') return node.rot ? gridRects(x, y, ox, oy, b, a, out) : gridRects(x, y, ox, oy, a, b, out);
      if (node.t === 'v') { place(node.c, y, ox, oy, out); place(fx(x - node.c), y, ox + node.c, oy, out); }
      else { place(x, node.c, ox, oy, out); place(x, fy(y - node.c), ox, oy + node.c, out); }
    }

    const rects = [];
    place(fx(X), fy(Y), 0, 0, rects);
    return { n: rects.length, rects };
  }

  function orientations(box) {
    const list = [{ key: 'H', base: [box.L, box.W], h: box.H }];
    if (!box.upright) {
      list.push({ key: 'W', base: [box.L, box.H], h: box.W });
      list.push({ key: 'L', base: [box.W, box.H], h: box.L });
    }
    return list;
  }

  /** Armado de una orientación sobre un área útil X×Y (cm). */
  function buildOption(box, pallet, o, X, Y) {
    const loadMax = pallet.maxH - pallet.H;
    const pat = layerPattern(toMm(X), toMm(Y), toMm(o.base[0]), toMm(o.base[1]));
    const perLayer = pat.n;
    const layersByHeight = loadMax > 0 ? Math.max(0, Math.floor((loadMax + 1e-6) / o.h)) : 0;
    const layersByStack = box.fragile ? Math.max(0, Math.floor(box.maxStack || 0)) + 1 : Infinity;
    const maxLayers = Math.min(layersByHeight, layersByStack);
    const byWeight = box.kg > 0 ? Math.max(0, Math.floor((pallet.maxKg - pallet.tare) / box.kg)) : Infinity;
    const units = Math.max(0, Math.min(perLayer * maxLayers, byWeight));

    let limit = 'altura';
    if (perLayer === 0) limit = 'base';
    else if (layersByHeight === 0) limit = 'altura';
    else if (units < perLayer * maxLayers) limit = 'peso';
    else if (layersByStack < layersByHeight) limit = 'apilamiento';

    const layers = perLayer ? Math.ceil(units / perLayer) : 0;

    // Centrar la carga sobre la parihuela
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of pat.rects) {
      minX = Math.min(minX, r.x); minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.d);
    }
    const has = pat.rects.length > 0;
    const offX = has ? (toMm(pallet.L) - (maxX - minX)) / 2 - minX : 0;
    const offY = has ? (toMm(pallet.W) - (maxY - minY)) / 2 - minY : 0;
    const rects = pat.rects.map((r) => ({ x: r.x + offX, y: r.y + offY, w: r.w, d: r.d }));

    const footprint = has ? [(maxX - minX) / 10, (maxY - minY) / 10] : [0, 0];
    const excess = [
      Math.max(0, Math.round((footprint[0] - pallet.L) * 10) / 10),
      Math.max(0, Math.round((footprint[1] - pallet.W) * 10) / 10),
    ];

    return {
      key: o.key, label: ORIENT_LABEL[o.key], base: o.base, h: o.h,
      perLayer, layers, maxLayers, units, limit, rects,
      mixed: rects.some((r) => r.w !== rects[0].w),
      footprint, excess, excessMax: Math.max(excess[0], excess[1]),
      usesExcess: excess[0] > 0.05 || excess[1] > 0.05,
      loadH: layers * o.h,
      totalH: pallet.H + layers * o.h,
      weight: units * box.kg + pallet.tare,
      areaUtil: perLayer * o.base[0] * o.base[1] / (pallet.L * pallet.W),
      volUtil: loadMax > 0 ? units * box.L * box.W * box.H / (pallet.L * pallet.W * loadMax) : 0,
      palletsNeeded: units > 0 ? Math.ceil(box.qty / units) : Infinity,
      lastUnits: units > 0 ? (box.qty % units || units) : 0,
    };
  }

  const cache = new Map();

  /**
   * Evalúa todas las orientaciones de la caja sobre una parihuela.
   * opts.excessCm: centímetros extra permitidos en total por dimensión (0 = sin exceso).
   * Una opción con exceso solo se ofrece si mete más unidades que el armado dentro de la medida.
   */
  function evaluate(box, pallet, opts = {}) {
    const excessCm = Math.max(0, Math.min(30, Number(opts.excessCm) || 0));
    const key = JSON.stringify([box.L, box.W, box.H, box.kg, box.qty, !!box.upright, !!box.fragile, box.maxStack || 0,
      pallet.L, pallet.W, pallet.H, pallet.maxH, pallet.maxKg, pallet.tare, excessCm]);
    const hit = cache.get(key);
    if (hit) return { ...hit, pallet };

    const options = [];
    for (const o of orientations(box)) {
      const strict = buildOption(box, pallet, o, pallet.L, pallet.W);
      options.push(strict);
      if (excessCm > 0) {
        const extended = buildOption(box, pallet, o, pallet.L + excessCm, pallet.W + excessCm);
        if (extended.units > strict.units) options.push(extended);
      }
    }
    options.sort((x, y) =>
      y.units - x.units ||
      Number(x.usesExcess) - Number(y.usesExcess) ||
      y.areaUtil - x.areaUtil ||
      (x.key === 'H' ? -1 : y.key === 'H' ? 1 : 0));
    options.forEach((o) => { o.id = o.key + (o.usesExcess ? '+' : ''); });

    const result = { options, best: options[0] };
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
    cache.set(key, result);
    return { ...result, pallet };
  }

  /** Compara varias parihuelas y devuelve la que necesita menos parihuelas para la cantidad. */
  function compare(box, pallets, opts = {}) {
    const results = pallets.map((p) => evaluate(box, p, opts));
    const ranked = [...results].sort((a, b) =>
      a.best.palletsNeeded - b.best.palletsNeeded || b.best.volUtil - a.best.volUtil);
    const best = ranked[0] && ranked[0].best.units > 0 ? ranked[0] : null;
    return { results, best };
  }

  function validateBox(box) {
    const errors = [];
    if (!(box.L > 0 && box.W > 0 && box.H > 0)) errors.push('Las medidas de la caja deben ser mayores a 0.');
    if (!(box.kg >= 0)) errors.push('El peso no puede ser negativo.');
    if (!(box.qty >= 1)) errors.push('La cantidad debe ser al menos 1.');
    if (box.fragile && !(box.maxStack >= 0)) errors.push('Indica cuántas cajas soporta encima.');
    return errors;
  }

  function validatePallet(p) {
    const errors = [];
    if (!(p.L > 0 && p.W > 0)) errors.push('El largo y ancho de la parihuela deben ser mayores a 0.');
    if (!(p.H >= 0)) errors.push('El alto de la parihuela no puede ser negativo.');
    if (!(p.maxH > p.H)) errors.push('La altura máxima debe ser mayor que el alto de la parihuela.');
    if (!(p.maxKg > p.tare)) errors.push('La carga máxima debe ser mayor que la tara.');
    return errors;
  }

  return { evaluate, compare, layerPattern, validateBox, validatePallet, toMm, ORIENT_LABEL };
});

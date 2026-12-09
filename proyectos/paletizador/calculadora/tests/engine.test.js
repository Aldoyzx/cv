// Pruebas del motor: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const DATA = require('../js/data.js');

const reset = () => Engine.configure(DATA);
const ISO = { id:'iso', name:'ISO 120×100', L:120, W:100, H:15, maxH:130, maxKg:1000, tare:25, extra:0, on:true };
const only = (...pallets) => Engine.configure({ pallets, settings:DATA.settings });
let n = 0;
const box = (o) => ({ id:'t' + (++n), name:'Caja', L:40, W:30, H:30, kg:5, qty:100, upright:false, fragile:false, maxStack:0, ...o });

function assertValidLayer(rects, pallet, excessCm = 0){
  const tol = Engine.toMm(excessCm / 2) + 1;
  for(const [i, a] of rects.entries()){
    assert.ok(a.x >= -tol && a.y >= -tol, 'caja fuera por el borde inicial');
    assert.ok(a.x + a.w <= Engine.toMm(pallet.L) + tol && a.y + a.d <= Engine.toMm(pallet.W) + tol, 'caja fuera de la parihuela');
    for(const b of rects.slice(i + 1)){
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
      assert.equal(overlap, false, 'cajas superpuestas');
    }
  }
}

test('estándar: caja 40×30 en 120×100 da 10 por capa y capas completas', () => {
  only(ISO);
  const o = Engine.evaluate(box({ upright:true }), ISO, 'std').best;
  assert.equal(o.perLayer, 10);
  assert.equal(o.units % o.perLayer, 0, 'solo capas completas');
  assertValidLayer(o.rects, ISO);
});

test('el alto nunca pasa el rack (130 cm con parihuela)', () => {
  reset();
  for(const mode of Engine.STRAT_KEYS){
    const an = Engine.analyse(box({ H:22 }), mode);
    assert.ok(an.best.best.totalH <= DATA.settings.rackH + 1e-6, `${mode}: ${an.best.best.totalH} cm`);
  }
});

test('seguro: no voltea la caja y usa el % de peso configurado', () => {
  only(ISO);
  const p = box({ L:50, W:40, H:20, kg:20 });
  const o = Engine.evaluate(p, ISO, 'safe').best;
  assert.equal(o.key, 'H');
  assert.ok(o.weight <= ISO.maxKg * DATA.settings.safeKg / 100 + 1e-6);
});

test('posiciones permitidas: sin "parada de punta" no aparece la orientación L', () => {
  only(ISO);
  const ev = Engine.evaluate(box({ allowL:false }), ISO, 'std');
  assert.ok(ev.options.every(o => o.key !== 'L'));
});

test('máxima: solo usa exceso si mete más cajas y nunca pasa el fondo máximo del rack', () => {
  reset();
  const pal = DATA.pallets[0];
  const ev = Engine.evaluate(box({ L:62, W:46, H:22 }), pal, 'max');
  for(const o of ev.options.filter(x => x.usesExcess)) assert.notEqual(o.rack.status, 'bad');
  const strict = Engine.evaluate(box({ L:62, W:46, H:22 }), pal, 'std').best;
  assert.ok(ev.best.units >= strict.units);
});

test('parejo: tope plano dentro de la tolerancia', () => {
  only(ISO);
  const o = Engine.evaluate(box({ L:90, W:22, H:22 }), ISO, 'struct').best;
  assert.ok(o.units > 0);
  assert.ok(o.struct.flat <= Engine.STRUCT_TOL + 1e-6, `diferencia ${o.struct.flat} cm`);
});

test('frágil: respeta el máximo de cajas encima', () => {
  only(ISO);
  const o = Engine.evaluate(box({ H:10, fragile:true, maxStack:2 }), ISO, 'std').best;
  assert.ok(o.layers <= 3);
});

test('juego de 3 bultos (aire acondicionado): 3 juegos por parihuela en Americana 220×120', () => {
  reset();
  const ac = box({ H:62, W:68, L:91, kg:0, qty:60, part1:'Bulto 1', parts:[{ name:'Bulto 2', H:29, W:38, L:111, kg:0, q:1 }, { name:'Bulto 3', H:9, W:57, L:57, kg:0, q:1 }] });
  const K = Engine.kitAnalyse(ac, 'std');
  assert.ok(K.bestMixed, 'debe entrar al menos un juego');
  assert.equal(K.bestMixed.n, 3);
  assert.ok(K.bestMixed.opt.totalH <= DATA.settings.rackH);
});

test('cajas diminutas no congelan el cálculo', () => {
  reset();
  const t = Date.now();
  for(const mode of Engine.STRAT_KEYS) Engine.analyse(box({ L:2, W:2, H:2, kg:0 }), mode);
  assert.ok(Date.now() - t < 3000, 'demasiado lento');
});

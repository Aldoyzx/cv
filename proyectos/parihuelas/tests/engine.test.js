// Pruebas del motor: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');

const americana = { id: 'am', name: 'Americana', L: 120, W: 100, H: 15, maxH: 180, maxKg: 1000, tare: 25 };
const box = (o) => ({ L: 40, W: 30, H: 30, kg: 5, qty: 100, upright: false, fragile: false, maxStack: 0, ...o });

function assertValidLayout(opt, pallet, excessCm = 0) {
  const lim = (v) => Engine.toMm(v + excessCm / 2);
  for (const [i, a] of opt.rects.entries()) {
    assert.ok(a.x >= -lim(0) - 1 && a.y >= -lim(0) - 1, 'caja fuera por el borde inicial');
    assert.ok(a.x + a.w <= Engine.toMm(pallet.L) + lim(0) + 1, 'caja fuera por el largo');
    assert.ok(a.y + a.d <= Engine.toMm(pallet.W) + lim(0) + 1, 'caja fuera por el ancho');
    for (const b of opt.rects.slice(i + 1)) {
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
      assert.equal(overlap, false, 'cajas superpuestas');
    }
  }
}

test('caja 40×30 en 120×100: 10 por capa sin girar', () => {
  const ev = Engine.evaluate(box({ upright: true }), americana);
  assert.equal(ev.best.perLayer, 10);
  assertValidLayout(ev.best, americana);
});

test('patrón mixto supera a la rejilla simple (34×25 en 120×100)', () => {
  const ev = Engine.evaluate(box({ L: 34, W: 25, H: 24, upright: true }), americana);
  const grid = Math.max(Math.floor(120 / 34) * Math.floor(100 / 25), Math.floor(120 / 25) * Math.floor(100 / 34));
  assert.ok(ev.best.perLayer > grid, `esperaba más de ${grid}, salió ${ev.best.perLayer}`);
  assert.equal(ev.best.mixed, true);
  assertValidLayout(ev.best, americana);
});

test('capas limitadas por la altura máxima', () => {
  const ev = Engine.evaluate(box({ H: 40, upright: true }), americana);
  assert.equal(ev.best.layers, Math.floor((180 - 15) / 40));
  assert.ok(ev.best.totalH <= americana.maxH);
});

test('unidades limitadas por el peso', () => {
  const ev = Engine.evaluate(box({ kg: 100, upright: true }), americana);
  assert.equal(ev.best.units, Math.floor((1000 - 25) / 100));
  assert.equal(ev.best.limit, 'peso');
});

test('frágil limita capas a maxStack + 1', () => {
  const ev = Engine.evaluate(box({ H: 20, fragile: true, maxStack: 2, upright: true }), americana);
  assert.equal(ev.best.layers, 3);
  assert.equal(ev.best.limit, 'apilamiento');
});

test('"este lado arriba" evalúa una sola orientación', () => {
  const ev = Engine.evaluate(box({ upright: true }), americana, { excessCm: 0 });
  assert.equal(ev.options.length, 1);
  assert.equal(ev.options[0].key, 'H');
});

test('caja más grande que la parihuela: 0 unidades', () => {
  const ev = Engine.evaluate(box({ L: 130, W: 110, H: 50, upright: true }), americana);
  assert.equal(ev.best.units, 0);
  assert.equal(ev.best.limit, 'base');
});

test('el exceso solo se usa si mete más cajas y se marca', () => {
  const b = box({ L: 62, W: 46, H: 22, kg: 6.8, upright: true });
  const strict = Engine.evaluate(b, americana, { excessCm: 0 }).best;
  const ext = Engine.evaluate(b, americana, { excessCm: 30 }).best;
  assert.ok(ext.units >= strict.units);
  if (ext.units > strict.units) {
    assert.equal(ext.usesExcess, true);
    assert.ok(ext.excessMax <= 30);
    assertValidLayout(ext, americana, 30);
  } else {
    assert.equal(ext.usesExcess, false);
  }
  assert.equal(strict.usesExcess, false);
});

test('parihuelas necesarias y última parihuela', () => {
  const ev = Engine.evaluate(box({ qty: 250, upright: true }), americana);
  const per = ev.best.units;
  assert.equal(ev.best.palletsNeeded, Math.ceil(250 / per));
  assert.equal(ev.best.lastUnits, 250 % per || per);
});

test('compare elige la parihuela con menos parihuelas', () => {
  const media = { id: 'md', name: 'Media', L: 80, W: 60, H: 14.4, maxH: 150, maxKg: 500, tare: 10 };
  const r = Engine.compare(box({ qty: 500 }), [media, americana]);
  assert.equal(r.best.pallet.id, 'am');
});

test('validaciones', () => {
  assert.ok(Engine.validateBox(box({ L: 0 })).length > 0);
  assert.ok(Engine.validateBox(box({ qty: 0 })).length > 0);
  assert.equal(Engine.validateBox(box()).length, 0);
  assert.ok(Engine.validatePallet({ ...americana, maxH: 10 }).length > 0);
  assert.equal(Engine.validatePallet(americana).length, 0);
});

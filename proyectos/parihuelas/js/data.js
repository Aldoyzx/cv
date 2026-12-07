/**
 * DATOS PREESTABLECIDOS
 * Edita este archivo en el repositorio para cambiar las parihuelas y los productos que aparecen al abrir la calculadora.
 * Medidas en centímetros y kilogramos.
 *
 * Parihuela:
 *   L, W   largo y ancho de la base
 *   H      alto de la propia parihuela (madera)
 *   maxH   altura total permitida con la carga incluida
 *   maxKg  carga máxima que soporta (incluye la tara)
 *   tare   peso de la parihuela vacía
 *
 * Producto (caja):
 *   L, W, H     medidas de la caja
 *   kg          peso de una caja
 *   qty         cantidad habitual a paletizar
 *   upright     true = "este lado arriba", no se puede acostar
 *   fragile     true = limita cuántas cajas soporta encima
 *   maxStack    cajas que soporta encima (solo si fragile = true)
 */
window.PALLET_DATA = {
  settings: {
    // Centímetros extra que la carga puede ocupar sobre la parihuela (total por dimensión, 0 a 30).
    // Siempre se muestra con alerta. Pon 0 para trabajar solo dentro de la medida.
    excessCm: 20,
  },

  pallets: [
    { id: 'americana',  name: 'Americana',  L: 120, W: 100, H: 15,   maxH: 180, maxKg: 1000, tare: 25 },
    { id: 'europea',    name: 'Europea',    L: 120, W: 80,  H: 14.4, maxH: 180, maxKg: 1000, tare: 25 },
    { id: 'industrial', name: 'Industrial', L: 120, W: 120, H: 15,   maxH: 180, maxKg: 1200, tare: 30 },
    { id: 'media',      name: 'Media',      L: 80,  W: 60,  H: 14.4, maxH: 150, maxKg: 500,  tare: 10 },
  ],

  products: [
    { sku: 'VEN-16P',   name: 'Ventilador de pie 16"',  L: 62, W: 46, H: 22, kg: 6.8,  qty: 480,  upright: false, fragile: false, maxStack: 0 },
    { sku: 'EST-HAL',   name: 'Estufa halógena 1200W',  L: 42, W: 32, H: 58, kg: 6.2,  qty: 300,  upright: true,  fragile: false, maxStack: 0 },
    { sku: 'CUA-A4-50', name: 'Cuaderno A4 · caja x50', L: 34, W: 25, H: 24, kg: 11.5, qty: 900,  upright: false, fragile: false, maxStack: 0 },
    { sku: 'FRB-90L',   name: 'Frigobar 90 L',          L: 50, W: 52, H: 85, kg: 22,   qty: 40,   upright: true,  fragile: true,  maxStack: 1 },
    { sku: 'PAN-X6',    name: 'Panetón 900 g · caja x6', L: 40, W: 27, H: 24, kg: 5.6, qty: 1500, upright: true,  fragile: true,  maxStack: 6 },
  ],
};

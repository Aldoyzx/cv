/* DATOS PREESTABLECIDOS ← edita este archivo
   pallets: tipos de parihuela (cm, kg). maxH = alto total con carga · extra = exceso máx. (cm, total por lado, ≤30) · on = se usa
   settings: rack estándar (alto, fondo estándar y máximo con alerta, largo de viga, holgura) y reglas de los tipos de armado */
var PAL_DATA = {
  pallets: [
  { id:'am', name:'Americana', L:220, W:120, H:15, maxH:130, maxKg:1000, tare:10, extra:10, on:true },
  { id:'in', name:'Industrial', L:120, W:100, H:15, maxH:130, maxKg:500, tare:1, extra:10, on:true },
  { id:'eu', name:'Europea', L:120, W:80, H:14.4, maxH:130, maxKg:1000, tare:25, extra:10, on:false }
],
  settings: { allowExcess:1, safeH:130, safeKg:80, rackH:130, rackL:238, rackD:120, rackDMax:125, rackGap:5 }
};
if(typeof module === 'object' && module.exports) module.exports = PAL_DATA;

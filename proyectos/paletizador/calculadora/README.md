# Paletizador Estacional (calculadora)

Calculadora web estática para el día a día, pensada para el celular: ingresas alto, ancho, largo, peso y cantidad
de la caja y te da el armado sobre la parihuela, cuántas parihuelas necesitas y la vista 3D.
No guarda datos, no necesita servidor ni instalación.

Publicada en: https://aldoyzx.github.io/rack-operacion/paletizador/

## Estructura

```
index.html            Página (dos secciones: Calcular y Por qué)
css/styles.css        Estilos (claro y oscuro automático, pensado para celular)
js/data.js            DATOS PREESTABLECIDOS: parihuelas y rack estándar  ← edita este
js/engine.js          Motor de cálculo (sin dependencias, también se usa desde Node)
js/app.js             Interfaz, patrón por capa y vista 3D
tests/engine.test.js  Pruebas del motor
```

## Usarla

- **Local:** abre `index.html` con doble clic. Funciona sin servidor.
- **Servidor local (opcional):** `python -m http.server 8080` y entra a http://localhost:8080
- **GitHub Pages:** sube la carpeta al repositorio → *Settings* → *Pages* → rama `main`, carpeta `/ (root)`.

Dependencias externas por CDN (opcionales): Google Fonts y three.js r128 para la vista 3D.
Sin internet el cálculo sigue funcionando; solo falta la vista 3D.

## Secciones

1. **Calcular:** medidas (Alto, Ancho, Largo, Peso, Cantidad), posiciones permitidas (como se midió, echada de costado,
   parada de punta), frágil con máximo de cajas encima y productos en varios bultos (complementos).
   Eliges el tipo de armado y la parihuela; ves unidades por parihuela, la base (cajas por capa × capas),
   parihuelas necesarias, alto, peso y la vista 3D.
2. **Por qué:** explicación logística del armado, patrón por capa, comparación por tipo de armado, por parihuela y por posición,
   y ajustes de parihuelas y rack solo para la sesión.

## Tipos de armado

| Tipo | Regla |
|---|---|
| Máxima cantidad | Alto y peso nominales; última capa puede quedar incompleta; puede mezclar posiciones (capa de relleno encima o franjas paradas y echadas); exceso solo si está permitido, con alerta y dentro del fondo máximo del rack |
| Estándar logístico | Cantidad estándar Ti×Hi: capas completas, una sola posición, nada sobresale |
| Estructurado · parejo | Bloque sólido: franjas con filas y columnas completas, tope plano (±3 cm), puede combinar paradas y echadas si suman la misma altura |
| Seguro | Caja siempre como se midió, peso al 80 %, capas completas, sin exceso |

En todos: el alto nunca pasa el rack (130 cm con parihuela) y el fondo de la carga se valida contra el rack
(120 cm bien, hasta 125 cm con alerta, más no entra).

## Cambiar los datos preestablecidos

Edita `js/data.js`:

- `pallets`: tipos de parihuela (`L`, `W`, `H`, `maxH` alto total con carga, `maxKg`, `tare`, `extra` exceso máx. en cm, `on`).
- `settings`: `rackH`, `rackD`, `rackDMax`, `rackL`, `rackGap` (rack), `safeH` y `safeKg` (modo Seguro), `allowExcess`.

## Pruebas

Requiere Node.js 18 o superior:

```
node --test tests/engine.test.js
```

# Calculadora de Parihuelas

Calculadora web estática: ingresas las medidas de la caja y te da el mejor armado sobre la parihuela
(cajas por capa, capas, unidades por parihuela, parihuelas necesarias, altura, peso y patrón por capa).
No necesita servidor, base de datos ni instalación.

## Estructura

```
index.html            Página
css/styles.css        Estilos (tema claro y oscuro automático)
js/data.js            DATOS PREESTABLECIDOS: parihuelas, productos y exceso por defecto  ← edita este
js/engine.js          Motor de cálculo (sin dependencias, también se usa desde Node)
js/app.js             Interfaz
tests/engine.test.js  Pruebas del motor
```

## Usarla

- **Local:** abre `index.html` con doble clic. Funciona sin servidor.
- **Servidor local (opcional):** `python3 -m http.server 8080` y entra a http://localhost:8080
- **GitHub Pages:** sube la carpeta al repositorio → *Settings* → *Pages* → *Deploy from a branch* → rama `main`, carpeta `/ (root)`.
  Queda en `https://<usuario>.github.io/<repositorio>/`.

Dependencias externas (por CDN, opcionales): fuentes de Google Fonts y three.js r128 para la vista 3D.
Sin internet todo sigue funcionando; solo se ocultan la vista 3D y las fuentes.

## Cambiar los datos preestablecidos

Edita `js/data.js`:

- `pallets`: tipos de parihuela (`L`, `W`, `H`, `maxH` altura total con carga, `maxKg`, `tare`).
- `products`: cajas frecuentes (`L`, `W`, `H`, `kg`, `qty`, `upright`, `fragile`, `maxStack`).
- `settings.excessCm`: centímetros que la carga puede sobresalir (0–30, total por dimensión). Siempre se muestra con alerta.

Los productos que guardes desde la página ("Guardar en mis productos") quedan **solo en ese navegador**.
Para pasarlos al repositorio usa **"Copiar para data.js"** y pega las líneas dentro de `products`.

## Cómo calcula

1. Para cada orientación permitida de la caja (si no es "este lado arriba" prueba también acostada y de punta)
   busca el patrón de capa con más cajas, combinando cajas giradas 90° (cortes guillotina, programación dinámica en mm).
2. Capas = altura disponible ÷ alto de la caja, limitado por el peso máximo y, si es frágil, por las cajas que soporta encima.
3. Si hay exceso permitido, solo lo usa cuando mete **más** cajas que el armado dentro de la medida, y lo marca con ⚠.
4. En modo "Automática" elige la parihuela que necesita menos parihuelas para la cantidad indicada.

## Pruebas

Requiere Node.js 18 o superior:

```
node --test tests/*.test.js
```

/* ══════════════════════════════════════════
   SLOTTING.JS — Simulador de slotting ABC
   Clasificación ABC por rotación + asignación de ubicaciones por distancia
══════════════════════════════════════════ */
(() => {
    'use strict';

    const MAX_SKUS = 120;
    const MAX_CODE = 20;
    const MAX_DESC = 60;
    const MAX_QTY = 1_000_000;

    // Datos ficticios de ejemplo (unidades despachadas al mes)
    const SAMPLE = [
        ['P-1001', 'Polo básico algodón', 940], ['J-2040', 'Jean slim fit', 720],
        ['Z-3105', 'Zapatilla urbana', 610], ['P-1017', 'Polo deportivo', 480],
        ['M-4002', 'Mochila escolar', 395], ['C-5010', 'Casaca rompeviento', 310],
        ['M-4019', 'Medias pack x3', 285], ['G-6001', 'Gorra clásica', 220],
        ['B-7002', 'Buzo jogger', 190], ['Z-3122', 'Sandalia playa', 160],
        ['C-5034', 'Camisa oxford', 140], ['P-1050', 'Polo manga larga', 120],
        ['T-8003', 'Toalla de baño', 96], ['B-7015', 'Bermuda drill', 84],
        ['CI-901', 'Cinturón cuero', 70], ['Z-3140', 'Bota de cuero', 58],
        ['V-9100', 'Vestido casual', 46], ['L-9300', 'Lentes de sol', 38],
        ['R-9450', 'Reloj analógico', 30], ['B-7040', 'Blazer formal', 24],
        ['S-9601', 'Sombrero de paja', 18], ['PA-990', 'Paraguas plegable', 14],
        ['GU-310', 'Guantes de lana', 9], ['BU-115', 'Bufanda tejida', 6]
    ];

    /* ── Estado ── */
    let uid = 0;
    const state = {
        skus: [],
        cutA: 80,
        cutB: 95,
        aisles: 6,
        depth: 8,
        view: 'after'
    };

    /* ── Referencias DOM ── */
    const $ = (id) => document.getElementById(id);
    const el = {
        body: $('sku-body'), count: $('sku-count'), msg: $('msg'),
        cutA: $('cut-a'), cutB: $('cut-b'), cutAOut: $('cut-a-out'), cutBOut: $('cut-b-out'),
        aisles: $('aisles'), depth: $('depth'), map: $('map'), pareto: $('pareto'),
        distBefore: $('dist-before'), distAfter: $('dist-after'),
        kRed: $('kpi-reduction'), kRedDetail: $('kpi-reduction-detail'),
        kA: $('kpi-a'), kB: $('kpi-b'), kC: $('kpi-c'),
        kAS: $('kpi-a-share'), kBS: $('kpi-b-share'), kCS: $('kpi-c-share'),
        csv: $('csv-input')
    };

    const fmt = new Intl.NumberFormat('es-PE');
    const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const clampQty = (n) => Math.min(MAX_QTY, Math.max(0, Math.round(Number(n) || 0)));

    const makeSku = (code, desc, qty) => ({
        id: ++uid,
        code: String(code).trim().slice(0, MAX_CODE),
        desc: String(desc).trim().slice(0, MAX_DESC),
        qty: clampQty(qty)
    });

    function setMessage(text, isError = false) {
        el.msg.textContent = text;
        el.msg.classList.toggle('error', isError);
    }

    /* ══════════ Lógica ══════════ */

    /** Clasifica por Pareto: la clase depende del % acumulado ANTES del SKU, así el que cruza el corte entra en la clase superior. */
    function classify(skus, cutA, cutB) {
        const sorted = [...skus].sort((a, b) => b.qty - a.qty);
        const total = sorted.reduce((s, x) => s + x.qty, 0);
        const result = new Map();
        let cum = 0;
        sorted.forEach((s, rank) => {
            const before = total ? (cum / total) * 100 : 100;
            cum += s.qty;
            const pct = total ? (cum / total) * 100 : 0;
            const cls = s.qty === 0 ? 'C' : before < cutA ? 'A' : before < cutB ? 'B' : 'C';
            result.set(s.id, { cls, pct, rank });
        });
        return { sorted, total, info: result };
    }

    /** Ubicaciones del plano con su distancia (Manhattan) a la zona de despacho, centrada abajo. */
    function buildSlots(aisles, depth) {
        const dockX = aisles - 1; // pasillos separados 2 unidades; el despacho queda al centro
        const slots = [];
        for (let a = 0; a < aisles; a++) {
            for (let p = 0; p < depth; p++) {
                slots.push({ aisle: a, pos: p, dist: Math.abs(a * 2 - dockX) + p + 1 });
            }
        }
        return slots;
    }

    /** PRNG determinista para que la "situación actual" sea siempre la misma. */
    function mulberry32(seed) {
        return () => {
            seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function shuffled(list, seed) {
        const arr = [...list];
        const rnd = mulberry32(seed);
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    /** Devuelve Map(slotKey -> sku) para antes y después, y el recorrido de cada escenario. */
    function assign(skus, sortedByQty, slots) {
        const n = Math.min(skus.length, slots.length);
        const before = new Map();
        const after = new Map();

        // Antes: ubicación actual simulada (aleatoria pero estable)
        shuffled(slots, 2026).slice(0, n).forEach((slot, i) => before.set(key(slot), { slot, sku: skus[i] }));

        // Después: las ubicaciones más cercanas para los SKUs con más salidas
        const bestSlots = [...slots].sort((a, b) => a.dist - b.dist || a.aisle - b.aisle || a.pos - b.pos);
        sortedByQty.slice(0, n).forEach((sku, i) => after.set(key(bestSlots[i]), { slot: bestSlots[i], sku }));

        const travel = (map) => [...map.values()].reduce((s, { slot, sku }) => s + sku.qty * slot.dist * 2, 0);
        return { before, after, travelBefore: travel(before), travelAfter: travel(after), placed: n };
    }

    const key = (slot) => `${slot.aisle}-${slot.pos}`;

    /* ══════════ Render ══════════ */

    function renderTable() {
        el.body.textContent = '';
        const frag = document.createDocumentFragment();
        state.skus.forEach((s) => {
            const tr = document.createElement('tr');
            tr.dataset.id = s.id;
            tr.innerHTML = `
                <td><input class="in-code" data-field="code" maxlength="${MAX_CODE}" aria-label="Código"></td>
                <td><input data-field="desc" maxlength="${MAX_DESC}" aria-label="Descripción"></td>
                <td class="num"><input class="in-qty" data-field="qty" type="number" min="0" max="${MAX_QTY}" step="1" inputmode="numeric" aria-label="Salidas por mes"></td>
                <td class="num pct">—</td>
                <td><span class="cls">—</span></td>
                <td><button type="button" class="del" aria-label="Eliminar SKU">&times;</button></td>`;
            // Valores vía propiedad (no innerHTML) para evitar inyección de HTML
            tr.querySelector('[data-field="code"]').value = s.code;
            tr.querySelector('[data-field="desc"]').value = s.desc;
            tr.querySelector('[data-field="qty"]').value = s.qty;
            frag.appendChild(tr);
        });
        el.body.appendChild(frag);
    }

    function renderTableComputed(info) {
        el.body.querySelectorAll('tr').forEach((tr) => {
            const data = info.get(Number(tr.dataset.id));
            if (!data) return;
            tr.querySelector('.pct').textContent = `${data.pct.toFixed(1)}%`;
            const badge = tr.querySelector('.cls');
            badge.textContent = data.cls;
            badge.className = `cls cls-${data.cls}`;
        });
        el.count.textContent = state.skus.length;
    }

    function renderMap(assignment, info) {
        const map = state.view === 'after' ? assignment.after : assignment.before;
        el.map.style.gridTemplateColumns = `repeat(${state.aisles}, auto)`;
        el.map.textContent = '';
        const frag = document.createDocumentFragment();

        for (let a = 0; a < state.aisles; a++) {
            const col = document.createElement('div');
            const aisle = document.createElement('div');
            aisle.className = 'aisle';
            for (let p = 0; p < state.depth; p++) {
                const cell = document.createElement('div');
                const entry = map.get(`${a}-${p}`);
                cell.className = 'slot';
                if (entry) {
                    const cls = info.get(entry.sku.id)?.cls || 'C';
                    cell.classList.add(cls);
                    cell.textContent = entry.sku.code.slice(0, 7) || '—';
                    cell.title = `${entry.sku.code} · ${entry.sku.desc} · Clase ${cls} · ${fmt.format(entry.sku.qty)} salidas/mes · distancia ${entry.slot.dist}`;
                } else {
                    cell.title = 'Ubicación libre';
                }
                aisle.appendChild(cell);
            }
            const label = document.createElement('div');
            label.className = 'aisle-label';
            label.textContent = `P${a + 1}`;
            col.append(aisle, label);
            frag.appendChild(col);
        }
        el.map.appendChild(frag);
        el.map.setAttribute('aria-label', `Plano del almacén, vista ${state.view === 'after' ? 'después' : 'antes'} de reubicar: ${assignment.placed} SKUs en ${state.aisles * state.depth} ubicaciones`);
    }

    function renderKpis(result, assignment) {
        const { sorted, total, info } = result;
        const counts = { A: 0, B: 0, C: 0 };
        const share = { A: 0, B: 0, C: 0 };
        sorted.forEach((s) => { const c = info.get(s.id).cls; counts[c]++; share[c] += s.qty; });
        const pct = (v) => total ? `${Math.round((v / total) * 100)}% de las salidas` : '—';

        el.kA.textContent = counts.A; el.kAS.textContent = pct(share.A);
        el.kB.textContent = counts.B; el.kBS.textContent = pct(share.B);
        el.kC.textContent = counts.C; el.kCS.textContent = pct(share.C);

        const { travelBefore: tb, travelAfter: ta } = assignment;
        const red = tb > 0 ? Math.max(0, Math.round((1 - ta / tb) * 100)) : 0;
        el.kRed.textContent = `${red}%`;
        el.kRedDetail.textContent = tb > 0 ? `${fmt.format(tb - ta)} ubicaciones menos recorridas al mes` : 'Agrega salidas para calcular';
        el.distBefore.textContent = fmt.format(tb);
        el.distAfter.textContent = fmt.format(ta);
    }

    function renderPareto(result) {
        const { sorted, total, info } = result;
        if (!sorted.length || !total) {
            el.pareto.innerHTML = '<p class="hint mono">Sin datos para graficar.</p>';
            return;
        }
        const W = 960, H = 280, padL = 44, padR = 44, padT = 16, padB = 46;
        const iw = W - padL - padR, ih = H - padT - padB;
        const max = sorted[0].qty || 1;
        const bw = iw / sorted.length;
        const color = { A: '#D4FF3F', B: '#7CC6D1', C: '#5A5A5A' };
        let cum = 0;
        const pts = [];
        let bars = '';
        let labels = '';

        sorted.forEach((s, i) => {
            const h = (s.qty / max) * ih;
            const x = padL + i * bw;
            const cls = info.get(s.id).cls;
            bars += `<rect x="${(x + bw * 0.15).toFixed(1)}" y="${(padT + ih - h).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${color[cls]}"><title>${escapeHtml(s.code)}: ${fmt.format(s.qty)} (${cls})</title></rect>`;
            cum += s.qty;
            pts.push([x + bw / 2, padT + ih - (cum / total) * ih]);
            if (sorted.length <= 30) {
                labels += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - padB + 14}" text-anchor="end" transform="rotate(-40 ${(x + bw / 2).toFixed(1)} ${H - padB + 14})">${escapeHtml(s.code.slice(0, 8))}</text>`;
            }
        });

        const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        const dots = pts.length <= 40 ? pts.map(([x, y]) => `<circle class="cum-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5"/>`).join('') : '';
        const yCut = (v) => (padT + ih - (v / 100) * ih).toFixed(1);
        const grid = [0, 25, 50, 75, 100].map((v) =>
            `<line class="grid-l" x1="${padL}" x2="${W - padR}" y1="${yCut(v)}" y2="${yCut(v)}"/><text x="${W - padR + 6}" y="${Number(yCut(v)) + 3}">${v}%</text>`).join('');
        const cuts = [state.cutA, state.cutB].map((v, i) =>
            `<line class="cut" x1="${padL}" x2="${W - padR}" y1="${yCut(v)}" y2="${yCut(v)}"/><text x="${W - padR - 4}" y="${Number(yCut(v)) - 5}" text-anchor="end" style="fill:#D4FF3F">Corte ${i ? 'B' : 'A'} · ${v}%</text>`).join('');

        el.pareto.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva de Pareto de ${sorted.length} SKUs">
            ${grid}
            <line class="axis" x1="${padL}" x2="${W - padR}" y1="${padT + ih}" y2="${padT + ih}"/>
            <text x="${padL - 6}" y="${padT + 8}" text-anchor="end">${fmt.format(max)}</text>
            <text x="${padL - 6}" y="${padT + ih}" text-anchor="end">0</text>
            ${bars}${cuts}
            <path class="cum" d="${line}"/>${dots}${labels}
        </svg>`;
    }

    let lastAssignment = null;
    let lastResult = null;

    function compute() {
        const slots = buildSlots(state.aisles, state.depth);
        lastResult = classify(state.skus, state.cutA, state.cutB);
        lastAssignment = assign(state.skus, lastResult.sorted, slots);

        if (state.skus.length > slots.length) {
            setMessage(`El plano tiene ${slots.length} ubicaciones y hay ${state.skus.length} SKUs. Se ubicaron ${slots.length}; aumenta pasillos o ubicaciones.`, true);
        } else if (!el.msg.classList.contains('keep')) {
            setMessage('');
        }

        renderTableComputed(lastResult.info);
        renderKpis(lastResult, lastAssignment);
        renderMap(lastAssignment, lastResult.info);
        renderPareto(lastResult);
    }

    let debounceT;
    const computeSoon = () => { clearTimeout(debounceT); debounceT = setTimeout(compute, 180); };

    /* ══════════ Eventos ══════════ */

    el.body.addEventListener('input', (e) => {
        const input = e.target.closest('input[data-field]');
        if (!input) return;
        const sku = state.skus.find((s) => s.id === Number(input.closest('tr').dataset.id));
        if (!sku) return;
        const field = input.dataset.field;
        if (field === 'qty') sku.qty = clampQty(input.value);
        else sku[field] = input.value.slice(0, field === 'code' ? MAX_CODE : MAX_DESC);
        computeSoon();
    });

    // Normaliza el número al salir del campo (p. ej. vacío o negativo → 0)
    el.body.addEventListener('focusout', (e) => {
        const input = e.target.closest('input[data-field="qty"]');
        if (!input) return;
        const sku = state.skus.find((s) => s.id === Number(input.closest('tr').dataset.id));
        if (sku) input.value = sku.qty;
    });

    el.body.addEventListener('click', (e) => {
        const btn = e.target.closest('.del');
        if (!btn) return;
        const id = Number(btn.closest('tr').dataset.id);
        state.skus = state.skus.filter((s) => s.id !== id);
        renderTable();
        compute();
    });

    $('btn-add').addEventListener('click', () => {
        if (state.skus.length >= MAX_SKUS) return setMessage(`Máximo ${MAX_SKUS} SKUs.`, true);
        state.skus.push(makeSku(`NEW-${uid + 1}`, 'Nuevo producto', 0));
        renderTable();
        compute();
        const last = el.body.querySelector('tr:last-child input[data-field="code"]');
        if (last) { last.focus(); last.select(); }
    });

    $('btn-reset').addEventListener('click', () => {
        loadSample();
        setMessage('Datos de ejemplo restablecidos.');
    });

    el.cutA.addEventListener('input', () => {
        state.cutA = Number(el.cutA.value);
        if (state.cutB <= state.cutA) { state.cutB = Math.min(99, state.cutA + 5); el.cutB.value = state.cutB; }
        el.cutAOut.textContent = `${state.cutA}%`;
        el.cutBOut.textContent = `${state.cutB}%`;
        compute();
    });
    el.cutB.addEventListener('input', () => {
        state.cutB = Math.max(Number(el.cutB.value), state.cutA + 1);
        el.cutB.value = state.cutB;
        el.cutBOut.textContent = `${state.cutB}%`;
        compute();
    });

    el.aisles.addEventListener('change', () => { state.aisles = Number(el.aisles.value); compute(); });
    el.depth.addEventListener('change', () => { state.depth = Number(el.depth.value); compute(); });

    document.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.view = btn.dataset.view;
            document.querySelectorAll('.seg-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
            renderMap(lastAssignment, lastResult.info);
        });
    });

    /* ── CSV ── */
    function parseCsvLine(line, sep) {
        const out = [];
        let cur = '', quoted = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (quoted) {
                if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
                else if (ch === '"') quoted = false;
                else cur += ch;
            } else if (ch === '"') quoted = true;
            else if (ch === sep) { out.push(cur); cur = ''; }
            else cur += ch;
        }
        out.push(cur);
        return out.map((s) => s.trim());
    }

    /** Acepta 1200, 1.200, 1,200 (miles) y 12,5 / 12.5 (decimal). */
    function parseQty(raw) {
        const v = String(raw).replace(/[\s"]/g, '');
        if (/^\d{1,3}([.,]\d{3})+$/.test(v)) return Number(v.replace(/[.,]/g, ''));
        return Number(v.replace(',', '.'));
    }

    function importCsv(text) {
        const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() && !/^sep=/i.test(l));
        if (!lines.length) throw new Error('El archivo está vacío.');
        const first = lines[0];
        const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];

        const rows = [];
        lines.forEach((line) => {
            const cols = parseCsvLine(line, sep);
            if (cols.length < 2) return;
            // Formatos aceptados: codigo,descripcion,salidas  o  codigo,salidas
            const qtyRaw = cols.length >= 3 ? cols[2] : cols[1];
            const qty = parseQty(qtyRaw);
            if (!Number.isFinite(qty)) return; // encabezado o fila inválida
            rows.push(makeSku(cols[0] || `SKU-${rows.length + 1}`, cols.length >= 3 ? cols[1] : '', qty));
        });
        if (!rows.length) throw new Error('No se encontraron filas válidas. Formato: código, descripción, salidas.');
        return rows;
    }

    el.csv.addEventListener('change', () => {
        const file = el.csv.files[0];
        el.csv.value = '';
        if (!file) return;
        if (file.size > 1_000_000) return setMessage('El archivo supera 1 MB.', true);
        file.text().then((text) => {
            let rows = importCsv(text);
            const truncated = rows.length > MAX_SKUS;
            rows = rows.slice(0, MAX_SKUS);
            state.skus = rows;
            renderTable();
            compute();
            setMessage(`Se importaron ${rows.length} SKUs${truncated ? ` (se limitó a ${MAX_SKUS})` : ''}.`);
        }).catch((err) => setMessage(err.message || 'No se pudo leer el archivo.', true));
    });

    $('btn-export').addEventListener('click', () => {
        if (!lastResult || !state.skus.length) return setMessage('No hay datos para exportar.', true);
        const slotOf = new Map([...lastAssignment.after.values()].map(({ slot, sku }) => [sku.id, slot]));
        const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
        const header = ['Codigo', 'Descripcion', 'Salidas_mes', 'Pct_acumulado', 'Clase', 'Pasillo', 'Ubicacion', 'Distancia'];
        const lines = lastResult.sorted.map((s) => {
            const inf = lastResult.info.get(s.id);
            const slot = slotOf.get(s.id);
            return [q(s.code), q(s.desc), s.qty, inf.pct.toFixed(1), inf.cls,
                slot ? `P${slot.aisle + 1}` : 'Sin ubicar', slot ? slot.pos + 1 : '', slot ? slot.dist : ''].join(',');
        });
        const csv = '﻿' + ['sep=,', header.join(','), ...lines].join('\r\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `slotting-propuesta-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage('Propuesta exportada en CSV.');
    });

    /* ── Inicio ── */
    function loadSample() {
        state.skus = SAMPLE.map(([c, d, q]) => makeSku(c, d, q));
        renderTable();
        compute();
    }
    loadSample();
})();

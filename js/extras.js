/* ══════════════════════════════════════════
   EXTRAS.JS — Portafolio Aldo Delgado Congalla
   Tema claro/oscuro · fondo canvas reactivo · consola interactiva · paleta de comandos (Ctrl+K)
   JavaScript puro, sin librerías.
══════════════════════════════════════════ */
(() => {
    'use strict';

    const root = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
    const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    const isTypingTarget = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const scrollToId = (id) => {
        const target = document.getElementById(id);
        if (target) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    };

    /* ── Datos compartidos (una sola fuente para la consola y la paleta) ── */
    const CONTACT = {
        email: 'delgadocongallaaldo@gmail.com',
        whatsapp: 'https://wa.me/51982184836',
        linkedin: 'https://www.linkedin.com/in/aldo-dc-218a71415',
        github: 'https://github.com/Aldoyzx',
        cv: 'visual/CV-Aldo-Delgado-Congalla.pdf',
    };
    const SECTIONS = [
        { id: 'top', name: 'inicio', title: 'Inicio', icon: '↑' },
        { id: 'about', name: 'perfil', title: 'Perfil', icon: '01' },
        { id: 'experience', name: 'experiencia', title: 'Experiencia', icon: '02' },
        { id: 'skills', name: 'competencias', title: 'Competencias', icon: '+' },
        { id: 'terminal', name: 'consola', title: 'Consola', icon: '>_' },
        { id: 'projects', name: 'proyectos', title: 'Proyectos', icon: '03' },
        { id: 'education', name: 'formacion', title: 'Formación', icon: '04' },
        { id: 'contact', name: 'contacto', title: 'Contacto', icon: '05' },
    ];
    const PROJECTS = [
        { id: 'slotting', name: 'Simulador de slotting ABC', url: 'proyectos/slotting/index.html', metric: '56% menos recorrido', desc: 'Clasifica SKUs por rotación y reubica el almacén.' },
        { id: 'rack', name: 'Rack · Operación', url: 'proyectos/rack/index.html', metric: '8 vistas · 5 roles', desc: 'Recibo, mapa de calor, seguridad del rack, ABC/XYZ y FEFO.' },
        { id: 'paletizador', name: 'Paletizador Estacional', url: 'proyectos/paletizador/index.html', metric: '4 tipos de armado', desc: 'Armado por parihuela, pedidos mixtos y plan por temporada.' },
        { id: 'medidor', name: 'Medidor de Cajas', url: 'proyectos/medidor-cajas/index.html', metric: '2 fotos', desc: 'Mide cajas con la cámara y una hoja A4.' },
        { id: 'frio', name: 'Frío Valle · Monitor de frío', url: 'proyectos/frio-valle/index.html', metric: '3 cámaras', desc: 'Monitoreo de temperatura de cámaras de frío.' },
        { id: 'contingencia', name: 'Centro de Contingencia', url: 'https://github.com/Aldoyzx/colonial-contingencia', external: true, metric: 'Proyecto grupal', desc: 'Sistema académico de gestión de contingencias.' },
    ];

    const openUrl = (url, external) => {
        if (external) window.open(url, '_blank', 'noopener,noreferrer');
        else window.location.href = url;
    };
    const downloadCv = () => {
        const a = document.createElement('a');
        a.href = CONTACT.cv;
        a.download = 'CV-Aldo-Delgado-Congalla.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
    };

    /* ══════════ AVISOS (toast) ══════════ */
    const toastZone = document.createElement('div');
    toastZone.className = 'toast-zone';
    toastZone.setAttribute('role', 'status');
    toastZone.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastZone);

    const toast = (message) => {
        const el = document.createElement('div');
        el.className = 'toast';
        el.textContent = message;
        toastZone.appendChild(el);
        requestAnimationFrame(() => el.classList.add('show'));
        setTimeout(() => {
            el.classList.remove('show');
            setTimeout(() => el.remove(), 400);
        }, 2400);
    };

    const copyText = async (text) => {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (e) {
            // Respaldo para navegadores sin Clipboard API o sin contexto seguro
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
            document.body.appendChild(ta);
            ta.select();
            let ok = false;
            try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
            ta.remove();
            return ok;
        }
    };
    const copyEmail = async () => {
        toast((await copyText(CONTACT.email)) ? 'Correo copiado al portapapeles' : CONTACT.email);
    };

    /* ══════════ TEMA CLARO / OSCURO ══════════ */
    const Theme = (() => {
        const KEY = 'adc_theme';
        const btn = $('#theme-toggle');
        const meta = $('meta[name="theme-color"]');
        const current = () => (root.dataset.theme === 'light' ? 'light' : 'dark');

        const sync = () => {
            const isLight = current() === 'light';
            if (meta) meta.setAttribute('content', isLight ? '#F4F4EF' : '#0A0A0A');
            if (btn) {
                btn.setAttribute('aria-pressed', String(isLight));
                btn.setAttribute('aria-label', isLight ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro');
            }
        };

        const apply = (theme) => {
            root.dataset.theme = theme;
            try { localStorage.setItem(KEY, theme); } catch (e) { /* almacenamiento bloqueado */ }
            sync();
            document.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
        };

        // Revela el nuevo tema con un círculo que crece desde el punto de origen
        const set = (theme, origin) => {
            if (theme === current()) return;
            if (!document.startViewTransition || reduceMotion) { apply(theme); return; }
            const x = origin ? origin.x : window.innerWidth - 40;
            const y = origin ? origin.y : 36;
            const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
            const transition = document.startViewTransition(() => apply(theme));
            transition.ready.then(() => {
                root.animate(
                    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
                    { duration: 650, easing: 'cubic-bezier(.22, 1, .36, 1)', pseudoElement: '::view-transition-new(root)' }
                );
            }).catch(() => { /* transición interrumpida: el tema ya quedó aplicado */ });
        };

        const toggle = (origin) => set(current() === 'light' ? 'dark' : 'light', origin);

        if (btn) {
            btn.addEventListener('click', (e) => {
                const r = btn.getBoundingClientRect();
                toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
                if (e.detail === 0) toast(current() === 'light' ? 'Tema claro activado' : 'Tema oscuro activado');
            });
        }
        sync();
        return { current, set, toggle };
    })();

    /* ══════════ FONDO CANVAS REACTIVO (hero) ══════════
       Una rejilla de "ubicaciones" que se ilumina y se aparta del cursor,
       con operarios de picking que recorren los pasillos dejando estela. */
    (() => {
        const canvas = $('#hero-canvas');
        if (!canvas || !canvas.getContext) return;
        const hero = canvas.closest('.hero');
        const ctx = canvas.getContext('2d', { alpha: true });
        const GAP = 44;              // mitad de la rejilla CSS (88px) para coincidir con sus cruces
        const RADIUS = 170;
        const PUSH = 14;

        let width = 0, height = 0, cols = 0, rows = 0;
        let dots = [];
        let pickers = [];
        let ripples = [];
        let colors = { base: '244,244,242', hi: '212,255,63' };
        const pointer = { x: -9999, y: -9999, active: false };
        let running = false, visible = true, rafId = 0, last = 0;

        const hexToRgb = (value) => {
            const hex = value.trim().replace('#', '');
            const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
            const n = parseInt(full, 16);
            return Number.isNaN(n) ? null : `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
        };
        const readColors = () => {
            const style = getComputedStyle(root);
            colors = {
                base: hexToRgb(style.getPropertyValue('--text')) || colors.base,
                hi: hexToRgb(style.getPropertyValue('--accent-fg')) || colors.hi,
            };
        };

        const makePicker = () => {
            const i = Math.floor(Math.random() * cols);
            const j = Math.floor(Math.random() * rows);
            return { i, j, ti: i, tj: j, x: i * GAP, y: j * GAP, dir: Math.floor(Math.random() * 4), trail: [], speed: 1.4 + Math.random() * 1.2 };
        };

        const resize = () => {
            const rect = hero.getBoundingClientRect();
            width = Math.max(1, Math.round(rect.width));
            height = Math.max(1, Math.round(rect.height));
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            cols = Math.ceil(width / GAP) + 1;
            rows = Math.ceil(height / GAP) + 1;
            dots = [];
            for (let j = 0; j < rows; j++) {
                for (let i = 0; i < cols; i++) dots.push({ x: i * GAP, y: j * GAP, ox: 0, oy: 0, glow: 0 });
            }
            const count = width < 700 ? 2 : 5;
            pickers = Array.from({ length: count }, makePicker);
            if (reduceMotion) draw(1);
        };

        // Los operarios avanzan de cruce en cruce; tienden a seguir recto, como en un pasillo
        const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
        const advancePicker = (p, dt) => {
            const tx = p.ti * GAP, ty = p.tj * GAP;
            const dx = tx - p.x, dy = ty - p.y;
            const dist = Math.hypot(dx, dy);
            const step = p.speed * dt;
            if (dist <= step) {
                p.x = tx; p.y = ty; p.i = p.ti; p.j = p.tj;
                if (Math.random() < 0.06) {
                    const dot = dots[p.j * cols + p.i];
                    if (dot) dot.glow = 1;   // "pickeó" en esta ubicación
                }
                if (Math.random() < 0.28) p.dir = (p.dir + (Math.random() < 0.5 ? 1 : 3)) % 4;
                let [di, dj] = DIRS[p.dir];
                if (p.i + di < 0 || p.i + di >= cols || p.j + dj < 0 || p.j + dj >= rows) {
                    p.dir = (p.dir + 2) % 4;
                    [di, dj] = DIRS[p.dir];
                }
                p.ti = p.i + di; p.tj = p.j + dj;
            } else {
                p.x += (dx / dist) * step;
                p.y += (dy / dist) * step;
            }
            p.trail.push(p.x, p.y);
            if (p.trail.length > 64) p.trail.splice(0, 2);
        };

        const draw = (dt) => {
            ctx.clearRect(0, 0, width, height);
            const px = pointer.x, py = pointer.y, active = pointer.active && !reduceMotion;

            // Ondas generadas por clic
            for (let r = ripples.length - 1; r >= 0; r--) {
                ripples[r].r += 9 * dt;
                if (ripples[r].r > Math.max(width, height)) ripples.splice(r, 1);
            }

            const baseSq = [];
            ctx.lineWidth = 1;
            for (let k = 0; k < dots.length; k++) {
                const d = dots[k];
                let tx = 0, ty = 0, targetGlow = 0;

                if (active) {
                    const dx = d.x - px, dy = d.y - py;
                    const dist = Math.hypot(dx, dy);
                    if (dist < RADIUS && dist > 0.001) {
                        const force = (1 - dist / RADIUS) ** 2;
                        tx = (dx / dist) * force * PUSH;
                        ty = (dy / dist) * force * PUSH;
                        targetGlow = force;
                        if (force > 0.32) {
                            ctx.strokeStyle = `rgba(${colors.hi},${(force * 0.28).toFixed(3)})`;
                            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(d.x + d.ox, d.y + d.oy); ctx.stroke();
                        }
                    }
                }
                for (let r = 0; r < ripples.length; r++) {
                    const rp = ripples[r];
                    const dx = d.x - rp.x, dy = d.y - rp.y;
                    const dist = Math.hypot(dx, dy) || 1;
                    const band = Math.abs(dist - rp.r);
                    if (band < 36) {
                        const f = (1 - band / 36) * Math.max(0, 1 - rp.r / 900);
                        tx += (dx / dist) * f * 10;
                        ty += (dy / dist) * f * 10;
                        targetGlow = Math.max(targetGlow, f);
                    }
                }

                d.ox += (tx - d.ox) * Math.min(1, 0.14 * dt);
                d.oy += (ty - d.oy) * Math.min(1, 0.14 * dt);
                d.glow = Math.max(targetGlow, d.glow * Math.pow(0.94, dt));

                if (d.glow < 0.04) {
                    baseSq.push(d.x + d.ox, d.y + d.oy);
                } else {
                    const size = 2 + d.glow * 3.5;
                    ctx.fillStyle = `rgba(${colors.hi},${(0.35 + d.glow * 0.65).toFixed(3)})`;
                    ctx.fillRect(d.x + d.ox - size / 2, d.y + d.oy - size / 2, size, size);
                }
            }

            // Todas las ubicaciones en reposo se pintan en un solo trazo
            ctx.fillStyle = `rgba(${colors.base},0.22)`;
            ctx.beginPath();
            for (let k = 0; k < baseSq.length; k += 2) ctx.rect(baseSq[k] - 1, baseSq[k + 1] - 1, 2, 2);
            ctx.fill();

            if (reduceMotion) return;
            for (const p of pickers) {
                advancePicker(p, dt);
                const t = p.trail;
                for (let k = 2; k < t.length; k += 2) {
                    ctx.strokeStyle = `rgba(${colors.hi},${((k / t.length) * 0.75).toFixed(3)})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(t[k - 2], t[k - 1]); ctx.lineTo(t[k], t[k + 1]); ctx.stroke();
                }
                ctx.fillStyle = `rgba(${colors.hi},0.95)`;
                ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
            }
        };

        const frame = (now) => {
            const dt = last ? Math.min(3, (now - last) / 16.67) : 1;
            last = now;
            draw(dt);
            rafId = requestAnimationFrame(frame);
        };
        const start = () => {
            if (running || reduceMotion || !visible || document.hidden) return;
            running = true; last = 0;
            rafId = requestAnimationFrame(frame);
        };
        const stop = () => { running = false; cancelAnimationFrame(rafId); };

        hero.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            const rect = canvas.getBoundingClientRect();
            pointer.x = e.clientX - rect.left;
            pointer.y = e.clientY - rect.top;
            pointer.active = true;
        }, { passive: true });
        hero.addEventListener('pointerleave', () => { pointer.active = false; });
        hero.addEventListener('pointerdown', (e) => {
            if (reduceMotion || e.target.closest('a, button, input, figure')) return;
            const rect = canvas.getBoundingClientRect();
            ripples.push({ x: e.clientX - rect.left, y: e.clientY - rect.top, r: 0 });
            if (ripples.length > 4) ripples.shift();
        });

        new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            visible ? start() : stop();
        }).observe(hero);
        document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
        document.addEventListener('themechange', () => { readColors(); if (reduceMotion) draw(1); });

        let resizeQueued = false;
        new ResizeObserver(() => {
            if (resizeQueued) return;
            resizeQueued = true;
            requestAnimationFrame(() => { resizeQueued = false; resize(); });
        }).observe(hero);

        readColors();
        resize();
        requestAnimationFrame(() => canvas.classList.add('ready'));
        start();
    })();

    /* ══════════ CONSOLA INTERACTIVA ══════════ */
    const Terminal = (() => {
        const term = $('#term');
        if (!term) return null;
        const out = $('#term-out');
        const body = $('#term-body');
        const form = $('#term-form');
        const input = $('#term-input');
        const MAX_LINES = 400;
        const history = [];
        let historyIndex = 0;
        let busy = false;

        /* Cada línea se arma con nodos DOM (nunca innerHTML) para que nada de lo escrito se interprete como HTML */
        const span = (text, cls) => {
            const el = document.createElement('span');
            if (cls) el.className = cls;
            el.textContent = text;
            return el;
        };
        const link = (text, href, external) => {
            const a = document.createElement('a');
            a.href = href;
            a.textContent = text;
            if (external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
            return a;
        };
        const bar = (chars, cls) => {
            const el = document.createElement('span');
            el.className = `t-bar ${cls || ''}`;
            el.style.width = `${Math.max(0.4, chars)}ch`;
            return el;
        };
        const scrollDown = () => { body.scrollTop = body.scrollHeight; };
        const print = (...parts) => {
            const row = document.createElement('div');
            parts.forEach((p) => row.append(typeof p === 'string' ? document.createTextNode(p) : p));
            out.appendChild(row);
            while (out.childElementCount > MAX_LINES) out.firstElementChild.remove();
            scrollDown();
            return row;
        };
        const blank = () => print('');
        const echo = (cmd) => {
            const prompt = span('aldo@portafolio:', 't-prompt');
            const dir = document.createElement('b');
            dir.textContent = '~';
            prompt.append(dir, '$');
            const row = print(prompt, cmd);
            row.className = 't-cmd';
        };
        const pad = (str, len) => (str.length >= len ? str : str + ' '.repeat(len - str.length));

        /* Distancia de edición, para sugerir el comando correcto ante un error de tipeo */
        const levenshtein = (a, b) => {
            const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
            for (let i = 1; i <= a.length; i++) {
                let prev = dp[0];
                dp[0] = i;
                for (let j = 1; j <= b.length; j++) {
                    const tmp = dp[j];
                    dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
                    prev = tmp;
                }
            }
            return dp[b.length];
        };

        /* Clasificación ABC (Pareto 80/15/5) */
        const parseQuantities = (args) => {
            const values = args.join(' ').split(/[\s;]+/).filter(Boolean).map((raw) => {
                // Acepta separador de miles con punto o coma (1.200 / 1,200)
                const clean = /^\d{1,3}([.,]\d{3})+$/.test(raw) ? raw.replace(/[.,]/g, '') : raw.replace(',', '.');
                return Number(clean);
            });
            return values;
        };
        const runAbc = (args) => {
            const values = parseQuantities(args);
            if (!values.length) {
                print(span('Uso: ', 't-dim'), span('abc <cantidades>', 't-ok'), span('  ej. abc 500 300 120 60 20', 't-dim'));
                return;
            }
            if (values.some((v) => !Number.isFinite(v) || v <= 0)) {
                print(span('Error: ', 't-err'), 'todas las cantidades deben ser números positivos.');
                return;
            }
            if (values.length > 25) {
                print(span('Error: ', 't-err'), 'máximo 25 productos por consulta.');
                return;
            }
            const total = values.reduce((s, v) => s + v, 0);
            const rows = values.map((v, idx) => ({ sku: `SKU-${String(idx + 1).padStart(2, '0')}`, v })).sort((a, b) => b.v - a.v);
            const summary = { A: [0, 0], B: [0, 0], C: [0, 0] };
            let cumulative = 0;
            print(span(pad('SKU', 9) + pad('Rotación', 11) + pad('%', 8) + 'Clase', 't-dim'));
            rows.forEach((row) => {
                const share = (row.v / total) * 100;
                const cls = cumulative < 80 ? 'A' : cumulative < 95 ? 'B' : 'C';
                cumulative += share;
                summary[cls][0] += 1;
                summary[cls][1] += share;
                const qty = Number.isInteger(row.v) ? row.v.toLocaleString('es-PE') : row.v.toFixed(2);
                print(pad(row.sku, 9) + pad(qty, 11) + pad(`${share.toFixed(1)}%`, 8),
                    span(cls, cls === 'A' ? 't-ok' : cls === 'B' ? 't-warn' : 't-err'),
                    bar(share / 4, cls === 'A' ? '' : cls.toLowerCase()));
            });
            blank();
            const advice = { A: 'ubicar cerca de despacho, altura de cintura', B: 'zona intermedia', C: 'niveles altos o fondo del pasillo' };
            ['A', 'B', 'C'].forEach((c) => {
                if (!summary[c][0]) return;
                print(span(`Clase ${c}: `, c === 'A' ? 't-ok' : c === 'B' ? 't-warn' : 't-err'),
                    `${summary[c][0]} producto(s), ${summary[c][1].toFixed(1)}% del movimiento → `, span(advice[c], 't-dim'));
            });
            print(span('Versión completa con mapa y CSV: ', 't-dim'), link('simulador de slotting', PROJECTS[0].url));
        };

        const findProject = (query) => {
            const q = normalize(query);
            if (!q) return null;
            const n = Number(q);
            if (Number.isInteger(n) && n >= 1 && n <= PROJECTS.length) return PROJECTS[n - 1];
            return PROJECTS.find((p) => p.id.startsWith(q) || normalize(p.name).includes(q)) || null;
        };

        const COMMANDS = {
            help: {
                desc: 'Lista de comandos',
                run: () => {
                    print(span('Comandos disponibles:', 't-strong'));
                    Object.entries(COMMANDS).forEach(([name, c]) => {
                        if (!c.hidden) print('  ', span(pad(name, 13), 't-ok'), span(c.desc, 't-dim'));
                    });
                    print(span('Atajos: ', 't-dim'), 'Tab autocompleta · ↑↓ historial · Ctrl+L limpia · Ctrl+K paleta');
                },
            },
            whoami: {
                desc: 'Quién soy',
                run: () => {
                    print(span('Aldo Héctor Delgado Congalla', 't-strong'));
                    print('Auxiliar de Slotting en ', span('Saga Falabella', 't-ok'), ' · Lima, Perú');
                    print('Último ciclo de Desarrollo de Sistemas de Información (I.S. María Elena Moyano)');
                    print(span('→ Uno la operación del almacén con datos y software.', 't-dim'));
                },
            },
            experiencia: {
                desc: 'Trayectoria laboral',
                run: () => {
                    print(span('2026 — hoy  ', 't-ok'), span('Auxiliar de Slotting', 't-strong'), ' · Saga Falabella');
                    print(span('            asignación y reubicación por rotación, control de ocupación, reportes', 't-dim'));
                    print(span('2025 — 2026 ', 't-ok'), span('Auxiliar de Almacén', 't-strong'), ' · Saga Falabella');
                    print(span('            picking, recepción, inventarios cíclicos, maquinaria', 't-dim'));
                    print(span('2023 — 2024 ', 't-ok'), span('Auxiliar de Caja', 't-strong'), ' · Tienda Familiar');
                    print(span('            registro de ingresos y egresos en Excel, atención al cliente', 't-dim'));
                },
            },
            proyectos: {
                desc: 'Mis proyectos (usa: abrir <n>)',
                run: () => {
                    PROJECTS.forEach((p, i) => {
                        print(span(`[${i + 1}] `, 't-ok'), span(pad(p.name, 32), 't-strong'), span(p.metric, 't-info'));
                        print(span(`    ${p.desc}`, 't-dim'));
                    });
                    print(span('Escribe ', 't-dim'), span('abrir 1', 't-ok'), span(' (o el nombre) para verlo.', 't-dim'));
                },
            },
            abrir: {
                desc: 'Abre un proyecto: abrir <n|nombre>',
                run: (args) => {
                    const project = findProject(args.join(' '));
                    if (!project) {
                        print(span('No encontré ese proyecto. ', 't-err'), 'Escribe ', span('proyectos', 't-ok'), ' para ver la lista.');
                        return;
                    }
                    print(span('Abriendo ', 't-dim'), span(project.name, 't-strong'), span(' …', 't-dim'));
                    setTimeout(() => openUrl(project.url, project.external), reduceMotion ? 0 : 450);
                },
            },
            skills: {
                desc: 'Competencias con nivel',
                run: () => {
                    const skills = [
                        ['Slotting y ubicaciones', 9], ['Picking / recepción', 9], ['Inventarios cíclicos', 8],
                        ['Excel (tablas dinámicas)', 7], ['Power BI', 6], ['HTML / CSS', 7],
                        ['JavaScript', 6], ['PHP / MySQL', 5], ['Git y GitHub', 6],
                    ];
                    skills.forEach(([name, level]) => print(pad(name, 26), bar(level * 2), span(`${level}/10`, 't-dim')));
                    print(span('Maquinaria: ', 't-ok'), 'transpaleta eléctrica, montacargas, tritón, trilateral');
                },
            },
            formacion: {
                desc: 'Estudios y certificados',
                run: () => {
                    print(span('Desarrollo de Sistemas de Información', 't-strong'), span(' · último ciclo', 't-ok'));
                    print(span('  Instituto Superior María Elena Moyano', 't-dim'));
                    print(span('Power BI — 50 horas', 't-strong'), span(' · jun 2026', 't-ok'));
                    print(span('  Instituto Europeo de Posgrado · Madrid, España', 't-dim'));
                },
            },
            contacto: {
                desc: 'Cómo contactarme',
                run: () => {
                    print(pad('Correo', 10), link(CONTACT.email, `mailto:${CONTACT.email}`));
                    print(pad('WhatsApp', 10), link('+51 982 184 836', CONTACT.whatsapp, true));
                    print(pad('LinkedIn', 10), link('in/aldo-dc-218a71415', CONTACT.linkedin, true));
                    print(pad('GitHub', 10), link('github.com/Aldoyzx', CONTACT.github, true));
                    print(span('Tip: escribe ', 't-dim'), span('copiar', 't-ok'), span(' para copiar mi correo.', 't-dim'));
                },
            },
            copiar: {
                desc: 'Copia mi correo',
                run: async () => {
                    const ok = await copyText(CONTACT.email);
                    print(ok ? span('✓ Correo copiado al portapapeles', 't-ok') : span(`No se pudo copiar: ${CONTACT.email}`, 't-warn'));
                },
            },
            cv: {
                desc: 'Descarga mi CV en PDF',
                run: () => { print(span('↓ Descargando CV-Aldo-Delgado-Congalla.pdf', 't-ok')); downloadCv(); },
            },
            abc: {
                desc: 'Clasificación ABC: abc 500 300 120…',
                run: runAbc,
            },
            ir: {
                desc: 'Ir a una sección: ir <seccion>',
                run: (args) => {
                    const q = normalize(args.join(' '));
                    const section = SECTIONS.find((s) => q && (s.name.startsWith(q) || s.id.startsWith(q)));
                    if (!section) {
                        print(span('Secciones: ', 't-dim'), SECTIONS.map((s) => s.name).join(', '));
                        return;
                    }
                    print(span(`→ ${section.title}`, 't-ok'));
                    scrollToId(section.id);
                },
            },
            tema: {
                desc: 'Cambia el tema: tema [claro|oscuro]',
                run: (args) => {
                    const arg = normalize(args[0] || '');
                    const target = arg.startsWith('cl') || arg === 'light' ? 'light'
                        : arg.startsWith('os') || arg === 'dark' ? 'dark'
                            : Theme.current() === 'light' ? 'dark' : 'light';
                    const r = term.getBoundingClientRect();
                    Theme.set(target, { x: r.left + r.width / 2, y: r.top + 30 });
                    print(span(`Tema ${target === 'light' ? 'claro' : 'oscuro'} activado`, 't-ok'));
                },
            },
            fecha: {
                desc: 'Fecha y hora en Lima',
                run: () => {
                    const now = new Intl.DateTimeFormat('es-PE', { dateStyle: 'full', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date());
                    print(span(now, 't-info'));
                },
            },
            historial: {
                desc: 'Comandos que usaste',
                run: () => {
                    if (!history.length) { print(span('(vacío)', 't-dim')); return; }
                    history.forEach((h, i) => print(span(pad(String(i + 1), 4), 't-dim'), h));
                },
            },
            buscar: {
                desc: 'Abre la paleta de comandos',
                run: () => { print(span('Abriendo paleta…', 't-dim')); setTimeout(() => Palette && Palette.open(), 150); },
            },
            clear: {
                desc: 'Limpia la pantalla',
                run: () => { out.textContent = ''; },
            },
            echo: { desc: 'Repite el texto', hidden: true, run: (args) => print(args.join(' ')) },
            sudo: {
                desc: 'Superusuario', hidden: true,
                run: () => print(span('Permiso denegado: ', 't-err'), 'este intento quedará registrado con el jefe de almacén 😄'),
            },
            exit: { desc: 'Salir', hidden: true, run: () => print(span('No hay salida… mejor escribe ', 't-dim'), span('contacto', 't-ok')) },
        };
        const ALIASES = { ayuda: 'help', cls: 'clear', limpiar: 'clear', about: 'whoami', perfil: 'whoami', quien: 'whoami', projects: 'proyectos', open: 'abrir', contact: 'contacto', habilidades: 'skills', estudios: 'formacion', theme: 'tema', date: 'fecha', history: 'historial', ls: 'proyectos', cd: 'ir' };

        const execute = async (raw) => {
            const line = raw.trim();
            echo(line);
            if (!line) return;
            history.push(line);
            if (history.length > 50) history.shift();
            historyIndex = history.length;

            const [first, ...args] = line.split(/\s+/);
            const name = normalize(first);
            const key = COMMANDS[name] ? name : ALIASES[name];
            if (key) {
                await COMMANDS[key].run(args);
                return;
            }
            const names = [...Object.keys(COMMANDS).filter((n) => !COMMANDS[n].hidden), ...Object.keys(ALIASES)];
            const best = names.map((n) => [n, levenshtein(name, n)]).sort((a, b) => a[1] - b[1])[0];
            const row = print(span('comando no encontrado: ', 't-err'), first);
            if (best && best[1] <= 2) row.append(span(' · ¿quisiste decir ', 't-dim'), span(ALIASES[best[0]] || best[0], 't-ok'), span('?', 't-dim'));
            else row.append(span(' · escribe ', 't-dim'), span('help', 't-ok'));
        };

        /* Autocompletado con Tab: comandos y sus argumentos */
        const complete = () => {
            const value = input.value;
            const parts = value.split(/\s+/);
            let options = [];
            let prefix = '';
            if (parts.length <= 1) {
                options = Object.keys(COMMANDS).filter((n) => !COMMANDS[n].hidden);
            } else {
                const cmd = ALIASES[normalize(parts[0])] || normalize(parts[0]);
                prefix = `${parts[0]} `;
                if (cmd === 'abrir') options = PROJECTS.map((p) => p.id);
                else if (cmd === 'ir') options = SECTIONS.map((s) => s.name);
                else if (cmd === 'tema') options = ['claro', 'oscuro'];
            }
            const current = normalize(parts[parts.length - 1] || '');
            const matches = options.filter((o) => o.startsWith(current));
            if (matches.length === 1) {
                input.value = `${prefix}${matches[0]}${parts.length <= 1 ? ' ' : ''}`;
            } else if (matches.length > 1) {
                echo(value);
                print(span(matches.join('   '), 't-info'));
            }
        };

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (busy) return;
            const value = input.value;
            input.value = '';
            await execute(value);
            scrollDown();
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (historyIndex > 0) { historyIndex -= 1; input.value = history[historyIndex]; }
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (historyIndex < history.length - 1) { historyIndex += 1; input.value = history[historyIndex]; }
                else { historyIndex = history.length; input.value = ''; }
            } else if (e.key === 'Tab' && input.value.trim()) {
                e.preventDefault();
                complete();
            } else if (e.key.toLowerCase() === 'l' && e.ctrlKey) {
                e.preventDefault();
                out.textContent = '';
            }
        });

        // Clic en cualquier parte de la consola enfoca el campo, salvo que se esté seleccionando texto
        body.addEventListener('click', (e) => {
            if (e.target.closest('a')) return;
            if (String(window.getSelection && window.getSelection()) === '') input.focus({ preventScroll: true });
        });

        /* Escribe un comando letra por letra y lo ejecuta (demo y botones rápidos) */
        const typeAndRun = (cmd) => new Promise((resolve) => {
            if (busy) { resolve(); return; }
            if (reduceMotion) { execute(cmd).then(resolve); return; }
            busy = true;
            input.value = '';
            let i = 0;
            const tick = () => {
                input.value = cmd.slice(0, ++i);
                if (i < cmd.length) setTimeout(tick, 38 + Math.random() * 40);
                else setTimeout(async () => { input.value = ''; busy = false; await execute(cmd); resolve(); }, 220);
            };
            tick();
        });

        $$('#term-chips [data-cmd]').forEach((chip) => {
            chip.addEventListener('click', () => {
                term.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
                typeAndRun(chip.dataset.cmd);
            });
        });

        // Arranque: banner + demo automática la primera vez que la consola entra en pantalla
        const boot = () => {
            print(span('ADC-OS v4.1', 't-ok'), span(' · portafolio interactivo · JavaScript puro', 't-dim'));
            print(span(`Último acceso: ${new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date())} desde Lima`, 't-dim'));
            blank();
            setTimeout(() => typeAndRun('whoami').then(() => {
                blank();
                print(span('Escribe ', 't-dim'), span('help', 't-ok'), span(' para ver todo lo que puedes hacer.', 't-dim'));
            }), reduceMotion ? 0 : 600);
        };
        const io = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) { io.disconnect(); boot(); }
        }, { threshold: 0.35 });
        io.observe(term);

        return { run: typeAndRun };
    })();

    /* ══════════ PALETA DE COMANDOS (Ctrl+K / ⌘K) ══════════ */
    const Palette = (() => {
        const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
        const kbdLabel = $('#cmdk-kbd');
        if (kbdLabel) kbdLabel.textContent = isMac ? '⌘ K' : 'Ctrl K';

        const goTo = (id) => () => scrollToId(id);
        const ITEMS = [
            ...SECTIONS.map((s) => ({ group: 'Ir a', icon: s.icon, title: s.title, sub: `Sección ${s.title.toLowerCase()}`, keys: s.name, run: goTo(s.id) })),
            ...PROJECTS.map((p, i) => ({ group: 'Proyectos', icon: `P${i + 1}`, title: p.name, sub: `${p.metric} · ${p.desc}`, keys: `${p.id} proyecto demo`, run: () => openUrl(p.url, p.external) })),
            { group: 'Acciones', icon: '↓', title: 'Descargar CV', sub: 'PDF actualizado', keys: 'cv curriculum pdf', run: () => { downloadCv(); toast('Descargando CV'); } },
            { group: 'Acciones', icon: '@', title: 'Copiar correo', sub: CONTACT.email, keys: 'email mail', run: copyEmail },
            { group: 'Acciones', icon: '◐', title: 'Cambiar tema', sub: 'Claro / oscuro', keys: 'tema dark light modo', kbd: 'T', run: () => Theme.toggle() },
            { group: 'Acciones', icon: '>_', title: 'Abrir la consola', sub: 'Explora mi perfil con comandos', keys: 'terminal comandos', run: () => { scrollToId('terminal'); setTimeout(() => { const i = $('#term-input'); if (i) i.focus({ preventScroll: true }); }, reduceMotion ? 0 : 700); } },
            { group: 'Acciones', icon: 'ABC', title: 'Probar clasificación ABC', sub: 'Demo de slotting en la consola', keys: 'slotting pareto', run: () => { scrollToId('terminal'); if (Terminal) setTimeout(() => Terminal.run('abc 500 300 120 60 20'), reduceMotion ? 0 : 700); } },
            { group: 'Enlaces', icon: 'WA', title: 'WhatsApp', sub: '+51 982 184 836', keys: 'whatsapp mensaje telefono', run: () => openUrl(CONTACT.whatsapp, true) },
            { group: 'Enlaces', icon: 'in', title: 'LinkedIn', sub: 'in/aldo-dc-218a71415', keys: 'linkedin perfil', run: () => openUrl(CONTACT.linkedin, true) },
            { group: 'Enlaces', icon: 'GH', title: 'GitHub', sub: 'github.com/Aldoyzx', keys: 'github codigo repos', run: () => openUrl(CONTACT.github, true) },
        ];

        // Construcción del diálogo
        const overlay = document.createElement('div');
        overlay.className = 'cmdk';
        overlay.hidden = true;
        overlay.innerHTML = `
            <div class="cmdk-panel" role="dialog" aria-modal="true" aria-label="Paleta de comandos">
                <div class="cmdk-search">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                    <input type="text" id="cmdk-input" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list" placeholder="Busca secciones, proyectos o acciones…" spellcheck="false" autocomplete="off" maxlength="60">
                    <kbd>Esc</kbd>
                </div>
                <ul class="cmdk-list" id="cmdk-list" role="listbox" aria-label="Resultados"></ul>
                <div class="cmdk-foot"><span><kbd>↑↓</kbd>navegar</span><span><kbd>Enter</kbd>abrir</span><span><kbd>Esc</kbd>cerrar</span></div>
            </div>`;
        document.body.appendChild(overlay);
        const input = $('#cmdk-input', overlay);
        const list = $('#cmdk-list', overlay);

        let results = [];
        let selected = 0;
        let lastFocus = null;
        let closeTimer = 0;

        // Coincidencia difusa: subcadena directa puntúa más; si no, letras en orden
        const score = (item, q) => {
            if (!q) return 1;
            const title = normalize(item.title);
            const hay = `${title} ${normalize(item.keys || '')} ${normalize(item.group)}`;
            const at = title.indexOf(q);
            if (at === 0) return 300;
            if (at > 0) return 200 - at;
            if (hay.includes(q)) return 120;
            // Letras en orden dentro del título, con pocos saltos (evita coincidencias absurdas)
            let pos = 0, gaps = 0;
            for (const ch of q) {
                const found = title.indexOf(ch, pos);
                if (found === -1) return 0;
                gaps += found - pos;
                pos = found + 1;
            }
            return gaps <= q.length * 2 ? 80 - gaps : 0;
        };

        const highlight = (title, q) => {
            const frag = document.createDocumentFragment();
            const at = q ? normalize(title).indexOf(q) : -1;
            if (at < 0) { frag.append(title); return frag; }
            const mark = document.createElement('mark');
            mark.textContent = title.slice(at, at + q.length);
            frag.append(title.slice(0, at), mark, title.slice(at + q.length));
            return frag;
        };

        const updateSelection = () => {
            $$('.cmdk-item', list).forEach((el, i) => el.setAttribute('aria-selected', String(i === selected)));
            const active = $(`#cmdk-opt-${selected}`, list);
            if (active) {
                input.setAttribute('aria-activedescendant', active.id);
                active.scrollIntoView({ block: 'nearest' });
            } else {
                input.removeAttribute('aria-activedescendant');
            }
        };

        const render = () => {
            const q = normalize(input.value);
            results = ITEMS.map((item) => ({ item, s: score(item, q) })).filter((r) => r.s > 0);
            if (q) results.sort((a, b) => b.s - a.s);
            results = results.map((r) => r.item);
            selected = 0;
            list.textContent = '';

            if (!results.length) {
                const empty = document.createElement('li');
                empty.className = 'cmdk-empty';
                empty.setAttribute('role', 'presentation');
                empty.textContent = 'Sin resultados. Prueba con "proyectos", "cv" o "tema".';
                list.appendChild(empty);
                updateSelection();
                return;
            }

            let group = '';
            results.forEach((item, i) => {
                if (!q && item.group !== group) {
                    group = item.group;
                    const head = document.createElement('li');
                    head.className = 'cmdk-group';
                    head.setAttribute('role', 'presentation');
                    head.textContent = group;
                    list.appendChild(head);
                }
                const li = document.createElement('li');
                li.className = 'cmdk-item';
                li.id = `cmdk-opt-${i}`;
                li.setAttribute('role', 'option');
                const icon = document.createElement('span');
                icon.className = 'ci';
                icon.setAttribute('aria-hidden', 'true');
                icon.textContent = item.icon;
                const text = document.createElement('span');
                text.className = 'ct';
                const strong = document.createElement('span');
                strong.append(highlight(item.title, q));
                const small = document.createElement('small');
                small.textContent = item.sub;
                text.append(strong, small);
                li.append(icon, text);
                if (item.kbd || q) {
                    const k = document.createElement('span');
                    k.className = 'ck';
                    k.textContent = item.kbd || item.group;
                    li.append(k);
                }
                li.addEventListener('mousemove', () => { if (selected !== i) { selected = i; updateSelection(); } });
                li.addEventListener('click', () => runSelected(i));
                list.appendChild(li);
            });
            updateSelection();
        };

        const open = () => {
            if (!overlay.hidden && overlay.classList.contains('open')) return;
            clearTimeout(closeTimer);
            lastFocus = document.activeElement;
            overlay.hidden = false;
            input.value = '';
            render();
            requestAnimationFrame(() => overlay.classList.add('open'));
            input.focus();
        };
        const close = (restoreFocus = true) => {
            overlay.classList.remove('open');
            closeTimer = setTimeout(() => { overlay.hidden = true; }, reduceMotion ? 0 : 200);
            if (restoreFocus && lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
        };
        const runSelected = (i = selected) => {
            const item = results[i];
            if (!item) return;
            close(false);
            setTimeout(item.run, 60);
        };

        input.addEventListener('input', render);
        input.addEventListener('keydown', (e) => {
            const n = results.length;
            if (e.key === 'ArrowDown') { e.preventDefault(); if (n) { selected = (selected + 1) % n; updateSelection(); } }
            else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) { selected = (selected - 1 + n) % n; updateSelection(); } }
            else if (e.key === 'Home') { e.preventDefault(); selected = 0; updateSelection(); }
            else if (e.key === 'End') { e.preventDefault(); selected = Math.max(0, n - 1); updateSelection(); }
            else if (e.key === 'Enter') { e.preventDefault(); runSelected(); }
            else if (e.key === 'Tab') { e.preventDefault(); }   // el foco se queda dentro del diálogo
        });
        overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
        overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });

        const trigger = $('#cmdk-open');
        if (trigger) trigger.addEventListener('click', open);

        document.addEventListener('keydown', (e) => {
            const key = e.key.toLowerCase();
            if ((e.ctrlKey || e.metaKey) && key === 'k') {
                e.preventDefault();
                overlay.hidden ? open() : close();
                return;
            }
            if (!overlay.hidden || isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
            if (key === '/') { e.preventDefault(); open(); }
            else if (key === 't' && !document.querySelector('.modal:not([hidden])')) { Theme.toggle(); }
        });

        return { open, close };
    })();
})();

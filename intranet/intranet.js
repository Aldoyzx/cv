/* ══════════════════════════════════════════
   INTRANET.JS — Panel personal de Aldo
   Bloqueo con PIN · calendario · guía de entrevista · práctica · notas
   Todo se guarda en el navegador (localStorage). Nada se envía a un servidor.
══════════════════════════════════════════ */
(() => {
    'use strict';

    const DATA = window.INTRANET_DATA;
    const root = document.documentElement;
    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
    const el = (tag, props = {}, ...children) => {
        const node = document.createElement(tag);
        Object.entries(props).forEach(([k, v]) => {
            if (k === 'class') node.className = v;
            else if (k === 'text') node.textContent = v;
            else if (k === 'style') node.style.cssText = v;
            else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
            else node.setAttribute(k, v);
        });
        children.flat().forEach((c) => c != null && node.append(c));
        return node;
    };
    const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
    const normalize = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    const toast = (msg) => {
        const t = el('div', { class: 'toast', text: msg });
        $('#toasts').append(t);
        setTimeout(() => t.remove(), 2600);
    };

    if (!DATA) {
        document.body.textContent = 'No se pudo cargar el contenido de la intranet (data.js).';
        return;
    }

    /* ══════════ ALMACENAMIENTO ══════════ */
    const Store = (() => {
        const KEY = 'adc_intranet_v1';
        const empty = () => ({ events: [], answers: {}, status: {}, checklist: {}, notes: '', favorites: {}, books: {}, bg: { interval: 30, dim: 45, original: true, scene: 'storm', palette: 'suave', peak: 'everest' } });
        let state = empty();
        try {
            const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
            if (raw && typeof raw === 'object') state = { ...empty(), ...raw };
        } catch (e) { /* datos corruptos: se empieza vacío */ }

        const persist = () => {
            try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { toast('No se pudo guardar (almacenamiento lleno o bloqueado)'); return false; }
        };
        const saveSoon = debounce(persist, 400);
        return {
            get: () => state,
            save: persist,
            saveSoon,
            replace: (next) => { state = { ...empty(), ...next }; persist(); },
        };
    })();

    /* ══════════ BLOQUEO CON PIN ══════════
       PBKDF2 + sal aleatoria. Protege de miradas en este dispositivo; no cifra el contenido. */
    const Lock = (() => {
        const PIN_KEY = 'adc_intranet_pin';
        const SESSION_KEY = 'adc_intranet_open';
        const form = $('#lock-form');
        const pin = $('#lock-pin');
        const pin2 = $('#lock-pin2');
        const err = $('#lock-error');
        const hasCrypto = !!(window.crypto && crypto.subtle);
        let failures = 0;
        let blockedUntil = 0;

        const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
        const fromHex = (hex) => new Uint8Array(hex.match(/.{2}/g).map((h) => parseInt(h, 16)));
        const derive = async (value, saltHex) => {
            const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(value), 'PBKDF2', false, ['deriveBits']);
            const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: fromHex(saltHex), iterations: 150000, hash: 'SHA-256' }, key, 256);
            return toHex(bits);
        };
        const stored = () => { try { return JSON.parse(localStorage.getItem(PIN_KEY) || 'null'); } catch (e) { return null; } };
        const isSetup = () => !!stored();

        const fail = (msg) => {
            err.textContent = msg;
            form.classList.remove('shake');
            void form.offsetWidth;
            form.classList.add('shake');
        };
        const open = () => {
            try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) { /* sin sessionStorage */ }
            $('#lock').hidden = true;
            $('#app').hidden = false;
            App.start();
        };
        const showSetupMode = () => {
            $('#lock-title').textContent = 'Crea tu PIN';
            $('#lock-msg').textContent = 'Primera vez aquí: elige un PIN de al menos 4 caracteres.';
            pin2.classList.remove('hidden');
            pin2.required = true;
            $('#lock-btn').textContent = 'Crear PIN y entrar';
            $('#lock-reset').hidden = true;
        };

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            err.textContent = '';
            const value = pin.value.trim();
            if (!hasCrypto) { fail('Abre la intranet desde https o localhost (el navegador bloquea el cifrado en archivos locales).'); return; }
            if (value.length < 4) { fail('El PIN debe tener al menos 4 caracteres.'); return; }

            if (!isSetup()) {
                if (value !== pin2.value.trim()) { fail('Los PIN no coinciden.'); return; }
                const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
                localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: await derive(value, salt) }));
                pin.value = pin2.value = '';
                open();
                return;
            }
            const now = Date.now();
            if (now < blockedUntil) { fail(`Demasiados intentos. Espera ${Math.ceil((blockedUntil - now) / 1000)} s.`); return; }
            const { salt, hash } = stored();
            if ((await derive(value, salt)) === hash) {
                failures = 0;
                pin.value = '';
                open();
            } else {
                failures += 1;
                if (failures >= 5) { blockedUntil = now + 30000; failures = 0; }
                pin.value = '';
                fail('PIN incorrecto.');
            }
        });

        $('#lock-reset').addEventListener('click', () => {
            if (!window.confirm('¿Restablecer el PIN? Tus eventos y notas se conservan; solo crearás un PIN nuevo.')) return;
            localStorage.removeItem(PIN_KEY);
            showSetupMode();
            pin.focus();
        });

        const lockNow = () => {
            try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* nada */ }
            window.location.reload();
        };

        const init = () => {
            let already = false;
            try { already = sessionStorage.getItem(SESSION_KEY) === '1'; } catch (e) { already = false; }
            if (already && isSetup()) { open(); return; }
            if (!isSetup()) showSetupMode();
            pin.focus();
        };
        return { init, lockNow };
    })();

    /* ══════════ FECHAS ══════════ */
    const pad2 = (n) => String(n).padStart(2, '0');
    const keyOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
    const eventDate = (ev) => { const d = parseKey(ev.date); if (ev.time) { const [h, mi] = ev.time.split(':').map(Number); d.setHours(h, mi); } else d.setHours(23, 59); return d; };
    const fmt = (d, opts) => new Intl.DateTimeFormat('es-PE', opts).format(d);
    const TYPES = {
        entrevista: { name: 'Entrevista', color: '#D4FF3F' },
        estudio: { name: 'Estudio', color: '#7CD4FF' },
        trabajo: { name: 'Trabajo', color: '#FFCF5C' },
        personal: { name: 'Personal', color: '#C4A1FF' },
    };
    const sortedEvents = () => [...Store.get().events].sort((a, b) => eventDate(a) - eventDate(b));

    /* ══════════ NAVEGACIÓN ══════════ */
    const VIEWS = ['panel', 'calendario', 'entrevista', 'practica', 'inspiracion', 'notas'];
    const show = (view, push = true) => {
        if (!VIEWS.includes(view)) view = 'panel';
        $$('.view').forEach((v) => { const on = v.id === `view-${view}`; v.hidden = !on; v.classList.toggle('active', on); });
        $$('.nav-btn').forEach((b) => {
            const on = b.dataset.view === view;
            b.classList.toggle('active', on);
            on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
        });
        document.body.classList.toggle('insp-on', view === 'inspiracion');
        if (view !== 'inspiracion' && typeof Contemplate !== 'undefined') Contemplate.hide();
        Backgrounds.setActive(view === 'inspiracion');
        if (push) history.replaceState(null, '', `#${view}`);
        window.scrollTo(0, 0);
        if (view === 'panel') Panel.render();
    };

    /* ══════════ PANEL ══════════ */
    const Panel = (() => {
        let tipIndex = Math.floor(Date.now() / 86400000) % DATA.tips.length;

        const evItem = (ev, withActions = false) => {
            const d = parseKey(ev.date);
            const type = TYPES[ev.type] || TYPES.personal;
            const li = el('li', { class: 'ev' },
                el('div', { class: 'ev-date' }, el('b', { text: String(d.getDate()) }), fmt(d, { month: 'short' })),
                el('div', { class: 'ev-body' },
                    el('strong', { text: ev.title }),
                    el('small', { text: `${ev.time || 'Todo el día'} · ${type.name}` })),
                el('span', { class: 'ev-dot', style: `background:${type.color}` }));
            if (withActions) li.lastChild.replaceWith(Calendar.actions(ev));
            return li;
        };

        const render = () => {
            const now = new Date();
            const h = Number(fmt(now, { hour: 'numeric', hour12: false, timeZone: 'America/Lima' }));
            $('#greeting').textContent = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
            $('#today-label').textContent = fmt(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Lima' });

            const future = sortedEvents().filter((ev) => eventDate(ev) >= now);
            const next = future.find((ev) => ev.type === 'entrevista') || future[0];
            const box = $('#next-event');
            box.textContent = '';
            if (next) {
                const diff = eventDate(next) - now;
                const days = Math.floor(diff / 86400000);
                const hours = Math.floor((diff % 86400000) / 3600000);
                box.append(
                    el('span', { class: 'mono', text: next.type === 'entrevista' ? 'Próxima entrevista' : 'Próximo evento' }),
                    el('h2', { text: next.title }),
                    el('span', { text: `${fmt(parseKey(next.date), { weekday: 'long', day: 'numeric', month: 'long' })}${next.time ? ` · ${next.time}` : ''}` }),
                    el('div', { class: 'count' }, days > 0 ? String(days) : String(hours), el('small', { text: days > 0 ? (days === 1 ? 'día' : 'días') : (hours === 1 ? 'hora' : 'horas') })),
                    el('button', { class: 'btn sm', type: 'button', text: 'Prepararme', onclick: () => show('entrevista') }));
            } else {
                box.append(el('span', { class: 'mono', text: 'Agenda libre' }), el('h2', { text: 'No tienes eventos próximos' }),
                    el('span', { text: 'Agrega tu próxima entrevista para ver la cuenta regresiva.' }),
                    el('button', { class: 'btn sm', type: 'button', text: 'Agregar evento', onclick: () => { show('calendario'); $('#ev-title').focus(); } }));
            }

            const limit = new Date(now.getTime() + 14 * 86400000);
            const list = $('#upcoming');
            list.textContent = '';
            const soon = future.filter((ev) => eventDate(ev) <= limit);
            soon.length ? soon.slice(0, 6).forEach((ev) => list.append(evItem(ev))) : list.append(el('li', { class: 'empty', text: 'Nada en las próximas dos semanas.' }));

            $('#tip').textContent = DATA.tips[tipIndex];

            const st = Store.get();
            const mastered = DATA.questions.filter((q) => st.status[q.id] === 'ok').length;
            const checked = DATA.checklist.filter((_, i) => st.checklist[i]).length;
            $('#m-mastered').textContent = `${mastered}/${DATA.questions.length}`;
            $('#m-check').textContent = `${checked}/${DATA.checklist.length}`;
            requestAnimationFrame(() => {
                $('#m-mastered-bar').style.width = `${(mastered / DATA.questions.length) * 100}%`;
                $('#m-check-bar').style.width = `${(checked / DATA.checklist.length) * 100}%`;
            });
        };

        const init = () => {
            const facts = $('#facts');
            DATA.keyFacts.forEach((f) => facts.append(el('div', { class: 'fact' }, el('b', { text: f.value }), el('span', { text: f.label }), el('small', { text: f.note }))));
            $('#tip-next').addEventListener('click', () => { tipIndex = (tipIndex + 1) % DATA.tips.length; $('#tip').textContent = DATA.tips[tipIndex]; });
        };
        return { init, render, evItem };
    })();

    /* ══════════ CALENDARIO ══════════ */
    const Calendar = (() => {
        let cursor = new Date();
        cursor.setDate(1);
        let selected = keyOf(new Date());
        const form = $('#ev-form');
        const ICON = {
            edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
            ics: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M12 13v5M9.5 15.5 12 18l2.5-2.5"/></svg>',
        };

        const icsEscape = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
        const downloadIcs = (ev) => {
            const day = ev.date.replace(/-/g, '');
            const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aldo DC//Intranet//ES', 'BEGIN:VEVENT',
                `UID:${ev.id}@aldoyzx.github.io`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`];
            if (ev.time) {
                const [h, m] = ev.time.split(':');
                const end = new Date(eventDate(ev).getTime() + 3600000);
                lines.push(`DTSTART;TZID=America/Lima:${day}T${h}${m}00`,
                    `DTEND;TZID=America/Lima:${keyOf(end).replace(/-/g, '')}T${pad2(end.getHours())}${pad2(end.getMinutes())}00`);
            } else {
                const next = parseKey(ev.date); next.setDate(next.getDate() + 1);
                lines.push(`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${keyOf(next).replace(/-/g, '')}`);
            }
            lines.push(`SUMMARY:${icsEscape(ev.title)}`);
            if (ev.notes) lines.push(`DESCRIPTION:${icsEscape(ev.notes)}`);
            if (ev.type === 'entrevista') lines.push('BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Entrevista en 2 horas', 'END:VALARM');
            lines.push('END:VEVENT', 'END:VCALENDAR');
            const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
            const a = el('a', { href: URL.createObjectURL(blob), download: `${ev.title.replace(/[^\w\- ]+/g, '').trim() || 'evento'}.ics` });
            document.body.append(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            toast('Evento descargado: ábrelo para agregarlo a Google Calendar');
        };

        const actions = (ev) => {
            const wrap = el('div', { class: 'ev-actions' });
            const edit = el('button', { type: 'button', 'aria-label': `Editar ${ev.title}`, onclick: () => fillForm(ev) });
            edit.innerHTML = ICON.edit;
            const ics = el('button', { type: 'button', 'aria-label': `Descargar ${ev.title} para Google Calendar`, onclick: () => downloadIcs(ev) });
            ics.innerHTML = ICON.ics;
            wrap.append(edit, ics);
            return wrap;
        };

        const resetForm = () => {
            form.reset();
            $('#ev-id').value = '';
            $('#ev-date').value = selected;
            $('#ev-form-title').textContent = 'Nuevo evento';
            $('#ev-cancel').hidden = true;
            $('#ev-delete').hidden = true;
        };
        const fillForm = (ev) => {
            $('#ev-id').value = ev.id;
            $('#ev-title').value = ev.title;
            $('#ev-date').value = ev.date;
            $('#ev-time').value = ev.time || '';
            $('#ev-type').value = ev.type;
            $('#ev-notes').value = ev.notes || '';
            $('#ev-form-title').textContent = 'Editar evento';
            $('#ev-cancel').hidden = false;
            $('#ev-delete').hidden = false;
            $('#ev-title').focus();
        };

        const renderDay = () => {
            const d = parseKey(selected);
            $('#day-title').textContent = fmt(d, { weekday: 'long', day: 'numeric', month: 'long' });
            const list = $('#day-events');
            list.textContent = '';
            const evs = sortedEvents().filter((ev) => ev.date === selected);
            evs.length ? evs.forEach((ev) => list.append(Panel.evItem(ev, true))) : list.append(el('li', { class: 'empty', text: 'Sin eventos este día.' }));
        };

        const render = () => {
            const monthLabel = fmt(cursor, { month: 'long', year: 'numeric' });
            $('#cal-month').textContent = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);
            const grid = $('#cal-grid');
            grid.textContent = '';
            const first = new Date(cursor);
            const offset = (first.getDay() + 6) % 7;   // semana inicia en lunes
            const start = new Date(first); start.setDate(1 - offset);
            const today = keyOf(new Date());
            const byDay = {};
            Store.get().events.forEach((ev) => { (byDay[ev.date] = byDay[ev.date] || []).push(ev); });

            for (let i = 0; i < 42; i++) {
                const d = new Date(start); d.setDate(start.getDate() + i);
                if (i === 35 && d.getMonth() !== cursor.getMonth()) break;
                const k = keyOf(d);
                const evs = (byDay[k] || []).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
                const cell = el('button', {
                    type: 'button', role: 'gridcell',
                    class: `cal-day${d.getMonth() !== cursor.getMonth() ? ' out' : ''}${k === today ? ' today' : ''}${k === selected ? ' sel' : ''}`,
                    'aria-label': `${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${evs.length ? `, ${evs.length} evento(s)` : ''}`,
                    'aria-selected': String(k === selected),
                    onclick: () => { selected = k; if (d.getMonth() !== cursor.getMonth()) { cursor = new Date(d.getFullYear(), d.getMonth(), 1); } render(); resetForm(); },
                }, el('span', { class: 'n', text: String(d.getDate()) }));
                evs.slice(0, 2).forEach((ev) => cell.append(el('span', { class: 'cal-chip', style: `--c:${(TYPES[ev.type] || TYPES.personal).color}`, title: `${ev.time ? `${ev.time} · ` : ''}${ev.title}`, text: ev.title })));
                if (evs.length > 2) cell.append(el('span', { class: 'cal-more', text: `+${evs.length - 2} más` }));
                grid.append(cell);
            }
            renderDay();
        };

        const init = () => {
            const select = $('#ev-type');
            Object.entries(TYPES).forEach(([k, t]) => select.append(el('option', { value: k, text: t.name })));
            const legend = $('#legend');
            Object.values(TYPES).forEach((t) => legend.append(el('span', {}, el('i', { style: `background:${t.color}` }), t.name)));

            $('#cal-prev').addEventListener('click', () => { cursor.setMonth(cursor.getMonth() - 1); render(); });
            $('#cal-next').addEventListener('click', () => { cursor.setMonth(cursor.getMonth() + 1); render(); });
            $('#cal-today').addEventListener('click', () => { cursor = new Date(); cursor.setDate(1); selected = keyOf(new Date()); render(); resetForm(); });

            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const title = $('#ev-title').value.trim();
                const date = $('#ev-date').value;
                const time = $('#ev-time').value;
                if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Completa el título y la fecha'); return; }
                const st = Store.get();
                const id = $('#ev-id').value || `ev-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
                const ev = { id, title: title.slice(0, 80), date, time: /^\d{2}:\d{2}$/.test(time) ? time : '', type: TYPES[$('#ev-type').value] ? $('#ev-type').value : 'personal', notes: $('#ev-notes').value.trim().slice(0, 600) };
                const idx = st.events.findIndex((x) => x.id === id);
                idx >= 0 ? (st.events[idx] = ev) : st.events.push(ev);
                Store.save();
                selected = date;
                cursor = new Date(parseKey(date).getFullYear(), parseKey(date).getMonth(), 1);
                render();
                resetForm();
                toast(idx >= 0 ? 'Evento actualizado' : 'Evento guardado');
            });
            $('#ev-cancel').addEventListener('click', resetForm);
            $('#ev-delete').addEventListener('click', () => {
                const id = $('#ev-id').value;
                if (!id || !window.confirm('¿Eliminar este evento?')) return;
                const st = Store.get();
                st.events = st.events.filter((x) => x.id !== id);
                Store.save();
                render();
                resetForm();
                toast('Evento eliminado');
            });
            render();
            resetForm();
        };
        return { init, render, actions };
    })();

    /* ══════════ ENTREVISTA ══════════ */
    // Resalta los [datos por completar] sin usar innerHTML
    const richText = (text) => {
        const frag = document.createDocumentFragment();
        text.split(/(\[[^\]]+\])/g).forEach((part) => {
            if (!part) return;
            frag.append(/^\[.*\]$/.test(part) ? el('mark', { text: part }) : part);
        });
        return frag;
    };
    const tipsList = (tips) => el('ul', { class: 'qa-tips' }, tips.map((t) => el('li', { text: t })));

    const Interview = (() => {
        let filter = 'all';
        let query = '';
        let pitchMode = 'short';
        const catName = (id) => (DATA.categories.find((c) => c.id === id) || {}).name || '';

        const renderPitch = () => {
            const text = DATA.pitch[pitchMode];
            $('#pitch-text').textContent = text;
            const words = text.split(/\s+/).length;
            $('#pitch-meta').textContent = `${words} palabras · ≈ ${Math.round(words / 2.4)} s hablando con calma`;
            $$('[data-pitch]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.pitch === pitchMode)));
        };

        const badge = (id) => {
            const s = Store.get().status[id];
            return s === 'ok' ? el('span', { class: 'badge ok', text: 'Dominada' }) : s === 'again' ? el('span', { class: 'badge again', text: 'Repasar' }) : null;
        };

        const renderFilters = () => {
            const wrap = $('#q-filters');
            wrap.textContent = '';
            const counts = DATA.questions.reduce((acc, q) => ({ ...acc, [q.cat]: (acc[q.cat] || 0) + 1 }), {});
            [{ id: 'all', name: 'Todas' }, ...DATA.categories].forEach((c) => {
                wrap.append(el('button', { type: 'button', class: 'chip', 'aria-pressed': String(filter === c.id), onclick: () => { filter = c.id; renderFilters(); renderQuestions(); } },
                    c.name, el('span', { class: 'c', text: String(c.id === 'all' ? DATA.questions.length : counts[c.id] || 0) })));
            });
        };

        const renderQuestions = () => {
            const box = $('#qa');
            box.textContent = '';
            const st = Store.get();
            const q = normalize(query.trim());
            const list = DATA.questions.filter((item) => (filter === 'all' || item.cat === filter) && (!q || normalize(`${item.q} ${item.a}`).includes(q)));
            if (!list.length) { box.append(el('p', { class: 'empty', text: 'Ninguna pregunta coincide con la búsqueda.' })); return; }

            list.forEach((item) => {
                const n = DATA.questions.indexOf(item) + 1;
                const mine = el('textarea', { id: `mine-${item.id}`, maxlength: '2000', placeholder: 'Escribe aquí cómo lo dirías tú, con tus palabras y tus ejemplos…' });
                mine.value = st.answers[item.id] || '';
                mine.addEventListener('input', () => { Store.get().answers[item.id] = mine.value; Store.saveSoon(); });

                const statusBtn = (value, label, cls) => el('button', {
                    type: 'button', class: `btn sm ${cls}`, 'aria-pressed': String(st.status[item.id] === value),
                    onclick: () => {
                        const cur = Store.get().status;
                        cur[item.id] === value ? delete cur[item.id] : (cur[item.id] = value);
                        Store.save();
                        renderQuestions();
                    },
                }, st.status[item.id] === value ? `✓ ${label}` : label);

                const details = el('details', {},
                    el('summary', {}, el('span', { class: 'num', text: String(n).padStart(2, '0') }), el('span', {}, item.q, badge(item.id))),
                    el('div', { class: 'qa-body' },
                        el('span', { class: 'mono muted', text: catName(item.cat) }),
                        el('p', { class: 'qa-answer' }, richText(item.a)),
                        item.tips.length ? tipsList(item.tips) : null,
                        el('div', { class: 'qa-mine' }, el('label', { for: `mine-${item.id}`, text: 'Mi versión' }), mine),
                        el('div', { class: 'qa-status' }, statusBtn('ok', 'Lo domino', 'btn-ok'), statusBtn('again', 'Repasar', 'btn-warn'))));
                details.dataset.id = item.id;
                box.append(details);
            });
        };

        const renderChecklist = () => {
            const ul = $('#checklist');
            ul.textContent = '';
            const st = Store.get();
            DATA.checklist.forEach((text, i) => {
                const box = el('input', { type: 'checkbox' });
                box.checked = !!st.checklist[i];
                box.addEventListener('change', () => { Store.get().checklist[i] = box.checked; Store.save(); });
                ul.append(el('li', {}, el('label', {}, box, el('span', { text }))));
            });
        };

        const init = () => {
            $$('[data-pitch]').forEach((b) => b.addEventListener('click', () => { pitchMode = b.dataset.pitch; renderPitch(); }));
            $('#q-search').addEventListener('input', debounce((e) => { query = e.target.value; renderQuestions(); }, 150));
            DATA.askThem.forEach((t) => $('#ask-list').append(el('li', { text: t })));
            const dl = $('#glossary');
            DATA.glossary.forEach(([term, def]) => dl.append(el('div', {}, el('dt', { text: term }), el('dd', { text: def }))));
            $('#check-reset').addEventListener('click', () => { Store.get().checklist = {}; Store.save(); renderChecklist(); toast('Checklist reiniciado'); });
            $$('.subnav a').forEach((a) => a.addEventListener('click', (e) => {
                e.preventDefault();
                const target = document.getElementById(a.getAttribute('href').slice(1));
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }));
            renderPitch();
            renderFilters();
            renderQuestions();
            renderChecklist();
        };
        return { init, renderQuestions };
    })();

    /* ══════════ PRÁCTICA ══════════ */
    const Practice = (() => {
        const DURATION = 90;
        const CIRC = 119.4;
        let queue = [];
        let current = null;
        let remaining = DURATION;
        let timerId = 0;

        const setTimer = (s) => {
            remaining = s;
            $('#t-text').textContent = String(s);
            $('#t-ring').style.strokeDashoffset = String(CIRC * (1 - s / DURATION));
            $('#timer').classList.toggle('low', s <= 15);
        };
        const stop = () => { clearInterval(timerId); timerId = 0; $('#p-start').textContent = 'Iniciar 90 s'; };
        const start = () => {
            if (timerId) { stop(); return; }
            if (remaining <= 0) setTimer(DURATION);
            $('#p-start').textContent = 'Pausar';
            timerId = setInterval(() => {
                setTimer(remaining - 1);
                if (remaining <= 0) { stop(); toast('Tiempo: cierra tu respuesta en una frase'); }
            }, 1000);
        };

        const buildQueue = () => {
            const onlyPending = $('#p-pending').checked;
            const st = Store.get();
            queue = DATA.questions.filter((q) => !onlyPending || st.status[q.id] !== 'ok');
            for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
        };

        const next = () => {
            stop();
            setTimer(DURATION);
            if (!queue.length) buildQueue();
            const answer = $('#p-answer');
            answer.hidden = true;
            answer.textContent = '';
            current = queue.shift() || null;
            if (!current) {
                $('#p-cat').textContent = '¡Listo!';
                $('#p-question').textContent = 'Dominas todas las preguntas. Desmarca el filtro para repasarlas de nuevo.';
                return;
            }
            $('#p-cat').textContent = (DATA.categories.find((c) => c.id === current.cat) || {}).name || '';
            $('#p-question').textContent = current.q;
        };

        const reveal = () => {
            if (!current) return;
            const answer = $('#p-answer');
            answer.textContent = '';
            const mine = (Store.get().answers[current.id] || '').trim();
            if (mine) answer.append(el('p', { class: 'mono muted', text: 'Tu versión' }), el('p', { text: mine }), el('p', { class: 'mono muted', style: 'margin-top:12px', text: 'Sugerencia' }));
            answer.append(el('p', {}, richText(current.a)));
            if (current.tips.length) answer.append(tipsList(current.tips));
            answer.hidden = false;
        };

        const mark = (value) => {
            if (!current) return;
            Store.get().status[current.id] = value;
            Store.save();
            toast(value === 'ok' ? 'Marcada como dominada' : 'La verás de nuevo');
            if (value === 'again') queue.splice(Math.min(3, queue.length), 0, current);
            next();
        };

        const init = () => {
            $('#p-start').addEventListener('click', start);
            $('#p-show').addEventListener('click', reveal);
            $('#p-next').addEventListener('click', next);
            $('#p-ok').addEventListener('click', () => mark('ok'));
            $('#p-again').addEventListener('click', () => mark('again'));
            $('#p-pending').addEventListener('change', () => { buildQueue(); next(); });
            buildQueue();
            next();
        };
        return { init, stop };
    })();



    /* ══════════ FONDOS DE "INSPIRACIÓN" ══════════
       Escena original animada (montaña nocturna) o archivos propios del usuario
       guardados en IndexedDB, con listas separadas para PC y celular. */
    const Backgrounds = (() => {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const mobileQuery = window.matchMedia('(max-width: 760px), (orientation: portrait) and (max-width: 1100px)');
        const MAX_FILES = 12;
        const MAX_BYTES = 200 * 1024 * 1024;
        const settings = () => { const st = Store.get(); st.bg = { interval: 30, dim: 45, original: true, scene: 'storm', palette: 'suave', peak: 'everest', ...(st.bg || {}) }; return st.bg; };
        const PEAKS = window.MONTANAS || [];
        const currentPeak = () => PEAKS.find((m) => m.id === settings().peak) || PEAKS[0] || null;
        const metros = (n) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} m`;
        const device = () => (mobileQuery.matches ? 'mobile' : 'pc');

        /* ── IndexedDB mínimo con promesas ── */
        const DB = (() => {
            let dbp = null;
            const open = () => dbp || (dbp = new Promise((resolve, reject) => {
                if (!('indexedDB' in window)) { reject(new Error('Sin IndexedDB')); return; }
                const req = indexedDB.open('adc_intranet_media', 1);
                req.onupgradeneeded = () => req.result.createObjectStore('files', { keyPath: 'id' });
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            }));
            const tx = async (mode, fn) => {
                const db = await open();
                return new Promise((resolve, reject) => {
                    const t = db.transaction('files', mode);
                    const result = fn(t.objectStore('files'));
                    t.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
                    t.onerror = () => reject(t.error);
                    t.onabort = () => reject(t.error || new Error('Transacción cancelada'));
                });
            };
            return {
                all: () => tx('readonly', (st) => st.getAll()),
                put: (rec) => tx('readwrite', (st) => st.put(rec)),
                del: (id) => tx('readwrite', (st) => st.delete(id)),
            };
        })();

        let files = [];
        let active = false;
        let editDevice = device();
        let playlist = [];
        let idx = 0;
        let rotateTimer = 0;
        let front = $('#bg-a');
        let back = $('#bg-b');
        const urls = new Map();
        const urlFor = (rec) => { if (!urls.has(rec.id)) urls.set(rec.id, URL.createObjectURL(rec.blob)); return urls.get(rec.id); };
        const forget = (id) => { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } };

        /* ── Escena original: montañas, estrellas, nieve y una linterna que asciende ── */
        const NightScene = (() => {
            const canvas = $('#insp-canvas');
            const ctx = canvas.getContext('2d');
            let w = 0, h = 0, dpr = 1, raf = 0, running = false, t0 = 0;
            let stars = [], flakes = [], ridgeCache = null, path = [], peakIdx = 0;
            const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

            // Perfil de cordillera con ruido suave (semilla fija para que no cambie en cada visita)
            const ridge = (r, base, amp, rough, peakX, peakH) => {
                const pts = [];
                const n = 90;
                let y = 0, v = 0;
                for (let i = 0; i <= n; i++) {
                    const x = i / n;
                    v += (r() - 0.5) * rough; v *= 0.85; y = (y + v) * 0.96;   // relieve acotado
                    const peak = peakH * Math.exp(-((x - peakX) ** 2) / 0.03);
                    pts.push([x * w, h * base - (Math.sin(x * 6 + r() * 0.3) * amp + y * amp + peak) * h]);
                }
                return pts;
            };

            const build = () => {
                const rect = canvas.getBoundingClientRect();
                dpr = Math.min(2, window.devicePixelRatio || 1);
                w = Math.max(1, rect.width); h = Math.max(1, rect.height);
                canvas.width = w * dpr; canvas.height = h * dpr;
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                const mobile = device() === 'mobile';
                const r = rand(mobile ? 4242 : 1337);
                stars = Array.from({ length: Math.round((w * h) / 2600) }, () => ({ x: r() * w, y: r() * h * 0.62, s: r() * 1.4 + 0.3, p: r() * Math.PI * 2 }));
                flakes = Array.from({ length: mobile ? 70 : 130 }, () => ({ x: r() * w, y: r() * h, s: r() * 2 + 0.6, v: r() * 0.6 + 0.3 }));

                // Composición distinta para PC (cumbre a la derecha) y celular (cumbre central, más alta)
                const layers = mobile
                    ? [[0.7, 0.03, 0.5, 0.55, 0.26, '#3a5078'], [0.8, 0.03, 0.6, 0.2, 0.06, '#24355a'], [0.9, 0.025, 0.7, 0.85, 0.04, '#16223d'], [0.98, 0.02, 0.8, 0.4, 0.0, '#0a1122']]
                    : [[0.66, 0.04, 0.5, 0.7, 0.24, '#3a5078'], [0.76, 0.035, 0.6, 0.28, 0.08, '#24355a'], [0.87, 0.03, 0.7, 0.9, 0.04, '#16223d'], [0.97, 0.02, 0.8, 0.5, 0.0, '#0a1122']];
                const off = document.createElement('canvas');
                off.width = canvas.width; off.height = canvas.height;
                const o = off.getContext('2d');
                o.setTransform(dpr, 0, 0, dpr, 0, 0);
                layers.forEach(([base, amp, rough, px, ph, color], li) => {
                    const pts = ridge(r, base, amp, rough, px, ph);
                    if (li === 0) { path = pts; peakIdx = Math.round(px * 90); }
                    o.beginPath(); o.moveTo(0, h);
                    pts.forEach(([x, y]) => o.lineTo(x, y));
                    o.lineTo(w, h); o.closePath();
                    const g = o.createLinearGradient(0, h * (base - 0.3), 0, h);
                    g.addColorStop(0, color); g.addColorStop(1, '#050a14');
                    o.fillStyle = g; o.fill();
                    if (li === 0) {
                        // Nieve en las cumbres de la primera cordillera
                        o.save(); o.clip();
                        const sn = o.createLinearGradient(0, h * (base - ph - amp - 0.05), 0, h * base);
                        sn.addColorStop(0, 'rgba(235,242,255,.9)'); sn.addColorStop(0.3, 'rgba(225,235,255,.25)'); sn.addColorStop(0.5, 'rgba(225,235,255,0)');
                        o.fillStyle = sn; o.fillRect(0, 0, w, h); o.restore();
                    }
                });
                ridgeCache = off;
            };

            // Punto de la ruta de ascenso (de la base a la cumbre de la primera cordillera)
            const routePoint = (p) => {
                if (!path.length) return [0, 0];
                const peak = Math.min(path.length - 1, peakIdx);
                const start = Math.max(0, peak - 10);   // solo el tramo alto, siempre visible
                const f = start + (peak - start) * Math.min(1, Math.max(0, p));
                const i = Math.min(path.length - 1, Math.max(0, Math.floor(f))), frac = f - i;
                const a = path[i], b = path[Math.min(path.length - 1, i + 1)];
                return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac - 3];
            };

            const draw = (now) => {
                const t = Math.max(0, (now - t0) / 1000);   // el primer cuadro puede llegar antes que t0
                const sky = ctx.createLinearGradient(0, 0, 0, h);
                sky.addColorStop(0, '#04060f'); sky.addColorStop(0.55, '#0e1b33'); sky.addColorStop(0.8, '#3a3550'); sky.addColorStop(1, '#5a4256');
                ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
                stars.forEach((s) => {
                    const a = reduce ? 0.7 : 0.45 + Math.sin(t * 1.3 + s.p) * 0.35;
                    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
                    ctx.fillRect(s.x, s.y, s.s, s.s);
                });
                const mobile = w < h;
                const glowH = ctx.createRadialGradient(w * 0.5, h * 0.72, 0, w * 0.5, h * 0.72, Math.max(w, h) * 0.6);
                glowH.addColorStop(0, 'rgba(150,110,170,.35)'); glowH.addColorStop(1, 'rgba(150,110,170,0)');
                ctx.fillStyle = glowH; ctx.fillRect(0, 0, w, h);
                const mx = w * (mobile ? 0.74 : 0.2), my = h * (mobile ? 0.13 : 0.2), mr = Math.min(w, h) * (mobile ? 0.07 : 0.05);
                const halo = ctx.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 5);
                halo.addColorStop(0, 'rgba(230,236,255,.25)'); halo.addColorStop(1, 'rgba(230,236,255,0)');
                ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, mr * 5, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#eef2ff'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = 'rgba(200,208,230,.5)'; ctx.beginPath(); ctx.arc(mx - mr * 0.3, my - mr * 0.15, mr * 0.18, 0, Math.PI * 2); ctx.arc(mx + mr * 0.35, my + mr * 0.3, mr * 0.12, 0, Math.PI * 2); ctx.fill();
                if (ridgeCache) ctx.drawImage(ridgeCache, 0, 0, w, h);

                // Linterna: sube durante 90 s y vuelve a empezar
                const p = reduce ? 0.6 : (t % 90) / 90;
                const [lx, ly] = routePoint(p);
                const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 26);
                glow.addColorStop(0, 'rgba(212,255,63,.9)'); glow.addColorStop(0.2, 'rgba(212,255,63,.35)'); glow.addColorStop(1, 'rgba(212,255,63,0)');
                ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, 26, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#f4ffd0'; ctx.fillRect(lx - 1.5, ly - 1.5, 3, 3);

                // Nieve con viento suave
                ctx.fillStyle = 'rgba(255,255,255,.75)';
                flakes.forEach((f) => {
                    if (!reduce) {
                        f.y += f.v; f.x += Math.sin(t * 0.6 + f.s) * 0.35 + 0.15;
                        if (f.y > h) { f.y = -4; f.x = Math.random() * w; }
                        if (f.x > w) f.x = 0;
                    }
                    ctx.beginPath(); ctx.arc(f.x, f.y, f.s, 0, Math.PI * 2); ctx.fill();
                });
            };

            const frame = (now) => { draw(now); raf = requestAnimationFrame(frame); };
            const start = () => {
                if (running) return;
                build();
                if (!t0) t0 = performance.now();
                if (reduce) { draw(performance.now()); return; }
                running = true; raf = requestAnimationFrame(frame);
            };
            const stop = () => { running = false; cancelAnimationFrame(raf); };
            const resize = () => { if (canvas.style.display !== 'none') { build(); if (!running) draw(performance.now()); } };
            return { start, stop, resize, el: canvas };
        })();

        const StormScene = window.createStormScene
            ? window.createStormScene($('#insp-canvas'), { isMobile: () => device() === 'mobile', reduceMotion: reduce, getPeak: currentPeak })
            : null;
        // Fachada: delega en la escena elegida y garantiza que solo una se anime
        const Scene = {
            el: NightScene.el,
            current: () => (settings().scene === 'storm' && StormScene ? StormScene : NightScene),
            start() { (this.current() === StormScene ? NightScene : StormScene || NightScene).stop(); this.current().start(); },
            stop() { NightScene.stop(); if (StormScene) StormScene.stop(); },
            resize() { this.current().resize(); },
            markers: () => (settings().scene === 'storm' && StormScene ? StormScene.markers() : null),
            gust: () => (StormScene ? StormScene.gust() : 0.5),
        };

        /* ── Capas de archivos con transición cruzada ── */
        const clearLayer = (layer) => { layer.querySelectorAll('video').forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); }); layer.textContent = ''; };
        const showItem = (rec) => {
            clearLayer(back);
            let media;
            if (rec.type.startsWith('video/')) {
                media = el('video', { muted: '', loop: '', playsinline: '', preload: 'auto' });
                media.muted = true;
                media.src = urlFor(rec);
                if (!reduce) media.play().catch(() => { /* reproducción bloqueada: queda el primer cuadro */ });
            } else {
                media = el('img', { alt: '', decoding: 'async' });
                media.src = urlFor(rec);
            }
            back.append(media);
            back.classList.add('on');
            front.classList.remove('on');
            const old = front;
            setTimeout(() => clearLayer(old), 1500);
            [front, back] = [back, front];
        };
        const nextItem = () => { if (playlist.length) { idx = (idx + 1) % playlist.length; showItem(playlist[idx]); } };

        const applyDim = () => { $('#bg-dim').style.setProperty('--dim', String(settings().dim / 100)); $('#bg-dim-val').textContent = `${settings().dim}%`; };

        const refresh = () => {
            clearInterval(rotateTimer);
            const set = settings();
            playlist = files.filter((f) => f.device === device()).sort((a, b) => a.added - b.added);
            const useFiles = playlist.length > 0 && !set.original;
            $('#bg-status').textContent = `${device() === 'mobile' ? 'Celular' : 'PC'} · ${useFiles ? `${playlist.length} archivo(s) propio(s)` : 'fondo original'}`;
            $('#insp-bg').classList.toggle('files', useFiles);
            if (!active) { Scene.stop(); return; }
            if (useFiles) {
                Scene.stop();
                Scene.el.style.display = 'none';
                idx = Math.floor(Math.random() * playlist.length);
                showItem(playlist[idx]);
                if (set.interval > 0 && playlist.length > 1 && !reduce) rotateTimer = setInterval(nextItem, set.interval * 1000);
            } else {
                [front, back].forEach((l) => { l.classList.remove('on'); clearLayer(l); });
                Scene.el.style.display = '';
                Scene.start();
            }
        };

        const renderThumbs = () => {
            const box = $('#bg-thumbs');
            box.textContent = '';
            box.classList.toggle('mobile', editDevice === 'mobile');
            $$('[data-dev]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.dev === editDevice)));
            const list = files.filter((f) => f.device === editDevice).sort((a, b) => a.added - b.added);
            if (!list.length) { box.append(el('p', { class: 'bg-empty', text: `Sin archivos para ${editDevice === 'pc' ? 'PC' : 'celular'}. Se usa el fondo original.` })); return; }
            list.forEach((rec) => {
                const isVideo = rec.type.startsWith('video/');
                const media = isVideo ? el('video', { muted: '', preload: 'metadata', playsinline: '' }) : el('img', { alt: rec.name, loading: 'lazy' });
                if (isVideo) media.muted = true;
                media.src = urlFor(rec);
                box.append(el('div', { class: 'bg-thumb', title: rec.name }, media, el('span', { class: 'kind', text: isVideo ? 'VIDEO' : 'IMAGEN' }),
                    el('button', { type: 'button', 'aria-label': `Quitar ${rec.name}`, text: '✕', onclick: async () => {
                        await DB.del(rec.id);
                        files = files.filter((f) => f.id !== rec.id);
                        forget(rec.id);
                        renderThumbs(); refresh();
                    } })));
            });
        };

        const addFiles = async (list) => {
            const allowed = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm))$/;
            let added = 0;
            for (const file of list) {
                if (files.filter((f) => f.device === editDevice).length >= MAX_FILES) { toast(`Máximo ${MAX_FILES} archivos por dispositivo`); break; }
                if (!allowed.test(file.type)) { toast(`Formato no admitido: ${file.name}`); continue; }
                if (file.size > MAX_BYTES) { toast(`${file.name} supera los 200 MB`); continue; }
                const rec = { id: `bg-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, device: editDevice, type: file.type, name: file.name.slice(0, 80), blob: file, added: Date.now() };
                try { await DB.put(rec); files.push(rec); added += 1; } catch (e) { toast('No hay espacio suficiente en el navegador'); break; }
            }
            if (added) {
                const set = settings();
                if (set.original) { set.original = false; $('#bg-original').checked = false; Store.save(); }
                toast(`${added} archivo(s) agregado(s)`);
            }
            renderThumbs(); refresh();
        };

        const setActive = (on) => {
            active = on;
            if (!on) {
                clearInterval(rotateTimer);
                Scene.stop();
                [front, back].forEach((l) => l.querySelectorAll('video').forEach((v) => v.pause()));
                return;
            }
            refresh();
        };

        const init = async () => {
            const set = settings();
            $('#bg-interval').value = String(set.interval);
            $('#bg-dimmer').value = String(set.dim);
            $('#bg-original').checked = !!set.original;
            applyDim();
            $('#bg-interval').addEventListener('change', (e) => { settings().interval = Number(e.target.value); Store.save(); refresh(); });
            $('#bg-dimmer').addEventListener('input', (e) => { settings().dim = Number(e.target.value); applyDim(); Store.saveSoon(); });
            $('#bg-original').addEventListener('change', (e) => { settings().original = e.target.checked; Store.save(); refresh(); });
            const syncPickers = () => {
                $$('#scene-pick [data-scene]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === settings().scene)));
                $$('#pal-pick [data-pal]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.pal === settings().palette)));
                document.body.dataset.pal = settings().palette;
            };
            $$('#scene-pick [data-scene]').forEach((b) => b.addEventListener('click', () => {
                const set = settings();
                set.scene = b.dataset.scene;
                if (!set.original) { set.original = true; $('#bg-original').checked = true; }
                Store.save(); syncPickers(); Scene.stop(); refresh();
            }));
            $$('#pal-pick [data-pal]').forEach((b) => b.addEventListener('click', () => { settings().palette = b.dataset.pal; Store.save(); syncPickers(); }));
            const peakSelect = $('#peak-select');
            if (peakSelect) {
                PEAKS.forEach((m) => peakSelect.append(el('option', { value: m.id, text: `${m.rank ? `${m.rank}. ` : ''}${m.name} · ${String(m.alt).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} m` })));
                peakSelect.value = settings().peak;
                peakSelect.addEventListener('change', () => setPeak(peakSelect.value));
            }
            syncPickers();
            $$('[data-dev]').forEach((b) => b.addEventListener('click', () => { editDevice = b.dataset.dev; renderThumbs(); }));
            $('#bg-file').addEventListener('change', (e) => { const list = [...(e.target.files || [])]; e.target.value = ''; if (list.length) addFiles(list); });
            mobileQuery.addEventListener('change', () => { Scene.resize(); refresh(); });
            let rz;
            window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (active) Scene.resize(); }, 200); });
            document.addEventListener('visibilitychange', () => { if (document.hidden) setActive(false); else if (document.body.classList.contains('insp-on')) setActive(true); });
            try { files = await DB.all(); } catch (e) { files = []; $('#bg-file').closest('label').hidden = true; }
            renderThumbs();
            refresh();
        };
        const usingFiles = () => playlist.length > 0 && !settings().original;
        // Cambia de montaña: pasa a la escena de tormenta y la redibuja
        const setPeak = (id) => {
            const set = settings();
            set.peak = id; set.scene = 'storm'; set.original = true;
            Store.save();
            const sel = $('#peak-select'); if (sel) sel.value = id;
            $('#bg-original').checked = true;
            $$('#scene-pick [data-scene]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === 'storm')));
            Scene.stop(); refresh();
            if (StormScene) StormScene.resize();
            document.dispatchEvent(new CustomEvent('peakchange', { detail: { id } }));
        };
        return { init, setActive, scene: Scene, usingFiles, currentPeak, setPeak, peaks: PEAKS };
    })();

    /* ══════════ MODO CONTEMPLAR ══════════
       Oculta la interfaz y muestra el fondo completo, con los peligros de la montaña señalados. */
    const Contemplate = (() => {
        const box = $('#contemplate');
        const SIDES = { cumbre: 'left', cornisa: 'right', arista: 'right', avalancha: 'left', grieta: 'right' };
        const GENERIC = {
            cumbre: ['Cumbre', 'Viento máximo, frío extremo y menos oxígeno. Muchos accidentes ocurren en el descenso.'],
            cornisa: ['Cornisa', 'Nieve que sobresale del filo, sin roca debajo. Puede romperse con el peso de una persona.'],
            arista: ['Arista', 'Filo estrecho con caída a ambos lados; las ráfagas hacen perder el equilibrio.'],
            avalancha: ['Zona de avalanchas', 'Ladera empinada cargada de nieve nueva.'],
            grieta: ['Grietas del glaciar', 'Fisuras profundas, a veces tapadas por puentes de nieve frágiles.'],
        };
        const dangersFor = () => {
            const peak = Backgrounds.currentPeak();
            const src = (peak && peak.dangers) || GENERIC;
            return Object.keys(SIDES).map((key) => ({ key, side: SIDES[key], title: (src[key] || GENERIC[key])[0], text: (src[key] || GENERIC[key])[1] }));
        };
        let open = false, showMarkers = true, statTimer = 0, lastFocus = null;

        const renderMarkers = () => {
            const wrap = $('#ct-markers');
            wrap.textContent = '';
            const pts = Backgrounds.usingFiles() ? null : Backgrounds.scene.markers();
            wrap.hidden = !pts || !showMarkers;
            $('#ct-toggle').hidden = !pts;
            if (!pts) return;
            const vw = window.innerWidth;
            dangersFor().forEach((d, i) => {
                const pt = pts[d.key];
                if (!pt) return;
                // Lado preferido; si no cabe junto al borde, se invierte
                let right = d.side === 'right';
                if (right && pt.x > vw - 260) right = false;
                if (!right && pt.x < 260) right = true;
                const mk = el('button', { type: 'button', class: `ct-mark ${right ? 'to-right' : 'to-left'}`, style: `left:${pt.x}px;top:${pt.y}px;--d:${i * 0.12}s`, 'aria-label': `${d.title}: ${d.text}` },
                    el('span', { class: 'ct-dot' }),
                    el('span', { class: 'ct-card' }, el('b', { text: d.title }), el('small', { text: d.text })));
                wrap.append(mk);
            });
            const cards = [...wrap.querySelectorAll('.ct-card')].map((c) => ({ c, r: c.getBoundingClientRect() })).sort((x, y) => x.r.top - y.r.top);
            const placed = [];
            cards.forEach(({ c, r }) => {
                let dy = 0;
                placed.forEach((p) => {
                    const overlapX = r.left < p.right && r.right > p.left;
                    if (overlapX && r.top + dy < p.bottom + 6 && r.bottom + dy > p.top) dy = p.bottom + 6 - r.top;
                });
                if (dy) c.style.marginTop = `${dy}px`;
                placed.push({ left: r.left, right: r.right, top: r.top + dy, bottom: r.bottom + dy });
            });
        };

        const renderStats = () => {
            const stats = $('#ct-stats');
            stats.textContent = '';
            if (Backgrounds.usingFiles()) return;
            const storm = Store.get().bg && Store.get().bg.scene === 'storm';
            const gust = Backgrounds.scene.gust();
            const peak = Backgrounds.currentPeak();
            const rows = storm && peak
                ? [['Altitud', `${String(peak.alt).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} m`], ['Ubicación', `${peak.range} · ${peak.country}`], ['Viento ahora (simulado)', `${Math.round(60 + gust * 45)} km/h`], ['Riesgo', peak.risk], ['Primer ascenso', peak.first, 'wide']]
                : [['Altitud', '5 940 m'], ['Temperatura', '−14 °C'], ['Viento', '18 km/h'], ['Cielo', 'Despejado']];
            rows.forEach(([k, v, extra]) => stats.append(el('div', { class: `ct-stat${k === 'Riesgo' && /alto/i.test(v) ? ' danger' : ''}${extra ? ' wide' : ''}` }, el('span', { text: k }), el('b', { text: v }))));
        };

        const renderPeaks = () => {
            const bar = $('#ct-peaks');
            if (!bar) return;
            bar.textContent = '';
            const storm = Store.get().bg && Store.get().bg.scene === 'storm';
            bar.hidden = Backgrounds.usingFiles();
            const cur = Backgrounds.currentPeak();
            Backgrounds.peaks.forEach((m) => bar.append(el('button', {
                type: 'button', class: 'ct-peak', 'aria-pressed': String(storm && cur && cur.id === m.id),
                onclick: () => { Backgrounds.setPeak(m.id); setTimeout(() => { setTitle(); renderMarkers(); renderStats(); renderPeaks(); }, 60); },
            }, el('span', { class: 'ct-rank', text: m.rank ? String(m.rank) : (m.tag || '★') }), el('b', { text: m.name }), el('small', { text: `${String(m.alt).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} m` }))));
            const active = bar.querySelector('[aria-pressed="true"]');
            if (active) active.scrollIntoView({ block: 'nearest', inline: 'center' });
        };

        const setTitle = () => {
            const files = Backgrounds.usingFiles();
            const storm = Store.get().bg && Store.get().bg.scene === 'storm';
            const peak = Backgrounds.currentPeak();
            $('#ct-title').textContent = files ? 'Tu espacio' : storm && peak ? peak.name : 'Noche serena';
            $('#ct-tag').textContent = files ? 'Tu fondo' : storm && peak ? `${peak.rank ? `N.º ${peak.rank} del mundo` : peak.tag} · ilustración, altitud real, clima simulado` : 'Escena original';
        };

        const show = () => {
            if (open) return;
            open = true;
            lastFocus = document.activeElement;
            setTitle();
            const ins = window.INSPIRACION;
            if (ins) {
                const q = ins.quotes[Math.floor(Date.now() / 86400000) % ins.quotes.length];
                $('#ct-quote').textContent = `“${q.text}” — ${q.author}`;
            }
            document.body.classList.add('contemplating');
            box.hidden = false;
            requestAnimationFrame(() => { box.classList.add('open'); renderMarkers(); renderPeaks(); });
            renderStats();
            clearInterval(statTimer);
            statTimer = setInterval(renderStats, 2000);
            $('#ct-exit').focus({ preventScroll: true });
        };
        const hide = () => {
            if (!open) return;
            open = false;
            clearInterval(statTimer);
            box.classList.remove('open');
            document.body.classList.remove('contemplating');
            setTimeout(() => { box.hidden = true; }, 350);
            if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
        };

        const init = () => {
            $('#contemplate-open').addEventListener('click', show);
            $('#ct-exit').addEventListener('click', hide);
            $('#ct-toggle').addEventListener('click', (e) => {
                showMarkers = !showMarkers;
                e.currentTarget.setAttribute('aria-pressed', String(showMarkers));
                e.currentTarget.textContent = showMarkers ? 'Ocultar peligros' : 'Mostrar peligros';
                renderMarkers();
            });
            document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') hide(); });
            let rz;
            window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (open) renderMarkers(); }, 260); });
        };
        return { init, hide, isOpen: () => open };
    })();

    /* ══════════ INSPIRACIÓN ══════════
       Arte, frases, palabras, datos y libros. El contenido "del día" cambia a medianoche. */
    const Inspiration = (() => {
        const INS = window.INSPIRACION;
        if (!INS) return { init: () => {}, renderDaily: () => {} };

        const now = new Date();
        const dayNumber = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
        const pick = (arr, salt = 0) => arr[(dayNumber + salt) % arr.length];
        const quoteById = (id) => INS.quotes.find((q) => q.id === id);
        const catName = (list, id) => (list.find((c) => c.id === id) || {}).name || '';

        /* Obra de arte con respaldo: si la imagen no carga, queda un fondo con el título */
        const artUrl = (file, width) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${width}`;
        const artFrame = (art, { width = 900, caption = false, cls = '' } = {}) => {
            const fig = el('figure', { class: `art-frame ${cls}`.trim(), style: `--tone:${art.tone}` });
            const img = el('img', { alt: `${art.title}, ${art.artist}`, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
            img.addEventListener('load', () => img.classList.add('loaded'));
            img.addEventListener('error', () => { const cap = fig.querySelector('figcaption'); if (cap) cap.remove(); img.remove(); });
            img.src = artUrl(art.file, width);
            fig.append(img, el('div', { class: 'art-fallback' }, el('b', { text: art.title }), el('small', { text: `${art.artist} · ${art.year}` })));
            if (caption) fig.append(el('figcaption', {}, el('b', { text: art.title }), el('span', { text: `${art.artist} · ${art.year}` })));
            return fig;
        };
        const fillFrame = (target, art, opts) => { const fresh = artFrame(art, opts); target.replaceWith(fresh); fresh.id = target.id; return fresh; };

        const quoteAuthor = (q) => {
            const frag = document.createDocumentFragment();
            frag.append(el('b', { text: q.author }), ` — ${q.source}`);
            return frag;
        };
        const isFav = (id) => !!Store.get().favorites[id];
        const toggleFav = (id) => {
            const favs = Store.get().favorites;
            favs[id] ? delete favs[id] : (favs[id] = true);
            Store.save();
            return !!favs[id];
        };

        /* ── Hoy ── */
        let heroIndex = INS.quotes.indexOf(pick(INS.quotes));
        let factIndex = INS.facts.indexOf(pick(INS.facts, 3));
        const renderHeroQuote = () => {
            const q = INS.quotes[heroIndex];
            $('#hero-quote').textContent = q.text;
            const author = $('#hero-author');
            author.textContent = '';
            author.append(quoteAuthor(q));
            const fav = isFav(q.id);
            $('#hero-fav').setAttribute('aria-pressed', String(fav));
            $('#hero-fav').textContent = fav ? '♥ Guardada' : '♡ Guardar';
        };
        const renderFact = () => {
            const f = INS.facts[factIndex];
            const card = $('#fact-card');
            card.textContent = '';
            card.append(el('h2', { class: 'card-title', text: 'Dato curioso' }), el('span', { class: 'tag', text: f.cat }),
                el('p', { class: 'fact-text', text: f.text }),
                el('button', { class: 'link-btn', type: 'button', text: 'Otro dato →', onclick: () => { factIndex = (factIndex + 1) % INS.facts.length; renderFact(); } }));
        };
        const renderToday = () => {
            const art = pick(INS.art, 5);
            const heroFrame = fillFrame($('#hero-art'), art, { width: 1100, caption: true });
            heroFrame.title = art.lesson;
            renderHeroQuote();

            const w = pick(INS.words, 1);
            $('#word-card').append(el('h2', { class: 'card-title', text: 'Palabra del día' }), el('div', { class: 'w', text: w.word }),
                el('span', { class: 't', text: w.type }), el('p', { class: 'd', text: w.def }), el('p', { class: 'e', text: `“${w.example}”` }));

            renderFact();

            const todayConcept = (id, title, item, catList) => {
                const box = $(id);
                if (!box || !item) return;
                box.classList.add('today-concept');
                box.append(el('h2', { class: 'card-title', text: title }));
                if (catList) box.append(el('span', { class: 'tag', text: catName(catList, item.cat) }));
                box.append(el('h3', { text: item.title || item.name }), el('span', { class: 'origin', text: item.origin || item.place }),
                    el('p', { text: item.idea }), el('p', { class: 'apply' }, el('b', { text: 'Aplícalo: ' }), item.apply || item.daily));
            };
            todayConcept('#biz-today', 'Idea de negocio', pick(INS.business || [], 7), INS.businessCats);
            todayConcept('#psych-today', 'Psicología', pick(INS.psych || [], 11), INS.psychCats);
            todayConcept('#philo-today', 'Filosofía del día', pick(INS.philosophies || [], 4));

            const ex = pick(INS.exercises, 2);
            $('#stoic-card').append(el('h2', { class: 'card-title', text: 'Ejercicio estoico' }), el('h3', { text: ex.name }),
                el('span', { class: 'mono', text: ex.origin }), el('p', { text: ex.how }));
        };

        /* ── ¿Cómo te sientes? ── */
        const renderFeelings = () => {
            const chips = $('#feel-chips');
            const out = $('#feel-out');
            INS.situations.forEach((s) => {
                chips.append(el('button', {
                    type: 'button', class: 'chip', 'aria-pressed': 'false',
                    onclick: (e) => {
                        $$('.chip', chips).forEach((c) => c.setAttribute('aria-pressed', String(c === e.currentTarget)));
                        const q = quoteById(s.quote);
                        out.textContent = '';
                        out.append(
                            el('div', { class: 'feel-q' }, el('blockquote', { text: `“${q.text}”` }), el('p', { class: 'q-author' }, quoteAuthor(q))),
                            el('div', { class: 'feel-r' }, el('p', { text: s.reflection }), el('div', { class: 'do' }, el('b', { text: 'Hazlo ahora' }), s.action)));
                    },
                }, s.label));
            });
        };

        /* ── Filosofías, negocios y psicología ── */
        const conceptCard = (item, cats, applyLabel) => el('article', { class: 'concept' },
            cats ? el('span', { class: 'tag', text: catName(cats, item.cat) }) : null,
            el('h3', { text: item.title || item.name }),
            el('span', { class: 'origin', text: item.origin || item.place }),
            el('p', { text: item.idea }),
            el('div', { class: 'apply' }, el('b', { text: applyLabel }), item.apply || item.daily));

        const filterState = { biz: 'all', psych: 'all' };
        const expanded = { biz: false, psych: false, philo: false, quotes: false };
        const PREVIEW = 6;
        // Muestra solo los primeros elementos y un botón para ver el resto
        const fillLimited = (grid, key, nodes) => {
            const limit = expanded[key] ? nodes.length : PREVIEW;
            nodes.slice(0, limit).forEach((n) => grid.append(n));
            const old = grid.nextElementSibling;
            if (old && old.classList.contains('more-btn')) old.remove();
            if (nodes.length > PREVIEW) {
                grid.after(el('button', {
                    type: 'button', class: 'btn btn-line sm more-btn',
                    onclick: () => { expanded[key] = !expanded[key]; rerender[key](); if (!expanded[key]) grid.closest('.card').scrollIntoView({ block: 'start' }); },
                }, expanded[key] ? 'Ver menos' : `Ver todos (${nodes.length})`));
            }
        };
        const rerender = {};
        const renderConceptSection = (key, items, cats, gridId, filtersId, countId, applyLabel) => {
            const filters = $(filtersId);
            filters.textContent = '';
            [{ id: 'all', name: 'Todos' }, ...cats].forEach((c) => filters.append(el('button', {
                type: 'button', class: 'chip', 'aria-pressed': String(filterState[key] === c.id),
                onclick: () => { filterState[key] = c.id; expanded[key] = false; renderConceptSection(key, items, cats, gridId, filtersId, countId, applyLabel); },
            }, c.name)));
            const grid = $(gridId);
            grid.textContent = '';
            const list = items.filter((i) => filterState[key] === 'all' || i.cat === filterState[key]);
            rerender[key] = () => renderConceptSection(key, items, cats, gridId, filtersId, countId, applyLabel);
            fillLimited(grid, key, list.map((i) => conceptCard(i, cats, applyLabel)));
            $(countId).textContent = `${list.length} de ${items.length}`;
        };
        const renderConcepts = () => {
            const philo = $('#philo-grid');
            rerender.philo = () => { philo.textContent = ''; fillLimited(philo, 'philo', (INS.philosophies || []).map((f) => conceptCard(f, null, 'En tu día'))); };
            rerender.philo();
            if (INS.business) renderConceptSection('biz', INS.business, INS.businessCats, '#biz-grid', '#biz-filters', '#biz-count', 'Cómo aplicarlo');
            if (INS.psych) renderConceptSection('psych', INS.psych, INS.psychCats, '#psych-grid', '#psych-filters', '#psych-count', 'En la práctica');
        };

        /* ── Biblioteca ── */
        let bookFilter = 'all';
        const STATUS = [['want', 'Por leer'], ['reading', 'Leyendo'], ['done', 'Leído']];
        const spineColor = (text) => {
            let h = 0;
            for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
            return `hsl(${h} 55% 55%)`;
        };
        const renderBooks = () => {
            const st = Store.get().books;
            const filters = $('#book-filters');
            filters.textContent = '';
            [{ id: 'all', name: 'Todos' }, ...INS.bookCats].forEach((c) => filters.append(el('button', {
                type: 'button', class: 'chip', 'aria-pressed': String(bookFilter === c.id),
                onclick: () => { bookFilter = c.id; renderBooks(); },
            }, c.name)));

            const grid = $('#books');
            grid.textContent = '';
            INS.books.filter((b) => bookFilter === 'all' || b.cat === bookFilter).forEach((b) => {
                const seg = el('div', { class: 'seg', role: 'group', 'aria-label': `Estado de ${b.title}` });
                STATUS.forEach(([value, label]) => seg.append(el('button', {
                    type: 'button', 'aria-selected': String(st[b.id] === value),
                    onclick: () => { const books = Store.get().books; books[b.id] === value ? delete books[b.id] : (books[b.id] = value); Store.save(); renderBooks(); },
                }, label)));
                grid.append(el('article', { class: 'book', style: `--spine:${spineColor(b.title)}` },
                    el('span', { class: 'tag', text: catName(INS.bookCats, b.cat) }),
                    el('h3', { text: b.title }), el('span', { class: 'by', text: `${b.author} · ${b.year}` }),
                    el('p', { class: 'why', text: b.why }), el('p', { class: 'idea', text: `→ ${b.idea}` }), seg));
            });
            const done = INS.books.filter((b) => st[b.id] === 'done').length;
            const reading = INS.books.filter((b) => st[b.id] === 'reading').length;
            $('#books-progress').textContent = `${done} leídos · ${reading} leyendo · ${INS.books.length} en total`;
        };

        /* ── Galería ── */
        const openArt = (art) => {
            const dlg = $('#art-dlg');
            fillFrame($('#art-dlg-img'), art, { width: 1400, cls: 'big' });
            $('#art-dlg-title').textContent = art.title;
            $('#art-dlg-meta').textContent = `${art.artist} · ${art.year}`;
            $('#art-dlg-lesson').textContent = `Lección: ${art.lesson}`;
            $('#art-dlg-curio').textContent = `Dato: ${art.curiosity}`;
            dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '');
        };
        const renderGallery = () => {
            const grid = $('#gallery');
            INS.art.forEach((art) => grid.append(el('button', { type: 'button', 'aria-label': `Ver ${art.title} de ${art.artist}`, onclick: () => openArt(art) },
                artFrame(art, { width: 500, caption: true }))));
        };

        /* ── Frases ── */
        let quoteFilter = 'all';
        let quoteQuery = '';
        const renderQuotes = () => {
            const filters = $('#quote-filters');
            filters.textContent = '';
            [{ id: 'all', name: 'Todas' }, ...INS.quoteCats, { id: 'fav', name: '♥ Guardadas' }].forEach((c) => filters.append(el('button', {
                type: 'button', class: 'chip', 'aria-pressed': String(quoteFilter === c.id),
                onclick: () => { quoteFilter = c.id; renderQuotes(); },
            }, c.name)));
            const box = $('#quotes');
            box.textContent = '';
            const staleMore = box.nextElementSibling;
            if (staleMore && staleMore.classList.contains('more-btn')) staleMore.remove();
            const qq = normalize(quoteQuery.trim());
            const list = INS.quotes.filter((q) => (quoteFilter === 'all' || (quoteFilter === 'fav' ? isFav(q.id) : q.cat === quoteFilter))
                && (!qq || normalize(`${q.text} ${q.author} ${q.source}`).includes(qq)));
            $('#quotes-count').textContent = `${list.length} frases`;
            if (!list.length) { box.append(el('p', { class: 'empty', text: quoteFilter === 'fav' && !qq ? 'Aún no guardaste frases. Toca ♡ en las que te gusten.' : 'Ninguna frase coincide con la búsqueda.' })); return; }
            rerender.quotes = renderQuotes;
            const quoteNodes = [];
            list.forEach((q) => {
                const fav = el('button', { type: 'button', class: 'fav', 'aria-pressed': String(isFav(q.id)), 'aria-label': `Guardar frase de ${q.author}`, text: isFav(q.id) ? '♥' : '♡' });
                fav.addEventListener('click', () => {
                    const on = toggleFav(q.id);
                    fav.setAttribute('aria-pressed', String(on));
                    fav.textContent = on ? '♥' : '♡';
                    if (quoteFilter === 'fav') renderQuotes();
                    if (INS.quotes[heroIndex].id === q.id) renderHeroQuote();
                });
                quoteNodes.push(el('article', { class: 'quote' }, el('span', { class: 'tag', text: catName(INS.quoteCats, q.cat) }), el('p', { text: `“${q.text}”` }),
                    el('footer', {}, el('small', {}, el('b', { text: q.author }), q.source), fav)));
            });
            fillLimited(box, 'quotes', quoteNodes);
        };

        /* ── Tarjeta del día en el panel ── */
        const renderDaily = () => {
            const card = $('#daily-card');
            if (!card) return;
            const art = pick(INS.art, 5);
            const q = pick(INS.quotes);
            const w = pick(INS.words, 1);
            card.textContent = '';
            card.append(artFrame(art, { width: 500 }),
                el('div', {}, el('span', { class: 'mono eyebrow', text: 'Inspiración del día' }), el('blockquote', { text: `“${q.text}”` }),
                    el('p', { class: 'q-author' }, quoteAuthor(q)),
                    el('button', { class: 'link-btn', type: 'button', text: 'Ver arte, libros y más →', onclick: () => show('inspiracion') })),
                el('div', { class: 'mini-word' }, el('span', { class: 'mono muted', text: 'Palabra del día' }), el('b', { text: w.word }), el('p', { text: w.def })));
        };

        const init = () => {
            $('#insp-date').textContent = fmt(now, { weekday: 'long', day: 'numeric', month: 'long' });
            renderToday();
            renderFeelings();
            renderConcepts();
            renderBooks();
            renderGallery();
            renderQuotes();
            renderDaily();

            $('#quote-search').addEventListener('input', debounce((e) => { quoteQuery = e.target.value; renderQuotes(); }, 150));
            $('#hero-next').addEventListener('click', () => { heroIndex = (heroIndex + 1) % INS.quotes.length; renderHeroQuote(); });
            $('#hero-fav').addEventListener('click', () => { toggleFav(INS.quotes[heroIndex].id); renderHeroQuote(); renderQuotes(); });
            $('#hero-copy').addEventListener('click', async () => {
                const q = INS.quotes[heroIndex];
                try { await navigator.clipboard.writeText(`“${q.text}” — ${q.author}`); toast('Frase copiada'); } catch (e) { toast('No se pudo copiar'); }
            });
            $$('#view-inspiracion .subnav a').forEach((a) => a.addEventListener('click', (e) => {
                e.preventDefault();
                const target = document.getElementById(a.getAttribute('href').slice(1));
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }));
        };
        return { init, renderDaily };
    })();

    /* ══════════ NOTAS ══════════ */
    const Notes = (() => {
        const init = () => {
            const area = $('#notes');
            area.value = Store.get().notes || '';
            $('#notes-count').textContent = String(area.value.length);
            const saved = debounce(() => { Store.save(); $('#notes-status').textContent = 'Guardado'; }, 500);
            area.addEventListener('input', () => {
                Store.get().notes = area.value;
                $('#notes-count').textContent = String(area.value.length);
                $('#notes-status').textContent = 'Guardando…';
                saved();
            });
        };
        return { init };
    })();

    /* ══════════ COPIA DE SEGURIDAD ══════════ */
    const Backup = (() => {
        const clean = (raw) => {
            const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
            const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
            const events = Array.isArray(raw.events) ? raw.events.filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && typeof e.title === 'string').slice(0, 2000).map((e) => ({
                id: str(e.id, 40) || `ev-${Math.random().toString(36).slice(2, 10)}`, title: str(e.title, 80), date: e.date,
                time: /^\d{2}:\d{2}$/.test(e.time) ? e.time : '', type: TYPES[e.type] ? e.type : 'personal', notes: str(e.notes, 600),
            })) : [];
            const answers = {};
            Object.entries(obj(raw.answers)).forEach(([k, v]) => { if (typeof v === 'string') answers[k.slice(0, 10)] = v.slice(0, 2000); });
            const status = {};
            Object.entries(obj(raw.status)).forEach(([k, v]) => { if (v === 'ok' || v === 'again') status[k.slice(0, 10)] = v; });
            const checklist = {};
            Object.entries(obj(raw.checklist)).forEach(([k, v]) => { checklist[k] = v === true; });
            const favorites = {};
            Object.entries(obj(raw.favorites)).forEach(([k, v]) => { if (v === true) favorites[k.slice(0, 10)] = true; });
            const books = {};
            Object.entries(obj(raw.books)).forEach(([k, v]) => { if (['want', 'reading', 'done'].includes(v)) books[k.slice(0, 10)] = v; });
            const bgRaw = obj(raw.bg);
            const bg = { interval: [0, 15, 30, 60, 300].includes(bgRaw.interval) ? bgRaw.interval : 30, dim: Number.isFinite(bgRaw.dim) ? Math.min(85, Math.max(0, bgRaw.dim)) : 45, original: bgRaw.original !== false, scene: bgRaw.scene === 'night' ? 'night' : 'storm', palette: ['suave', 'lavanda', 'menta', 'noche'].includes(bgRaw.palette) ? bgRaw.palette : 'suave', peak: typeof bgRaw.peak === 'string' && /^[a-z]{2,20}$/.test(bgRaw.peak) ? bgRaw.peak : 'everest' };
            return { events, answers, status, checklist, notes: str(raw.notes, 20000), favorites, books, bg };
        };

        const init = () => {
            const dlg = $('#backup-dlg');
            $('#backup-btn').addEventListener('click', () => (dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '')));
            $('#export-btn').addEventListener('click', () => {
                const payload = { app: 'adc-intranet', version: 1, exportedAt: new Date().toISOString(), data: Store.get() };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                const a = el('a', { href: URL.createObjectURL(blob), download: `intranet-aldo-${keyOf(new Date())}.json` });
                document.body.append(a); a.click(); a.remove();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                toast('Copia descargada');
            });
            $('#import-file').addEventListener('change', async (e) => {
                const file = e.target.files && e.target.files[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > 2 * 1024 * 1024) { toast('El archivo es demasiado grande'); return; }
                try {
                    const parsed = JSON.parse(await file.text());
                    if (!parsed || parsed.app !== 'adc-intranet' || typeof parsed.data !== 'object') throw new Error('formato');
                    if (!window.confirm('Esto reemplazará tus datos actuales por los de la copia. ¿Continuar?')) return;
                    Store.replace(clean(parsed.data));
                    toast('Copia importada');
                    setTimeout(() => window.location.reload(), 600);
                } catch (err) {
                    toast('Archivo no válido: debe ser una copia de esta intranet');
                }
            });
        };
        return { init };
    })();

    /* ══════════ ARRANQUE ══════════ */
    const App = (() => {
        let started = false;
        const start = () => {
            if (started) return;
            started = true;
            Panel.init();
            Calendar.init();
            Interview.init();
            Practice.init();
            Inspiration.init();
            Backgrounds.init();
            Contemplate.init();
            Notes.init();
            Backup.init();

            $$('.nav-btn').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
            $$('[data-goto]').forEach((b) => b.addEventListener('click', () => show(b.dataset.goto)));
            $('#lock-now').addEventListener('click', Lock.lockNow);
            $('#theme-btn').addEventListener('click', () => {
                const next = root.dataset.theme === 'light' ? 'dark' : 'light';
                root.dataset.theme = next;
                try { localStorage.setItem('adc_theme', next); } catch (e) { /* nada */ }
            });
            window.addEventListener('hashchange', () => show(location.hash.slice(1), false));
            // Guarda todo al salir, por si quedó una escritura pendiente
            window.addEventListener('pagehide', () => Store.save());
            show(location.hash.slice(1) || 'panel', false);
            setInterval(() => { if (!$('#view-panel').hidden) Panel.render(); }, 60000);
        };
        return { start };
    })();

    Lock.init();
})();

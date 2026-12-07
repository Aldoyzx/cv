/* ══════════════════════════════════════════
   MAIN.JS — Portafolio Aldo Delgado Congalla
   Interacción + motor de animaciones de scroll (sin librerías)
══════════════════════════════════════════ */
(() => {
    'use strict';

    const root = document.documentElement;
    // Las animaciones solo se activan si este archivo carga; sin él, todo se ve igual
    root.classList.add('js');

    const WHATSAPP_NUMBER = '51982184836';
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canHover = window.matchMedia('(hover: hover)').matches;
    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

    /* ── Pantalla de carga (solo la primera vez en la sesión) ── */
    const loader = $('#loader');
    const startHero = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('loaded')));
    const seenKey = 'adc_loader_seen';
    let seen = false;
    try { seen = sessionStorage.getItem(seenKey) === '1'; } catch (e) { /* almacenamiento bloqueado */ }

    if (!loader || seen || reduceMotion) {
        if (loader) loader.classList.add('gone');
        startHero();
    } else {
        const num = $('#loader-num');
        const bar = $('#loader-bar');
        let shown = 0;
        let pageLoaded = document.readyState === 'complete';
        window.addEventListener('load', () => { pageLoaded = true; }, { once: true });
        const t0 = performance.now();
        const step = (now) => {
            // Avanza solo hasta 90% mientras la página carga; luego completa
            const cap = pageLoaded ? 100 : 90;
            const target = Math.min(cap, ((now - t0) / 1300) * 100);
            shown += (target - shown) * 0.18;
            if (cap === 100 && target >= 100 && shown > 99.4) shown = 100;
            num.textContent = Math.round(shown);
            bar.style.transform = `scaleX(${shown / 100})`;
            if (shown < 100) { requestAnimationFrame(step); return; }
            try { sessionStorage.setItem(seenKey, '1'); } catch (e) { /* sin almacenamiento */ }
            loader.classList.add('done');
            setTimeout(startHero, 350);
            setTimeout(() => loader.classList.add('gone'), 1300);
        };
        requestAnimationFrame(step);
        // Seguro: si algo falla, nunca bloquear la página más de 4 s
        setTimeout(() => { if (!loader.classList.contains('done')) { loader.classList.add('done', 'gone'); startHero(); } }, 4000);
    }

    /* ── Año y reloj de Lima ── */
    const year = $('#year');
    if (year) year.textContent = new Date().getFullYear();
    const clock = $('#clock');
    if (clock) {
        const fmt = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' });
        const tick = () => { clock.textContent = fmt.format(new Date()); };
        tick();
        setInterval(tick, 15000);
    }

    /* ── Menú móvil ── */
    const toggle = $('.nav-toggle');
    const menu = $('#nav-menu');
    const setMenu = (open) => {
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
        menu.classList.toggle('open', open);
    };
    toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

    /* ── Texto palabra por palabra: envuelve cada palabra en <span class="w"> ── */
    const wordBlocks = $$('.words').map((block) => {
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        while (walker.nextNode()) textNodes.push(walker.currentNode);
        textNodes.forEach((node) => {
            const highlight = !!node.parentElement.closest('em');
            const frag = document.createDocumentFragment();
            node.textContent.split(/(\s+)/).forEach((part) => {
                if (!part) return;
                if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
                const span = document.createElement('span');
                span.className = highlight ? 'w hl' : 'w';
                span.textContent = part;
                frag.appendChild(span);
            });
            node.replaceWith(frag);
        });
        return { el: block, words: $$('.w', block) };
    });

    /* ── Contadores ── */
    const animateCount = (el) => {
        const target = Number(el.dataset.count);
        const suffix = el.dataset.suffix || '';
        if (reduceMotion || !Number.isFinite(target)) { el.textContent = target + suffix; return; }
        const start = performance.now();
        const step = (now) => {
            const t = Math.min(1, (now - start) / 1400);
            el.textContent = Math.round(target * (1 - Math.pow(1 - t, 4))) + suffix;
            if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };

    /* ── Aparición escalonada (.reveal) y cortinas de imagen (.wipe) ── */
    const groups = new Map();
    $$('.reveal').forEach((el) => {
        const list = groups.get(el.parentElement) || [];
        list.push(el);
        groups.set(el.parentElement, list);
    });
    groups.forEach((els) => els.forEach((el, i) => el.style.setProperty('--d', `${Math.min(i, 6) * 0.07}s`)));

    const show = (el) => {
        el.classList.add('visible');
        $$('[data-count]', el).forEach(animateCount);
        if (el.matches('[data-count]')) animateCount(el);
    };
    // Un elemento recortado por completo con clip-path no "intersecta" para el navegador,
    // así que las cortinas (.wipe) se vigilan a través de su contenedor.
    const targets = new Map();
    const watch = (trigger, el) => {
        const list = targets.get(trigger) || [];
        list.push(el);
        targets.set(trigger, list);
    };
    $$('.reveal, .usage').forEach((el) => watch(el, el));
    $$('.wipe').forEach((el) => watch(el.parentElement, el));

    if ('IntersectionObserver' in window && !reduceMotion) {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                (targets.get(entry.target) || []).forEach(show);
                io.unobserve(entry.target);
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
        targets.forEach((_, trigger) => io.observe(trigger));
    } else {
        targets.forEach((els) => els.forEach(show));
    }

    /* ── Brillo que sigue al cursor ── */
    if (canHover && !reduceMotion) {
        $$('.spot').forEach((el) => {
            el.addEventListener('pointermove', (e) => {
                const r = el.getBoundingClientRect();
                el.style.setProperty('--mx', `${e.clientX - r.left}px`);
                el.style.setProperty('--my', `${e.clientY - r.top}px`);
            });
        });
    }

    /* ══════════ Motor de scroll ══════════ */
    const header = $('.site-header');
    const progressBar = $('#progress-bar');
    const parallaxEls = $$('[data-parallax]');
    const shiftEls = $$('[data-shift]');
    const marquees = $$('.marquee-track[data-speed]').map((el) => ({ el, speed: Number(el.dataset.speed) || 1, x: 0, width: 0 }));

    let vh = window.innerHeight;
    let lastY = window.scrollY;
    let velocity = 0;

    const measure = () => {
        vh = window.innerHeight;
        marquees.forEach((m) => { m.width = m.el.scrollWidth / 2; });
    };

    // Progreso de un elemento al cruzar la pantalla: 0 cuando entra por abajo, 1 cuando sale por arriba
    const progressOf = (el) => {
        const r = el.getBoundingClientRect();
        return clamp((vh - r.top) / (vh + r.height), 0, 1);
    };

    const updateScroll = () => {
        const y = window.scrollY;
        const max = root.scrollHeight - vh;
        progressBar.style.transform = `scaleX(${max > 0 ? clamp(y / max, 0, 1) : 0})`;
        header.classList.toggle('scrolled', y > 10);
        if (reduceMotion) return;

        parallaxEls.forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.bottom < -200 || r.top > vh + 200) return;
            const offset = (r.top + r.height / 2 - vh / 2) * Number(el.dataset.parallax);
            // 'translate' es independiente de 'transform', así no choca con las animaciones de entrada
            el.style.translate = `0 ${offset.toFixed(1)}px`;
        });

        shiftEls.forEach((el) => {
            const p = progressOf(el);
            el.style.setProperty('--shift', ((p - 0.5) * Number(el.dataset.shift)).toFixed(2));
        });

        wordBlocks.forEach(({ el, words }) => {
            const r = el.getBoundingClientRect();
            // Se ilumina entre que el bloque está al 85% y al 35% de la pantalla
            const p = clamp((vh * 0.85 - r.top) / (vh * 0.5 + r.height * 0.6), 0, 1);
            const lit = Math.round(p * words.length);
            words.forEach((w, i) => w.classList.toggle('on', i < lit));
        });

    };

    // Marquees: velocidad base + impulso según la velocidad del scroll
    let lastT = performance.now();
    const loop = (t) => {
        const dt = Math.min(64, t - lastT);
        lastT = t;
        velocity *= 0.92;
        marquees.forEach((m) => {
            if (!m.width) return;
            const boost = 1 + Math.min(6, Math.abs(velocity) * 0.25);
            const dir = velocity < -0.5 ? -1 : 1;
            m.x -= m.speed * dir * boost * dt * 0.06;
            if (m.x <= -m.width) m.x += m.width;
            if (m.x > 0) m.x -= m.width;
            m.el.style.transform = `translate3d(${m.x.toFixed(1)}px, 0, 0)`;
        });
        requestAnimationFrame(loop);
    };

    let ticking = false;
    window.addEventListener('scroll', () => {
        const y = window.scrollY;
        velocity = y - lastY;
        lastY = y;
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => { updateScroll(); ticking = false; });
    }, { passive: true });

    let resizeT;
    window.addEventListener('resize', () => {
        clearTimeout(resizeT);
        resizeT = setTimeout(() => { measure(); updateScroll(); }, 120);
    });
    window.addEventListener('load', () => { measure(); updateScroll(); });

    measure();
    updateScroll();
    if (!reduceMotion) requestAnimationFrame(loop);

    /* ══════════ Texto revuelto (scramble) ══════════ */
    const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/';
    const scrambleNode = (node, duration = 520) => {
        if (reduceMotion || !node) return;
        const finalText = node.__final ?? (node.__final = node.textContent);
        const start = performance.now();
        cancelAnimationFrame(node.__raf);
        const frame = (now) => {
            const p = Math.min(1, (now - start) / duration);
            const revealed = Math.floor(p * finalText.length);
            let out = '';
            for (let i = 0; i < finalText.length; i++) {
                const ch = finalText[i];
                out += (i < revealed || ch === ' ') ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
            }
            node.textContent = out;
            if (p < 1) node.__raf = requestAnimationFrame(frame);
            else node.textContent = finalText;
        };
        node.__raf = requestAnimationFrame(frame);
    };
    const lastTextNode = (el) => [...el.childNodes].reverse().find((n) => n.nodeType === 3 && n.textContent.trim());
    $$('[data-scramble]').forEach((el) => {
        el.addEventListener('mouseenter', () => scrambleNode(lastTextNode(el), 380));
        el.addEventListener('focus', () => scrambleNode(lastTextNode(el), 380));
    });

    /* ══════════ Vitrina de proyectos giratoria ══════════ */
    const sc = $('#showcase');
    if (sc) {
        const slides = $$('.sc-slide', sc);
        const panels = $$('.sc-panel', sc);
        const tabs = $$('.sc-tab', sc);
        const playBtn = $('.sc-play', sc);
        const counter = $('#sc-current');
        const stage = $('#sc-stage');
        const total = slides.length;
        const interval = Number(sc.dataset.interval) || 6500;
        let index = 0;
        let elapsed = 0;
        let last = performance.now();
        let userPaused = reduceMotion; // con movimiento reducido no avanza solo
        let hoverPaused = false;
        let focusPaused = false;
        let inView = false;

        const layout = () => {
            const isSmall = window.innerWidth < 640;
            slides.forEach((slide, i) => {
                let o = i - index;
                if (o > total / 2) o -= total;
                if (o < -total / 2) o += total;
                const a = Math.abs(o);
                // Los vecinos se asoman detrás del proyecto activo, como en un anillo que gira
                const x = o * (isSmall ? 30 : 26);
                slide.style.transform = `translateX(${x}%) translateZ(${-a * 360}px) rotateY(${-o * 42}deg) scale(${1 - a * 0.12})`;
                slide.style.opacity = a > 1 ? '0' : a === 1 ? '.38' : '1';
                slide.style.filter = a === 0 ? 'none' : 'brightness(.55) saturate(.7)';
                slide.style.zIndex = String(10 - a);
                slide.classList.toggle('is-active', a === 0);
                slide.setAttribute('aria-hidden', String(a !== 0));
                const link = $('.sc-desk', slide);
                if (link) link.tabIndex = a === 0 ? 0 : -1;
            });
        };

        const goTo = (next, fromUser = false) => {
            index = (next + total) % total;
            elapsed = 0;
            layout();
            panels.forEach((panel, i) => {
                const active = i === index;
                panel.classList.toggle('is-active', active);
                panel.setAttribute('aria-hidden', String(!active));
                panel.inert = !active;
                if (active) scrambleNode($('h3', panel).firstChild, 600);
            });
            tabs.forEach((tab, i) => {
                tab.classList.toggle('is-active', i === index);
                tab.classList.toggle('is-done', i < index);
                tab.setAttribute('aria-current', String(i === index));
                $('.sc-tab-bar span', tab).style.transform = i === index ? 'scaleX(0)' : '';
            });
            counter.textContent = String(index + 1).padStart(2, '0');
            if (fromUser) {
                const active = tabs[index];
                if (active && active.scrollIntoView && window.innerWidth < 1024) active.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
            }
        };

        const setPaused = (paused) => {
            userPaused = paused;
            playBtn.setAttribute('aria-pressed', String(paused));
            playBtn.setAttribute('aria-label', paused ? 'Reproducir el carrusel' : 'Pausar el carrusel');
            playBtn.innerHTML = paused ? '<i class="fas fa-play" aria-hidden="true"></i>' : '<i class="fas fa-pause" aria-hidden="true"></i>';
        };

        // Bucle de tiempo: avanza solo si nadie lo está usando y se ve en pantalla
        const tickShow = (now) => {
            const dt = now - last;
            last = now;
            const running = !userPaused && !hoverPaused && !focusPaused && inView && !document.hidden;
            if (running) {
                elapsed += dt;
                const bar = $('.sc-tab-bar span', tabs[index]);
                if (bar) bar.style.transform = `scaleX(${Math.min(1, elapsed / interval)})`;
                if (elapsed >= interval) goTo(index + 1);
            }
            requestAnimationFrame(tickShow);
        };

        $$('.sc-btn[data-dir]', sc).forEach((btn) => btn.addEventListener('click', () => goTo(index + Number(btn.dataset.dir), true)));
        tabs.forEach((tab) => tab.addEventListener('click', () => goTo(Number(tab.dataset.go), true)));
        playBtn.addEventListener('click', () => setPaused(!userPaused));
        slides.forEach((slide, i) => slide.addEventListener('click', (e) => {
            if (i !== index) { e.preventDefault(); goTo(i, true); }
        }));

        if (canHover) {
            stage.addEventListener('mouseenter', () => { hoverPaused = true; });
            stage.addEventListener('mouseleave', () => { hoverPaused = false; });
        }
        sc.addEventListener('focusin', () => { focusPaused = true; });
        sc.addEventListener('focusout', (e) => { if (!sc.contains(e.relatedTarget)) focusPaused = false; });
        sc.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight') { goTo(index + 1, true); e.preventDefault(); }
            if (e.key === 'ArrowLeft') { goTo(index - 1, true); e.preventDefault(); }
        });

        // Deslizar con el dedo o arrastrar con el mouse
        let downX = null;
        stage.addEventListener('pointerdown', (e) => { downX = e.clientX; });
        stage.addEventListener('pointerup', (e) => {
            if (downX === null) return;
            const dx = e.clientX - downX;
            downX = null;
            if (Math.abs(dx) > 45) goTo(index + (dx < 0 ? 1 : -1), true);
        });
        stage.addEventListener('pointercancel', () => { downX = null; });

        if ('IntersectionObserver' in window) {
            new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }, { threshold: 0.35 }).observe(sc);
        } else {
            inView = true;
        }
        window.addEventListener('resize', layout);
        setPaused(userPaused);
        goTo(0);
        requestAnimationFrame(tickShow);
    }

    /* ══════════ Cursor personalizado ══════════ */
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (finePointer && !reduceMotion) {
        const ring = $('#cursor');
        const dot = $('#cursor-dot');
        const label = $('#cursor-label');
        let mx = -100, my = -100, rx = -100, ry = -100;
        root.classList.add('has-cursor');
        window.addEventListener('pointermove', (e) => {
            mx = e.clientX; my = e.clientY;
            dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
        }, { passive: true });
        const follow = () => {
            rx += (mx - rx) * 0.18;
            ry += (my - ry) * 0.18;
            ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
            requestAnimationFrame(follow);
        };
        requestAnimationFrame(follow);
        document.addEventListener('mouseover', (e) => {
            const withLabel = e.target.closest('[data-cursor]');
            const link = e.target.closest('a, button, label, select, .sc-slide');
            label.textContent = withLabel ? withLabel.dataset.cursor : '';
            ring.classList.toggle('has-label', !!withLabel);
            ring.classList.toggle('is-link', !withLabel && !!link);
        });
        document.addEventListener('pointerdown', () => ring.classList.add('is-down'));
        document.addEventListener('pointerup', () => ring.classList.remove('is-down'));
        document.addEventListener('mouseleave', () => { ring.style.opacity = '0'; dot.style.opacity = '0'; });
        document.addEventListener('mouseenter', () => { ring.style.opacity = '1'; dot.style.opacity = '1'; });
    }

    /* ══════════ Botones magnéticos e inclinación ══════════ */
    if (canHover && !reduceMotion) {
        $$('.magnetic').forEach((el) => {
            const strength = el.classList.contains('sc-btn') ? 0.35 : 0.25;
            el.addEventListener('pointermove', (e) => {
                const r = el.getBoundingClientRect();
                const dx = e.clientX - (r.left + r.width / 2);
                const dy = e.clientY - (r.top + r.height / 2);
                // 'translate' no choca con los 'transform' de :hover
                el.style.translate = `${(dx * strength).toFixed(1)}px ${(dy * strength).toFixed(1)}px`;
            });
            el.addEventListener('pointerleave', () => { el.style.translate = ''; });
        });
        $$('.tilt').forEach((el) => {
            el.addEventListener('pointermove', (e) => {
                const r = el.getBoundingClientRect();
                const x = (e.clientX - r.left) / r.width - 0.5;
                const y = (e.clientY - r.top) / r.height - 0.5;
                el.style.setProperty('--ry', `${(x * 14).toFixed(2)}deg`);
                el.style.setProperty('--rx', `${(-y * 14).toFixed(2)}deg`);
            });
            el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
        });
    }

    /* ── Enlace activo del menú ── */
    const links = $$('.nav-links a[href^="#"]');
    const sections = links.map((a) => $(a.getAttribute('href'))).filter(Boolean);
    if ('IntersectionObserver' in window) {
        const spy = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${entry.target.id}`));
            });
        }, { rootMargin: '-45% 0px -50% 0px' });
        sections.forEach((s) => spy.observe(s));
    }

    /* ── Modal de certificados ── */
    const modal = $('#cert-modal');
    const modalImg = $('#cert-modal-img');
    const modalClose = $('.modal-close', modal);
    let lastFocus = null;
    const openModal = (src, alt) => {
        lastFocus = document.activeElement;
        modalImg.src = src;
        modalImg.alt = alt || 'Certificado ampliado';
        modal.hidden = false;
        document.body.style.overflow = 'hidden';
        modalClose.focus();
    };
    const closeModal = () => {
        if (modal.hidden) return;
        modal.hidden = true;
        modalImg.src = '';
        document.body.style.overflow = '';
        if (lastFocus) lastFocus.focus();
    };
    $$('[data-cert]').forEach((btn) => btn.addEventListener('click', () => openModal(btn.dataset.cert, $('img', btn)?.alt)));
    modalClose.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        closeModal();
        if (menu.classList.contains('open')) setMenu(false);
    });

    /* ── Formulario → WhatsApp ── */
    const form = $('#contact-form');
    const errorBox = $('#form-error');
    const value = (id) => document.getElementById(id).value.trim();
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const nombre = value('wa-nombre');
        const email = value('wa-email');
        const asunto = value('wa-asunto');
        const mensaje = value('wa-mensaje');
        const errors = [];
        if (!nombre) errors.push('tu nombre');
        if (!EMAIL_RE.test(email)) errors.push('un correo válido');
        if (!mensaje) errors.push('un mensaje');
        if (errors.length) { errorBox.textContent = `Por favor ingresa ${errors.join(', ')}.`; return; }
        errorBox.textContent = '';
        const texto = [
            'Hola Aldo, te escribo desde tu portafolio.', '',
            `*Nombre:* ${nombre}`, `*Correo:* ${email}`, `*Asunto:* ${asunto || 'Sin asunto'}`, '',
            '*Mensaje:*', mensaje
        ].join('\n');
        const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(texto)}`;
        // Con 'noopener' window.open devuelve null siempre, así que se anula opener a mano
        const win = window.open(url, '_blank');
        if (win) win.opener = null;
        else window.location.href = url; // ventana emergente bloqueada
        form.reset();
    });
})();

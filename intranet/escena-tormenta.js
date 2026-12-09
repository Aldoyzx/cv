/* ══════════════════════════════════════════
   ESCENA "TORMENTA EN LA CUMBRE" — ilustración original en canvas
   Montaña nevada con viento, nubes, niebla, avalanchas periódicas y una cordada.
   Expone la posición de los peligros para el modo Contemplar.
══════════════════════════════════════════ */
window.createStormScene = (canvas, { isMobile, reduceMotion, getPeak }) => {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1, raf = 0, running = false, t0 = 0, last = 0;
    let cache = null, clouds = null, fogTex = null;
    let ridgeL = [], ridgeR = [], arista = [], summit = { x: 0, y: 0 };
    let markers = {};
    let wind = [], drift = [], avalanche = null, nextAvalanche = 6;

    const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    // Línea quebrada por desplazamiento del punto medio: da el perfil dentado de la roca
    const jagged = (a, b, depth, disp, r, rough = 0.55) => {
        let pts = [a, b];
        let d = disp;
        for (let k = 0; k < depth; k++) {
            const next = [pts[0]];
            for (let i = 0; i < pts.length - 1; i++) {
                const p = pts[i], q = pts[i + 1];
                next.push({ x: (p.x + q.x) / 2 + (r() - 0.5) * d * 0.35, y: (p.y + q.y) / 2 + (r() - 0.5) * d }, q);
            }
            pts = next;
            d *= rough;
        }
        return pts;
    };
    const tracePath = (c, pts, move = true) => pts.forEach((p, i) => (i === 0 && move ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)));
    const pointAt = (pts, f) => pts[Math.max(0, Math.min(pts.length - 1, Math.round(f * (pts.length - 1))))];

    const softBlob = (c, x, y, rad, color, alpha) => {
        const g = c.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(${color},${alpha})`);
        g.addColorStop(1, `rgba(${color},0)`);
        c.fillStyle = g;
        c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill();
    };

    const build = () => {
        const rect = canvas.getBoundingClientRect();
        dpr = Math.min(2, window.devicePixelRatio || 1);
        w = Math.max(1, rect.width); h = Math.max(1, rect.height);
        canvas.width = w * dpr; canvas.height = h * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const mobile = isMobile();
        const r = rng(mobile ? 9091 : 7703);

        const G = mobile
            ? { summit: [0.5, 0.15], baseL: 0.64, baseR: 0.6, shoulder: [0.82, 0.33], aristaEnd: 0.66, glacier: [0.3, 0.52], fan: 0.62, ground: 0.68, farTop: 0.34, farBase: 0.42 }
            : { summit: [0.6, 0.15], baseL: 0.78, baseR: 0.7, shoulder: [0.82, 0.36], aristaEnd: 0.9, glacier: [0.3, 0.7], fan: 0.86, ground: 0.88, farTop: 0.42, farBase: 0.56 };
        // Montaña elegida: la altura en pantalla es proporcional a su altitud real
        const peak = (getPeak && getPeak()) || { alt: 8000, shape: 'pyramid', steep: 1 };
        const k = Math.max(0, Math.min(1, (peak.alt - 3900) / (8849 - 3900)));
        const sxF = G.summit[0];
        const syF = mobile ? 0.38 - k * 0.17 : 0.42 - k * 0.19;   // deja sitio arriba para la barra de montañas
        const hx = mobile ? 1.25 : 1;                 // en celular las formas se ensanchan un poco
        const st = peak.steep || 1;
        summit = { x: w * sxF, y: h * syF };
        const P = (dx, dy) => ({ x: w * (sxF + dx * hx / st), y: h * Math.min(G.baseL - 0.04, syF + dy) });
        const baseL = { x: -w * 0.08, y: h * G.baseL };
        const baseR = { x: w * 1.08, y: h * G.baseR };
        // Une varios tramos quebrados en una sola cresta
        const chain = (pts, depth, disp) => pts.slice(1).reduce((acc, q, i) => acc.concat(jagged(pts[i], q, depth, disp, r).slice(i ? 1 : 0)), []);
        const SHAPES = {
            pyramid: () => [[baseL, P(-0.07, 0.1), summit], [summit, P(0.2, 0.22), baseR]],
            massif: () => [[baseL, P(-0.34, 0.12), P(-0.24, 0.05), P(-0.13, 0.11), summit], [summit, P(0.12, 0.04), P(0.2, 0.09), P(0.3, 0.06), P(0.38, 0.2), baseR]],
            wall: () => [[baseL, P(-0.1, 0.32), P(-0.035, 0.05), summit], [summit, P(0.18, 0.1), P(0.28, 0.2), baseR]],
            twin: () => [[baseL, P(-0.1, 0.14), summit], [summit, P(0.1, 0.15), P(0.22, 0.035), P(0.33, 0.22), baseR]],
            horn: () => [[baseL, P(-0.16, 0.4), P(-0.06, 0.12), P(-0.02, 0.025), summit], [summit, P(0.03, 0.03), P(0.07, 0.2), P(0.2, 0.36), baseR]],
        };
        const [left, right] = (SHAPES[peak.shape] || SHAPES.pyramid)();
        ridgeL = chain(left, 6, h * 0.1);
        ridgeR = chain(right, 6, h * 0.08);
        arista = jagged(summit, { x: summit.x - w * (mobile ? 0.12 : 0.1), y: h * G.aristaEnd }, 6, w * 0.04, r, 0.5);

        const off = document.createElement('canvas');
        off.width = canvas.width; off.height = canvas.height;
        const o = off.getContext('2d');
        o.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Cordillera lejana, pálida por la distancia
        const far = jagged({ x: 0, y: h * G.farBase }, { x: w * 0.3, y: h * G.farTop }, 6, h * 0.08, r)
            .concat(jagged({ x: w * 0.3, y: h * G.farTop }, { x: w, y: h * (G.farBase - 0.06) }, 6, h * 0.1, r).slice(1));
        o.beginPath(); tracePath(o, far); o.lineTo(w, h); o.lineTo(0, h); o.closePath();
        const gf = o.createLinearGradient(0, h * 0.4, 0, h * 0.75);
        gf.addColorStop(0, '#e9eef6'); gf.addColorStop(0.35, '#b9c6d8'); gf.addColorStop(1, '#9fb0c6');
        o.fillStyle = gf; o.fill();

        // Montaña principal: roca oscura
        const outline = [...ridgeL, ...ridgeR.slice(1)];
        o.save();
        o.beginPath(); tracePath(o, outline); o.lineTo(w, h); o.lineTo(0, h); o.closePath();
        const gr = o.createLinearGradient(0, summit.y, 0, h);
        gr.addColorStop(0, '#4b5668'); gr.addColorStop(1, '#262d38');
        o.fillStyle = gr; o.fill();
        o.clip();

        // Cara en sombra (a la derecha de la arista)
        o.beginPath(); tracePath(o, arista); o.lineTo(w, h); o.lineTo(w, 0); tracePath(o, ridgeR.slice().reverse(), false); o.closePath();
        o.fillStyle = 'rgba(14,22,40,.38)'; o.fill();

        // Estrías de roca
        o.strokeStyle = 'rgba(20,26,36,.45)'; o.lineWidth = 1;
        for (let i = 0; i < 140; i++) {
            const x = r() * w, y = summit.y + r() * (h - summit.y);
            o.beginPath(); o.moveTo(x, y); o.lineTo(x + (r() - 0.5) * 30, y + 10 + r() * 30); o.stroke();
        }

        // Manto de nieve: sigue la cresta y su borde inferior es irregular
        const mantle = (ridge, fromSummit, depth) => {
            const pts = fromSummit ? ridge : ridge.slice().reverse();
            const n = Math.round(pts.length * 0.75);
            const top = pts.slice(0, n);
            const bottom = top.map((p, i) => {
                const k = i / n;
                const d = depth * (1 - k * 0.75) * (0.55 + r() * 0.6);
                return { x: p.x + (r() - 0.5) * 12, y: p.y + d };
            }).reverse();
            o.beginPath(); tracePath(o, top); tracePath(o, bottom, false); o.closePath();
            const gm = o.createLinearGradient(0, summit.y, 0, summit.y + depth * 2.2);
            gm.addColorStop(0, 'rgba(250,252,255,.97)'); gm.addColorStop(0.7, 'rgba(230,238,249,.85)'); gm.addColorStop(1, 'rgba(220,230,244,.5)');
            o.fillStyle = gm; o.fill();
        };
        mantle(ridgeL.slice().reverse(), true, h * 0.09);
        mantle(ridgeR, true, h * 0.08);

        // Canaletas de nieve (couloirs) que bajan por la línea de máxima pendiente
        // Solo en la parte alta: cerca de la base las canaletas parecían columnas
        const couloirs = (ridge, count, dir, from, to) => {
            for (let i = 0; i < count; i++) {
                const p = pointAt(ridge, from + r() * (to - from));
                const len = h * (0.06 + r() * 0.2);
                const wTop = 4 + r() * 9;
                const drift = dir * (8 + r() * 26);
                o.beginPath();
                o.moveTo(p.x - wTop, p.y + 4);
                o.bezierCurveTo(p.x - wTop * 0.6, p.y + len * 0.35, p.x + drift - 3, p.y + len * 0.7, p.x + drift, p.y + len);
                o.bezierCurveTo(p.x + drift + 2, p.y + len * 0.7, p.x + wTop * 0.6, p.y + len * 0.35, p.x + wTop, p.y + 4);
                o.closePath();
                const gc = o.createLinearGradient(0, p.y, 0, p.y + len);
                gc.addColorStop(0, 'rgba(246,249,255,.8)'); gc.addColorStop(0.6, 'rgba(230,238,249,.35)'); gc.addColorStop(1, 'rgba(220,230,244,0)');
                o.fillStyle = gc; o.fill();
            }
        };
        couloirs(ridgeL, 12, -1, 0.6, 0.97);
        couloirs(ridgeR, 10, 1, 0.03, 0.4);
        // La arista: un filo apenas iluminado
        o.beginPath(); tracePath(o, arista);
        o.strokeStyle = 'rgba(255,255,255,.35)'; o.lineWidth = 1.6; o.stroke();
        o.strokeStyle = 'rgba(15,22,36,.35)'; o.lineWidth = 3; o.translate(2, 0); o.stroke(); o.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Glaciar con grietas en la base izquierda
        const gx = w * G.glacier[0], gy = h * G.glacier[1];
        o.save(); o.translate(gx, gy); o.scale(1, (h * 0.06) / (w * 0.2));
        const gl = o.createRadialGradient(0, 0, 0, 0, 0, w * 0.2);
        gl.addColorStop(0, 'rgba(236,243,252,.95)'); gl.addColorStop(0.7, 'rgba(225,235,248,.8)'); gl.addColorStop(1, 'rgba(225,235,248,0)');
        o.fillStyle = gl; o.beginPath(); o.arc(0, 0, w * 0.2, 0, Math.PI * 2); o.fill(); o.restore();
        for (let i = 0; i < 6; i++) {
            const cx = gx - w * 0.12 + i * w * 0.045, cy = gy - h * 0.02 + (r() - 0.5) * h * 0.03;
            o.beginPath(); o.moveTo(cx, cy);
            for (let k = 1; k <= 4; k++) o.lineTo(cx + k * 9 + (r() - 0.5) * 6, cy + (k % 2 ? 7 : -3) + k * 4);
            o.strokeStyle = 'rgba(52,86,130,.85)'; o.lineWidth = 2.2; o.stroke();
            o.strokeStyle = 'rgba(255,255,255,.7)'; o.lineWidth = 0.8; o.stroke();
        }
        o.restore();

        // Cornisa: nieve que sobresale del filo, a la derecha de la cumbre
        const ci = Math.min(ridgeR.length - 1, Math.round(ridgeR.length * 0.16));
        const cp = ridgeR[ci];
        o.beginPath();
        o.moveTo(cp.x - 18, cp.y + 2);
        o.quadraticCurveTo(cp.x + 10, cp.y - 12, cp.x + 34, cp.y - 2);
        o.quadraticCurveTo(cp.x + 26, cp.y + 10, cp.x + 6, cp.y + 9);
        o.closePath();
        o.fillStyle = '#f7faff'; o.fill();
        o.beginPath(); o.moveTo(cp.x + 6, cp.y + 9); o.quadraticCurveTo(cp.x + 22, cp.y + 10, cp.x + 34, cp.y - 2);
        o.strokeStyle = 'rgba(70,100,150,.6)'; o.lineWidth = 2; o.stroke();

        // Abanico de restos de avalanchas al pie de la ladera
        const fan = pointAt(ridgeL, 0.25);
        o.save(); o.translate(fan.x + w * 0.06, h * G.fan); o.scale(1, 0.035 * h / (0.12 * w));
        const gfan = o.createRadialGradient(0, 0, 0, 0, 0, w * 0.12);
        gfan.addColorStop(0, 'rgba(236,242,250,.6)'); gfan.addColorStop(1, 'rgba(236,242,250,0)');
        o.fillStyle = gfan; o.beginPath(); o.arc(0, 0, w * 0.12, 0, Math.PI * 2); o.fill(); o.restore();

        // Primer plano nevado
        const gy0 = h * G.ground;
        o.beginPath(); o.moveTo(0, gy0 + h * 0.02);
        o.bezierCurveTo(w * 0.3, gy0 - h * 0.04, w * 0.6, gy0 + h * 0.07, w, gy0 - h * 0.01); o.lineTo(w, h); o.lineTo(0, h); o.closePath();
        const gg = o.createLinearGradient(0, gy0 - h * 0.04, 0, h);
        gg.addColorStop(0, '#f4f7fc'); gg.addColorStop(1, '#d3deec');
        o.fillStyle = gg; o.fill();
        for (let i = 0; i < 9; i++) {
            const x = r() * w, y = gy0 + h * (0.02 + r() * 0.06), s = 6 + r() * 16;
            o.beginPath(); o.moveTo(x - s, y); o.lineTo(x - s * 0.3, y - s * 0.8); o.lineTo(x + s * 0.6, y - s * 0.5); o.lineTo(x + s, y); o.closePath();
            o.fillStyle = '#3a4350'; o.fill();
        }
        cache = off;

        // Textura de nubes (se desplaza en bucle)
        const makeClouds = (width, height, count, color, alphaMax) => {
            const c = document.createElement('canvas');
            c.width = Math.round(width); c.height = Math.round(height);
            const cc = c.getContext('2d');
            for (let i = 0; i < count; i++) {
                const x = r() * width, y = height * (0.3 + r() * 0.5), rad = height * (0.2 + r() * 0.5);
                softBlob(cc, x, y, rad, color, alphaMax * (0.4 + r() * 0.6));
                softBlob(cc, x - width, y, rad, color, alphaMax * 0.5);
                softBlob(cc, x + width, y, rad, color, alphaMax * 0.5);
            }
            // Desvanece arriba y abajo para que no se note el borde de la textura
            cc.globalCompositeOperation = 'destination-in';
            const fade = cc.createLinearGradient(0, 0, 0, height);
            fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(0.25, 'rgba(0,0,0,1)'); fade.addColorStop(0.75, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
            cc.fillStyle = fade; cc.fillRect(0, 0, width, height);
            cc.globalCompositeOperation = 'source-over';
            return c;
        };
        clouds = makeClouds(w, h * 0.38, 46, '96,108,132', 0.55);
        fogTex = makeClouds(w, h * 0.22, 40, '245,248,252', 0.7);

        // Marcadores de peligro (coordenadas en píxeles de pantalla)
        markers = {
            cumbre: { x: summit.x, y: summit.y },
            cornisa: { x: cp.x + 16, y: cp.y },
            arista: pointAt(arista, 0.35),
            avalancha: pointAt(ridgeL, 0.62),
            grieta: { x: gx, y: gy },
        };
        markers.avalancha = { x: markers.avalancha.x + w * 0.04, y: markers.avalancha.y + h * 0.1 };

        wind = Array.from({ length: mobile ? 120 : 220 }, () => ({ x: r() * w, y: r() * h, l: 8 + r() * 26, v: 4 + r() * 6, a: 0.25 + r() * 0.45 }));
        drift = [];
    };

    // Columna de nieve que el viento arranca de la cumbre
    const emitDrift = (dt, gust) => {
        const n = Math.round((3 + gust * 5) * dt);
        for (let i = 0; i < n; i++) {
            const src = Math.random() < 0.7 ? summit : markers.cornisa;
            drift.push({ x: src.x + (Math.random() - 0.5) * 10, y: src.y + (Math.random() - 0.5) * 6, vx: 1.4 + Math.random() * 2.6 + gust * 2, vy: -0.4 + Math.random() * 0.6, life: 1, s: 4 + Math.random() * 6 });
        }
        if (drift.length > 520) drift.splice(0, drift.length - 520);
    };

    const startAvalanche = () => {
        const a = pointAt(ridgeL, 0.82), b = pointAt(ridgeL, 0.3);
        avalanche = { from: { x: a.x + w * 0.03, y: a.y + h * 0.04 }, to: { x: b.x + w * 0.08, y: b.y + h * 0.06 }, p: 0, puffs: [] };
    };

    const draw = (now) => {
        const t = Math.max(0, (now - t0) / 1000);
        const dt = last ? Math.min(3, (now - last) / 16.67) : 1;
        last = now;
        const gust = reduceMotion ? 0.3 : 0.5 + Math.sin(t * 0.7) * 0.3 + Math.sin(t * 2.3) * 0.2;

        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#7f8ca4'); sky.addColorStop(0.35, '#b8c5d8'); sky.addColorStop(0.62, '#e6ecf5'); sky.addColorStop(1, '#f2f5fa');
        ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

        // Nubes de tormenta arriba
        if (clouds) {
            const ox = reduceMotion ? 0 : (t * 14) % w;
            ctx.globalAlpha = 0.9;
            ctx.drawImage(clouds, -ox, 0, w, h * 0.38); ctx.drawImage(clouds, w - ox, 0, w, h * 0.38);
            ctx.globalAlpha = 1;
        }
        if (cache) ctx.drawImage(cache, 0, 0, w, h);

        // Avalancha periódica por la ladera izquierda
        if (!reduceMotion) {
            if (!avalanche && t > nextAvalanche) startAvalanche();
            if (avalanche) {
                const A = avalanche;
                A.p += 0.0032 * dt;
                const e = Math.min(1, A.p);
                const fx = A.from.x + (A.to.x - A.from.x) * e, fy = A.from.y + (A.to.y - A.from.y) * e;
                if (A.p < 1) for (let i = 0; i < 2; i++) A.puffs.push({ x: fx + (Math.random() - 0.5) * 60, y: fy + (Math.random() - 0.5) * 30, r: 10 + Math.random() * 14, life: 1, vx: (Math.random() - 0.3) * 0.6, vy: -0.1 - Math.random() * 0.25 });
                A.puffs.forEach((pf) => { pf.r += 0.45 * dt; pf.life -= 0.0055 * dt; pf.y += pf.vy * dt; pf.x += pf.vx * dt; });
                A.puffs = A.puffs.filter((pf) => pf.life > 0);
                A.puffs.forEach((pf) => softBlob(ctx, pf.x, pf.y, pf.r, '250,252,255', 0.38 * pf.life));
                if (A.p >= 1 && !A.puffs.length) { avalanche = null; nextAvalanche = t + 22 + Math.random() * 12; }
            }
        }

        // Nieve arrancada de la cumbre
        if (!reduceMotion) emitDrift(dt, gust);
        drift.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.s += 0.18 * dt; p.life -= 0.009 * dt; });
        drift = drift.filter((p) => p.life > 0 && p.x < w + 40);
        drift.forEach((p) => softBlob(ctx, p.x, p.y, p.s, '255,255,255', 0.32 * p.life));

        // Cordada de tres escaladores subiendo por la cresta
        const prog = reduceMotion ? 0.5 : (t % 140) / 140;
        const team = [0, 0.012, 0.024].map((off) => pointAt(ridgeL, 0.78 + (prog - off) * 0.17));
        ctx.strokeStyle = 'rgba(200,60,50,.8)'; ctx.lineWidth = 1;
        ctx.beginPath(); team.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y - 4) : ctx.moveTo(p.x, p.y - 4))); ctx.stroke();
        team.forEach((p) => {
            ctx.fillStyle = '#1c2230'; ctx.fillRect(p.x - 1.5, p.y - 8, 3, 6);
            ctx.fillStyle = '#e04a3a'; ctx.fillRect(p.x - 1.5, p.y - 8, 3, 2.5);
        });

        // Niebla baja
        if (fogTex) {
            const fx = reduceMotion ? 0 : (t * 22) % w;
            ctx.globalAlpha = 0.85;
            const fogY = h * (isMobile() ? 0.5 : 0.62);
            ctx.drawImage(fogTex, -fx, fogY, w, h * 0.22); ctx.drawImage(fogTex, w - fx, fogY, w, h * 0.22);
            ctx.globalAlpha = 1;
        }

        // Ventisca en diagonal
        ctx.lineCap = 'round';
        wind.forEach((s) => {
            if (!reduceMotion) { s.x += s.v * dt * (0.7 + gust); s.y += s.v * 0.35 * dt; if (s.x > w + 30 || s.y > h + 30) { s.x = -30; s.y = Math.random() * h; } }
            ctx.strokeStyle = `rgba(255,255,255,${s.a.toFixed(2)})`; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.l, s.y - s.l * 0.35); ctx.stroke();
        });

        // Viñeta suave
        const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
        vg.addColorStop(0, 'rgba(30,40,60,0)'); vg.addColorStop(1, 'rgba(30,40,60,.28)');
        ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
        current.gust = gust;
    };

    const frame = (now) => { draw(now); raf = requestAnimationFrame(frame); };
    const current = { gust: 0.5 };
    return {
        start() {
            if (running) return;
            build();
            if (!t0) t0 = performance.now();
            last = 0;
            if (reduceMotion) { draw(performance.now()); return; }
            running = true; raf = requestAnimationFrame(frame);
        },
        stop() { running = false; cancelAnimationFrame(raf); },
        resize() { build(); if (!running) draw(performance.now()); },
        markers: () => markers,
        gust: () => current.gust,
    };
};

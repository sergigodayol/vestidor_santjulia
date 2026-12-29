/* ============================================================
   Wrapped del Vestidor — el teu any en dades (any natural + història del club)
   Dues capes:
     1) MOTOR (funcions pures, sense DOM): parsejarTemporada, parsejarGlobals,
        calcularEsport, calcularQuiniela, calcularVestidor, arquetip.
     2) INTERFÍCIE: històries a pantalla completa, imatge per compartir (canvas).
   Cada jugador només veu el seu propi Wrapped (l'admin pot previsualitzar-ne d'altres).
   ============================================================ */
(function (global) {
    'use strict';

    const W = {};
    const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase().replace(/\s+/g, ' ');
    const titol = (s) => String(s || '').toLowerCase().replace(/(^|[\s.\-'])(\S)/g, (m, a, b) => a + b.toUpperCase());
    const num = (v) => { const n = parseInt(String(v == null ? '' : v).replace(/[^\d-]/g, ''), 10); return isNaN(n) ? 0 : n; };
    const ANULAT = 'A';
    const PUNTS_P10 = 3;

    /* ---------------------------------------------------------------
       1. MOTOR
       --------------------------------------------------------------- */

    // Una pestanya de temporada del full de càlcul -> { tab, jugadors[], partits[] } (només el primer equip)
    W.parsejarTemporada = function (files, tab) {
        if (!files || files.length < 2) return null;
        const H = files[0].map(norm);
        const iN = H.indexOf('JUGADOR'), iPJ = H.indexOf('PARTITS JUGATS'), iG = H.indexOf('GOLS'), iTG = H.indexOf('TG'), iTV = H.indexOf('TV');
        const iJ = H.indexOf('JORNADA'), iR = H.indexOf('RIVAL'), iRes = H.indexOf('RESULTAT');
        const iLV = H.indexOf('LOCAL/VISITANT') !== -1 ? H.indexOf('LOCAL/VISITANT') : H.indexOf('CAL/VISITANT');
        const gi = [], tgi = [], tvi = [];
        H.forEach((h, i) => { if (/^G\d+$/.test(h)) gi.push(i); else if (/^TG\d+$/.test(h)) tgi.push(i); else if (/^TV\d+$/.test(h)) tvi.push(i); });
        const jugadors = [], partits = [];
        for (let r = 1; r < files.length; r++) {
            const f = files[r];
            const text = f.map(c => String(c || '').toUpperCase()).join(' | ');
            if (/AMATEUR\s*[B-Z]\b/.test(text) || (iN >= 0 && norm(f[iN]) === 'JUGADOR')) break;   // comença el bloc d'un altre equip
            if (iN >= 0 && f[iN] && f[iN].trim()) jugadors.push({ nom: f[iN].trim(), pj: num(f[iPJ]), g: num(f[iG]), tg: num(f[iTG]), tv: num(f[iTV]) });
            const j = iJ >= 0 ? String(f[iJ] || '').trim() : '';
            if (!j) continue;
            const mRes = String(iRes >= 0 ? f[iRes] || '' : '').match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
            const lv = norm(iLV >= 0 ? f[iLV] : '');
            const local = lv.charAt(0) === 'L' || lv.charAt(0) === 'C';   // LOCAL / CAL
            const p = { tab, jornada: j, rival: norm(iR >= 0 ? f[iR] : ''), local, jugat: !!mRes };
            const llegeix = (idx) => idx.map(i => String(f[i] || '').trim()).filter(Boolean);
            p.gs = llegeix(gi); p.tg = llegeix(tgi); p.tv = llegeix(tvi);
            if (mRes) {
                const a = parseInt(mRes[1], 10), b = parseInt(mRes[2], 10);
                p.gf = local ? a : b; p.gc = local ? b : a;
                p.res = p.gf > p.gc ? 'V' : (p.gf === p.gc ? 'E' : 'D');
            }
            partits.push(p);
        }
        return { tab, jugadors, partits };
    };

    // Full "JUGADORS (GLOBALS)": bloc "PRIMER EQUIP" (històric de tots els temps)
    W.parsejarGlobals = function (files) {
        if (!files || files.length < 2) return [];
        const H = files[0].map(norm);
        const i = H.indexOf('JUGADOR');
        if (i < 0) return [];
        const llista = [];
        for (let r = 1; r < files.length; r++) {
            const f = files[r];
            if (!f[i] || !f[i].trim()) continue;
            llista.push({ nom: f[i].trim(), pj: num(f[i + 1]), g: num(f[i + 2]), tg: num(f[i + 3]), tv: num(f[i + 4]) });
        }
        return llista;
    };

    const posicio = (llista, valor, clau) => 1 + llista.filter(x => x[clau] > valor).length;
    const maxPer = (arr, f) => arr.reduce((m, x) => (m === null || f(x) > f(m) ? x : m), null);
    const ratxa = (partits, test) => { let m = 0, c = 0; partits.forEach(p => { if (test(p)) { c++; if (c > m) m = c; } else c = 0; }); return m; };

    /* Estadístiques esportives (full de càlcul).
       temps: [{tab, jugadors, partits}] en ordre cronològic; globals: llista de WP.parsejarGlobals; iguals(a, b): compara noms */
    W.calcularEsport = function (temps, globals, nom, iguals, inici) {
        const memo = new Map();
        const meu = (n) => { if (!memo.has(n)) memo.set(n, n !== 'P.P.' && !!n && iguals(n, nom)); return memo.get(n); };
        temps = (temps || []).filter(Boolean);
        const actual = temps[temps.length - 1] || null;
        const anterior = temps.length > 1 ? temps[temps.length - 2] : null;

        // "L'any" = segona volta de la temporada anterior + el que va de l'actual
        const jornadaNum = (p) => { const m = /^JORNADA\s+(\d+)/.exec(norm(p.jornada)); return m ? parseInt(m[1], 10) : null; };
        let M = [];
        if (anterior) {
            const lliga = anterior.partits.filter(p => jornadaNum(p) !== null);
            const maxJ = Math.max(0, ...lliga.map(jornadaNum));
            // El 2026 comença a la jornada indicada a config.js (WRAPPED.INICI); si no hi és, a la segona volta
            const tall = inici && inici.jornada ? inici.jornada : Math.floor(maxJ / 2) + 1;
            M = M.concat(anterior.partits.filter(p => p.jugat && jornadaNum(p) !== null && jornadaNum(p) >= tall));
        }
        if (actual) M = M.concat(actual.partits.filter(p => p.jugat && jornadaNum(p) !== null));
        const ML = M.slice();   // partits de lliga en ordre cronològic (per a les ratxes)
        const copa = [];   // la copa NO compta per al 2026

        const comptar = (arr) => ({ v: arr.filter(p => p.res === 'V').length, e: arr.filter(p => p.res === 'E').length, d: arr.filter(p => p.res === 'D').length });
        const rec = comptar(M);
        const golsAny = {}, targAny = {};
        M.forEach(p => {
            p.gs.forEach(n => { if (n !== 'P.P.') golsAny[norm(n)] = (golsAny[norm(n)] || 0) + 1; });
            p.tg.concat(p.tv).forEach(n => { targAny[norm(n)] = (targAny[norm(n)] || 0) + 1; });
        });
        const rkG = Object.keys(golsAny).map(n => ({ nom: n, n: golsAny[n] })).sort((a, b) => b.n - a.n);
        const rkT = Object.keys(targAny).map(n => ({ nom: n, n: targAny[n] })).sort((a, b) => b.n - a.n);

        const equip = {
            partits: M.length, ...rec,
            gf: M.reduce((s, p) => s + p.gf, 0), gc: M.reduce((s, p) => s + p.gc, 0),
            casa: comptar(M.filter(p => p.local)), fora: comptar(M.filter(p => !p.local)),
            porteriesZero: M.filter(p => p.gc === 0).length, sensGol: M.filter(p => p.gf === 0).length,
            millorVictoria: maxPer(M.filter(p => p.res === 'V'), p => (p.gf - p.gc) * 100 + p.gf),
            partitBoig: maxPer(M, p => (p.gf + p.gc) * 100 + Math.min(p.gf, p.gc)),
            ratxaSenseDerrota: ratxa(ML, p => p.res !== 'D'), ratxaVictories: ratxa(ML, p => p.res === 'V'), ratxaDerrotes: ratxa(ML, p => p.res === 'D'),
            copa: copa.length,
            golejador: rkG[0] || null, mesTarjat: rkT[0] || null,
            partitCalent: maxPer(M, p => p.tg.length + p.tv.length),
            puntsCasa: 0, puntsFora: 0
        };
        equip.puntsCasa = equip.casa.v * 3 + equip.casa.e; equip.puntsFora = equip.fora.v * 3 + equip.fora.e;

        // El club des de la primera temporada del full
        const tots0 = []; temps.forEach(t => t.partits.forEach(p => { if (p.jugat) tots0.push(p); }));
        const gl0 = globals || [];
        const topG = maxPer(gl0, x => x.g), topPJ = maxPer(gl0, x => x.pj);
        const punts = (t) => { const ps = t.partits.filter(p => p.jugat); return ps.filter(p => p.res === 'V').length * 3 + ps.filter(p => p.res === 'E').length; };
        const tempsAmbPartits = temps.filter(t => t.partits.some(p => p.jugat));
        const millorTemp = maxPer(tempsAmbPartits.slice(0, -1), t => { const n = t.partits.filter(p => p.jugat).length; return n ? punts(t) / n : -1; });
        const club = temps.length ? {
            des: temps[0].tab, temporades: temps.length, partits: tots0.length, ...comptar(tots0),
            gf: tots0.reduce((x, p) => x + p.gf, 0), gc: tots0.reduce((x, p) => x + p.gc, 0),
            jugadors: gl0.length, golejador: topG ? { nom: topG.nom, g: topG.g } : null, mesPartits: topPJ ? { nom: topPJ.nom, pj: topPJ.pj } : null,
            millorTemporada: millorTemp ? { tab: millorTemp.tab, v: millorTemp.partits.filter(p => p.jugat && p.res === 'V').length, jugats: millorTemp.partits.filter(p => p.jugat).length } : null
        } : null;

        // El jugador a l'any
        const meus = M.map(p => ({ p, g: p.gs.filter(meu).length, tg: p.tg.filter(meu).length, tv: p.tv.filter(meu).length }));
        const ambGol = meus.filter(x => x.g > 0);
        const gA = ambGol.reduce((s, x) => s + x.g, 0);
        const tgA = meus.reduce((s, x) => s + x.tg, 0), tvA = meus.reduce((s, x) => s + x.tv, 0);
        const miGols = Object.keys(golsAny).filter(n => meu(n)).reduce((s, n) => s + golsAny[n], 0);
        const miTarg = tgA + tvA;
        const millor = maxPer(ambGol, x => x.g);
        const any = {
            gols: gA, partitsAmbGol: ambGol.length, doblets: ambGol.filter(x => x.g >= 2).length,
            millorPartit: millor ? { rival: millor.p.rival, gols: millor.g, gf: millor.p.gf, gc: millor.p.gc, jornada: millor.p.jornada, tab: millor.p.tab } : null,
            ambGolRec: comptar(ambGol.map(x => x.p)),
            posGols: gA > 0 ? 1 + rkG.filter(x => x.n > miGols).length : null,
            empatGols: gA > 0 && rkG.filter(x => x.n === miGols && !meu(x.nom)).length > 0,
            groga: tgA, vermella: tvA,
            posTarg: miTarg > 0 ? 1 + rkT.filter(x => x.n > miTarg).length : null,
            empatTarg: miTarg > 0 && rkT.filter(x => x.n === miTarg && !meu(x.nom)).length > 0,
            golsTotalsRanking: rkG.length
        };

        // Presència (partits jugats segons les files de jugadors)
        const filaJ = (t) => t ? (t.jugadors.find(j => iguals(j.nom, nom)) || null) : null;
        const pres = (t) => { const f = filaJ(t); if (!t) return null; return { tab: t.tab, pj: f ? f.pj : 0, jugats: t.partits.filter(p => p.jugat).length, trobat: !!f }; };
        const presencia = { actual: pres(actual), anterior: pres(anterior) };

        // Carrera
        const filesCarrera = temps.map(t => ({ t, f: filaJ(t) })).filter(x => x.f && (x.f.pj > 0 || x.f.g > 0 || x.f.tg > 0));
        let carrera = null;
        if (filesCarrera.length || globals.length) {
            const gl = (globals || []).find(x => iguals(x.nom, nom)) || null;
            const sum = (k) => filesCarrera.reduce((s, x) => s + x.f[k], 0);
            const tot = gl ? { pj: gl.pj, g: gl.g, tg: gl.tg, tv: gl.tv } : { pj: sum('pj'), g: sum('g'), tg: sum('tg'), tv: sum('tv') };
            // Tots els partits on ha marcat (totes les temporades)
            const tots = [];
            temps.forEach(t => t.partits.forEach(p => { if (p.jugat) tots.push(p); }));
            const marcats = tots.map(p => ({ p, g: p.gs.filter(meu).length })).filter(x => x.g > 0);
            const hat = marcats.filter(x => x.g >= 3).length, dob = marcats.filter(x => x.g === 2).length;
            const mP = maxPer(marcats, x => x.g);
            const victimes = {};
            marcats.forEach(x => { victimes[x.p.rival] = (victimes[x.p.rival] || 0) + x.g; });
            const vk = Object.keys(victimes).sort((a, b) => victimes[b] - victimes[a]);
            const duplaCnt = {};
            marcats.forEach(x => new Set(x.p.gs.filter(n => n !== 'P.P.' && !meu(n)).map(norm)).forEach(n => { duplaCnt[n] = (duplaCnt[n] || 0) + 1; }));
            const dk = Object.keys(duplaCnt).sort((a, b) => duplaCnt[b] - duplaCnt[a]);
            // Talismà: com li va a l'equip quan ell marca (només a les temporades on ha jugat)
            const tabsJugats = new Set(filesCarrera.map(x => x.t.tab));
            const pPartits = tots.filter(p => tabsJugats.has(p.tab));
            const winPct = (arr) => arr.length ? Math.round(100 * arr.filter(p => p.res === 'V').length / arr.length) : null;
            const millorTemp = maxPer(filesCarrera.filter(x => x.f.g > 0), x => x.f.g);
            const mesPJ = maxPer(filesCarrera, x => x.f.pj);
            const estadistiqueGlobal = globals || [];
            carrera = {
                temporades: filesCarrera.map(x => ({ tab: x.t.tab, pj: x.f.pj, g: x.f.g, tg: x.f.tg, tv: x.f.tv })),
                primera: filesCarrera.length ? filesCarrera[0].t.tab : null,
                ...tot,
                posPJ: gl ? posicio(estadistiqueGlobal, gl.pj, 'pj') : null,
                posG: gl && gl.g > 0 ? posicio(estadistiqueGlobal, gl.g, 'g') : null,
                posTG: gl && gl.tg > 0 ? posicio(estadistiqueGlobal, gl.tg, 'tg') : null,
                totalJugadors: estadistiqueGlobal.length,
                hatTricks: hat, doblets: dob,
                millorPartit: mP ? { rival: mP.p.rival, gols: mP.g, gf: mP.p.gf, gc: mP.p.gc, tab: mP.p.tab } : null,
                millorTemporada: millorTemp ? { tab: millorTemp.t.tab, g: millorTemp.f.g } : null,
                temporadaMesPartits: mesPJ ? { tab: mesPJ.t.tab, pj: mesPJ.f.pj } : null,
                rivalPreferit: vk.length && victimes[vk[0]] >= 2 ? { rival: vk[0], gols: victimes[vk[0]] } : null,
                dupla: dk.length && duplaCnt[dk[0]] >= 2 ? { nom: dk[0], vegades: duplaCnt[dk[0]] } : null,
                talisma: marcats.length >= 3 ? { partits: marcats.length, quanMarca: winPct(marcats.map(x => x.p)), mitjana: winPct(pPartits) } : null,
                golCada: tot.g > 0 && tot.pj > 0 ? Math.round(tot.pj / tot.g * 10) / 10 : null
            };
        }
        return { equip, any, presencia, carrera, club, nTemporades: temps.length };
    };

    /* Quiniela: punts, encert, curiositats. quinieles: totes les files (id_jugador = correu) */
    W.calcularQuiniela = function (o) {
        const em = String(o.email || '').trim().toLowerCase();
        const reals = {}; (o.reals || []).forEach(r => { reals[r.jornada] = r; });
        const qs = (o.quinieles || []).filter(q => q.jornada !== 99 && String(q.id_jugador).toUpperCase() !== 'CARTEL' && reals[q.jornada]);
        const meves = qs.filter(q => String(q.id_jugador).trim().toLowerCase() === em);
        if (!meves.length) return null;
        let jugatsT = 0, encertsT = 0, ples = 0, p10 = 0, punts = 0;
        const jornades = [];
        meves.forEach(q => {
            const r = reals[q.jornada];
            let base = 0, jug = 0, hit = 0;
            for (let i = 1; i <= 9; i++) { if (r['p' + i] === ANULAT) continue; jug++; if (q['p' + i] && q['p' + i] === r['p' + i]) { base++; hit++; } }
            const p10Anul = r.p10 === ANULAT;
            const p10ok = !p10Anul && !!q.p10 && !!r.p10 && q.p10 === r.p10;
            if (!p10Anul) jug++;
            if (p10ok) { hit++; p10++; }
            const pts = base + (p10ok ? PUNTS_P10 : 0);
            const ple = jug > 0 && hit === jug;
            if (ple) ples++;
            jugatsT += jug; encertsT += hit; punts += pts;
            jornades.push({ jornada: q.jornada, pts, hit, jug, ple });
        });
        const millor = maxPer(jornades, j => j.pts);
        const pitjor = maxPer(jornades, j => -j.pts);
        // Dificultat de cada partit (1-9) i "bessó"
        const perJornada = {};
        qs.forEach(q => { (perJornada[q.jornada] = perJornada[q.jornada] || []).push(q); });
        let contraCorrent = [], unanimeFallat = 0;
        Object.keys(perJornada).forEach(j => {
            const r = reals[j], grup = perJornada[j];
            const mine = grup.find(q => String(q.id_jugador).trim().toLowerCase() === em);
            if (!mine || grup.length < 4) return;
            for (let i = 1; i <= 9; i++) {
                if (r['p' + i] === ANULAT || !r['p' + i]) continue;
                const respostes = grup.filter(q => q['p' + i]);
                if (respostes.length < 4) continue;
                const encertats = respostes.filter(q => q['p' + i] === r['p' + i]).length;
                const pct = encertats / respostes.length;
                if (mine['p' + i] === r['p' + i] && pct <= 0.34) contraCorrent.push({ jornada: +j, partit: i, pct: Math.round(pct * 100), encertats });
                if (mine['p' + i] !== r['p' + i] && pct >= 0.8) unanimeFallat++;
            }
        });
        contraCorrent.sort((a, b) => a.pct - b.pct);
        const sims = {};
        qs.forEach(q => {
            const altre = String(q.id_jugador).trim().toLowerCase();
            if (altre === em) return;
            const mine = meves.find(m => m.jornada === q.jornada); if (!mine) return;
            const s = sims[altre] = sims[altre] || { iguals: 0, total: 0 };
            for (let i = 1; i <= 9; i++) { if (mine['p' + i] && q['p' + i]) { s.total++; if (mine['p' + i] === q['p' + i]) s.iguals++; } }
        });
        const ks = Object.keys(sims).filter(k => sims[k].total >= 18).sort((a, b) => sims[b].iguals / sims[b].total - sims[a].iguals / sims[a].total);
        const signes = { '1': 0, 'X': 0, '2': 0 };
        meves.forEach(q => { for (let i = 1; i <= 9; i++) { const v = String(q['p' + i] || '').toUpperCase(); if (signes[v] !== undefined) signes[v]++; } });
        const totS = signes['1'] + signes['X'] + signes['2'];
        const sg = Object.keys(signes).sort((a, b) => signes[b] - signes[a])[0];
        // Posició a la classificació oficial
        const cl = o.classificacio || [];
        const idx = cl.findIndex(r => String(r.id_jugador).trim().toLowerCase() === em);
        return {
            jornades: meves.length, punts: idx >= 0 ? cl[idx].puntos_totales : punts, puntsCalculats: punts,
            pos: idx >= 0 ? idx + 1 : null, participants: cl.length || null, lider: idx === 0,
            ples: idx >= 0 ? (cl[idx].plens || 0) : ples, p10: idx >= 0 ? (cl[idx].encerts_p10 || 0) : p10,
            encert: jugatsT ? Math.round(100 * encertsT / jugatsT) : null, encerts: encertsT, jugats: jugatsT,
            millor: millor, pitjor: pitjor,
            contraCorrent: contraCorrent[0] || null, contraCorrentN: contraCorrent.length, unanimeFallat,
            bessó: ks.length ? { email: ks[0], pct: Math.round(100 * sims[ks[0]].iguals / sims[ks[0]].total) } : null,
            signe: totS ? { v: sg, pct: Math.round(100 * signes[sg] / totS) } : null
        };
    };

    /* MVP, entrenos i multes */
    W.calcularVestidor = function (o) {
        const iguals = o.iguals, nom = o.nom, em = String(o.email || '').trim().toLowerCase();
        // MVP
        const perJor = {};
        (o.vots || []).forEach(v => { const n = String(v.nominat || '').trim(); if (!n) return; (perJor[v.jornada] = perJor[v.jornada] || {})[n] = ((perJor[v.jornada] || {})[n] || 0) + 1; });
        let trofeus = 0, rebuts = 0, nominacions = 0;
        Object.keys(perJor).forEach(j => {
            const c = perJor[j]; const max = Math.max(...Object.keys(c).map(n => c[n]));
            Object.keys(c).forEach(n => { if (iguals(n, nom)) { rebuts += c[n]; nominacions++; if (c[n] === max) trofeus++; } });
        });
        const emesos = (o.vots || []).filter(v => String(v.id_jugador || '').trim().toLowerCase() === em).length;
        // Entrenos
        const ent = (o.entrenos || []).slice().sort((a, b) => (b.puntos_totales || 0) - (a.puntos_totales || 0));
        const iE = ent.findIndex(e => iguals(e.nom_jugador, nom));
        const entrenos = iE >= 0 ? { punts: ent[iE].puntos_totales || 0, pos: 1 + ent.filter(e => (e.puntos_totales || 0) > (ent[iE].puntos_totales || 0)).length, total: ent.length, lider: ent[0] && (ent[0].puntos_totales || 0) } : null;
        // Multes
        const mm = (o.multes || []).filter(m => iguals(m.nom_jugador, nom));
        const totalM = mm.reduce((t, m) => t + (parseFloat(m.import) || 0), 0);
        const gran = maxPer(mm, m => parseFloat(m.import) || 0);
        const totsM = {};
        (o.multes || []).forEach(m => { totsM[norm(m.nom_jugador)] = (totsM[norm(m.nom_jugador)] || 0) + (parseFloat(m.import) || 0); });
        const ordM = Object.keys(totsM).map(k => totsM[k]).sort((a, b) => b - a);
        return {
            mvp: { trofeus, rebuts, nominacions, emesos, hiHaVots: (o.vots || []).length > 0 },
            entrenos,
            multes: { total: totalM, n: mm.length, gran: gran ? { motiu: gran.motiu, import: parseFloat(gran.import) || 0 } : null, pos: totalM > 0 ? 1 + ordM.filter(x => x > totalM).length : null }
        };
    };

    /* Arquetip: el tret on més destaca (posició relativa), amb desempat per prioritat */
    W.arquetip = function (s) {
        const c = [];
        const rel = (pos, n) => (pos && n) ? 1 - (pos - 1) / Math.max(1, n) : null;
        const push = (id, score, motiu, bonus) => { if (score !== null && score !== undefined && !isNaN(score)) c.push({ id, score: score + (bonus || 0), motiu }); };
        const e = s.esport || {};
        if (e.any && e.any.gols > 0) push('golejador', rel(e.any.posGols, e.any.golsTotalsRanking) * (e.any.posGols === 1 ? 1.15 : 1), `${e.any.gols} gols el ${s.any}`, 0.05);
        if (e.carrera && e.carrera.posPJ && e.carrera.pj >= 30) push('llegenda', rel(e.carrera.posPJ, e.carrera.totalJugadors) * 0.9, `${e.carrera.pj} partits al club`);
        if (e.any && e.any.groga + e.any.vermella > 0 && e.any.posTarg) push('guerrer', rel(e.any.posTarg, e.equip.mesTarjat ? 24 : 24) * 0.85, `${e.any.groga + e.any.vermella} targetes`);
        const q = s.quiniela;
        if (q && q.pos && q.participants) push('profeta', rel(q.pos, q.participants), `${q.punts} punts a la quiniela`, 0.02);
        const v = s.vestidor || {};
        if (v.mvp && v.mvp.trofeus > 0) push('mvp', Math.min(1, 0.7 + v.mvp.trofeus * 0.08), `${v.mvp.trofeus} MVP`);
        if (v.entrenos && v.entrenos.pos) push('treballador', rel(v.entrenos.pos, v.entrenos.total) * 0.95, `${v.entrenos.punts} punts d'entreno`);
        if (v.multes && v.multes.total > 0 && v.multes.pos) push('rebel', rel(v.multes.pos, 24) * 0.8, `${v.multes.total.toFixed(0)} € en multes`);
        if (!c.length) return { id: 'fitxatge', motiu: 'Un any per escriure' };
        c.sort((a, b) => b.score - a.score);
        return { id: c[0].id, motiu: c[0].motiu, altres: c.slice(1, 3).map(x => x.motiu) };
    };

    W.ARQUETIPS = {
        golejador: { nom: 'El Golejador', text: "Quan la pilota arriba a l'àrea, tu ja hi ets. Els porters del grup et coneixen pel nom." },
        llegenda: { nom: 'La Llegenda', text: "Anys de vestidor, de carretera i de tercera part. Tu ets la memòria viva del club." },
        guerrer: { nom: "L'Infatigable", text: "No et fa por cap 50-50. L'àrbitre tampoc t'oblida, i el vestidor t'ho agraeix." },
        profeta: { nom: 'El Profeta', text: "Llegeixes la jornada abans que es jugui. Qui necessita pilota de cristall?" },
        mvp: { nom: "L'Home del Partit", text: 'El vestidor ho ha dit: quan et toca fer-ho bé, ho fas.' },
        treballador: { nom: 'El Treballador', text: "Primer a l'entrenament, últim a marxar. Els punts no s'inventen." },
        rebel: { nom: 'El Rebel', text: "Les normes són per llegir-les... i per pagar-ne la multa. La caixa del club et dona les gràcies." },
        fitxatge: { nom: 'El Fitxatge Sorpresa', text: 'Encara per descobrir. La temporada és llarga i el segon tram promet.' }
    };

    global.WrappedMotor = W;

    /* ---------------------------------------------------------------
       2. INTERFÍCIE
       --------------------------------------------------------------- */
    if (typeof document === 'undefined') return;   // (proves en Node: només el motor)

    const esc = (t) => (typeof escapaHTML === 'function' ? escapaHTML(t) : String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
    const reduit = () => !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const iguals = (a, b) => (typeof coincideixNom === 'function' ? coincideixNom(a, b) : norm(a) === norm(b));
    const mides = (txt, a, b) => txt;   // (reservat)

    let cacheFull = null;          // { temps, globals } carregat un sol cop
    let estat = null;              // { diapositives, index, stats, ... }
    let timer = null;

    async function carregarFull(progres) {
        if (cacheFull) return cacheFull;
        const id = CONFIG.SHEET_ID, tabs = CONFIG.TEMPORADES_HISTORIC;
        const res = {};
        let fets = 0;
        const total = tabs.length + 1;
        const baixa = async (nomFull, url) => {
            try { const r = await fetch(url); const t = await r.text(); return parsearCSV(t); } catch (e) { return null; }
            finally { fets++; if (progres) progres(fets, total); }
        };
        const cua = tabs.map(t => ({ t, url: `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(t)}` }));
        for (let i = 0; i < cua.length; i += 4) {
            const lot = await Promise.all(cua.slice(i, i + 4).map(x => baixa(x.t, x.url).then(f => { res[x.t] = f; })));
        }
        const glob = await baixa('globals', `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent('JUGADORS (GLOBALS)')}`);
        const temps = tabs.map(t => W.parsejarTemporada(res[t], t)).filter(Boolean);
        const actualOk = temps.length && temps[temps.length - 1].tab === tabs[tabs.length - 1];
        if (!actualOk) throw new Error('No s\'ha pogut llegir la temporada actual');
        cacheFull = { temps, globals: W.parsejarGlobals(glob) };
        return cacheFull;
    }

    async function carregarSupa() {
        const sb = clienteSupabase;
        const llegeix = async (taula, f) => { try { const q = sb.from(taula).select('*'); const r = await (f ? f(q) : q); return r.data || []; } catch (e) { return []; } };
        const [quinieles, reals, classificacio, vots, entrenos] = await Promise.all([
            llegeix('quinieles'), llegeix('resultados_reales'),
            llegeix('classificacio_quiniela', q => q.order('puntos_totales', { ascending: false }).order('plens', { ascending: false }).order('encerts_p10', { ascending: false })),
            llegeix('vots_mvp'), llegeix('punts_entreno')
        ]);
        // Si els punts s'han reiniciat aquest any, el Wrapped compta el que hi havia abans
        const arxiu = await llegirArxiu();
        const q = arxiu.filter(f => f.tipus === 'quiniela').map(f => ({ id_jugador: f.clau, puntos_totales: f.punts, plens: f.plens, encerts_p10: f.encerts_p10 }))
            .sort((a, b) => b.puntos_totales - a.puntos_totales || b.plens - a.plens || b.encerts_p10 - a.encerts_p10);
        const e = arxiu.filter(f => f.tipus === 'entreno').map(f => ({ nom_jugador: f.clau, puntos_totales: f.punts }));
        return { quinieles, reals, classificacio: q.length ? q : classificacio, vots, entrenos: e.length ? e : entrenos };
    }

    function nomPerCorreu(c) { return (typeof dadesPerfilsMapejades !== 'undefined' && dadesPerfilsMapejades[String(c).trim().toLowerCase()]) || String(c).split('@')[0]; }

    W.construir = async function (nom, correu, progres) {
        const [full, supa] = await Promise.all([carregarFull(progres).catch(() => null), carregarSupa()]);
        const any = (CONFIG.WRAPPED && CONFIG.WRAPPED.ANY) || new Date().getFullYear();
        const stats = { nom, correu, any };
        stats.esport = full ? W.calcularEsport(full.temps, full.globals, nom, iguals, CONFIG.WRAPPED && CONFIG.WRAPPED.INICI) : null;
        stats.quiniela = W.calcularQuiniela({ email: correu, quinieles: supa.quinieles, reals: supa.reals, classificacio: supa.classificacio });
        stats.vestidor = W.calcularVestidor({ nom, email: correu, iguals, vots: supa.vots, entrenos: supa.entrenos, multes: (typeof multesCache !== 'undefined' ? multesCache : []) });
        stats.arquetip = W.arquetip(stats);
        stats.nomBessó = stats.quiniela && stats.quiniela.bessó ? nomPerCorreu(stats.quiniela.bessó.email) : null;
        // Nom del partit de la quiniela més sorprenent
        if (stats.quiniela && stats.quiniela.contraCorrent && typeof nomPartit === 'function') stats.quiniela.contraCorrent.nom = nomPartit(stats.quiniela.contraCorrent.jornada, stats.quiniela.contraCorrent.partit);
        return stats;
    };

    /* ---------- Frases i petits ajudants de text ---------- */
    const pl = (n, s, p) => n === 1 ? s : p;
    const ordinal = (n) => n + (['r', 'n', 'r', 't'][n - 1] || 'è');
    const tempEtiqueta = (t) => t ? String(t).replace(/^T\s*/, '').replace('-', '/') : '';
    const mcurt = (n) => (typeof nomCurt === 'function' ? nomCurt(titol(n)) : titol(n));
    const rival = (r) => esc(titol(r));
    const xip = (t, color) => `<span class="w-xip"${color ? ` style="--xc:${color}"` : ''}>${t}</span>`;
    const numHTML = (n, extra) => `<span class="w-num" data-to="${n}">${n}</span>${extra || ''}`;
    const fila = (et, val) => `<div class="w-fila"><span>${et}</span><b>${val}</b></div>`;

    function diapositives(s) {
        const D = [];
        const e = s.esport, q = s.quiniela, v = s.vestidor;
        const nom1 = esc(typeof nomCurt === 'function' ? nomCurt(s.nom).split(' ')[0] : s.nom.split(' ')[0]);

        // 0. Portada
        D.push({ tema: 'blau', clau: 'portada', html:
            `<div class="w-eyebrow w-in" style="--d:0">CF Sant Julià · Wrapped</div>
             <div class="w-avatar w-in" style="--d:1">${typeof getAvatar === 'function' ? getAvatar(s.nom, 112) : ''}</div>
             <div class="w-super w-in" style="--d:2">${esc(s.any)}</div>
             <div class="w-titol w-in" style="--d:3">${nom1}, aquest és el teu any</div>
             <p class="w-text w-in" style="--d:4">${e && e.equip.partits ? `${e.equip.partits} partits, ${e.equip.gf} gols de l'equip i molta història darrere. Toca per començar.` : 'Les teves dades de la temporada. Toca per començar.'}</p>` });

        if (e && e.equip.partits) {
            const eq = e.equip;
            const casa = `${eq.casa.v}V ${eq.casa.e}E ${eq.casa.d}D`, fora = `${eq.fora.v}V ${eq.fora.e}E ${eq.fora.d}D`;
            D.push({ tema: 'vermell', clau: 'equip', html:
                `<div class="w-eyebrow w-in" style="--d:0">El ${esc(s.any)} del Sant Julià</div>
                 <div class="w-gran w-in" style="--d:1">${numHTML(eq.partits)}</div>
                 <div class="w-titol w-in" style="--d:2">partits oficials${eq.copa ? ' (lliga i copa)' : ''}</div>
                 <div class="w-resultat w-in" style="--d:3"><div class="w-v"><b>${numHTML(eq.v)}</b><span>victòries</span></div><div class="w-e"><b>${numHTML(eq.e)}</b><span>empats</span></div><div class="w-d"><b>${numHTML(eq.d)}</b><span>derrotes</span></div></div>
                 <div class="w-fets w-in" style="--d:4">
                    ${fila('Gols a favor / en contra', `${eq.gf} / ${eq.gc}`)}
                    ${fila('A casa', casa)}${fila('Fora', fora)}
                    ${eq.porteriesZero ? fila('Porteries a zero', eq.porteriesZero) : ''}
                    ${eq.millorVictoria ? fila('Millor resultat', `${eq.millorVictoria.gf}-${eq.millorVictoria.gc} a ${rival(eq.millorVictoria.rival)}`) : ''}
                    ${eq.partitBoig && eq.partitBoig.gf + eq.partitBoig.gc >= 6 ? fila('El més boig', `${eq.partitBoig.gf}-${eq.partitBoig.gc} vs ${rival(eq.partitBoig.rival)}`) : ''}
                 </div>` });
        }

        if (e && e.equip.partits >= 5) {
            const eq = e.equip, calent = eq.partitCalent && eq.partitCalent.tg.length + eq.partitCalent.tv.length >= 4 ? eq.partitCalent : null;
            D.push({ tema: 'vermell', clau: 'equip2', html:
                `<div class="w-eyebrow w-in" style="--d:0">Dades que no sortien a l'acta</div>
                 <div class="w-titol w-in" style="--d:1">Un ${esc(s.any)} de muntanya russa</div>
                 <div class="w-fets w-in" style="--d:2">
                    ${fila('Punts a casa / fora', `${eq.puntsCasa} / ${eq.puntsFora}`)}
                    ${eq.ratxaSenseDerrota >= 3 ? fila('Millor ratxa sense perdre', `${eq.ratxaSenseDerrota} partits`) : ''}
                    ${eq.ratxaVictories >= 2 ? fila('Més victòries seguides', eq.ratxaVictories) : ''}
                    ${eq.ratxaDerrotes >= 3 ? fila('Pitjor ratxa', `${eq.ratxaDerrotes} derrotes seguides`) : ''}
                    ${eq.sensGol ? fila('Partits sense marcar', eq.sensGol) : ''}
                    ${calent ? fila('El partit més calent', `${calent.tg.length + calent.tv.length} targetes a ${rival(calent.rival)}`) : ''}
                 </div>
                 <p class="w-text w-in" style="--d:3">${eq.puntsCasa > eq.puntsFora ? 'El camp de casa pesa: fora ens costa més sumar.' : eq.puntsCasa < eq.puntsFora ? 'Més feliços a domicili: fora de casa hem sumat més punts.' : 'A casa i fora, exactament els mateixos punts. Equilibri total.'}</p>` });
        }

        // Presència
        if (e && e.presencia.actual && e.presencia.actual.jugats > 0 && e.presencia.actual.trobat) {
            const a = e.presencia.actual, b = e.presencia.anterior;
            const pct = Math.round(100 * a.pj / a.jugats);
            const frase = a.pj === 0 ? "Encara t'esperem al camp." : pct >= 85 ? 'Fix indiscutible. Sense tu no és el mateix.' : pct >= 55 ? "Peça habitual de l'onze." : pct >= 25 ? 'Estàs a la rotació: el míster compta amb tu.' : 'Cada minut compta. Els teus moments arribaran.';
            D.push({ tema: 'verd', clau: 'presencia', html:
                `<div class="w-eyebrow w-in" style="--d:0">Presència</div>
                 <div class="w-titol w-in" style="--d:1">Aquesta temporada has jugat</div>
                 <div class="w-gran w-in" style="--d:2">${numHTML(a.pj)}<small> / ${a.jugats}</small></div>
                 <div class="w-barra w-in" style="--d:3"><i style="--p:${pct}%"></i></div>
                 <p class="w-text w-in" style="--d:4">${esc(frase)}</p>
                 ${b && b.trobat ? `<div class="w-fets w-in" style="--d:5">${fila('Temporada ' + esc(tempEtiqueta(b.tab)), `${b.pj} de ${b.jugats} partits`)}</div>` : ''}` });
        }

        // Gols de l'any
        if (e && e.equip.partits) {
            const g = e.any;
            let cos;
            if (g.gols > 0) {
                cos = `<div class="w-gran w-in" style="--d:1">${numHTML(g.gols)}</div>
                       <div class="w-titol w-in" style="--d:2">${pl(g.gols, 'gol', 'gols')} el ${esc(s.any)}</div>
                       <div class="w-fets w-in" style="--d:3">
                          ${fila('Has marcat en', `${g.partitsAmbGol} ${pl(g.partitsAmbGol, 'partit', 'partits')}`)}
                          ${g.ambGolRec.v + g.ambGolRec.e + g.ambGolRec.d ? fila("Quan marques, l'equip", `${g.ambGolRec.v}V ${g.ambGolRec.e}E ${g.ambGolRec.d}D`) : ''}
                          ${g.posGols ? fila('Rànquing golejadors', g.posGols === 1 ? `<span class="w-or">${g.empatGols ? 'Líder (empatat)' : 'Líder'}</span>` : ordinal(g.posGols)) : ''}
                          ${g.millorPartit && g.millorPartit.gols >= 2 ? fila('Millor tarda', `${g.millorPartit.gols} gols a ${rival(g.millorPartit.rival)}`) : ''}
                          ${e.equip.golejador && g.posGols !== 1 ? fila('Pichichi del Sant Julià', `${esc(mcurt(e.equip.golejador.nom))} (${e.equip.golejador.n})`) : ''}
                       </div>`;
            } else {
                cos = `<div class="w-gran w-in" style="--d:1">0</div>
                       <div class="w-titol w-in" style="--d:2">gols el ${esc(s.any)}</div>
                       <p class="w-text w-in" style="--d:3">${e.equip.golejador ? `El pichichi del Sant Julià és ${esc(mcurt(e.equip.golejador.nom))} amb ${e.equip.golejador.n} ${pl(e.equip.golejador.n, 'gol', 'gols')}. ` : ''}Algú ha de fer la feina que no es veu a l'estadística. El gol arribarà.</p>`;
            }
            D.push({ tema: 'or', clau: 'gols', html: `<div class="w-eyebrow w-in" style="--d:0">Els teus gols</div>${cos}` });

            // Targetes
            const tg = g.groga, tv = g.vermella;
            D.push({ tema: 'vermell', clau: 'targetes', html:
                `<div class="w-eyebrow w-in" style="--d:0">Disciplina</div>
                 ${tg + tv > 0 ? `
                 <div class="w-targetes w-in" style="--d:1"><div class="w-tg groga">${numHTML(tg)}<span>grogues</span></div><div class="w-tg vermella">${numHTML(tv)}<span>${pl(tv, 'vermella', 'vermelles')}</span></div></div>
                 <p class="w-text w-in" style="--d:2">${g.posTarg === 1 ? (g.empatTarg ? "Empatat al capdavant dels més tarjats de l'any. L'àrbitre ja et saluda pel nom." : "Ets el jugador més tarjat de l'any. L'àrbitre ja et saluda pel nom.") : g.posTarg && g.posTarg <= 3 ? `Estàs al podi dels més tarjats (${ordinal(g.posTarg)}).` : "Cada targeta, una història. Tranquil, ni de lluny ets el pitjor."}</p>
                 ${e.equip.mesTarjat ? `<div class="w-fets w-in" style="--d:3">${fila('Més tarjat del Sant Julià', `${esc(mcurt(e.equip.mesTarjat.nom))} (${e.equip.mesTarjat.n})`)}</div>` : ''}`
                 : `<div class="w-gran w-in" style="--d:1">0</div>
                 <div class="w-titol w-in" style="--d:2">targetes el ${esc(s.any)}</div>
                 <p class="w-text w-in" style="--d:3">Fair play total. Els àrbitres no han tingut feina amb tu.</p>`}` });
        }

        // El club des de la primera temporada
        if (e && e.club && e.club.partits >= 50) {
            const cl = e.club, pct = Math.round(100 * cl.v / cl.partits);
            D.push({ tema: 'lila', clau: 'club', html:
                `<div class="w-eyebrow w-in" style="--d:0">El club en xifres · des de ${esc(tempEtiqueta(cl.des))}</div>
                 <div class="w-gran w-in" style="--d:1">${numHTML(cl.partits)}</div>
                 <div class="w-titol w-in" style="--d:2">partits en ${cl.temporades} temporades</div>
                 <div class="w-fets w-in" style="--d:3">
                    ${fila('Victòries · empats · derrotes', `${cl.v} · ${cl.e} · ${cl.d}`)}
                    ${fila('Gols a favor', cl.gf)}
                    ${fila('Jugadors que han passat pel primer equip', cl.jugadors)}
                    ${cl.golejador ? fila('Màxim golejador de la història', `${esc(mcurt(cl.golejador.nom))} (${cl.golejador.g})`) : ''}
                    ${cl.mesPartits ? fila('Més partits', `${esc(mcurt(cl.mesPartits.nom))} (${cl.mesPartits.pj})`) : ''}
                    ${cl.millorTemporada ? fila('Millor temporada', `${esc(tempEtiqueta(cl.millorTemporada.tab))} (${cl.millorTemporada.v}V de ${cl.millorTemporada.jugats})`) : ''}
                 </div>` });
        }

        // Història: carrera
        const c = e && e.carrera;
        if (c && (c.pj > 0 || c.g > 0)) {
            const maxPJ = Math.max(1, ...c.temporades.map(t => t.pj));
            const barres = c.temporades.map(t => `<div class="w-b" title="${esc(tempEtiqueta(t.tab))}: ${t.pj} partits, ${t.g} gols"><i style="--h:${Math.max(4, Math.round(100 * t.pj / maxPJ))}%"></i><span>${esc(tempEtiqueta(t.tab).slice(0, 2))}</span></div>`).join('');
            D.push({ tema: 'lila', clau: 'carrera', html:
                `<div class="w-eyebrow w-in" style="--d:0">La teva història al club</div>
                 <div class="w-titol w-in" style="--d:1">${c.temporades.length > 1 ? `${c.temporades.length} temporades` : 'Una temporada'} de blau${c.primera ? ` · des de ${esc(tempEtiqueta(c.primera))}` : ''}</div>
                 <div class="w-gran w-in" style="--d:2">${numHTML(c.pj)}<small> partits</small></div>
                 <div class="w-barres w-in" style="--d:3">${barres}</div>
                 <div class="w-xips w-in" style="--d:4">${xip(`${c.g} ${pl(c.g, 'gol', 'gols')}`, 'var(--gold)')}${c.tg ? xip(`${c.tg} grogues`, 'var(--gold)') : ''}${c.tv ? xip(`${c.tv} ${pl(c.tv, 'vermella', 'vermelles')}`, 'var(--danger-light)') : ''}</div>
                 ${c.posPJ && c.posPJ <= 10 ? `<p class="w-text w-in" style="--d:5">Ets el ${ordinal(c.posPJ)} jugador amb més partits de la història del primer equip.</p>` : c.golCada ? `<p class="w-text w-in" style="--d:5">De mitjana, un gol cada ${String(c.golCada).replace('.', ',')} partits.</p>` : ''}` });

            // Moments de la carrera
            const peces = [];
            if (c.millorPartit && c.millorPartit.gols >= 2) peces.push(fila('Millor partit', `${c.millorPartit.gols} gols a ${rival(c.millorPartit.rival)} (${esc(tempEtiqueta(c.millorPartit.tab))})`));
            if (c.hatTricks) peces.push(fila('Hat-tricks', c.hatTricks));
            if (c.doblets) peces.push(fila('Doblets', c.doblets));
            if (c.millorTemporada && c.millorTemporada.g >= 2) peces.push(fila('Temporada més golejadora', `${esc(tempEtiqueta(c.millorTemporada.tab))} · ${c.millorTemporada.g} gols`));
            if (c.rivalPreferit) peces.push(fila('Rival preferit', `${rival(c.rivalPreferit.rival)} (${c.rivalPreferit.gols} gols)`));
            if (c.dupla) peces.push(fila('Dupla de gol', `${esc(mcurt(c.dupla.nom))} (${c.dupla.vegades} ${pl(c.dupla.vegades, 'tarda', 'tardes')})`));
            if (c.posG && c.posG <= 10) peces.push(fila('Rànquing històric de gols', ordinal(c.posG)));
            if (c.posTG && c.posTG <= 5) peces.push(fila('Rànquing històric de grogues', ordinal(c.posTG)));
            if (c.talisma && c.talisma.quanMarca !== null) peces.push(fila('Quan marques, guanyem', `${c.talisma.quanMarca}%`));
            if (peces.length >= 2) {
                D.push({ tema: 'or', clau: 'moments', html:
                    `<div class="w-eyebrow w-in" style="--d:0">Curiositats de tota la vida</div>
                     <div class="w-titol w-in" style="--d:1">El que diuen els números</div>
                     <div class="w-fets w-in" style="--d:2">${peces.slice(0, 6).join('')}</div>
                     ${c.talisma && c.talisma.quanMarca !== null && c.talisma.mitjana !== null ? `<p class="w-text w-in" style="--d:3">${c.talisma.quanMarca > c.talisma.mitjana ? `La mitjana de victòries de l'equip és ${c.talisma.mitjana}%: amb els teus gols, puja. Ets el talismà.` : `Sigui amb gol o sense, l'equip et necessita.`}</p>` : ''}` });
            }
        }

        // Quiniela
        if (q) {
            D.push({ tema: 'blau', clau: 'quiniela', html:
                `<div class="w-eyebrow w-in" style="--d:0">Quiniela</div>
                 <div class="w-gran w-in" style="--d:1">${numHTML(q.punts)}<small> punts</small></div>
                 <div class="w-titol w-in" style="--d:2">${q.pos ? (q.lider ? 'Lideres la classificació' : `${ordinal(q.pos)} de ${q.participants}`) : `${q.jornades} jornades jugades`}</div>
                 <div class="w-fets w-in" style="--d:3">
                    ${q.encert !== null ? fila('Encert global', `${q.encert}%`) : ''}
                    ${q.ples ? fila('Plens (tot encertat)', q.ples) : ''}
                    ${q.p10 ? fila('Resultats exactes', q.p10) : ''}
                    ${q.millor ? fila('Millor jornada', `J${q.millor.jornada} · ${q.millor.pts} pts`) : ''}
                    ${fila('Jornades jugades', q.jornades)}
                 </div>` });
            const cur = [];
            if (q.contraCorrent) cur.push(`<div class="w-targeta w-in" style="--d:2"><small>La teva clavada contra corrent</small><b>${esc(q.contraCorrent.nom || 'Partit ' + q.contraCorrent.partit)}</b><span>Només el ${q.contraCorrent.pct}% ho va encertar. Tu, sí.</span></div>`);
            if (s.nomBessó) cur.push(`<div class="w-targeta w-in" style="--d:3"><small>El teu bessó de quiniela</small><b>${esc(s.nomBessó)}</b><span>Coincidiu en el ${q.bessó.pct}% dels pronòstics.</span></div>`);
            if (q.signe) cur.push(`<div class="w-targeta w-in" style="--d:4"><small>El teu pronòstic favorit</small><b>${esc(q.signe.v)}</b><span>El poses el ${q.signe.pct}% de les vegades.</span></div>`);
            if (cur.length) D.push({ tema: 'blau', clau: 'quiniela2', html: `<div class="w-eyebrow w-in" style="--d:0">Quiniela · curiositats</div><div class="w-titol w-in" style="--d:1">Com pensa el teu cap</div>${cur.join('')}${q.contraCorrentN > 1 ? `<p class="w-text w-in" style="--d:5">Has clavat ${q.contraCorrentN} partits que la majoria va fallar.</p>` : ''}` });
        }

        // Vestidor: MVP, entrenos, multes
        const tiles = [];
        if (v) {
            if (v.mvp.hiHaVots) tiles.push(`<div class="w-tile" style="--xc:var(--gold)"><b>${numHTML(v.mvp.trofeus)}</b><span>${pl(v.mvp.trofeus, 'MVP', 'MVPs')}</span><small>${v.mvp.rebuts} ${pl(v.mvp.rebuts, 'vot rebut', 'vots rebuts')}</small></div>`);
            if (v.entrenos) tiles.push(`<div class="w-tile" style="--xc:var(--info)"><b>${numHTML(v.entrenos.punts)}</b><span>punts d'entreno</span><small>${ordinal(v.entrenos.pos)} de ${v.entrenos.total}</small></div>`);
            tiles.push(`<div class="w-tile" style="--xc:var(--danger-light)"><b>${numHTML(Math.round(v.multes.total))}<em>€</em></b><span>en multes</span><small>${v.multes.n ? `${v.multes.n} ${pl(v.multes.n, 'multa', 'multes')}` : 'Net com una patena'}</small></div>`);
        }
        if (tiles.length) {
            D.push({ tema: 'verd', clau: 'vestidor', html:
                `<div class="w-eyebrow w-in" style="--d:0">Vida de vestidor</div>
                 <div class="w-titol w-in" style="--d:1">Fora del camp també compta</div>
                 <div class="w-tiles w-in" style="--d:2">${tiles.join('')}</div>
                 ${v.multes.gran ? `<p class="w-text w-in" style="--d:3">La teva multa més cara: «${esc(v.multes.gran.motiu)}» (${v.multes.gran.import.toFixed(0)} €). La caixa del club ho agraeix.</p>` : ''}` });
        }

        // Arquetip
        const A = W.ARQUETIPS[s.arquetip.id];
        D.push({ tema: 'or', clau: 'arquetip', html:
            `<div class="w-eyebrow w-in" style="--d:0">El teu ${esc(s.any)} en una frase</div>
             <div class="w-super w-sm w-in" style="--d:1">${esc(A.nom)}</div>
             <p class="w-text w-in" style="--d:2">${esc(A.text)}</p>
             <div class="w-xips w-in" style="--d:3">${xip(esc(s.arquetip.motiu))}${(s.arquetip.altres || []).map(m => xip(esc(m))).join('')}</div>` });

        // Resum final
        D.push({ tema: 'blau', clau: 'resum', final: true, html: resumHTML(s) });
        return D;
    }

    W.tiles = function (s) {
        const e = s.esport, q = s.quiniela, v = s.vestidor, t = [];
        if (e && e.presencia.actual && e.presencia.actual.jugats) t.push({ et: 'Partits ' + tempEtiqueta(e.presencia.actual.tab), val: `${e.presencia.actual.pj}/${e.presencia.actual.jugats}` });
        if (e && e.equip.partits) t.push({ et: `Gols ${s.any}`, val: String(e.any.gols) });
        if (e && e.equip.partits) t.push({ et: 'Targetes', val: String(e.any.groga + e.any.vermella) });
        if (e && e.carrera && e.carrera.pj) t.push({ et: 'Partits al club', val: String(e.carrera.pj) });
        if (q) t.push({ et: 'Quiniela', val: `${q.punts} pts` });
        if (q && q.encert !== null) t.push({ et: 'Encert', val: `${q.encert}%` });
        if (v && v.mvp.hiHaVots) t.push({ et: 'MVPs', val: String(v.mvp.trofeus) });
        if (v && v.entrenos) t.push({ et: 'Entrenos', val: `${v.entrenos.punts} pts` });
        if (v && v.multes.total > 0) t.push({ et: 'Multes', val: `${Math.round(v.multes.total)} €` });
        return t.slice(0, 8);
    };

    function resumHTML(s) {
        const A = W.ARQUETIPS[s.arquetip.id];
        const tl = W.tiles(s);
        return `<div class="w-resum" id="w-resum-carta">
                    <div class="w-resum-cap"><div class="w-avatar-s">${typeof getAvatar === 'function' ? getAvatar(s.nom, 64) : ''}</div><div><div class="w-resum-nom">${esc(s.nom)}</div><div class="w-resum-arq">${esc(A.nom)}</div></div><div class="w-resum-any">${esc(s.any)}</div></div>
                    <div class="w-resum-graella">${tl.map(x => `<div><span>${esc(x.et)}</span><b>${esc(x.val)}</b></div>`).join('')}</div>
                    <div class="w-resum-peu">CF Sant Julià · Vestidor</div>
                </div>
                <div class="w-accions">
                    <button class="w-btn w-btn-or" data-w="comparteix">Comparteix</button>
                    <button class="w-btn" data-w="descarrega">Descarrega la imatge</button>
                    <button class="w-btn w-btn-fosc" data-w="repeteix">Torna a veure</button>
                </div>`;
    }

    /* ---------- Imatge per compartir (canvas 1080 x 1920) ---------- */
    function fotoSrc(nom) {
        const jug = typeof jugadorPerNom === 'function' ? jugadorPerNom(nom) : null;
        const der = (t) => String(t).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '_') + '.jpg';
        return 'fotos/' + encodeURIComponent((jug && jug.foto) ? jug.foto : der(jug ? jug.nom : nom));
    }
    function carregaImatge(src) {
        return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    }
    function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

    W.dibuixarImatge = async function (s) {
        try { await Promise.all([document.fonts.load('700 120px Oswald'), document.fonts.load('600 40px Inter'), document.fonts.load('500 30px Inter')]); } catch (e) {}
        const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
        const g = c.getContext('2d');
        const gr = g.createLinearGradient(0, 0, 0, 1920);
        gr.addColorStop(0, '#0d3472'); gr.addColorStop(0.55, '#08162f'); gr.addColorStop(1, '#060c18');
        g.fillStyle = gr; g.fillRect(0, 0, 1080, 1920);
        const glow = g.createRadialGradient(900, 220, 20, 900, 220, 700);
        glow.addColorStop(0, 'rgba(244,180,0,0.28)'); glow.addColorStop(1, 'rgba(244,180,0,0)');
        g.fillStyle = glow; g.fillRect(0, 0, 1080, 1920);
        // franges del club
        g.fillStyle = '#d7263d'; g.fillRect(0, 0, 1080, 14);
        g.fillStyle = '#f4b400'; g.fillRect(0, 14, 1080, 6);

        g.textBaseline = 'alphabetic';
        g.fillStyle = '#f4b400'; g.font = '600 34px Inter, sans-serif';
        if ('letterSpacing' in g) g.letterSpacing = '6px';
        g.fillText('CF SANT JULIÀ · WRAPPED', 80, 130);
        if ('letterSpacing' in g) g.letterSpacing = '0px';
        g.fillStyle = '#ffffff'; g.font = '700 300px Oswald, Impact, sans-serif';
        g.fillText(String(s.any), 70, 420);

        // avatar
        const cx = 190, cy = 640, r = 110;
        const foto = await carregaImatge(fotoSrc(s.nom));
        g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.closePath(); g.clip();
        if (foto) { g.drawImage(foto, cx - r, cy - r, r * 2, r * 2); }
        else {
            g.fillStyle = '#2563eb'; g.fillRect(cx - r, cy - r, r * 2, r * 2);
            g.fillStyle = '#fff'; g.font = '700 96px Oswald, sans-serif'; g.textAlign = 'center';
            g.fillText(s.nom.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(), cx, cy + 34); g.textAlign = 'left';
        }
        g.restore();
        g.lineWidth = 8; g.strokeStyle = '#f4b400'; g.beginPath(); g.arc(cx, cy, r + 4, 0, Math.PI * 2); g.stroke();

        g.fillStyle = '#fff'; g.font = '700 74px Oswald, sans-serif';
        let nm = s.nom; while (g.measureText(nm).width > 640 && nm.length > 4) nm = nm.slice(0, -1);
        g.fillText(nm, 340, 625);
        g.fillStyle = '#f4b400'; g.font = '600 42px Inter, sans-serif';
        g.fillText(W.ARQUETIPS[s.arquetip.id].nom, 340, 690);

        // targetes d'estadístiques
        const tl = W.tiles(s);
        const cols = 2, tw = 440, th = 215, gap = 32, x0 = 80, y0 = 810;
        tl.forEach((t, i) => {
            const x = x0 + (i % cols) * (tw + gap), y = y0 + Math.floor(i / cols) * (th + gap);
            g.fillStyle = 'rgba(255,255,255,0.07)'; rr(g, x, y, tw, th, 28); g.fill();
            g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 2; rr(g, x, y, tw, th, 28); g.stroke();
            g.fillStyle = '#9fb3d1'; g.font = '600 30px Inter, sans-serif'; g.fillText(t.et.toUpperCase(), x + 34, y + 70);
            g.fillStyle = '#ffffff'; g.font = '700 104px Oswald, sans-serif';
            let fs = 104; while (g.measureText(t.val).width > tw - 68 && fs > 50) { fs -= 6; g.font = `700 ${fs}px Oswald, sans-serif`; }
            g.fillText(t.val, x + 34, y + 165);
        });
        g.fillStyle = '#8fa1bd'; g.font = '500 32px Inter, sans-serif'; g.textAlign = 'center';
        g.fillText('Vestidor Digital · CF Sant Julià', 540, 1830);
        g.textAlign = 'left';
        return c;
    };

    async function compartir(descarregarNomes) {
        const s = estat.stats;
        try {
            const c = await W.dibuixarImatge(s);
            const blob = await new Promise(r => c.toBlob(r, 'image/png'));
            if (!blob) throw new Error('sense imatge');
            const fitxer = new File([blob], `wrapped-${s.any}-${norm(s.nom).toLowerCase().replace(/\s+/g, '-')}.png`, { type: 'image/png' });
            if (!descarregarNomes && navigator.canShare && navigator.canShare({ files: [fitxer] })) {
                try { await navigator.share({ files: [fitxer], title: `El meu Wrapped ${s.any}`, text: `El meu ${s.any} amb el CF Sant Julià` }); return; }
                catch (e) { if (e && e.name === 'AbortError') return; }
            }
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fitxer.name;
            document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
            if (typeof avis === 'function') avis('Imatge descarregada ✅');
        } catch (e) { if (typeof avis === 'function') avis("No s'ha pogut crear la imatge", 'error'); }
    }

    /* ---------- Reproductor de històries ---------- */
    const DURADA = 9000;   // temps per diapositiva (es pot pausar amb el botó)
    function el(id) { return document.getElementById(id); }

    function crearOverlay() {
        let o = el('wrapped');
        if (o) return o;
        o = document.createElement('div');
        o.id = 'wrapped'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'El teu Wrapped');
        o.innerHTML = `<div class="w-marc"><div class="w-progres" id="w-progres"></div>
            <button class="w-pausa-btn" id="w-pausa-btn" aria-label="Pausa" aria-pressed="false"></button>
            <button class="w-tanca" id="w-tanca" aria-label="Tanca">✕</button>
            <div class="w-escena" id="w-escena"></div>
            <button class="w-zona w-zona-ant" id="w-ant" aria-label="Anterior"></button>
            <button class="w-zona w-zona-seg" id="w-seg" aria-label="Següent"></button></div>`;
        document.body.appendChild(o);
        el('w-tanca').addEventListener('click', tancarWrapped);
        el('w-pausa-btn').addEventListener('click', (e) => { e.stopPropagation(); alternaAutoplay(); });
        // Una pulsació llarga només pausa (com a les històries); un toc curt navega
        const curt = () => Date.now() - tPremut < 300;
        el('w-ant').addEventListener('click', () => { if (curt()) anar(estat.index - 1); });
        el('w-seg').addEventListener('click', () => { if (curt()) anar(estat.index + 1); });
        const marc = o.querySelector('.w-marc');
        marc.addEventListener('pointerdown', (e) => { tPremut = Date.now(); if (e.target.closest('.w-accions,.w-tanca')) return; pausa(true); });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => marc.addEventListener(ev, () => pausa(false)));
        let x0 = null;
        marc.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
        marc.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 60) { suprimirClick = true; setTimeout(() => { suprimirClick = false; }, 350); anar(estat.index + (dx < 0 ? 1 : -1)); } }, { passive: true });
        o.addEventListener('click', (e) => { if (suprimirClick) { e.stopPropagation(); e.preventDefault(); } }, true);
        o.addEventListener('click', (e) => {
            const b = e.target.closest('[data-w]'); if (!b) return;
            const a = b.dataset.w;
            if (a === 'comparteix') compartir(false); else if (a === 'descarrega') compartir(true); else if (a === 'repeteix') anar(0);
        });
        return o;
    }
    let suprimirClick = false, tPremut = 0;

    function pausa(on) {
        const o = el('wrapped'); if (!o) return;
        o.classList.toggle('w-pausa', !!on);
        if (!estat) return;
        if (on) { estat.restant = Math.max(0, estat.fi - Date.now()); clearTimeout(timer); }
        else if (!reduit() && estat.autoplay && !estat.diapositives[estat.index].final) { engegaTimer(estat.restant || DURADA); }
    }
    function engegaTimer(ms) {
        clearTimeout(timer);
        estat.fi = Date.now() + ms;
        timer = setTimeout(() => anar(estat.index + 1), ms);
    }

    const ICONA_PAUSA = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    const ICONA_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>';
    function pintaBotoPausa() {
        const b = el('w-pausa-btn'); if (!b || !estat) return;
        const fi = estat.diapositives && estat.diapositives[estat.index] && estat.diapositives[estat.index].final;
        b.style.display = fi ? 'none' : '';
        b.innerHTML = estat.autoplay ? ICONA_PAUSA : ICONA_PLAY;
        b.setAttribute('aria-label', estat.autoplay ? 'Pausa' : 'Continua');
        b.setAttribute('aria-pressed', estat.autoplay ? 'false' : 'true');
    }
    function alternaAutoplay() {
        if (!estat || !estat.diapositives) return;
        estat.autoplay = !estat.autoplay;
        try { localStorage.setItem('wrapped_autoplay', estat.autoplay ? '1' : '0'); } catch (e) {}
        clearTimeout(timer);
        pintaProgres();
        pintaBotoPausa();
        if (estat.autoplay && !reduit() && !estat.diapositives[estat.index].final) engegaTimer(DURADA);
    }

    function pintaProgres() {
        const n = estat.diapositives.length;
        el('w-progres').innerHTML = estat.diapositives.map((d, i) => `<span class="${i < estat.index ? 'fet' : ''}${i === estat.index ? ' actiu' : ''}"><i></i></span>`).join('');
        const act = el('w-progres').querySelector('.actiu i');
        if (act && !reduit() && estat.autoplay && !estat.diapositives[estat.index].final) { act.style.animationDuration = DURADA + 'ms'; act.classList.add('anim'); }
    }

    function animaNums(escena) {
        escena.querySelectorAll('.w-num').forEach((n) => {
            const fi = parseFloat(n.dataset.to); if (isNaN(fi)) return;
            if (reduit() || fi === 0) { n.textContent = String(fi); return; }
            const t0 = performance.now(), dur = 1100;
            n.textContent = '0';
            (function pas(t) {
                const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
                n.textContent = String(Math.round(fi * e));
                if (p < 1 && n.isConnected) requestAnimationFrame(pas); else n.textContent = String(fi);
            })(t0);
        });
    }

    function anar(i) {
        if (!estat) return;
        if (i < 0) i = 0;
        if (i >= estat.diapositives.length) { i = estat.diapositives.length - 1; if (i === estat.index) return; }
        const abans = estat.index;
        estat.index = i;
        const d = estat.diapositives[i];
        const o = el('wrapped');
        o.dataset.tema = d.tema;
        o.classList.toggle('w-es-final', !!d.final);
        const escena = el('w-escena');
        escena.innerHTML = `<section class="w-slide${d.final ? ' w-final' : ''}" data-clau="${d.clau}">${d.html}</section>`;
        escena.scrollTop = 0;
        pintaProgres();
        pintaBotoPausa();
        animaNums(escena);
        if (d.clau === 'resum' && abans !== i && typeof celebrar === 'function') setTimeout(celebrar, 450);
        if (d.final && !estat.preview) marcarVist();
        if (typeof vibra === 'function') vibra(8);
        clearTimeout(timer);
        if (!reduit() && estat.autoplay && !d.final) engegaTimer(DURADA);
    }

    function tecles(e) {
        if (!estat) return;
        if (e.key === 'Escape') { tancarWrapped(); }
        else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); anar(estat.index + 1); }
        else if (e.key === 'ArrowLeft') { anar(estat.index - 1); }
    }

    function tancarWrapped() {
        clearTimeout(timer);
        const o = el('wrapped');
        if (o) o.classList.remove('obert');
        document.body.classList.remove('w-obert');
        document.removeEventListener('keydown', tecles);
        if (estat && estat.focAnterior && estat.focAnterior.focus) { try { estat.focAnterior.focus(); } catch (e) {} }
        estat = null;
        setTimeout(() => { const x = el('wrapped'); if (x && !estat) x.style.display = 'none'; }, 200);
    }

    async function obrirWrapped(nomOpc, correuOpc) {
        const correu = (correuOpc || (typeof emailUsuario !== 'undefined' ? emailUsuario : '') || '').trim().toLowerCase();
        const nom = nomOpc || (typeof nomUsuariActual !== 'undefined' && nomUsuariActual) || nomPerCorreu(correu);
        if (!nom || !correu) { if (typeof avis === 'function') avis('Falta el teu nom al perfil per crear el Wrapped', 'error'); return; }
        const focAnterior = document.activeElement;
        const o = crearOverlay();
        o.style.display = 'block'; o.dataset.tema = 'blau';
        requestAnimationFrame(() => o.classList.add('obert'));
        document.body.classList.add('w-obert');
        document.addEventListener('keydown', tecles);
        el('w-progres').innerHTML = '';
        el('w-escena').innerHTML = `<section class="w-slide"><div class="w-carrega"><div class="w-roda"></div><div class="w-titol">Preparant el teu ${esc((CONFIG.WRAPPED && CONFIG.WRAPPED.ANY) || '')}…</div><p class="w-text" id="w-carrega-txt">Repassant temporades</p></div></section>`;
        estat = { carregant: true, focAnterior };
        el('w-tanca').focus();
        try {
            const stats = await W.construir(nom, correu, (f, t) => { const x = el('w-carrega-txt'); if (x) x.textContent = `Repassant temporades (${f}/${t})`; });
            if (!estat || !estat.carregant) return;   // l'usuari ha tancat mentre carregava
            const dia = diapositives(stats);
            estat = { diapositives: dia, index: -1, stats, autoplay: !(function () { try { return localStorage.getItem('wrapped_autoplay') === '0'; } catch (e) { return false; } })(), focAnterior, restant: 0, fi: 0, preview: !!(correuOpc && correuOpc.trim().toLowerCase() !== String(typeof emailUsuario !== 'undefined' ? emailUsuario : '').trim().toLowerCase()) };
            anar(0);
        } catch (e) {
            console.error(e);
            if (typeof avis === 'function') avis("No s'ha pogut crear el Wrapped. Torna-ho a provar.", 'error');
            tancarWrapped();
        }
    }

    /* ---------- Entrada a la portada ---------- */
    function clauVist() { return 'wrapped_vist_' + ((CONFIG.WRAPPED && CONFIG.WRAPPED.ANY) || '') + '_' + String(typeof emailUsuario !== 'undefined' ? emailUsuario : '').trim().toLowerCase(); }
    function jaVist() { try { return localStorage.getItem(clauVist()) === '1'; } catch (e) { return false; } }
    function marcarVist() { try { localStorage.setItem(clauVist(), '1'); } catch (e) {} mostrarCardWrapped(); }

    function mostrarCardWrapped() {
        const card = el('card-wrapped');
        if (!card) return;
        const cfg = (typeof CONFIG !== 'undefined') ? CONFIG.WRAPPED : null;
        const ok = cfg && cfg.ACTIU && typeof emailUsuario !== 'undefined' && emailUsuario;
        card.style.display = ok ? 'flex' : 'none';
        const mn = el('drawer-wrapped'); if (mn) mn.style.display = ok ? '' : 'none';
        if (!ok) return;
        const t = el('card-wrapped-any'); if (t) t.textContent = cfg.ANY;
        // Un cop vist, la targeta es queda a la portada per tornar-lo a veure quan es vulgui
        const vist = jaVist();
        const ti = el('card-wrapped-titol'), su = el('card-wrapped-sub');
        if (ti) ti.textContent = vist ? 'Torna a veure el teu Wrapped' : 'El teu Wrapped ja és aquí';
        if (su) su.textContent = vist ? 'Les teves dades de l\'any, quan vulguis. Comparteix-lo!' : 'Descobreix el teu any en dades i curiositats.';
    }

    global.obrirWrapped = obrirWrapped;
    global.tancarWrapped = tancarWrapped;
    global.mostrarCardWrapped = mostrarCardWrapped;
    global.Wrapped = W;
})(typeof window !== 'undefined' ? window : globalThis);

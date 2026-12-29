// Vestidor 2.0: navegació de 5 pestanyes i vistes noves damunt de la lògica de dashboard.html
(() => {
const $ = (s, el = document) => el.querySelector(s);
const crea = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PESTANYES = {
    inici: { nom: 'Inici', ico: ico('<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>'), sub: [['inicio', '']] },
    partits: { nom: 'Partits', ico: ico('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'), sub: [['partits', 'Resultats'], ['stats', 'Estadístiques']] },
    joc: { nom: 'Joc', ico: ico('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a4 4 0 0 0 4 4M16 6h4a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6"/>'), sub: [['quiniela', 'Quiniela'], ['mvp', 'MVP'], ['entrenos', 'Entrenos']], peu: 'Quiniela, MVP i entrenos' },
    vestidor: { nom: 'Vestidor', ico: ico('<path d="M8 3l-5 3 2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0z"/>'), sub: [['multas', 'Multes'], ['fisio', 'Fisio'], ['plantilla', 'Plantilla']], peu: 'Multes, fisio i plantilla' },
    jo: { nom: 'Jo', ico: ico('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'), sub: [['jo', '']] }
};
const rutaDe = (tab) => tab === 'gestio' ? ['jo', 'gestio'] : (() => {
    for (const [p, d] of Object.entries(PESTANYES)) if (d.sub.some((s) => s[0] === tab)) return [p, tab];
    return ['inici', 'inicio'];
})();
const ultim = {};   // última secció vista dins de cada pestanya

// --- Seccions noves ---
const contenidor = $('.container');
contenidor.append(crea('<div id="tab-plantilla" class="tab-content"><div id="v2-plantilla"></div></div>'), crea('<div id="tab-jo" class="tab-content"><div id="v2-jo"></div></div>'));
const segment = crea('<div class="v2-segment" role="tablist"></div>');
contenidor.prepend(segment);

const cap = $('header');
cap.append(crea('<div class="v2-marca"><img src="escut.png" alt=""><div><b>CF Sant Julià</b><span>Temporada <span data-temporada></span></span></div></div>'), crea('<div class="v2-titol"></div>'));
$('[data-temporada]', cap.querySelector('.v2-marca')).textContent = CONFIG.TEMPORADA_BARRA;
cap.after(crea('<div class="v2-franja"></div>'));
const franjaCap = cap.nextElementSibling;

const nav = crea('<nav class="v2-nav" aria-label="Seccions"></nav>');
Object.entries(PESTANYES).forEach(([id, d]) => {
    const b = crea(`<button type="button" data-p="${id}">${d.ico}<span>${d.nom}</span></button>`);
    b.onclick = () => anar(ultim[id] || d.sub[0][0]);
    nav.append(b);
});
document.body.append(nav);

// Obre una secció amb les mateixes càrregues que feia el menú antic
const propies = { plantilla: pintarPlantilla, jo: pintarJo };
function anar(tab) {
    const antic = $(`.drawer-item[data-tab="${tab}"]`);
    if (antic) antic.click();
    else { window.cambiarPestaña(tab); if (propies[tab]) propies[tab](); }
}

let desDelNavegador = false;
const original = window.cambiarPestaña;
window.cambiarPestaña = function (tab, boto) {
    original(tab, boto);
    pintarMarc(tab);
    if (!desDelNavegador) {
        const [p, s] = rutaDe(tab);
        const h = '#' + (s === PESTANYES[p].sub[0][0] ? p : p + '/' + s);
        if (location.hash !== h) history[location.hash ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + h);
    }
};
function pintarMarc(tab) {
    const [p, s] = rutaDe(tab), d = PESTANYES[p];
    if (s !== 'gestio') ultim[p] = s;
    nav.querySelectorAll('button').forEach((b) => b.toggleAttribute('aria-current', false));
    $(`button[data-p="${p}"]`, nav).setAttribute('aria-current', 'page');
    segment.innerHTML = '';
    if (s !== 'gestio' && d.sub.length > 1) d.sub.forEach(([id, nom]) => {
        const b = crea(`<button type="button" role="tab" aria-selected="${id === s}">${nom}</button>`);
        b.onclick = () => anar(id);
        segment.append(b);
    });
    document.body.classList.toggle('v2-inici', p === 'inici');
    const senseTitol = p === 'inici' || (p === 'jo' && s !== 'gestio');
    $('.v2-titol', cap).innerHTML = senseTitol ? '' : `<h1>${s === 'gestio' ? 'Gestió' : d.nom}</h1>${d.peu ? `<p>${d.peu}</p>` : ''}`;
    franjaCap.style.display = senseTitol ? 'none' : '';
}
function obrirRuta() {
    const [p, s] = location.hash.slice(1).split('/');
    const d = PESTANYES[p] || PESTANYES.inici;
    const tab = s && (d.sub.some((x) => x[0] === s) || (s === 'gestio' && $('#btn-gestio-admin'))) ? s : d.sub[0][0];
    desDelNavegador = true;
    if (typeof tancarPerfilJugador === 'function') tancarPerfilJugador();
    anar(tab);
    desDelNavegador = false;
}
window.addEventListener('popstate', obrirRuta);

// --- Partits (dades del full) ---
function marcador(p) {
    const m = String(p.resultat || '').match(/^\s*(\d+)\s*-\s*(\d+)/);
    if (!m) return null;
    const a = +m[1], b = +m[2], f = p.esLocal ? a : b, c = p.esLocal ? b : a;
    return { f, c, lletra: f > c ? 'V' : f < c ? 'D' : 'E' };
}
const PARAULA = { V: 'Victòria', E: 'Empat', D: 'Derrota' };
function filaPartit(p, ambDetall) {
    const r = marcador(p), video = ambDetall && resumsPartitsCache[p.jornada];
    return `<div class="v2-fila"><span class="m">${r ? escapaHTML(p.resultat) : '–'}</span>
        <span class="r">${escapaHTML(p.rival)}<small>J${p.jornada} · ${p.esLocal ? 'a casa' : 'fora'}</small></span>
        <span class="v2-res ${r ? 'v2-' + r.lletra : ''}">${r ? PARAULA[r.lletra] : ''}${video ? `<br><button class="v2-enllac" onclick="obrirResumYoutube(${p.jornada})">▶ Veure</button>` : ''}</span>
        ${ambDetall ? golejadorsHTML(p) : ''}</div>`;
}
window.renderitzarPartitsResums = function () {
    const cont = $('#llista-partits');
    if (!cont) return;
    const tots = [...(partitsLligaCache || [])].sort((a, b) => a.jornada - b.jornada);
    if (!tots.length) { cont.innerHTML = estatBuit('No hi ha partits disponibles.'); return; }
    const jugats = tots.filter(marcador).reverse(), pendents = tots.filter((p) => !marcador(p));
    const n = (l) => jugats.filter((p) => marcador(p).lletra === l).length;
    const suma = (k) => jugats.reduce((t, p) => t + marcador(p)[k], 0);
    const seg = pendents[0];
    cont.innerHTML = `<div class="v2-resum">
            <div><b>${n('V') * 3 + n('E')}</b><span>Punts</span></div><div><b>${n('V')}·${n('E')}·${n('D')}</b><span>V · E · D</span></div>
            <div><b>${suma('f')}</b><span>A favor</span></div><div><b>${suma('c')}</b><span>En contra</span></div></div>
        ${seg ? `<div class="v2-seguent"><span>Següent · Jornada ${seg.jornada}</span><b>${escapaHTML(seg.rival)}</b><span>${seg.esLocal ? 'A casa' : 'Fora'}</span></div>` : ''}
        ${jugats.map((p) => filaPartit(p, true)).join('')}
        ${pendents.length > 1 ? `<details class="v2-mes"><summary>Calendari que queda (${pendents.length - 1})</summary>${pendents.slice(1).map((p) => filaPartit(p, false)).join('')}</details>` : ''}`;
};

// --- Portada: crida a la quiniela i últims partits ---
const crida = crea('<div class="v2-crida" style="display:none"><div><b>Et falta la quiniela</b><span></span></div><button type="button">Fer-la</button></div>');
const ultims = crea('<div class="v2-bloc" style="display:none"><div class="v2-bloc-cap"><h2>Últims partits</h2><button type="button" class="v2-enllac">Tots</button></div><div></div></div>');
$('#tab-inicio').prepend($('#card-proxim'), crea('<div class="v2-franja v2-inici-franja"></div>'), crida, ultims);
$('button', crida).onclick = () => anar('quiniela');
$('button', ultims).onclick = () => anar('partits');

async function pintarUltims() {
    await carregarPartitsResums();
    const jugats = (partitsLligaCache || []).filter(marcador).sort((a, b) => b.jornada - a.jornada).slice(0, 2);
    ultims.lastElementChild.innerHTML = jugats.map((p) => filaPartit(p, false)).join('');
    ultims.style.display = jugats.length ? '' : 'none';
}
async function pintarCrida() {
    // Només s'ensenya si la quiniela està oberta i aquest jugador encara no l'ha desada
    const jornada = numeroJornadaGlobal;
    let falta = false;
    if (emailUsuario && !porraBloqueadaActualmente) {
        const { data, error } = await clienteSupabase.from('quinieles').select('jornada').eq('id_jugador', emailUsuario).eq('jornada', jornada).maybeSingle();
        falta = !error && !data;
    }
    $('span', crida).textContent = 'Jornada ' + jornada;
    crida.style.display = falta ? '' : 'none';
    senseDuplicat();
}
// La crida ja diu que falta la quiniela: no cal repetir-ho a «Novetats per a tu»
const novetats = $('#llista-novetats');
function senseDuplicat() {
    const files = [...novetats.children];
    files.forEach((f) => { f.style.display = crida.style.display !== 'none' && f.textContent.includes('no has enviat la quiniela') ? 'none' : ''; });
    $('#card-novetats').classList.toggle('v2-buida', files.length > 0 && files.every((f) => f.style.display === 'none'));
}
new MutationObserver(senseDuplicat).observe(novetats, { childList: true });

// --- Classificacions d'abans del reinici: a la vista a Joc ---
const arxius = [['quiniela', 'tab-quiniela', (f) => dadesPerfilsMapejades[f.clau.trim().toLowerCase()] || f.clau.split('@')[0]],
    ['entreno', 'tab-entrenos', (f) => f.clau]].map(([tipus, tab, nom]) => {
    const bloc = crea('<div class="v2-bloc v2-arxiu" style="display:none"><div class="v2-bloc-cap"><h2>Abans de l\'aturada</h2><button type="button" class="v2-enllac" aria-expanded="false">Veure-la sencera</button></div><div></div></div>');
    $('#' + tab).prepend(bloc);
    return { tipus, bloc, nom };
});
async function pintarArxius() {
    const files = await llegirArxiu();
    arxius.forEach(({ tipus, bloc, nom }) => {
        const llista = files.filter((f) => f.tipus === tipus && f.punts > 0)
            .sort((a, b) => b.punts - a.punts || b.plens - a.plens || b.encerts_p10 - a.encerts_p10);
        if (!llista.length) return;
        const boto = $('button', bloc);
        const pinta = (tot) => {
            bloc.lastElementChild.innerHTML = (tot ? llista : llista.slice(0, 3)).map((f, i) => `<div class="v2-fila"><span class="m">${ordinal(i + 1)}</span><span class="r">${escapaHTML(nom(f))}</span><span class="v2-res">${f.punts} pts</span></div>`).join('');
            boto.textContent = tot ? 'Veure només el podi' : 'Veure-la sencera';
            boto.setAttribute('aria-expanded', tot);
        };
        boto.onclick = () => pinta(boto.getAttribute('aria-expanded') !== 'true');
        boto.style.display = llista.length > 3 ? '' : 'none';
        pinta(false);
        bloc.style.display = '';
    });
}

// --- Plantilla ---
function pintarPlantilla() {
    const cont = $('#v2-plantilla');
    const llista = [...rosterJugadors].sort((a, b) => a.nom.localeCompare(b.nom, 'ca'));
    cont.innerHTML = llista.length ? llista.map((j) => `<button type="button" class="v2-fila" data-nom="${escapaHTML(j.nom)}">${getAvatar(j.nom, 40)}<span class="r">${escapaHTML(j.nom)}</span><span aria-hidden="true">›</span></button>`).join('') : estatBuit('Encara no hi ha la plantilla.');
    cont.querySelectorAll('button').forEach((b) => { b.onclick = () => obrirPerfilJugador(b.dataset.nom); });
}

// --- Jo ---
const nomMeu = () => nomUsuariActual || (emailUsuario || '').split('@')[0];
async function pintarJo() {
    const cont = $('#v2-jo');
    if (!emailUsuario) return;
    const nom = nomMeu(), jug = jugadorPerNom(nom);
    const fitxer = (jug && jug.foto) || clauNom((jug && jug.nom) || nom).replace(/ /g, '_') + '.jpg';
    const stats = await carregarStatsPartitsJugadors().then((l) => l.find((j) => coincideixNom(j.nom, nom))).catch(() => null);
    let mvps = 0;
    Object.entries(window.palmaresMvpCache || {}).forEach(([n, v]) => { if (coincideixNom(n, nom)) mvps += v; });
    const i = rankingQuinielaCache.findIndex((r) => r.id_jugador.trim().toLowerCase() === emailUsuario.trim().toLowerCase());
    const dada = (et, val) => `<div class="dada-rapida"><span class="dada-rapida-et">${et}</span><span class="dada-rapida-val">${val}</span></div>`;
    const fila = (id, text) => `<button type="button" class="v2-fila" id="${id}"><span class="r">${text}</span><span aria-hidden="true">›</span></button>`;
    const wrapped = $('#drawer-wrapped'), teGestio = $('#btn-gestio-admin');
    cont.innerHTML = `<div class="v2-jo-cap"><img class="v2-retall" alt="" src="v2/retalls/${encodeURIComponent(fitxer.replace(/\.\w+$/, '.webp'))}"><h1>${escapaHTML(nomCurt(nom))}</h1></div>
        <div class="v2-graella">${stats ? dada('Partits', stats.pj) + dada('Gols', stats.gols) + dada('MVP', mvps) + dada('Grogues', stats.tg) + dada('Vermelles', stats.tv) : dada('MVP', mvps)}
            ${dada('Quiniela', i >= 0 && rankingQuinielaCache[i].puntos_totales ? `${rankingQuinielaCache[i].puntos_totales} pts` : '–')}</div>
        <div class="v2-menu">${fila('v2-fitxa', 'La meva fitxa')}
        ${wrapped && wrapped.style.display !== 'none' ? fila('v2-wrapped', 'El meu Wrapped ' + CONFIG.WRAPPED.ANY) : ''}
        ${teGestio ? fila('v2-gestio', 'Gestió') : ''}
        ${fila('v2-sortir', 'Tancar sessió')}</div>`;
    const img = $('.v2-retall', cont);
    img.onerror = () => img.remove();
    $('#v2-fitxa', cont).onclick = () => obrirPerfilJugador(nom);
    $('#v2-sortir', cont).onclick = () => tancarSessio();
    if ($('#v2-wrapped', cont)) $('#v2-wrapped', cont).onclick = () => obrirWrapped();
    if ($('#v2-gestio', cont)) $('#v2-gestio', cont).onclick = () => anar('gestio');
}

// --- Arrencada: quan la sessió i les dades bàsiques ja hi són ---
pintarMarc('inicio');
let intents = 0;
const espera = setInterval(() => {
    const llest = emailUsuario && $('#avatar-usuario-header').innerHTML;
    if (!llest && ++intents < 40) return;
    clearInterval(espera);
    if (!emailUsuario) return;
    pintarUltims();
    // Un marge perquè arribin el rol (botó de gestió), la plantilla i la jornada activa
    setTimeout(() => {
        if (location.hash) obrirRuta(); else history.replaceState(null, '', location.pathname + location.search + '#inici');
        pintarCrida();
        pintarArxius();
    }, 1200);
}, 250);
// En tornar a la portada es torna a mirar si falta la quiniela
nav.querySelector('[data-p="inici"]').addEventListener('click', () => { pintarCrida(); });
})();

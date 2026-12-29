// Vestidor 2.0: les pestanyes de sempre, amb el disseny i les vistes noves damunt de la lògica de dashboard.html
(() => {
const $ = (s, el = document) => el.querySelector(s);
const crea = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const TITOLS = { inicio: '', quiniela: 'Quiniela', mvp: 'MVP', entrenos: 'Entrenos', partits: 'Partits', stats: 'Estadístiques', multas: 'Multes', fisio: 'Fisio', gestio: 'Gestió', plantilla: 'Plantilla', jo: '' };
const rutaDe = (tab) => tab === 'inicio' ? 'inici' : tab;

// --- Seccions noves ---
const contenidor = $('.container');
contenidor.append(crea('<div id="tab-plantilla" class="tab-content"><div id="v2-plantilla"></div></div>'), crea('<div id="tab-jo" class="tab-content"><div id="v2-jo"></div></div>'));
const cap = $('header');
cap.append(crea('<div class="v2-marca"><img src="escut.png" alt=""><div><b>CF Sant Julià</b><span>Temporada <span data-temporada></span></span></div></div>'), crea('<div class="v2-titol"></div>'));
$('[data-temporada]', cap.querySelector('.v2-marca')).textContent = CONFIG.TEMPORADA_BARRA;
cap.after(crea('<div class="v2-franja"></div>'));
const franjaCap = cap.nextElementSibling;

// Les dues pantalles noves entren al menú lateral, sense tocar les pestanyes de sempre
const llistaMenu = $('#barra-navegacion-principal');
[['jo', 'El meu perfil'], ['plantilla', 'Plantilla']].forEach(([id, nom]) => {
    const b = crea(`<button type="button" class="drawer-item" data-tab="${id}"><span>${nom}</span></button>`);
    b.onclick = () => { window.cambiarPestaña(id); propies[id](); };
    llistaMenu.append(b);
});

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
        const h = '#' + rutaDe(tab);
        if (location.hash !== h) history[location.hash ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + h);
    }
};
function pintarMarc(tab) {
    document.body.classList.toggle('v2-inici', tab === 'inicio');
    $('.v2-titol', cap).innerHTML = TITOLS[tab] ? `<h1>${TITOLS[tab]}</h1>` : '';
    franjaCap.style.display = tab === 'jo' ? 'none' : '';
}
function obrirRuta() {
    const h = location.hash.slice(1);
    let tab = h === 'inici' || !(h in TITOLS) ? 'inicio' : h;
    if (tab === 'gestio' && !$('#btn-gestio-admin')) tab = 'inicio';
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
$('#tab-inicio').prepend($('#card-proxim'), crida, ultims);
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
document.querySelectorAll('[data-tab="inicio"]').forEach((b) => b.addEventListener('click', () => { pintarCrida(); }));
})();

// Configuració única del Vestidor. Cada setembre només cal canviar TEMPORADA.
const CONFIG = (() => {
    const TEMPORADA = '26-27';                    // format "AA-BB": és el nom de la pestanya "T 26-27" del full de càlcul
    const [a, b] = TEMPORADA.split('-').map(Number);
    const temporades = [];                        // T 11-12 ... temporada actual (per a l'historial)
    for (let y = 11; y <= a; y++) temporades.push(`T ${y}-${String(y + 1).padStart(2, '0')}`);
    return {
        // Escuts propis de rivals a la carpeta escuts/, p. ex. ['cabrils.png']
        ESCUTS_LOCALS: [],
        // Classificacions guardades abans de l'últim reinici de punts
        ARXIU: { periode: '2026-nadal' },
        SHEET_ID: '1CB3J-6sIzuWxUzCqFARUIoYySyj-dlyuSNkuDu5DMbo',
        TEMPORADA,
        TEMPORADA_BARRA: `${a}/${b}`,             // "26/27" per mostrar a pantalla
        PESTANYA_TEMPORADA: encodeURIComponent(`T ${TEMPORADA}`),  // per a les adreces del full
        TEMPORADES_HISTORIC: temporades,
        // Wrapped (resum personal de l'any). ACTIU:false l'amaga de la portada; ANY és el que es veu a pantalla
        WRAPPED: { ACTIU: true, ANY: 2026, INICI: { jornada: 13 } }   // INICI: el 2026 comença a la jornada 13 de la temporada anterior (Cabrils)
    };
})();

// Etiquetes de temporada visibles (portada i login)
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-temporada]').forEach((el) => { el.textContent = CONFIG.TEMPORADA_BARRA; });
});

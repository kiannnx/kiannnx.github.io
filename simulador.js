/* Cálculos de "Solo con mi tiempo" y "Con producción". Sin DOM ni red: se prueban en tests/simulador.test.ts. */
(function (raiz) {
  "use strict";

  /* Valor de mercado, en USD, de lo que hizo solo. Fuentes enlazadas en la página. */
  var TRABAJO = {
    mezcla: { unidades: 5, desde: 80, hasta: 450 },      // por tema: mezcla 50 a 300 + máster 30 a 150
    arte: { unidades: 2, desde: 50, hasta: 100 },        // portada del EP y arte de Sin dormir
    visuales: { unidades: 5, desde: 50, hasta: 100 },    // un visualizer por tema del EP
    alcance: { unidades: 34332, desde: 0.01, hasta: 0.05 } // vistas de sus videos, sin Shorts
  };
  /* Costo de un lanzamiento con producción: videoclip independiente + mezcla y máster + portada. */
  var LANZAMIENTO = { desde: 2000 + 80 + 50, hasta: 8000 + 450 + 100 };
  /* Campaña supuesta por lanzamiento, en USD, al costo por vista de TRABAJO.alcance. */
  var CAMPANA = 3000;
  /* Vistas de sus 18 videos de música propia al 2026-12-22. */
  var VISTAS_PROPIAS = [88, 126, 338, 122, 228, 226, 344, 199, 115, 67, 87, 787, 637, 402, 321, 346, 1423, 4975];
  var MEJOR_PROPIO = 4975, MAS_VISTO = 23501;
  var LANZAMIENTOS = [1, 3, 6, 12];

  function mediana(v) {
    var o = v.slice().sort(function (a, b) { return a - b; }), m = o.length / 2;
    return o.length % 2 ? o[Math.floor(m)] : (o[m - 1] + o[m]) / 2;
  }
  var TIPICO = Math.round(mediana(VISTAS_PROPIAS));

  function valor(k) { var t = TRABAJO[k]; return { desde: Math.round(t.unidades * t.desde), hasta: Math.round(t.unidades * t.hasta) }; }
  function valorTotal() {
    return Object.keys(TRABAJO).reduce(function (s, k) { var v = valor(k); return { desde: s.desde + v.desde, hasta: s.hasta + v.hasta }; }, { desde: 0, hasta: 0 });
  }
  function comparar(n) {
    if (LANZAMIENTOS.indexOf(n) < 0) throw new RangeError("lanzamientos");
    var pago = { desde: Math.round(CAMPANA / TRABAJO.alcance.hasta), hasta: Math.round(CAMPANA / TRABAJO.alcance.desde) };
    return {
      hoy: n * TIPICO,
      con: { desde: n * MEJOR_PROPIO, hasta: n * MAS_VISTO },
      campana: { desde: n * (MEJOR_PROPIO + pago.desde), hasta: n * (MAS_VISTO + pago.hasta) },
      costo: { desde: n * (LANZAMIENTO.desde + CAMPANA), hasta: n * (LANZAMIENTO.hasta + CAMPANA) }
    };
  }
  function titulo(n) { return n === 1 ? "Vistas de un lanzamiento" : "Vistas de " + n + " lanzamientos en un año"; }
  /* 87500 -> "87.500", igual en todos los navegadores. */
  function formato(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

  var api = { TRABAJO: TRABAJO, LANZAMIENTO: LANZAMIENTO, CAMPANA: CAMPANA, VISTAS_PROPIAS: VISTAS_PROPIAS, MEJOR_PROPIO: MEJOR_PROPIO, MAS_VISTO: MAS_VISTO, LANZAMIENTOS: LANZAMIENTOS, TIPICO: TIPICO, valor: valor, valorTotal: valorTotal, comparar: comparar, titulo: titulo, formato: formato };
  if (typeof module === "object" && module.exports) module.exports = api; else raiz.Simulador = api;
})(typeof window === "object" ? window : this);

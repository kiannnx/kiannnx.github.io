/* Reproductor de los temas inéditos. La onda se arrastra para adelantar y late con la música. */
(function () {
  "use strict";
  var seccion = document.querySelector("#ineditos"), filas = Array.from(document.querySelectorAll(".inedito")), ONDAS = window.ONDAS;
  if (!seccion || !ONDAS) return;
  var fuera = document.documentElement.dataset.embeds === "off", quieto = matchMedia("(prefers-reduced-motion: reduce)");
  var audio = new Audio(), actual = null, mio = false, pedido = 0, seVe = false, urls = {}, datos = null;
  audio.preload = "none";
  var min = function (s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  /* En el artifact los audios van incluidos en un archivo; en la web pública, uno por tema. */
  function fuente(k) {
    if (!fuera) return Promise.resolve("audio/inedito-" + k + ".mp3");
    if (!datos) datos = new Promise(function (ok, mal) {
      var s = document.createElement("script"); s.src = "audio/ineditos.js"; s.onload = ok; s.onerror = function () { datos = null; mal(new Error("audio")); }; document.head.append(s);
    });
    return datos.then(function () {
      if (!urls[k]) { var bin = atob(window.INEDITOS[k]), n = bin.length, b = new Uint8Array(n); while (n--) b[n] = bin.charCodeAt(n); urls[k] = URL.createObjectURL(new Blob([b], { type: "audio/mpeg" })); }
      return urls[k];
    });
  }
  var temas = filas.map(function (fila) {
    var k = fila.dataset.tema, o = ONDAS[k], t = {
      k: k, fila: fila, onda: o, dura: o.length / 12, en: 0, vivo: 0, boton: fila.querySelector(".inedito-boton"), barra: fila.querySelector("input"), tiempo: fila.querySelector(".inedito-tiempo"), lienzo: fila.querySelector("canvas"), nombre: fila.querySelector("h3").textContent
    };
    t.lapiz = t.lienzo.getContext("2d");
    t.barra.max = Math.floor(t.dura);
    t.boton.addEventListener("click", function () { if (actual === t && !audio.paused) parar(); else tocar(t); });
    t.barra.addEventListener("input", function () {
      t.en = +t.barra.value;
      if (actual === t) try { audio.currentTime = t.en; } catch (_) {}
      pintar(t);
    });
    // Tocar la onda de un tema que no suena lo arranca desde ahí.
    t.barra.addEventListener("change", function () { if (actual !== t || audio.paused) tocar(t); });
    return t;
  });

  function avisar(si) { mio = true; document.dispatchEvent(new CustomEvent("cancion", { detail: si })); mio = false; }
  function tocar(t) {
    mio = true; document.dispatchEvent(new Event("beat:pide")); mio = false; // corta cualquier otra canción
    if (actual && actual !== t) { actual.en = audio.currentTime; }
    delete t.tiempo.dataset.error;
    var cambia = actual !== t || !audio.src || !!audio.error;
    actual = t; avisar(true);
    var ir = function () {
      if (cambia) audio.currentTime = t.en; else if (audio.ended || Math.abs(audio.currentTime - t.en) > 1) audio.currentTime = t.en;
      var p = audio.play(); if (p) p.catch(function (e) { if (e.name !== "AbortError") { falla(t); } });
    };
    if (!cambia) ir();
    else if (!fuera) { audio.src = "audio/inedito-" + t.k + ".mp3"; ir(); }
    else fuente(t.k).then(function (u) { if (actual === t) { audio.src = u; ir(); } }).catch(function () { falla(t); });
    estado();
  }
  function falla(t) { t.tiempo.dataset.error = "1"; t.tiempo.textContent = "No cargó, probá de nuevo"; soltar(); }
  function soltar() { avisar(false); estado(); }
  function parar() { if (!actual) return; actual.en = audio.currentTime; audio.pause(); soltar(); }
  audio.addEventListener("ended", function () { if (actual) actual.en = 0; soltar(); });
  audio.addEventListener("play", estado); audio.addEventListener("pause", estado);
  // Si arranca otra canción o vuelve el beat, esta se detiene.
  function ceder() { if (mio || !actual || audio.paused) return; actual.en = audio.currentTime; audio.pause(); }
  document.addEventListener("cancion", function (e) { if (e.detail) ceder(); });
  document.addEventListener("beat:pide", function () { if (!mio && actual && !audio.paused) { ceder(); avisar(false); } });

  function estado() {
    var suena = !!actual && !audio.paused && !audio.ended;
    temas.forEach(function (t) {
      var este = suena && t === actual;
      t.fila.classList.toggle("suena", este);
      t.boton.setAttribute("aria-label", (este ? "Pausar " : "Escuchar ") + t.nombre);
    });
    seccion.dataset.suena = suena ? actual.k : "";
    dibujar();
  }

  function curva(x, P, signo, y0) {
    x[signo < 0 ? "moveTo" : "lineTo"](P[0][0], y0 + signo * P[0][1]);
    for (var i = 1; i < P.length - 1; i++) x.quadraticCurveTo(P[i][0], y0 + signo * P[i][1], (P[i][0] + P[i + 1][0]) / 2, y0 + signo * (P[i][1] + P[i + 1][1]) / 2);
    x.lineTo(P[P.length - 1][0], y0 + signo * P[P.length - 1][1]);
  }
  function pintar(t) {
    var c = t.lienzo, x = t.lapiz, d = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
    if (!w) return;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
    var este = t.fila.classList.contains("suena"), p = Math.min(1, t.en / t.dura), n = Math.min(170, Math.round(w / 7)), P = [], y0 = h / 2;
    var ahora = este && !quieto.matches ? t.onda[Math.min(t.onda.length - 1, Math.floor(t.en * 12))] / 99 : 0;
    t.vivo += (ahora - t.vivo) * .3;
    for (var i = 0; i <= n; i++) {
      var q = i / n, a = Math.floor(q * (t.onda.length - 1)), b = Math.max(a + 1, Math.ceil((i + 1) / n * (t.onda.length - 1))), s = 0;
      for (var k = a; k < b; k++) s = Math.max(s, t.onda[k] || 0);
      var cerca = Math.exp(-Math.pow((q - p) * w / 70, 2)), rizo = 1 + .22 * Math.sin(i * 1.9);
      P.push([q * w, Math.max(1.5, (s / 99 * .66 * rizo + cerca * t.vivo * .3) * y0 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, .04 + q * .92))), .35))]);
    }
    var forma = new Path2D(); curva(forma, P, -1, y0); var R = P.slice().reverse(); curva(forma, R, 1, y0); forma.closePath();
    x.fillStyle = "rgba(255,255,255,.3)"; x.fill(forma);
    x.save(); x.beginPath(); x.rect(0, 0, p * w, h); x.clip();
    x.fillStyle = "#fff"; x.fill(forma);
    x.restore();
    if (t.en > 0) { x.fillStyle = "#fff"; x.fillRect(Math.min(w - 2, p * w - 1), 0, 2, h); }
    if (!t.tiempo.dataset.error) t.tiempo.textContent = t.en > .5 || este ? min(t.en) + " de " + min(t.dura) : min(t.dura);
    if (document.activeElement !== t.barra || este) t.barra.value = Math.round(t.en);
    t.barra.setAttribute("aria-valuetext", min(t.en) + " de " + min(t.dura));
  }
  function dibujar() { if (!pedido && seVe) pedido = requestAnimationFrame(cuadro); }
  function cuadro() {
    pedido = 0;
    var suena = actual && !audio.paused;
    if (suena) actual.en = Math.min(actual.dura, audio.currentTime);
    temas.forEach(pintar);
    if (suena || temas.some(function (t) { return t.vivo > .01; })) dibujar();
  }
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { seVe = e[e.length - 1].isIntersecting; dibujar(); }, { rootMargin: "20% 0px" }).observe(seccion); else seVe = true;
  if ("ResizeObserver" in window) new ResizeObserver(dibujar).observe(seccion);
  estado();
})();

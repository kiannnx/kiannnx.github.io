/* El video de presentación. No se descarga nada hasta tocar "Ver el video"; mientras corre, se calla todo lo demás. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var seccion = $("#presentacion"), boton = $("#ver-video"), cuadro = $("#video-cuadro"), aviso = $("#video-aviso");
  if (!seccion || !boton) return;
  var fuera = document.documentElement.dataset.embeds === "off", video = null, mio = false, avisado = false;

  /* Con el video abierto y a la vista no suena nada más, tampoco en pausa, y se esconde el control del beat. */
  function avisar(si) {
    if (avisado === si) return;
    marcar(si); mio = true; document.dispatchEvent(new CustomEvent("cancion", { detail: si })); mio = false;
  }
  function marcar(si) { avisado = si; document.documentElement.classList.toggle("con-video", si); }
  /* En la web pública, un archivo por tamaño. En el artifact el video va incluido en un script. */
  function fuente() {
    if (!fuera) {
      var ahorro = navigator.connection && navigator.connection.saveData;
      return "video/presentacion-" + (matchMedia("(min-width: 900px)").matches && !ahorro ? "1080" : "720") + ".mp4";
    }
    return new Promise(function (ok, mal) {
      var s = document.createElement("script"); s.src = "video/presentacion.js"; s.onerror = mal;
      s.onload = function () {
        var bin = atob(window.PRESENTACION), n = bin.length, b = new Uint8Array(n);
        while (n--) b[n] = bin.charCodeAt(n);
        window.PRESENTACION = null; ok(URL.createObjectURL(new Blob([b], { type: "video/mp4" })));
      };
      document.head.append(s);
    });
  }
  function crear() {
    video = document.createElement("video");
    video.controls = true; video.playsInline = true; video.preload = "auto";
    video.setAttribute("playsinline", ""); video.setAttribute("aria-label", "Video de presentación de Kiann");
    video.addEventListener("play", function () { avisar(true); });
    video.addEventListener("ended", cerrar);
    video.addEventListener("error", function () { cerrar(); video.remove(); video = null; aviso.textContent = "El video no cargó. Probá de nuevo."; });
    cuadro.append(video);
    if (!fuera) { video.src = fuente(); return Promise.resolve(); }
    return fuente().then(function (u) { video.src = u; });
  }
  function abrir(e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    aviso.textContent = "";
    mio = true; document.dispatchEvent(new Event("beat:pide")); mio = false; // corta cualquier canción
    avisar(true);
    seccion.classList.add("viendo");
    var va = function () { var p = video.play(); if (p) p.catch(function () {}); }; // si el navegador no lo deja arrancar, quedan sus controles
    if (video) { video.currentTime = 0; va(); }
    else if (!fuera) { crear(); va(); }
    else crear().then(va, function () { cerrar(); video.remove(); video = null; aviso.textContent = "El video no cargó. Probá de nuevo."; });
    video.focus({ preventScroll: true });
    var r = cuadro.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) cuadro.scrollIntoView({ block: innerHeight > r.height ? "center" : "start" });
  }
  function cerrar() {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    var tenia = document.activeElement === video;
    seccion.classList.remove("viendo"); avisar(false);
    if (tenia) boton.focus({ preventScroll: true });
  }
  boton.addEventListener("click", abrir);

  // Si arranca otra canción o vuelven a pedir el beat, el video se detiene.
  document.addEventListener("cancion", function (e) { if (!mio && e.detail && avisado) { marcar(false); if (video) video.pause(); } });
  document.addEventListener("beat:pide", function () { if (!mio && avisado) { if (video) video.pause(); avisar(false); } });
  // Fuera de la vista no sigue sonando, salvo en pantalla completa o en ventana flotante.
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) {
    if (e[e.length - 1].isIntersecting || !video || !avisado || document.fullscreenElement || document.pictureInPictureElement || video.webkitDisplayingFullscreen) return;
    video.pause(); avisar(false);
  }).observe(cuadro);
})();

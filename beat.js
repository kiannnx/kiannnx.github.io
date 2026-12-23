/* El beat de fondo, en bucle. Los navegadores no dejan sonar nada hasta el primer toque: ahí entra, bajito.
   Se calla solo cuando suena una canción o se cambia de pestaña. DURA y ONDA salen de herramientas/beat.py. */
(function () {
  "use strict";
  var DURA = 52.2449, MARGEN = .1, ONDA = [36,19,19,21,17,17,17,16,17,15,17,15,18,16,19,17,29,34,29,34,27,37,28,35,28,32,28,30,27,37,45,57,53,53,53,51,54,55,54,51,54,56,55,48,55,57,56,54,52,54,53,52,54,55,54,51,53,55,55,47,52,55,65,74,77,80,52,36,35,80,83,81,83,81,82,81,81,81,83,81,83,79,51,61,74,82,83,81,82,82,82,82,81,82,83,82,93,80,53,72,38,87,89,81,88,87,82,88,89,86,89,99,93,80,52,82,84,88,89,88,87,87,82,99,86,87,94,99];
  var $ = function (s) { return document.querySelector(s); };
  var Contexto = window.AudioContext || window.webkitAudioContext;
  var panel = $("#beat"), boton = $("#beat-boton"), volumen = $("#beat-volumen"), seccion = $("#hecho-en-20"), onda = $("#beat-onda");
  if (!Contexto || !panel) return;

  function leer(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
  var previo = parseFloat(leer("beat-volumen"));
  var quiere = leer("beat") !== "no", nivel = previo > 0 && previo <= 1 ? previo : .4;
  var cancion = false, ctx = null, ganancia = null, oido = null, fuente = null, carga = null, inicio = 0, suena = false, pausa = 0;

  function datos() {
    if (document.documentElement.dataset.embeds === "off") {
      return window.cargarPistas().then(function () {
        var bin = atob(window.PISTAS.beat), n = bin.length, b = new Uint8Array(n);
        while (n--) b[n] = bin.charCodeAt(n);
        return b.buffer;
      });
    }
    return fetch("audio/beat.mp3").then(function (r) { if (!r.ok) throw new Error("beat " + r.status); return r.arrayBuffer(); });
  }
  function bajar() {
    if (!carga) { carga = datos(); carga.catch(function () { carga = null; }); }
    return carga;
  }
  function crear() {
    ctx = new Contexto();
    ganancia = ctx.createGain(); ganancia.gain.value = 0;
    oido = ctx.createAnalyser(); oido.fftSize = 1024;
    oido.connect(ganancia); ganancia.connect(ctx.destination);
    ctx.onstatechange = actualizar;
    bajar().then(function (b) {
      return new Promise(function (ok, mal) { ctx.decodeAudioData(b, ok, mal); });
    }).then(function (audio) {
      fuente = ctx.createBufferSource(); fuente.buffer = audio; fuente.loop = true;
      fuente.loopStart = MARGEN; fuente.loopEnd = MARGEN + DURA;
      fuente.connect(oido); inicio = ctx.currentTime; fuente.start(0, MARGEN);
      actualizar();
    }).catch(function (e) { console.error(e); panel.hidden = true; });
  }
  function actualizar() {
    var debe = quiere && !cancion && !document.hidden;
    clearTimeout(pausa);
    if (ctx) {
      var t = ctx.currentTime, g = ganancia.gain;
      g.cancelScheduledValues(t); g.setTargetAtTime(debe ? nivel * nivel : 0, t, debe ? .35 : .08);
      if (debe) { if (ctx.state !== "running") { var p = ctx.resume(); if (p) p.catch(function () {}); } }
      else if (ctx.state === "running") pausa = setTimeout(function () { ctx.suspend(); }, 450);
    }
    var ahora = !!(debe && fuente && ctx.state === "running");
    suena = ahora;
    boton.setAttribute("aria-pressed", String(ahora));
    boton.setAttribute("aria-label", ahora ? "Silenciar el beat" : "Activar el beat");
    document.documentElement.classList.toggle("con-beat", ahora);
    volumen.value = Math.round(nivel * 100);
    dibujar();
  }

  function activar() {
    quiere = true; guardar("beat", "si");
    if (cancion) document.dispatchEvent(new Event("beat:pide")); // corta la canción: nunca suenan dos cosas
    if (!ctx) crear();
    actualizar();
  }
  function alternar() { if (suena) { quiere = false; guardar("beat", "no"); actualizar(); } else activar(); }
  boton.addEventListener("click", alternar);
  $("#beat-escuchar").addEventListener("click", activar);
  volumen.addEventListener("input", function () {
    var v = volumen.value / 100;
    if (v === 0) { quiere = false; guardar("beat", "no"); actualizar(); volumen.value = 0; return; }
    nivel = v; guardar("beat-volumen", v);
    if (suena) actualizar(); else activar();
  });
  document.addEventListener("cancion", function (e) { cancion = e.detail; panel.classList.toggle("tapado", !$("#sonido").hidden); actualizar(); });
  document.addEventListener("visibilitychange", actualizar);

  /* Primer toque en cualquier parte. Si fue sobre una canción, suena la canción. */
  var gestos = ["click", "touchend", "keydown"];
  function primero(e) {
    if (e.target.closest && e.target.closest("#beat, #beat-escuchar, .tema")) return;
    if (!quiere) return;
    if (!ctx) crear(); else actualizar();
    if (ctx.state === "running") soltar(); else ctx.resume().then(soltar, function () {});
  }
  function soltar() { gestos.forEach(function (g) { document.removeEventListener(g, primero); }); }
  gestos.forEach(function (g) { document.addEventListener(g, primero, { passive: true }); });

  /* La onda del beat, con lo que ya sonó en blanco. Late con el sonido real. */
  var lapiz = onda.getContext("2d"), muestras = null, pedido = 0, seVe = false, golpe = 0;
  var quieto = matchMedia("(prefers-reduced-motion: reduce)");
  function dibujar() { if (!pedido && seVe) pedido = requestAnimationFrame(cuadro); }
  function cuadro() {
    pedido = 0;
    var d = Math.min(devicePixelRatio || 1, 2), w = onda.clientWidth, h = onda.clientHeight;
    if (!w) return;
    if (onda.width !== Math.round(w * d) || onda.height !== Math.round(h * d)) { onda.width = Math.round(w * d); onda.height = Math.round(h * d); }
    lapiz.setTransform(d, 0, 0, d, 0, 0); lapiz.clearRect(0, 0, w, h);
    var parte = fuente ? ((ctx.currentTime - inicio) % DURA) / DURA : 0, max = 0;
    if (suena && !quieto.matches) {
      if (!muestras) muestras = new Uint8Array(oido.fftSize);
      oido.getByteTimeDomainData(muestras);
      for (var i = 0; i < muestras.length; i++) max = Math.max(max, Math.abs(muestras[i] - 128) / 128);
    }
    golpe = Math.max(max, golpe * .9);
    var junta = w < 600 ? 2 : 1, n = ONDA.length / junta, paso = w / n, ancho = Math.max(2, paso * .62);
    for (var k = 0; k < n; k++) {
      var v = Math.max(ONDA[k * junta], ONDA[k * junta + junta - 1]) / 99, lugar = (k + .5) / n;
      var cerca = Math.exp(-Math.pow((lugar - parte) * 9, 2)) * golpe;
      var alto = Math.max(3, h * Math.min(1, v * .62 + cerca * .38));
      lapiz.fillStyle = lugar <= parte ? "#fff" : "#5f8dff";
      lapiz.fillRect(k * paso + (paso - ancho) / 2, (h - alto) / 2, ancho, alto);
    }
    if (suena) dibujar();
  }
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { seVe = e[e.length - 1].isIntersecting; dibujar(); }).observe(seccion);
  addEventListener("resize", dibujar);

  panel.hidden = false;
  actualizar();
  // Se baja con la página ya cargada, para que entre al instante con el primer toque.
  addEventListener("load", function () {
    if (quiere && !(navigator.connection && navigator.connection.saveData)) bajar().catch(function () {});
  });
})();

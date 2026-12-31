/* La música de la página, en bucle. De fondo suena "Facecard" desde 0:25; mientras se ve "Hecho en 20 minutos" entra el beat de Young.Dolla$ing, y al salir la canción sigue donde quedó.
   Los navegadores no dejan sonar nada hasta el primer toque: ahí entra, bajito. Se calla sola cuando suena otra cosa o se cambia de pestaña.
   entra y dura salen de herramientas/fondo.py y herramientas/beat.py. */
(function () {
  "use strict";
  var MARGEN = .1, BUCLES = {
    fondo: { entra: 0.7339, dura: 117.4468, alto: 1, en: .1 },
    beat: { entra: 0, dura: 52.2449, alto: .8, en: 11.53, siempre: 11.53 } // entra siempre un compás antes del golpe
  };
  var $ = function (s) { return document.querySelector(s); };
  var Contexto = window.AudioContext || window.webkitAudioContext, raiz = document.documentElement;
  var panel = $("#beat"), boton = $("#beat-boton"), volumen = $("#beat-volumen"), seccion = $("#hecho-en-20"), onda = $("#beat-onda");
  if (!Contexto || !panel) return;

  function leer(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
  var previo = parseFloat(leer("beat-volumen"));
  var quiere = leer("beat") !== "no", nivel = previo > 0 && previo <= 1 ? previo : .4;
  var cancion = false, enBeat = false, ctx = null, ganancia = null, oido = null, suena = false, pausa = 0;

  function bajar(k) {
    var b = BUCLES[k];
    if (!b.carga) {
      b.carga = raiz.dataset.embeds === "off"
        ? window.incluido(k).then(function (bytes) { return bytes.buffer; })
        : fetch("audio/" + k + ".mp3").then(function (r) { if (!r.ok) throw new Error(k + " " + r.status); return r.arrayBuffer(); });
      b.carga.catch(function () { b.carga = null; });
    }
    return b.carga;
  }
  function preparar(k) {
    var b = BUCLES[k];
    if (!ctx || b.audio || b.armando) return;
    b.armando = true;
    bajar(k).then(function (datos) {
      return new Promise(function (ok, mal) { ctx.decodeAudioData(datos, ok, mal); });
    }).then(function (audio) { b.audio = audio; b.carga = null; }, function (e) { b.falla = true; console.error(e); })
      .then(function () { b.armando = false; actualizar(); });
  }
  function encender(b) {
    if (b.fuente) return;
    var t = ctx.currentTime;
    b.canal = ctx.createGain(); b.canal.gain.value = 0; b.canal.connect(oido);
    b.fuente = ctx.createBufferSource(); b.fuente.buffer = b.audio; b.fuente.loop = true;
    b.fuente.loopStart = MARGEN + b.entra; b.fuente.loopEnd = MARGEN + b.entra + b.dura;
    b.fuente.connect(b.canal); b.fuente.start(0, b.en); b.desde = t;
    b.canal.gain.setTargetAtTime(b.alto, t, .3);
  }
  function apagar(b) {
    if (!b.fuente) return;
    var t = ctx.currentTime, ini = MARGEN + b.entra, va = b.en + t - b.desde;
    b.en = b.siempre || (va < ini + b.dura ? va : ini + (va - ini) % b.dura);
    b.canal.gain.cancelScheduledValues(t); b.canal.gain.setTargetAtTime(0, t, .22);
    b.fuente.stop(t + 1.5); b.fuente = null;
  }
  function crear() {
    ctx = new Contexto();
    ganancia = ctx.createGain(); ganancia.gain.value = 0;
    oido = ctx.createAnalyser(); oido.fftSize = 4096; oido.smoothingTimeConstant = .55; oido.minDecibels = -95; oido.maxDecibels = -8;
    oido.connect(ganancia); ganancia.connect(ctx.destination);
    ctx.onstatechange = actualizar;
  }
  /* Cuál toca ahora. Mientras una no está lista, sigue la que ya sonaba. */
  function turno() {
    var k = enBeat && !BUCLES.beat.falla ? "beat" : "fondo", otra = k === "beat" ? "fondo" : "beat";
    if (BUCLES[k].audio) return k;
    if (!BUCLES[k].falla) preparar(k);
    return BUCLES[otra].fuente ? otra : null;
  }
  function actualizar() {
    var debe = quiere && !cancion && !document.hidden, k = null;
    clearTimeout(pausa);
    if (ctx) {
      var t = ctx.currentTime, g = ganancia.gain;
      if (debe) k = turno();
      if (k) { apagar(BUCLES[k === "beat" ? "fondo" : "beat"]); encender(BUCLES[k]); }
      g.cancelScheduledValues(t); g.setTargetAtTime(debe ? nivel * nivel : 0, t, debe ? .35 : .08);
      if (debe) { if (ctx.state !== "running") { var p = ctx.resume(); if (p) p.catch(function () {}); } }
      else if (ctx.state === "running") pausa = setTimeout(function () { ctx.suspend(); }, 450);
    }
    suena = !!(k && ctx.state === "running");
    boton.setAttribute("aria-pressed", String(suena));
    boton.setAttribute("aria-label", suena ? "Silenciar la música" : "Activar la música");
    raiz.classList.toggle("con-musica", suena);
    raiz.classList.toggle("con-beat", suena && k === "beat");
    volumen.value = Math.round(nivel * 100);
    dibujar();
  }

  function activar() {
    quiere = true; guardar("beat", "si");
    BUCLES.fondo.falla = BUCLES.beat.falla = false; // si antes no cargó, vuelve a intentar
    if (cancion) document.dispatchEvent(new Event("beat:pide")); // corta la canción: nunca suenan dos cosas
    if (!ctx) crear();
    actualizar();
  }
  function alternar() { if (suena) { quiere = false; guardar("beat", "no"); actualizar(); } else activar(); }
  boton.addEventListener("click", alternar);
  $("#beat-escuchar").addEventListener("click", alternar);
  volumen.addEventListener("input", function () {
    var v = volumen.value / 100;
    if (v === 0) { quiere = false; guardar("beat", "no"); actualizar(); volumen.value = 0; return; }
    nivel = v; guardar("beat-volumen", v);
    if (suena) actualizar(); else activar();
  });
  document.addEventListener("cancion", function (e) { cancion = e.detail; panel.classList.toggle("tapado", !$("#sonido").hidden); actualizar(); });
  document.addEventListener("visibilitychange", actualizar);

  /* El beat entra cuando su sección llega al medio de la pantalla, y se baja un poco antes. */
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (e) { enBeat = e[e.length - 1].isIntersecting; actualizar(); }, { rootMargin: "-45% 0px" }).observe(seccion);
    new IntersectionObserver(function (e) { if (e[e.length - 1].isIntersecting && quiere) preparar("beat"); }, { rootMargin: "120% 0px" }).observe(seccion);
  }

  /* Cuánto suena la música de fondo ahora, de 0 a 1: mueve las agujas de los vúmetros. */
  var muestra = null;
  window.nivelFondo = function () {
    if (!suena || !oido) return 0;
    if (!muestra) muestra = new Float32Array(1024);
    oido.getFloatTimeDomainData(muestra);
    for (var i = 0, s = 0; i < 1024; i++) s += muestra[i] * muestra[i];
    return Math.min(1.1, Math.sqrt(s / 1024) / .3);
  };

  /* Primer toque en cualquier parte. Si fue sobre una canción, suena la canción. */
  var gestos = ["click", "touchend", "keydown"];
  function primero(e) {
    if (e.target.closest && e.target.closest("#beat, #beat-escuchar, .tema, #demos, #mini, #ver-video, #video-cuadro")) return;
    if (!quiere) return;
    if (!ctx) crear();
    actualizar();
    if (ctx.state === "running") soltar(); else ctx.resume().then(soltar, function () {});
  }
  function soltar() { gestos.forEach(function (g) { document.removeEventListener(g, primero); }); }
  gestos.forEach(function (g) { document.addEventListener(g, primero, { passive: true }); });

  /* El espectro: las frecuencias reales del beat. Graves en el centro, agudos hacia los bordes.
     Varias capas de luz siguen a la primera con retraso, y el bombo enciende el fondo. */
  var lapiz = onda.getContext("2d"), hueco = $(".beat20-hueco"), pedido = 0, seVe = false, antes = 0, reloj = 0;
  var quieto = matchMedia("(prefers-reduced-motion: reduce)");
  var N = 44, crudo = null, techo = .5, bombo = 0, brillo = 0;
  // Cada capa: rapidez al subir y al bajar, alto, color y opacidad del relleno, color y grosor del borde.
  var CAPAS = [
    { sube: 7, baja: 1.6, alto: 1.12, relleno: "20,52,190", a: .5, linea: "rgba(40,84,235,.55)", g: 1.5 },
    { sube: 13, baja: 3, alto: 1, relleno: "61,116,255", a: .5, linea: "rgba(95,141,255,.8)", g: 1.5 },
    { sube: 24, baja: 5.5, alto: .84, relleno: "120,165,255", a: .55, linea: "rgba(190,212,255,.9)", g: 1.5 },
    { sube: 45, baja: 9, alto: .62, relleno: "235,242,255", a: .85, linea: "#fff", g: 2 }
  ].map(function (c) { c.v = new Float32Array(N); return c; });
  var meta = new Float32Array(N);

  function escuchar(dt) {
    var i, k, max = 0;
    if (!suena) { // en silencio, una marea lenta
      for (i = 0; i < N; i++) meta[i] = (.1 + .07 * Math.sin(reloj * .9 - i * .33) + .05 * Math.sin(reloj * .53 + i * .71)) * (1 - i / N * .6);
      bombo += (.12 - bombo) * Math.min(1, dt * 3);
      return;
    }
    if (!crudo) crudo = new Uint8Array(oido.frequencyBinCount);
    oido.getByteFrequencyData(crudo);
    var hz = ctx.sampleRate / oido.fftSize;
    for (i = 0; i < N; i++) { // bandas parejas al oído, de 35 a 13.000 Hz
      var a = 35 * Math.pow(371, i / N) / hz, b = Math.max(a + 1, 35 * Math.pow(371, (i + 1) / N) / hz), s = 0, n = 0;
      for (k = Math.floor(a); k < b; k++) { s = Math.max(s, crudo[k]); n++; }
      if (b - a <= 1.01) { var f = a - Math.floor(a); s = crudo[Math.floor(a)] * (1 - f) + crudo[Math.floor(a) + 1] * f; }
      meta[i] = s / 255 * (.86 + .34 * i / N);
      max = Math.max(max, meta[i]);
    }
    techo += (Math.max(.42, max) - techo) * Math.min(1, dt * (max > techo ? 6 : .5)); // la intro suave también se ve
    for (i = 0; i < N; i++) meta[i] = Math.pow(Math.min(1, Math.max(0, (meta[i] / techo - .34) / .66)), 1.7);
    var grave = (meta[1] + meta[2] + meta[3] + meta[4]) / 4;
    // Cuando el beat todavía no tiene graves, el centro acompaña al resto en vez de quedar plano.
    var nivelMedio = 0; for (i = 0; i < N; i++) nivelMedio = Math.max(nivelMedio, meta[i]);
    for (i = 0; i < 22; i++) meta[i] = Math.max(meta[i], nivelMedio * (.5 + .16 * Math.sin(reloj * 2.3 - i * .6)) * (1 - i / 60));
    bombo += (grave - bombo) * Math.min(1, dt * (grave > bombo ? 30 : 5));
  }
  function trazar(puntos) {
    lapiz.moveTo(puntos[0], puntos[1]);
    for (var i = 2; i < puntos.length - 2; i += 2) lapiz.quadraticCurveTo(puntos[i], puntos[i + 1], (puntos[i] + puntos[i + 2]) / 2, (puntos[i + 1] + puntos[i + 3]) / 2);
    lapiz.lineTo(puntos[puntos.length - 2], puntos[puntos.length - 1]);
  }
  function dibujar() { if (!pedido && seVe) pedido = requestAnimationFrame(cuadro); }
  function cuadro(ahora) {
    pedido = 0;
    var d = Math.min(devicePixelRatio || 1, 2), w = onda.clientWidth, h = onda.clientHeight;
    if (!w) return;
    if (onda.width !== Math.round(w * d) || onda.height !== Math.round(h * d)) { onda.width = Math.round(w * d); onda.height = Math.round(h * d); }
    var dt = antes ? Math.min(.05, (ahora - antes) / 1000) : .016; antes = ahora; reloj += dt;
    escuchar(dt);
    brillo += ((suena ? 1 : .5) - brillo) * Math.min(1, dt * 3);
    var x0 = w / 2, y0 = hueco.offsetTop + hueco.offsetHeight * .56, alto = hueco.offsetHeight * .5, medio = w * .5;
    lapiz.setTransform(d, 0, 0, d, 0, 0);
    lapiz.globalCompositeOperation = "source-over"; lapiz.clearRect(0, 0, w, h);
    lapiz.globalCompositeOperation = "lighter";
    // Resplandor del bombo
    var radio = Math.max(w * .62, alto * 1.9) * (.86 + bombo * .3), luz = lapiz.createRadialGradient(x0, y0, 0, x0, y0, radio);
    luz.addColorStop(0, "rgba(30,78,235," + (.16 + bombo * .5) * brillo + ")"); luz.addColorStop(.45, "rgba(14,42,150," + (.12 + bombo * .22) * brillo + ")"); luz.addColorStop(1, "rgba(4,12,60,0)");
    lapiz.fillStyle = luz; lapiz.fillRect(0, 0, w, h);
    CAPAS.forEach(function (c, z) {
      var i, puntos = [], abajo = [], m;
      for (i = 0; i < N; i++) c.v[i] += (meta[i] - c.v[i]) * (1 - Math.exp(-dt * (meta[i] > c.v[i] ? c.sube : c.baja)));
      for (i = -N + 1; i < N; i++) {
        var k = Math.abs(i), p = k / (N - 1), v = c.v[k] * .5 + (c.v[Math.max(0, k - 1)] + c.v[Math.min(N - 1, k + 1)]) * .25;
        m = Math.pow(1 - p * p, .8); // se afina hasta cero en los bordes
        var onda2 = Math.sin(p * 9 * (i < 0 ? -1 : 1) + reloj * (1.1 + z * .3) + z) * .025 * (1 - v);
        var y = Math.max(.004, v + onda2 * (.4 + v)) * m * c.alto * alto, x = x0 + (i < 0 ? -1 : 1) * Math.pow(p, .86) * medio;
        puntos.push(x, y0 - y); abajo.push(x, y0 + y * .5);
      }
      [[puntos, y0 - alto * c.alto, 1], [abajo, y0 + alto * c.alto * .5, .42]].forEach(function (q) {
        var g = lapiz.createLinearGradient(0, y0, 0, q[1]);
        g.addColorStop(0, "rgba(" + c.relleno + "," + .04 * q[2] + ")"); g.addColorStop(1, "rgba(" + c.relleno + "," + c.a * q[2] * brillo + ")");
        lapiz.beginPath(); trazar(q[0]); lapiz.closePath(); lapiz.fillStyle = g; lapiz.fill();
        lapiz.beginPath(); trazar(q[0]); lapiz.strokeStyle = c.linea; lapiz.lineJoin = "round";
        lapiz.globalAlpha = .13 * q[2] * brillo; lapiz.lineWidth = c.g * 6; lapiz.stroke();
        lapiz.globalAlpha = q[2] * brillo; lapiz.lineWidth = c.g; lapiz.stroke(); lapiz.globalAlpha = 1;
      });
    });
    if (!quieto.matches) dibujar();
  }
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { seVe = e[e.length - 1].isIntersecting; antes = 0; dibujar(); }).observe(seccion);
  addEventListener("resize", dibujar);

  panel.hidden = false;
  actualizar();
  // Se baja con la página ya cargada, para que entre al instante con el primer toque.
  addEventListener("load", function () {
    if (quiere && !(navigator.connection && navigator.connection.saveData)) bajar("fondo").catch(function () {});
  });
})();

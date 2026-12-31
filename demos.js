/* Reproductor de las demos. La lista es el reproductor: suenan enteras y una atrás de otra, y la onda se arrastra para adelantar.
   Con la canción fuera de la vista, los mandos pasan a la barra del pie. En pausa hay silencio; al cerrar, vuelve la música de fondo.
   Para sumar una demo: una fila más en index.html y herramientas/demos.py. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var raiz = document.documentElement, seccion = $("#ineditos"), lista = $("#demos"), mesa = $("#mesa"), mini = $("#mini"), DEMOS = window.DEMOS;
  if (!lista || !DEMOS) return;
  var onda = $("#mesa-onda"), lienzo = $("#mesa-onda canvas"), barra = $("#mesa-barra"), va = $("#mesa-va"), total = $("#mesa-total"), marca = $("#mesa-marca"), correo = $("#mesa-mail"), principio = $("#mesa-principio"), aviso = $("#mesa-aviso");
  var tira = $("#mini-avance"), ondaMini = $("#mini-onda"), lienzoMini = $("#mini-onda canvas"), miniPlay = $("#mini-play"), miniTiempo = $("#mini-tiempo");
  var fuera = raiz.dataset.embeds === "off", quieto = matchMedia("(prefers-reduced-motion: reduce)"), mail = String((window.CONFIG || {}).email || "").trim();
  var ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  var MUDO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
  var ICONO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="va" d="M7 4v16l13-8z"/><path class="alto" d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/></svg>';
  var audio = new Audio(), actual = null, puesta = null; // actual: la elegida. puesta: la que ya está cargada en el elemento de audio.
  var tengo = false, mio = false, cargando = false, salto = null, turno = 0, filaSeVe = true, arrastra = false, pedido = 0, vivo = 0, alza = 0, antes = 0;
  audio.preload = "auto";

  function min(s) { s = Math.max(0, Math.floor(s + .02)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function suena() { return tengo && (cargando || !audio.paused); }

  var temas = Array.from(lista.children).filter(function (f) { return DEMOS[f.dataset.demo]; }).map(function (fila) {
    var k = fila.dataset.demo, h = fila.querySelector("h3"), b = document.createElement("button"), d = DEMOS[k];
    var t = { k: k, fila: fila, boton: b, nombre: h.textContent, dura: d.dura, color: getComputedStyle(fila).getPropertyValue("--c").trim(), desde: +fila.dataset.desde || 0, canto: +fila.dataset.canto || 0, corta: fila.dataset.corta ? ", " + fila.dataset.corta : "", url: fuera ? "" : "audio/demo-" + k + ".mp3" };
    t.onda = Array.from(d.onda, function (c) { return ABC.indexOf(c) / 63; });
    t.en = t.desde;
    b.type = "button";
    b.innerHTML = '<span class="demo-nombre"></span><span class="demo-dura">' + min(t.dura) + '</span><span class="demo-icono">' + ICONO + "</span>";
    b.firstChild.textContent = t.nombre; b.style.setProperty("--ancho", d.ancho);
    h.replaceChildren(b);
    var nota = fila.querySelector(".demo-nota"); if (nota) b.setAttribute("aria-describedby", nota.id);
    b.addEventListener("click", function () { if (t === actual && suena()) pausar(); else if (t === actual) sonar(); else tocar(t, t.desde); });
    return t;
  });

  /* El canal es uno solo: quien lo tiene suena, el resto calla. */
  function avisar(si) { tengo = si; mio = true; document.dispatchEvent(new CustomEvent("cancion", { detail: si })); mio = false; }
  document.addEventListener("cancion", function (e) { if (!mio && e.detail && tengo) { tengo = false; pausar(); } });
  document.addEventListener("beat:pide", function () { if (!mio && tengo) soltar(); });

  function tocar(t, en) { if (t !== actual) mudar(t); ir(en); sonar(); }
  /* Arranca la elegida desde donde está. Se llama dentro de un toque o cuando termina la anterior. */
  function sonar() {
    var t = actual, este = ++turno;
    if (!tengo) { mio = true; document.dispatchEvent(new Event("beat:pide")); mio = false; avisar(true); }
    aviso.textContent = "";
    if (puesta === t && !audio.error) {
      if (audio.readyState && Math.abs(audio.currentTime - t.en) > .3) audio.currentTime = t.en;
      arrancar(este);
    } else {
      cargando = true; puesta = null;
      if (t.url) poner(t, este);
      else {
        audio.src = MUDO; var p = audio.play(); if (p) p.catch(function () {}); // en iPhone, el toque habilita el sonido mientras carga la canción
        window.incluido("demo-" + t.k).then(function (bytes) {
          if (!t.url) t.url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
          if (este === turno) poner(t, este);
        }, function () { if (este === turno) falla(); });
      }
    }
    tarjeta(); estado();
  }
  function poner(t, este) { puesta = t; salto = t.en || null; audio.src = t.url; arrancar(este); }
  function arrancar(este) {
    var p = audio.play();
    if (p) p.catch(function (e) {
      if (este !== turno || e.name === "AbortError") return;
      if (e.name === "NotAllowedError") { cargando = false; estado(); } else falla(); // sin permiso: queda en pausa, a un toque de sonar
    });
  }
  function falla() {
    if (!cargando && !puesta) return;
    turno++; cargando = false; puesta = null; audio.pause();
    if (tengo) avisar(false);
    aviso.textContent = "No cargó. Tocá de nuevo para volver a intentar."; estado();
  }
  function pausar() { turno++; cargando = false; audio.pause(); estado(); }
  function soltar() { if (tengo) avisar(false); pausar(); }
  function ir(s) {
    s = Math.min(actual.dura - .4, Math.max(0, s)); actual.en = s;
    if (puesta === actual) { if (audio.readyState) { audio.currentTime = s; salto = null; } else salto = s; }
    posicion(); mostrar();
  }
  function siguiente(sola) {
    var i = temas.indexOf(actual) + 1;
    if (i === temas.length && sola === true) { actual.en = actual.desde; soltar(); return; } // terminó la lista
    tocar(temas[i % temas.length], temas[i % temas.length].desde);
  }
  function anterior() {
    var base = actual.en >= actual.desde ? actual.desde : 0, t = temas[(temas.indexOf(actual) + temas.length - 1) % temas.length];
    if (actual.en - base > 4) ir(base); else tocar(t, t.desde);
  }

  audio.addEventListener("loadedmetadata", function () { if (puesta && salto !== null) { audio.currentTime = salto; salto = null; } });
  audio.addEventListener("playing", function () { if (puesta) { cargando = false; estado(); } });
  audio.addEventListener("waiting", function () { if (puesta && !audio.paused) { cargando = true; estado(); } });
  audio.addEventListener("pause", function () { if (puesta && !audio.ended) estado(); });
  audio.addEventListener("ended", function () { if (puesta && audio.ended) siguiente(true); }); // el aviso puede llegar tarde, de la pista muda
  audio.addEventListener("error", function () { if (puesta && audio.error) falla(); });
  audio.addEventListener("timeupdate", function () { if (sigue()) mostrar(); });
  function sigue() { // ¿el reloj del audio es de la elegida?
    if (puesta !== actual || salto !== null || !audio.readyState) return false;
    if (!arrastra) actual.en = Math.min(actual.dura, audio.currentTime);
    return true;
  }

  /* La mesa (onda, tiempos y enlaces) es una sola y va con la canción elegida. */
  function mudar(t) {
    var foco = mesa.contains(document.activeElement) ? document.activeElement : null, r = t.boton.getBoundingClientRect();
    // Lo que se está mirando no se mueve, aunque la mesa cambie de fila: la fila tocada o, con la lista ya pasada, lo que viene después.
    var ancla = r.bottom > 0 && r.top < innerHeight ? t.boton : seccion.getBoundingClientRect().bottom <= 0 ? seccion.nextElementSibling : null, y = ancla && ancla.getBoundingClientRect().top;
    if (actual) actual.en = actual.desde;
    actual = t; alza = vivo = 0;
    t.fila.append(mesa); mesa.hidden = false;
    marca.hidden = principio.hidden = !t.desde;
    if (t.desde) { marca.textContent = "Canto desde " + min(t.canto); marca.style.left = t.canto / t.dura * 100 + "%"; }
    total.textContent = min(t.dura);
    barra.max = Math.floor(t.dura); barra.setAttribute("aria-label", "Avanzar en " + t.nombre);
    if (mail) { correo.href = "mailto:" + mail + "?subject=" + encodeURIComponent(t.nombre) + "&body=" + encodeURIComponent("Hola, Kiann. Escuché " + t.nombre + " en tu página y me interesa."); correo.hidden = false; }
    aviso.textContent = "";
    var corre = ancla ? ancla.getBoundingClientRect().top - y : 0;
    if (Math.abs(corre) > 1) scrollBy({ top: corre, behavior: "instant" });
    if (foco && !foco.hidden) foco.focus({ preventScroll: true });
    if (mirador) { mirador.disconnect(); mirador.observe(t.fila); }
    mostrar();
  }

  function estado() {
    var s = suena(), ver = tengo && !filaSeVe;
    temas.forEach(function (t) {
      var este = t === actual;
      t.fila.classList.toggle("activa", este);
      t.fila.classList.toggle("suena", este && s);
      t.fila.classList.toggle("carga", este && cargando);
      t.boton.setAttribute("aria-label", (este && s ? "Pausar " : "Escuchar ") + t.nombre + ", " + min(t.dura));
    });
    seccion.dataset.suena = s ? actual.k : ""; seccion.style.setProperty("--c", actual.color);
    var foco = !ver && mini.contains(document.activeElement);
    mini.hidden = !ver; raiz.classList.toggle("con-mini", ver); raiz.classList.toggle("con-demo", tengo);
    if (foco) (tengo ? actual.boton : $("#beat-boton")).focus({ preventScroll: true }); // el teclado no se queda en una barra que ya no está
    mini.style.setProperty("--c", actual.color);
    mini.classList.toggle("suena", s); mini.classList.toggle("carga", cargando);
    $("#mini-nombre").textContent = actual.nombre;
    miniPlay.setAttribute("aria-label", (s ? "Pausar " : "Seguir ") + actual.nombre);
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = tengo ? (s ? "playing" : "paused") : "none";
    mostrar();
  }
  function mostrar() {
    var t = actual, p = t.en / t.dura;
    va.textContent = min(t.en);
    miniTiempo.textContent = min(t.en) + " de " + min(t.dura) + t.corta;
    tira.style.setProperty("--p", p.toFixed(4));
    if (document.activeElement !== barra || suena()) barra.value = Math.round(t.en);
    barra.setAttribute("aria-valuetext", min(t.en) + " de " + min(t.dura));
    dibujar();
  }

  /* Adelantar con el dedo o el mouse, igual en la onda y en la barra del pie. En iPhone, un control deslizante común solo responde sobre su punto. */
  function adelantar(zona) {
    var x0 = 0, dedo = null;
    function lugar(e) { var r = zona.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (actual.dura - .4); }
    zona.addEventListener("pointerdown", function (e) {
      if (e.button || dedo !== null) return;
      dedo = e.pointerId; x0 = e.clientX; arrastra = e.pointerType === "mouse";
      if (arrastra) { actual.en = lugar(e); mostrar(); }
      try { zona.setPointerCapture(dedo); } catch (_) {}
    });
    zona.addEventListener("pointermove", function (e) {
      if (e.pointerId !== dedo) return;
      if (!arrastra && Math.abs(e.clientX - x0) > 6) arrastra = true; // con el dedo, hasta no moverse de costado puede ser un scroll
      if (arrastra) { actual.en = lugar(e); mostrar(); }
    });
    zona.addEventListener("pointerup", function (e) {
      if (e.pointerId !== dedo) return;
      dedo = null; arrastra = false; ir(lugar(e)); if (!suena()) sonar();
    });
    zona.addEventListener("pointercancel", function (e) {
      if (e.pointerId !== dedo) return;
      dedo = null; arrastra = false; if (sigue()) mostrar();
    });
  }
  adelantar(onda); adelantar(tira); adelantar(ondaMini);
  barra.addEventListener("input", function () { ir(+barra.value); }); // teclado y lectores de pantalla
  marca.addEventListener("click", function () { tocar(actual, actual.desde); });
  principio.addEventListener("click", function () { tocar(actual, 0); });
  miniPlay.addEventListener("click", function () { if (suena()) pausar(); else sonar(); });
  $("#mini-siguiente").addEventListener("click", siguiente);
  $("#mini-anterior").addEventListener("click", anterior);
  $("#mini-cerrar").addEventListener("click", soltar);
  $(".mini-ir").addEventListener("click", function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); actual.fila.scrollIntoView({ block: "center" });
  });

  /* Pantalla de bloqueo, auriculares y teclas de música. */
  function tarjeta() {
    if (!("mediaSession" in navigator) || !window.MediaMetadata) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: actual.nombre, artist: "Kiann", album: "Demos inéditas", artwork: [{ src: new URL("img/demos/" + actual.k + ".jpg", document.baseURI).href, sizes: "512x512", type: "image/jpeg" }] });
    var S = navigator.mediaSession;
    [["play", sonar], ["pause", pausar], ["previoustrack", anterior], ["nexttrack", siguiente], ["seekto", function (d) { ir(d.seekTime); }]].forEach(function (a) { try { S.setActionHandler(a[0], a[1]); } catch (_) {} });
    posicion();
  }
  function posicion() {
    if (tengo && "mediaSession" in navigator && navigator.mediaSession.setPositionState) try { navigator.mediaSession.setPositionState({ duration: actual.dura, position: Math.min(actual.en, actual.dura), playbackRate: 1 }); } catch (_) {}
  }

  /* Cuánto suena la demo ahora, de 0 a 1: mueve las agujas de los vúmetros. */
  function altura() { var q = actual.en * 10, i = Math.floor(q), a = actual.onda; return (a[i] || 0) + ((a[i + 1] || 0) - (a[i] || 0)) * (q - i); }
  window.nivelDemo = function () { return tengo && !cargando && !audio.paused ? altura() : 0; };

  /* La onda de la canción entera: lo que ya sonó, en blanco; alrededor del presente, late. */
  function columnas(t, n) { // el promedio de cada tramo, estirado para usar todo el alto
    if (!t.cols || t.cols.length !== n) {
      var a = t.onda, m = a.length / n, c = [], i, k, s, z;
      for (i = 0; i < n; i++) { z = Math.max(Math.floor(i * m) + 1, Math.floor((i + 1) * m)); for (k = Math.floor(i * m), s = 0; k < z; k++) s += a[Math.min(a.length - 1, k)]; c.push(s / (z - Math.floor(i * m))); }
      var tope = c.slice().sort(function (p, q) { return p - q; })[Math.floor(n * .97)] || 1;
      t.cols = c.map(function (v) { return Math.min(1, v / tope); });
    }
    return t.cols;
  }
  function pintar(c) {
    var x = c.getContext("2d"), d = Math.min(devicePixelRatio || 1, 3), w = c.clientWidth, h = c.clientHeight, t = actual;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    var paso = c === lienzo && w > 700 ? 5 : 3, grosor = paso === 5 ? 3 : 2, n = Math.floor((w + paso - grosor) / paso), y0 = h / 2, px = t.en / t.dura * w, cols = columnas(t, n), entra = t.canto / t.dura * w;
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
    for (var i = 0; i < n; i++) {
      var X = i * paso, cerca = Math.exp(-Math.pow((X + grosor / 2 - px) / (paso * 6), 2));
      var alto = Math.max(1.5, Math.min(1, (cols[i] * .78 + cerca * vivo * .3) * alza) * y0), lleno = Math.min(1, Math.max(0, (px - X) / grosor));
      x.fillStyle = X < entra ? "rgba(255,255,255,.26)" : "rgba(255,255,255,.42)"; x.fillRect(X, y0 - alto, grosor, alto * 2);
      if (lleno) { x.fillStyle = "#fff"; x.fillRect(X, y0 - alto, grosor * lleno, alto * 2); }
    }
  }
  function dibujar() { if (!pedido) pedido = requestAnimationFrame(cuadro); }
  function cuadro(ahora) {
    pedido = 0;
    var c = filaSeVe ? lienzo : lienzoMini;
    if (!c.clientWidth) { antes = 0; return; } // en el teléfono, la barra del pie lleva solo la línea
    if (suena()) sigue();
    var dt = antes ? Math.min(.05, (ahora - antes) / 1000) : .016, late = suena() && !cargando && !quieto.matches ? altura() : 0;
    antes = ahora;
    vivo += (late - vivo) * (1 - Math.exp(-dt * (late > vivo ? 30 : 8)));
    alza = quieto.matches ? 1 : alza + (1 - alza) * (1 - Math.exp(-dt * 7));
    pintar(c);
    if (suena() && !audio.paused || vivo > .01 || alza < .995) dibujar(); else antes = 0;
  }

  var mirador = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    var e = es[es.length - 1], antesSeVe = filaSeVe;
    if (e.target !== actual.fila) return;
    filaSeVe = e.isIntersecting;
    if (antesSeVe && !filaSeVe && tengo && !suena()) soltar(); // en pausa y ya fuera de la vista: vuelve la música de fondo
    estado();
  }, { rootMargin: "-64px 0px" }) : null;
  if ("ResizeObserver" in window) { var medidor = new ResizeObserver(dibujar); medidor.observe(lienzo); medidor.observe(lienzoMini); }

  mudar(temas[0]);
  estado();
})();

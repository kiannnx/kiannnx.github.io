(function () {
  "use strict";
  var CONFIG = window.CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* El artifact no puede pedir archivos de sonido sueltos: cada uno viaja en base64 dentro de un script (herramientas/incluido.py). */
  var cargas = {};
  window.incluido = function (k) {
    if (!cargas[k]) cargas[k] = new Promise(function (ok, mal) {
      var s = document.createElement("script"); s.src = "incluido/" + k + ".js";
      s.onerror = function () { delete cargas[k]; s.remove(); mal(new Error("No cargó " + k)); };
      s.onload = function () {
        var bin = atob(window.INCLUIDO[k]), n = bin.length, b = new Uint8Array(n);
        while (n--) b[n] = bin.charCodeAt(n);
        delete window.INCLUIDO[k]; delete cargas[k]; s.remove(); ok(b);
      };
      document.head.append(s);
    });
    return cargas[k];
  };

  /* Saludo personalizado en la portada: ?para=Nombre */
  function personalizar() {
    var bruto = new URLSearchParams(location.search).get("para");
    if (!bruto) return;
    var limpio = bruto.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
    var nombre = Array.from(limpio).slice(0, 40).join("").trim();
    if (nombre) { $("#para").textContent = "Para " + nombre; $("#para").hidden = false; }
  }

  /* Respaldo de las animaciones por scroll donde el navegador no trae animation-timeline. */
  function avance() {
    if (CSS.supports("animation-timeline: view()") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var caps = document.querySelectorAll(".cap"), pedido = 0;
    function medir() {
      pedido = 0;
      caps.forEach(function (c) {
        var r = c.getBoundingClientRect(), tramo = r.height - innerHeight;
        c.style.setProperty("--p", tramo > 0 ? Math.min(1, Math.max(0, -r.top / tramo)).toFixed(4) : "1");
      });
    }
    function pedir() { if (!pedido) pedido = requestAnimationFrame(medir); }
    addEventListener("scroll", pedir, { passive: true });
    addEventListener("resize", pedir);
    medir();
    document.documentElement.classList.add("sin-timeline");
  }

  function versos() {
    var caps = CONFIG.capitulos || {};
    document.querySelectorAll("[data-verso]").forEach(function (p) {
      var linea = String((caps[p.dataset.verso] || {}).verso || "").trim();
      if (linea) { p.textContent = linea; p.hidden = false; }
    });
  }

  /* Música. Nada suena hasta que alguien toca un tema.
     Con embeds, reproductor oficial de YouTube con la canción completa.
     Con data-embeds="off", donde no se permiten reproductores externos: adelanto en mp3 y enlace a la canción. */
  function musica() {
    var embeds = document.documentElement.dataset.embeds !== "off";
    var pantalla = $("#pantalla"), caratula = $("#caratula"), panel = $("#sonido"), hueco = $("#sonido-video"), titulo = $("#sonido-titulo"), boton = $("#sonido-boton");
    var temas = Array.from(document.querySelectorAll(".tema")), audio = null, sonando = null, urls = {};

    $("#aviso-musica").textContent = embeds
      ? "Canciones completas, desde YouTube."
      : "Acá suena un adelanto. Sin dormir y las canciones completas se abren en YouTube.";

    function marcar(enlace) {
      sonando = enlace;
      temas.forEach(function (t) { if (t === enlace) t.setAttribute("aria-current", "true"); else t.removeAttribute("aria-current"); });
    }
    function marco(d) {
      var f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(d.video) + "?autoplay=1&playsinline=1&rel=0&start=" + Number(d.inicio || 0);
      f.title = "Kiann, " + d.titulo;
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      f.referrerPolicy = "strict-origin-when-cross-origin";
      return f;
    }
    function avisar(si) { document.dispatchEvent(new CustomEvent("cancion", { detail: si })); }
    function parar(sigue) {
      if (audio) audio.pause();
      hueco.replaceChildren(); panel.hidden = true;
      pantalla.replaceChildren(caratula);
      marcar(null);
      if (sigue !== true) avisar(false);
    }
    function enPantalla(enlace) {
      parar(true); marcar(enlace);
      if (enlace.closest("#escuchar")) { pantalla.replaceChildren(marco(enlace.dataset)); avisar(true); return; }
      hueco.replaceChildren(marco(enlace.dataset));
      titulo.textContent = enlace.dataset.titulo;
      boton.textContent = "Cerrar";
      panel.hidden = false;
      avisar(true);
    }

    /* Adelantos */
    function adelanto(enlace) {
      if (sonando === enlace) { parar(); return; }
      parar(true); marcar(enlace);
      if (!audio) { audio = new Audio(); audio.setAttribute("playsinline", ""); audio.addEventListener("ended", function () { if (audio.src.indexOf("blob:") === 0) parar(); }); } // el final de la pista muda no cuenta
      // Dentro del toque: desbloquea el elemento en iPhone mientras carga la pista.
      audio.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
      var p = audio.play(); if (p) p.catch(function () {});
      if (enlace.dataset.portada) caratula.src = enlace.dataset.portada;
      titulo.textContent = "Adelanto: " + enlace.dataset.titulo;
      boton.textContent = "Parar";
      panel.hidden = false;
      avisar(true);
      var pista = enlace.dataset.pista;
      (urls[pista] ? Promise.resolve() : window.incluido(pista).then(function (bytes) { urls[pista] = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" })); })).then(function () {
        if (sonando !== enlace) return;
        audio.src = urls[pista];
        var q = audio.play(); if (q) q.catch(function () { if (sonando === enlace) parar(); });
      }, function () { if (sonando === enlace) parar(); });
    }

    temas.forEach(function (enlace) {
      if (!embeds && !(enlace.dataset.pista && enlace.closest("#escuchar"))) { enlace.target = "_blank"; enlace.rel = "noopener"; }
      enlace.addEventListener("click", function (e) {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (embeds) { e.preventDefault(); enPantalla(enlace); return; }
        if (enlace.target === "_blank") { parar(); return; }
        e.preventDefault(); adelanto(enlace);
      });
    });
    boton.addEventListener("click", function () { parar(); });
    document.addEventListener("beat:pide", function () { parar(); });
  }

  /* Guardar el contacto y compartir la página. */
  function llevarse() {
    var WEB = "https://kiannnx.github.io/", guardar = $("#guardar"), boton = $("#compartir"), texto = boton.textContent, vuelve = 0;
    if (document.documentElement.dataset.embeds === "off") { guardar.href = WEB + "kiann.vcf"; guardar.target = "_blank"; guardar.rel = "noopener"; }
    function avisar(t) { boton.textContent = t; clearTimeout(vuelve); vuelve = setTimeout(function () { boton.textContent = texto; }, 2500); }
    if (!navigator.share && !(navigator.clipboard && navigator.clipboard.writeText)) return;
    boton.hidden = false;
    boton.addEventListener("click", function () {
      if (navigator.share) navigator.share({ title: "Kiann, artista y compositor", url: WEB }).catch(function () {});
      else navigator.clipboard.writeText(WEB).then(function () { avisar("Enlace copiado"); }, function () { avisar(WEB); });
    });
  }

  /* Los vúmetros de "Una mesa y un micro" marcan el nivel de lo que suena. En silencio, la aguja descansa a la izquierda. */
  function vumetros() {
    var agujas = Array.from(document.querySelectorAll("[data-aguja]")).map(function (g) { return { g: g, d: g.dataset.aguja.split(" ").map(Number) }; });
    if (!agujas.length || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var seVe = false, pedido = 0, v = 0, antes = 0;
    function cuadro(t) {
      var dt = Math.min(.05, (t - antes) / 1000), meta = Math.max(window.nivelFondo ? window.nivelFondo() : 0, window.nivelDemo ? window.nivelDemo() : 0);
      antes = t;
      v += (meta - v) * (1 - Math.exp(-dt * (meta > v ? 24 : 6)));
      agujas.forEach(function (a) { a.g.setAttribute("transform", "rotate(" + (a.d[2] + (a.d[3] - a.d[2]) * v).toFixed(2) + " " + a.d[0] + " " + a.d[1] + ")"); });
      pedido = seVe ? requestAnimationFrame(cuadro) : 0;
    }
    new IntersectionObserver(function (e) { seVe = e[e.length - 1].isIntersecting; if (seVe && !pedido) pedido = requestAnimationFrame(cuadro); }).observe($(".oficios"));
  }

  /* Cifras que cuentan una vez, al entrar en pantalla. */
  function cuentas() {
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var mirar = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        mirar.unobserve(e.target);
        if (e.target.closest(".con-3d .numeros")) return; // ahí el número lo forman las partículas
        var n = e.target, fin = n.textContent, tope = Number(fin.replace(/\./g, "")), t0 = performance.now();
        n.style.minWidth = n.offsetWidth + "px";
        (function paso() {
          var k = Math.min(1, (performance.now() - t0) / 1400);
          n.textContent = k === 1 ? fin : window.Simulador.formato(tope * (1 - Math.pow(1 - k, 4)));
          if (k < 1) requestAnimationFrame(paso);
        })();
      });
    }, { threshold: .6 });
    document.querySelectorAll("[data-cuenta]").forEach(function (n) { mirar.observe(n); });
  }

  function simulador() {
    var S = window.Simulador, mandos = $("#mandos"), espera = 0;
    function calcular(avisar) {
      var n = Number($('input[name="lanzamientos"]:checked').value), r = S.comparar(n), f = S.formato;
      $("#supuesto").textContent = S.titulo(n);
      $('[data-v="hoy"]').textContent = f(r.hoy);
      $('[data-v="campana"]').textContent = f(r.campana.desde) + " a " + f(r.campana.hasta);
      $('[data-v="costo"]').textContent = "USD " + f(r.costo.desde) + " a " + f(r.costo.hasta);
      if (!avisar) return;
      clearTimeout(espera);
      espera = setTimeout(function () {
        $("#lectura").textContent = "Hoy, unas " + f(r.hoy) + " vistas. Con inversión, entre " + f(r.campana.desde) + " y " + f(r.campana.hasta) + ". Es un escenario.";
      }, 500);
    }
    mandos.addEventListener("input", function () { calcular(true); });
    calcular(false);
    mandos.hidden = false;
  }

  /* Contacto */
  function mail() {
    var valor = String(CONFIG.email || "").trim();
    if (!/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(valor)) return;
    var a = $("#canal-mail");
    a.href = "mailto:" + valor;
    $("strong", a).textContent = valor;
    a.hidden = false;
    var b = $("#sobre-mail a"); b.href = a.href; b.textContent = valor; $("#sobre-mail").hidden = false;
  }

  function telefono() {
    var valor = String(CONFIG.telefono || "").trim();
    if (!/^\+[\d ]{8,20}$/.test(valor)) return;
    var a = $("#canal-telefono");
    a.href = "tel:" + valor.replace(/ /g, "");
    $("strong", a).textContent = valor;
    a.hidden = false;
  }

  function destino() {
    try {
      var u = new URL(String(CONFIG.contactEndpoint || "").trim());
      var local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
      return u.protocol === "https:" || (local && u.protocol === "http:") ? u.href : "";
    } catch (_) { return ""; }
  }

  function formulario() {
    var url = destino();
    if (!url) return;
    var form = $("#formulario"), boton = $("button", form), rotulo = $("span", boton), estado = $("#estado");
    var campos = ["nombre", "empresa", "mail", "motivo", "mensaje"];
    var enviando = false;

    var revisar = {
      nombre: function (v) { return v ? "" : "Escribí tu nombre."; },
      empresa: function () { return ""; },
      mail: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "" : "Escribí un mail válido, como nombre@empresa.com."; },
      motivo: function (v) { return v ? "" : "Elegí un motivo."; },
      mensaje: function (v) { return Array.from(v).length >= 10 ? "" : "Escribí un mensaje de al menos 10 caracteres."; }
    };
    function marcar(n, texto) {
      var c = form.elements[n];
      if (texto) c.setAttribute("aria-invalid", "true"); else c.removeAttribute("aria-invalid");
      $("#e-" + n).textContent = texto;
    }
    function primerError() {
      var malo = campos.find(function (n) { return form.elements[n].getAttribute("aria-invalid"); });
      if (malo) form.elements[malo].focus();
      return !!malo;
    }
    campos.forEach(function (n) {
      form.elements[n].addEventListener("input", function () { if (this.getAttribute("aria-invalid")) marcar(n, revisar[n](this.value.trim())); });
    });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (enviando) return;
      estado.textContent = "";
      var datos = {};
      campos.forEach(function (n) { datos[n] = form.elements[n].value.trim(); marcar(n, revisar[n](datos[n])); });
      if (primerError()) return;
      datos.extra = form.elements.extra.value;

      enviando = true;
      boton.setAttribute("aria-disabled", "true");
      rotulo.textContent = "Enviando";
      estado.textContent = "Enviando el mensaje.";
      var corte = new AbortController();
      var reloj = setTimeout(function () { corte.abort(); }, 15000);
      var aviso = "";
      try {
        var r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos), signal: corte.signal, credentials: "omit" });
        var cuerpo = await r.json().catch(function () { return {}; });
        if (r.ok && cuerpo.ok === true) {
          form.reset();
          form.hidden = true;
          var listo = document.createElement("p");
          listo.className = "fuerte"; listo.id = "enviado"; listo.tabIndex = -1;
          listo.setAttribute("role", "status");
          listo.textContent = "Mensaje enviado. Ya le llegó a Kiann.";
          form.after(listo);
          listo.focus();
          return;
        }
        if (r.status === 429) aviso = "Ya se enviaron varios mensajes desde esta conexión. Probá más tarde o escribí por Instagram.";
        else if (r.status === 422 && cuerpo.campos) {
          campos.forEach(function (n) { if (cuerpo.campos.indexOf(n) > -1) marcar(n, revisar[n](datos[n]) || "Revisá este campo."); });
          aviso = "El mensaje no se envió. Revisá los campos marcados.";
        } else aviso = "El mensaje no se envió. Probá de nuevo o escribí por Instagram.";
      } catch (_) {
        aviso = corte.signal.aborted
          ? "No hubo respuesta a tiempo y no sabemos si el mensaje llegó. Escribí por Instagram para confirmarlo."
          : "No se pudo conectar. Revisá tu conexión y probá de nuevo, o escribí por Instagram.";
      } finally {
        clearTimeout(reloj);
        enviando = false;
        boton.removeAttribute("aria-disabled");
        rotulo.textContent = "Enviar mensaje";
      }
      estado.textContent = aviso;
      primerError();
    });

    var canales = $("#canales");
    canales.before(form);
    form.hidden = false;
    form.parentElement.classList.add("con-form");
  }

  function probar(f) { try { f(); } catch (err) { console.error(err); } }
  [personalizar, avance, versos, musica, llevarse, vumetros, cuentas, simulador, mail, telefono, formulario].forEach(probar);
})();

/* Fondo de la historia: un shader propio en un canvas fijo.
   Cada sección .mundo tiene su mundo; el borde entre dos se disuelve en humo.
   Sin WebGL o con movimiento reducido no arranca y quedan las imágenes fijas de styles.css. */
(function () {
  "use strict";
  // a, b, c: colores. w: humo, hebras, mármol, sol. s: posición y radio del sol.
  var MUNDOS = {
    "noche":      { a: "01030d", b: "071a4a", c: "123a94", w: [1, 0, 0, 0], s: [0, 0, 1] },
    "origen":     { a: "050503", b: "26220f", c: "5a4d22", w: [1, 0, 0, 0], s: [0, 0, 1] },
    "flashes":    { a: "d9503c", b: "e8653f", c: "ffa263", w: [.25, 0, 0, 1], s: [.32, .1, .62] },
    "sin-dormir": { a: "01030d", b: "082059", c: "1a4bb0", w: [1, 0, 0, 0], s: [0, 0, 1] },
  };
  var VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var FS = [
    "precision highp float;",
    "uniform vec2 r;uniform float t,d,e;uniform vec3 A0,B0,C0,S0,A1,B1,C1,S1;uniform vec4 W0,W1;",
    "float h(vec2 p){p=fract(p*vec2(.1031,.103));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}",
    "float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}",
    "float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.;a*=.5;}return v;}",
    "void main(){",
    "vec2 u=gl_FragCoord.xy/r;vec2 p=(u-.5)*r/min(r.x,r.y)*1.1;vec2 m=p+vec2(0.,-d);",
    "vec2 q=vec2(fbm(m*1.6+vec2(t*.05,-t*.09)),fbm(m*1.6+vec2(5.2-t*.04,1.3-t*.06)));",
    "float k=smoothstep(-.1,.1,(1.-u.y)-e-.09+(q.x-.47)*.36);",
    "vec3 A=mix(A0,A1,k),B=mix(B0,B1,k),C=mix(C0,C1,k);vec4 W=mix(W0,W1,k);vec3 S=mix(S0,S1,k);",
    "float f=fbm(m*1.9+q*2.6+vec2(0.,-t*.05));",
    "vec3 humo=mix(A,B,smoothstep(.3,.66,f));humo=mix(humo,C,smoothstep(.52,.86,f)*smoothstep(.35,.7,q.y));",
    "vec3 hebras=A;if(W.y>.01){float x=n(vec2(m.x*1.1+q.x*1.6-t*.12,(m.y+q.y*.55+.16*sin(m.x*2.+t*.2))*26.));float y=n(vec2(m.x*.7-t*.07,(m.y+q.y*.5)*9.));hebras=mix(A,B,y);hebras=mix(hebras,C,smoothstep(.55,1.,x)*.75);}",
    "vec3 marmol=A;if(W.z>.01){float v=1.-abs(2.*fbm(m*1.3+q*1.9)-1.);marmol=mix(mix(A,C,q.x),B,pow(v,9.)*.85);}",
    "float l=length(p-S.xy);vec3 sol=mix(C,B,smoothstep(0.,S.z,l+(q.x-.5)*.12));sol=mix(sol,A,smoothstep(S.z*.55,S.z*1.6,l));",
    "vec3 c=(humo*W.x+hebras*W.y+marmol*W.z+sol*W.w)/(W.x+W.y+W.z+W.w);",
    "c+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.022*step(.001,max(c.r,max(c.g,c.b)));",
    "gl_FragColor=vec4(c,1.);}"
  ].join("\n");

  function rgb(x) { return [0, 2, 4].map(function (i) { return parseInt(x.substr(i, 2), 16) / 255; }); }

  function iniciar() {
    var quieto = matchMedia("(prefers-reduced-motion: reduce)");
    var lienzo = document.getElementById("mundo");
    var zonas = Array.from(document.querySelectorAll(".mundo"));
    if (quieto.matches || !lienzo || !zonas.length) return;
    var gl = lienzo.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) return;
    var prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); gl.attachShader(prog, s);
    });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(gl.getAttribLocation(prog, "p"));
    gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
    var U = {};
    ["r", "t", "d", "e", "A0", "B0", "C0", "S0", "W0", "A1", "B1", "C1", "S1", "W1"].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    Object.keys(MUNDOS).forEach(function (n) { var m = MUNDOS[n]; m.a = rgb(m.a); m.b = rgb(m.b); m.c = rgb(m.c); });

    var escala = .5, pedido = 0, antes = 0, reloj = 0, vivo = true, quietud = false, puestos = ["", ""];
    var lentos = 0, cuadros = 0;

    function poner(i, nombre) {
      if (puestos[i] === nombre) return;
      puestos[i] = nombre;
      var m = MUNDOS[nombre];
      gl.uniform3fv(U["A" + i], m.a); gl.uniform3fv(U["B" + i], m.b); gl.uniform3fv(U["C" + i], m.c);
      gl.uniform3fv(U["S" + i], m.s); gl.uniform4fv(U["W" + i], m.w);
    }
    function medir() {
      // El humo es suave: se dibuja a media resolución y con DPR limitado.
      var f = Math.min(devicePixelRatio || 1, 1.5) * escala;
      var w = Math.max(1, Math.round(innerWidth * f)), h = Math.max(1, Math.round(lienzo.clientHeight * f));
      if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; gl.viewport(0, 0, w, h); gl.uniform2f(U.r, w, h); }
    }
    function cuadro(ahora) {
      pedido = 0;
      if (!vivo || document.hidden) { antes = 0; return; }
      var alto = lienzo.clientHeight, actual = -1, borde = 9;
      for (var i = 0; i < zonas.length; i++) {
        var c = zonas[i].getBoundingClientRect();
        if (c.top < alto * 1.25 && c.bottom > -alto * .3) {
          if (actual < 0) actual = i;
          else { borde = c.top / alto; break; }
        }
      }
      if (actual < 0) { antes = 0; return; } // fuera de pantalla: en pausa hasta el próximo scroll
      medir();
      if (antes) {
        var dt = ahora - antes;
        reloj += Math.min(dt, 50) / 1000;
        if (dt < 200) { cuadros++; if (dt > 26) lentos++; }
        if (cuadros >= 45) {
          if (lentos > 22) { if (escala > .26) escala *= .7; else quietud = true; } // equipo lento: menos resolución y, si no alcanza, solo se redibuja con el scroll
          cuadros = lentos = 0;
        }
      }
      antes = ahora;
      poner(0, zonas[actual].dataset.mundo);
      poner(1, zonas[Math.min(actual + 1, zonas.length - 1)].dataset.mundo);
      gl.uniform1f(U.t, reloj);
      gl.uniform1f(U.d, scrollY / alto * .12);
      gl.uniform1f(U.e, borde);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!quietud) pedir();
    }
    function pedir() { if (!pedido && vivo) pedido = requestAnimationFrame(cuadro); }
    function apagar() { vivo = false; lienzo.hidden = true; document.documentElement.classList.remove("gl"); }

    lienzo.hidden = false;
    document.documentElement.classList.add("gl");
    addEventListener("scroll", pedir, { passive: true });
    addEventListener("resize", pedir);
    document.addEventListener("visibilitychange", pedir);
    lienzo.addEventListener("webglcontextlost", apagar);
    quieto.addEventListener("change", function () { if (quieto.matches) apagar(); });
    pedir();
  }
  try { iniciar(); } catch (e) { document.documentElement.classList.remove("gl"); console.error(e); }
})();
